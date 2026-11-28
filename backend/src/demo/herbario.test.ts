import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

// Suite API del Herbario demo — base SQLite temporal aislada, nunca la
// base de vista previa del usuario.
let base = "";
let server: Server;
let tmpDir = "";

const GOLDEN_HASH =
  "bcba3e6be83c4e53aa476f0d53185b4b2c2c4288217c53afab69065324b3e737";

beforeAll(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), "vinotrack-herbario-test-"));
  process.env.DATABASE_PATH = join(tmpDir, "test.db");
  process.env.HERBARIO_DEMO = "1";
  process.env.PUBLIC_BASE_URL = "http://127.0.0.1:9";
  process.env.ALLOWED_ORIGINS = "http://127.0.0.1:5199,http://localhost:5199";
  const { createApp } = await import("../app.js");
  const app = await createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((r) => server.close(r));
  const { db } = await import("../db.js");
  db.close();
  rmSync(tmpDir, { recursive: true, force: true });
});

const api = (p: string, init?: RequestInit) => fetch(`${base}/api${p}`, init);
const json = (body: unknown, extra?: RequestInit) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
  ...extra,
});

describe("semilla y consulta pública", () => {
  it("siembra exactamente dos especímenes publicados", async () => {
    const r = await api("/herbario");
    expect(r.status).toBe(200);
    const lots = await r.json();
    expect(lots).toHaveLength(2);
    expect(lots.map((l: { id: string }) => l.id).sort()).toEqual([
      "L-2026-0412",
      "L-2026-0413",
    ]);
    expect(lots.every((l: { state: string }) => l.state === "published")).toBe(
      true,
    );
  });

  it("Malbec coincide con el hash dorado del fixture vector-lote-v1", async () => {
    const r = await api("/l/L-2026-0412");
    expect(r.status).toBe(200);
    const data = await r.json();
    expect(data.registry).toBe("local");
    expect(data.dataHash).toBe(GOLDEN_HASH);
    expect(data.payload.product).toBe("Malbec");
    expect(data.payload.lot).toBe("L-2026-0412");
    expect(data.payload.bottles).toBe(600);
    expect(data.payload.elabel.allergens).toContain("Sulfitos");
  });

  it("lote desconocido → 404 honesto", async () => {
    expect((await api("/l/L-2099-9999")).status).toBe(404);
    expect((await api("/bottling-lots/L-2099-9999")).status).toBe(404);
  });
});

describe("ciclo de vida del lote", () => {
  let lotId = "";

  it("crea un lote draft y rechaza datos inválidos", async () => {
    const bad = await api(
      "/bottling-lots",
      json({ product: "Malbec", vintage: 2026, plannedQty: 0, bottledOn: "2026-11-15" }),
    );
    expect(bad.status).toBe(400);
    const badDate = await api(
      "/bottling-lots",
      json({ product: "Malbec", vintage: 2026, plannedQty: 10, bottledOn: "2026-02-30" }),
    );
    expect(badDate.status).toBe(400);
    const badProduct = await api(
      "/bottling-lots",
      json({ product: "Pinot", vintage: 2026, plannedQty: 10, bottledOn: "2026-11-15" }),
    );
    expect(badProduct.status).toBe(400);

    const ok = await api(
      "/bottling-lots",
      json({ product: "Chardonnay", vintage: 2026, plannedQty: 120, bottledOn: "2026-12-01" }),
    );
    expect(ok.status).toBe(201);
    const lot = await ok.json();
    expect(lot.state).toBe("draft");
    expect(lot.id).toMatch(/^L-\d{4}-\d{4}$/);
    lotId = lot.id;
  });

  it("un draft no es público", async () => {
    expect((await api(`/l/${lotId}`)).status).toBe(404);
    expect((await api(`/bottling-lots/${lotId}/qr`)).status).toBe(404);
    const idx = await api("/herbario");
    expect(await idx.json()).toHaveLength(2);
  });

  it("cierra con cantidad real; reintento idéntico OK, distinto 409", async () => {
    const tooMany = await api(
      `/bottling-lots/${lotId}/close`,
      json({ actualQty: 999 }),
    );
    expect(tooMany.status).toBe(400);

    const c1 = await api(`/bottling-lots/${lotId}/close`, json({ actualQty: 100 }));
    expect(c1.status).toBe(200);
    expect((await c1.json()).state).toBe("closed");

    const again = await api(`/bottling-lots/${lotId}/close`, json({ actualQty: 100 }));
    expect(again.status).toBe(200);

    const conflict = await api(
      `/bottling-lots/${lotId}/close`,
      json({ actualQty: 90 }),
    );
    expect(conflict.status).toBe(409);

    // Cantidad distinta aunque supere lo planificado: el retrato inmutable
    // manda → 409, no 400.
    const overPlan = await api(
      `/bottling-lots/${lotId}/close`,
      json({ actualQty: 999 }),
    );
    expect(overPlan.status).toBe(409);
  });

  it("publicar es idempotente y habilita la ficha pública + QR PNG", async () => {
    const before = await api(`/l/${lotId}`);
    expect(before.status).toBe(404); // cerrado pero aún no publicado

    const p1 = await api(`/bottling-lots/${lotId}/publish`, json({}));
    expect(p1.status).toBe(200);
    expect((await p1.json()).state).toBe("published");

    const p2 = await api(`/bottling-lots/${lotId}/publish`, json({}));
    expect(p2.status).toBe(200);

    const pub = await api(`/l/${lotId}`);
    expect(pub.status).toBe(200);
    const data = await pub.json();
    expect(data.registry).toBe("local");
    expect(data.payload.bottles).toBe(100);

    const qr = await api(`/bottling-lots/${lotId}/qr`);
    expect(qr.status).toBe(200);
    expect(qr.headers.get("content-type")).toBe("image/png");
    const buf = new Uint8Array(await qr.arrayBuffer());
    expect([...buf.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it("publicar un draft → 409", async () => {
    const created = await api(
      "/bottling-lots",
      json({ product: "Malbec", vintage: 2026, plannedQty: 50, bottledOn: "2026-12-02" }),
    );
    const { id } = await created.json();
    const r = await api(`/bottling-lots/${id}/publish`, json({}));
    expect(r.status).toBe(409);
  });
});

describe("guarda de mismo origen", () => {
  it("rechaza origen cruzado forjado", async () => {
    const r = await api(
      "/bottling-lots",
      json(
        { product: "Malbec", vintage: 2026, plannedQty: 10, bottledOn: "2026-12-03" },
        { headers: { "content-type": "application/json", origin: "https://evil.example" } },
      ),
    );
    expect(r.status).toBe(403);
  });

  it("rechaza escritura sin JSON", async () => {
    const r = await fetch(`${base}/api/bottling-lots`, {
      method: "POST",
      headers: { "content-type": "text/plain", origin: "http://127.0.0.1:5199" },
      body: "hola",
    });
    expect(r.status).toBe(415);
  });

  it("acepta origen permitido explícito", async () => {
    const r = await api(
      "/bottling-lots",
      json(
        { product: "Malbec", vintage: 2026, plannedQty: 10, bottledOn: "2026-12-04" },
        { headers: { "content-type": "application/json", origin: "http://127.0.0.1:5199" } },
      ),
    );
    expect(r.status).toBe(201);
  });
});
