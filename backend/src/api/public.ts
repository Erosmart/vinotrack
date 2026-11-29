import { Router } from "express";
import QRCode from "qrcode";
import { db } from "../db.js";
import { payloadHash } from "../services/hash.js";
import { chainWriteStatus } from "../services/chain.js";
import { unitUrl } from "../services/qr.js";
import { ELABEL_I18N } from "./helpers.js";

// ===== Ficha pública del lote (VINOTRACK_APP) =====
// Solo lotes published=1. Expone el snapshot congelado + hash + línea de
// tiempo pública (eventos declarados, sin datos internos del actor).
export const publicRouter = Router();

// Índice público mínimo: solo publicados, con cepa y estado de retirada.
publicRouter.get("/herbario", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT b.id, p.name AS product, p.cultivar, b.vintage, b.actual_qty,
              b.bottled_at, b.state
       FROM bottling_lot b JOIN product p ON p.id = b.product_id
       WHERE b.published = 1 ORDER BY b.bottled_at DESC, b.id DESC LIMIT 200`,
    )
    .all() as Record<string, unknown>[];
  res.json(
    rows.map((r) => ({
      id: r.id,
      product: r.product,
      cultivar: r.cultivar ?? null,
      vintage: r.vintage,
      bottles: r.actual_qty,
      bottledOn: r.bottled_at,
      state: r.state,
      recalled: r.state === "recalled",
    })),
  );
});

// Botella de muestra de la bodega DEMO (Finca Los Andes, ficticia) para la
// home pública: el visitante escanea el QR con el celular y cae en /v/:code
// real. Solo expone unidades de la bodega de demostración — jamás botellas
// de bodegas reales. 404 si la demo no está sembrada.
publicRouter.get("/herbario/demo", async (_req, res) => {
  const demoWinery = db
    .prepare(`SELECT winery_id FROM operator WHERE email = ?`)
    .get("demo@fincalosandes.test") as { winery_id: string } | undefined;
  if (!demoWinery) return res.status(404).json({ error: "sin demo sembrada" });
  // una botella por cada lote publicado de la demo — la home las muestra
  // todas escaneables; la destacada es la primera NO retirada (escanear
  // el rosado retirado es la variación negativa, no la bienvenida).
  const lots = db
    .prepare(
      `SELECT b.id, b.recalled_reason, p.name AS product FROM bottling_lot b
       JOIN product p ON p.id = b.product_id
       WHERE p.winery_id = ? AND b.published = 1
       ORDER BY b.id ASC`,
    )
    .all(demoWinery.winery_id) as { id: string; recalled_reason: string | null; product: string }[];
  if (!lots.length) return res.status(404).json({ error: "la demo aún no publicó su lote" });
  const unitOf = db.prepare(
    `SELECT code FROM unit
     WHERE bottling_lot_id = ? AND state != 'voided'
     ORDER BY serial LIMIT 1`,
  );
  const botellas = [];
  for (const lot of lots) {
    const unit = unitOf.get(lot.id) as { code: string } | undefined;
    if (!unit) continue;
    botellas.push({
      lotId: lot.id,
      code: unit.code,
      scanUrl: unitUrl(unit.code),
      product: lot.product,
      recalled: lot.recalled_reason != null,
    });
  }
  if (!botellas.length) return res.status(404).json({ error: "la demo no tiene botellas activas" });
  const destacada = botellas.find((b) => !b.recalled) ?? botellas[0];
  const qrDataUrl = await QRCode.toDataURL(destacada.scanUrl, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 512,
    color: { dark: "#30271f", light: "#f5eedd" },
  });
  res.json({
    lotId: destacada.lotId, code: destacada.code, scanUrl: destacada.scanUrl, qrDataUrl,
    botellas,
  });
});

publicRouter.get("/l/:id", (req, res) => {
  const lot = db
    .prepare(
      `SELECT b.id, b.state, b.published, b.recalled_reason, b.snapshot_json,
              b.data_hash, b.merkle_root, p.name AS product, p.cultivar,
              p.format_ml, p.ig AS region
       FROM bottling_lot b JOIN product p ON p.id = b.product_id
       WHERE b.id = ? AND b.published = 1`,
    )
    .get(req.params.id) as Record<string, unknown> | undefined;
  if (!lot) return res.status(404).json({ error: "ficha no encontrada" });

  const events = db
    .prepare(
      `SELECT kind, level, payload_json, revoked, created_at
       FROM chain_event WHERE bottling_lot_id = ? ORDER BY created_at`,
    )
    .all(lot.id as string) as Record<string, unknown>[];

  let snapshot: Record<string, unknown> | null = null;
  try {
    snapshot = lot.snapshot_json ? JSON.parse(lot.snapshot_json as string) : null;
  } catch {
    snapshot = null;
  }

  // ¿hay evidencia G1 registrada para ESTE lote? Solo un booleano —
  // evita lecturas RPC innecesarias; el detalle vive en /l/:id/receipt.
  const hasReceipt = !!db
    .prepare(`SELECT 1 FROM g1_receipt WHERE lot_id = ?`)
    .get(String(lot.id));

  // estado real del anclaje on-chain — la ficha pública jamás declara
  // "anclado" sin una escritura confirmada en el contrato de testnet.
  const chain = chainWriteStatus("register_batch", String(lot.id));
  const anchored = chain?.status === "confirmed" && lot.state !== "recalled";
  res.json({
    payload: snapshot ?? {
      lot: lot.id, product: lot.product, cultivar: lot.cultivar,
      region: lot.region, formatMl: lot.format_ml, state: lot.state,
    },
    dataHash: lot.data_hash,
    merkleRoot: lot.merkle_root,
    registry: "local",
    recalled: lot.state === "recalled",
    hasReceipt,
    chain,
    recalledReason: lot.state === "recalled" ? lot.recalled_reason : null,
    timeline: events.map((e) => {
      let payload: Record<string, unknown> = {};
      try {
        payload = e.payload_json ? JSON.parse(e.payload_json as string) : {};
      } catch { /* noop */ }
      return {
        kind: e.kind,
        level: e.level,
        declaredBy: "bodega",
        description: payload.description ?? null,
        revoked: e.revoked === 1,
        at: e.created_at,
      };
    }),
    elabelI18n: ELABEL_I18N,
    verify: {
      local: "/api/l/:id + /api/v/:code — recomputar SHA-256 del payload",
      anchored,
      note: anchored
        ? "Anclado en Stellar Testnet — verificación de la bodega, sin certificación externa."
        : chain && (chain.status === "pending" || chain.status === "submitted")
          ? "Anclaje en Stellar Testnet en curso — la escritura está en cola o esperando confirmación."
          : "Registro local de la bodega — sin anclaje confirmado en Stellar.",
    },
  });
});

// Verificación estructurada del lote: estado local actual + anclaje
// bloqueado explícito (G1 no configurado — nunca un falso "anclado").
publicRouter.get("/l/:id/verify", (req, res) => {
  const lot = db
    .prepare(
      `SELECT b.id, b.state, b.published, b.data_hash, b.merkle_root, b.snapshot_json
       FROM bottling_lot b WHERE b.id = ? AND b.published = 1`,
    )
    .get(req.params.id) as Record<string, unknown> | undefined;
  if (!lot) return res.status(404).json({ error: "ficha no encontrada" });
  let snapshotHashOk: boolean | null = null;
  try {
    const snap = lot.snapshot_json ? JSON.parse(lot.snapshot_json as string) : null;
    if (snap && lot.data_hash) {
      snapshotHashOk = payloadHash(snap) === lot.data_hash;
    }
  } catch {
    snapshotHashOk = null;
  }
  res.json({
    lot: lot.id,
    state: lot.state,
    recalled: lot.state === "recalled",
    local: {
      dataHash: lot.data_hash,
      merkleRoot: lot.merkle_root,
      snapshotHashOk,
      registry: "local",
    },
    testnet: (() => {
      const chain = chainWriteStatus("register_batch", String(lot.id));
      if (!chain) {
        return {
          status: "unavailable",
          code: "REGISTRY_UNAVAILABLE",
          error: "Sin escritura on-chain encolada para este lote",
        };
      }
      return {
        status: chain.status,
        txHash: chain.txHash,
        ledger: chain.ledger,
        explorer: chain.explorer,
      };
    })(),
    note: "Verificación de la bodega — el estado testnet refleja la escritura real del pipeline; confirmada no equivale a certificación externa.",
  });
});
