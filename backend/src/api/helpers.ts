import type { Request, Response } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { payloadHash } from "../services/hash.js";
import { chainWriteStatus } from "../services/chain.js";

// ===== Helpers compartidos de la API VINOTRACK_APP =====
// Todo recurso privado se resuelve SIEMPRE a través de la bodega de la
// sesión (res.locals.wineryId). Lo ajeno responde 404, nunca 403.

export const wineryOf = (req: Request): string =>
  (req.res?.locals.wineryId as string) ?? "";

export function badRequest(res: Response, msg: string, details?: unknown) {
  return res.status(400).json({ error: msg, ...(details ? { details } : {}) });
}
export const notFound = (res: Response, what = "recurso") =>
  res.status(404).json({ error: `${what} no encontrado` });

const nfkc = (s: string, max: number) => {
  const t = s.normalize("NFKC").trim().replace(/\s+/g, " ");
  return t.length > 0 && t.length <= max ? t : null;
};
export const txt = (max: number) =>
  z.string().transform((s, ctx) => {
    const v = nfkc(s, max);
    if (v === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `texto inválido (1–${max} caracteres)` });
      return z.NEVER;
    }
    return v;
  });

// fecha civil real YYYY-MM-DD (rechaza 2026-02-31 y texto arbitrario)
export const isDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
export const dateStr = txt(10).refine(isDate, "fecha inválida YYYY-MM-DD");

// defensa CVE-2023-54404 — zod parsea TODOS los elementos del array antes de
// aplicar .max(): un array gigante dentro del límite del body JSON acumularía
// un issue por elemento inválido y agotaría la memoria del proceso. Este
// envoltorio chequea el largo ANTES de validar elementos (vía pipe), así la
// memoria consumida queda acotada por `max` sin importar el tamaño del input.
export const arr = <T extends z.ZodTypeAny>(item: T, max: number, min = 0) =>
  z
    .custom<unknown[]>((v) => Array.isArray(v) && v.length >= min && v.length <= max, {
      message: `cantidad de elementos inválida (${min}–${max})`,
    })
    .pipe(z.array(item).min(min).max(max));

/* ---------- propiedad (tenant) ---------- */

export function ownedActor(actorId: string, wineryId: string) {
  return db
    .prepare(
      `SELECT a.* FROM actor a JOIN actor_owner o ON o.actor_id = a.id
       WHERE a.id = ? AND o.winery_id = ?`,
    )
    .get(actorId, wineryId) as Record<string, unknown> | undefined;
}

export function ownedHarvest(id: string, wineryId: string) {
  return db
    .prepare(
      `SELECT h.* FROM harvest_lot h
       JOIN actor a ON a.id = h.farm_id
       JOIN actor_owner o ON o.actor_id = a.id
       WHERE h.id = ? AND o.winery_id = ?`,
    )
    .get(id, wineryId) as Record<string, unknown> | undefined;
}

export function ownedWine(id: string, wineryId: string) {
  return db
    .prepare(`SELECT * FROM wine_lot WHERE id = ? AND winery_id = ?`)
    .get(id, wineryId) as Record<string, unknown> | undefined;
}

export interface LotDb {
  id: string;
  product_id: string;
  planned_qty: number;
  actual_qty: number | null;
  bottled_at: string | null;
  vintage: number | null;
  state: string;
  data_hash: string | null;
  merkle_root: string | null;
  snapshot_json: string | null;
  published: number;
  recalled_reason: string | null;
  nutrition_json: string | null;
  dry_materials_json: string | null;
  winery_id: string;
  product_name: string;
  product_cultivar: string | null;
  product_format_ml: number;
  product_region: string | null;
  product_elabel: string | null;
}

export function ownedLot(id: string, wineryId: string): LotDb | undefined {
  return db
    .prepare(
      `SELECT b.*, w.id AS winery_id, p.name AS product_name,
              p.cultivar AS product_cultivar, p.format_ml AS product_format_ml,
              p.ig AS product_region, p.elabel_template_json AS product_elabel
       FROM bottling_lot b
       JOIN product p ON p.id = b.product_id
       JOIN winery w ON w.id = p.winery_id
       WHERE b.id = ? AND p.winery_id = ?`,
    )
    .get(id, wineryId) as LotDb | undefined;
}

/* ---------- validación compartida ---------- */

export const sourcesSchema = arr(
  z.object({ id: txt(64), pct: z.number().int().min(1).max(100) }).strict(),
  50,
  1,
).superRefine((arr, ctx) => {
  const ids = new Set<string>();
  let sum = 0;
  for (const s of arr) {
    if (ids.has(s.id))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "fuente duplicada" });
    ids.add(s.id);
    sum += s.pct;
  }
  if (sum !== 100)
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "los porcentajes deben sumar 100" });
});

// E-label: forma del fixture — lang + ingredientes + alérgenos + 8 unidades
// no negativas acotadas por 100 ml. Enteros (mg/kJ/kcal).
export const per100mlSchema = z
  .object({
    energyKj: z.number().int().min(0).max(5000),
    energyKcal: z.number().int().min(0).max(2000),
    fatMg: z.number().int().min(0).max(100000),
    saturatesMg: z.number().int().min(0).max(100000),
    carbsMg: z.number().int().min(0).max(100000),
    sugarsMg: z.number().int().min(0).max(100000),
    proteinMg: z.number().int().min(0).max(100000),
    saltMg: z.number().int().min(0).max(100000),
  })
  .strict();

export const elabelSchema = z
  .object({
    lang: z.enum(["es", "en", "it", "fr", "pt", "de"]).default("es"),
    ingredients: arr(txt(160), 60, 1),
    allergens: arr(txt(80), 30).default([]),
    per100ml: per100mlSchema,
  })
  .strict();
export type ELabelTpl = z.infer<typeof elabelSchema>;

/* ---------- e-label multilngüe (textos propios de la demo) ---------- */

export const ELABEL_I18N: Record<string, Record<string, string>> = {
  es: {
    title: "Etiqueta electrónica",
    note: "Información obligatoria del producto (datos declarados por la bodega).",
    ingredients: "Ingredientes",
    allergens: "Información alérgenos",
    contains: "Contiene",
    noAllergens: "Sin alérgenos declarados.",
    nutrition: "Declaración nutricional (por 100 ml)",
    energy: "Energía",
    fat: "Grasas",
    saturates: "Saturadas",
    carbs: "Hidratos",
    sugars: "Azúcares",
    protein: "Proteínas",
    salt: "Sal",
  },
  en: {
    title: "Electronic label",
    note: "Mandatory product information (data declared by the winery).",
    ingredients: "Ingredients",
    allergens: "Allergen information",
    contains: "Contains",
    noAllergens: "No allergens declared.",
    nutrition: "Nutrition declaration (per 100 ml)",
    energy: "Energy",
    fat: "Fat",
    saturates: "Saturates",
    carbs: "Carbohydrates",
    sugars: "Sugars",
    protein: "Protein",
    salt: "Salt",
  },
  it: {
    title: "Etichetta elettronica",
    note: "Informazioni obbligatorie sul prodotto (dati dichiarati dal produttore).",
    ingredients: "Ingredienti",
    allergens: "Informazioni sugli allergeni",
    contains: "Contiene",
    noAllergens: "Nessun allergene dichiarato.",
    nutrition: "Dichiarazione nutrizionale (per 100 ml)",
    energy: "Energia",
    fat: "Grassi",
    saturates: "Saturi",
    carbs: "Carboidrati",
    sugars: "Zuccheri",
    protein: "Proteine",
    salt: "Sale",
  },
  fr: {
    title: "Étiquette électronique",
    note: "Informations obligatoires sur le produit (données déclarées par le producteur).",
    ingredients: "Ingrédients",
    allergens: "Informations sur les allergènes",
    contains: "Contient",
    noAllergens: "Aucun allergène déclaré.",
    nutrition: "Déclaration nutritionnelle (pour 100 ml)",
    energy: "Énergie",
    fat: "Matières grasses",
    saturates: "Saturées",
    carbs: "Glucides",
    sugars: "Sucres",
    protein: "Protéines",
    salt: "Sel",
  },
  pt: {
    title: "Etiqueta eletrónica",
    note: "Informação obrigatória do produto (dados declarados pelo produtor).",
    ingredients: "Ingredientes",
    allergens: "Informação sobre alergénios",
    contains: "Contém",
    noAllergens: "Sem alergénios declarados.",
    nutrition: "Declaração nutricional (por 100 ml)",
    energy: "Energia",
    fat: "Gorduras",
    saturates: "Saturadas",
    carbs: "Hidratos",
    sugars: "Açúcares",
    protein: "Proteínas",
    salt: "Sal",
  },
  de: {
    title: "Elektronisches Etikett",
    note: "Pflichtangaben zum Produkt (vom Erzeuger angegebene Daten).",
    ingredients: "Zutaten",
    allergens: "Allergeninformationen",
    contains: "Enthält",
    noAllergens: "Keine Allergene angegeben.",
    nutrition: "Nährwertdeklaration (pro 100 ml)",
    energy: "Energie",
    fat: "Fett",
    saturates: "Gesättigte Fettsäuren",
    carbs: "Kohlenhydrate",
    sugars: "Zucker",
    protein: "Eiweiß",
    salt: "Salz",
  },
};

/* ---------- snapshot público del lote (congelado al cerrar) ---------- */

// Estructura pública estable: nada de ids internos, emails, paths ni
// cuentas. Procedencia = porcentajes declarados origen→lote.
export function buildLotSnapshot(args: {
  lot: LotDb;
  wineryName: string;
  actualQty: number;
  bottledOn: string;
  sources: Record<string, unknown>[];
  nutritionOverride?: Record<string, number> | null;
}): Record<string, unknown> {
  const { lot } = args;
  let elabel: ELabelTpl | null = null;
  try {
    elabel = lot.product_elabel ? (JSON.parse(lot.product_elabel) as ELabelTpl) : null;
  } catch {
    elabel = null;
  }
  const base = elabel?.per100ml;
  const per100ml = args.nutritionOverride
    ? { ...(base ?? {}), ...args.nutritionOverride }
    : base;
  return {
    v: 2,
    registry: "local",
    winery: args.wineryName,
    lot: lot.id,
    product: lot.product_name,
    cultivar: lot.product_cultivar ?? lot.product_name,
    vintage: lot.vintage,
    region: lot.product_region,
    formatMl: lot.product_format_ml,
    bottledOn: args.bottledOn,
    bottles: args.actualQty,
    elabel: elabel
      ? { ...elabel, per100ml: per100ml ?? elabel.per100ml }
      : null,
    provenance: {
      declaredBy: "bodega",
      sources: args.sources,
    },
  };
}

export function snapshotHash(snapshot: Record<string, unknown>): string {
  return payloadHash(snapshot);
}

// Proyección pública de un lote: solo lo publicado y nada interno.
export function publicLot(lot: LotDb) {
  const snap = lot.snapshot_json ? (JSON.parse(lot.snapshot_json) as Record<string, unknown>) : null;
  // estado del anclaje on-chain (null si el pipeline no corrió para este lote)
  const chain = chainWriteStatus("register_batch", lot.id);
  return {
    chain,
    id: lot.id,
    productId: lot.product_id,
    product: lot.product_name,
    cultivar: lot.product_cultivar,
    vintage: lot.vintage,
    plannedQty: lot.planned_qty,
    actualQty: lot.actual_qty,
    bottledOn: lot.bottled_at,
    state: lot.state,
    published: lot.published === 1,
    recalled: lot.state === "recalled",
    recalledReason: lot.state === "recalled" ? lot.recalled_reason : null,
    hasMerkle: !!lot.merkle_root,
    dataHash: lot.data_hash,
    merkleRoot: lot.merkle_root,
    snapshot: snap,
  };
}

/* ---------- catálogo inicial de cepas (catálogo cerrado spec §2) ---- */

export const CEPAS_SEED: { id: string; name: string }[] = [
  { id: "cepa-malbec", name: "Malbec" },
  { id: "cepa-chardonnay", name: "Chardonnay" },
  { id: "cepa-torrontes", name: "Torrontés" },
  { id: "cepa-bonarda", name: "Bonarda" },
  { id: "cepa-syrah", name: "Syrah" },
  { id: "cepa-cabernet-sauvignon", name: "Cabernet Sauvignon" },
  { id: "cepa-petit-verdot", name: "Petit Verdot" },
  { id: "cepa-semillon", name: "Semillón" },
  { id: "cepa-viognier", name: "Viognier" },
  { id: "cepa-torrontes-riojano", name: "Torrontés Riojano" },
  { id: "cepa-moscato", name: "Moscatel" },
  { id: "cepa-chenin", name: "Chenin Blanc" },
];

export function ensureCatalogSeeds() {
  const ins = db.prepare(`INSERT OR IGNORE INTO cepa (id, name) VALUES (?, ?)`);
  for (const c of CEPAS_SEED) ins.run(c.id, c.name);
}

/* ---------- ids secuenciales por bodega/año ---------- */

const KIND_TABLE = {
  C: "harvest_lot",
  V: "wine_lot",
  L: "bottling_lot",
} as const;
export type SeqKind = keyof typeof KIND_TABLE;

/**
 * Asigna el próximo id correlativo de la bodega para el año en curso.
 *
 * DEBE llamarse DENTRO de un BEGIN IMMEDIATE: la lectura e incremento del
 * contador son atómicos respecto de otros escritores. El contador es
 * monotónico — borrar un borrador jamás reutiliza su número.
 *
 * Los ids comparten un espacio de nombres GLOBAL (son clave primaria y van
 * impresos en botella como L-2026-0412, sin prefijo de bodega): si el número
 * asignado ya existe por datos legacy de otra bodega, se salta hacia
 * adelante. Ese salto es acotado y una sola vez por bodega.
 */
export function allocateSeqId(wineryId: string, kind: SeqKind): string {
  const year = new Date().getFullYear();
  const prefix = `${kind}-${year}-`;
  const row = db
    .prepare(`SELECT next FROM seq_counter WHERE winery_id = ? AND kind = ? AND year = ?`)
    .get(wineryId, kind, year) as { next: number } | undefined;
  let n = row?.next ?? 1;
  const exists = db.prepare(`SELECT 1 FROM ${KIND_TABLE[kind]} WHERE id = ?`);
  let id = `${prefix}${String(n).padStart(4, "0")}`;
  while (exists.get(id)) {
    n += 1;
    id = `${prefix}${String(n).padStart(4, "0")}`;
  }
  db.prepare(
    `INSERT INTO seq_counter (winery_id, kind, year, next) VALUES (?, ?, ?, ?)
     ON CONFLICT (winery_id, kind, year) DO UPDATE SET next = excluded.next`,
  ).run(wineryId, kind, year, n + 1);
  return id;
}
