import { describe, expect, it } from "vitest";
import { codeHash, generateCodes } from "./codes.js";
import { leafHash, merkleProof, merkleRoot, verifyProof } from "./merkle.js";

describe("codeHash", () => {
  it("uses the domain-separated Merkle leaf hash for end-to-end unit verification", () => {
    const code = "SMOKE-BOTTLE-1";
    expect(codeHash(code)).toBe(leafHash(code));
    expect(codeHash(code)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("connects generated codes, Merkle proofs, and unit-state keys", () => {
    const codes = generateCodes(8, 0);
    expect(codes).toHaveLength(8);
    expect(new Set(codes)).toHaveLength(8);

    const root = merkleRoot(codes);
    for (const code of codes) {
      const proof = merkleProof(codes, code);
      expect(verifyProof(code, proof, root)).toBe(true);
      expect(codeHash(code)).toBe(leafHash(code));
    }
  });
});
