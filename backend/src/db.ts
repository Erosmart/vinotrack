import Database from "better-sqlite3";

// Spec técnica §1 — tres niveles: catálogo (cepa/producto), lotes
// (cosecha → vino → embotellado) y unidades. SQLite dev → Postgres prod.
export const db = new Database(process.env.DATABASE_PATH ?? "./vinotrack.db");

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
  scan_count INTEGER NOT NULL DEFAULT 0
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
`);
