# backend/

Express + TypeScript + SQLite (dev → Postgres prod). Spec: `spec técnica.md` §6,
rutas en `openapi.yaml`, tareas en `docs/TASKS.md` Group 2.

```
src/
├── index.ts          # app + mounting
├── db.ts             # schema SQLite (spec §1: 3 niveles de producto)
├── routes/           # catalog, lots, events, public (/l /v — sin tracking)
└── services/         # stellar (fee-bump), hash (canonical JSON), merkle,
                      # codes (QR serializados), elabel, qr
```

```bash
npm install && npm run dev   # :3000
npm test                     # vitest unit tests
npm run build                # tsc build
```

## Hash & Merkle conventions (`src/services/hash.ts`, `src/services/merkle.ts`)

- **Canonical JSON (`canonicalJson` / `payloadHash`)**: object keys sorted by UTF-16 code-unit order (`a < b`, locale-independent), no insignificant whitespace, `undefined` object fields omitted; rejects top-level/array `undefined`, non-finite numbers (`NaN`/`Infinity`), `bigint`, functions, symbols, non-plain objects, and circular references with `TypeError`. `payloadHash` returns lowercase hex SHA-256 of the UTF-8 canonical JSON; `fileHash` hashes exact bytes.
- **Merkle tree (`merkleRoot` / `merkleProof` / `verifyProof`)**:
  - Leaf hash: `sha256(0x00 || utf8(code))` over raw unit codes.
  - Internal node hash: `sha256(0x01 || left_32bytes || right_32bytes)` over raw 32-byte digests (never UTF-8 hex strings).
  - Leaves are sorted by ascending 32-byte leaf-hash unsigned byte order (equivalent to lowercase hex order); empty trees and duplicate codes are rejected.
  - RFC 6962 recursive shape: for `n == 1` root is the leaf hash; for `n > 1` split at `k`, the largest power of two strictly less than `n` (no trailing-node duplication).
  - `MerkleProof` carries `{ leafIndex, treeSize, siblings: Array<{ position: "left" | "right", hash }> }` ordered bottom-up; `verifyProof` validates shape, metadata, and exact RFC 6962 positions and returns `false` on malformed or invalid proofs without throwing.
  - `codeHash(code)` in `src/services/codes.ts` is exactly `leafHash(code)`, so the DB key, Merkle leaf, and on-chain `set_unit_state/get_unit` key are the same digest.
