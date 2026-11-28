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
  doc_blob/event_revocation) + columnas aditivas (`actor.stellar_account`,
  `product.cultivar`, `bottling_lot.merkle_root/…`, `unit.scan_count/…`).
- `POST /api/wineries` (alta atómica) exige `REGISTRATION_KEY` en modo app;
  en demo el registro es abierto en loopback. Sesión: token
  `randomBytes(32).base64url`, DB guarda `sha256(token)`, cookie
  `vt_session` httpOnly `SameSite=Strict` `Path=/` (`Secure` si https),
  8 h. `crypto.scrypt` con sal + `timingSafeEqual`; email UNIQUE
  normalizado; rate limit por IP en login/registro/scan
  (`RATE_LIMIT_LOGIN|REGISTER|SCAN`, defaults 10/5/30 por min).
- `requireSession` → `res.locals.wineryId`; TODA consulta privada va por
  `winery_id` y lo ajeno responde **404** (también ids hijos).
- `api/lots.ts`: pipeline cosecha→vino→embotellado con tablas N:M
  atómicas, % enteros que suman 100, sin duplicados ni fuentes ajenas.
  `/codes` genera `ceil(planned*1.02)` (máx. 10 000) una sola vez;
  `/close` activa los primeros `actualQty`, anula el excedente y congela
  snapshot NUEVO + `data_hash` + `merkle_root` (implementación verificada
  contra `docs/vector-merkle-v1.json`). `/recall` conserva historial.
- `api/units.ts`: `/v/:code` público — solo `active/scanned/opened/
  suspicious` de lotes publicados dan `ok:true`; GET no escanea;
  `POST /scan` anónimo con `scanId` idempotente, sin IP/device, señales de
  anomalía (re-scan de abierta, países distintos en ventana de 6 h →
  estado `suspicious`).
- `api/events.ts`: PDFs privados ≤2 MiB (magic `%PDF-`, BLOB + `fileHash`,
  descarga solo dueño), eventos nivel 1 con revocación append-only,
  invitaciones de un solo uso (token → hash en DB, portal de mínima
  divulgación, acuse atómico — no firma).
- `POST /bottling-lots/:id/anchor` → siempre `503 REGISTRY_UNAVAILABLE`;
  `GET .../anchor-handoff` → JSON `{network:'testnet',function:
  'register_batch',…,signed:false}` sin firmar.
- `app.ts` monta `/api` JSON 404 primero y `WEB_DIST` (dist absoluto del
  frontend) al final con fallback SPA solo fuera de `/api`.

```bash



## Hash & Merkle conventions (`src/services/hash.ts`, `src/services/merkle.ts`)

- **Canonical JSON (`canonicalJson` / `payloadHash`)**: object keys sorted by UTF-16 code-unit order (`a < b`, locale-independent), no insignificant whitespace, `undefined` object fields omitted; rejects top-level/array `undefined`, non-finite numbers (`NaN`/`Infinity`), `bigint`, functions, symbols, non-plain objects, and circular references with `TypeError`. `payloadHash` returns lowercase hex SHA-256 of the UTF-8 canonical JSON; `fileHash` hashes exact bytes.
- **Merkle tree (`merkleRoot` / `merkleProof` / `verifyProof`)**:
  - Leaf hash: `sha256(0x00 || utf8(code))` over raw unit codes.
  - Internal node hash: `sha256(0x01 || left_32bytes || right_32bytes)` over raw 32-byte digests (never UTF-8 hex strings).
  - Leaves are sorted by ascending 32-byte leaf-hash unsigned byte order (equivalent to lowercase hex order); empty trees and duplicate codes are rejected.
  - RFC 6962 recursive shape: for `n == 1` root is the leaf hash; for `n > 1` split at `k`, the largest power of two strictly less than `n` (no trailing-node duplication).
  - `MerkleProof` carries `{ leafIndex, treeSize, siblings: Array<{ position: "left" | "right", hash }> }` ordered bottom-up; `verifyProof` validates shape, metadata, and exact RFC 6962 positions and returns `false` on malformed or invalid proofs without throwing.
  - `codeHash(code)` in `src/services/codes.ts` is exactly `leafHash(code)`, so the DB key, Merkle leaf, and on-chain `set_unit_state/get_unit` key are the same digest.

VINOTRACK_APP=1 REGISTRATION_KEY=demo-local DATABASE_PATH=./app.db npm run dev
npm test   # incluye src/api/app.test.ts: 10 casos de aislamiento/ciclo
```