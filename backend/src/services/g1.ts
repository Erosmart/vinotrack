import { StrKey } from "@stellar/stellar-sdk";
import { db } from "../db.js";

// Configuración G1 (Testnet, solo lectura).
//
// El CONTRATO es uno solo por servidor — el contrato oficial del piloto —
// y viene de STELLAR_G1_CONTRACT_ID validado. La identidad de la bodega es
// MULTI-TENANT: cada bodega declara su propia cuenta pública Stellar en su
// perfil (PATCH /winery), y esa es la cuenta contra la que se verifica la
// evidencia de SUS lotes. Criptográficamente una bodega solo puede perjudicar
// su propia verificación: el register_batch on-chain exige la firma de la
// cuenta declarada, así que declarar una cuenta ajena produce evidencia que
// jamás valida.
//
// Compatibilidad piloto: STELLAR_G1_WINERY_ID + STELLAR_G1_WINERY_PUBLIC_KEY
// siguen funcionando como override fijado por el operador del servidor para
// ESE tenant (despliegues donde la cuenta no se delega al perfil).
export interface G1Config {
  contract: string;        // C... contrato Soroban oficial del piloto
  wineryPublicKey: string; // G... cuenta pública Stellar de la bodega
}

export function g1Contract(): string | null {
  const contract = process.env.STELLAR_G1_CONTRACT_ID?.trim();
  if (!contract || !StrKey.isValidContract(contract)) return null;
  return contract;
}

// Resuelve la identidad G1 efectiva de UNA bodega. null = esa bodega no
// puede verificar evidencia (sin contrato en el servidor o sin cuenta
// declarada). Jamás devuelve la identidad de otra bodega.
export function resolveG1(wineryId: string): G1Config | null {
  const contract = g1Contract();
  if (!contract) return null;

  // override piloto fijado por entorno para un tenant específico
  const pinnedId = process.env.STELLAR_G1_WINERY_ID?.trim();
  const pinnedPub = process.env.STELLAR_G1_WINERY_PUBLIC_KEY?.trim();
  if (pinnedId && pinnedId === wineryId) {
    if (pinnedPub && StrKey.isValidEd25519PublicKey(pinnedPub))
      return { contract, wineryPublicKey: pinnedPub };
    return null; // override presente pero inválido: no caer al perfil
  }

  const row = db
    .prepare(`SELECT stellar_account FROM winery WHERE id = ?`)
    .get(wineryId) as { stellar_account: string | null } | undefined;
  const account = row?.stellar_account?.trim();
  if (!account || !StrKey.isValidEd25519PublicKey(account)) return null;
  return { contract, wineryPublicKey: account };
}

// Indicador global para /api/mode: hay contrato de lectura configurado.
// (La identidad por bodega se resuelve aparte con resolveG1.)
export function g1Configured(): boolean {
  return g1Contract() !== null;
}
