import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { requireSession } from "../services/auth.js";
import {
  txt,
  badRequest,
  notFound,
  elabelSchema,
  CEPAS_SEED,
} from "./helpers.js";

// ===== Catálogo VINOTRACK_APP (todo bajo sesión, scope por bodega) =====
export const catalogRouter = Router();
// Solo los prefijos propios exigen sesión — un router.use() suelto
// interceptaría TAMBIÉN las rutas públicas montadas después en /api.
catalogRouter.use(["/actors", "/cepas", "/products"], requireSession);

const actorRoles = ["farm", "supplier", "lab", "auditor", "importer"] as const;

const actorSchema = z
  .object({
    name: txt(160),
    role: z.enum(actorRoles),
    location: txt(160).optional(),
    stellarAccount: txt(64).optional(),
  })
  .strict();

catalogRouter.get("/actors", (req, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, a.role, a.name, a.location, a.stellar_account
       FROM actor a JOIN actor_owner o ON o.actor_id = a.id
       WHERE o.winery_id = ? ORDER BY a.name`,
    )
    .all(res.locals.wineryId) as Record<string, unknown>[];
  res.json(
    rows.map((r) => ({
      id: r.id,
      role: r.role,
      name: r.name,
      location: r.location ?? null,
      stellarAccount: r.stellar_account ?? null,
    })),
  );
});

catalogRouter.post("/actors", (req, res) => {
  const parsed = actorSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos");
  const { name, role, location, stellarAccount } = parsed.data;
  const id = `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `INSERT INTO actor (id, role, name, location, stellar_account) VALUES (?, ?, ?, ?, ?)`,
    ).run(id, role, name, location ?? null, stellarAccount ?? null);
    db.prepare(`INSERT INTO actor_owner (actor_id, winery_id) VALUES (?, ?)`).run(
      id,
      res.locals.wineryId,
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  res.status(201).json({ id, role, name, location: location ?? null });
});

// Catálogo cerrado de varietales — global, de solo lectura.
catalogRouter.get("/cepas", (_req, res) => {
  res.json(CEPAS_SEED);
});

const productSchema = z
  .object({
    name: txt(160),
    cultivar: txt(80),
    formatMl: z.number().int().min(50).max(3000),
    region: txt(120).optional(),
    elabel: elabelSchema,
  })
  .strict();

catalogRouter.get("/products", (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, cultivar, format_ml, ig, elabel_template_json
       FROM product WHERE winery_id = ? ORDER BY name`,
    )
    .all(res.locals.wineryId) as Record<string, unknown>[];
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      cultivar: r.cultivar ?? null,
      formatMl: r.format_ml,
      region: r.ig ?? null,
      elabel: r.elabel_template_json ? JSON.parse(r.elabel_template_json as string) : null,
    })),
  );
});

catalogRouter.post("/products", (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success)
    return badRequest(res, "datos inválidos", parsed.error.issues);
  const { name, cultivar, formatMl, region, elabel } = parsed.data;
  // la cepa declarada debe existir en el catálogo — nunca texto libre
  if (cultivar) {
    const cepa = db.prepare(`SELECT id FROM cepa WHERE name = ?`).get(cultivar);
    if (!cepa) return res.status(400).json({ error: "cepa fuera del catálogo" });
  }
  const id = `prod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    `INSERT INTO product (id, winery_id, name, cultivar, composition_json, format_ml, ig, elabel_template_json)
     VALUES (?, ?, ?, ?, '[]', ?, ?, ?)`,
  ).run(id, res.locals.wineryId, name, cultivar, formatMl, region ?? null, JSON.stringify(elabel));
  res.status(201).json({ id, name, cultivar, formatMl, region: region ?? null });
});

catalogRouter.get("/products/:id", (req, res) => {
  const row = db
    .prepare(
      `SELECT id, name, cultivar, format_ml, ig, elabel_template_json
       FROM product WHERE id = ? AND winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as Record<string, unknown> | undefined;
  if (!row) return notFound(res, "producto");
  res.json({
    id: row.id,
    name: row.name,
    cultivar: row.cultivar ?? null,
    formatMl: row.format_ml,
    region: row.ig ?? null,
    elabel: row.elabel_template_json ? JSON.parse(row.elabel_template_json as string) : null,
  });
});
