import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { db } from "../db.js";

// ===== Auth local VINOTRACK_APP =====
// Sesiones por cookie httpOnly: el servidor guarda solo SHA-256(token).
// Contraseñas: scrypt con sal aleatoria. Nada de esto es deploy-grade:
// un solo proceso, loopback o HTTPS configurado, sin credenciales en git.

const scryptAsync = (
  pw: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  opts: ScryptOptions,
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(pw, salt, keylen, opts, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 64;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(pw, salt, KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(
  pw: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64, "base64url");
  const expected = Buffer.from(hashB64, "base64url");
  const hash = await scryptAsync(pw, salt, expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return hash.length === expected.length && timingSafeEqual(hash, expected);
}

// Hash dummy de formato válido (sal y hash en cero). El login verifica la
// contraseña contra ESTE hash cuando el email no existe o el operador está
// deshabilitado: sin ese scrypt, el tiempo de respuesta delata qué emails
// están registrados (enumeración por timing). La verificación nunca matchea
// porque el contenido almacenado no corresponde a ninguna contraseña real.
export const DUMMY_PASS_HASH = `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(KEYLEN).toString("base64url")}`;

export const sha256hex = (s: string) =>
  createHash("sha256").update(s, "utf8").digest("hex");

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export const SESSION_COOKIE = "vt_session";
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 h

export function sessionCookieFlags(): string {
  const secure =
    (process.env.PUBLIC_BASE_URL ?? "").startsWith("https://") ? "; Secure" : "";
  return `HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure}`;
}

function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = req.headers.cookie;
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    // el token es base64url: sin decodeURIComponent (no hay escapes que
    // resolver y decodificar dos veces corrompería un valor con '%')
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export interface SessionInfo {
  operatorId: string;
  wineryId: string;
  email: string;
  role: string;
}

export function createSession(operatorId: string, wineryId: string): string {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare(
    `INSERT INTO session (token_hash, operator_id, winery_id, expires_at)
     VALUES (?, ?, ?, ?)`,
  ).run(sha256hex(token), operatorId, wineryId, expires);
  return token;
}

export function destroySession(token: string) {
  db.prepare(`DELETE FROM session WHERE token_hash = ?`).run(sha256hex(token));
}

export function lookupSession(token: string): SessionInfo | null {
  const row = db
    .prepare(
      `SELECT s.operator_id, s.winery_id, o.email, o.role, s.expires_at, o.disabled_at
       FROM session s JOIN operator o ON o.id = s.operator_id
       WHERE s.token_hash = ?`,
    )
    .get(sha256hex(token)) as
    | { operator_id: string; winery_id: string; email: string; role: string; expires_at: string; disabled_at: string | null }
    | undefined;
  if (!row) return null;
  if (row.disabled_at) {
    db.prepare(`DELETE FROM session WHERE token_hash = ?`).run(sha256hex(token));
    return null;
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`DELETE FROM session WHERE token_hash = ?`).run(sha256hex(token));
    return null;
  }
  return { operatorId: row.operator_id, wineryId: row.winery_id, email: row.email, role: row.role };
}

// Limpieza periódica de sesiones expiradas: sin ella la tabla crece para
// siempre en instalaciones de larga vida. Corre en segundo plano, cada hora,
// sin bloquear arranque ni requests.
export function startSessionSweeper(): ReturnType<typeof setInterval> | null {
  if (process.env.NODE_ENV === "test") return null;
  const sweep = () => {
    try {
      db.prepare(`DELETE FROM session WHERE expires_at < datetime('now')`).run();
    } catch {
      // la base pudo cerrarse en un shutdown — no hay nada que reportar
    }
  };
  const timer = setInterval(sweep, 60 * 60 * 1000);
  if (typeof timer.unref === "function") timer.unref();
  return timer;
}

export function setSessionCookie(res: Response, token: string) {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; ${sessionCookieFlags()}`);
}

export function clearSessionCookie(res: Response) {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
  );
}

// Middleware: exige sesión válida; deja wineryId/operatorId/role en res.locals.
export function requireSession(req: Request, res: Response, next: NextFunction) {
  const token = parseCookies(req)[SESSION_COOKIE];
  const s = token ? lookupSession(token) : null;
  if (!s) return res.status(401).json({ error: "sesión requerida" });
  res.locals.wineryId = s.wineryId;
  res.locals.operatorId = s.operatorId;
  res.locals.email = s.email;
  res.locals.role = s.role;
  next();
}

// Solo el rol 'admin' gestiona operadores y el perfil sensible de la bodega:
// un operador comprometido no puede bloquear a la empresa entera ni dar de
// alta cuentas nuevas. El resto del panel sigue abierto a ambos roles (MVP).
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (res.locals.role !== "admin")
    return res.status(403).json({ error: "requiere rol administrador" });
  next();
}

// ===== Rate limit en memoria (acotado, por IP, solo fallos) =====
// Sin estado compartido entre procesos: suficiente para demo local.
const buckets = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;

export function rateLimited(
  req: Request,
  res: Response,
  next: NextFunction,
  scope: string,
  max: number,
) {
  const ip = req.ip ?? "?";
  const key = `${scope}:${ip}`;
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt < now) {
    b = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, b);
  }
  // podar entradas viejas para que el mapa no crezca sin límite
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  }
  b.count += 1;
  if (b.count > max) {
    return res
      .status(429)
      .json({ error: "demasiados intentos; espera un minuto" });
  }
  next();
}

// Límites ajustables por entorno (tests locales los suben).
const lim = (env: string, dflt: number) =>
  Math.max(1, Number(process.env[env]) || dflt);
export const loginLimiter = (req: Request, res: Response, next: NextFunction) =>
  rateLimited(req, res, next, "login", lim("RATE_LIMIT_LOGIN", 10));
export const registerLimiter = (req: Request, res: Response, next: NextFunction) =>
  rateLimited(req, res, next, "register", lim("RATE_LIMIT_REGISTER", 5));
export const scanLimiter = (req: Request, res: Response, next: NextFunction) =>
  rateLimited(req, res, next, "scan", lim("RATE_LIMIT_SCAN", 30));

// Registro: en demo local (loopback) abierto; en modo app exige
// REGISTRATION_KEY configurada y coincidente — si no está, deshabilitado.
// LOCAL_SIGNUP=1 es la vía de conveniencia para preview local: SOLO en
// no-producción, host loopback real y PUBLIC_BASE_URL loopback http —
// nunca expone la clave al SPA ni aplica en producción.
function isLoopbackHost(h?: string): boolean {
  return h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "::ffff:127.0.0.1";
}
function isLoopbackUrl(u?: string): boolean {
  try {
    const x = new URL(u ?? "");
    return (x.protocol === "http:" || x.protocol === "https:") && isLoopbackHost(x.hostname);
  } catch {
    return false;
  }
}
export function registrationAllowed(
  req: Request,
  providedKey: string | undefined,
): { ok: boolean; reason?: string } {
  const demo = process.env.HERBARIO_DEMO === "1";
  const app = process.env.VINOTRACK_APP === "1";
  const prod = process.env.NODE_ENV === "production";
  if (demo) return { ok: true }; // loopback single-operator demo
  if (app) {
    if (prod) {
      const need = process.env.REGISTRATION_KEY;
      if (!need) return { ok: false, reason: "registro deshabilitado" };
      if (providedKey !== need) return { ok: false, reason: "clave de registro inválida" };
      return { ok: true };
    }
    // preview local sin clave: solo loopback real en ambos extremos
    if (process.env.LOCAL_SIGNUP === "1" && isLoopbackHost(req.ip) && isLoopbackUrl(process.env.PUBLIC_BASE_URL))
      return { ok: true };
    const need = process.env.REGISTRATION_KEY;
    if (!need) return { ok: false, reason: "registro deshabilitado" };
    if (providedKey !== need) return { ok: false, reason: "clave de registro inválida" };
    return { ok: true };
  }
  return { ok: false, reason: "registro no disponible" };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
