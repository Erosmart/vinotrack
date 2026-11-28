import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  leafHash,
  merkleProof,
  merkleRoot,
  nodeHash,
  verifyProof,
  type MerkleProof,
} from "./merkle.js";

function rawSha256Bytes(...chunks: Buffer[]): Buffer {
  const hash = createHash("sha256");
  for (const chunk of chunks) {
    hash.update(chunk);
  }
  return hash.digest();
}

describe("Merkle domain separation and hashing", () => {
  it("computes leaf hash as sha256(0x00 || utf8(code)) and never hashes hex as UTF-8", () => {
    const code = "L-2026-0412-000153";
    const expectedLeaf = rawSha256Bytes(Buffer.from([0x00]), Buffer.from(code, "utf8")).toString(
      "hex",
    );
    const plainSha256 = rawSha256Bytes(Buffer.from(code, "utf8")).toString("hex");

    expect(leafHash(code)).toBe(expectedLeaf);
    expect(leafHash(code)).not.toBe(plainSha256);
    expect(merkleRoot([code])).toBe(expectedLeaf);
  });

  it("computes internal node hash as sha256(0x01 || left_32bytes || right_32bytes)", () => {
    const codes = ["BOTTLE-A", "BOTTLE-B"];
    const leafA = rawSha256Bytes(Buffer.from([0x00]), Buffer.from("BOTTLE-A", "utf8"));
    const leafB = rawSha256Bytes(Buffer.from([0x00]), Buffer.from("BOTTLE-B", "utf8"));
    const [left, right] = Buffer.compare(leafA, leafB) <= 0 ? [leafA, leafB] : [leafB, leafA];

    const expectedRoot = rawSha256Bytes(Buffer.from([0x01]), left, right).toString("hex");
    const buggyUtf8HexRoot = rawSha256Bytes(
      Buffer.from(left.toString("hex") + right.toString("hex"), "utf8"),
    ).toString("hex");

    expect(nodeHash(left.toString("hex"), right.toString("hex"))).toBe(expectedRoot);
    expect(merkleRoot(codes)).toBe(expectedRoot);
    expect(merkleRoot(codes)).not.toBe(buggyUtf8HexRoot);
  });

  it("is deterministic, does not mutate input, and is independent of input code order", () => {
    const codes = ["code-10", "code-2", "code-1", "code-99", "code-α"];
    const snapshot = [...codes];
    const reversed = [...codes].reverse();
    const shuffled = [codes[2], codes[4], codes[0], codes[3], codes[1]];

    const root = merkleRoot(codes);
    expect(codes).toEqual(snapshot);
    expect(merkleRoot(reversed)).toBe(root);
    expect(merkleRoot(shuffled)).toBe(root);

    for (const code of codes) {
      expect(merkleProof(reversed, code)).toEqual(merkleProof(codes, code));
      expect(merkleProof(shuffled, code)).toEqual(merkleProof(codes, code));
    }
    expect(codes).toEqual(snapshot);
  });
});

describe("RFC 6962 tree shape (no odd-node duplication)", () => {
  it("handles a single leaf with empty siblings", () => {
    const code = "SINGLE-BOTTLE";
    const root = merkleRoot([code]);
    const proof = merkleProof([code], code);

    expect(root).toBe(leafHash(code));
    expect(proof).toEqual({
      leafIndex: 0,
      treeSize: 1,
      siblings: [],
    });
    expect(verifyProof(code, proof, root)).toBe(true);
  });

  it("matches explicit RFC 6962 vector for n=3 and does not duplicate trailing leaf", () => {
    const codes = ["C1", "C2", "C3"];
    const sorted = codes
      .map((code) => ({
        code,
        hash: rawSha256Bytes(Buffer.from([0x00]), Buffer.from(code, "utf8")),
      }))
      .sort((a, b) => Buffer.compare(a.hash, b.hash));

    const [l0, l1, l2] = sorted;
    const h01 = rawSha256Bytes(Buffer.from([0x01]), l0.hash, l1.hash);
    const expectedRfc6962Root = rawSha256Bytes(Buffer.from([0x01]), h01, l2.hash).toString("hex");

    // Trailing-node duplication would hash H(0x01 || H(l0,l1) || H(l2,l2)) instead.
    const duplicatedTrailing = rawSha256Bytes(Buffer.from([0x01]), l2.hash, l2.hash);
    const duplicatedRoot = rawSha256Bytes(Buffer.from([0x01]), h01, duplicatedTrailing).toString(
      "hex",
    );

    const actualRoot = merkleRoot(codes);
    expect(actualRoot).toBe(expectedRfc6962Root);
    expect(actualRoot).not.toBe(duplicatedRoot);

    const p0 = merkleProof(codes, l0.code);
    const p1 = merkleProof(codes, l1.code);
    const p2 = merkleProof(codes, l2.code);

    expect(p0).toEqual({
      leafIndex: 0,
      treeSize: 3,
      siblings: [
        { position: "right", hash: l1.hash.toString("hex") },
        { position: "right", hash: l2.hash.toString("hex") },
      ],
    });
    expect(p1).toEqual({
      leafIndex: 1,
      treeSize: 3,
      siblings: [
        { position: "left", hash: l0.hash.toString("hex") },
        { position: "right", hash: l2.hash.toString("hex") },
      ],
    });
    expect(p2).toEqual({
      leafIndex: 2,
      treeSize: 3,
      siblings: [{ position: "left", hash: h01.toString("hex") }],
    });

    expect(verifyProof(l0.code, p0, actualRoot)).toBe(true);
    expect(verifyProof(l1.code, p1, actualRoot)).toBe(true);
    expect(verifyProof(l2.code, p2, actualRoot)).toBe(true);
  });

  it("matches explicit RFC 6962 split at k=4 for n=5", () => {
    const codes = ["U0", "U1", "U2", "U3", "U4"];
    const sorted = codes
      .map((code) => ({
        code,
        hash: rawSha256Bytes(Buffer.from([0x00]), Buffer.from(code, "utf8")),
      }))
      .sort((a, b) => Buffer.compare(a.hash, b.hash));

    const h01 = rawSha256Bytes(Buffer.from([0x01]), sorted[0].hash, sorted[1].hash);
    const h23 = rawSha256Bytes(Buffer.from([0x01]), sorted[2].hash, sorted[3].hash);
    const h0123 = rawSha256Bytes(Buffer.from([0x01]), h01, h23);
    const expectedRoot = rawSha256Bytes(Buffer.from([0x01]), h0123, sorted[4].hash).toString("hex");

    expect(merkleRoot(codes)).toBe(expectedRoot);

    const lastProof = merkleProof(codes, sorted[4].code);
    expect(lastProof).toEqual({
      leafIndex: 4,
      treeSize: 5,
      siblings: [{ position: "left", hash: h0123.toString("hex") }],
    });
    expect(verifyProof(sorted[4].code, lastProof, expectedRoot)).toBe(true);
  });
});

describe("Merkle proof round-trip across sizes", () => {
  it("verifies every leaf for all tree sizes 1 through 40", () => {
    for (let size = 1; size <= 40; size++) {
      const codes = Array.from({ length: size }, (_, i) => `LOT-2026-UNIT-${size}-${i}`);
      const root = merkleRoot(codes);

      for (const code of codes) {
        const proof = merkleProof(codes, code);
        expect(proof.treeSize).toBe(size);
        expect(proof.leafIndex).toBeGreaterThanOrEqual(0);
        expect(proof.leafIndex).toBeLessThan(size);
        expect(verifyProof(code, proof, root)).toBe(true);
      }
    }
  });

  it("verifies every leaf in a large odd tree (size 257)", () => {
    const size = 257;
    const codes = Array.from({ length: size }, (_, i) => `VINOTRACK-257-${i.toString().padStart(4, "0")}`);
    const root = merkleRoot(codes);

    for (const code of codes) {
      const proof = merkleProof(codes, code);
      expect(proof.treeSize).toBe(size);
      expect(verifyProof(code, proof, root)).toBe(true);
    }
  });
});

describe("Merkle validation and failure modes", () => {
  it("rejects empty trees, duplicate codes, and unknown codes on generation", () => {
    expect(() => merkleRoot([])).toThrow();
    expect(() => merkleProof([], "A")).toThrow();
    expect(() => merkleRoot(["A", "B", "A"])).toThrow();
    expect(() => merkleProof(["A", "B", "A"], "A")).toThrow();
    expect(() => merkleProof(["A", "B"], "C")).toThrow();
  });

  it("returns false for wrong code, wrong root, mutated sibling, wrong position, and malformed inputs without throwing", () => {
    const codes = Array.from({ length: 11 }, (_, i) => `UNIT-${i}`);
    const root = merkleRoot(codes);
    const target = codes[4];
    const proof = merkleProof(codes, target);

    expect(verifyProof(target, proof, root)).toBe(true);

    // Wrong code
    expect(verifyProof("UNIT-WRONG", proof, root)).toBe(false);
    expect(verifyProof(codes[5], proof, root)).toBe(false);

    // Wrong root
    const badRoot = (root[0] === "0" ? "1" : "0") + root.slice(1);
    expect(verifyProof(target, proof, badRoot)).toBe(false);

    // Mutated sibling hash
    const mutatedSiblings = proof.siblings.map((s, idx) =>
      idx === 0 ? { ...s, hash: (s.hash[0] === "a" ? "b" : "a") + s.hash.slice(1) } : s,
    );
    expect(verifyProof(target, { ...proof, siblings: mutatedSiblings }, root)).toBe(false);

    // Wrong sibling position
    const flippedPositions = proof.siblings.map((s, idx) =>
      idx === 0 ? { ...s, position: s.position === "left" ? ("right" as const) : ("left" as const) } : s,
    );
    expect(verifyProof(target, { ...proof, siblings: flippedPositions }, root)).toBe(false);

    // Truncated or extended siblings
    expect(verifyProof(target, { ...proof, siblings: proof.siblings.slice(0, -1) }, root)).toBe(false);
    expect(
      verifyProof(
        target,
        { ...proof, siblings: [...proof.siblings, { position: "left", hash: root }] },
        root,
      ),
    ).toBe(false);

    // Invalid metadata
    expect(verifyProof(target, { ...proof, leafIndex: -1 }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, leafIndex: proof.treeSize }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, leafIndex: proof.leafIndex ^ 1 }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, treeSize: 0 }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, treeSize: 1 }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, treeSize: proof.treeSize * 2 }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, leafIndex: 1.5 }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, leafIndex: Number.NaN }, root)).toBe(false);
    expect(verifyProof(target, { ...proof, treeSize: Number.POSITIVE_INFINITY }, root)).toBe(false);
    expect(verifyProof(target, { leafIndex: 0, treeSize: 1, siblings: proof.siblings }, root)).toBe(
      false,
    );
    expect(verifyProof(target, { ...proof, siblings: [] }, root)).toBe(false);

    // Malformed hashes (length, non-hex, uppercase, 0x prefix)
    expect(verifyProof(target, proof, root.slice(0, 63))).toBe(false);
    expect(verifyProof(target, proof, `0x${root}`)).toBe(false);
    expect(verifyProof(target, proof, root.toUpperCase())).toBe(false);
    expect(verifyProof(target, proof, "g".repeat(64))).toBe(false);

    const badSiblingHash = proof.siblings.map((s, idx) =>
      idx === 0 ? { ...s, hash: s.hash.slice(0, 62) } : s,
    );
    expect(verifyProof(target, { ...proof, siblings: badSiblingHash }, root)).toBe(false);

    // Runtime malformed objects (must return false, never throw)
    expect(verifyProof(target, null as unknown as MerkleProof, root)).toBe(false);
    expect(verifyProof(target, undefined as unknown as MerkleProof, root)).toBe(false);
    expect(
      verifyProof(target, { leafIndex: 0, treeSize: 1, siblings: "bad" } as unknown as MerkleProof, root),
    ).toBe(false);
    expect(
      verifyProof(
        target,
        { ...proof, siblings: proof.siblings.map((s, idx) => (idx === 0 ? { ...s, position: "up" } : s)) } as unknown as MerkleProof,
        root,
      ),
    ).toBe(false);
    expect(verifyProof(123 as unknown as string, proof, root)).toBe(false);
  });
});
