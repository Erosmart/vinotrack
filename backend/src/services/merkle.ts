import { createHash } from "node:crypto";

// Spec §8 — árbol de Merkle sobre los code_hash de las unidades activas.
// Solo la raíz va on-chain: una tx prueba las N botellas del lote.
// Codificación: hojas = code_hash hex minúsculas; nivel ordenado ordinal;
// padre = SHA256(UTF-8(leftHex + rightHex)); hoja impar se duplica.
export type ProofStep = { side: "left" | "right"; hash: string };

const HEX64 = /^[0-9a-f]{64}$/;
const isHex64 = (s: unknown): s is string => typeof s === "string" && HEX64.test(s);

const sha256hex = (s: string) =>
  createHash("sha256").update(s, "utf8").digest("hex");

const pairHash = (left: string, right: string) => sha256hex(left + right);

function checkedLeaves(leaves: string[]): string[] {
  if (!Array.isArray(leaves) || leaves.length === 0)
    throw new Error("merkle: se necesita al menos una hoja");
  for (const l of leaves)
    if (!isHex64(l)) throw new Error("merkle: hoja no es un hash hex válido");
  // orden determinista ordinal (hex ASCII → sort() === ordinal)
  return [...leaves].sort();
}

function levelsOf(sorted: string[]): string[][] {
  const levels = [sorted];
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1];
    const next: string[] = [];
    for (let i = 0; i < cur.length; i += 2) {
      next.push(pairHash(cur[i], cur[i + 1] ?? cur[i]));
    }
    levels.push(next);
  }
  return levels;
}

export function merkleRoot(leaves: string[]): string {
  return levelsOf(checkedLeaves(leaves)).at(-1)![0];
}

export function merkleProof(leaves: string[], codeHash: string): ProofStep[] {
  if (!isHex64(codeHash)) throw new Error("merkle: codeHash inválido");
  const sorted = checkedLeaves(leaves);
  const idx = sorted.indexOf(codeHash);
  if (idx === -1) throw new Error("merkle: la hoja no pertenece al árbol");
  const levels = levelsOf(sorted);
  const proof: ProofStep[] = [];
  let i = idx;
  for (let d = 0; d < levels.length - 1; d++) {
    const level = levels[d];
    const sib = i % 2 === 0 ? i + 1 : i - 1;
    // impar: el último se empareja consigo mismo → hermano = uno mismo
    const sibHash = level[Math.min(sib, level.length - 1)];
    proof.push({ side: i % 2 === 0 ? "right" : "left", hash: sibHash });
    i = Math.floor(i / 2);
  }
  return proof;
}

export function verifyProof(
  codeHash: string,
  proof: ProofStep[],
  root: string,
): boolean {
  try {
    if (!isHex64(codeHash) || !isHex64(root)) return false;
    if (!Array.isArray(proof)) return false;
    let acc = codeHash;
    for (const step of proof) {
      if (!step || (step.side !== "left" && step.side !== "right") || !isHex64(step.hash))
        return false;
      acc = step.side === "left" ? pairHash(step.hash, acc) : pairHash(acc, step.hash);
    }
    return acc === root;
  } catch {
    return false;
  }
}
