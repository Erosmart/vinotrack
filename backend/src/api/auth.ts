import { Router } from "express";
import { z } from "zod";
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
  loginLimiter,
  registerLimiter,
  newToken,
  sha256hex,
  SESSION_COOKIE,
  SESSION_TTL_MS,
} from "../services/auth.js";
import { txt, badRequest, notFound } from "./helpers.js";
import { g1Config } from "../services/g1.js";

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
      db.prepare(
        `INSERT INTO operator (id, winery_id, email, pass_hash) VALUES (?, ?, ?, ?)`,
      ).run(opId, wineryId, norm, passHash);
      // sesión DENTRO de la misma transacción: alta realmente atómica
      db.prepare(
        `INSERT INTO session (token_hash, operator_id, winery_id, expires_at)
         VALUES (?, ?, ?, ?)`,
      ).run(sha256hex(token), opId, wineryId, expires);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      if (String(e).includes("UNIQUE"))
        return res.status(409).json({ error: "ese email ya está registrado" });
      throw e;
    }
    setSessionCookie(res, token);
    res.status(201).json({
      winery: { id: wineryId, name },
      operator: { id: opId, email: norm },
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
      .prepare(`SELECT id, winery_id, pass_hash FROM operator WHERE email = ?`)
      .get(norm) as
      | { id: string; winery_id: string; pass_hash: string }
      | undefined;
    // MISMA respuesta para email inexistente y password incorrecta:
    // no se filtra qué falló.
    const ok =
      op && (await verifyPassword(parsed.data.password, op.pass_hash));
    if (!ok) return res.status(401).json({ error: "credenciales inválidas" });

    const token = createSession(op.id, op.winery_id);
    setSessionCookie(res, token);
    const w = db
      .prepare(`SELECT legal_name FROM winery WHERE id = ?`)
      .get(op.winery_id) as { legal_name: string };
    res.json({
      winery: { id: op.winery_id, name: w.legal_name },
      operator: { id: op.id, email: norm },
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
  // cuenta pública Stellar configurada para G1 (solo si el servidor la
  // tiene — nunca credenciales ni claves privadas)
  const g1 = g1Config();
  res.json({
    winery: {
      id: s.wineryId,
      name: w?.legal_name ?? "",
      stellarPublicKey: g1 && g1.wineryId === s.wineryId ? g1.wineryPublicKey : null,
    },
    operator: { id: s.operatorId, email: s.email },
  });
});

authRouter.delete("/session", (req, res) => {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) destroySession(token);
  clearSessionCookie(res);
  res.status(204).end();
});
