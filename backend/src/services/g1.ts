import { StrKey } from "@stellar/stellar-sdk";

// Configuración G1 (Testnet, solo lectura): las tres variables son
// TODO-O-NADA — configuración parcial o inválida = no configurado, nunca
// se confía en una clave/contrato/tenant aportado por el llamante.
export interface G1Config {
  contract: string;        // C... contrato Soroban oficial del piloto
  wineryId: string;        // id interno del tenant demo autorizado
  wineryPublicKey: string; // G... cuenta pública Stellar de ESA bodega
}

export function g1Config(): G1Config | null {
  const contract = process.env.STELLAR_G1_CONTRACT_ID?.trim();
  const wineryId = process.env.STELLAR_G1_WINERY_ID?.trim();
  const pub = process.env.STELLAR_G1_WINERY_PUBLIC_KEY?.trim();
  const any = [contract, wineryId, pub].some((v) => v);
  if (!any) return null;
  if (!contract || !wineryId || !pub) return null; // parcial → no configurado
  if (!StrKey.isValidContract(contract)) return null;
  if (!StrKey.isValidEd25519PublicKey(pub)) return null;
  return { contract, wineryId, wineryPublicKey: pub };
}
