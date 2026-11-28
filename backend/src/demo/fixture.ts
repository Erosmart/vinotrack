// Fixture del Herbario demo — misma forma estable que docs/vector-lote-v1.json.
// Todo sintético: bodega ficticia, sin transacción ni certificación real.
export type Cultivar = "Malbec" | "Chardonnay";
export const CULTIVARES: Cultivar[] = ["Malbec", "Chardonnay"];

export interface LotRow {
  id: string;
  product: Cultivar;
  vintage: number;
  plannedQty: number;
  bottledOn: string;
  state: "draft" | "closed" | "published";
}

export const WINERY = "Finca del Viento";
export const REGION = "Valle de Uco";
export const FORMAT_ML = 750;

// Plantilla e-label del fixture (valores simulados, /100 ml).
const ELABEL = {
  lang: "es",
  ingredients: ["Uvas", "Conservante: dióxido de azufre"],
  allergens: ["Sulfitos"],
  per100ml: {
    energyKj: 330,
    energyKcal: 79,
    fatMg: 0,
    saturatesMg: 0,
    carbsMg: 2200,
    sugarsMg: 500,
    proteinMg: 100,
    saltMg: 10,
  },
} as const;

export interface LotFacts {
  id: string;
  product: Cultivar;
  vintage: number;
  bottledOn: string;
  bottles: number;
}

// Payload firmado localmente — claves canónicas las ordena hash.ts.
export function buildPayload(f: LotFacts): Record<string, unknown> {
  return {
    v: 1,
    winery: WINERY,
    lot: f.id,
    product: f.product,
    vintage: f.vintage,
    region: REGION,
    formatMl: FORMAT_ML,
    bottledOn: f.bottledOn,
    bottles: f.bottles,
    elabel: ELABEL,
  };
}
