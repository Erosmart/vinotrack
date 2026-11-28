import { db } from "../db.js";
import { payloadHash } from "../services/hash.js";
import { buildPayload, type Cultivar, type LotFacts } from "./fixture.js";

// Semilla del Herbario: exactamente dos especímenes publicados en una base
// vacía. Nunca corre sobre una base con lotes previos ni sin HERBARIO_DEMO=1.
const SEEDS: { id: string; product: Cultivar; bottledOn: string }[] = [
  { id: "L-2026-0412", product: "Malbec", bottledOn: "2026-11-15" },
  { id: "L-2026-0413", product: "Chardonnay", bottledOn: "2026-11-15" },
];

function ensureCatalog() {
  db.prepare(
    `INSERT OR IGNORE INTO winery (id, legal_name) VALUES ('bodega-finca-del-viento', 'Finca del Viento (bodega ficticia)')`,
  ).run();
  for (const c of ["Malbec", "Chardonnay"] as const) {
    const cepaId = `cepa-${c.toLowerCase()}`;
    db.prepare(`INSERT OR IGNORE INTO cepa (id, name) VALUES (?, ?)`).run(
      cepaId,
      c,
    );
    db.prepare(
      `INSERT OR IGNORE INTO product (id, winery_id, name, composition_json, format_ml, ig, elabel_template_json)
       VALUES (?, 'bodega-finca-del-viento', ?, ?, 750, 'IG Valle de Uco (simulada)', '{}')`,
    ).run(`prod-${c.toLowerCase()}-750`, c, JSON.stringify([{ cepa_id: cepaId, pct: 100 }]));
  }
}

export function seedDemoIfEmpty() {
  const { n } = db
    .prepare(`SELECT COUNT(*) AS n FROM bottling_lot`)
    .get() as { n: number };
  if (n > 0) return false;

  ensureCatalog();
  const insLot = db.prepare(
    `INSERT INTO bottling_lot (id, product_id, planned_qty, actual_qty, bottled_at, vintage, state, data_hash)
     VALUES (?, ?, 600, 600, ?, 2026, 'closed', ?)`,
  );
  const insPub = db.prepare(
    `INSERT INTO demo_publication (lot_id, snapshot_json, data_hash, published)
     VALUES (?, ?, ?, 1)`,
  );
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const s of SEEDS) {
      const facts: LotFacts = {
        id: s.id,
        product: s.product,
        vintage: 2026,
        bottledOn: s.bottledOn,
        bottles: 600,
      };
      const payload = buildPayload(facts);
      const hash = payloadHash(payload);
      insLot.run(s.id, `prod-${s.product.toLowerCase()}-750`, s.bottledOn, hash);
      insPub.run(s.id, JSON.stringify(payload), hash);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}
