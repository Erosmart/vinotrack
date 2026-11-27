# Vinotrack — Task Breakdown

Based on `VinoTraza – Trazabilidad verificable de vinos sobre Stellar.md`.
Work is split into 3 groups that can be developed in parallel; they meet at
the API / contract boundaries described in `docs/ARCHITECTURE.md`.

MVP scope (per spec "Próximos pasos"): carga de lotes, etiqueta electrónica
UE, QR por lote y anclaje de hashes en Stellar.

## Group 1 — Blockchain Layer (Stellar / Soroban)

Hash anchoring and multi-actor attestations. Chain stores **hashes + state +
signatures only** — never commercial data.

- [ ] Scaffold Soroban contract crate (`contracts/batch_registry`, `soroban-sdk`)
- [ ] Data model: `Batch { id, producer, metadata_hash, state }`,
      `Record { batch_id, kind, payload_hash, attestations[], level }`
- [ ] `register_batch(producer, metadata_hash)` — create batch, emit event
- [ ] `anchor_record(batch_id, payload_hash)` — hash-anchor any registry/doc
- [ ] `attest(record_id, actor, role)` — supplier/lab/auditor signs a record
      with its own Stellar account → raises its verification level (1→4)
- [ ] Actor registry: bodega / proveedor / laboratorio-auditor / importador
- [ ] Batch lifecycle: `Created -> Vinified -> Bottled -> Exported -> Delivered`
- [ ] Bottle-level state (for serialized QR/NFC anti-fraud):
      `InCellar -> Exported -> Sold -> Opened` (opened can't reopen)
- [ ] Fee sponsorship (fee-bump) so actors never need XLM — VinoTraza pays
- [ ] Read endpoints: `get_batch`, `get_records`, `get_attestations`
- [ ] Unit tests + deploy to Testnet; record contract ID in
      `contracts/DEPLOYMENTS.md`

## Group 2 — Backend / API

Metadata store, compliance documents, QR, verification engine.

- [ ] Scaffold service (`backend/`, Node + TS or Python — pick one)
- [ ] Models: winery (CUIT, INV no.), batch (varietal, vintage, IG, lot,
      bottling date, ABV, volume), supply-chain records per stage
      (vineyard → harvest → elaboration → aging → analysis → bottling →
      export → import), documents, actors
- [ ] `POST /batches`, `POST /batches/:id/records`, `POST /records/:id/attest`
      — each mutation hashes payload and anchors on-chain
- [ ] `GET /batches/:id` — merged view: records + attestations + level
- [ ] EU e-label generator: ingredient list (incl. additives/sulfites),
      nutrition per 100 ml, allergens — **no marketing, no user tracking**
      on e-label section (Reg. (EU) 2021/2117)
- [ ] VI-1 export data: INV certificate number/date + lab analysis
      (ABV, total/volatile acidity, SO₂, dry extract) + doc hash
- [ ] QR generation: per-lot (MVP) and serialized per-bottle
- [ ] Scan event ingestion (approx. location, device, timestamp) for
      clone detection — "scanned 47 times" / geo-anomaly alerts
- [ ] `GET /b/:id/verify` — re-hash displayed data vs on-chain hash
- [ ] Persistence (Postgres/SQLite) + OpenAPI spec (`backend/openapi.yaml`)

## Group 3 — Frontend / QR Experience

Winery dashboard, supplier attestation flow, public verification page.

- [ ] Scaffold app (`frontend/`, React + Vite suggested)
- [ ] Winery dashboard: create batch, load supply-chain records per stage,
      upload docs, generate e-label + VI-1 data, download QR labels
- [ ] Supplier/lab portal: invited actor reviews a record and signs it
      (Freighter wallet — no crypto knowledge needed, fees sponsored)
- [ ] Public page `/b/:id` (QR target):
      - product data, e-label section (compliant, isolated), VI-1/export docs
      - supply chain timeline with per-record verification level (1–4 marks)
      - "Verificar en blockchain" button → hash check + Stellar Expert link
      - authenticity message: "Botella auténtica, primer escaneo" /
        "este código ya fue escaneado N veces"
- [ ] i18n: e-label must render in destination-country language
      (EN/ES/IT/FR/PT/DE)
- [ ] QR print sheet → PDF for bottling line
- [ ] Mobile-first — consumers scan with phones

## Post-MVP (reference, not in the 3 groups)

- Bottle serialization + NFC/hidden-code anti-counterfeit tiers
- Audit/certification flow (level-4 third-party certs, expiry state on-chain)
- Barrel tokenization / en primeur presale, USDC payments to growers
- Scan analytics panel (grey-market detection), consumer loyalty club
