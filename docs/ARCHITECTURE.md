# Vinotrack — Architecture

```
Producer / Supplier / Auditor          Consumer
        │                                  │
        ▼                                  ▼
┌─────────────────────┐          ┌──────────────────┐
│  Frontend           │          │  Public QR page  │
│  (dashboard + sign) │          │  /b/:id          │
└─────────┬───────────┘          └────────┬─────────┘
          │                               │
          └───────────┬───────────────────┘
                      ▼
           ┌──────────────────┐
           │  Backend API     │  metadata, e-label, VI-1, QR
           └────────┬─────────┘
                    │  hashes + attestations
                    ▼
           ┌──────────────────┐
           │  Soroban contract│  batch registry, signatures
           │  (Stellar)       │
           └──────────────────┘
```

Principle: **hash on-chain, data off-chain.** The contract stores batch state,
actor attestations and a hash of the metadata document. The backend stores the
full metadata (e-label, VI-1) so anyone can re-hash and verify integrity.

Directories:

- `contracts/` — Soroban smart contracts (Rust)
- `backend/`   — API service + metadata store
- `frontend/`  — producer dashboard + consumer QR pages
- `docs/`      — architecture, tasks, compliance notes
- `assets/`    — logos, QR templates, label assets
