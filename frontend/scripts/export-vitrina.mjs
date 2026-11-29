// =====================================================================
// Exportador de la vitrina estática — regenera frontend/src/lib/vitrina/data.ts
// desde una instancia sembrada y CONFIRMADA on-chain.
//
// La vitrina es la copia congelada de la demo que va horneada en el
// bundle del frontend: garantiza que la home, las botellas y las fichas
// se vean siempre (base vacía, siembra en curso o testnet caída), y su
// evidencia es genuina — la prueba Merkle recomputa en el navegador y
// los anclajes viven en la testnet pública de Stellar.
//
// Uso (desde frontend/):
//   node scripts/export-vitrina.mjs
//
// Variables opcionales:
//   VT_API   backend sembrado   (default http://127.0.0.1:3000)
//   VT_CODES carpeta demo-fabrica con los codigos.csv por lote
//            (default ../demo-fabrica)
//
// IMPORTANTE: exportar solo cuando las escrituras on-chain estén
// confirmadas — si no, la vitrina congela estados "pending" mentirosos.
// =====================================================================
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const API = (process.env.VT_API ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const CODES_DIR = path.resolve(process.env.VT_CODES ?? "../demo-fabrica");

async function get(p) {
  const r = await fetch(API + "/api" + p);
  if (!r.ok) throw new Error(`GET ${p} → ${r.status}`);
  return r.json();
}

// primera botella no anulada de un lote, leída del CSV que generó la
// fábrica (mismo criterio que el endpoint /herbario/demo del backend)
function primeraBotella(lotId) {
  // los lotes 2-5 tienen su CSV por carpeta; el lote 1 (fábrica original)
  // lo tiene en la raíz de demo-fabrica
  let ruta = path.join(CODES_DIR, lotId, "codigos.csv");
  try {
    readFileSync(ruta);
  } catch {
    ruta = path.join(CODES_DIR, "codigos.csv");
  }
  const csv = readFileSync(ruta, "utf8").replace(/^﻿/, "");
  const rows = csv.split(/\r?\n/).slice(1).filter(Boolean)
    .map((l) => l.split('","').map((s) => s.replace(/^"|"$/g, "")));
  const activa = rows.find((c) => c[3] !== "voided");
  if (!activa) throw new Error(`${lotId}: sin botellas activas en el CSV`);
  return activa[2].split("/v/").pop();
}

const herbario = (await get("/herbario")).sort((a, b) => a.id.localeCompare(b.id));
if (!herbario.length) throw new Error("el herbario está vacío — ¿está sembrada la demo?");

const lotes = [];
for (const row of herbario) {
  const code = primeraBotella(row.id);
  const [ficha, fichaVerify, unidad, unidadVerify] = await Promise.all([
    get(`/l/${encodeURIComponent(row.id)}`),
    get(`/l/${encodeURIComponent(row.id)}/verify`),
    get(`/v/${encodeURIComponent(code)}`),
    get(`/v/${encodeURIComponent(code)}/verify`),
  ]);
  lotes.push({
    lotId: row.id,
    code,
    product: row.product,
    recalled: row.recalled === true,
    ficha, fichaVerify, unidad, unidadVerify,
  });
  const chain = unidad?.lot?.chain?.status ?? unidad?.chain?.status ?? "?";
  console.log(`  ${row.id} · ${row.product} · botella ${code} · chain: ${chain}`);
  if (chain !== "confirmed") {
    console.warn(`  ⚠ OJO: ${row.id} no está confirmado on-chain — la vitrina congelaría un estado provisorio`);
  }
}

const ts = `// GENERADO por scripts/export-vitrina.mjs — no editar a mano.
// Copia congelada de la demo de referencia; regenerar contra una instancia
// sembrada y confirmada on-chain. Ver el comentario de ./index.ts.

export const herbarioJson = ${JSON.stringify(herbario, null, 2)};

export const lotesJson = ${JSON.stringify(lotes, null, 2)};
`;

writeFileSync(new URL("../src/lib/vitrina/data.ts", import.meta.url), ts, "utf8");
console.log(`\nvitrina escrita: ${lotes.length} lotes · src/lib/vitrina/data.ts`);
