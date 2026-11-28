import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Domain-separated RFC 6962-style Merkle tree over raw bottle unit codes (spec §8, §14).
 *
 * Conventions:
 * - Leaf hash: `sha256(0x00 || utf8(code))` over raw unit code bytes.
 * - Internal node hash: `sha256(0x01 || left_32bytes || right_32bytes)` over raw 32-byte digests.
 * - Digests are exposed as 64-character lowercase hexadecimal strings and always decoded to 32 bytes
 *   before hashing (hex strings are never hashed as UTF-8).
 * - Leaves are sorted deterministically by ascending 32-byte leaf-hash unsigned byte order
 *   (equivalent to lowercase hex lexicographic order) prior to tree construction.
 * - Tree shape follows RFC 6962 §2.1: for `n == 1`, root is the leaf hash; for `n > 1`,
 *   split at `k`, the largest power of two strictly less than `n` (no trailing-node duplication).
 * - Empty trees and duplicate codes are rejected.
 */

export type SiblingPosition = "left" | "right";

export interface MerkleSibling {
  /** Position of this sibling relative to the running hash during bottom-up recomputation. */
  position: SiblingPosition;
  /** 64-character lowercase hex SHA-256 digest of the sibling subtree root. */
  hash: string;
}

export interface MerkleProof {
  /** Zero-based index of the leaf in the leaf-hash-sorted tree. */
  leafIndex: number;
  /** Total number of leaves in the tree. */
  treeSize: number;
  /** Bottom-up sibling path from leaf to root. */
  siblings: MerkleSibling[];
}

const LEAF_DOMAIN_PREFIX = Buffer.from([0x00]);
const NODE_DOMAIN_PREFIX = Buffer.from([0x01]);
const LOWERCASE_HEX_64_RE = /^[0-9a-f]{64}$/;

interface LeafEntry {
  code: string;
  hash: Buffer;
}

function leafHashBytes(code: string): Buffer {
  return createHash("sha256")
    .update(LEAF_DOMAIN_PREFIX)
    .update(code, "utf8")
    .digest();
}

function nodeHashBytes(left: Buffer, right: Buffer): Buffer {
  return createHash("sha256")
    .update(NODE_DOMAIN_PREFIX)
    .update(left)
    .update(right)
    .digest();
}

function largestPowerOfTwoLessThan(n: number): number {
  let k = 1;
  while (k * 2 < n) {
    k *= 2;
  }
  return k;
}

function prepareSortedLeaves(codes: string[]): LeafEntry[] {
  if (!Array.isArray(codes) || codes.length === 0) {
    throw new Error("Cannot build Merkle tree from empty codes list");
  }

  const seen = new Set<string>();
  const entries: LeafEntry[] = new Array(codes.length);

  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    if (typeof code !== "string") {
      throw new TypeError(`Merkle tree code at index ${i} must be a string`);
    }
    if (seen.has(code)) {
      throw new Error(`Duplicate code in Merkle tree: ${code}`);
    }
    seen.add(code);
    entries[i] = { code, hash: leafHashBytes(code) };
  }

  entries.sort((a, b) => Buffer.compare(a.hash, b.hash));
  return entries;
}

function computeSubtreeRoot(leaves: LeafEntry[], start: number, end: number): Buffer {
  const size = end - start;
  if (size === 1) {
    return leaves[start].hash;
  }
  const k = largestPowerOfTwoLessThan(size);
  const leftRoot = computeSubtreeRoot(leaves, start, start + k);
  const rightRoot = computeSubtreeRoot(leaves, start + k, end);
  return nodeHashBytes(leftRoot, rightRoot);
}

function collectProofSiblings(
  leaves: LeafEntry[],
  start: number,
  end: number,
  targetIndex: number,
  siblings: MerkleSibling[],
): void {
  const size = end - start;
  if (size === 1) {
    return;
  }

  const k = largestPowerOfTwoLessThan(size);
  const split = start + k;

  if (targetIndex < split) {
    collectProofSiblings(leaves, start, split, targetIndex, siblings);
    const rightRoot = computeSubtreeRoot(leaves, split, end);
    siblings.push({ position: "right", hash: rightRoot.toString("hex") });
  } else {
    collectProofSiblings(leaves, split, end, targetIndex, siblings);
    const leftRoot = computeSubtreeRoot(leaves, start, split);
    siblings.push({ position: "left", hash: leftRoot.toString("hex") });
  }
}

function expectedSiblingPositions(leafIndex: number, treeSize: number): SiblingPosition[] {
  const positions: SiblingPosition[] = [];
  let index = leafIndex;
  let size = treeSize;

  while (size > 1) {
    const k = largestPowerOfTwoLessThan(size);
    if (index < k) {
      positions.push("right");
      size = k;
    } else {
      positions.push("left");
      index -= k;
      size -= k;
    }
  }

  positions.reverse();
  return positions;
}

/**
 * Computes the domain-separated leaf hash `sha256(0x00 || utf8(code))` as 64-char lowercase hex.
 */
export function leafHash(code: string): string {
  if (typeof code !== "string") {
    throw new TypeError("Leaf code must be a string");
  }
  return leafHashBytes(code).toString("hex");
}

/**
 * Computes the domain-separated internal node hash `sha256(0x01 || left_bytes || right_bytes)`
 * from two 64-char lowercase hex child digests.
 */
export function nodeHash(leftHex: string, rightHex: string): string {
  if (typeof leftHex !== "string" || !LOWERCASE_HEX_64_RE.test(leftHex)) {
    throw new TypeError("leftHex must be a 64-character lowercase hex digest");
  }
  if (typeof rightHex !== "string" || !LOWERCASE_HEX_64_RE.test(rightHex)) {
    throw new TypeError("rightHex must be a 64-character lowercase hex digest");
  }
  return nodeHashBytes(Buffer.from(leftHex, "hex"), Buffer.from(rightHex, "hex")).toString("hex");
}

/**
 * Computes the 64-character lowercase hex Merkle root for a non-empty list of unique raw codes.
 */
export function merkleRoot(codes: string[]): string {
  const leaves = prepareSortedLeaves(codes);
  return computeSubtreeRoot(leaves, 0, leaves.length).toString("hex");
}

/**
 * A pre-built Merkle tree: leaf hashes and subtree roots are computed ONCE at
 * construction (O(n) hashes) and every proof afterwards costs O(log n) reads
 * from the memoized nodes instead of re-hashing the whole leaf set.
 *
 * Use this for repeated proofs over the same immutable leaf set (e.g. the
 * frozen units of a closed bottling lot).
 */
export interface MerkleTree {
  /** 64-char lowercase hex root digest. */
  readonly root: string;
  /** Number of leaves in the tree. */
  readonly treeSize: number;
  /** Inclusion proof for `code`, or null when the code is not a leaf. */
  proof(code: string): MerkleProof | null;
}

export function buildMerkleTree(codes: string[]): MerkleTree {
  const leaves = prepareSortedLeaves(codes);
  const n = leaves.length;
  const indexByCode = new Map<string, number>();
  for (let i = 0; i < n; i++) indexByCode.set(leaves[i].code, i);

  // Memoized subtree roots keyed by "start:end" — each node is hashed at
  // most once no matter how many proofs touch it.
  const nodeCache = new Map<string, Buffer>();
  function subtreeRoot(start: number, end: number): Buffer {
    const key = `${start}:${end}`;
    const hit = nodeCache.get(key);
    if (hit) return hit;
    const size = end - start;
    let root: Buffer;
    if (size === 1) {
      root = leaves[start].hash;
    } else {
      const k = largestPowerOfTwoLessThan(size);
      root = nodeHashBytes(subtreeRoot(start, start + k), subtreeRoot(start + k, end));
    }
    nodeCache.set(key, root);
    return root;
  }

  const rootBuffer = subtreeRoot(0, n);

  return {
    root: rootBuffer.toString("hex"),
    treeSize: n,
    proof(code: string): MerkleProof | null {
      const leafIndex = indexByCode.get(code);
      if (leafIndex === undefined) return null;
      // Walk top-down collecting the sibling at each level, then reverse
      // into bottom-up order for the proof format.
      const siblings: MerkleSibling[] = [];
      let start = 0;
      let end = n;
      let idx = leafIndex;
      while (end - start > 1) {
        const size = end - start;
        const k = largestPowerOfTwoLessThan(size);
        const split = start + k;
        if (idx < split) {
          siblings.push({ position: "right", hash: subtreeRoot(split, end).toString("hex") });
          end = split;
        } else {
          siblings.push({ position: "left", hash: subtreeRoot(start, split).toString("hex") });
          start = split;
        }
      }
      siblings.reverse();
      return { leafIndex, treeSize: n, siblings };
    },
  };
}

/**
 * Generates an RFC 6962 inclusion proof for `code` within the Merkle tree built from `codes`.
 */
export function merkleProof(codes: string[], code: string): MerkleProof {
  if (typeof code !== "string") {
    throw new TypeError("Target code must be a string");
  }
  const leaves = prepareSortedLeaves(codes);
  const leafIndex = leaves.findIndex((entry) => entry.code === code);
  if (leafIndex === -1) {
    throw new Error(`Code not found in Merkle tree: ${code}`);
  }

  const siblings: MerkleSibling[] = [];
  collectProofSiblings(leaves, 0, leaves.length, leafIndex, siblings);

  return {
    leafIndex,
    treeSize: leaves.length,
    siblings,
  };
}

/**
 * Verifies an RFC 6962 inclusion proof for a raw `code` against an expected 64-char lowercase hex `root`.
 * Returns `false` for malformed or non-matching inputs without throwing.
 */
export function verifyProof(code: string, proof: MerkleProof, root: string): boolean {
  if (typeof code !== "string") {
    return false;
  }
  if (typeof root !== "string" || !LOWERCASE_HEX_64_RE.test(root)) {
    return false;
  }
  if (proof === null || typeof proof !== "object") {
    return false;
  }

  const { leafIndex, treeSize, siblings } = proof;
  if (!Number.isSafeInteger(treeSize) || treeSize < 1) {
    return false;
  }
  if (!Number.isSafeInteger(leafIndex) || leafIndex < 0 || leafIndex >= treeSize) {
    return false;
  }
  if (!Array.isArray(siblings)) {
    return false;
  }

  const expectedPositions = expectedSiblingPositions(leafIndex, treeSize);
  if (siblings.length !== expectedPositions.length) {
    return false;
  }

  let current = leafHashBytes(code);

  for (let i = 0; i < siblings.length; i++) {
    const step = siblings[i];
    if (step === null || typeof step !== "object") {
      return false;
    }
    if (step.position !== "left" && step.position !== "right") {
      return false;
    }
    if (step.position !== expectedPositions[i]) {
      return false;
    }
    if (typeof step.hash !== "string" || !LOWERCASE_HEX_64_RE.test(step.hash)) {
      return false;
    }

    const siblingBytes = Buffer.from(step.hash, "hex");
    current =
      step.position === "left"
        ? nodeHashBytes(siblingBytes, current)
        : nodeHashBytes(current, siblingBytes);
  }

  const rootBytes = Buffer.from(root, "hex");
  return timingSafeEqual(current, rootBytes);
}
