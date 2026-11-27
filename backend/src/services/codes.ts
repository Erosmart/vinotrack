import { randomBytes, createHash } from "node:crypto";

// Spec §2 paso 6 — códigos aleatorios NO adivinables (nunca correlativos).
// Nacen `generated` y no funcionan hasta el cierre del lote.
export function generateCodes(plannedQty: number, overagePct = 2): string[] {
  const n = Math.ceil(plannedQty * (1 + overagePct / 100));
  return Array.from({ length: n }, () => randomBytes(12).toString("base64url"));
}

export const codeHash = (code: string) =>
  createHash("sha256").update(code, "utf8").digest("hex");

export function nextLotNumber(year: number, seq: number): string {
  // formato impreso en botella: L-2026-0412 (spec §2 paso 5)
  return `L-${year}-${String(seq).padStart(4, "0")}`;
}
