// Vitrina estática de la demo — copia congelada de la instancia sembrada
// de referencia, con su evidencia on-chain REAL en la testnet pública de
// Stellar (los anclajes viven en el contrato del piloto; la prueba Merkle
// recomputa en el navegador porque la criptografía es autocontenida y no
// depende del servidor que sirva la página).
//
// ¿Por qué existe? La instancia siembra su propia demo viva al arrancar
// (services/demo-seed.ts), pero esa siembra tarda minutos y depende de la
// red de testnet. La vitrina garantiza que el recorrido completo — las
// láminas, los QR escaneables, las botellas con sus cadenas de suministro
// y sellos — se vea SIEMPRE, incluso con la base vacía o la siembra a
// medio hacer. Cuando la API responde con datos propios, la vitrina no
// aparece: los datos vivos de la instancia siempre ganan.
//
// Son CINCO lotes, cada uno una variación de la cadena y del nivel de
// verificación: exportación completa confirmada, confirmación parcial
// con invitación pendiente, evento invalidado a la vista, blend
// multi-origen y un lote retirado (verificación negativa).
//
// Los datos viven en ./data.ts — GENERADO por scripts/export-vitrina.mjs
// contra una instancia confirmada on-chain. No editar a mano.

import type { UnitInfo } from "../appApi";
import { herbarioJson, lotesJson } from "./data";

export type HerbarioRow = {
  id: string; product: string; cultivar: string | null; vintage: number | null;
  bottles: number | null; bottledOn: string | null; state: string; recalled: boolean;
};

export type PublicLotPayload = {
  payload: Record<string, unknown>; dataHash: string; merkleRoot: string | null;
  recalled: boolean; recalledReason: string | null; registry: string;
  hasReceipt?: boolean;
  chain?: { status: string; txHash: string | null; ledger: number | null; explorer: string | null } | null;
  timeline: { kind: string; level: number; declaredBy: string; description: string | null; revoked: boolean; at: string }[];
  elabelI18n?: Record<string, Record<string, string>>;
  verify?: { local?: string; anchored?: boolean; note?: string };
};

export type LotVerify = {
  lot: string; state: string; recalled: boolean;
  local: { dataHash: string | null; merkleRoot: string | null; snapshotHashOk: boolean | null; registry: string };
  testnet: Record<string, unknown>;
  note: string;
};

export type UnidadVerify = {
  verified: boolean; codeHash?: string;
  proof?: { leafIndex: number; treeSize: number; siblings: { position: "left" | "right"; hash: string }[] };
  root?: string; reason?: string; registry?: string;
};

export interface VitrinaLote {
  lotId: string;
  /** botella representante — la primera no anulada del lote */
  code: string;
  product: string;
  recalled: boolean;
  ficha: PublicLotPayload;
  fichaVerify: LotVerify;
  unidad: UnitInfo;
  unidadVerify: UnidadVerify;
}

export const vitrinaHerbario = herbarioJson as HerbarioRow[];

export const VITRINA_LOTES = lotesJson as unknown as VitrinaLote[];

// Botella destacada de la vitrina: el primer lote NO retirado — escanear
// el retirado es la variación negativa, no la bienvenida.
export const VITRINA_DESTACADA: VitrinaLote =
  VITRINA_LOTES.find((l) => !l.recalled) ?? VITRINA_LOTES[0];

export function vitrinaPorCodigo(code: string): VitrinaLote | undefined {
  return VITRINA_LOTES.find((l) => l.code === code);
}

export function vitrinaPorLote(lotId: string): VitrinaLote | undefined {
  return VITRINA_LOTES.find((l) => l.lotId === lotId);
}
