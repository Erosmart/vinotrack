# Vinotrack — Task Breakdown

Spec canónica: `spec técnica.md`. Trabajo dividido en 3 grupos paralelos;
dentro de cada uno, el orden sigue el "Orden de desarrollo sugerido" (spec §5):

1. Modelo de datos + panel (bodega, producto, lote de embotellado)
2. Página pública QR por lote + e-label UE
3. Anclaje del hash del lote en Stellar (testnet)
4. Códigos únicos por botella + export imprenta + Merkle
5. Invitación y firma de proveedores (nivel 3)
6. Labs/auditores (nivel 4) + anti-clone + retiro de lotes

## Group 1 — Smart Contract (Soroban, `contracts/batch_registry`)

Blueprint detallado, decisiones de diseño y criterios de aceptación:
[`docs/G1_SMART_CONTRACT.md`](G1_SMART_CONTRACT.md). La ABI MVP ya está
implementada y verificada localmente; cualquier cambio posterior exige redeploy
porque el contrato es inmutable.

- [x] `register_actor(actor, role)` — admin+actor; roles Winery/Farm/Supplier/Lab/Auditor/Importer
- [x] `propose_admin` / `accept_admin` — rotación admin en dos pasos
- [x] `register_batch(batch_id, data_hash, merkle_root, winery)` — winery activa → `Anchored`
- [x] `add_event(batch_id, event_hash, kind, doc_hash, author)` — `EventKind` enum + nivel inicial 1/2
- [x] `attest(batch_id, event_hash, actor)` — matriz exacta `EventKind × ActorRole`
- [x] `revoke(batch_id, event_hash, caller)` — winery/admin; separado de `recall_batch`
- [x] `revoke_attestation(batch_id, event_hash, actor, caller)` — revocación y recálculo de nivel
- [x] `recall_batch(batch_id, caller)` — winery/admin → `Recalled`
- [x] `set_unit_state(code_hash, state, operator)` — `Opened`/`Voided` terminales
- [x] Reads: `get_batch`, `get_event` compuesto, `get_event_count`, `get_events` paginado, `get_unit` como `Option`
- [x] Estados on-chain: lote `Anchored/Exported/Recalled`; unidad sin `Generated` on-chain (`None` = Merkle-only)
- [x] Tests nativos (17/17), `fmt`, `clippy`, build WASM
- [ ] Deploy Testnet + smoke test on-chain → `contracts/DEPLOYMENTS.md`

## Group 2 — Backend (`backend/`, Express + TS + SQLite→Postgres)

- [ ] Schemas zod + handlers de `routes/catalog.ts` (wineries, actors, cepas, products)
- [ ] `routes/lots.ts`: harvest_lot → wine_lot (mezcla N:M con %) → bottling_lot
- [ ] Nº de lote `L-AAAA-NNNN` (codes.ts) impreso en botella
- [ ] `POST /wine-lots/:id/analysis` — PDF → `doc_hash` → `add_event`
- [ ] `POST /bottling-lots/:id/codes` — códigos aleatorios (qty+2%), `generated`
- [ ] `POST /bottling-lots/:id/close` — qty real → active/voided → `closed`
- [ ] `POST /bottling-lots/:id/anchor` — `data_hash`+`merkle_root` → `register_batch`
- [ ] `services/merkle.ts` — raíz + proofs por código (verify en público)
- [ ] `services/elabel.ts` — e-label UE desde plantilla SKU + datos del lote
- [ ] `routes/events.ts` — `attest` (tx firmada, fee-bump) / `revoke`
- [ ] `routes/public.ts` — `/l/:lot`, `/v/:code`, `/verify`, `/scan` (sin tracking)
- [ ] Anti-clone: escaneos geo-incompatibles / re-scan de `opened` → `suspicious`
- [ ] Auth panel + tokens de invitación para actores
- [ ] Storage docs: local dev → S3-compatible prod

## Group 3 — Frontend (`frontend/`, React + Vite)

- [ ] Dashboard: lotes por estado, nivel promedio, alertas de escaneos
- [ ] Altas: bodega, actores (invitación), producto/SKU con plantilla e-label
- [ ] `LotNew` — wizard spec §2 paso 5 (producto→vino+ %→cantidad→fecha/añada/nutrición/materiales)
- [ ] `LotDetail` — acciones por estado: códigos → cierre → anclaje → exportación;
      descarga QR/CSV/PDF; historial de correcciones
- [ ] `Attest` — portal terceros: revisa evento, firma (Freighter o custodia)
- [ ] `PublicPage` — orden spec §2 paso 10: autenticidad → e-label (idioma
      navegador, aislada) → producto → cadena 1–4 → "Verificar en Stellar"
- [ ] Reporte de scan fire-and-forget FUERA de la sección e-label
- [ ] i18n ES/EN/IT/FR/PT/DE · mobile-first · hoja QR → imprenta

## Post-MVP (referencia)

- NFC / código oculto bajo cápsula (tiers anti-fraude spec VinoTraza)
- Auditorías con vencimiento on-chain; sello propio
- Tokenización de barricas, pagos USDC, analytics, club consumidor, aceite
