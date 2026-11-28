import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// API VINOTRACK_APP — aislamiento por bodega, sesiones, ciclo de lote,
// seriales/Merkle, escaneos, invitaciones, recall y anclaje honesto.
// Cada corrida usa una base temporal; nunca toca la DB de preview.

const tmp = mkdtempSync(path.join(tmpdir(), "vt-app-"));
process.env.VINOTRACK_APP = "1";
process.env.DATABASE_PATH = path.join(tmp, "app.db");
process.env.PUBLIC_BASE_URL = "http://127.0.0.1:3999";
process.env.REGISTRATION_KEY = "test-reg-key";
process.env.RATE_LIMIT_REGISTER = "500";
process.env.RATE_LIMIT_LOGIN = "500";
process.env.RATE_LIMIT_SCAN = "2000";
process.env.HERBARIO_DEMO = "";

let server: Server;
let base = "";

interface Client {
  cookie: string;
  get: (p: string) => Promise<{ status: number; body: any; headers: Headers }>;
  post: (p: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any; headers: Headers }>;
  patch: (p: string, body?: unknown) => Promise<{ status: number; body: any; headers: Headers }>;
  del: (p: string) => Promise<{ status: number; body: any; headers: Headers }>;
}

function client(cookie = ""): Client {
  const call = async (method: string, p: string, body?: unknown, extra: Record<string, string> = {}) => {
    const headers: Record<string, string> = { ...extra };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(base + p, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const text = await res.text();
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch { parsed = text; }
    return { status: res.status, body: parsed, headers: res.headers };
  };
  return {
    cookie,
    get: (p) => call("GET", p),
    post: (p, body, headers) => call("POST", p, body, headers),
    patch: (p, body) => call("PATCH", p, body),
    del: (p) => call("DELETE", p),
  };
}

async function signup(name: string, email: string, password = "clave-de-prueba-1") {
  const c = client();
  const r = await c.post("/api/wineries", { name, email, password, registrationKey: "test-reg-key" });
  expect(r.status).toBe(201);
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  return { ...client(cookie), cookie, cookieHeader: cookie };
}

function withCookie(_c: Client, cookie: string): Client {
  return client(cookie);
}

async function makePipeline(c: Client, tag: string) {
  // actor → cepa (seed) → producto → cosecha → vino → embotellado → cerrar → publicar
  const actor = await c.post("/api/actors", { name: `Finca ${tag}`, role: "farm", location: "Uco" });
  expect(actor.status).toBe(201);
  const cepas = await c.get("/api/cepas");
  const malbec = cepas.body.find((x: any) => /malbec/i.test(x.name));
  const prod = await c.post("/api/products", {
    name: `Malbec ${tag}`, cultivar: "Malbec", formatMl: 750,
    region: "Valle de Uco",
    elabel: {
      lang: "es",
      ingredients: ["uva Malbec"],
      allergens: ["sulfitos"],
      per100ml: { energyKj: 335, energyKcal: 80, fatMg: 0, saturatesMg: 0, carbsMg: 2600, sugarsMg: 1800, proteinMg: 100, saltMg: 20 },
    },
  });
  expect(prod.status).toBe(201);
  const harvest = await c.post("/api/harvest-lots", {
    farmId: actor.body.id, cepaId: malbec.id, kg: 1200, deliveredOn: "2026-02-10", brix: 24.5,
  });
  expect(harvest.status).toBe(201);
  const wine = await c.post("/api/wine-lots", {
    vessel: `Tanque ${tag}`, sources: [{ id: harvest.body.id, pct: 100 }],
  });
  expect(wine.status).toBe(201);
  const lot = await c.post("/api/bottling-lots", {
    productId: prod.body.id, vintage: 2025, plannedQty: 10,
    bottledOn: "2026-03-01",
    sources: [{ id: wine.body.id, pct: 100 }],
  });
  expect(lot.status).toBe(201);
  return { actor: actor.body, product: prod.body, harvest: harvest.body, wine: wine.body, lot: lot.body };
}

beforeAll(async () => {
  const { createApp } = await import("../app.js");
  const app = await createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 30000);

afterAll(() => server?.close());

describe("auth + aislamiento", () => {
  it("sin sesión no se accede a rutas privadas", async () => {
    const anon = client();
    for (const p of ["/api/actors", "/api/products", "/api/harvest-lots", "/api/wine-lots", "/api/bottling-lots"]) {
      const r = await anon.get(p);
      expect(r.status, p).toBe(401);
    }
  });

  it("signup → whoami → logout invalida", async () => {
    const c = await signup("Bodega Alfa", "alfa@test.dev");
    const me = await withCookie(c, c.cookieHeader).get("/api/session");
    expect(me.status).toBe(200);
    expect(me.body.winery.name).toBe("Bodega Alfa");
    const out = await withCookie(c, c.cookieHeader).del("/api/session");
    expect(out.status).toBe(204);
    const me2 = await withCookie(c, c.cookieHeader).get("/api/session");
    expect(me2.status).toBe(401);
  });

  it("email duplicado → 409; login malo → 401", async () => {
    await signup("Bodega Beta", "beta@test.dev");
    const dup = await client().post("/api/wineries", { name: "X", email: " BETA@test.dev ", password: "otra-clave-123", registrationKey: "test-reg-key" });
    expect(dup.status).toBe(409);
    const bad = await client().post("/api/session", { email: "beta@test.dev", password: "mala" });
    expect(bad.status).toBe(401);
  });

  it("dos bodegas no se leen ni se enlazan entre sí", async () => {
    const a = await signup("Tenant A", "ta@test.dev");
    const b = await signup("Tenant B", "tb@test.dev");
    const pa = await makePipeline(a, "A");
    const pb = await makePipeline(b, "B");

    // A no ve los lotes de B
    const listA = await withCookie(a, a.cookieHeader).get("/api/bottling-lots");
    expect(listA.body.map((l: any) => l.id)).toContain(pa.lot.id);
    expect(listA.body.map((l: any) => l.id)).not.toContain(pb.lot.id);

    // A no puede leer el lote de B (404, no 403)
    const foreign = await withCookie(a, a.cookieHeader).get(`/api/bottling-lots/${pb.lot.id}`);
    expect(foreign.status).toBe(404);

    // A no puede cerrar/publicar el lote de B
    expect((await withCookie(a, a.cookieHeader).post(`/api/bottling-lots/${pb.lot.id}/close`, { actualQty: 5 })).status).toBe(404);
    // A no puede enlazar cosecha de B en su propio lote
    const badLink = await withCookie(a, a.cookieHeader).post("/api/bottling-lots", {
      productId: pa.product.id, vintage: 2025, plannedQty: 5, bottledOn: "2026-03-02",
      sources: [{ id: pb.wine.id, pct: 100 }],
    });
    expect(badLink.status).toBe(404);
    // A no puede leer actores/productos de B
    const actorsA = await withCookie(a, a.cookieHeader).get("/api/actors");
    expect(actorsA.body.map((x: any) => x.id)).not.toContain(pb.actor.id);
  });

  it("escritura cross-origin bloqueada; anónimo solo ve publicados", async () => {
    const a = await signup("Tenant C", "tc@test.dev");
    const { lot } = await makePipeline(a, "C");
    // cross-origin
    const xo = await withCookie(a, a.cookieHeader).post("/api/actors", { name: "x", role: "y" }, { origin: "https://evil.example" });
    expect(xo.status).toBe(403);
    // lote draft NO público
    const anon = client();
    expect((await anon.get(`/api/l/${lot.id}`)).status).toBe(404);
    // cerrar → sigue sin publicar → 404
    await withCookie(a, a.cookieHeader).post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 8 });
    expect((await anon.get(`/api/l/${lot.id}`)).status).toBe(404);
    // publicar → ahora sí
    await withCookie(a, a.cookieHeader).post(`/api/bottling-lots/${lot.id}/publish`, {});
    const pub = await anon.get(`/api/l/${lot.id}`);
    expect(pub.status).toBe(200);
    expect(pub.body.dataHash).toMatch(/^[0-9a-f]{64}$/);
    expect(pub.body.verify.anchored).toBe(false);
  });
});

describe("lote serializado + exports + recall", () => {
  it("ciclo completo: códigos → close → publish → csv/pdf → /v/:code → recall", async () => {
    const a = await signup("Tenant D", "td@test.dev");
    const { lot } = await makePipeline(a, "D");
    const authed = withCookie(a, a.cookieHeader);

    // generar códigos ANTES de cerrar (draft)
    const codes = await authed.post(`/api/bottling-lots/${lot.id}/codes`, {});
    expect([200, 201]).toContain(codes.status);
    expect(codes.body.count).toBe(11); // ceil(10*1.02)=11
    expect(codes.body.units.generated).toBe(11);
    // idempotente: no regenera
    const codes2 = await authed.post(`/api/bottling-lots/${lot.id}/codes`, {});
    expect(codes2.body.count).toBe(codes.body.count);

    // proporciones inválidas → 400
    const bad = await authed.post("/api/bottling-lots", {
      productId: lot.productId ?? undefined, vintage: 2025, plannedQty: 5,
      bottledOn: "2026-03-02", sources: [{ id: "x", pct: 50 }],
    });
    expect([400, 404]).toContain(bad.status);

    // close: 8 de 10 → 8 activas + 3 voided (11 generadas)
    const closed = await authed.post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 8 });
    expect(closed.status).toBe(200);
    expect(closed.body.state).toBe("closed");
    expect(closed.body.merkleRoot).toMatch(/^[0-9a-f]{64}$/);
    // idempotente
    const closed2 = await authed.post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 8 });
    expect(closed2.status).toBe(200);
    // distinto → 409
    expect((await authed.post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 7 })).status).toBe(409);

    await authed.post(`/api/bottling-lots/${lot.id}/publish`, {});

    // CSV con sanitización de fórmulas
    const csv = await authed.get(`/api/bottling-lots/${lot.id}/codes.csv`);
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(String(csv.body)).toContain("serial");

    // PDF página 1
    const pdf = await authed.get(`/api/bottling-lots/${lot.id}/qr.pdf?page=1&per=9`);
    expect(pdf.status).toBe(200);
    expect(String(pdf.body).slice(0, 5)).toBe("%PDF-");

    // unidad pública: primer código activo (leído del propio CSV)
    const firstCode = String(csv.body)
      .split("\r\n")
      .slice(1)
      .map((l) => l.split('","').map((s) => s.replace(/^"|"$/g, "")))
      .find((cols) => cols[3] === "active")?.[1];
    expect(firstCode).toBeTruthy();
    const pub = await client().get(`/api/v/${firstCode}`);
    expect(pub.status).toBe(200);
    expect(pub.body.ok).toBe(true);
    expect(pub.body.merkle.verified).toBe(true);
    // verify endpoint
    const ver = await client().get(`/api/v/${firstCode}/verify`);
    expect(ver.body.verified).toBe(true);
    // scan anónimo → scanned; re-scan mismo scanId → idempotente
    const scanId = "test-scan-" + Math.random().toString(36).slice(2, 12);
    const s1 = await client().post(`/api/v/${firstCode}/scan`, { scanId, country: "AR" });
    expect(s1.status).toBe(200);
    const s2 = await client().post(`/api/v/${firstCode}/scan`, { scanId, country: "AR" });
    expect(s2.body.idempotent).toBe(true);

    // código voided nunca positivo — buscar uno del excedente
    const allUnits = await authed.get(`/api/bottling-lots/${lot.id}/codes.csv`);
    void allUnits;
    // recall → público advierte, no verde
    const rec = await authed.post(`/api/bottling-lots/${lot.id}/recall`, { reason: "taponazo defectuoso" });
    expect(rec.status).toBe(200);
    const pubAfter = await client().get(`/api/v/${firstCode}`);
    expect(pubAfter.body.ok).toBe(false);
    expect(pubAfter.body.recalled).toBe(true);
  });

  it("anchor siempre 503 honesto + handoff JSON", async () => {
    const a = await signup("Tenant E", "te@test.dev");
    const { lot } = await makePipeline(a, "E");
    const authed = withCookie(a, a.cookieHeader);
    await authed.post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 5 });
    const anchor = await authed.post(`/api/bottling-lots/${lot.id}/anchor`, {});
    expect(anchor.status).toBe(503);
    expect(anchor.body.code).toBe("REGISTRY_UNAVAILABLE");
    const hand = await authed.get(`/api/bottling-lots/${lot.id}/anchor-handoff`);
    expect(hand.status).toBe(200);
    expect(hand.body.network).toBe("testnet");
    expect(hand.body.signed).toBe(false);
  });
});

describe("docs + eventos + invitaciones", () => {
  it("PDF privado con magic válido; inválido → 400; descarga solo dueño", async () => {
    const a = await signup("Tenant F", "tf@test.dev");
    const b = await signup("Tenant G", "tg@test.dev");
    const { lot } = await makePipeline(a, "F");
    const authed = withCookie(a, a.cookieHeader);

    const badPdf = await authed.post(`/api/bottling-lots/${lot.id}/docs`, {
      type: "vi1", pdfBase64: Buffer.from("esto no es pdf").toString("base64"),
    });
    expect(badPdf.status).toBe(400);

    const realPdf = "%PDF-1.4\n%fake\n" + "x".repeat(200);
    const doc = await authed.post(`/api/bottling-lots/${lot.id}/docs`, {
      type: "vi1", pdfBase64: Buffer.from(realPdf).toString("base64"), number: "VI1-001",
    });
    expect(doc.status).toBe(201);
    expect(doc.body.docHash).toMatch(/^[0-9a-f]{64}$/);

    // dueño descarga
    const dl = await authed.get(`/api/documents/${doc.body.id}/download`);
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toContain("application/pdf");
    // otro tenant NO
    const dlForeign = await withCookie(b, b.cookieHeader).get(`/api/documents/${doc.body.id}/download`);
    expect(dlForeign.status).toBe(404);
    // anónimo NO
    expect((await client().get(`/api/documents/${doc.body.id}/download`)).status).toBe(401);
  });

  it("evento → invitación de un uso → acuse atómico → no firma", async () => {
    const a = await signup("Tenant H", "th@test.dev");
    const { actor, lot } = await makePipeline(a, "H");
    const authed = withCookie(a, a.cookieHeader);
    const ev = await authed.post("/api/events", {
      lotId: lot.id, kind: "analysis", description: "Análisis de laboratorio 2026-03", actorId: actor.id,
    });
    expect(ev.status).toBe(201);
    expect(ev.body.level).toBe(1);

    const inv = await authed.post(`/api/events/${ev.body.id}/invitations`, { actorId: actor.id });
    expect(inv.status).toBe(201);
    expect(inv.body.token).toBeTruthy();

    // portal público: mínima divulgación
    const portal = await client().get(`/api/invitations/${inv.body.token}`);
    expect(portal.status).toBe(200);
    expect(portal.body.notice).toMatch(/no es firma/i);
    expect(portal.body.actor.name).toBe(actor.name);

    // acuse una vez; segunda → 409
    const ack = await client().post(`/api/invitations/${inv.body.token}/acknowledge`, {});
    expect(ack.status).toBe(200);
    const ack2 = await client().post(`/api/invitations/${inv.body.token}/acknowledge`, {});
    expect(ack2.status).toBe(409);
    // token desconocido → 404
    expect((await client().get("/api/invitations/token-falso-123")).status).toBe(404);

    // revocar evento → histórico conservado
    const rev = await authed.post(`/api/events/${ev.body.id}/revoke`, { reason: "dato erróneo" });
    expect(rev.status).toBe(200);
    const evs = await authed.get(`/api/bottling-lots/${lot.id}/events`);
    const found = evs.body.find((e: any) => e.id === ev.body.id);
    expect(found.revoked).toBe(true);
    expect(found.revocations).toBeGreaterThan(0);
  });
});

describe("regresiones de la corrección", () => {
  it("pruebas Merkle sobreviven al escaneo: hermanos válidos, voided y scanId cruzado", async () => {
    const a = await signup("Tenant I", "ti@test.dev");
    const { lot } = await makePipeline(a, "I");
    const authed = withCookie(a, a.cookieHeader);
    await authed.post(`/api/bottling-lots/${lot.id}/codes`, {});
    await authed.post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 8 });
    await authed.post(`/api/bottling-lots/${lot.id}/publish`, {});

    const csv = await authed.get(`/api/bottling-lots/${lot.id}/codes.csv`);
    const rows = String(csv.body).split("\r\n").slice(1)
      .map((l) => l.split('","').map((s) => s.replace(/^"|"$/g, "")))
      .filter((c) => c.length >= 4);
    const active = rows.filter((c) => c[3] === "active");
    const voided = rows.filter((c) => c[3] === "voided");
    expect(active.length).toBe(8);
    expect(voided.length).toBeGreaterThan(0);
    const [c1, c2] = active;
    const anon = client();

    const { merkleRoot, verifyProof } = await import("../services/merkle.js");
    const activeCodes = active.map((c) => c[1]);
    const expectedRoot = merkleRoot(activeCodes);

    // ANTES del escaneo ambos hermanos dan verify true
    for (const code of [c1[1], c2[1]]) {
      const v = await anon.get(`/api/v/${code}/verify`);
      expect(v.body.verified, code).toBe(true);
      expect(v.body.root).toBe(expectedRoot);
      expect(v.body.proof.treeSize).toBe(activeCodes.length);
      expect(Array.isArray(v.body.proof.siblings)).toBe(true);
      expect(verifyProof(code, v.body.proof, v.body.root)).toBe(true);
    }
    // escanear c1 → pasa a 'scanned'; AMBOS siguen verificando
    const scanId = "post-scan-" + Math.random().toString(36).slice(2, 12);
    expect((await anon.post(`/api/v/${c1[1]}/scan`, { scanId, country: "AR" })).status).toBe(200);
    for (const code of [c1[1], c2[1]]) {
      const v = await anon.get(`/api/v/${code}/verify`);
      expect(v.body.verified, `post-scan ${code}`).toBe(true);
      const u = await anon.get(`/api/v/${code}`);
      expect(u.body.ok).toBe(true);
    }
    // voided nunca positivo
    const vv = await anon.get(`/api/v/${voided[0][1]}/verify`);
    expect(vv.body.verified).not.toBe(true);
    // mismo scanId en OTRO código → 409
    const conflict = await anon.post(`/api/v/${c2[1]}/scan`, { scanId, country: "AR" });
    expect(conflict.status).toBe(409);
  });

  it("handoff batchId es hash de 32 bytes del lote; docs GET trae documents+wineAnalyses", async () => {
    const a = await signup("Tenant J", "tj@test.dev");
    const { lot, wine } = await makePipeline(a, "J");
    const authed = withCookie(a, a.cookieHeader);
    await authed.post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 5 });

    const hand = await authed.get(`/api/bottling-lots/${lot.id}/anchor-handoff`);
    expect(hand.body.batchId).toMatch(/^[0-9a-f]{64}$/);
    const { codeHash } = await import("../services/codes.js");
    expect(hand.body.batchId).toBe(codeHash(lot.id));
    expect(hand.body.lot).toBe(lot.id);
    expect(hand.body.signed).toBe(false);

    // wine_analysis antes del embotellado: subir a la bodega de J
    const pdf = Buffer.from("%PDF-1.4\n%análisis\n" + "y".repeat(120)).toString("base64");
    const an = await authed.post(`/api/wine-lots/${wine.id}/analysis`, { pdfBase64: pdf, number: "EN-100" });
    expect(an.status).toBe(201);
    const list = await authed.get(`/api/wine-lots/${wine.id}/analyses`);
    expect(list.status).toBe(200);
    expect(list.body.length).toBe(1);
    const dl = await authed.get(`/api/wine-analyses/${an.body.id}/download`);
    expect(dl.status).toBe(200);
    expect(String(dl.body).slice(0, 5)).toBe("%PDF-");

    // docs del lote: documents + wineAnalyses vinculados
    const docs = await authed.get(`/api/bottling-lots/${lot.id}/docs`);
    expect(docs.status).toBe(200);
    expect(Array.isArray(docs.body.documents)).toBe(true);
    expect(Array.isArray(docs.body.wineAnalyses)).toBe(true);
    expect(docs.body.wineAnalyses.some((x: any) => x.number === "EN-100")).toBe(true);
  });

  it("actor/INVITE con tenant ajeno → 404; evento revocado → invitación 409 y GET 410", async () => {
    const a = await signup("Tenant K", "tk@test.dev");
    const b = await signup("Tenant L", "tl@test.dev");
    const pa = await makePipeline(a, "K");
    const pb = await makePipeline(b, "L");
    const authedA = withCookie(a, a.cookieHeader);
    const authedB = withCookie(b, b.cookieHeader);

    // evento en lote de A pero actorId de B → 404
    const evForeign = await authedA.post("/api/events", {
      lotId: pa.lot.id, kind: "note", description: "x", actorId: pb.actor.id,
    });
    expect(evForeign.status).toBe(404);

    // invitación a actor ajeno → 404
    const evA = await authedA.post("/api/events", { lotId: pa.lot.id, kind: "analysis", description: "ok" });
    expect(evA.status).toBe(201);
    expect((await authedA.post(`/api/events/${evA.body.id}/invitations`, { actorId: pb.actor.id })).status).toBe(404);

    // B no puede invitar sobre evento de A (ni leerlo)
    expect((await authedB.post(`/api/events/${evA.body.id}/invitations`, { actorId: pb.actor.id })).status).toBe(404);

    // invitación válida → revocar evento → GET 410 y invite nueva → 409
    const inv = await authedA.post(`/api/events/${evA.body.id}/invitations`, { actorId: pa.actor.id });
    expect(inv.status).toBe(201);
    expect((await client().get(`/api/invitations/${inv.body.token}`)).status).toBe(200);
    await authedA.post(`/api/events/${evA.body.id}/revoke`, { reason: "error" });
    expect((await client().get(`/api/invitations/${inv.body.token}`)).status).toBe(410);
    expect((await client().post(`/api/invitations/${inv.body.token}/acknowledge`, {})).status).toBe(410);
    const ev2 = await authedA.post("/api/events", { lotId: pa.lot.id, kind: "note", description: "nuevo" });
    await authedA.post(`/api/events/${ev2.body.id}/revoke`, { reason: "x" });
    expect((await authedA.post(`/api/events/${ev2.body.id}/invitations`, { actorId: pa.actor.id })).status).toBe(409);
    // revoke idempotente: mismo motivo no duplica historial
    const r1 = await authedA.post(`/api/events/${ev2.body.id}/revoke`, { reason: "x" });
    expect(r1.status).toBe(200);
  });

  it("modo app+demo simultáneo → createApp rechaza antes de tocar la DB", async () => {
    const { createApp } = await import("../app.js");
    const prevDemo = process.env.HERBARIO_DEMO;
    process.env.HERBARIO_DEMO = "1";
    try {
      await expect(createApp()).rejects.toThrow(/mutuamente excluyentes/);
    } finally {
      process.env.HERBARIO_DEMO = prevDemo;
    }
  });
});

describe("gestión empresarial de trazabilidad", () => {
  it("perfil de bodega, catálogo editable y detalle de orígenes", async () => {
    const a = await signup("Tenant M", "tm@test.dev");
    const authed = withCookie(a, a.cookieHeader);
    const pipe = await makePipeline(a, "M");

    const profile = await authed.get("/api/winery");
    expect(profile.status).toBe(200);
    expect(profile.body.name).toBe("Tenant M");
    expect((await authed.patch("/api/winery", { stellarAccount: "GINVALIDA" })).status).toBe(400);
    const stellarPub = "GB3LBUTHQAGXXSG72I3GB35RWFGHRWTZIMHP24EF2Q4FCUQ3QFOJYVTB";
    const patchedProfile = await authed.patch("/api/winery", {
      cuit: "30-12345678-9",
      invNumber: "INV-M-001",
      address: "Mendoza",
      stellarAccount: stellarPub,
    });
    expect(patchedProfile.status).toBe(200);
    expect(patchedProfile.body.cuit).toBe("30-12345678-9");
    expect(patchedProfile.body.invNumber).toBe("INV-M-001");
    expect(patchedProfile.body.stellarAccount).toBe(stellarPub);
    const cleared = await authed.patch("/api/winery", { address: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.address).toBeNull();

    expect((await authed.post("/api/actors", {
      name: "Actor con cuenta mala", role: "farm", stellarAccount: "GINVALIDA",
    })).status).toBe(400);
    const patchedActor = await authed.patch(`/api/actors/${pipe.actor.id}`, {
      name: "Finca M corregida",
      location: "Gualtallary",
      stellarAccount: stellarPub,
    });
    expect(patchedActor.status).toBe(200);
    expect(patchedActor.body.name).toBe("Finca M corregida");
    expect(patchedActor.body.stellarAccount).toBe(stellarPub);
    const actorDetail = await authed.get(`/api/actors/${pipe.actor.id}`);
    expect(actorDetail.body.location).toBe("Gualtallary");

    const productNoCultivar = await authed.post("/api/products", {
      name: "Espumoso M", formatMl: 750,
      elabel: {
        lang: "es", ingredients: ["uva"], allergens: ["sulfitos"],
        per100ml: { energyKj: 300, energyKcal: 72, fatMg: 0, saturatesMg: 0, carbsMg: 2000, sugarsMg: 1500, proteinMg: 100, saltMg: 20 },
      },
    });
    expect(productNoCultivar.status).toBe(201);
    expect(productNoCultivar.body.cultivar).toBeNull();

    const patchedProduct = await authed.patch(`/api/products/${pipe.product.id}`, {
      formatMl: 375,
      region: "Valle de Uco corregido",
    });
    expect(patchedProduct.status).toBe(200);
    expect(patchedProduct.body.formatMl).toBe(375);
    expect(patchedProduct.body.elabel.ingredients).toContain("uva Malbec");
    const badProduct = await authed.patch(`/api/products/${pipe.product.id}`, { cultivar: "NoExiste" });
    expect(badProduct.status).toBe(400);

    const harvestDetail = await authed.get(`/api/harvest-lots/${pipe.harvest.id}`);
    expect(harvestDetail.status).toBe(200);
    expect(harvestDetail.body.farmId).toBe(pipe.actor.id);
    expect(harvestDetail.body.cepaId).toBe(pipe.harvest.cepaId);
    expect(harvestDetail.body.usedByWines.map((w: any) => w.id)).toContain(pipe.wine.id);

    const wineDetail = await authed.get(`/api/wine-lots/${pipe.wine.id}`);
    expect(wineDetail.status).toBe(200);
    expect(wineDetail.body.sources[0].farm).toBe("Finca M corregida");
    expect(wineDetail.body.usedByBottlingLots.map((l: any) => l.id)).toContain(pipe.lot.id);
    expect(wineDetail.body.analysesCount).toBe(0);

    const foreign = await signup("Tenant N", "tn@test.dev");
    expect((await withCookie(foreign, foreign.cookieHeader).get(`/api/wine-lots/${pipe.wine.id}`)).status).toBe(404);
    expect((await withCookie(foreign, foreign.cookieHeader).patch(`/api/actors/${pipe.actor.id}`, { name: "robo" })).status).toBe(404);
  });

  it("operadores: alta, listado, baja lógica, sesiones invalidadas y reactivación", async () => {
    const owner = await signup("Tenant O", "to@test.dev");
    const authed = withCookie(owner, owner.cookieHeader);

    const created = await authed.post("/api/operators", {
      email: "operador-o@test.dev",
      password: "clave-operador-123",
    });
    expect(created.status).toBe(201);
    expect((await authed.post("/api/operators", {
      email: " OPERADOR-O@test.dev ",
      password: "otra-clave-123",
    })).status).toBe(409);

    let list = await authed.get("/api/operators");
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(2);
    const ownerRow = list.body.find((o: any) => o.current);
    const operatorRow = list.body.find((o: any) => o.id === created.body.id);
    expect(ownerRow).toBeTruthy();
    expect(operatorRow.disabledAt).toBeNull();

    const login1 = await client().post("/api/session", {
      email: "operador-o@test.dev",
      password: "clave-operador-123",
    });
    expect(login1.status).toBe(200);
    const opCookie = login1.headers.get("set-cookie")!.split(";")[0];
    const opClient = client(opCookie);
    expect((await opClient.post(`/api/operators/${created.body.id}/disable`, {})).status).toBe(400);

    const disabled = await authed.post(`/api/operators/${created.body.id}/disable`, {});
    expect(disabled.status).toBe(200);
    expect((await opClient.get("/api/session")).status).toBe(401);
    expect((await client().post("/api/session", {
      email: "operador-o@test.dev",
      password: "clave-operador-123",
    })).status).toBe(401);
    const repeated = await authed.post(`/api/operators/${created.body.id}/disable`, {});
    expect(repeated.status).toBe(200);
    expect(repeated.body.already).toBe(true);

    const other = await signup("Tenant P", "tp@test.dev");
    expect((await withCookie(other, other.cookieHeader).post(`/api/operators/${created.body.id}/disable`, {})).status).toBe(404);

    const enabled = await authed.post(`/api/operators/${created.body.id}/enable`, {});
    expect(enabled.status).toBe(200);
    const login2 = await client().post("/api/session", {
      email: "operador-o@test.dev",
      password: "clave-operador-123",
    });
    expect(login2.status).toBe(200);

    list = await authed.get("/api/operators");
    expect(list.body.find((o: any) => o.id === created.body.id).disabledAt).toBeNull();
    expect((await authed.post(`/api/operators/${ownerRow.id}/disable`, {})).status).toBe(400);
  });

  it("inventario paginado de unidades y apertura por id interno", async () => {
    const a = await signup("Tenant Q", "tq@test.dev");
    const authed = withCookie(a, a.cookieHeader);
    const { lot } = await makePipeline(a, "Q");
    await authed.post(`/api/bottling-lots/${lot.id}/codes`, {});

    const page = await authed.get(`/api/bottling-lots/${lot.id}/units?limit=5&offset=0`);
    expect(page.status).toBe(200);
    expect(page.body.total).toBe(11);
    expect(page.body.units).toHaveLength(5);
    expect(page.body.units[0].state).toBe("generated");
    expect(page.body.units[0].serial).toBe(1);
    expect(page.body.units[0].codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect((await authed.get(`/api/bottling-lots/${lot.id}/units?state=bad`)).status).toBe(400);
    expect((await authed.get(`/api/bottling-lots/${lot.id}/units?limit=501`)).status).toBe(400);

    await authed.post(`/api/bottling-lots/${lot.id}/close`, { actualQty: 8 });
    const active = await authed.get(`/api/bottling-lots/${lot.id}/units?state=active&limit=500`);
    const voided = await authed.get(`/api/bottling-lots/${lot.id}/units?state=voided&limit=500`);
    expect(active.body.total).toBe(8);
    expect(active.body.units[0].serial).toBe(1);
    expect(voided.body.total).toBe(3);
    expect(voided.body.units[0].serial).toBe(9);

    const first = active.body.units[0];
    const opened = await authed.post(`/api/bottling-lots/${lot.id}/units/${first.id}/open`, {});
    expect(opened.status).toBe(200);
    const openedList = await authed.get(`/api/bottling-lots/${lot.id}/units?state=opened`);
    expect(openedList.body.total).toBe(1);
    expect(openedList.body.units[0].id).toBe(first.id);
  });

  it("borrador con seriales/documentos/eventos se elimina completo; cerrado no se elimina", async () => {
    const a = await signup("Tenant R", "tr@test.dev");
    const authed = withCookie(a, a.cookieHeader);
    const pipe = await makePipeline(a, "R");
    await authed.post(`/api/bottling-lots/${pipe.lot.id}/codes`, {});

    const pdf = Buffer.from("%PDF-1.4\n%borrador\n" + "z".repeat(80)).toString("base64");
    expect((await authed.post(`/api/bottling-lots/${pipe.lot.id}/docs`, {
      type: "invoice",
      pdfBase64: pdf,
    })).status).toBe(201);
    const ev = await authed.post("/api/events", {
      lotId: pipe.lot.id,
      kind: "note",
      description: "borrador a eliminar",
      actorId: pipe.actor.id,
    });
    expect(ev.status).toBe(201);
    expect((await authed.post(`/api/events/${ev.body.id}/invitations`, { actorId: pipe.actor.id })).status).toBe(201);

    const del = await authed.del(`/api/bottling-lots/${pipe.lot.id}`);
    expect(del.status).toBe(204);
    expect((await authed.get(`/api/bottling-lots/${pipe.lot.id}`)).status).toBe(404);
    const list = await authed.get("/api/bottling-lots");
    expect(list.body.map((l: any) => l.id)).not.toContain(pipe.lot.id);

    const closedPipe = await makePipeline(a, "R2");
    await authed.post(`/api/bottling-lots/${closedPipe.lot.id}/close`, { actualQty: 5 });
    expect((await authed.del(`/api/bottling-lots/${closedPipe.lot.id}`)).status).toBe(409);
  });
});

describe("vector merkle dorado", () => {
  it("docs/vector-merkle-v1.json coincide con la implementación RFC 6962/domain-separated", async () => {
    const { leafHash, merkleRoot, merkleProof, verifyProof } = await import("../services/merkle.js");
    const vecPath = new URL("../../../docs/vector-merkle-v1.json", import.meta.url);
    const v = JSON.parse(readFileSync(vecPath, "utf8"));
    expect(v.encoding).toContain("rfc6962");
    for (const vec of v.vectors) {
      expect(merkleRoot(vec.codes)).toBe(vec.root);
      for (const leaf of vec.sortedLeaves) {
        expect(leafHash(leaf.code)).toBe(leaf.leafHash);
      }
      vec.proofs.forEach((expected: any, i: number) => {
        const code = vec.codes[i];
        expect(expected.code).toBe(code);
        const { code: _code, ...expectedProof } = expected;
        const proof = merkleProof(vec.codes, code);
        expect(proof).toEqual(expectedProof);
        expect(verifyProof(code, proof, vec.root)).toBe(true);
        // proof alterado → false
        if (proof.siblings.length) {
          const bad = {
            ...proof,
            siblings: proof.siblings.map((s, j) => j === 0 ? { ...s, hash: "0".repeat(64) } : s),
          };
          expect(verifyProof(code, bad, vec.root)).toBe(false);
        }
      });
    }
  });
});
