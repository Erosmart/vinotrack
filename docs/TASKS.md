# Vinotrack — Task Breakdown

Work is organized into 3 groups. Each group can be developed in parallel; they
meet at the API / contract boundaries described in `docs/ARCHITECTURE.md`.

## Group 1 — Smart Contracts (Stellar / Soroban)

On-chain batch registry and multi-actor signature verification.

- [ ] Scaffold Soroban contract crate (`contracts/batch_registry`) with `soroban-sdk`
- [ ] Data model: `Batch { id, product_type (Wine | OliveOil), producer, metadata_hash, state }`
- [ ] `register_batch(producer, metadata_hash)` — creates batch, emits event
- [ ] `attest(batch_id, actor_role, signature_payload)` — producer / supplier / auditor sign-offs
- [ ] Role-based access: only registered actors can attest per stage
- [ ] Batch lifecycle states: `Created -> InTransit -> Bottled/Packed -> Exported -> Delivered`
- [ ] Read endpoints: `get_batch(id)`, `get_attestations(id)`
- [ ] Unit tests (Soroban test utils) + integration test on Futurenet/Testnet
- [ ] Deploy script + contract ID recorded in `contracts/DEPLOYMENTS.md`

## Group 2 — Backend / API

Off-chain service that feeds metadata to the contract and serves QR consumers.

- [ ] Scaffold API service (`backend/`, Node + TypeScript or Python — pick one)
- [ ] Batch metadata model: product info, lot, dates, e-label fields, VI-1 fields
- [ ] `POST /batches` — create batch, hash metadata, call `register_batch`
- [ ] `POST /batches/:id/attest` — collect actor signature, forward to contract
- [ ] `GET /batches/:id` — merged view: on-chain attestations + off-chain metadata
- [ ] EU e-label generator: ingredients, allergens, nutrition, recycling info
      (Reg. (EU) 2021/2117 for wine)
- [ ] VI-1 export document data capture (third-country wine imports)
- [ ] QR code generation: URL → consumer verification page
- [ ] Persistence (Postgres or SQLite for MVP) + migrations
- [ ] Stellar RPC integration layer (stellar-sdk / soroban-client)
- [ ] OpenAPI spec (`backend/openapi.yaml`)

## Group 3 — Frontend / QR Experience

Producer dashboard + public consumer verification page.

- [ ] Scaffold web app (`frontend/`, React + Vite suggested)
- [ ] Producer dashboard: create batch, attach e-label + VI-1 data, download QR
- [ ] Actor attestation flow: supplier/auditor reviews and signs (Freighter wallet)
- [ ] Public verification page (`/b/:id`) reached by scanning the QR:
      timeline of attestations, e-label, VI-1 export data, on-chain proof link
      (Stellar Expert)
- [ ] Wallet integration: Freighter for signing attestations
- [ ] i18n: EN/ES/IT/FR/PT (EU e-label language requirement)
- [ ] QR print sheet: batch labels exportable to PDF
- [ ] Mobile-first styling — consumers scan with phones
