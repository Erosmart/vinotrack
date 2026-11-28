import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Rate limiting público — los GET de botella comparten la protección de los
// POST de escaneo: un anónimo no puede re-construir árboles Merkle a voluntad
// ni enumerar códigos en bucle. Límites bajos por env para verificar el 429
// real sin esperar 120 requests.

const tmp = mkdtempSync(path.join(tmpdir(), "vt-rl-"));
process.env.VINOTRACK_APP = "1";
process.env.DATABASE_PATH = path.join(tmp, "rl.db");
process.env.PUBLIC_BASE_URL = "http://127.0.0.1:3999";
process.env.REGISTRATION_KEY = "test-reg-key";
process.env.RATE_LIMIT_REGISTER = "500";
process.env.RATE_LIMIT_LOGIN = "500";
process.env.RATE_LIMIT_PUBLIC_READ = "4";
process.env.RATE_LIMIT_SCAN = "2";
process.env.HERBARIO_DEMO = "";

let server: Server;
let base = "";

async function call(method: string, p: string, body?: unknown, cookie = "") {
  const headers: Record<string, string> = {};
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

describe("rate limiting público", () => {
  it("GET /v/:code corta en 429 tras el límite por IP; POST scan igual", async () => {
    // pipeline mínimo hasta un lote publicado con seriales
    const reg = await call("POST", "/api/wineries", {
      name: "Tenant RL", email: "rl@test.dev", password: "clave-de-prueba-1", registrationKey: "test-reg-key",
    });
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get("set-cookie")!.split(";")[0];

    const actor = await call("POST", "/api/actors", { name: "Finca RL", role: "farm" }, cookie);
    const cepas = await call("GET", "/api/cepas", undefined, cookie);
    const malbec = cepas.body.find((x: any) => /malbec/i.test(x.name));
    const prod = await call("POST", "/api/products", {
      name: "Malbec RL", cultivar: "Malbec", formatMl: 750,
      elabel: { lang: "es", ingredients: ["uva"], allergens: [],
        per100ml: { energyKj: 1, energyKcal: 1, fatMg: 0, saturatesMg: 0, carbsMg: 1, sugarsMg: 0, proteinMg: 0, saltMg: 0 } },
    }, cookie);
    const harvest = await call("POST", "/api/harvest-lots", {
      farmId: actor.body.id, cepaId: malbec.id, kg: 500, deliveredOn: "2026-02-10",
    }, cookie);
    const wine = await call("POST", "/api/wine-lots", {
      vessel: "T-RL", sources: [{ id: harvest.body.id, pct: 100 }],
    }, cookie);
    const lot = await call("POST", "/api/bottling-lots", {
      productId: prod.body.id, vintage: 2025, plannedQty: 2, bottledOn: "2026-03-01",
      sources: [{ id: wine.body.id, pct: 100 }],
    }, cookie);
    await call("POST", `/api/bottling-lots/${lot.body.id}/codes`, {}, cookie);
    await call("POST", `/api/bottling-lots/${lot.body.id}/close`, { actualQty: 2 }, cookie);
    await call("POST", `/api/bottling-lots/${lot.body.id}/publish`, {}, cookie);

    const csv = await fetch(`${base}/api/bottling-lots/${lot.body.id}/codes.csv`, { headers: { cookie } });
    expect(csv.status).toBe(200);
    const rows = (await csv.text())
      .trim().split("\r\n").slice(1)
      .map((l) => l.split('","').map((c) => c.replace(/^"|"$/g, "")));
    const code = rows.find((cols) => cols[3] === "active")?.[1];
    expect(code).toBeTruthy();

    // GET público: las primeras 4 pasan, la 5.ª es 429
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await call("GET", `/api/v/${code}`)).status);
    }
    expect(statuses.slice(0, 4)).toEqual([200, 200, 200, 200]);
    expect(statuses[4]).toBe(429);
    expect(statuses[5]).toBe(429);

    // el scan POST tiene su propio bucket (límite 2) independiente del GET
    const scanStatuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      scanStatuses.push(
        (await call("POST", `/api/v/${code}/scan`, { scanId: `rl-${i}-${Math.random()}` })).status,
      );
    }
    expect(scanStatuses[2]).toBe(429);
    expect(scanStatuses[3]).toBe(429);
  }, 60000);
});
