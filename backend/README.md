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
│                      # invitation, doc_blob, event_revocation,
│                      # stellar_wallet, chain_write)
├── routes/           # herbario.ts: API demo /api/* (G2 local, sin auth)
├── api/              # VINOTRACK_APP: auth.ts, catalog.ts, lots.ts,
│                      # units.ts (/v/:code público), events.ts (docs,
│                      # eventos, invitaciones), public.ts (/l/:id),
│                      # helpers.ts (schemas, snapshots, owned-*)
├── demo/             # fixture.ts, seed.ts, herbario.test.ts (vitest)
└── services/         # auth (scrypt+sesiones+rate limit), merkle
                      # (golden vector docs/vector-merkle-v1.json),
                      # codes, hash, elabel, qr, stellar, testnet-receipt,
                      # wallet (custodia AES-256-GCM + friendbot),
                      # provision (identidad bodega/actor),
                      # chain (cola persistente + worker Soroban RPC)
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
  doc_blob/event_revocation/seq_counter/schema_meta/stellar_wallet/
  chain_write) + columnas aditivas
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
  divulgación, acuse atómico que además encola `attest` on-chain cuando
  el pipeline de escritura está activo) revocables individualmente,
  invalidación de documentos/análisis con motivo sin borrar evidencia.
  Las fechas `issuedAt` validan calendario real YYYY-MM-DD.
- Validación zod: los arrays acotados (`arr()` en helpers) chequean el
  largo ANTES de validar elementos — defensa CVE-2023-54404, un array
  gigante dentro del límite de body no puede agotar memoria acumulando
  issues por elemento.
- `POST /bottling-lots/:id/anchor` sigue respondiendo `503 REGISTRY_UNAVAILABLE`
  (el anclaje automático corre de forma asíncrona vía cola `chain_write` al
  publicar el lote, no mediante un endpoint síncrono);
  `GET .../anchor-handoff` → JSON `{network:'testnet',function:
  'register_batch',…,signed:false}` sin firmar. El `batchId` del handoff
  es `batchIdHash(wineryPubKey, lotId)` = **SHA-256 de la cuenta de la bodega
  y el id de lote** — el mismo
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

- **`batchId` on-chain (`batchIdHash`)**: SHA-256 UTF-8 de `cuentaBodega:idLote` — el id de lote es un contador local por bodega y el namespace por cuenta evita colisiones entre bodegas en el keyspace global del contrato. Distinto de la hoja Merkle por diseño.

## Escritura on-chain automática (piloto Testnet)

Con `VINOTRACK_APP=1`, el backend escribe automáticamente en el contrato
`batch_registry` de Stellar Testnet cuando están configuradas las
variables de escritura (`src/services/wallet.ts`, `provision.ts`,
`chain.ts`). Sin ellas, el worker no arranca y la API opera localmente
sin bloquearse. Ver plantilla completa en `backend/.env.example`.

### Variables de entorno

| Variable | Uso |
|---|---|
| `STELLAR_G1_CONTRACT_ID` | ID (`C…`) del contrato Soroban en Testnet. Instancia activa del piloto: `CAW7MWDZBSQG2FPVDWVENMLNYBI4RZHUPATOSCJ7OEFSENCTYC3YV6VT` (ver `contracts/DEPLOYMENTS.md`). |
| `PILOT_ADMIN_SECRET` | Secret (`S…`) del admin piloto en Testnet (placeholder: `<S…-secret-admin-piloto-testnet>`). Necesaria para `register_actor` y `set_unit_state`. Solo Testnet; jamás usar una cuenta con fondos reales. |
| `VINOTRACK_WALLET_KEY` | Clave maestra de 32 bytes en hex (64 caracteres; placeholder: `<64-hex-32-bytes>`) para cifrar los secrets custodiados. Recomendada con `NODE_ENV=production`: si falta, el servidor genera una sola y la persiste en `.wallet-master-key` junto a la base SQLite (mismo volumen — no empeora el modelo de amenaza del piloto y evita que un deploy sin configuración quede inútil; base y clave viven y mueren juntas). En desarrollo usa una clave fija insegura. Generar con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `STELLAR_RPC_URL` | Opcional; por defecto `https://soroban-testnet.stellar.org`. |

Para despliegue en Railway con volumen persistente en `/data`: definir
`VINOTRACK_APP=1`, `PUBLIC_BASE_URL` (HTTPS), `REGISTRATION_KEY`,
`DATABASE_PATH=/data/vinotrack-app.db`, `STELLAR_G1_CONTRACT_ID` y
`PILOT_ADMIN_SECRET`. `VINOTRACK_WALLET_KEY` es recomendada pero ya no
bloqueante: sin ella la custodia opera con la clave local del volumen
(`/api/mode` lo informa en `walletCustody`: `entorno` | `archivo-local` |
`desarrollo`). `TRUST_PROXY_HOPS=1` ya viene fijada en el `Dockerfile`.

### Modelo de custodia y fondeo

- **Custodia en servidor (piloto)**: cada bodega recibe automáticamente
  una cuenta Stellar al registrarse (`POST /api/wineries`, visible en
  `winery.stellarAccount`) y cada actor del catálogo recibe la suya al
  darse de alta (`POST /api/actors`, visible en `actor.stellarAccount`).
  Las wallets se persisten en `stellar_wallet` y nunca se rotan (el
  historial on-chain depende de la estabilidad de la identidad).
- **Cifrado en reposo**: `secret_enc` guarda el secret cifrado con
  **AES-256-GCM** (`iv.tag.cipher` en hex, IV aleatorio de 12 bytes)
  bajo `VINOTRACK_WALLET_KEY`. Quien tenga la base SQLite junto con esa
  clave maestra controla todas las cuentas: aceptable para el piloto en
  Testnet, **no** para mainnet con valor real (donde corresponde
  custodia en cliente o KMS/HSM).
- **Autofondeo por Friendbot**: `scheduleFunding` fondea cada cuenta
  nueva en segundo plano contra `https://friendbot.stellar.org` (hasta 5
  reintentos; nunca bloquea el alta). Friendbot existe **solo en
  Testnet**; en mainnet las cuentas deben fondearse con XLM real.

### Cola persistente (`chain_write`) y operaciones

Cada operación se encola en `chain_write` dentro de la **misma
transacción SQLite** que el cambio de negocio, con deduplicación por
`(kind, ref_id)` en estados `pending`/`submitted`/`confirmed`. La cola
sobrevive reinicios. El worker (`startChainWorker`, tick cada 2 s)
ejecuta contra Soroban RPC con pre-flight de existencia de cuentas,
verificación de idempotencia post-crash por lectura (`alreadyEffective`
para `register_batch` y `register_actor`) y reintentos con backoff
exponencial (`min(2^attempts, 60)` min, **máximo 8 intentos** antes de
pasar a `failed`). Las escrituras son **asíncronas**: la verdad
operativa es la base local hasta que la fila queda en `confirmed`.

Operaciones encoladas automáticamente:

- `register_actor`: alta de bodega (`Winery=1`) o actor del catálogo
  (`Farm=2`, `Supplier=3`, `Lab=4`, `Auditor=5`, `Importer=6`); firma
  dual admin + actor.
- `register_batch`: al publicar un lote cerrado (`POST .../publish`),
  firmado por la bodega; incluye **backfill** de los eventos
  preexistentes del lote encolados en orden FIFO detrás del batch.
- `add_event`: eventos de trazabilidad en lotes publicados
  (`POST /api/events`). `note` mapea a `Correction(9)` en el contrato;
  `recall` no es un `EventKind` del contrato y va por `recall_batch`.
- `set_unit_state`: transiciones reales de estado en
  `POST /api/v/:code/scan` (los reescaneos sin cambio de estado no
  generan tx), firmadas por el **admin piloto** como operador global.
- `attest`: al acusar una invitación de tercero
  (`POST /api/invitations/:token/acknowledge`), firmado por la wallet
  del actor invitado.
- `recall_batch`: al retirar un lote (`POST .../recall`), firmado por la
  bodega.

Visibilidad en API:

- Las respuestas de lotes (`publicLot`) incluyen el campo `chain`
  (`{status, txHash, ledger, explorer}` o `null` si el pipeline no
  corrió para ese lote).
- `GET /api/mode` expone `chainWrites` (booleano) junto a `mode` y
  `g1Configured`.

### Límites del piloto

- **Un solo proceso**: la serialización por cuenta fuente
  (`inflightBySource`) es en memoria; correr más de un proceso sobre la
  misma SQLite provocaría colisiones de sequence number.
- **Latencia**: ~5–10 s por transacción hasta confirmación en ledger.
- **Scans de botellas**: se escribe una transacción por transición bajo
  la cuenta del admin piloto, acotando el throughput efectivo a ~1 tx
  cada 5 s para scans. Ante escaneos masivos en lotes grandes, las filas
  se acumulan y drenan secuencialmente desde `chain_write`.

## Dependencias: riesgo residual aceptado

`@stellar/stellar-sdk` se actualizó a `17.4.0` (las versiones 13/14 no
parsean la Testnet actual), con lo que desapareció la vulnerabilidad
transitiva de `toml`. Quedan dos hallazgos documentados en `npm audit`:

- **zod 3.x (CVE-2023-54404)**: la acumulación de issues al validar arrays
  gigantes queda neutralizada porque TODOS los arrays de entrada pasan por
  `arr()` (largo chequeado antes que los elementos). Migrar a zod 4 implica
  reescribir los ~40 esquemas (`z.ZodIssueCode`, `z.NEVER`, `.strict()`,
  `z.record` de un argumento desaparecen o cambian); hacerlo en una iteración
  dedicada con la suite completa en verde.
- **`tinypool` (solo desarrollo)**: dependencia transitiva de `vitest` en
  `devDependencies`; queda fuera de la imagen de producción (`npm prune
  --omit=dev`) y no se ejecuta en runtime.
