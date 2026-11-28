import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { requireSession } from "../services/auth.js";
import { generateCodes, codeHash } from "../services/codes.js";
import { merkleRoot } from "../services/merkle.js";
import { payloadHash } from "../services/hash.js";
import { unitUrl, lotUrl, qrPng } from "../services/qr.js";
import {
  txt,
  badRequest,
  notFound,
  ownedActor,
  ownedHarvest,
  ownedWine,
  ownedLot,
  sourcesSchema,
  per100mlSchema,
  buildLotSnapshot,
  snapshotHash,
  publicLot,
  nextSeqId,
  type LotDb,
} from "./helpers.js";

// ===== Pipeline VINOTRACK_APP: cosecha → vino → embotellado =====
// Todo bajo sesión; cada consulta resuelve la bodega del operador.
// Lo ajeno → 404. Mutaciones: JSON + misma guarda de origen que el demo.
export const lotsRouter = Router();
lotsRouter.use(["/harvest-lots", "/wine-lots", "/bottling-lots"], requireSession);

const isDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const dateStr = txt(10).refine(isDate, "fecha inválida YYYY-MM-DD");

/* ---------- cosechas ---------- */

const harvestSchema = z
  .object({
    farmId: txt(64),
    cepaId: txt(64),
    kg: z.number().positive().max(1_000_000),
    deliveredOn: dateStr,
    brix: z.number().min(0).max(50).optional(),
  })
  .strict();

lotsRouter.get("/harvest-lots", (req, res) => {
  const rows = db
    .prepare(
      `SELECT h.id, h.farm_id, h.cepa_id, h.kg, h.delivered_at, h.brix,
              a.name AS farm, c.name AS cepa
       FROM harvest_lot h
       JOIN actor a ON a.id = h.farm_id
       JOIN actor_owner o ON o.actor_id = a.id
       JOIN cepa c ON c.id = h.cepa_id
       WHERE o.winery_id = ? ORDER BY h.delivered_at DESC`,
    )
    .all(res.locals.wineryId) as Record<string, unknown>[];
  res.json(
    rows.map((r) => ({
      id: r.id, farmId: r.farm_id, cepaId: r.cepa_id,
      kg: r.kg, deliveredOn: r.delivered_at, brix: r.brix ?? null,
      farm: r.farm, cepa: r.cepa,
    })),
  );
});

lotsRouter.get("/harvest-lots/:id", (req, res) => {
  const row = db
    .prepare(
      `SELECT h.id, h.farm_id, h.cepa_id, h.kg, h.delivered_at, h.brix,
              a.name AS farm, c.name AS cepa
       FROM harvest_lot h
       JOIN actor a ON a.id = h.farm_id
       JOIN actor_owner o ON o.actor_id = a.id
       JOIN cepa c ON c.id = h.cepa_id
       WHERE h.id = ? AND o.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as Record<string, unknown> | undefined;
  if (!row) return notFound(res, "cosecha");
  const wines = db
    .prepare(
      `SELECT wl.id, wl.vessel, ws.pct
       FROM wine_lot_source ws JOIN wine_lot wl ON wl.id = ws.wine_lot_id
       WHERE ws.harvest_lot_id = ? AND wl.winery_id = ?
       ORDER BY wl.id`,
    )
    .all(row.id as string, res.locals.wineryId) as Record<string, unknown>[];
  res.json({
    id: row.id, farmId: row.farm_id, cepaId: row.cepa_id,
    kg: row.kg, deliveredOn: row.delivered_at, brix: row.brix ?? null,
    farm: row.farm, cepa: row.cepa,
    usedByWines: wines.map((w) => ({ id: w.id, vessel: w.vessel, pct: w.pct })),
  });
});

lotsRouter.post("/harvest-lots", (req, res) => {
  const parsed = harvestSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const { farmId, cepaId, kg, deliveredOn, brix } = parsed.data;
  const farm = ownedActor(farmId, res.locals.wineryId);
  if (!farm) return notFound(res, "finca");
  if (farm.role !== "farm")
    return res.status(400).json({ error: "la cosecha requiere un actor de rol 'farm'" });
  const cepa = db.prepare(`SELECT id FROM cepa WHERE id = ?`).get(cepaId);
  if (!cepa) return notFound(res, "cepa");
  const id = nextSeqId("harvest_lot", "id", `C-${new Date().getFullYear()}-`);
  db.prepare(
    `INSERT INTO harvest_lot (id, farm_id, cepa_id, kg, delivered_at, brix)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, farmId, cepaId, kg, deliveredOn, brix ?? null);
  res.status(201).json({ id, farmId, cepaId, kg, deliveredOn, brix: brix ?? null });
});

/* ---------- vinos (granel) ---------- */

const wineSchema = z
  .object({
    vessel: txt(80),
    startedOn: dateStr.optional(),
    sources: sourcesSchema,
  })
  .strict();

function insertWineSources(wineId: string, sources: { id: string; pct: number }[], wineryId: string) {
  const ins = db.prepare(
    `INSERT INTO wine_lot_source (wine_lot_id, harvest_lot_id, pct) VALUES (?, ?, ?)`,
  );
  for (const s of sources) {
    if (!ownedHarvest(s.id, wineryId)) throw new Error(`source:${s.id}`);
    ins.run(wineId, s.id, s.pct);
  }
}

lotsRouter.get("/wine-lots", (req, res) => {
  const rows = db
    .prepare(`SELECT id, vessel, started_at FROM wine_lot WHERE winery_id = ? ORDER BY id DESC`)
    .all(res.locals.wineryId) as Record<string, unknown>[];
  const srcStmt = db.prepare(
    `SELECT harvest_lot_id AS id, pct FROM wine_lot_source WHERE wine_lot_id = ?`,
  );
  res.json(
    rows.map((r) => ({
      id: r.id, vessel: r.vessel, startedOn: r.started_at ?? null,
      sources: srcStmt.all(r.id as string),
    })),
  );
});

lotsRouter.get("/wine-lots/:id", (req, res) => {
  const wine = ownedWine(req.params.id, res.locals.wineryId);
  if (!wine) return notFound(res, "vino");
  const sources = db
    .prepare(
      `SELECT ws.harvest_lot_id AS id, ws.pct, hl.kg, hl.delivered_at,
              c.name AS cepa, a.name AS farm
       FROM wine_lot_source ws
       JOIN harvest_lot hl ON hl.id = ws.harvest_lot_id
       JOIN cepa c ON c.id = hl.cepa_id
       JOIN actor a ON a.id = hl.farm_id
       WHERE ws.wine_lot_id = ?
       ORDER BY ws.harvest_lot_id`,
    )
    .all(wine.id as string) as Record<string, unknown>[];
  const bottlingLots = db
    .prepare(
      `SELECT b.id, b.state, b.published, bs.pct
       FROM bottling_lot_source bs
       JOIN bottling_lot b ON b.id = bs.bottling_lot_id
       JOIN product p ON p.id = b.product_id
       WHERE bs.wine_lot_id = ? AND p.winery_id = ?
       ORDER BY b.id`,
    )
    .all(wine.id as string, res.locals.wineryId) as Record<string, unknown>[];
  const analyses = db
    .prepare(`SELECT COUNT(*) AS n FROM wine_analysis WHERE wine_lot_id = ?`)
    .get(wine.id as string) as { n: number };
  res.json({
    id: wine.id,
    vessel: wine.vessel,
    startedOn: wine.started_at ?? null,
    sources: sources.map((s) => ({
      id: s.id, pct: s.pct, kg: s.kg, deliveredOn: s.delivered_at,
      cepa: s.cepa, farm: s.farm,
    })),
    usedByBottlingLots: bottlingLots.map((b) => ({
      id: b.id, pct: b.pct, state: b.state, published: b.published === 1,
    })),
    analysesCount: analyses.n,
  });
});

lotsRouter.post("/wine-lots", (req, res) => {
  const parsed = wineSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const { vessel, startedOn, sources } = parsed.data;
  const id = nextSeqId("wine_lot", "id", `V-${new Date().getFullYear()}-`);
  try {
    db.exec("BEGIN IMMEDIATE");
    db.prepare(
      `INSERT INTO wine_lot (id, winery_id, vessel, started_at) VALUES (?, ?, ?, ?)`,
    ).run(id, res.locals.wineryId, vessel, startedOn ?? null);
    insertWineSources(id, sources, res.locals.wineryId);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    const msg = String(e);
    if (msg.includes("source:")) return notFound(res, "cosecha fuente");
    throw e;
  }
  res.status(201).json({ id, vessel, startedOn: startedOn ?? null, sources });
});

/* ---------- embotellado ---------- */

const bottlingSchema = z
  .object({
    productId: txt(64),
    vintage: z.number().int().min(1900).max(2200),
    plannedQty: z.number().int().min(1).max(1_000_000),
    bottledOn: dateStr,
    sources: sourcesSchema,
    nutrition: per100mlSchema.optional(),
    materials: z.record(z.string().max(200)).optional(),
  })
  .strict();

const SERIALIZED_MAX = 10_000;
const CODE_OVERAGE = 1.02;

function lotSources(lotId: string) {
  return db
    .prepare(
      `SELECT s.wine_lot_id AS wineId, s.pct,
              w.vessel, w.id AS wineLotId,
              (SELECT json_group_array(json_object(
                 'harvestId', ws.harvest_lot_id, 'pct', ws.pct))
               FROM wine_lot_source ws WHERE ws.wine_lot_id = w.id) AS harvests
       FROM bottling_lot_source s JOIN wine_lot w ON w.id = s.wine_lot_id
       WHERE s.bottling_lot_id = ?`,
    )
    .all(lotId) as Record<string, unknown>[];
}

// Procedencia pública: vinos con % y, dentro, sus cosechas con % — sin ids
// de actor, emails, cuentas ni rutas.
function provenanceFor(lotId: string) {
  const wines = lotSources(lotId);
  const out: Record<string, unknown>[] = [];
  for (const w of wines) {
    let harvests: { harvestId: string; pct: number }[] = [];
    try {
      harvests = w.harvests ? JSON.parse(w.harvests as string) : [];
    } catch {
      harvests = [];
    }
    const hlabels: Record<string, unknown>[] = [];
    for (const h of harvests) {
      const row = db
        .prepare(
          `SELECT c.name AS cepa, a.name AS farm
           FROM harvest_lot hl JOIN cepa c ON c.id = hl.cepa_id
           JOIN actor a ON a.id = hl.farm_id WHERE hl.id = ?`,
        )
        .get(h.harvestId) as { cepa: string; farm: string } | undefined;
      hlabels.push({
        kind: "harvest",
        label: row ? `${row.cepa} · ${row.farm}` : "cosecha",
        pct: h.pct,
      });
    }
    out.push({
      kind: "wine",
      label: (w.vessel as string) || (w.wineId as string),
      pct: w.pct,
      sources: hlabels,
    });
  }
  return out;
}

lotsRouter.get("/bottling-lots", (req, res) => {
  const rows = db
    .prepare(
      `SELECT b.id, b.product_id, b.vintage, b.planned_qty, b.actual_qty, b.bottled_at, b.state,
              b.published, b.merkle_root IS NOT NULL AS has_merkle,
              p.name AS product, p.cultivar, p.format_ml
       FROM bottling_lot b JOIN product p ON p.id = b.product_id
       WHERE p.winery_id = ? ORDER BY b.created_at DESC`,
    )
    .all(res.locals.wineryId) as Record<string, unknown>[];
  res.json(
    rows.map((r) => ({
      id: r.id, productId: r.product_id, product: r.product, cultivar: r.cultivar ?? null,
      vintage: r.vintage, plannedQty: r.planned_qty, actualQty: r.actual_qty,
      bottledOn: r.bottled_at, state: r.state,
      published: r.published === 1, hasMerkle: r.has_merkle === 1,
      formatMl: r.format_ml,
    })),
  );
});

lotsRouter.post("/bottling-lots", (req, res) => {
  const parsed = bottlingSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const { productId, vintage, plannedQty, bottledOn, sources, nutrition, materials } = parsed.data;
  const prod = db
    .prepare(`SELECT id FROM product WHERE id = ? AND winery_id = ?`)
    .get(productId, res.locals.wineryId);
  if (!prod) return notFound(res, "producto");
  const year = new Date().getFullYear();
  const id = nextSeqId("bottling_lot", "id", `L-${year}-`);
  try {
    db.exec("BEGIN IMMEDIATE");
    db.prepare(
      `INSERT INTO bottling_lot (id, product_id, planned_qty, bottled_at, vintage, state, nutrition_json, dry_materials_json)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)`,
    ).run(
      id, productId, plannedQty, bottledOn, vintage,
      nutrition ? JSON.stringify(nutrition) : null,
      materials ? JSON.stringify(materials) : null,
    );
    const ins = db.prepare(
      `INSERT INTO bottling_lot_source (bottling_lot_id, wine_lot_id, pct) VALUES (?, ?, ?)`,
    );
    for (const s of sources) {
      if (!ownedWine(s.id, res.locals.wineryId)) throw new Error(`source:${s.id}`);
      ins.run(id, s.id, s.pct);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    if (String(e).includes("source:")) return notFound(res, "vino fuente");
    throw e;
  }
  res.status(201).json({ id, productId, vintage, plannedQty, bottledOn, state: "draft" });
});

lotsRouter.get("/bottling-lots/:id", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  const units = db
    .prepare(`SELECT state, COUNT(*) AS n FROM unit WHERE bottling_lot_id = ? GROUP BY state`)
    .all(lot.id) as { state: string; n: number }[];
  const sources = lotSources(lot.id).map((w) => ({
    wineId: w.wineId, label: w.vessel || w.wineId, pct: w.pct,
  }));
  res.json({
    ...publicLot(lot as LotDb),
    sources,
    units: Object.fromEntries(units.map((u) => [u.state, u.n])),
    dataHash: lot.data_hash,
    merkleRoot: lot.merkle_root,
    snapshot: lot.snapshot_json ? JSON.parse(lot.snapshot_json) : null,
  });
});

const UNIT_STATES = new Set(["generated", "active", "scanned", "opened", "voided", "suspicious"]);

function queryInt(value: unknown, fallback: number, min: number, max: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

lotsRouter.get("/bottling-lots/:id/units", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  const limit = queryInt(req.query.limit, 100, 1, 500);
  const offset = queryInt(req.query.offset, 0, 0, 1_000_000);
  if (limit === null || offset === null)
    return badRequest(res, "paginación inválida");
  if (req.query.state !== undefined && typeof req.query.state !== "string")
    return badRequest(res, "estado de unidad inválido");
  const state = typeof req.query.state === "string" ? req.query.state : undefined;
  if (state !== undefined && !UNIT_STATES.has(state))
    return badRequest(res, "estado de unidad inválido");
  const params: (string | number)[] = [lot.id];
  let where = `bottling_lot_id = ?`;
  if (state) {
    where += ` AND state = ?`;
    params.push(state);
  }
  const total = (
    db.prepare(`SELECT COUNT(*) AS n FROM unit WHERE ${where}`).get(...params) as { n: number }
  ).n;
  const rowParams: (string | number)[] = [lot.id];
  let stateFilter = "1=1";
  if (state) {
    stateFilter = "state = ?";
    rowParams.push(state);
  }
  const rows = db
    .prepare(
      `WITH numbered AS (
         SELECT id, code, code_hash, state, first_scan_at, scan_count,
                ROW_NUMBER() OVER (ORDER BY rowid) AS serial
         FROM unit WHERE bottling_lot_id = ?
       )
       SELECT id, code, code_hash, state, first_scan_at, scan_count, serial
       FROM numbered WHERE ${stateFilter} ORDER BY serial LIMIT ? OFFSET ?`,
    )
    .all(...rowParams, limit, offset) as Record<string, unknown>[];
  res.json({
    lotId: lot.id,
    total,
    limit,
    offset,
    units: rows.map((u) => ({
      id: u.id,
      serial: u.serial,
      code: u.code,
      codeHash: u.code_hash,
      state: u.state,
      firstScanAt: u.first_scan_at ?? null,
      scanCount: u.scan_count,
    })),
  });
});

lotsRouter.delete("/bottling-lots/:id", (req, res, next) => {
  try {
    const lot = ownedLot(req.params.id, res.locals.wineryId);
    if (!lot) return notFound(res, "lote");
    if (lot.state !== "draft" || lot.published === 1)
      return res.status(409).json({ error: "solo se elimina un borrador no publicado" });
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `DELETE FROM invitation WHERE event_id IN (SELECT id FROM chain_event WHERE bottling_lot_id = ?)`,
      ).run(lot.id);
      db.prepare(
        `DELETE FROM event_revocation WHERE event_id IN (SELECT id FROM chain_event WHERE bottling_lot_id = ?)`,
      ).run(lot.id);
      db.prepare(
        `DELETE FROM doc_blob WHERE document_id IN (SELECT id FROM document WHERE bottling_lot_id = ?)`,
      ).run(lot.id);
      db.prepare(`DELETE FROM document WHERE bottling_lot_id = ?`).run(lot.id);
      db.prepare(`DELETE FROM demo_publication WHERE lot_id = ?`).run(lot.id);
      db.prepare(`DELETE FROM g1_receipt WHERE lot_id = ?`).run(lot.id);
      db.prepare(
        `DELETE FROM scan_event WHERE code IN (SELECT code FROM unit WHERE bottling_lot_id = ?)`,
      ).run(lot.id);
      db.prepare(`DELETE FROM unit WHERE bottling_lot_id = ?`).run(lot.id);
      db.prepare(`DELETE FROM bottling_lot_source WHERE bottling_lot_id = ?`).run(lot.id);
      db.prepare(`DELETE FROM chain_event WHERE bottling_lot_id = ?`).run(lot.id);
      const r = db.prepare(`DELETE FROM bottling_lot WHERE id = ?`).run(lot.id);
      if (r.changes !== 1) throw new Error("delete-lot");
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

/* ---------- seriales (unidades) ---------- */

function unitCounts(lotId: string) {
  return db
    .prepare(`SELECT state, COUNT(*) AS n FROM unit WHERE bottling_lot_id = ? GROUP BY state`)
    .all(lotId) as { state: string; n: number }[];
}

lotsRouter.post("/bottling-lots/:id/codes", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  if (lot.state !== "draft" && lot.state !== "bottling")
    return res.status(409).json({ error: "los seriales solo se generan en borrador" });
  if (lot.planned_qty > SERIALIZED_MAX)
    return res.status(400).json({
      error: `lote demasiado grande para serializar (máx. ${SERIALIZED_MAX})`,
    });
  const existing = unitCounts(lot.id);
  if (existing.length > 0) {
    // idempotente: ya generados → devuelve el estado actual
    const total = existing.reduce((a, u) => a + u.n, 0);
    return res.json({
      lotId: lot.id, generated: true, count: total,
      units: Object.fromEntries(existing.map((u) => [u.state, u.n])),
    });
  }
  const count = Math.ceil(lot.planned_qty * CODE_OVERAGE);
  const codes = generateCodes(lot.planned_qty, 2);
  const ins = db.prepare(
    `INSERT INTO unit (id, bottling_lot_id, code, code_hash, state)
     VALUES (?, ?, ?, ?, 'generated')`,
  );
  db.exec("BEGIN IMMEDIATE");
  try {
    codes.slice(0, count).forEach((code, i) => {
      ins.run(`unt-${lot.id}-${String(i + 1).padStart(5, "0")}`, lot.id, code, codeHash(code));
    });
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  res.status(201).json({
    lotId: lot.id, generated: true, count,
    units: { generated: count },
  });
});

const closeSchema = z.object({ actualQty: z.number().int().min(1) }).strict();

lotsRouter.post("/bottling-lots/:id/close", (req, res, next) => {
  try {
    const parsed = closeSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
    const { actualQty } = parsed.data;
    const lot = ownedLot(req.params.id, res.locals.wineryId);
    if (!lot) return notFound(res, "lote");

    // reintento idempotente: mismo snapshot → OK; distinto → 409
    if (lot.state === "closed" || lot.state === "anchored" || lot.state === "exported") {
      if (lot.actual_qty === actualQty) return res.json(publicLot(lot as LotDb));
      return res.status(409).json({ error: "el lote ya fue cerrado con otra cantidad" });
    }
    if (lot.state !== "draft" && lot.state !== "bottling")
      return res.status(409).json({ error: `el lote está ${lot.state}` });
    if (actualQty > lot.planned_qty)
      return res.status(400).json({ error: `actualQty no puede superar lo planificado (${lot.planned_qty})` });

    const units = db
      .prepare(`SELECT id, code, code_hash FROM unit WHERE bottling_lot_id = ? ORDER BY rowid`)
      .all(lot.id) as { id: string; code: string; code_hash: string }[];

    const w = db.prepare(`SELECT legal_name FROM winery WHERE id = ?`).get(lot.winery_id) as { legal_name: string };
    const snap = buildLotSnapshot({
      lot: lot as LotDb,
      wineryName: w.legal_name,
      actualQty,
      bottledOn: lot.bottled_at ?? "",
      sources: provenanceFor(lot.id),
      nutritionOverride: lot.nutrition_json
        ? (JSON.parse(lot.nutrition_json) as Record<string, number>)
        : null,
    });
    const hash = snapshotHash(snap);
    const snapshot = JSON.stringify(snap);

    let root: string | null = null;
    db.exec("BEGIN IMMEDIATE");
    try {
      if (units.length > 0) {
        // activa las primeras actualQty (orden de generación) y anula el resto
        const act = units.slice(0, actualQty);
        const voided = units.slice(actualQty);
        const actStmt = db.prepare(`UPDATE unit SET state='active' WHERE id=?`);
        const voidStmt = db.prepare(`UPDATE unit SET state='voided' WHERE id=?`);
        for (const u of act) actStmt.run(u.id);
        for (const u of voided) voidStmt.run(u.id);
        root = merkleRoot(act.map((u) => u.code));
      }
      db.prepare(
        `UPDATE bottling_lot SET state='closed', actual_qty=?, data_hash=?, merkle_root=?, snapshot_json=? WHERE id=?`,
      ).run(actualQty, hash, root, snapshot, lot.id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.json(publicLot(ownedLot(lot.id, res.locals.wineryId) as LotDb));
  } catch (e) {
    next(e);
  }
});

lotsRouter.post("/bottling-lots/:id/publish", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  if (lot.published === 1) return res.json(publicLot(lot as LotDb));
  if (lot.state !== "closed")
    return res.status(409).json({ error: "solo se publica un lote cerrado" });
  db.prepare(`UPDATE bottling_lot SET published=1 WHERE id=?`).run(lot.id);
  res.json(publicLot(ownedLot(lot.id, res.locals.wineryId) as LotDb));
});

const recallSchema = z.object({ reason: txt(300) }).strict();
lotsRouter.post("/bottling-lots/:id/recall", (req, res) => {
  const parsed = recallSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  if (lot.state === "draft")
    return res.status(409).json({ error: "un borrador no se retira; elimínalo o ciérralo" });
  // idempotente: ya retirada con el mismo motivo → OK sin duplicar evento
  if (lot.state === "recalled") {
    if (lot.recalled_reason === parsed.data.reason)
      return res.json(publicLot(lot as LotDb));
    return res.status(409).json({ error: "el lote ya está retirado con otro motivo" });
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `UPDATE bottling_lot SET state='recalled', recalled_reason=? WHERE id=?`,
    ).run(parsed.data.reason, lot.id);
    // evento de historial — nunca se destruye el pasado
    db.prepare(
      `INSERT INTO chain_event (id, bottling_lot_id, kind, payload_json, event_hash, level)
       VALUES (?, ?, 'recall', ?, ?, 1)`,
    ).run(
      `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      lot.id,
      JSON.stringify({ reason: parsed.data.reason, declaredBy: "bodega" }),
      payloadHash({ lot: lot.id, kind: "recall", reason: parsed.data.reason }),
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  res.json(publicLot(ownedLot(lot.id, res.locals.wineryId) as LotDb));
});

// El anclaje directo no está configurado: siempre honesto, nunca un falso "anclado".
lotsRouter.post(["/bottling-lots/:id/anchor", "/events/:id/anchor"], (_req, res) => {
  res.status(503).json({
    code: "REGISTRY_UNAVAILABLE",
    error: "Contrato de G1 no configurado",
  });
});

// Handoff de solo lectura para cuando G1 exista: datos a anclar, sin firmar.
lotsRouter.get("/bottling-lots/:id/anchor-handoff", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  if (!lot.data_hash)
    return res.status(409).json({ error: "el lote aún no está cerrado" });
  res.json({
    network: "testnet",
    function: "register_batch",
    batchId: codeHash(lot.id), // hash de 32 bytes — el id legible va aparte
    lot: lot.id,
    dataHash: lot.data_hash,
    merkleRoot: lot.merkle_root ?? null,
    wineryAddress: null,
    signed: false,
    note: "NO firmado ni enviado — handoff local para G1",
  });
});

/* ---------- exportaciones ---------- */

const csvCell = (v: unknown) => {
  let s = String(v ?? "");
  // sanitizar celdas fórmula (CSV injection) y comillas
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

lotsRouter.get("/bottling-lots/:id/codes.csv", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  const units = db
    .prepare(
      `SELECT code, state, ROW_NUMBER() OVER (ORDER BY rowid) AS seq
       FROM unit WHERE bottling_lot_id = ? ORDER BY rowid`,
    )
    .all(lot.id) as { code: string; state: string; seq: number }[];
  const lines = ["serial,code,url,state"];
  for (const u of units) {
    // URL absoluta con PUBLIC_BASE_URL — escaneable tal cual desde el CSV
    lines.push([u.seq, u.code, unitUrl(u.code), u.state].map(csvCell).join(","));
  }
  res
    .set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${lot.id}-codigos.csv"`,
    })
    .send("﻿" + lines.join("\r\n"));
});

// QR de la ficha pública del lote — privado, solo publicados.
lotsRouter.get("/bottling-lots/:id/qr", async (req, res, next) => {
  try {
    const lot = ownedLot(req.params.id, res.locals.wineryId);
    if (!lot) return notFound(res, "lote");
    if (lot.published !== 1)
      return res.status(409).json({ error: "el lote aún no está publicado" });
    const { lotUrl, qrPng } = await import("../services/qr.js");
    const png = await qrPng(lotUrl(lot.id));
    res
      .set({
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="${lot.id}-qr.png"`,
      })
      .send(png);
  } catch (e) {
    next(e);
  }
});

// Etiquetas QR imprimibles: grilla fija 3×3 por hoja A4. ?page= elige el
// grupo de unidades; ?per= acota a 1..9 etiquetas por hoja. Lote sin
// seriales → una etiqueta de ficha pública, nunca un PDF vacío.
lotsRouter.get("/bottling-lots/:id/qr.pdf", async (req, res, next) => {
  try {
    const lot = ownedLot(req.params.id, res.locals.wineryId);
    if (!lot) return notFound(res, "lote");
    const PDFDocument = (await import("pdfkit")).default;
    const page = Number.isInteger(Number(req.query.page)) && Number(req.query.page) >= 1
      ? Math.floor(Number(req.query.page)) : 1;
    const per = Number.isInteger(Number(req.query.per)) && Number(req.query.per) >= 1
      ? Math.min(Math.floor(Number(req.query.per)), 9) : 9;
    const offset = (page - 1) * per;
    const units = db
      .prepare(
        `SELECT code FROM unit WHERE bottling_lot_id = ? ORDER BY rowid LIMIT ? OFFSET ?`,
      )
      .all(lot.id, per, offset) as { code: string }[];
    const total = (
      db.prepare(`SELECT COUNT(*) AS n FROM unit WHERE bottling_lot_id = ?`).get(lot.id) as { n: number }
    ).n;

    const doc = new PDFDocument({ size: "A4", margin: 36, autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve) =>
      doc.on("end", () => resolve(Buffer.concat(chunks))),
    );

    // grilla 3 columnas × ceil(per/3) filas — posición por índice de celda
    const cols = 3;
    const rows = Math.ceil(per / cols);
    const usableW = 595.28 - 72;
    const cellW = usableW / cols;
    const cellH = Math.min(190, (842 - 72 - 30) / rows);
    doc.addPage();
    doc.fontSize(12).text(
      units.length
        ? `${lot.id} — etiquetas QR (hoja ${page}, ${units.length} de ${total})`
        : `${lot.id} — ficha pública`,
      { align: "center" },
    );
    doc.moveDown(0.3);

    const labels: { url: string; caption: string }[] = units.length
      ? units.map((u) => ({ url: unitUrl(u.code), caption: u.code }))
      : [{ url: lotUrl(lot.id), caption: lot.id }];
    for (let i = 0; i < labels.length; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = doc.page.margins.left + col * cellW + 6;
      const y = doc.page.margins.top + 30 + row * cellH;
      const png = await qrPng(labels[i].url);
      doc.image(png, x, y, { width: 100 });
      doc.fontSize(7).text(labels[i].caption, x, y + 108, { width: cellW - 12 });
    }
    doc.fontSize(8).text(
      units.length
        ? `Página ${page} · ${total} unidades en total · dominio: ${process.env.PUBLIC_BASE_URL ?? "(sin configurar)"}`
        : "Lote sin seriales: QR de la ficha pública /l/.",
      { align: "center" },
    );
    doc.end();
    const buf = await done;
    res
      .set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${lot.id}-qr-p${page}.pdf"`,
      })
      .send(buf);
  } catch (e) {
    next(e);
  }
});

lotsRouter.get("/bottling-lots/:id/scans", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  const byState = Object.fromEntries(
    (unitCounts(lot.id)).map((u) => [u.state, u.n]),
  );
  const anomalies = db
    .prepare(
      `SELECT code, approx_country, created_at, anomaly FROM scan_event
       WHERE code IN (SELECT code FROM unit WHERE bottling_lot_id = ?)
         AND anomaly IS NOT NULL ORDER BY created_at DESC LIMIT 20`,
    )
    .all(lot.id) as Record<string, unknown>[];
  res.json({ lotId: lot.id, byState, anomalies });
});

lotsRouter.post("/bottling-lots/:id/units/:unitId/open", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  const u = db
    .prepare(`SELECT id, state FROM unit WHERE id = ? AND bottling_lot_id = ?`)
    .get(req.params.unitId, lot.id) as { id: string; state: string } | undefined;
  if (!u) return notFound(res, "unidad");
  if (u.state !== "active" && u.state !== "scanned" && u.state !== "suspicious")
    return res.status(409).json({ error: `la unidad está ${u.state}` });
  db.prepare(`UPDATE unit SET state='opened' WHERE id=?`).run(u.id);
  res.json({ id: u.id, state: "opened" });
});
