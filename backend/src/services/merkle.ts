import { createHash } from "node:crypto";

// Spec §8 — árbol de Merkle sobre los code_hash de las unidades activas.
// Solo la raíz va on-chain: una tx prueba las N botellas del lote.
const sha256 = (hex: string) => createHash("sha256").update(hex, "utf8").digest("hex");

export function merkleRoot(leaves: string[]): string {
  if (leaves.length === 0) throw new Error("empty tree");
  let level = [...leaves].sort(); // orden determinista
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i];
      const b = level[i + 1] ?? a; // duplicar el último si es impar
      next.push(sha256(a + b));
    }
    level = next;
  }
  return level[0];
}

export function merkleProof(_leaves: string[], _codeHash: string): string[] {
  // TODO: camino de hermanos para verificar `codeHash` contra la raíz
  throw new Error("not implemented");
}

export function verifyProof(_codeHash: string, _proof: string[], _root: string): boolean {
  // TODO: recomputar la raíz siguiendo el proof
  throw new Error("not implemented");
}
