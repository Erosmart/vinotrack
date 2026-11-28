# contracts/

Soroban smart contracts (Rust). Spec: `spec técnica.md` §3–§4, blueprint in
`docs/G1_SMART_CONTRACT.md`, tasks in `docs/TASKS.md` Group 1.

- `batch_registry/` — G1 Soroban contract for actors, operators, two-step admin
  rotation, anchored batches, paginated supply-chain events with optional
  `doc_hash` binding, third-party attestations (`EventKind × ActorRole` matrix),
  event/attestation revocations, emergency admin recalls, and anti-clone unit
  state records.

## Immutability & Upgrade Stance

This MVP contract is **immutable** (no on-chain `upgrade` / `update_current_contract_wasm`
entrypoint). Future ABI or logic upgrades are performed by deploying a new
contract instance and mapping batches/backend configuration to the corresponding
contract ID.

## Build & Verify

Run from `contracts/batch_registry`:

```bash
cargo fmt --check
cargo test
cargo clippy --all-targets -- -D warnings
stellar contract build
```

## Deploy Notes

- Constructor argument on deploy: `--admin <ADMIN_ADDRESS>`.
- `__constructor` calls `admin.require_auth()`, which succeeds automatically when
  `--source-account` is `<ADMIN_ADDRESS>` (if deploying from a separate CI account
  for a cold/multisig admin, an explicit signed auth entry from `<ADMIN_ADDRESS>`
  is required).
- Read-only getters do not extend TTL; writes extend instance and touched
  persistent entries (30-day threshold / 120-day extension at 17,280 ledgers/day).
  Long-lived entries should be maintained off-chain with Stellar's native
  `ExtendFootprintTTLOp`.
