import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { payloadHash } from "../services/hash.js";
import { lotUrl, qrPng } from "../services/qr.js";
import { nextLotNumber } from "../services/codes.js";
import {
  CULTIVARES,
  buildPayload,
  type Cultivar,
  type LotFacts,
  type LotRow,
} from "../demo/fixture.js";

// Herbario demo — API local G2. Solo se monta con HERBARIO_DEMO=1.
// Un solo operador en loopback: sin cookies, sin cuentas, sin red real.
// Las mutaciones son "publicación local": nunca marcan anchored ni
// generan transacción; la respuesta lo declara con registry:'local'.
export const herbarioRouter = Router();

/* ---------- utilidades ---------- */

interface LotDbRow {
  id: string;
  product: string;
  vintage: number;
  planned_qty: number;
  bottled_at: string | null;
  state: string;
  published: number | null;
}

function toLotRow(r: LotDbRow): LotRow {
  const state: LotRow["state"] =
    r.published === 1 ? "published" : r.state === "closed" ? "closed" : "draft";
  return {
    id: r.id,
    product: r.product as Cultivar,
    vintage: r.vintage,
    plannedQty: r.planned_qty,
    bottledOn: r.bottled_at ?? "",
    state,
  };
}

const SELECT_LOT = `
  SELECT b.id, p.name AS product, b.vintage, b.planned_qty, b.bottled_at,
         b.state, d.published
  FROM bottling_lot b
  JOIN product p ON p.id = b.product_id
  LEFT JOIN demo_publication d ON d.lot_id = b.id`;

function getLotRow(id: string): LotRow | null {
  const row = db.prepare(`${SELECT_LOT} WHERE b.id = ?`).get(id) as
    | LotDbRow
    | undefined;
  return row ? toLotRow(row) : null;
}

function isValidDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [_, y, mo, d] = m;
  const dt = new Date(Date.UTC(+y, +mo - 1, +d));
  return (
    dt.getUTCFullYear() === +y &&
    dt.getUTCMonth() === +mo - 1 &&
    dt.getUTCDate() === +d
  );
}

/* ---------- guarda de escritura: JSON + mismo origen ---------- */

function allowedOrigins(): Set<string> {
  const set = new Set<string>();
  const add = (u?: string) => {
    if (!u) return;
    try {
      set.add(new URL(u).origin);
    } catch {
      /* ignorar URLs malformadas */
    }
  };
  add(process.env.PUBLIC_BASE_URL);
  add(process.env.WEB_ORIGIN);
  add(process.env.API_ORIGIN);
  const port = process.env.PORT ?? "3000";
  add(`http://127.0.0.1:${port}`);
  add(`http://localhost:${port}`);
  // frontends de desarrollo habituales (vite dev/preview)
  for (const p of ["5173", "4173"]) {
    add(`http://127.0.0.1:${p}`);
    add(`http://localhost:${p}`);
  }
  for (const o of (process.env.ALLOWED_ORIGINS ?? "").split(",")) add(o.trim());
  return set;
}

herbarioRouter.use((req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS")
    return next();
  // Escrituras: JSON obligatorio siempre — no depende de Content-Length.
  // El Origin declarado debe estar en la lista permitida; su ausencia se
  // admite para clientes CLI locales (curl, pruebas): NO es autenticación.
  // Sin CORS abierto.
  if (!req.is("application/json")) {
    return res.status(415).json({ error: "se requiere application/json" });
  }
  const origin = req.get("origin");
  if (origin && !allowedOrigins().has(origin)) {
    return res.status(403).json({ error: "origen no permitido" });
  }
  if (req.get("sec-fetch-site") === "cross-site") {
    return res.status(403).json({ error: "origen cruzado no permitido" });
  }
  next();
});

/* ---------- validación ---------- */

const createSchema = z
  .object({
    product: z.enum(CULTIVARES as [Cultivar, ...Cultivar[]]),
    vintage: z.number().int().min(1900).max(2200),
    plannedQty: z.number().int().min(1).max(1_000_000),
    bottledOn: z.string().refine(isValidDate, "fecha inválida YYYY-MM-DD"),
  })
  .strict();

const closeSchema = z.object({ actualQty: z.number().int().min(1) }).strict();

function badRequest(res: import("express").Response, issues: z.ZodIssue[]) {
  return res
    .status(400)
    .json({ error: "datos inválidos", details: issues.map((i) => i.message) });
}

/* ---------- rutas ---------- */

herbarioRouter.get("/bottling-lots", (_req, res) => {
  const rows = db
    .prepare(`${SELECT_LOT} ORDER BY b.created_at DESC, b.id DESC`)
    .all() as unknown as LotDbRow[];
  res.json(rows.map(toLotRow));
});

herbarioRouter.post("/bottling-lots", (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error.issues);
  const { product, vintage, plannedQty, bottledOn } = parsed.data;

  // Número de lote y alta en una sola transacción: MAX del sufijo de
  // cuatro dígitos válido dentro del año, nunca correlativo a ciegas.
  const year = new Date().getFullYear();
  const prefix = `L-${year}-`;
  db.exec("BEGIN IMMEDIATE");
  try {
    const ids = (
      db.prepare(`SELECT id FROM bottling_lot WHERE id LIKE ?`).all(`${prefix}%`) as {
        id: string;
      }[]
    ).map((r) => r.id.slice(prefix.length));
    let seq = 0;
    for (const suf of ids) {
      if (/^\d{4}$/.test(suf)) seq = Math.max(seq, parseInt(suf, 10));
    }
    if (seq >= 9999) {
      db.exec("ROLLBACK");
      return res
        .status(409)
        .json({ error: "secuencia anual de lotes agotada (9999)" });
    }
    const id = nextLotNumber(year, seq + 1);
    db.prepare(
      `INSERT INTO bottling_lot (id, product_id, planned_qty, bottled_at, vintage, state)
       VALUES (?, ?, ?, ?, ?, 'draft')`,
    ).run(id, `prod-${product.toLowerCase()}-750`, plannedQty, bottledOn, vintage);
    db.exec("COMMIT");
    res.status(201).json(getLotRow(id));
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
});

herbarioRouter.get("/bottling-lots/:id", (req, res) => {
  const lot = getLotRow(req.params.id);
  if (!lot) return res.status(404).json({ error: "lote no encontrado" });
  res.json(lot);
});

herbarioRouter.post("/bottling-lots/:id/close", (req, res) => {
  const parsed = closeSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error.issues);
  const { actualQty } = parsed.data;

  const dbRow = db
    .prepare(
      `SELECT b.id, b.state, b.planned_qty, b.actual_qty, b.vintage, b.bottled_at,
              p.name AS product, d.snapshot_json
       FROM bottling_lot b
       JOIN product p ON p.id = b.product_id
       LEFT JOIN demo_publication d ON d.lot_id = b.id
       WHERE b.id = ?`,
    )
    .get(req.params.id) as
    | {
        id: string;
        state: string;
        planned_qty: number;
        actual_qty: number | null;
        vintage: number;
        bottled_at: string | null;
        product: string;
        snapshot_json: string | null;
      }
    | undefined;
  if (!dbRow) return res.status(404).json({ error: "lote no encontrado" });

  // Ya cerrado/publicado: el retrato inmutable decide antes que el rango —
  // reintento idéntico OK, cualquier otra cantidad (incluso > planificado)
  // es conflicto 409.
  if (dbRow.snapshot_json) {
    const snap = JSON.parse(dbRow.snapshot_json) as { bottles?: number };
    if (snap.bottles === actualQty) return res.json(getLotRow(dbRow.id));
    return res
      .status(409)
      .json({ error: "el lote ya fue cerrado con otra cantidad" });
  }
  if (actualQty > dbRow.planned_qty) {
    return res
      .status(400)
      .json({ error: `actualQty no puede superar lo planificado (${dbRow.planned_qty})` });
  }
  if (dbRow.state !== "draft" && dbRow.state !== "bottling") {
    return res.status(409).json({ error: `el lote está ${dbRow.state}` });
  }

  const facts: LotFacts = {
    id: dbRow.id,
    product: dbRow.product as Cultivar,
    vintage: dbRow.vintage,
    bottledOn: dbRow.bottled_at ?? "",
    bottles: actualQty,
  };
  const payload = buildPayload(facts);
  const hash = payloadHash(payload);
  const snapshot = JSON.stringify(payload);

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `UPDATE bottling_lot SET state='closed', actual_qty=?, data_hash=? WHERE id=?`,
    ).run(actualQty, hash, dbRow.id);
    db.prepare(
      `INSERT INTO demo_publication (lot_id, snapshot_json, data_hash, published)
       VALUES (?, ?, ?, 0)`,
    ).run(dbRow.id, snapshot, hash);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  res.json(getLotRow(dbRow.id));
});

herbarioRouter.post("/bottling-lots/:id/publish", (req, res) => {
  const id = req.params.id;
  const lot = getLotRow(id);
  if (!lot) return res.status(404).json({ error: "lote no encontrado" });
  if (lot.state === "published") return res.json(lot); // idempotente
  if (lot.state !== "closed") {
    return res
      .status(409)
      .json({ error: "solo se publica un lote cerrado" });
  }
  db.prepare(
    `UPDATE demo_publication SET published=1 WHERE lot_id=?`,
  ).run(id);
  res.json(getLotRow(id));
});

// Índice público: solo lotes publicados.
herbarioRouter.get("/herbario", (_req, res) => {
  const rows = db
    .prepare(`${SELECT_LOT} WHERE d.published = 1 ORDER BY b.id`)
    .all() as unknown as LotDbRow[];
  res.json(rows.map(toLotRow));
});

// Ficha pública del lote: payload + hash congelados. registry:'local'
// declara que NO hay anclaje en Stellar — es verificación local solamente.
herbarioRouter.get("/l/:id", (req, res) => {
  const row = db
    .prepare(
      `SELECT snapshot_json, data_hash FROM demo_publication
       WHERE lot_id = ? AND published = 1`,
    )
    .get(req.params.id) as
    | { snapshot_json: string; data_hash: string }
    | undefined;
  if (!row) return res.status(404).json({ error: "ficha no encontrada" });
  res.json({
    payload: JSON.parse(row.snapshot_json),
    dataHash: row.data_hash,
    registry: "local",
  });
});

// QR real (PNG) del enlace público — solo publicados.
herbarioRouter.get("/bottling-lots/:id/qr", async (req, res, next) => {
  try {
    const lot = getLotRow(req.params.id);
    if (!lot || lot.state !== "published") {
      return res.status(404).json({ error: "ficha no disponible" });
    }
    const png = await qrPng(lotUrl(lot.id));
    res
      .set({
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="${lot.id}-ficha-local.png"`,
      })
      .send(png);
  } catch (e) {
    next(e);
  }
});
