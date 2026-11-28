import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type * as sqlite from "node:sqlite";

// Migraciones de datos legacy — la base vieja (sin serial, sin role,
// code_hash = SHA-256 simple) debe normalizarse UNA vez al abrirla con el
// esquema actual, y las migraciones no deben re-ejecutarse ni reescribir
// decisiones posteriores del operador.

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as typeof sqlite;

const plainSha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

function buildLegacyDb(dbPath: string) {
  const legacy = new DatabaseSync(dbPath);
  legacy.exec(`
CREATE TABLE winery (id TEXT PRIMARY KEY, legal_name TEXT NOT NULL, cuit TEXT, inv_number TEXT, address TEXT, stellar_account TEXT);
CREATE TABLE operator (id TEXT PRIMARY KEY, winery_id TEXT NOT NULL, email TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE actor (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, location TEXT);
CREATE TABLE actor_owner (actor_id TEXT NOT NULL, winery_id TEXT NOT NULL, PRIMARY KEY (actor_id, winery_id));
CREATE TABLE cepa (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE product (id TEXT PRIMARY KEY, winery_id TEXT NOT NULL, name TEXT NOT NULL, cultivar TEXT, format_ml INTEGER NOT NULL, region TEXT, elabel_json TEXT);
CREATE TABLE harvest_lot (id TEXT PRIMARY KEY, farm_id TEXT NOT NULL, cepa_id TEXT NOT NULL, kg REAL NOT NULL, delivered_at TEXT, brix REAL);
CREATE TABLE wine_lot (id TEXT PRIMARY KEY, winery_id TEXT NOT NULL, vessel TEXT NOT NULL, started_at TEXT);
CREATE TABLE wine_lot_source (wine_lot_id TEXT NOT NULL, harvest_lot_id TEXT NOT NULL, pct INTEGER NOT NULL);
CREATE TABLE bottling_lot (id TEXT PRIMARY KEY, product_id TEXT NOT NULL, planned_qty INTEGER NOT NULL, actual_qty INTEGER, bottled_at TEXT, vintage INTEGER, state TEXT NOT NULL DEFAULT 'draft', data_hash TEXT, merkle_root TEXT, nutrition_json TEXT, dry_materials_json TEXT);
CREATE TABLE bottling_lot_source (bottling_lot_id TEXT NOT NULL, wine_lot_id TEXT NOT NULL, pct INTEGER NOT NULL);
CREATE TABLE unit (id TEXT PRIMARY KEY, bottling_lot_id TEXT NOT NULL, code TEXT NOT NULL UNIQUE, code_hash TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'generated', first_scan_at TEXT, scan_count INTEGER NOT NULL DEFAULT 0);
CREATE TABLE scan_event (id TEXT PRIMARY KEY, unit_id TEXT NOT NULL, scanned_at TEXT NOT NULL, approx_country TEXT);
CREATE TABLE session (token_hash TEXT PRIMARY KEY, operator_id TEXT NOT NULL, winery_id TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE document (id TEXT PRIMARY KEY, bottling_lot_id TEXT NOT NULL, type TEXT NOT NULL, number TEXT, issued_at TEXT, file_ref TEXT, doc_hash TEXT, state TEXT NOT NULL DEFAULT 'uploaded');
CREATE TABLE doc_blob (document_id TEXT PRIMARY KEY, data BLOB NOT NULL);
CREATE TABLE wine_analysis (id TEXT PRIMARY KEY, wine_lot_id TEXT NOT NULL, number TEXT, issued_at TEXT, doc_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE wine_analysis_blob (analysis_id TEXT PRIMARY KEY, data BLOB NOT NULL);
CREATE TABLE chain_event (id TEXT PRIMARY KEY, bottling_lot_id TEXT NOT NULL, kind TEXT NOT NULL, payload_json TEXT, event_hash TEXT, actor_id TEXT, level INTEGER NOT NULL DEFAULT 1, revoked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE event_revocation (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL, reason TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE invitation (token_hash TEXT PRIMARY KEY, event_id TEXT NOT NULL, actor_id TEXT NOT NULL, created_by TEXT NOT NULL, expires_at TEXT NOT NULL, acknowledged_at TEXT, revoked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE g1_receipt (lot_id TEXT PRIMARY KEY, contract_id TEXT NOT NULL, winery_account TEXT NOT NULL, tx_hash TEXT NOT NULL, registered_ledger INTEGER, read_ledger INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')));
`);

  legacy.prepare(`INSERT INTO winery (id, legal_name) VALUES ('wy-legacy', 'Bodega Legacy')`).run();
  legacy.prepare(`INSERT INTO operator (id, winery_id, email, pass_hash, created_at) VALUES ('op-viejo', 'wy-legacy', 'viejo@x.dev', 'x', '2025-01-01 00:00:00')`).run();
  legacy.prepare(`INSERT INTO operator (id, winery_id, email, pass_hash, created_at) VALUES ('op-nuevo', 'wy-legacy', 'nuevo@x.dev', 'x', '2025-06-01 00:00:00')`).run();
  legacy.prepare(`INSERT INTO actor (id, name, role) VALUES ('act-1', 'Finca', 'farm')`).run();
  legacy.prepare(`INSERT INTO actor_owner (actor_id, winery_id) VALUES ('act-1', 'wy-legacy')`).run();
  legacy.prepare(`INSERT INTO cepa (id, name) VALUES ('cepa-1', 'Malbec')`).run();
  legacy.prepare(`INSERT INTO product (id, winery_id, name, format_ml) VALUES ('prod-1', 'wy-legacy', 'Vino', 750)`).run();
  legacy.prepare(`INSERT INTO harvest_lot (id, farm_id, cepa_id, kg) VALUES ('C-2025-0001', 'act-1', 'cepa-1', 1000)`).run();
  legacy.prepare(`INSERT INTO wine_lot (id, winery_id, vessel) VALUES ('V-2025-0001', 'wy-legacy', 'T1')`).run();
  legacy.prepare(`INSERT INTO bottling_lot (id, product_id, planned_qty, state) VALUES ('L-2025-0001', 'prod-1', 3, 'draft')`).run();
  for (let i = 1; i <= 3; i++) {
    const code = `VT-LEGACY-${i}`;
    legacy
      .prepare(`INSERT INTO unit (id, bottling_lot_id, code, code_hash, state) VALUES (?, 'L-2025-0001', ?, ?, 'generated')`)
      .run(`unt-L-2025-0001-${String(i).padStart(5, "0")}`, code, plainSha(code));
  }
  legacy.close();
}

// db.ts es singleton por proceso — la migración se verifica en un PROCESO
// HIJO con DATABASE_PATH apuntando a la base legacy construida aquí.
function runMigratedDbProbe(dbPath: string): string {
  const probe = `
    process.env.DATABASE_PATH = ${JSON.stringify(dbPath)};
    process.env.VINOTRACK_APP = "1";
    const { db } = await import(${JSON.stringify(pathToFileURL(path.resolve(__dirname, "db.ts")).href)});
    const { leafHash } = await import(${JSON.stringify(pathToFileURL(path.resolve(__dirname, "services/merkle.ts")).href)});
    const units = db.prepare("SELECT id, serial, code, code_hash FROM unit ORDER BY serial").all();
    const ops = db.prepare("SELECT id, role FROM operator ORDER BY created_at").all();
    const cols = db.prepare("PRAGMA table_info(wine_lot)").all();
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    const metas = db.prepare("SELECT key FROM schema_meta").all();
    console.log(JSON.stringify({
      units, ops,
      wineCols: cols.map((c) => c.name),
      tables: tables.map((t) => t.name),
      metas: metas.map((m) => m.key),
      leafHashSample: leafHash("VT-LEGACY-1"),
    }));
  `;
  const { execFileSync } = require("node:child_process") as typeof import("node:child_process");
  const probePath = path.join(tmpdir(), `vt-probe-${Math.random().toString(36).slice(2)}.mts`);
  require("node:fs").writeFileSync(probePath, probe);
  try {
    const tsx = path.resolve(__dirname, "../node_modules/tsx/dist/cli.mjs");
    return execFileSync(process.execPath, [tsx, probePath], {
      encoding: "utf8",
      env: { ...process.env, NODE_OPTIONS: "" },
    }).trim();
  } finally {
    require("node:fs").unlinkSync(probePath);
  }
}

describe("migraciones legacy de datos", () => {
  it("base pre-corrección: seriales, roles, code_hash y esquema quedan normalizados una vez", () => {
    const tmp = mkdtempSync(path.join(tmpdir(), "vt-mig-"));
    const dbPath = path.join(tmp, "legacy.db");
    buildLegacyDb(dbPath);

    const out = JSON.parse(runMigratedDbProbe(dbPath));

    // seriales persistentes derivados del sufijo del id
    expect(out.units).toHaveLength(3);
    expect(out.units.map((u: { serial: number }) => u.serial)).toEqual([1, 2, 3]);
    expect(out.units[0].id).toContain("00001");

    // code_hash migrado a hoja domain-separated (no sha256 simple)
    expect(out.units[0].code_hash).toBe(out.leafHashSample);
    expect(out.units[0].code_hash).not.toBe(plainSha("VT-LEGACY-1"));

    // roles: el operador más viejo admin, el resto operator
    expect(out.ops[0]).toEqual({ id: "op-viejo", role: "admin" });
    expect(out.ops[1]).toEqual({ id: "op-nuevo", role: "operator" });

    // esquema nuevo presente
    expect(out.wineCols).toContain("volume_liters");
    expect(out.tables).toContain("seq_counter");
    expect(out.tables).toContain("schema_meta");
    expect(out.metas).toEqual(
      expect.arrayContaining(["m1_operator_roles", "m2_unit_serials", "m3_unit_codehash"]),
    );
  }, 30000);
});
