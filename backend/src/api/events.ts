import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { requireSession, newToken, sha256hex } from "../services/auth.js";
import { payloadHash, fileHash } from "../services/hash.js";
import { txt,
  badRequest,
  notFound,
  ownedActor,
  ownedLot,
  ownedWine,
  dateStr,
} from "./helpers.js";
import { batchIdHash } from "../services/hash.js";
import { enqueueWrite, chainWritesEnabled, EVENT_KIND_CHAIN } from "../services/chain.js";
import { ensureWineryIdentity, ensureActorIdentity } from "../services/provision.js";

// ===== Documentos + eventos + invitaciones VINOTRACK_APP =====
export const eventsRouter = Router();
// Prefijos propios solamente: /invitations es público (router aparte).
eventsRouter.use(
  ["/bottling-lots", "/wine-lots", "/wine-analyses", "/documents", "/events"],
  requireSession,
);

const MAX_PDF = 2 * 1024 * 1024; // 2 MiB decodificado

function decodePdf(b64: string): Buffer | null {
  if (!/^[A-Za-z0-9+/=\s]+$/.test(b64)) return null;
  const buf = Buffer.from(b64.replace(/\s+/g, ""), "base64");
  if (buf.length === 0 || buf.length > MAX_PDF) return null;
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") return null;
  return buf;
}

/* ---------- cuotas por tenant ----------
   Sin límites, una sola bodega llenaría el disco SQLite del servidor.
   Valores de MVP ajustables por entorno; los conteos son por recurso y el
   storage es global de la bodega (PDFs de documentos + análisis). */
const quota = (env: string, dflt: number) =>
  Math.max(1, Number(process.env[env]) || dflt);
const MAX_DOCS_PER_LOT = () => quota("QUOTA_DOCS_PER_LOT", 50);
const MAX_ANALYSES_PER_WINE = () => quota("QUOTA_ANALYSES_PER_WINE", 50);
const MAX_EVENTS_PER_LOT = () => quota("QUOTA_EVENTS_PER_LOT", 100);
const MAX_INVITES_PER_EVENT = () => quota("QUOTA_INVITES_PER_EVENT", 20);
const MAX_STORAGE_BYTES = () => quota("QUOTA_STORAGE_BYTES", 500 * 1024 * 1024);

function wineryStorageBytes(wineryId: string): number {
  const row = db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(LENGTH(b.data)), 0) FROM doc_blob b
           JOIN document d ON d.id = b.document_id
           JOIN bottling_lot bl ON bl.id = d.bottling_lot_id
           JOIN product p ON p.id = bl.product_id
           WHERE p.winery_id = ?)
       + (SELECT COALESCE(SUM(LENGTH(wb.data)), 0) FROM wine_analysis_blob wb
           JOIN wine_analysis wa ON wa.id = wb.analysis_id
           JOIN wine_lot wl ON wl.id = wa.wine_lot_id
           WHERE wl.winery_id = ?) AS total`,
    )
    .get(wineryId, wineryId) as { total: number };
  return row.total;
}

function storageExceeded(wineryId: string, extraBytes: number): boolean {
  return wineryStorageBytes(wineryId) + extraBytes > MAX_STORAGE_BYTES();
}

const docSchema = z
  .object({
    type: z.enum(["vi1", "lab_analysis", "invoice", "conformity", "ig_cert", "remito"]),
    pdfBase64: z.string().min(16),
    number: txt(80).optional(),
    issuedAt: dateStr.optional(),
  })
  .strict();

/* ---------- documentos del lote de embotellado ---------- */

eventsRouter.post("/bottling-lots/:id/docs", (req, res, next) => {
  try {
    const lot = ownedLot(req.params.id, res.locals.wineryId);
    if (!lot) return notFound(res, "lote");
    const parsed = docSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
    const buf = decodePdf(parsed.data.pdfBase64);
    if (!buf) return badRequest(res, "PDF inválido (magic %PDF-, máx. 2 MiB)");
    const docCount = (
      db.prepare(`SELECT COUNT(*) AS n FROM document WHERE bottling_lot_id = ?`)
        .get(lot.id) as { n: number }
    ).n;
    if (docCount >= MAX_DOCS_PER_LOT())
      return res.status(409).json({ error: `límite de ${MAX_DOCS_PER_LOT()} documentos por lote` });
    if (storageExceeded(res.locals.wineryId, buf.length))
      return res.status(409).json({ error: "cuota de almacenamiento de la bodega excedida" });
    const docId = `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const hash = fileHash(buf);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `INSERT INTO document (id, bottling_lot_id, type, number, issued_at, file_ref, doc_hash, state, created_at)
         VALUES (?, ?, ?, ?, ?, 'local-blob', ?, 'uploaded', datetime('now'))`,
      ).run(docId, lot.id, parsed.data.type, parsed.data.number ?? null, parsed.data.issuedAt ?? null, hash);
      db.prepare(`INSERT INTO doc_blob (document_id, data) VALUES (?, ?)`).run(docId, buf);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.status(201).json({ id: docId, type: parsed.data.type, docHash: hash, state: "uploaded" });
  } catch (e) {
    next(e);
  }
});

eventsRouter.get("/bottling-lots/:id/docs", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  const docs = db
    .prepare(
      `SELECT id, type, number, issued_at, doc_hash, state,
              revoked_at, revoked_reason,
              COALESCE(created_at, '') AS created_at
       FROM document WHERE bottling_lot_id = ? ORDER BY rowid DESC`,
    )
    .all(lot.id) as Record<string, unknown>[];
  // análisis de laboratorio de los VINOS que alimentaron este lote —
  // el análisis existe antes del embotellado y se expone como metadato.
  const analyses = db
    .prepare(
      `SELECT DISTINCT wa.id, wa.number, wa.issued_at, wa.doc_hash, wa.created_at,
              wl.vessel AS wine_vessel, wl.id AS wine_lot_id
       FROM wine_analysis wa
       JOIN wine_lot wl ON wl.id = wa.wine_lot_id
       JOIN bottling_lot_source bls ON bls.wine_lot_id = wl.id
       WHERE bls.bottling_lot_id = ? AND wl.winery_id = ?
       ORDER BY wa.created_at DESC`,
    )
    .all(lot.id, res.locals.wineryId) as Record<string, unknown>[];
  res.json({
    documents: docs.map((d) => ({
      ...d,
      state: d.revoked_at ? "revoked" : d.state,
      revokedAt: d.revoked_at ?? null,
      revokedReason: d.revoked_reason ?? null,
    })),
    wineAnalyses: analyses.map((a) => ({
      id: a.id, type: "lab_analysis", number: a.number ?? null,
      issuedAt: a.issued_at ?? null, docHash: a.doc_hash,
      createdAt: a.created_at, state: "uploaded",
      source: { kind: "wine_lot", id: a.wine_lot_id, label: a.wine_vessel },
    })),
  });
});

// descarga privada — solo dueño, attachment, nunca pública
eventsRouter.get("/documents/:id/download", (req, res) => {
  const doc = db
    .prepare(
      `SELECT d.id, d.type, d.number, d.doc_hash, d.bottling_lot_id, b.data AS doc_blob
       FROM document d JOIN doc_blob b ON b.document_id = d.id
       JOIN bottling_lot bl ON bl.id = d.bottling_lot_id
       JOIN product p ON p.id = bl.product_id
       WHERE d.id = ? AND p.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as
    | { id: string; type: string; number: string | null; doc_hash: string; bottling_lot_id: string; doc_blob: Uint8Array }
    | undefined;
  if (!doc) return notFound(res, "documento");
  const safeName = `${doc.bottling_lot_id}-${doc.type}${doc.number ? `-${doc.number.replace(/[^\w-]/g, "")}` : ""}.pdf`;
  res
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "X-Doc-Sha256": doc.doc_hash,
    })
    .send(Buffer.from(doc.doc_blob));
});

// Invalidación de un PDF subido por error: jamás borra el archivo ni su
// hash (la evidencia de auditoría se preserva) — lo marca como revocado
// con motivo. Idempotente.
const docRevokeSchema = z.object({ reason: txt(300) }).strict();
eventsRouter.post("/documents/:id/revoke", (req, res) => {
  const parsed = docRevokeSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const doc = db
    .prepare(
      `SELECT d.id, d.revoked_at FROM document d
       JOIN bottling_lot bl ON bl.id = d.bottling_lot_id
       JOIN product p ON p.id = bl.product_id
       WHERE d.id = ? AND p.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as { id: string; revoked_at: string | null } | undefined;
  if (!doc) return notFound(res, "documento");
  if (doc.revoked_at) return res.json({ id: doc.id, revoked: true, already: true });
  db.prepare(
    `UPDATE document SET revoked_at = datetime('now'), revoked_reason = ?, state = 'revoked' WHERE id = ?`,
  ).run(parsed.data.reason, doc.id);
  res.json({ id: doc.id, revoked: true });
});

/* ---------- análisis de laboratorio del VINO (antes del embotellado) -- */

const analysisSchema = z
  .object({
    pdfBase64: z.string().min(16),
    number: txt(80).optional(),
    issuedAt: dateStr.optional(),
  })
  .strict();

eventsRouter.post("/wine-lots/:id/analysis", (req, res, next) => {
  try {
    const wine = ownedWine(req.params.id, res.locals.wineryId);
    if (!wine) return notFound(res, "vino");
    const parsed = analysisSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
    const buf = decodePdf(parsed.data.pdfBase64);
    if (!buf) return badRequest(res, "PDF inválido (magic %PDF-, máx. 2 MiB)");
    const analysisCount = (
      db.prepare(`SELECT COUNT(*) AS n FROM wine_analysis WHERE wine_lot_id = ?`)
        .get(wine.id as string) as { n: number }
    ).n;
    if (analysisCount >= MAX_ANALYSES_PER_WINE())
      return res.status(409).json({ error: `límite de ${MAX_ANALYSES_PER_WINE()} análisis por vino` });
    if (storageExceeded(res.locals.wineryId, buf.length))
      return res.status(409).json({ error: "cuota de almacenamiento de la bodega excedida" });
    const id = `wa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const hash = fileHash(buf);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `INSERT INTO wine_analysis (id, wine_lot_id, number, issued_at, doc_hash)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(id, wine.id as string, parsed.data.number ?? null, parsed.data.issuedAt ?? null, hash);
      db.prepare(`INSERT INTO wine_analysis_blob (analysis_id, data) VALUES (?, ?)`).run(id, buf);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.status(201).json({ id, type: "lab_analysis", docHash: hash, state: "uploaded" });
  } catch (e) {
    next(e);
  }
});

eventsRouter.get("/wine-lots/:id/analyses", (req, res) => {
  const wine = ownedWine(req.params.id, res.locals.wineryId);
  if (!wine) return notFound(res, "vino");
  const rows = db
    .prepare(
      `SELECT id, number, issued_at, doc_hash, created_at, revoked_at, revoked_reason
       FROM wine_analysis WHERE wine_lot_id = ? ORDER BY created_at DESC`,
    )
    .all(wine.id as string) as Record<string, unknown>[];
  res.json(rows);
});

eventsRouter.get("/wine-analyses/:id/download", (req, res) => {
  const a = db
    .prepare(
      `SELECT wa.id, wa.number, wa.doc_hash, wa.wine_lot_id, b.data AS blob
       FROM wine_analysis wa JOIN wine_analysis_blob b ON b.analysis_id = wa.id
       JOIN wine_lot wl ON wl.id = wa.wine_lot_id
       WHERE wa.id = ? AND wl.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as
    | { id: string; number: string | null; doc_hash: string; wine_lot_id: string; blob: Uint8Array }
    | undefined;
  if (!a) return notFound(res, "análisis");
  const safeName = `${a.wine_lot_id}-analisis${a.number ? `-${a.number.replace(/[^\w-]/g, "")}` : ""}.pdf`;
  res
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "X-Doc-Sha256": a.doc_hash,
    })
    .send(Buffer.from(a.blob));
});

// invalidación de un análisis subido por error — mismo criterio que docs
eventsRouter.post("/wine-analyses/:id/revoke", (req, res) => {
  const parsed = docRevokeSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const a = db
    .prepare(
      `SELECT wa.id, wa.revoked_at FROM wine_analysis wa
       JOIN wine_lot wl ON wl.id = wa.wine_lot_id
       WHERE wa.id = ? AND wl.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as { id: string; revoked_at: string | null } | undefined;
  if (!a) return notFound(res, "análisis");
  if (a.revoked_at) return res.json({ id: a.id, revoked: true, already: true });
  db.prepare(
    `UPDATE wine_analysis SET revoked_at = datetime('now'), revoked_reason = ? WHERE id = ?`,
  ).run(parsed.data.reason, a.id);
  res.json({ id: a.id, revoked: true });
});

/* ---------- eventos de cadena (declarados por la bodega, nivel 1) ---- */

const EVENT_KINDS = [
  "harvest", "elaboration", "aging", "analysis", "bottling",
  "export", "import", "cert", "recall", "note",
] as const;

const eventSchema = z
  .object({
    lotId: txt(64),
    kind: z.enum(EVENT_KINDS),
    description: txt(500),
    actorId: txt(64).optional(),
  })
  .strict();


/* Encola la escritura add_event on-chain para un evento. Solo si:
   - el pipeline está habilitado y el lote está publicado (el batch ya existe
     on-chain o va camino — la cola FIFO por cuenta garantiza el orden),
   - el kind tiene equivalente en el contrato (recall va por recall_batch).
   Llamar SIEMPRE dentro de transacción SQLite. */
function enqueueEventWrite(
  lot: { id: string; published: number },
  eventId: string,
  kind: string,
  eventHash: string,
  wineryId: string,
) {
  if (!chainWritesEnabled() || lot.published !== 1) return;
  const chainKind = EVENT_KIND_CHAIN[kind];
  if (!chainKind) return;
  const account = ensureWineryIdentity(wineryId);
  enqueueWrite("add_event", eventId, {
    batchId: batchIdHash(account, lot.id),
    eventHash,
    kind: chainKind,
    docHash: null,
    author: account,
  });
}

// Al publicar un lote con eventos preexistentes, sus escrituras se encolan
// detrás del register_batch (orden FIFO por cuenta lo garantiza).
export function enqueueLotEventWrites(lotId: string, published: number, wineryId: string) {
  if (!chainWritesEnabled() || published !== 1) return;
  const rows = db
    .prepare(`SELECT id, kind, event_hash FROM chain_event WHERE bottling_lot_id = ? ORDER BY created_at, id`)
    .all(lotId) as { id: string; kind: string; event_hash: string }[];
  for (const ev of rows) {
    enqueueEventWrite({ id: lotId, published }, ev.id, ev.kind, ev.event_hash, wineryId);
  }
}

eventsRouter.post("/events", (req, res, next) => {
  try {
    const parsed = eventSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
    const { lotId, kind, description, actorId } = parsed.data;
    const lot = ownedLot(lotId, res.locals.wineryId);
    if (!lot) return notFound(res, "lote");
    if (actorId && !ownedActor(actorId, res.locals.wineryId))
      return notFound(res, "actor");
    const eventCount = (
      db.prepare(`SELECT COUNT(*) AS n FROM chain_event WHERE bottling_lot_id = ?`)
        .get(lotId) as { n: number }
    ).n;
    if (eventCount >= MAX_EVENTS_PER_LOT())
      return res.status(409).json({ error: `límite de ${MAX_EVENTS_PER_LOT()} eventos por lote` });
    const id = `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const payload = { description, actorId: actorId ?? null, declaredBy: "bodega" };
    const eventHash = payloadHash({ lotId, kind, ...payload });
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `INSERT INTO chain_event (id, bottling_lot_id, kind, payload_json, event_hash, actor_id, level)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
      ).run(id, lotId, kind, JSON.stringify(payload), eventHash, actorId ?? null);
      enqueueEventWrite(lot as { id: string; published: number }, id, kind, eventHash, res.locals.wineryId);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.status(201).json({ id, lotId, kind, level: 1, state: "declared" });
  } catch (e) {
    next(e);
  }
});

eventsRouter.get("/bottling-lots/:id/events", (req, res) => {
  const lot = ownedLot(req.params.id, res.locals.wineryId);
  if (!lot) return notFound(res, "lote");
  const rows = db
    .prepare(
      `SELECT e.id, e.kind, e.payload_json, e.event_hash, e.level, e.revoked, e.created_at,
              a.name AS actor_name, a.role AS actor_role,
              (SELECT COUNT(*) FROM event_revocation r WHERE r.event_id = e.id) AS revocations
       FROM chain_event e LEFT JOIN actor a ON a.id = e.actor_id
       WHERE e.bottling_lot_id = ? ORDER BY e.created_at`,
    )
    .all(lot.id) as Record<string, unknown>[];
  res.json(
    rows.map((r) => ({
      id: r.id, kind: r.kind, level: r.level, revoked: r.revoked === 1,
      createdAt: r.created_at, eventHash: r.event_hash,
      actor: r.actor_name ? { name: r.actor_name, role: r.actor_role } : null,
      payload: r.payload_json ? JSON.parse(r.payload_json as string) : null,
      revocations: r.revocations,
    })),
  );
});

// Revocación idempotente: repetir con el mismo motivo no apila historia.
const revokeSchema = z.object({ reason: txt(300) }).strict();
eventsRouter.post("/events/:id/revoke", (req, res) => {
  const parsed = revokeSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
  const ev = db
    .prepare(
      `SELECT e.id, e.bottling_lot_id, e.revoked FROM chain_event e
       JOIN bottling_lot b ON b.id = e.bottling_lot_id
       JOIN product p ON p.id = b.product_id
       WHERE e.id = ? AND p.winery_id = ?`,
    )
    .get(req.params.id, res.locals.wineryId) as
    | { id: string; bottling_lot_id: string; revoked: number }
    | undefined;
  if (!ev) return notFound(res, "evento");
  if (ev.revoked === 1) return res.json({ id: ev.id, revoked: true, already: true });
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`UPDATE chain_event SET revoked=1 WHERE id=?`).run(ev.id);
    db.prepare(
      `INSERT INTO event_revocation (event_id, reason) VALUES (?, ?)`,
    ).run(ev.id, parsed.data.reason);
    // las invitaciones vivas de este evento quedan invalidadas
    db.prepare(`UPDATE invitation SET revoked=1 WHERE event_id=?`).run(ev.id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  res.json({ id: ev.id, revoked: true });
});

/* ---------- invitaciones de un solo uso (acuse local, NO firma) ------- */

function ownedEvent(eventId: string, wineryId: string) {
  return db
    .prepare(
      `SELECT e.id, e.actor_id, e.revoked FROM chain_event e
       JOIN bottling_lot b ON b.id = e.bottling_lot_id
       JOIN product p ON p.id = b.product_id
       WHERE e.id = ? AND p.winery_id = ?`,
    )
    .get(eventId, wineryId) as
    | { id: string; actor_id: string | null; revoked: number }
    | undefined;
}

const inviteSchema = z.object({ actorId: txt(64) }).strict();
eventsRouter.post("/events/:id/invitations", (req, res, next) => {
  try {
    const parsed = inviteSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, "datos inválidos", parsed.error.issues);
    const ev = ownedEvent(req.params.id, res.locals.wineryId);
    if (!ev) return notFound(res, "evento");
    if (ev.revoked === 1)
      return res.status(409).json({ error: "el evento está revocado" });
    // si el evento ya declara actor, la invitación va dirigida a ESE actor
    if (ev.actor_id && ev.actor_id !== parsed.data.actorId)
      return res.status(400).json({ error: "el evento ya está ligado a otro actor" });
    if (!ownedActor(parsed.data.actorId, res.locals.wineryId))
      return notFound(res, "actor");
    const inviteCount = (
      db.prepare(`SELECT COUNT(*) AS n FROM invitation WHERE event_id = ?`)
        .get(ev.id) as { n: number }
    ).n;
    if (inviteCount >= MAX_INVITES_PER_EVENT())
      return res.status(409).json({ error: `límite de ${MAX_INVITES_PER_EVENT()} invitaciones por evento` });

    const token = newToken();
    const expires = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    db.prepare(
      `INSERT INTO invitation (token_hash, event_id, actor_id, created_by, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(sha256hex(token), ev.id, parsed.data.actorId, res.locals.operatorId, expires);
    // el token solo se muestra una vez; en DB queda su hash
    res.status(201).json({ token, expiresAt: expires });
  } catch (e) {
    next(e);
  }
});

// Revocación individual de UNA invitación sin revocar todo el evento.
// El operador presenta el token que guardó al crearla — en DB solo vive su
// hash, así que el token es la única referencia posible. Idempotente.
const inviteRevokeSchema = z.object({ token: z.string().min(10).max(200) }).strict();
eventsRouter.post("/invitations/revoke", requireSession, (req, res) => {
  const parsed = inviteRevokeSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "datos inválidos");
  const inv = db
    .prepare(
      `SELECT i.token_hash, i.revoked FROM invitation i
       JOIN chain_event e ON e.id = i.event_id
       JOIN bottling_lot b ON b.id = e.bottling_lot_id
       JOIN product p ON p.id = b.product_id
       WHERE i.token_hash = ? AND p.winery_id = ?`,
    )
    .get(sha256hex(parsed.data.token), res.locals.wineryId) as
    | { token_hash: string; revoked: number }
    | undefined;
  if (!inv) return notFound(res, "invitación");
  if (inv.revoked === 1) return res.json({ revoked: true, already: true });
  db.prepare(`UPDATE invitation SET revoked = 1 WHERE token_hash = ?`).run(inv.token_hash);
  res.json({ revoked: true });
});

// Portal público de la invitación — mínima divulgación
export const invitationsRouter = Router();

function invitationState(token: string) {
  return db
    .prepare(
      `SELECT i.expires_at, i.acknowledged_at, i.revoked, e.kind, e.payload_json,
              e.bottling_lot_id, e.revoked AS event_revoked,
              a.name AS actor_name, a.role AS actor_role
       FROM invitation i
       JOIN chain_event e ON e.id = i.event_id
       JOIN actor a ON a.id = i.actor_id
       WHERE i.token_hash = ?`,
    )
    .get(sha256hex(token)) as Record<string, unknown> | undefined;
}

invitationsRouter.get("/invitations/:token", (req, res) => {
  const inv = invitationState(req.params.token);
  if (!inv) return res.status(404).json({ error: "invitación no encontrada" });
  // revocada (o su evento revocado) o expirada → 410 sin detalles
  const expired =
    new Date(String(inv.expires_at).replace(" ", "T")).getTime() < Date.now();
  if (inv.revoked === 1 || inv.event_revoked === 1 || expired)
    return res.status(410).json({ error: "invitación no disponible" });
  let payload: Record<string, unknown> = {};
  try {
    payload = inv.payload_json ? JSON.parse(inv.payload_json as string) : {};
  } catch {
    payload = {};
  }
  res.json({
    event: {
      kind: inv.kind,
      description: payload.description ?? null,
      lotRef: String(inv.bottling_lot_id).slice(0, 11),
    },
    actor: { name: inv.actor_name, role: inv.actor_role },
    expiresAt: inv.expires_at,
    acknowledged: !!inv.acknowledged_at,
    notice: "Acuse local de lectura — no es firma digital ni sube el nivel de verificación.",
  });
});

invitationsRouter.post("/invitations/:token/acknowledge", (req, res) => {
  // julianday compara bien 'YYYY-MM-DD HH:MM:SS' y 'YYYY-MM-DDTHH:MM:SS'
  db.exec("BEGIN IMMEDIATE");
  let attestQueued = false;
  try {
    const r = db
      .prepare(
        `UPDATE invitation SET acknowledged_at = datetime('now')
         WHERE token_hash = ? AND acknowledged_at IS NULL AND revoked = 0
           AND julianday(expires_at) > julianday('now')
           AND event_id IN (SELECT id FROM chain_event WHERE revoked = 0)`,
      )
      .run(sha256hex(req.params.token));
    if (r.changes === 0) {
      db.exec("ROLLBACK");
      const inv = invitationState(req.params.token);
      if (!inv) return res.status(404).json({ error: "invitación no encontrada" });
      if (inv.revoked === 1 || inv.event_revoked === 1) return res.status(410).json({ error: "invitación no disponible" });
      const expired =
        new Date(String(inv.expires_at).replace(" ", "T")).getTime() < Date.now();
      if (expired) return res.status(410).json({ error: "invitación no disponible" });
      return res.status(409).json({ error: "ya fue acusada" });
    }
    // atestación on-chain: el acuse del tercero invitado se ancla con la
    // wallet custodiada del actor — evidencia pública verificable que sí
    // sube el nivel de verificación del evento en el contrato.
    if (chainWritesEnabled()) {
      const inv = db
        .prepare(
          `SELECT i.actor_id, e.bottling_lot_id, e.event_hash, a.role
           FROM invitation i
           JOIN chain_event e ON e.id = i.event_id
           JOIN actor a ON a.id = i.actor_id
           WHERE i.token_hash = ?`,
        )
        .get(sha256hex(req.params.token)) as
        | { actor_id: string; bottling_lot_id: string; event_hash: string; role: string }
        | undefined;
      if (inv) {
        const actorAccount = ensureActorIdentity(inv.actor_id, inv.role);
        const owner = db
          .prepare(
            `SELECT p.winery_id FROM bottling_lot b
             JOIN product p ON p.id = b.product_id WHERE b.id = ?`,
          )
          .get(inv.bottling_lot_id) as { winery_id: string } | undefined;
        if (!owner) throw new Error("lote del evento inexistente");
        const wineryAccount = ensureWineryIdentity(owner.winery_id);
        enqueueWrite("attest", `${inv.bottling_lot_id}:${inv.event_hash}:${inv.actor_id}`, {
          batchId: batchIdHash(wineryAccount, inv.bottling_lot_id),
          eventHash: inv.event_hash,
          actor: actorAccount,
        });
        attestQueued = true;
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  res.json({
    acknowledged: true,
    attestOnChain: attestQueued,
    notice: attestQueued
      ? "Acuse registrado — la atestación se está anclando en Stellar testnet."
      : "Acuse registrado localmente — no es firma ni certificación.",
  });
});
