import { Router } from "express";
import { z } from "zod";
import { StrKey } from "@stellar/stellar-sdk";
import { db } from "../db.js";
import {
  hashPassword,
  verifyPassword,
  normalizeEmail,
  registrationAllowed,
  createSession,
  destroySession,
  lookupSession,
  setSessionCookie,
  clearSessionCookie,
  requireSession,
  requireAdmin,
  loginLimiter,
  registerLimiter,
  newToken,
  sha256hex,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  DUMMY_PASS_HASH,
} from "../services/auth.js";
import { txt, badRequest, notFound } from "./helpers.js";
import { resolveG1 } from "../services/g1.js";
import { ensureWineryIdentity } from "../services/provision.js";

// ===== Auth VINOTRACK_APP: alta de bodega+operador+sesión atómica =====
export const authRouter = Router();

const signupSchema = z
  .object({
    name: txt(120),
    email: z.string().trim().toLowerCase().email().max(200),
    password: z.string().min(8).max(200),
    registrationKey: z.string().max(200).optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(200),
    password: z.string().min(1).max(200),
  })
  .strict();

function parseCookies(req: import("express").Request): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = req.headers.cookie;
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

authRouter.post("/wineries", registerLimiter, async (req, res, next) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos");
    const { name, email, password, registrationKey } = parsed.data;

    const gate = registrationAllowed(req, registrationKey);
    if (!gate.ok) return res.status(403).json({ error: gate.reason ?? "registro no permitido" });

    const norm = normalizeEmail(email);
    const passHash = await hashPassword(password);
    const wineryId = `wy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const opId = `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

    const token = newToken();
    const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`INSERT INTO winery (id, legal_name) VALUES (?, ?)`).run(wineryId, name);
      // el primer operador de la bodega es admin: único rol que gestiona
      // operadores y perfil sensible
      db.prepare(
        `INSERT INTO operator (id, winery_id, email, pass_hash, role) VALUES (?, ?, ?, ?, 'admin')`,
      ).run(opId, wineryId, norm, passHash);
      // sesión DENTRO de la misma transacción: alta realmente atómica
      db.prepare(
        `INSERT INTO session (token_hash, operator_id, winery_id, expires_at)
         VALUES (?, ?, ?, ?)`,
      ).run(sha256hex(token), opId, wineryId, expires);
      // identidad on-chain en la MISMA transacción: la bodega nace con su
      // wallet custodiada, su perfil apunta a ella y su alta en el contrato
      // queda encolada — jamás una bodega sin cuenta ni encolado sin bodega.
      ensureWineryIdentity(wineryId);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      if (String(e).includes("UNIQUE"))
        return res.status(409).json({ error: "ese email ya está registrado" });
      throw e;
    }
    setSessionCookie(res, token);
    const account = db
      .prepare(`SELECT stellar_account FROM winery WHERE id = ?`)
      .get(wineryId) as { stellar_account: string | null };
    res.status(201).json({
      winery: { id: wineryId, name, stellarAccount: account.stellar_account },
      operator: { id: opId, email: norm, role: "admin" },
    });
  } catch (e) {
    next(e);
  }
});

authRouter.post("/session", loginLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos");
    const norm = normalizeEmail(parsed.data.email);
    const op = db
      .prepare(`SELECT id, winery_id, pass_hash, disabled_at, role FROM operator WHERE email = ?`)
      .get(norm) as
      | { id: string; winery_id: string; pass_hash: string; disabled_at: string | null; role: string }
      | undefined;
    // MISMA respuesta para email inexistente, operador deshabilitado y
    // password incorrecta: no se filtra qué falló. Además el scrypt corre
    // SIEMPRE — contra el hash real o contra uno dummy — para que el tiempo
    // de respuesta no delate si el email existe.
    const targetHash = op && !op.disabled_at ? op.pass_hash : DUMMY_PASS_HASH;
    const valid = await verifyPassword(parsed.data.password, targetHash);
    const ok = op && !op.disabled_at && valid;
    if (!ok) return res.status(401).json({ error: "credenciales inválidas" });

    const token = createSession(op.id, op.winery_id);
    setSessionCookie(res, token);
    const w = db
      .prepare(`SELECT legal_name FROM winery WHERE id = ?`)
      .get(op.winery_id) as { legal_name: string };
    res.json({
      winery: { id: op.winery_id, name: w.legal_name },
      operator: { id: op.id, email: norm, role: op.role },
    });
  } catch (e) {
    next(e);
  }
});

authRouter.get("/session", (req, res) => {
  const token = parseCookies(req)[SESSION_COOKIE];
  const s = token ? lookupSession(token) : null;
  if (!s) return res.status(401).json({ error: "sin sesión" });
  const w = db
    .prepare(`SELECT legal_name FROM winery WHERE id = ?`)
    .get(s.wineryId) as { legal_name: string } | undefined;
  // identidad on-chain efectiva: la wallet custodiada es la que firma las
  // escrituras automáticas; si no existe (bodega anterior al pipeline), se
  // cae a la cuenta configurada para G1. Nunca credenciales ni secretos.
  const custodial = db
    .prepare(`SELECT public_key FROM stellar_wallet WHERE owner_kind = 'winery' AND owner_id = ?`)
    .get(s.wineryId) as { public_key: string } | undefined;
  const g1 = resolveG1(s.wineryId);
  res.json({
    winery: {
      id: s.wineryId,
      name: w?.legal_name ?? "",
      stellarPublicKey: custodial?.public_key ?? g1?.wineryPublicKey ?? null,
    },
    operator: { id: s.operatorId, email: s.email, role: s.role },
  });
});

/* ---------- perfil de la bodega ---------- */

interface WineryProfileRow {
  id: string;
  legal_name: string;
  cuit: string | null;
  inv_number: string | null;
  address: string | null;
  stellar_account: string | null;
}

function wineryProfile(wineryId: string) {
  const row = db
    .prepare(`SELECT id, legal_name, cuit, inv_number, address, stellar_account FROM winery WHERE id = ?`)
    .get(wineryId) as WineryProfileRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    name: row.legal_name,
    cuit: row.cuit,
    invNumber: row.inv_number,
    address: row.address,
    stellarAccount: row.stellar_account,
  };
}

const nullableTxt = (max: number) => z.union([txt(max), z.null()]).optional();
const wineryPatchSchema = z
  .object({
    name: txt(120).optional(),
    cuit: nullableTxt(30),
    invNumber: nullableTxt(80),
    address: nullableTxt(240),
    stellarAccount: nullableTxt(64),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "sin cambios");

authRouter.get("/winery", requireSession, (req, res) => {
  const profile = wineryProfile(res.locals.wineryId);
  if (!profile) return notFound(res, "bodega");
  res.json(profile);
});

// el perfil —en particular la cuenta Stellar usada para evidencia G1— es
// dato sensible de la empresa: solo admin lo corrige
authRouter.patch("/winery", requireSession, requireAdmin, (req, res) => {
  const parsed = wineryPatchSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  if (
    parsed.data.stellarAccount !== undefined &&
    parsed.data.stellarAccount !== null &&
    !StrKey.isValidEd25519PublicKey(parsed.data.stellarAccount)
  )
    return badRequest(res, "cuenta pública Stellar inválida");
  const updates: [string, string | null][] = [];
  if (parsed.data.name !== undefined) updates.push(["legal_name", parsed.data.name]);
  if (parsed.data.cuit !== undefined) updates.push(["cuit", parsed.data.cuit]);
  if (parsed.data.invNumber !== undefined) updates.push(["inv_number", parsed.data.invNumber]);
  if (parsed.data.address !== undefined) updates.push(["address", parsed.data.address]);
  if (parsed.data.stellarAccount !== undefined)
    updates.push(["stellar_account", parsed.data.stellarAccount]);
  if (!updates.length) return badRequest(res, "sin cambios");
  db.prepare(
    `UPDATE winery SET ${updates.map(([col]) => `${col} = ?`).join(", ")} WHERE id = ?`,
  ).run(...updates.map(([, value]) => value), res.locals.wineryId);
  res.json(wineryProfile(res.locals.wineryId));
});

/* ---------- operadores de la bodega ---------- */

const operatorSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(200),
    password: z.string().min(8).max(200),
  })
  .strict();

authRouter.get("/operators", requireSession, (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, email, created_at, disabled_at, role FROM operator
       WHERE winery_id = ? ORDER BY created_at, email`,
    )
    .all(res.locals.wineryId) as Record<string, unknown>[];
  res.json(rows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    createdAt: r.created_at,
    disabledAt: r.disabled_at ?? null,
    current: r.id === res.locals.operatorId,
  })));
});

authRouter.post("/operators", requireSession, requireAdmin, async (req, res, next) => {
  try {
    const parsed = operatorSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos");
    const norm = normalizeEmail(parsed.data.email);
    const passHash = await hashPassword(parsed.data.password);
    const id = `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    db.exec("BEGIN IMMEDIATE");
    try {
      const count = (
        db.prepare(`SELECT COUNT(*) AS n FROM operator WHERE winery_id = ?`)
          .get(res.locals.wineryId) as { n: number }
      ).n;
      if (count >= 50) {
        db.exec("ROLLBACK");
        return res.status(409).json({ error: "límite de 50 operadores por bodega" });
      }
      // los operadores creados por un admin entran con rol 'operator':
      // pueden operar el panel pero no gestionar cuentas ni perfil
      db.prepare(
        `INSERT INTO operator (id, winery_id, email, pass_hash, role) VALUES (?, ?, ?, ?, 'operator')`,
      ).run(id, res.locals.wineryId, norm, passHash);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      if (String(e).includes("UNIQUE"))
        return res.status(409).json({ error: "ese email ya está registrado" });
      throw e;
    }
    res.status(201).json({ id, email: norm, role: "operator", disabledAt: null });
  } catch (e) {
    next(e);
  }
});

authRouter.post("/operators/:id/disable", requireSession, requireAdmin, (req, res) => {
  const target = db
    .prepare(`SELECT id, disabled_at, role FROM operator WHERE id = ? AND winery_id = ?`)
    .get(req.params.id, res.locals.wineryId) as { id: string; disabled_at: string | null; role: string } | undefined;
  if (!target) return notFound(res, "operador");
  if (target.id === res.locals.operatorId)
    return res.status(400).json({ error: "no podés deshabilitar tu propio operador" });
  if (target.disabled_at) return res.json({ id: target.id, disabled: true, already: true });
  const active = (
    db.prepare(`SELECT COUNT(*) AS n FROM operator WHERE winery_id = ? AND disabled_at IS NULL`)
      .get(res.locals.wineryId) as { n: number }
  ).n;
  if (active <= 1)
    return res.status(409).json({ error: "no se puede deshabilitar el último operador activo" });
  // protección anti-lockout específica del rol admin: aunque queden
  // operadores activos, sin admin activo nadie puede gestionar cuentas
  // ni corregir el perfil — la bodega quedaría parcialmente bloqueada.
  if (target.role === "admin") {
    const activeAdmins = (
      db.prepare(
        `SELECT COUNT(*) AS n FROM operator
         WHERE winery_id = ? AND disabled_at IS NULL AND role = 'admin'`,
      ).get(res.locals.wineryId) as { n: number }
    ).n;
    if (activeAdmins <= 1)
      return res.status(409).json({ error: "no se puede deshabilitar el último administrador activo" });
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`UPDATE operator SET disabled_at = datetime('now') WHERE id = ?`).run(target.id);
    db.prepare(`DELETE FROM session WHERE operator_id = ?`).run(target.id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  res.json({ id: target.id, disabled: true });
});

authRouter.post("/operators/:id/enable", requireSession, requireAdmin, (req, res) => {
  const target = db
    .prepare(`SELECT id, disabled_at FROM operator WHERE id = ? AND winery_id = ?`)
    .get(req.params.id, res.locals.wineryId) as { id: string; disabled_at: string | null } | undefined;
  if (!target) return notFound(res, "operador");
  if (!target.disabled_at) return res.json({ id: target.id, enabled: true, already: true });
  db.prepare(`UPDATE operator SET disabled_at = NULL WHERE id = ?`).run(target.id);
  res.json({ id: target.id, enabled: true });
});

authRouter.delete("/session", (req, res) => {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) destroySession(token);
  clearSessionCookie(res);
  res.status(204).end();
});
