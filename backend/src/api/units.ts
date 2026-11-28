import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { scanLimiter, rateLimited } from "../services/auth.js";
import { buildMerkleTree, verifyProof, type MerkleTree } from "../services/merkle.js";
import { leafHash } from "../services/merkle.js";
import { ELABEL_I18N } from "./helpers.js";
import { enqueueWrite, chainWritesEnabled, chainWriteStatus, pilotAdminKeypair, UNIT_STATE } from "../services/chain.js";

// ===== Rutas públicas por unidad (/v/:code) — SOLO lectura de lotes
// publicados. GET nunca registra escaneo (Reg. (UE) 2021/2117); el scan
// es un POST anónimo explícito, con rate limit y sin IP/device.
export const unitsRouter = Router();

const VERIFIABLE = new Set(["active", "scanned", "opened", "suspicious"]);
const SCAN_WINDOW_MS = 6 * 60 * 60 * 1000; // ventana "corta" para geo

interface UnitJoin {
  unit_id: string;
  unit_code: string;
  unit_state: string;
  unit_code_hash: string;
  first_scan_at: string | null;
  scan_count: number;
  lot_id: string;
  lot_state: string;
  published: number;
  recalled_reason: string | null;
  snapshot_json: string | null;
  data_hash: string | null;
  merkle_root: string | null;
  product_name: string;
  product_cultivar: string | null;
  product_format_ml: number;
}

const UNIT_SQL = `
  SELECT u.id AS unit_id, u.code AS unit_code, u.state AS unit_state, u.code_hash AS unit_code_hash,
         u.first_scan_at, u.scan_count,
         b.id AS lot_id, b.state AS lot_state, b.published, b.recalled_reason,
         b.snapshot_json, b.data_hash, b.merkle_root,
         p.name AS product_name, p.cultivar AS product_cultivar, p.format_ml AS product_format_ml
  FROM unit u
  JOIN bottling_lot b ON b.id = u.bottling_lot_id
  JOIN product p ON p.id = b.product_id
  WHERE u.code = ?`;

function loadUnit(code: string): UnitJoin | undefined {
  return db.prepare(UNIT_SQL).get(code) as UnitJoin | undefined;
}

// Hojas del árbol: códigos brutos de las unidades ELIGIBLES del lote.
// El conjunto es fijo desde el cierre — un escaneo cambia el estado pero
// JAMÁS saca la hoja (si no, todas las pruebas hermanas quedarían rotas).
function activeLeaves(lotId: string): string[] {
  return (
    db
      .prepare(
        `SELECT code FROM unit
         WHERE bottling_lot_id = ?
           AND state IN ('active','scanned','suspicious','opened')
         ORDER BY code`,
      )
      .all(lotId) as { code: string }[]
  ).map((r) => r.code);
}

// Caché LRU de árboles construidos. El conjunto de hojas de un lote cerrado
// es INMUTABLE (las unidades solo transitan active→scanned/suspicious/opened,
// nunca salen del conjunto), así que la clave lotId:merkleRoot es estable para
// siempre. Sin esto, cada GET público re-hasheaba miles de hojas en el hilo
// principal (~350 ms para 10 200 hojas) — un puñado de requests anónimos
// concurrentes congelaba todo el proceso.
const TREE_CACHE_MAX = 8;
const treeCache = new Map<string, MerkleTree>();

function treeFor(lotId: string, merkleRoot: string): MerkleTree | null {
  const key = `${lotId}:${merkleRoot}`;
  const hit = treeCache.get(key);
  if (hit) {
    // refrescar posición LRU
    treeCache.delete(key);
    treeCache.set(key, hit);
    return hit;
  }
  const leaves = activeLeaves(lotId);
  if (!leaves.length) return null;
  let tree: MerkleTree;
  try {
    tree = buildMerkleTree(leaves);
  } catch {
    return null;
  }
  // Aun cuando la raíz reconstruida NO reproduzca la comprometida (lotes
  // legacy cerrados con la convención vieja, o hojas alteradas), el árbol se
  // cachea igual: verifyProof contra la raíz comprometida es la compuerta
  // honesta y reportará verified:false — nunca un falso positivo ni un
  // engañoso "lote sin seriales".
  treeCache.set(key, tree);
  if (treeCache.size > TREE_CACHE_MAX) {
    const oldest = treeCache.keys().next().value;
    if (oldest !== undefined) treeCache.delete(oldest);
  }
  return tree;
}

function proofFor(u: UnitJoin) {
  if (!u.merkle_root) return null;
  try {
    const tree = treeFor(u.lot_id, u.merkle_root);
    if (!tree) return null;
    const proof = tree.proof(u.unit_code);
    if (!proof) return null;
    const valid = verifyProof(u.unit_code, proof, u.merkle_root);
    // el codeHash se RECOMPUTA del código bruto: la columna almacenada puede
    // arrastrar valores legacy pre-corrección; la hoja canónica manda.
    return { codeHash: leafHash(u.unit_code), proof, root: u.merkle_root, valid };
  } catch {
    return null;
  }
}

function lotSummary(u: UnitJoin) {
  let snap: Record<string, unknown> | null = null;
  try {
    snap = u.snapshot_json ? (JSON.parse(u.snapshot_json) as Record<string, unknown>) : null;
  } catch {
    snap = null;
  }
  // booleano barato (PK lookup) — habilita el botón de evidencia G1 sin
  // lecturas RPC innecesarias; el detalle vive en /l/:id/receipt.
  const hasReceipt = !!db
    .prepare(`SELECT 1 FROM g1_receipt WHERE lot_id = ?`)
    .get(u.lot_id);
  return {
    id: u.lot_id,
    product: u.product_name,
    cultivar: u.product_cultivar,
    formatMl: u.product_format_ml,
    state: u.lot_state,
    recalled: u.lot_state === "recalled",
    recalledReason: u.lot_state === "recalled" ? u.recalled_reason : null,
    dataHash: u.data_hash,
    hasReceipt,
    // estado del anclaje on-chain — la verificación pública muestra el badge
    // y el link al explorer cuando la escritura está confirmada en testnet
    chain: chainWriteStatus("register_batch", u.lot_id),
    snapshot: snap,
    elabelI18n: ELABEL_I18N,
  };
}

// Solo estados "verificables" de lote publicado dan respuesta positiva;
// generated/voided/recalled/draft → honesto, nunca verde.
function gate(u: UnitJoin | undefined) {
  if (!u || u.published !== 1)
    return { status: 404 as const, body: { error: "código no encontrado" } };
  if (u.lot_state === "draft" || u.lot_state === "bottling")
    return { status: 404 as const, body: { error: "lote no publicado" } };
  if (!VERIFIABLE.has(u.unit_state))
    return {
      status: 200 as const,
      body: {
        ok: false,
        unit: { state: u.unit_state },
        lot: lotSummary(u),
        note: u.unit_state === "voided"
          ? "Serie anulada en el cierre del lote."
          : u.unit_state === "generated"
            ? "Serie aún no activada."
            : "Lote retirado — ver advertencia.",
      },
    };
  if (u.lot_state === "recalled")
    return {
      status: 200 as const,
      body: {
        ok: false,
        recalled: true,
        unit: { state: u.unit_state },
        lot: lotSummary(u),
        note: "Lote retirado por la bodega. No consumir.",
      },
    };
  return null; // seguir
}

// Rate limit de lectura pública: la caché de árboles vuelve barata la
// verificación, pero el endpoint sigue siendo anónimo y golpea la DB.
const publicReadLimiter = (req: Parameters<typeof rateLimited>[0], res: Parameters<typeof rateLimited>[1], next: Parameters<typeof rateLimited>[2]) =>
  rateLimited(req, res, next, "public-read", Math.max(1, Number(process.env.RATE_LIMIT_PUBLIC_READ) || 120));

unitsRouter.get("/v/:code", publicReadLimiter, (req, res) => {
  const u = loadUnit(req.params.code);
  const g = gate(u);
  if (g) return res.status(g.status).json(g.body);
  const proof = proofFor(u!);
  // trazabilidad pública del lote: los eventos declarados con su actor,
  // si el tercero los confirmó (acuse) y si hay atestación on-chain —
  // es el relato completo que ve quien escanea el QR de la botella.
  const events = db
    .prepare(
      `SELECT e.kind, e.payload_json, e.level, e.created_at, e.revoked,
              a.name AS actor_name, a.role AS actor_role,
              EXISTS(SELECT 1 FROM invitation i
                     WHERE i.event_id = e.id AND i.acknowledged_at IS NOT NULL) AS confirmed
       FROM chain_event e LEFT JOIN actor a ON a.id = e.actor_id
       WHERE e.bottling_lot_id = ? ORDER BY e.created_at, e.rowid`,
    )
    .all(u!.lot_id) as Record<string, unknown>[];
  const timeline = events.map((e) => {
    let description: string | null = null;
    try {
      description = (JSON.parse(e.payload_json as string) as { description?: string }).description ?? null;
    } catch { /* noop */ }
    return {
      kind: e.kind,
      description,
      actorName: e.actor_name ?? null,
      actorRole: e.actor_role ?? null,
      level: e.level,
      confirmed: e.confirmed === 1,
      revoked: e.revoked === 1,
      at: e.created_at,
    };
  });
  const chain = chainWriteStatus("register_batch", u!.lot_id);
  const anchored = chain?.status === "confirmed" && u!.lot_state !== "recalled";
  res.json({
    ok: true,
    unit: {
      state: u!.unit_state,
      firstScanAt: u!.first_scan_at,
      scanCount: u!.scan_count,
    },
    lot: lotSummary(u!),
    timeline,
    merkle: proof
      ? { codeHash: proof.codeHash, proof: proof.proof, root: proof.root, verified: proof.valid }
      : { note: "lote sin seriales — verificación de lote solamente" },
    registry: "local",
    note: anchored
      ? "Verificación de la bodega anclada en Stellar Testnet — sin certificación externa."
      : "Verificación local del registro de la bodega — sin anclaje confirmado en Stellar.",
  });
});

unitsRouter.get("/v/:code/verify", publicReadLimiter, (req, res) => {
  const u = loadUnit(req.params.code);
  const g = gate(u);
  if (g) return res.status(g.status).json({ ...g.body, verified: false });
  const proof = proofFor(u!);
  if (!proof)
    return res.json({ verified: false, reason: "sin árbol Merkle para este lote" });
  res.json({
    verified: proof.valid,
    codeHash: proof.codeHash,
    proof: proof.proof,
    root: proof.root,
    registry: "local",
  });
});

const scanSchema = z
  .object({
    country: z
      .string()
      .regex(/^[A-Za-z]{2}$/)
      .optional(),
    scanId: z.string().min(8).max(80),
  })
  .strict();


/* Encola set_unit_state on-chain para una transición real de estado.
   Lo firma el admin piloto como operador global — no requiere firma de la
   bodega, así que los scans anónimos escriben sin fricción. El code_hash es
   la MISMA hoja Merkle domain-separated que compromete el lote. Llamar
   siempre dentro de transacción SQLite. */
const CHAIN_UNIT_STATE: Record<string, number> = {
  active: UNIT_STATE.Active,
  scanned: UNIT_STATE.Scanned,
  opened: UNIT_STATE.Opened,
  voided: UNIT_STATE.Voided,
  suspicious: UNIT_STATE.Suspicious,
};
function enqueueUnitStateWrite(code: string, newState: string) {
  if (!chainWritesEnabled()) return;
  const admin = pilotAdminKeypair();
  const chainState = CHAIN_UNIT_STATE[newState];
  if (!admin || !chainState) return;
  enqueueWrite("set_unit_state", `${code}:${newState}`, {
    codeHash: leafHash(code),
    newState: chainState,
    operator: admin.publicKey(),
  });
}

unitsRouter.post("/v/:code/scan", scanLimiter, (req, res, next) => {
  try {
    const parsed = scanSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "datos inválidos" });
    const { country, scanId } = parsed.data;
    const u = loadUnit(req.params.code);
    const g = gate(u);
    if (g)
      return res
        .status(g.status)
        .json({ ...g.body, scanned: false, anomaly: null });

    // idempotencia por scanId DEL CLIENTE + código: el mismo scanId sobre
    // OTRO código es un conflicto, no un reintento.
    const prev = db
      .prepare(`SELECT code, anomaly FROM scan_event WHERE scan_id = ?`)
      .get(scanId) as { code: string; anomaly: string | null } | undefined;
    if (prev) {
      if (prev.code !== req.params.code)
        return res.status(409).json({ error: "scanId ya utilizado en otra unidad" });
      return res.json({ ok: true, idempotent: true, anomaly: prev.anomaly });
    }

    const countryNorm = country ? country.toUpperCase() : null;

    // anomalías: re-escaneo de 'opened' o países declarados distintos en
    // ventana corta — solo SEÑAL, nunca "fraude" ni autenticidad física.
    let anomaly: string | null = null;
    if (u!.unit_state === "opened") anomaly = "rescan-opened";
    if (countryNorm) {
      const recent = db
        .prepare(
          `SELECT approx_country FROM scan_event
           WHERE code = ? AND approx_country IS NOT NULL
             AND created_at > datetime('now', ?)
           ORDER BY created_at DESC LIMIT 5`,
        )
        .all(req.params.code, `-${Math.round(SCAN_WINDOW_MS / 3600000)} hours`) as {
        approx_country: string;
      }[];
      if (recent.some((r) => r.approx_country !== countryNorm))
        anomaly = anomaly ? `${anomaly}+geo-window` : "geo-window";
    }

    // geo-window marca la unidad como 'suspicious' (sigue siendo
    // verificable, pero la UI la muestra con advertencia)
    const newState =
      anomaly?.includes("geo-window") && (u!.unit_state === "active" || u!.unit_state === "scanned")
        ? "suspicious"
        : u!.unit_state === "active"
          ? "scanned"
          : u!.unit_state;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `INSERT INTO scan_event (id, code, approx_country, device, scan_id, anomaly)
         VALUES (?, ?, ?, NULL, ?, ?)`,
      ).run(
        `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
        req.params.code,
        countryNorm,
        scanId,
        anomaly,
      );
      db.prepare(
        `UPDATE unit SET state=?, scan_count=scan_count+1,
           first_scan_at=COALESCE(first_scan_at, datetime('now')) WHERE id=?`,
      ).run(newState, u!.unit_id);
      // transición on-chain: cada cambio de estado de la botella se ancla en
      // testnet — evidencia pública de consumo/anomalía. Solo cuando el
      // estado REALMENTE cambia (los re-escaneos no generan escritura).
      if (newState !== u!.unit_state) {
        enqueueUnitStateWrite(req.params.code, newState);
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      if (String(e).includes("UNIQUE"))
        return res.json({ ok: true, idempotent: true });
      throw e;
    }
    res.json({ ok: true, state: newState, anomaly });
  } catch (e) {
    next(e);
  }
});
