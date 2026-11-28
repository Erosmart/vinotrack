import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import { StrKey } from "@stellar/stellar-sdk";

// Evidencia G1 de solo lectura — POST /bottling-lots/:id/receipt y
// GET /l/:id/receipt con `read` INYECTADO (sin red). Cubre alta,
// idempotencia, conflicto, scope por bodega, lote no elegible,
// config ausente/parcial y fallos de lectura → nunca positivo falso.

const tmp = mkdtempSync(path.join(tmpdir(), "vt-g1-"));
process.env.VINOTRACK_APP = "1";
process.env.DATABASE_PATH = path.join(tmp, "g1.db");
process.env.PUBLIC_BASE_URL = "http://127.0.0.1:3998";
process.env.REGISTRATION_KEY = "test-reg-key";
process.env.RATE_LIMIT_REGISTER = "500";
process.env.RATE_LIMIT_LOGIN = "500";
process.env.RATE_LIMIT_RECEIPT = "500";
process.env.HERBARIO_DEMO = "";
// sin STELLAR_G1_*: la config se inyecta, no se lee del entorno
delete process.env.STELLAR_G1_CONTRACT_ID;
delete process.env.STELLAR_G1_WINERY_ID;
delete process.env.STELLAR_G1_WINERY_PUBLIC_KEY;

const CONTRACT = StrKey.encodeContract(Buffer.alloc(32, 9));
const PUBKEY = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 7));
const TX = "ab".repeat(32);
const TX2 = "cd".repeat(32);

let server: Server;
let base = "";

// config mutable: los tests la activan/desactivan y la "desvían"
let cfg: { contract: string; wineryId: string; wineryPublicKey: string } | null = null;
// comportamiento del read stub: 'ok' | 'verify' (422) | 'net' (503)
let readMode: "ok" | "verify" | "net" = "ok";
let lastExpected: { batchId: string; dataHash: string; merkleRoot: string; winery: string; contract: string } | null = null;

interface Client {
  get: (p: string) => Promise<{ status: number; body: any }>;
  post: (p: string, body?: unknown) => Promise<{ status: number; body: any; headers: Headers }>;
  del: (p: string) => Promise<{ status: number; body: any }>;
}
function client(cookie = ""): Client {
  const call = async (method: string, p: string, body?: unknown) => {
    const headers: Record<string, string> = {};
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(base + p, {
      method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const text = await res.text();
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch { parsed = text; }
    return { status: res.status, body: parsed, headers: res.headers };
  };
  return { get: (p) => call("GET", p), post: (p, b) => call("POST", p, b), del: (p) => call("DELETE", p) };
}

async function signup(name: string, email: string) {
  const c = client();
  const r = await c.post("/api/wineries", { name, email, password: "clave-de-prueba-1", registrationKey: "test-reg-key" });
  expect(r.status).toBe(201);
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  return { ...client(cookie), cookieHeader: cookie };
}

async function makeClosedPublishedLot(c: Client, tag: string) {
  const actor = await c.post("/api/actors", { name: `Finca ${tag}`, role: "farm" });
  const cepas = await c.get("/api/cepas");
  const malbec = cepas.body.find((x: any) => /malbec/i.test(x.name));
  const prod = await c.post("/api/products", {
    name: `Malbec ${tag}`, cultivar: "Malbec", formatMl: 750, region: "Uco",
    elabel: {
      lang: "es", ingredients: ["uva"], allergens: [],
      per100ml: { energyKj: 300, energyKcal: 72, fatMg: 0, saturatesMg: 0, carbsMg: 2000, sugarsMg: 1500, proteinMg: 50, saltMg: 10 },
    },
  });
  const harvest = await c.post("/api/harvest-lots", {
    farmId: actor.body.id, cepaId: malbec.id, kg: 500, deliveredOn: "2026-02-01",
  });
  const wine = await c.post("/api/wine-lots", { vessel: `T-${tag}`, sources: [{ id: harvest.body.id, pct: 100 }] });
  const lot = await c.post("/api/bottling-lots", {
    productId: prod.body.id, vintage: 2025, plannedQty: 5, bottledOn: "2026-03-01",
    sources: [{ id: wine.body.id, pct: 100 }],
  });
  const authed = c;
  await authed.post(`/api/bottling-lots/${lot.body.id}/codes`, {});
  const closed = await authed.post(`/api/bottling-lots/${lot.body.id}/close`, { actualQty: 5 });
  expect(closed.status).toBe(200);
  expect(closed.body.merkleRoot).toMatch(/^[0-9a-f]{64}$/);
  await authed.post(`/api/bottling-lots/${lot.body.id}/publish`, {});
  return lot.body.id as string;
}

beforeAll(async () => {
  const { authRouter } = await import("./auth.js");
  const { catalogRouter } = await import("./catalog.js");
  const { lotsRouter } = await import("./lots.js");
  const { unitsRouter } = await import("./units.js");
  const { publicRouter } = await import("./public.js");
  const { createReceiptsRouter } = await import("./receipts.js");
  const { ensureCatalogSeeds } = await import("./helpers.js");
  ensureCatalogSeeds();

  const app = express();
  app.use(express.json({ limit: "5mb" }));
  app.use("/api", authRouter);
  app.use("/api", catalogRouter);
  app.use("/api", lotsRouter);
  app.use("/api", unitsRouter);
  app.use("/api", publicRouter);
  app.use(
    "/api",
    createReceiptsRouter({
      // resolución por bodega: la cfg fijada a un tenant solo aplica a él;
      // las demás bodegas quedan sin identidad G1 (null)
      config: (wineryId) =>
        cfg && cfg.wineryId === wineryId
          ? { contract: cfg.contract, wineryPublicKey: cfg.wineryPublicKey }
          : null,
      read: async (expected, txHash) => {
        lastExpected = expected;
        if (readMode === "verify") throw new Error("No coincide: data_hash");
        if (readMode === "net") throw new Error("socket hangup");
        return {
          network: "testnet",
          contract: expected.contract,
          txHash,
          registeredAtLedger: 12345,
          readAtLedger: 12350,
          state: "Anchored",
          explorer: `https://stellar.expert/explorer/testnet/tx/${txHash}`,
        };
      },
    }),
  );
  app.use("/api", (_req, res) => res.status(404).json({ error: "no encontrado" }));

  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 30000);

afterAll(() => server?.close());

describe("POST /bottling-lots/:id/receipt", () => {
  it("sin config → 503; sin identidad propia → 503; lote ajeno → 404", async () => {
    const a = await signup("G1 Alfa", "g1a@test.dev");
    const b = await signup("G1 Beta", "g1b@test.dev");
    const lotA = await makeClosedPublishedLot(a, "A");

    // sin config
    cfg = null;
    const noCfg = await a.post(`/api/bottling-lots/${lotA}/receipt`, { txHash: TX });
    expect(noCfg.status).toBe(503);
    expect(noCfg.body.code).toBe("G1_NOT_CONFIGURED");

    // identidad fijada solo para la bodega B → A no tiene resolución G1
    // propia: 503 honesto (el lote es de A, no se filtra nada de otro tenant)
    const meB = await b.get("/api/session");
    cfg = { contract: CONTRACT, wineryId: meB.body.winery.id, wineryPublicKey: PUBKEY };
    const wrongTenant = await a.post(`/api/bottling-lots/${lotA}/receipt`, { txHash: TX });
    expect(wrongTenant.status).toBe(503);
    expect(wrongTenant.body.code).toBe("G1_NOT_CONFIGURED");

    // lote de B consultado por A → 404
    const lotB = await makeClosedPublishedLot(b, "B");
    const foreign = await a.post(`/api/bottling-lots/${lotB}/receipt`, { txHash: TX });
    expect(foreign.status).toBe(404);
  });

  it("alta → 201; repetición → 200; otra tx → 409; read verify/net → 422/503", async () => {
    const a = await signup("G1 Gamma", "g1g@test.dev");
    const me = await a.get("/api/session");
    cfg = { contract: CONTRACT, wineryId: me.body.winery.id, wineryPublicKey: PUBKEY };
    const lot = await makeClosedPublishedLot(a, "G");

    // txHash mal formado → 400
    expect((await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: "zz" })).status).toBe(400);

    // read que no cuadra → 422 sin detalles internos
    readMode = "verify";
    const bad = await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: TX });
    expect(bad.status).toBe(422);
    expect(bad.body.code).toBe("EVIDENCE_MISMATCH");
    expect(JSON.stringify(bad.body)).not.toMatch(/socket|stack|at Object/i);

    // fallo de transporte → 503
    readMode = "net";
    const down = await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: TX });
    expect(down.status).toBe(503);
    expect(down.body.code).toBe("G1_UNAVAILABLE");

    // éxito → 201 y fila g1_receipt
    readMode = "ok";
    const ok = await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: TX });
    expect(ok.status).toBe(201);
    expect(ok.body.status).toBe("registered");
    expect(ok.body.txHash).toBe(TX);
    expect(ok.body.contract).toBe(CONTRACT);
    expect(ok.body.registeredAtLedger).toBe(12345);
    // el expected se construyó desde el snapshot REAL del lote
    expect(lastExpected?.merkleRoot).toMatch(/^[0-9a-f]{64}$/);
    expect(lastExpected?.batchId).toMatch(/^[0-9a-f]{64}$/);
    expect(lastExpected?.winery).toBe(PUBKEY);

    // misma tx → 200 idempotente (INSERT OR IGNORE)
    const again = await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: TX });
    expect(again.status).toBe(200);
    // otra tx para el mismo lote → 409 (nunca sobrescribe)
    const conflict = await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: TX2 });
    expect(conflict.status).toBe(409);
  });

  it("lote no publicado / borrador / retirado → 409", async () => {
    const a = await signup("G1 Delta", "g1d@test.dev");
    const me = await a.get("/api/session");
    cfg = { contract: CONTRACT, wineryId: me.body.winery.id, wineryPublicKey: PUBKEY };
    readMode = "ok";

    // borrador sin cerrar → 409
    const actor = await a.post("/api/actors", { name: "Finca D", role: "farm" });
    const cepas = await a.get("/api/cepas");
    const malbec = cepas.body.find((x: any) => /malbec/i.test(x.name));
    const prod = await a.post("/api/products", {
      name: "Malbec D", cultivar: "Malbec", formatMl: 750,
      elabel: { lang: "es", ingredients: ["uva"], allergens: [],
        per100ml: { energyKj: 1, energyKcal: 1, fatMg: 0, saturatesMg: 0, carbsMg: 1, sugarsMg: 0, proteinMg: 0, saltMg: 0 } },
    });
    const h = await a.post("/api/harvest-lots", { farmId: actor.body.id, cepaId: malbec.id, kg: 10, deliveredOn: "2026-02-01" });
    const w = await a.post("/api/wine-lots", { vessel: "T-D", sources: [{ id: h.body.id, pct: 100 }] });
    const draft = await a.post("/api/bottling-lots", {
      productId: prod.body.id, vintage: 2025, plannedQty: 3, bottledOn: "2026-03-01",
      sources: [{ id: w.body.id, pct: 100 }],
    });
    const r1 = await a.post(`/api/bottling-lots/${draft.body.id}/receipt`, { txHash: TX });
    expect(r1.status).toBe(409);

    // cerrado+publicado → registrar → retirar → 409
    await a.post(`/api/bottling-lots/${draft.body.id}/codes`, {});
    await a.post(`/api/bottling-lots/${draft.body.id}/close`, { actualQty: 3 });
    await a.post(`/api/bottling-lots/${draft.body.id}/publish`, {});
    expect((await a.post(`/api/bottling-lots/${draft.body.id}/receipt`, { txHash: TX })).status).toBe(201);
    await a.post(`/api/bottling-lots/${draft.body.id}/recall`, { reason: "prueba" });
    const r2 = await a.post(`/api/bottling-lots/${draft.body.id}/receipt`, { txHash: TX2 });
    expect(r2.status).toBe(409);
  });
});

describe("GET /l/:id/receipt", () => {
  it("unregistered → matches → unavailable por recall/config/read", async () => {
    const a = await signup("G1 Epsilon", "g1e@test.dev");
    const me = await a.get("/api/session");
    const lot = await makeClosedPublishedLot(a, "E");
    const anon = client();

    // sin fila → unregistered (público, sin detalles)
    const none = await anon.get(`/api/l/${lot}/receipt`);
    expect(none.status).toBe(200);
    expect(none.body.status).toBe("unregistered");

    // registrar
    cfg = { contract: CONTRACT, wineryId: me.body.winery.id, wineryPublicKey: PUBKEY };
    readMode = "ok";
    expect((await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: TX })).status).toBe(201);

    // lectura actual coincide → matches con ledger/explorer
    const ok = await anon.get(`/api/l/${lot}/receipt`);
    expect(ok.body.status).toBe("matches");
    expect(ok.body.dataHash).toMatch(/^[0-9a-f]{64}$/);
    expect(ok.body.txHash).toBe(TX);
    expect(ok.body.readAtLedger).toBe(12350);
    expect(ok.body.explorer).toContain("stellar.expert");

    // read falla ahora → unavailable (NUNCA verde con datos viejos)
    readMode = "net";
    const down = await anon.get(`/api/l/${lot}/receipt`);
    expect(down.body.status).toBe("unavailable");
    readMode = "ok";

    // config desvíada (otra cuenta pública) → unavailable
    const saved = cfg!.wineryPublicKey;
    cfg = { ...cfg!, wineryPublicKey: StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 3)) };
    const drift = await anon.get(`/api/l/${lot}/receipt`);
    expect(drift.body.status).toBe("unavailable");
    cfg = { ...cfg!, wineryPublicKey: saved };

    // lote retirado → unavailable aunque la evidencia exista
    await a.post(`/api/bottling-lots/${lot}/recall`, { reason: "fin de prueba" });
    const recalled = await anon.get(`/api/l/${lot}/receipt`);
    expect(recalled.body.status).toBe("unavailable");
  });

  it("hasReceipt aparece en /l/:id y /v/:code solo con evidencia", async () => {
    const a = await signup("G1 Zeta", "g1z@test.dev");
    const me = await a.get("/api/session");
    cfg = { contract: CONTRACT, wineryId: me.body.winery.id, wineryPublicKey: PUBKEY };
    const lot = await makeClosedPublishedLot(a, "Z");
    const anon = client();

    const before = await anon.get(`/api/l/${lot}`);
    expect(before.body.hasReceipt).toBe(false);

    await a.post(`/api/bottling-lots/${lot}/receipt`, { txHash: TX });
    const after = await anon.get(`/api/l/${lot}`);
    expect(after.body.hasReceipt).toBe(true);

    // /v/:code también expone el booleano en el resumen del lote
    const csv = await a.get(`/api/bottling-lots/${lot}/codes.csv`);
    const firstCode = String(csv.body).split("\r\n").slice(1)
      .map((l: string) => l.split('","').map((s: string) => s.replace(/^"|"$/g, "")))
      .find((c: string[]) => c[3] === "active")?.[1];
    const unit = await anon.get(`/api/v/${firstCode}`);
    expect(unit.body.lot.hasReceipt).toBe(true);
  });
});

describe("resolveG1 (multi-tenant)", () => {
  it("sin contrato → null; contrato inválido → null; override piloto; perfil de bodega", async () => {
    const { resolveG1, g1Contract } = await import("../services/g1.js");
    const saved = {
      c: process.env.STELLAR_G1_CONTRACT_ID,
      w: process.env.STELLAR_G1_WINERY_ID,
      p: process.env.STELLAR_G1_WINERY_PUBLIC_KEY,
    };
    try {
      delete process.env.STELLAR_G1_CONTRACT_ID;
      delete process.env.STELLAR_G1_WINERY_ID;
      delete process.env.STELLAR_G1_WINERY_PUBLIC_KEY;
      expect(g1Contract()).toBeNull();
      expect(resolveG1("wy-cualquiera")).toBeNull();

      // contrato inválido → null
      process.env.STELLAR_G1_CONTRACT_ID = "no-es-un-contrato";
      expect(g1Contract()).toBeNull();

      // contrato válido, bodega sin cuenta en perfil ni override → null
      process.env.STELLAR_G1_CONTRACT_ID = CONTRACT;
      expect(g1Contract()).toBe(CONTRACT);
      expect(resolveG1("wy-sin-perfil-ni-nada")).toBeNull();

      // override piloto: aplica SOLO al tenant fijado
      const a = await signup("G1 Eta", "g1eta@test.dev");
      const me = await a.get("/api/session");
      process.env.STELLAR_G1_WINERY_ID = me.body.winery.id;
      process.env.STELLAR_G1_WINERY_PUBLIC_KEY = PUBKEY;
      const pinned = resolveG1(me.body.winery.id);
      expect(pinned).toEqual({ contract: CONTRACT, wineryPublicKey: PUBKEY });
      expect(resolveG1("wy-otra-bodega")).toBeNull(); // no fija ajenos

      // override inválido → null y NO cae al perfil
      process.env.STELLAR_G1_WINERY_PUBLIC_KEY = "G-invalida";
      expect(resolveG1(me.body.winery.id)).toBeNull();

      // sin override: la cuenta del PERFIL de la bodega manda
      delete process.env.STELLAR_G1_WINERY_ID;
      delete process.env.STELLAR_G1_WINERY_PUBLIC_KEY;
      const rr = await fetch(`${base}/api/winery`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: (a as unknown as { cookieHeader: string }).cookieHeader },
        body: JSON.stringify({ stellarAccount: PUBKEY }),
      });
      expect(rr.status).toBe(200);
      expect(resolveG1(me.body.winery.id)).toEqual({ contract: CONTRACT, wineryPublicKey: PUBKEY });
      // otra bodega sin cuenta declarada sigue sin resolución
      expect(resolveG1("wy-otra-bodega")).toBeNull();
    } finally {
      if (saved.c) process.env.STELLAR_G1_CONTRACT_ID = saved.c; else delete process.env.STELLAR_G1_CONTRACT_ID;
      if (saved.w) process.env.STELLAR_G1_WINERY_ID = saved.w; else delete process.env.STELLAR_G1_WINERY_ID;
      if (saved.p) process.env.STELLAR_G1_WINERY_PUBLIC_KEY = saved.p; else delete process.env.STELLAR_G1_WINERY_PUBLIC_KEY;
    }
  });
});
