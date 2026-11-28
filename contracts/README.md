# contracts/

Soroban smart contracts (Rust). Spec: `spec técnica.md` §3–§4, blueprint in
`docs/G1_SMART_CONTRACT.md`, tasks in `docs/TASKS.md` Group 1.

- `batch_registry/` — G1 Soroban contract for actors, operators, anchored batches,
  supply-chain events, third-party attestations, revocations/recalls, and
  anti-clone unit states.

## Build & Verify

Run from `contracts/batch_registry`:

```bash
cargo fmt --check
cargo test
cargo clippy --all-targets -- -D warnings
stellar contract build
```

Constructor argument on deploy: `--admin <ADMIN_ADDRESS>`.
