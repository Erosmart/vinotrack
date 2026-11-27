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

Every record carries a **verification level (1–4)**: self-declared → documented
→ supplier-signed → third-party certified. The UI shows how much of the chain
is backed, not a binary "verified/not verified".

Actors sign with their own Stellar accounts; network fees are sponsored
(fee-bump) so no one needs to hold crypto.

Directories:

- `contracts/` — Soroban smart contracts (Rust)
- `backend/`   — API service + metadata store
- `frontend/`  — producer dashboard + consumer QR pages
- `docs/`      — architecture, tasks, compliance notes
- `assets/`    — logos, QR templates, label assets
