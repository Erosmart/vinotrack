import { Router } from "express";
import { z } from "zod";
import { StrKey } from "@stellar/stellar-sdk";
import { db } from "../db.js";
import { ensureActorIdentity } from "../services/provision.js";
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
const validStellarAccount = (value: string | null | undefined) =>
  value == null || StrKey.isValidEd25519PublicKey(value);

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
  if (!validStellarAccount(stellarAccount))
    return badRequest(res, "cuenta pública Stellar inválida");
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
    // identidad on-chain del actor: wallet custodiada + alta en el contrato
    // encolada en la misma transacción — sus atestaciones las firma esta cuenta.
    ensureActorIdentity(id, role);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  const effective = db
    .prepare(`SELECT stellar_account FROM actor WHERE id = ?`)
    .get(id) as { stellar_account: string | null };
  res.status(201).json({ id, role, name, location: location ?? null, stellarAccount: effective.stellar_account });
});

function actorOut(row: Record<string, unknown>) {
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    location: row.location ?? null,
    stellarAccount: row.stellar_account ?? null,
  };
}

const nullableTxt = (max: number) => z.union([txt(max), z.null()]).optional();
const actorPatchSchema = z
  .object({
    name: txt(160).optional(),
    role: z.enum(actorRoles).optional(),
    location: nullableTxt(160),
    stellarAccount: nullableTxt(64),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "sin cambios");

catalogRouter.get("/actors/:id", (req, res) => {
  const row = db
    .prepare(
      `SELECT a.id, a.role, a.name, a.location, a.stellar_account
       FROM actor a JOIN actor_owner o ON o.actor_id = a.id
       WHERE a.id = ? AND o.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as Record<string, unknown> | undefined;
  if (!row) return notFound(res, "actor");
  res.json(actorOut(row));
});

catalogRouter.patch("/actors/:id", (req, res) => {
  const parsed = actorPatchSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const owned = db
    .prepare(
      `SELECT a.id FROM actor a JOIN actor_owner o ON o.actor_id = a.id
       WHERE a.id = ? AND o.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId);
  if (!owned) return notFound(res, "actor");
  if (!validStellarAccount(parsed.data.stellarAccount))
    return badRequest(res, "cuenta pública Stellar inválida");
  const updates: [string, string | null][] = [];
  if (parsed.data.name !== undefined) updates.push(["name", parsed.data.name]);
  if (parsed.data.role !== undefined) updates.push(["role", parsed.data.role]);
  if (parsed.data.location !== undefined) updates.push(["location", parsed.data.location]);
  if (parsed.data.stellarAccount !== undefined) updates.push(["stellar_account", parsed.data.stellarAccount]);
  if (!updates.length) return badRequest(res, "sin cambios");
  db.prepare(
    `UPDATE actor SET ${updates.map(([col]) => `${col} = ?`).join(", ")} WHERE id = ?`,
  ).run(...updates.map(([, value]) => value), req.params.id);
  const row = db
    .prepare(`SELECT id, role, name, location, stellar_account FROM actor WHERE id = ?`)
    .get(req.params.id) as Record<string, unknown>;
  res.json(actorOut(row));
});

// Catálogo cerrado de varietales — global, de solo lectura.
catalogRouter.get("/cepas", (_req, res) => {
  res.json(CEPAS_SEED);
});

const productSchema = z
  .object({
    name: txt(160),
    cultivar: txt(80).optional(),
    formatMl: z.number().int().min(50).max(3000),
    region: txt(120).optional(),
    elabel: elabelSchema,
  })
  .strict();

function productOut(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    cultivar: row.cultivar ?? null,
    formatMl: row.format_ml,
    region: row.ig ?? null,
    elabel: row.elabel_template_json ? JSON.parse(row.elabel_template_json as string) : null,
  };
}

catalogRouter.get("/products", (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, cultivar, format_ml, ig, elabel_template_json
       FROM product WHERE winery_id = ? ORDER BY name`,
    )
    .all(res.locals.wineryId) as Record<string, unknown>[];
  res.json(rows.map(productOut));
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
  ).run(id, res.locals.wineryId, name, cultivar ?? null, formatMl, region ?? null, JSON.stringify(elabel));
  res.status(201).json({ id, name, cultivar: cultivar ?? null, formatMl, region: region ?? null, elabel });
});

catalogRouter.get("/products/:id", (req, res) => {
  const row = db
    .prepare(
      `SELECT id, name, cultivar, format_ml, ig, elabel_template_json
       FROM product WHERE id = ? AND winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as Record<string, unknown> | undefined;
  if (!row) return notFound(res, "producto");
  res.json(productOut(row));
});

const productPatchSchema = z
  .object({
    name: txt(160).optional(),
    cultivar: nullableTxt(80),
    formatMl: z.number().int().min(50).max(3000).optional(),
    region: nullableTxt(120),
    elabel: elabelSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "sin cambios");

catalogRouter.patch("/products/:id", (req, res) => {
  const parsed = productPatchSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const owned = db
    .prepare(`SELECT id FROM product WHERE id = ? AND winery_id = ?`)
    .get(req.params.id, res.locals.wineryId);
  if (!owned) return notFound(res, "producto");
  if (parsed.data.cultivar) {
    const cepa = db.prepare(`SELECT id FROM cepa WHERE name = ?`).get(parsed.data.cultivar);
    if (!cepa) return res.status(400).json({ error: "cepa fuera del catálogo" });
  }
  const updates: [string, string | number | null][] = [];
  if (parsed.data.name !== undefined) updates.push(["name", parsed.data.name]);
  if (parsed.data.cultivar !== undefined) updates.push(["cultivar", parsed.data.cultivar]);
  if (parsed.data.formatMl !== undefined) updates.push(["format_ml", parsed.data.formatMl]);
  if (parsed.data.region !== undefined) updates.push(["ig", parsed.data.region]);
  if (parsed.data.elabel !== undefined) updates.push(["elabel_template_json", JSON.stringify(parsed.data.elabel)]);
  if (!updates.length) return badRequest(res, "sin cambios");
  db.prepare(
    `UPDATE product SET ${updates.map(([col]) => `${col} = ?`).join(", ")} WHERE id = ?`,
  ).run(...updates.map(([, value]) => value), req.params.id);
  const row = db
    .prepare(
      `SELECT id, name, cultivar, format_ml, ig, elabel_template_json
       FROM product WHERE id = ? AND winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as Record<string, unknown>;
  res.json(productOut(row));
});
