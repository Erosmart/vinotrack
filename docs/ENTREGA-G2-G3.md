# G2 y G3: cómo aceptar una entrega

La identidad del producto es el [Herbario de cepas](../DESIGN.md). **Publicar una ficha es una operación de VinoTrack; cuando el pipeline de Stellar Testnet está configurado, las escrituras on-chain corren de forma asíncrona en segundo plano.** Los recorridos de presentación no deben ocultar esa diferencia ni presentar una operación en cola como confirmada en el ledger.

## Evidencia que debe poder reproducir otra persona

| Superficie | Prueba decisiva | No es equivalente |
|---|---|---|
| Panel | Dos bodegas operan sobre una misma instalación; ninguna puede leer o modificar los borradores ni usar los insumos privados de la otra. | Ocultar un enlace en React. |
| Procedencia | Partir de una finca, una entrega y un vino. La composición del lote y su etiqueta proceden de esos registros y del SKU elegido. | Mostrar la misma cronología ficticia para todos los vinos. |
| Cierre | Repetir el cierre no duplica unidades ni cambia el snapshot. Cambiar después la cantidad no da lugar a un segundo cierre válido. | Que el botón esté deshabilitado. |
| Etiqueta y QR | Abrir la ficha sin cuenta. Consultar ingredientes/alérgenos no debe registrar un escaneo ni llamar a terceros. | Activos estáticos o una muestra de QR no escaneable. |
| Unidad | Identificar código activo, sobrante anulado y lote retirado. La prueba del código lleva a la raíz esperada, pero no prueba la autenticidad física de la botella. | Un mensaje verde por existir un código en SQLite. |
| Evidencia externa | Una confirmación local describe **quién declaró qué**. Con el pipeline on-chain habilitado, el acuse de una invitación encola `attest` en Testnet con la wallet custodiada del actor; verificarla exige la transacción confirmada en el contrato. | Un clic sobre una invitación sin transacción confirmada. |

El vector de [huella del lote](vector-lote-v1.json) no contiene datos de red. El de [Merkle](vector-merkle-v1.json) sigue la convención G1/RFC 6962 e incluye casos de una, dos, tres y cinco hojas: cada hoja es `sha256(0x00 || utf8(code))` del código bruto; cada nodo interno es `sha256(0x01 || left_32bytes || right_32bytes)` en binario. Las hojas se ordenan una vez por su hash binario, el árbol se divide en la mayor potencia de dos estrictamente menor que `n`, no se duplican hojas impares y los lados de cada hermano están explícitos. La salida pública del proof tiene la forma `{leafIndex, treeSize, siblings:[{position,hash}]}`.

## API de gestión empresarial de trazabilidad

Además del flujo de cosecha → vino → embotellado ya existente, `VINOTRACK_APP=1` expone gestión operativa de la empresa bajo sesión y con aislamiento por bodega. Un recurso de otro tenant responde 404, igual que uno inexistente, para no confirmar su existencia.

| Superficie | Endpoints | Regla decisiva |
|---|---|---|
| Perfil de bodega | `GET/PATCH /api/winery` | Edita nombre, CUIT, INV, dirección y cuenta pública Stellar declarada; `null` limpia opcionales. Los snapshots cerrados no se reescriben. |
| Operadores | `GET/POST /api/operators`, `POST /api/operators/:id/disable`, `POST /api/operators/:id/enable` | Alta de operadores de la misma bodega, email único normalizado y baja lógica idempotente que invalida sesiones. Roles `admin`/`operator`: el primer operador de la bodega es admin y solo un admin gestiona operadores y edita el perfil de bodega (403 en caso contrario). No permite auto-baja, dejar la bodega sin operadores activos ni deshabilitar al último admin activo. |
| Catálogo | `GET/PATCH /api/actors/:id`, `GET/PATCH /api/products/:id` | Corrige actores y plantillas SKU. No hay borrado porque forman parte de la trazabilidad histórica; lo ya cerrado queda congelado en snapshot. Las cuentas Stellar se validan como claves públicas Ed25519. |
| Orígenes | `GET /api/harvest-lots/:id`, `GET /api/wine-lots/:id` | Traza inversa: qué vinos usan una cosecha, composición enriquecida de un vino, lotes de embotellado que lo consumen y cantidad de análisis. |
| Inventario serializado | `GET /api/bottling-lots/:id/units?state=&limit=&offset=` | Inventario paginado privado con `serial` estable por lote, código, hoja Merkle, estado y contadores de escaneo. El filtro por estado no renumera los seriales. |
| Apertura manual | `POST /api/bottling-lots/:id/units/:unitId/open` | Marca `opened` una unidad activa/escaneada/sospechosa sin alterar el conjunto comprometido en la raíz Merkle. |
| Borrado seguro | `DELETE /api/bottling-lots/:id` | Solo borradores no publicados. Elimina transaccionalmente seriales, fuentes, documentos, eventos, invitaciones y evidencias locales asociadas. Un lote cerrado, publicado o retirado devuelve 409 porque la trazabilidad histórica no se destruye. Un acuse externo de invitación en cualquier evento del lote bloquea el borrado aunque sea borrador. |
| Balance de masa | `volumeLiters` en `POST/PATCH /api/wine-lots/:id`; `wineBalance` en listado/detalle | Un vino con volumen declarado acota la creación y el cierre de embotellados: el consumo se calcula de los lotes cerrados/publicados/retirados (`actualQty × formato × pct`) y excederlo devuelve 409. Los vinos legacy sin volumen no tienen control duro. |
| Seriales persistentes | `serial` en inventario, CSV y PDF | Cada unidad generada recibe `serial 1..N` persistido en SQLite al crearla — no depende del orden físico de la tabla. El cierre activa exactamente los seriales `1..actualQty`, así la primera etiqueta impresa es la primera botella activa. |
| Impresión y control | `GET .../codes.csv`, `GET .../qr.pdf` | El CSV excluye unidades anuladas por defecto (`?includeVoided=1` las incluye para control de destrucción) y lleva columnas `serial,code,url,state`. El PDF de etiquetas excluye anuladas, ordena por serial y numera cada etiqueta `#serial · código`. Página fuera de rango → 404; `page/per` inválidos → 400. |
| Corrección e invalidación | `PATCH /api/harvest-lots/:id`, `POST .../documents/:id/revoke`, `POST .../analyses/:id/revoke`, `POST /api/invitations/:token/revoke` | Cosechas corrigen kg/fecha/brix (finca y cepa son identidad inmutable). Documentos y análisis se invalidan con motivo sin borrar el archivo ni el hash: la evidencia queda. Invitaciones se revocan individualmente sin revocar todo el evento. |

Los lotes cerrados antes de la corrección Merkle no se reescriben silenciosamente: si una raíz histórica fue calculada con la convención antigua, la recomputación actual devuelve negativo en vez de mutar el compromiso. Los lotes cerrados con esta versión usan la convención G1/RFC 6962 desde el cierre.

## Recepción del contrato de G1

No pedir claves privadas. Pedir ID público de contrato Testnet, ABI exacta, dirección pública de bodega autorizada y hash de una transacción **exitosa** para el snapshot y la raíz que se quieren contrastar. Una transacción cualquiera no sirve. Confirmar que la ABI mantiene los argumentos `register_batch(batch_id, data_hash, merkle_root, winery)` y el resultado de `get_batch` del scaffold. Con otra ABI hay que adaptar el cliente; un lote sin seriales no tiene una raíz de 32 bytes para esta firma.

Desde `backend/`, con Node 24, después de `npm ci && npm run build`, guardar la respuesta JSON de la ficha pública (con `payload` y `dataHash`) como `snapshot.json`. Cuando G1 tenga el contrato desplegado y la cuenta pública de la bodega exista en Testnet, se puede preparar el **sobre sin firmar**:

```text
node dist/cli/prepare-testnet.js snapshot.json <contrato-C> <bodega-G> <raiz-merkle-hex>
```

Este paso solo lee la secuencia de la cuenta y simula `register_batch` contra el contrato indicado. El resultado incluye el XDR, comisión propuesta y vencimiento de tres minutos. No paga tasas, no firma, no presenta la transacción ni cambia el estado del lote. Las reglas de autorización, patrocinio y envío deben acordarse con G1. No reutilizar un XDR vencido.

Después de que el equipo autorizado haya enviado la transacción, el comprobante se verifica con:

```text
node dist/cli/check-testnet.js snapshot.json <contrato-C> <bodega-G> <raiz-merkle-hex> <tx-hash-hex>
```

El comprobador:

1. Recalcula la huella y el ID; consulta exclusivamente el RPC oficial de Testnet y comprueba la passphrase.
2. Exige una transacción exitosa cuyo sobre tenga el hash solicitado. Si hay fee-bump, inspecciona la invocación interna, no confunde el patrocinador con la bodega.
3. Contrasta contrato, nombre de función y los cuatro argumentos con los valores esperados.
4. Simula una **lectura** de `get_batch` y contrasta ID, bodega, huella, raíz y estado actual. Devuelve los dos ledgers y el enlace de la transacción solo si todo coincide. No firma ni envía operaciones. Un RPC fuera de su ventana de retención puede no devolver un comprobante antiguo; eso no es prueba de fraude.

Los tests del comprobador CLI usan XDR sintético; el contrato `batch_registry` ya cuenta con despliegues verificados en Testnet (ver [contracts/DEPLOYMENTS.md](../contracts/DEPLOYMENTS.md)). El comprobador no evalúa la reputación de una bodega, la legitimidad de un certificado ni el contenido físico de una botella.

## Integración G1 / Stellar Testnet (escritura automática del piloto y lectura)

En modo `VINOTRACK_APP=1`, el backend integra el contrato `batch_registry` de Stellar Testnet en dos capas complementarias: **escritura automática en segundo plano** (modelo piloto con custodia en servidor) y **verificación de lectura** (`g1_receipt` / `/receipt`).

### Escritura automática on-chain (piloto Testnet)

La escritura automática se activa cuando están configuradas tanto `STELLAR_G1_CONTRACT_ID` como `PILOT_ADMIN_SECRET`. La instancia activa del piloto es `CAW7MWDZBSQG2FPVDWVENMLNYBI4RZHUPATOSCJ7OEFSENCTYC3YV6VT` (mismo WASM auditado que el contrato del smoke test; ver [contracts/DEPLOYMENTS.md](../contracts/DEPLOYMENTS.md)).

- **Modelo de custodia del piloto**: el servidor genera y custodia las cuentas Stellar en la tabla `stellar_wallet` (`backend/src/services/wallet.ts`). Cada bodega recibe automáticamente su wallet en el alta (`POST /api/wineries`, visible en `winery.stellarAccount`) y cada actor del catálogo recibe la suya al crearse (`POST /api/actors`, visible en `actor.stellarAccount`). Las claves nunca se rotan una vez generadas. Los secrets se almacenan cifrados con **AES-256-GCM** bajo la clave maestra `VINOTRACK_WALLET_KEY` (32 bytes en hex, 64 caracteres; obligatoria con `NODE_ENV=production`). **Límite de seguridad:** quien tenga acceso a la base SQLite y a `VINOTRACK_WALLET_KEY` controla todas las cuentas custodiadas; es un modelo aceptable para el piloto en Testnet, **no** para mainnet con valor real (que requiere custodia en cliente o KMS/HSM).
- **Autofondeo por Friendbot**: las cuentas nuevas se fondean en segundo plano contra `https://friendbot.stellar.org` sin bloquear el alta. Friendbot existe **solo en Testnet**; en mainnet un tercero o patrocinador debe fondear las cuentas con XLM real.
- **Operaciones encoladas automáticamente** (`backend/src/services/chain.ts`, `provision.ts`):
  - `register_actor`: al dar de alta una bodega (rol `Winery=1`) o un actor del catálogo (`Farm=2`, `Supplier=3`, `Lab=4`, `Auditor=5`, `Importer=6`); requiere firma dual admin + actor.
  - `register_batch`: al publicar un lote cerrado (`POST /api/bottling-lots/:id/publish`), firmado por la wallet de la bodega. Incluye **backfill** de los eventos preexistentes del lote, encolados inmediatamente detrás de `register_batch` en orden FIFO por cuenta fuente.
  - `add_event`: al registrar un evento de trazabilidad en un lote publicado (`POST /api/events`), firmado por la bodega. El vocabulario mapea `harvest=1`, `elaboration=2`, `aging=3`, `analysis=4`, `bottling=5`, `export=6`, `import=7`, `cert=8` y `note=9` (`Correction`). Ni `recall` ni `note` son kinds literales del contrato: `note` va como `Correction(9)` y el retiro va por `recall_batch`.
  - `set_unit_state`: al cambiar realmente el estado de una botella en `POST /api/v/:code/scan` (p. ej. `active → scanned` o `→ suspicious`; los reescaneos sin cambio de estado no generan tx). La firma el **admin piloto** actuando como operador global.
  - `attest`: al acusar una invitación de tercero (`POST /api/invitations/:token/acknowledge`), firmado por la wallet custodiada del actor invitado.
  - `recall_batch`: al retirar un lote (`POST /api/bottling-lots/:id/recall`), firmado por la wallet de la bodega.
- **Cola persistente `chain_write` y semántica asíncrona**: cada escritura nace en `chain_write` dentro de la **misma transacción SQLite** que la operación de negocio (con deduplicación por `(kind, ref_id)`) y sobrevive reinicios del proceso. El worker procesa filas vencidas con verificación de idempotencia post-crash (`alreadyEffective`), reintentos y backoff escalonado (20 s, 40 s, 90 s, 3 min, 10 min, 30 min, 60 min — las carreras de orden se resuelven en segundos, los fallos persistentes espacian) hasta un **máximo de 8 intentos** antes de marcar `failed`. Todas las escrituras son **asíncronas**: la verdad operativa es la base SQLite local hasta que la fila alcanza el estado `confirmed`.
- **Estados visibles en la API**:
  - Campo `chain` en respuestas de lotes (`publicLot`, p. ej. `GET /api/bottling-lots/:id`, `POST .../publish`, `POST .../recall`): `{status, txHash, ledger, explorer}` o `null` si el pipeline no encoló `register_batch` para ese lote.
  - Campo booleano `chainWrites` en `GET /api/mode` (junto a `mode` y `g1Configured`).
- **Límites operativos del piloto**:
  - **Un solo proceso**: la serialización por cuenta fuente (`inflightBySource`) vive en memoria para evitar colisiones de número de secuencia; no ejecutar múltiples réplicas.
  - **Latencia**: cada transacción confirma en ~5–10 s en Testnet.
  - **Throughput de escaneos**: cada transición de botella se envía como una transacción individual firmada por la cuenta del admin piloto (~1 tx cada 5 s como cota práctica por cuenta). En lotes grandes con escaneos masivos simultáneos, las transiciones se acumulan y drenan progresivamente en la cola `chain_write`.

### Verificación de lectura y handoff (`g1_receipt` / `/receipt`)

Además del pipeline de escritura, la lógica de comprobación (`expectedBatch` + `readTestnetReceipt` en `backend/src/services/testnet-receipt.ts`) permanece expuesta en la API para contrastar comprobantes contra el estado actual del contrato. El contrato es uno por instalación; la **identidad de cada bodega se resuelve de su propio perfil** (la wallet custodiada o la cuenta pública declarada) — una bodega solo puede producir evidencia válida para su propia cuenta, nunca para la de otra:

| Variable | Contenido |
|---|---|
| `STELLAR_G1_CONTRACT_ID` | ID del contrato Soroban de Testnet (`C…`) — requerido para lectura G1 y escritura automática |
| `PILOT_ADMIN_SECRET` | Secret (`S…`) del admin piloto de Testnet — habilita el worker de escritura automática (`register_actor` y `set_unit_state`); jamás usar una clave con fondos reales |
| `VINOTRACK_WALLET_KEY` | Clave maestra de 32 bytes en hex (64 chars) para cifrar `stellar_wallet.secret_enc` con AES-256-GCM (obligatoria en producción) |
| `STELLAR_RPC_URL` | Endpoint Soroban RPC (opcional; por defecto `https://soroban-testnet.stellar.org`) |
| cuenta pública de bodega | `stellarAccount` generada en el alta (o editada vía `PATCH /api/winery`, validada como Ed25519) — identidad on-chain del tenant |
| `STELLAR_G1_WINERY_ID` + `STELLAR_G1_WINERY_PUBLIC_KEY` | **override de piloto** opcional (legado): fija la identidad de lectura de UN tenant para pruebas sin editar perfiles. Si el par no coincide con ese tenant, la resolución falla cerrada (sin evidencia), nunca cae en silencio a otra identidad |

Importante: el `batchId` del handoff, del worker y del contrato es **SHA-256 de la cuenta Stellar de la bodega y el id de lote** (`batchIdHash` en `services/hash.ts`), NO la hoja Merkle domain-separated de las unidades. Son dos digests distintos por diseño: uno identifica el lote ante el contrato, el otro compromete cada botella en el árbol. El namespace por cuenta es necesario porque el id de lote es un contador local de cada bodega (`L-2026-0001`): sin él, dos bodegas con la misma numeración colisionarían en el keyspace global del contrato.

- `POST /api/bottling-lots/:id/receipt {txHash}` (dueño, lote cerrado+publicado+serializado+no retirado): relee la transacción y el `get_batch` **actual** contra `https://soroban-testnet.stellar.org` (timeout 10 s, sin URL arbitraria) y guarda la evidencia en `g1_receipt`. Una tx distinta para el mismo lote → 409; nunca sobrescribe.
- `GET /api/l/:id/receipt` (público, rate-limit `RATE_LIMIT_RECEIPT`): `unregistered` / `unavailable` / `matches` — la lectura es **fresca en cada llamada**; config desviada, lote retirado o RPC caído nunca devuelven positivo. `/api/l/:id` y `/api/v/:code` solo agregan el booleano `hasReceipt` para no gastar lecturas RPC.
- En el panel: descarga de `{payload,dataHash}` (snapshot) y del handoff `register_batch` sin firmar; con G1 configurado, registro de un `txHash` existente y seguimiento del estado `chain` del lote. Las fichas públicas muestran "Verificar en Stellar Testnet" cuando hay evidencia, y el cliente **recomputa la huella del payload mostrado** antes de pintar verde.
- **Limitación de perfil:** un solo contrato por instalación (no multi-contrato), con identidad multi-tenant por bodega. `POST /api/bottling-lots/:id/anchor` sigue devolviendo 503 honesto porque el anclaje automático corre de forma asíncrona al publicar el lote, no mediante un endpoint síncrono de firma bajo demanda.

## Publicación

El `Dockerfile` construye web y API en etapas separadas. La imagen final corre como usuario `node`, con misma procedencia para SPA y `/api`, y SQLite en `/data`. Un solo proceso escritor y **volumen persistente**; no usar un filesystem efímero o múltiples réplicas desconectadas. Las variables de registro y acceso van en secretos del entorno, nunca en `VITE_*`. El proxy de la plataforma termina TLS y publica el dominio configurado en `PUBLIC_BASE_URL`; solo el proxy debe llegar al puerto privado de la API.

### Despliegue en Railway (paso a paso)

1. **Crear el servicio** desde el repo (Railway detecta el `Dockerfile` raíz automáticamente). No hace falta `railway.toml`.
2. **Volumen persistente**: agregar un Volume montado en `/data`. Sin volumen, SQLite vive en el filesystem efímero del contenedor y **cada redeploy borra bodegas, lotes y seriales**. Los volúmenes de Railway se montan con dueño root (limitación de plataforma, no configurable): el `docker-entrypoint.sh` arranca como root solo para ceder `/data` al usuario `node` y baja privilegios antes de levantar la app — no hace falta `RAILWAY_RUN_UID` ni configuración extra.
3. **Variables de entorno** (en la pestaña Variables del servicio):

   | Variable | Valor | Para qué |
   |---|---|---|
   | `VINOTRACK_APP` | `1` | Habilita la API multi-tenant (ya fijada en el `Dockerfile`, mantenerla explícita). |
   | `PUBLIC_BASE_URL` | `https://<tu-dominio>.up.railway.app` (o el dominio propio, con https) | Obligatoria: sin https el proceso no arranca con `HOST=0.0.0.0`. También firma la cookie `Secure`, valida el origen de las escrituras y es el dominio que va impreso en los QR. |
   | `REGISTRATION_KEY` | `<secreto-largo-aleatorio-32+>` | Exigida para dar de alta bodegas. Sin ella el registro queda deshabilitado — que es el estado correcto cuando ya no se incorporan bodegas. |
   | `DATABASE_PATH` | `/data/vinotrack-app.db` | Ruta de la base SQLite dentro del volumen persistente montado en `/data` (la imagen trae `/data/vinotrack.db` por defecto; fijar `/data/vinotrack-app.db` para mantener consistencia con el modo app). |
   | `STELLAR_G1_CONTRACT_ID` | `CAW7MWDZBSQG2FPVDWVENMLNYBI4RZHUPATOSCJ7OEFSENCTYC3YV6VT` | ID del contrato piloto `batch_registry` en Stellar Testnet. |
   | `PILOT_ADMIN_SECRET` | `<S…-secret-admin-piloto-testnet>` | Clave secreta de Testnet del admin piloto (`GDDQMHU…`). Habilita el worker de escritura automática (`register_actor` y `set_unit_state`). Nunca commitear ni usar una clave con fondos reales. |
   | `VINOTRACK_WALLET_KEY` | `<64-hex-32-bytes>` | Clave maestra AES-256-GCM para cifrar las wallets custodiadas en SQLite. Obligatoria en producción; generarla con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |

   `PORT` la inyecta Railway y la app la respeta; `HOST=0.0.0.0`, `TRUST_PROXY_HOPS=1`, `VINOTRACK_APP=1` y `WEB_DIST=/app/web` ya vienen en la imagen. `TRUST_PROXY_HOPS=1` hace que los rate limits por IP usen la IP real del cliente que el edge escribe en `X-Forwarded-For` — sin eso todo el tráfico compartiría el bucket del proxy. Opcionalmente se puede sobreescribir `STELLAR_RPC_URL` (por defecto `https://soroban-testnet.stellar.org`).
4. **Dominio**: en Settings → Networking generar el dominio público (o conectar uno propio) y copiar ese valor exacto en `PUBLIC_BASE_URL`. Redeploy tras cambiarla.
5. **Alta de la primera bodega**: entrar a `https://<dominio>/bodega`, registrarse con email, contraseña y la `REGISTRATION_KEY`. El primer operador de cada bodega es `admin` y desde ahí crea operadores (rol `operator`). La bodega recibe automáticamente su wallet Testnet (`winery.stellarAccount`) y se encola su alta on-chain. La sesión es una cookie `vt_session` HttpOnly `SameSite=Strict` `Secure` de 8 h — no hay nada más que configurar para los inicios de sesión.
6. **Cerrar el registro** cuando no se incorporen más bodegas: borrar `REGISTRATION_KEY` (o dejarla sin publicar); el endpoint responde "registro deshabilitado".

Verificación posterior al deploy: `/health` responde `{"ok":true}`; `/api/mode` responde `{"mode":"app","g1Configured":true,"chainWrites":true}` cuando las variables de Testnet están cargadas; registrar una bodega (verificar `winery.stellarAccount`) y cerrar sesión/reingresar; publicar un lote y comprobar el campo `chain`; abrir la ficha pública de una botella desde un teléfono sin Wi-Fi de desarrollo.

No apuntar QRs impresos a `localhost`. Antes de distribuirlos, comprobar en un teléfono sin Wi-Fi de desarrollo que la URL HTTPS abre la ficha sin sesión y corresponde al lote correcto. Ensayar reinicio con el mismo volumen, probar ingreso y cierre de sesión y mantener una copia de seguridad fuera del volumen. Build local, pipeline definido y despliegue público son tres hitos distintos.
