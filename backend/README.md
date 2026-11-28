# backend/

Express + TypeScript + SQLite (`node:sqlite` nativo, Node ≥ 24).
Spec: `spec técnica.md` §6, rutas en `openapi.yaml`, tareas en
`docs/TASKS.md` Group 2.

```
src/
├── index.ts          # createApp + bind: loopback; HOST no-loopback solo
│                      # con VINOTRACK_APP=1 y PUBLIC_BASE_URL https://
├── app.ts            # createApp() async: modos demo/app/sin-DB + WEB_DIST
├── db.ts             # schema SQLite (spec §1) + demo_publication + tablas
│                      # VINOTRACK_APP (operator, session, actor_owner,
│                      # invitation, doc_blob, event_revocation)
├── routes/           # herbario.ts: API demo /api/* (G2 local, sin auth)
├── api/              # VINOTRACK_APP: auth.ts, catalog.ts, lots.ts,
│                      # units.ts (/v/:code público), events.ts (docs,
│                      # eventos, invitaciones), public.ts (/l/:id),
│                      # helpers.ts (schemas, snapshots, owned-*)
├── demo/             # fixture.ts, seed.ts, herbario.test.ts (vitest)
└── services/         # auth (scrypt+sesiones+rate limit), merkle
                      # (golden vector docs/vector-merkle-v1.json),
                      # codes, hash, elabel, qr, stellar, testnet-receipt
```

## Demo Herbario (G2 local)

La API del Herbario **solo existe con `HERBARIO_DEMO=1`**. Sin la variable
no se montan `/api/*` ni se escribe semilla — los stubs de spec quedan
intactos. Es un demo de **un solo operador en loopback**: sin cookies, sin
cuentas, sin claves; la "publicación" es local (`registry:'local'`) y
**nunca** marca `anchored` ni genera transacción en Stellar.

- Base por defecto: `./vinotrack-herbario-demo.db` (`DATABASE_PATH` la
  cambia). `foreign_keys=ON`. En base vacía siembra dos especímenes
  publicados: Malbec `L-2026-0412` (hash = `docs/vector-lote-v1.json`)
  y Chardonnay `L-2026-0413`. Nunca re-siembra sobre lotes existentes.
- Escrituras: `Content-Type: application/json` obligatorio siempre (sin
  excepción por cuerpo vacío) + guarda de mismo origen (origen exacto en
  `PUBLIC_BASE_URL`/`WEB_ORIGIN`/`ALLOWED_ORIGINS` o el propio API; origen
  cruzado forjado → 403). La ausencia de `Origin` se admite para clientes
  CLI locales — no es autenticación. Sin CORS abierto.
- Endpoints `/api`: `GET/POST /bottling-lots`, `POST .../close`
  (idempotente, cantidad distinta → 409), `POST .../publish`,
  `GET /herbario` (publicados), `GET /l/:id` (payload+hash, 404 si no
  publicado), `GET /bottling-lots/:id/qr` (PNG real, solo publicados).

src/app.ts es `async`: el router del demo y `db.ts` (que crea el archivo
SQLite al importarse) solo se cargan dentro de la rama `HERBARIO_DEMO=1`.
Sin la variable el proceso ni siquiera toca el archivo de base.

```bash
npm install
npm test                 # vitest: ciclo de vida + hash dorado + guarda origen
HERBARIO_DEMO=1 npm run dev   # :3000  (o PORT=xxxx)
npm run build && HERBARIO_DEMO=1 npm start
```

Limitaciones: sin autenticación real (no es despliegue), sin Stellar, sin
códigos por botella (`/v/:code`), sin eventos/firmas. Ver `tests/e2e/` para
la suite E2E completa.

## Modo app VINOTRACK_APP=1

Segunda superficie, multi-tenant, en el mismo proceso:

- `db.ts` crea las tablas app (operator/session/actor_owner/invitation/
  doc_blob/event_revocation/seq_counter/schema_meta) + columnas aditivas
  (`actor.stellar_account`, `product.cultivar`, `bottling_lot.merkle_root/…`,
  `unit.scan_count/serial/…`, `operator.role`, `wine_lot.volume_liters`).
  Migraciones de datos legacy registradas en `schema_meta` — corren UNA vez:
  operador más viejo de cada bodega → admin; seriales backfill por lote;
  `code_hash` normalizado a la hoja Merkle domain-separated (las raíces
  comprometidas jamás se reescriben).
- `POST /api/wineries` (alta atómica) exige `REGISTRATION_KEY` en modo app;
  en demo el registro es abierto en loopback. Sesión: token
  `randomBytes(32).base64url`, DB guarda `sha256(token)`, cookie
  `vt_session` httpOnly `SameSite=Strict` `Path=/` (`Secure` si https),
  8 h. `crypto.scrypt` con sal + `timingSafeEqual`; email UNIQUE
  normalizado. El login ejecuta scrypt siempre (hash real o dummy)
  para no filtrar por timing si un email existe. Rate limit por IP:
  `RATE_LIMIT_LOGIN|REGISTER|SCAN|PUBLIC_READ|RECEIPT`
  (defaults 10/5/30/120/30 por minuto). Los GET públicos de botella
  están limitados porque servir la prueba Merkle cuesta CPU.
  La IP del rate limit sale del socket directo salvo `TRUST_PROXY_HOPS`
  (el Dockerfile la fija en 1): detrás de UN proxy TLS como Railway,
  Express toma la entrada XFF que el edge escribe con la IP real del
  cliente — nunca `true`, que permitiría evadir límites inyectando XFF.
- `requireSession` → `res.locals.wineryId`; TODA consulta privada va por
  `winery_id` y lo ajeno responde **404** (también ids hijos).
- Roles `admin`/`operator`: el primer operador de cada bodega es admin.
  `POST /operators`, disable/enable y `PATCH /winery` exigen admin (403).
  No hay auto-baja, ni baja del último operador activo ni del último admin
  activo; deshabilitar invalida las sesiones del operador.
- `api/lots.ts`: pipeline cosecha→vino→embotellado con tablas N:M
  atómicas, % enteros que suman 100, sin duplicados ni fuentes ajenas.
  `/codes` genera `ceil(planned*1.02)` (máx. 10 000) una sola vez, con
  `serial 1..N` PERSISTENTE por unidad (columna `unit.serial`); `/close`
  activa exactamente los seriales `1..actualQty` — la primera etiqueta
  impresa es la primera botella activa — anula el excedente y congela
  snapshot NUEVO + `data_hash` + `merkle_root` (implementación verificada
  contra `docs/vector-merkle-v1.json`). `/recall` conserva historial.
  Los ids `C/V/L-YYYY-NNNN` salen de `seq_counter` por bodega/año dentro
  de `BEGIN IMMEDIATE`: monotónicos, sin reuso tras borrar borradores,
  salteando ids que ya existan por datos legacy.
- Balance de masa: `wine_lot.volume_liters` opcional; si existe, la
  creación y el cierre de embotellados validan que el consumo acumulado
  (lotes cerrados/publicados/retirados: `actualQty × formato_ml × pct`)
  no lo exceda (409). Vinos legacy sin volumen: sin control duro.
  `GET/PATCH /api/wine-lots/:id` exponen `wineBalance`.
- `api/units.ts`: `/v/:code` público — solo `active/scanned/opened/
  suspicious` de lotes publicados dan `ok:true`; GET no escanea y está
  rate-limitado (`RATE_LIMIT_PUBLIC_READ`, 120/min). Las pruebas Merkle
  se sirven de un caché LRU de árboles por lote (el conjunto de hojas de
  un lote cerrado es inmutable): reconstruir costaba ~200 ms por request
  con 10 000 hojas en el hilo principal; con caché cuesta microsegundos.
  `POST /scan` anónimo con `scanId` idempotente, sin IP/device, señales de
  anomalía (re-scan de abierta, países distintos en ventana de 6 h →
  estado `suspicious`).
- `api/events.ts`: PDFs privados ≤2 MiB (magic `%PDF-`, BLOB + `fileHash`,
  descarga solo dueño), eventos nivel 1 con revocación append-only,
  invitaciones de un solo uso (token → hash en DB, portal de mínima
  divulgación, acuse atómico — no firma) revocables individualmente,
  invalidación de documentos/análisis con motivo sin borrar evidencia.
  Las fechas `issuedAt` validan calendario real YYYY-MM-DD.
- Validación zod: los arrays acotados (`arr()` en helpers) chequean el
  largo ANTES de validar elementos — defensa CVE-2023-54404, un array
  gigante dentro del límite de body no puede agotar memoria acumulando
  issues por elemento.
- `POST /bottling-lots/:id/anchor` → siempre `503 REGISTRY_UNAVAILABLE`;
  `GET .../anchor-handoff` → JSON `{network:'testnet',function:
  'register_batch',…,signed:false}` sin firmar. El `batchId` del handoff
  es `batchIdHash(lotId)` = **SHA-256 simple** del id de lote — el mismo
  digest que verifica `expectedBatch` on-chain — NO la hoja Merkle
  domain-separated (son convenciones distintas a propósito).
- `app.ts` monta `/api` JSON 404 primero y `WEB_DIST` (dist absoluto del
  frontend) al final con fallback SPA solo fuera de `/api`.

```bash
VINOTRACK_APP=1 REGISTRATION_KEY=demo-local DATABASE_PATH=./app.db npm run dev
npm test   # suite completa: aislamiento, ciclo de lote, migraciones legacy,
           # rate limiting público y defensa de arrays (8 archivos)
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

- **`batchId` on-chain (`batchIdHash`)**: SHA-256 simple UTF-8 del id de lote — distinto de la hoja Merkle por diseño.

## Dependencias: riesgo residual aceptado

`npm audit` reporta dos hallazgos cuya corrección exige saltos de major con
cambios de API que romperían la integración verificada; se mitigaron en la
aplicación y quedan documentados:

- **zod 3.x (CVE-2023-54404)**: la acumulación de issues al validar arrays
  gigantes queda neutralizada porque TODOS los arrays de entrada pasan por
  `arr()` (largo chequeado antes que los elementos). Migrar a zod 4 implica
  reescribir los ~40 esquemas (`z.ZodIssueCode`, `z.NEVER`, `.strict()`,
  `z.record` de un argumento desaparecen o cambian); hacerlo en una iteración
  dedicada con la suite completa en verde.
- **`toml` vía `@stellar/stellar-sdk` ≤15**: las vulnerabilidades son todas
  de parseo TOML y esta base jamás parsea TOML — se usan solo `StrKey`,
  `rpc.Server`, `TransactionBuilder` y `xdr`. La ruta de código vulnerable
  es inalcanzable; actualizar a sdk 17 cuando se planifique la migración
  mayor del cliente Soroban.
