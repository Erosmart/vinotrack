// Tipos compartidos del Herbario demo — espejo del API /api (backend G2).
export type Cultivar = "Malbec" | "Chardonnay";
export type LotState = "draft" | "closed" | "published";

export interface LotRow {
  id: string;
  product: Cultivar;
  vintage: number;
  plannedQty: number;
  bottledOn: string;
  state: LotState;
}

export interface Per100ml {
  energyKj: number;
  energyKcal: number;
  fatMg: number;
  saturatesMg: number;
  carbsMg: number;
  sugarsMg: number;
  proteinMg: number;
  saltMg: number;
}

export interface LotPayload {
  v: number;
  registry?: string;
  winery: string;
  lot: string;
  product: string;
  cultivar?: string;
  vintage: number;
  region: string | null;
  formatMl: number;
  bottledOn: string;
  bottles: number;
  elabel: {
    lang: string;
    ingredients: string[];
    allergens: string[];
    per100ml: Per100ml;
  } | null;
  provenance?: {
    declaredBy?: string;
    sources?: { kind?: string; label?: string; pct?: number; sources?: unknown[] }[];
  };
}

export interface PublicLot {
  payload: LotPayload;
  dataHash: string;
  merkleRoot?: string | null;
  registry: "local";
  recalled?: boolean;
  recalledReason?: string | null;
  // true solo si el lote tiene evidencia G1 registrada — habilita el
  // botón "Verificar en Stellar Testnet" (lectura fresca cada vez).
  hasReceipt?: boolean;
  chain?: {
    status: string; txHash: string | null; ledger: number | null; explorer: string | null;
  } | null;
  verify?: {
    local?: string; anchored?: boolean; note?: string;
  };
  timeline?: {
    kind: string; level: number; declaredBy: string;
    description: string | null; revoked: boolean; at: string;
  }[];
}

// Respuesta de GET /api/l/:id/receipt — verificación ACTUAL contra
// Testnet en cada llamada; nunca cacheada ni asumida.
export type LotReceipt =
  | { status: "unregistered" }
  | { status: "unavailable" }
  | {
      status: "matches";
      lot: string;
      dataHash: string;
      txHash: string;
      contract: string;
      registeredAtLedger: number;
      readAtLedger: number;
      state: string;
      explorer: string;
    };
