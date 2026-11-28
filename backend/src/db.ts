import { createRequire } from "node:module";
import type * as sqlite from "node:sqlite";
import { leafHash } from "./services/merkle.js";

// node:sqlite es experimental en Node 24 y no figura en module.builtinModules:
// vite/vitest no resuelven el especificador, así que se carga vía require
// nativo (misma API DatabaseSync en runtime y en tsc).
const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as typeof sqlite;

// Spec técnica §1 — tres niveles: catálogo (cepa/producto), lotes
// (cosecha → vino → embotellado) y unidades. SQLite dev → Postgres prod.
// Demo local Herbario: base separada para no mezclarse con `vinotrack.db`.
export const db = new DatabaseSync(
  process.env.DATABASE_PATH ?? "./vinotrack-herbario-demo.db",
);

db.exec("PRAGMA foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS winery (
  id TEXT PRIMARY KEY,
  legal_name TEXT NOT NULL,
  cuit TEXT,
  inv_number TEXT,
  address TEXT,
  stellar_account TEXT        -- custodiada, spec §2 paso 1
);

-- fincas, proveedores de insumos, laboratorios, auditores, importadores
CREATE TABLE IF NOT EXISTS actor (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('farm','supplier','lab','auditor','importer')),
  name TEXT NOT NULL,
  location TEXT,
  stellar_account TEXT        -- propia; firma = nivel 3 (o 4 si lab/auditor)
);

-- catálogo cerrado de varietales (spec §2 paso 2)
CREATE TABLE IF NOT EXISTS cepa (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE   -- Malbec, Torrontés, ...
);

-- SKU: se define una vez, sirve para todos sus lotes
CREATE TABLE IF NOT EXISTS product (
  id TEXT PRIMARY KEY,
  winery_id TEXT NOT NULL REFERENCES winery(id),
  name TEXT NOT NULL,         -- "Los Andes Reserva Malbec 750 ml"
  brand TEXT,
  composition_json TEXT,      -- [{cepa_id, pct}] — cepa única o corte
  format_ml INTEGER NOT NULL, -- 750, 375, 1500...
  ig TEXT,                    -- Indicación Geográfica
  elabel_template_json TEXT,  -- ingredientes, alérgenos, nutrición base
  marketing_json TEXT         -- fotos, notas de cata — NUNCA en e-label
);

-- lote de cosecha: entrega de uva de una finca
CREATE TABLE IF NOT EXISTS harvest_lot (
  id TEXT PRIMARY KEY,
  farm_id TEXT NOT NULL REFERENCES actor(id),
  cepa_id TEXT NOT NULL REFERENCES cepa(id),
  kg REAL NOT NULL,
  delivered_at TEXT NOT NULL,
  brix REAL,
  remito_doc_id TEXT,
  payload_hash TEXT
);

-- lote de vino (granel): tanque/barrica; mezcla N:M con cosechas
CREATE TABLE IF NOT EXISTS wine_lot (
  id TEXT PRIMARY KEY,
  winery_id TEXT NOT NULL REFERENCES winery(id),
  vessel TEXT,                -- Tanque T-07, barrica...
  started_at TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS wine_lot_source (
  wine_lot_id TEXT NOT NULL REFERENCES wine_lot(id),
  harvest_lot_id TEXT NOT NULL REFERENCES harvest_lot(id),
  pct REAL NOT NULL,          -- % de cada aporte
  PRIMARY KEY (wine_lot_id, harvest_lot_id)
);

-- lote de embotellado: EL lote para etiqueta y UE (spec §1)
CREATE TABLE IF NOT EXISTS bottling_lot (
  id TEXT PRIMARY KEY,        -- L-2026-0412
  product_id TEXT NOT NULL REFERENCES product(id),
  planned_qty INTEGER NOT NULL,
  actual_qty INTEGER,
  bottled_at TEXT,
  vintage INTEGER,
  abv REAL,                   -- viene del análisis, no se tipea
  nutrition_json TEXT,        -- valores finales /100 ml
  dry_materials_json TEXT,    -- corcho/botella/etiqueta: proveedor+lote
  best_before TEXT,           -- solo aceite de oliva
  state TEXT NOT NULL DEFAULT 'draft'
    CHECK (state IN ('draft','bottling','closed','anchored','exported','recalled')),
  data_hash TEXT,
  merkle_root TEXT,
  anchor_tx TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bottling_lot_source (
  bottling_lot_id TEXT NOT NULL REFERENCES bottling_lot(id),
  wine_lot_id TEXT NOT NULL REFERENCES wine_lot(id),
  pct REAL NOT NULL,
  PRIMARY KEY (bottling_lot_id, wine_lot_id)
);

-- unidad = botella; código aleatorio no adivinable (spec §2 paso 6)
CREATE TABLE IF NOT EXISTS unit (
  id TEXT PRIMARY KEY,
  bottling_lot_id TEXT NOT NULL REFERENCES bottling_lot(id),
  code TEXT NOT NULL UNIQUE,
  code_hash TEXT NOT NULL,    -- hoja del árbol de Merkle
  state TEXT NOT NULL DEFAULT 'generated'
    CHECK (state IN ('generated','active','scanned','opened','voided','suspicious')),
  first_scan_at TEXT,
  scan_count INTEGER NOT NULL DEFAULT 0,
  serial INTEGER              -- posición de generación persistente (1..n)
);

-- eventos de cadena: cada uno apunta al lote (spec §2 paso 8)
CREATE TABLE IF NOT EXISTS chain_event (
  id TEXT PRIMARY KEY,
  bottling_lot_id TEXT NOT NULL REFERENCES bottling_lot(id),
  kind TEXT NOT NULL,         -- harvest|elaboration|aging|analysis|bottling|export|import|cert
  payload_json TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  actor_id TEXT REFERENCES actor(id),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 4),
  tx_hash TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS document (
  id TEXT PRIMARY KEY,
  bottling_lot_id TEXT NOT NULL REFERENCES bottling_lot(id),
  type TEXT NOT NULL,         -- vi1|lab_analysis|invoice|conformity|ig_cert|remito
  number TEXT,
  issued_at TEXT,
  file_ref TEXT,              -- local dev → S3 prod
  doc_hash TEXT,              -- sha256(pdf)
  state TEXT NOT NULL DEFAULT 'uploaded'
    CHECK (state IN ('uploaded','signed','anchored','revoked'))
);

-- escaneos: SOLO fuera de la sección e-label (spec §2 paso 10)
CREATE TABLE IF NOT EXISTS scan_event (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  approx_country TEXT,
  device TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Demo Herbario (aditiva): retrato público inmutable del lote cerrado.
-- published=1 → la ficha local es visible en /api/l/:id. Nunca es un
-- anclaje on-chain: registry:'local' lo declara en la respuesta.
CREATE TABLE IF NOT EXISTS demo_publication (
  lot_id TEXT PRIMARY KEY REFERENCES bottling_lot(id),
  snapshot_json TEXT NOT NULL,
  data_hash TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0
);

-- ===== VINOTRACK_APP: multi-tenant local =====

-- operador = usuario del panel de una bodega (email único normalizado)
CREATE TABLE IF NOT EXISTS operator (
  id TEXT PRIMARY KEY,
  winery_id TEXT NOT NULL REFERENCES winery(id),
  email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,          -- scrypt$N$r$p$salt$hash
  role TEXT NOT NULL DEFAULT 'operator'
    CHECK (role IN ('admin','operator')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- sesión: solo se guarda el hash del token; el token vive en cookie httpOnly
CREATE TABLE IF NOT EXISTS session (
  token_hash TEXT PRIMARY KEY,
  operator_id TEXT NOT NULL REFERENCES operator(id),
  winery_id TEXT NOT NULL REFERENCES winery(id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_session_exp ON session(expires_at);

-- propiedad de actores: finca/proveedor/lab/etc. pertenece a una bodega
CREATE TABLE IF NOT EXISTS actor_owner (
  actor_id TEXT PRIMARY KEY REFERENCES actor(id),
  winery_id TEXT NOT NULL REFERENCES winery(id)
);

-- invitación de un solo uso para que un actor ajeno "acuse" un evento
-- localmente (NO es firma ni sube nivel de verificación)
CREATE TABLE IF NOT EXISTS invitation (
  token_hash TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES chain_event(id),
  actor_id TEXT NOT NULL REFERENCES actor(id),
  created_by TEXT NOT NULL REFERENCES operator(id),
  expires_at TEXT NOT NULL,
  acknowledged_at TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- bytes privados de documentos (PDF análisis/VI-1): nunca públicos
CREATE TABLE IF NOT EXISTS doc_blob (
  document_id TEXT PRIMARY KEY REFERENCES document(id),
  data BLOB NOT NULL
);

-- análisis de laboratorio del VINO (granel): existe ANTES del embotellado.
-- Bytes privados en wine_analysis_blob; metadatos + doc_hash aquí.
CREATE TABLE IF NOT EXISTS wine_analysis (
  id TEXT PRIMARY KEY,
  wine_lot_id TEXT NOT NULL REFERENCES wine_lot(id),
  number TEXT,
  issued_at TEXT,
  doc_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wine_analysis_blob (
  analysis_id TEXT PRIMARY KEY REFERENCES wine_analysis(id),
  data BLOB NOT NULL
);

-- evidencia G1 (solo lectura): un comprobante Testnet verificado contra el
-- estado actual del contrato para UN lote. Nunca otorga privilegios —
-- es un registro de "esta tx atada a este snapshot fue leída y coincide".
CREATE TABLE IF NOT EXISTS g1_receipt (
  lot_id TEXT PRIMARY KEY REFERENCES bottling_lot(id),
  contract_id TEXT NOT NULL,
  winery_account TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  registered_ledger INTEGER NOT NULL,
  read_ledger INTEGER NOT NULL
);

-- revocación de evento: historial inmutable (append-only)
CREATE TABLE IF NOT EXISTS event_revocation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL REFERENCES chain_event(id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Columnas aditivas sobre tablas existentes (migración ligera para bases
// creadas antes de VINOTRACK_APP).
function ensureColumn(table: string, column: string, ddl: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}
ensureColumn("product", "cultivar", "cultivar TEXT");
ensureColumn("bottling_lot", "published", "published INTEGER NOT NULL DEFAULT 0");
ensureColumn("bottling_lot", "snapshot_json", "snapshot_json TEXT");
ensureColumn("bottling_lot", "recalled_reason", "recalled_reason TEXT");
ensureColumn("scan_event", "scan_id", "scan_id TEXT");
ensureColumn("scan_event", "anomaly", "anomaly TEXT");
ensureColumn("operator", "disabled_at", "disabled_at TEXT");
// document no tenía created_at en el esquema base — ALTER no admite
// defaults no constantes, así que las altas lo fijan con datetime('now').
ensureColumn("document", "created_at", "created_at TEXT");
// invalidación de PDFs subidos por error: nunca se borran (el hash es
// evidencia de auditoría) pero quedan marcados como revocados con motivo
ensureColumn("document", "revoked_at", "revoked_at TEXT");
ensureColumn("document", "revoked_reason", "revoked_reason TEXT");
ensureColumn("wine_analysis", "revoked_at", "revoked_at TEXT");
ensureColumn("wine_analysis", "revoked_reason", "revoked_reason TEXT");
// roles mínimos: la primera cuenta de cada bodega es admin y es la única
// que gestiona operadores. SQLite no permite ALTER con CHECK — el valor se
// valida en la capa de aplicación.
ensureColumn("operator", "role", "role TEXT NOT NULL DEFAULT 'operator'");
ensureColumn("unit", "serial", "serial INTEGER");
ensureColumn("wine_lot", "volume_liters", "volume_liters REAL");
db.exec(
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_scan_event_scanid
   ON scan_event(scan_id) WHERE scan_id IS NOT NULL`,
);

// Secuencias monotónicas por bodega/tipo/año: el contador jamás retrocede,
// así que borrar un borrador no reutiliza números y dos procesos no pisan
// la misma asignación (siempre dentro de BEGIN IMMEDIATE).
db.exec(`
CREATE TABLE IF NOT EXISTS seq_counter (
  winery_id TEXT NOT NULL,
  kind TEXT NOT NULL,       -- prefijo del id: 'C' cosecha, 'V' vino, 'L' embotellado
  year INTEGER NOT NULL,
  next INTEGER NOT NULL,
  PRIMARY KEY (winery_id, kind, year)
)`);

// Wallets custodiadas por el servidor (piloto testnet). El secret se guarda
// cifrado con AES-256-GCM bajo VINOTRACK_WALLET_KEY — ver services/wallet.ts.
db.exec(`
CREATE TABLE IF NOT EXISTS stellar_wallet (
  owner_kind TEXT NOT NULL,        -- 'winery' | 'actor'
  owner_id TEXT NOT NULL,
  public_key TEXT NOT NULL UNIQUE,
  secret_enc TEXT NOT NULL,        -- iv.tag.cipher en hex
  funded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (owner_kind, owner_id)
);

-- Cola persistente de escrituras on-chain. Sobrevive reinicios: si el
-- proceso cae entre la operación de negocio y la confirmación, el worker
-- reintenta al arrancar. Una fila confirmada jamás vuelve a pendiente.
CREATE TABLE IF NOT EXISTS chain_write (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,              -- register_actor|register_batch|add_event|set_unit_state|attest
  ref_id TEXT NOT NULL,            -- id de lote/evento o código de unidad (consulta de estado)
  args_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending|submitted|confirmed|failed
  tx_hash TEXT,
  ledger INTEGER,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chain_write_due ON chain_write(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_chain_write_ref ON chain_write(ref_id, kind, status);
`);

// ---- migraciones de datos: una sola ejecución, registradas en schema_meta ----

db.exec(`CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);

function migrationDone(key: string): boolean {
  return !!db.prepare(`SELECT 1 FROM schema_meta WHERE key = ?`).get(key);
}
function markMigration(key: string) {
  db.prepare(`INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)`)
    .run(key, new Date().toISOString());
}

// 1) Operadores pre-roles: el operador más antiguo de cada bodega pasa a
//    admin UNA vez; sin él nadie podría gestionar operadores. Se corre una
//    sola vez para no re-promover cuentas después de una baja intencional.
if (!migrationDone("m1_operator_roles")) {
  db.exec(`
    UPDATE operator SET role = 'admin'
    WHERE id IN (
      SELECT o.id FROM operator o
      WHERE NOT EXISTS (
        SELECT 1 FROM operator older
        WHERE older.winery_id = o.winery_id
          AND (older.created_at < o.created_at
               OR (older.created_at = o.created_at AND older.id < o.id))
      )
    )`);
  markMigration("m1_operator_roles");
}

// 2) Seriales persistentes: se derivan del propio id de unidad
//    (unt-<lote>-NNNNN, sufijo numérico zero-padded). Si el formato no
//    matchea, se numera por orden de rowid dentro del lote.
if (!migrationDone("m2_unit_serials")) {
  const rows = db
    .prepare(`SELECT id, bottling_lot_id, rowid AS rid FROM unit WHERE serial IS NULL ORDER BY bottling_lot_id, rowid`)
    .all() as { id: string; bottling_lot_id: string; rid: number }[];
  const upd = db.prepare(`UPDATE unit SET serial = ? WHERE id = ?`);
  const perLot = new Map<string, number>();
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const r of rows) {
      const m = /-(\d+)$/.exec(r.id);
      let serial = m ? parseInt(m[1], 10) : 0;
      if (!serial) serial = (perLot.get(r.bottling_lot_id) ?? 0) + 1;
      perLot.set(r.bottling_lot_id, serial);
      upd.run(serial, r.id);
    }
    markMigration("m2_unit_serials");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

// 3) code_hash legacy: antes de la corrección Merkle la columna guardaba
//    SHA-256 simple del código en vez de la hoja domain-separated. El valor
//    es DERIVADO (no forma parte de ningún compromiso — la raíz se calcula
//    del código bruto), así que normalizarlo es seguro incluso en lotes
//    cerrados: la verificación recomputa siempre la hoja del código bruto y
//    la raíz comprometida jamás se reescribe.
if (!migrationDone("m3_unit_codehash")) {
  const rows = db
    .prepare(`SELECT id, code, code_hash FROM unit`)
    .all() as { id: string; code: string; code_hash: string }[];
  const upd = db.prepare(`UPDATE unit SET code_hash = ? WHERE id = ?`);
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const r of rows) {
      const correct = leafHash(r.code);
      if (r.code_hash !== correct) upd.run(correct, r.id);
    }
    markMigration("m3_unit_codehash");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
