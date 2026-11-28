# G2 y G3: cómo aceptar una entrega

La identidad del producto es el [Herbario de cepas](../DESIGN.md). **Publicar una ficha es una operación de VinoTrack, no una transacción de Stellar.** Los recorridos de presentación no deben ocultar esa diferencia.

## Evidencia que debe poder reproducir otra persona

| Superficie | Prueba decisiva | No es equivalente |
|---|---|---|
| Panel | Dos bodegas operan sobre una misma instalación; ninguna puede leer o modificar los borradores ni usar los insumos privados de la otra. | Ocultar un enlace en React. |
| Procedencia | Partir de una finca, una entrega y un vino. La composición del lote y su etiqueta proceden de esos registros y del SKU elegido. | Mostrar la misma cronología ficticia para todos los vinos. |
| Cierre | Repetir el cierre no duplica unidades ni cambia el snapshot. Cambiar después la cantidad no da lugar a un segundo cierre válido. | Que el botón esté deshabilitado. |
| Etiqueta y QR | Abrir la ficha sin cuenta. Consultar ingredientes/alérgenos no debe registrar un escaneo ni llamar a terceros. | Activos estáticos o una muestra de QR no escaneable. |
| Unidad | Identificar código activo, sobrante anulado y lote retirado. La prueba del código lleva a la raíz esperada, pero no prueba la autenticidad física de la botella. | Un mensaje verde por existir un código en SQLite. |
| Evidencia externa | Una confirmación local describe **quién declaró qué**. Una firma de un proveedor en Testnet requiere la transacción real correspondiente. | Un clic sobre una invitación. |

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

Los tests de este comprobador usan XDR sintético. **No hay evidencia de integración en vivo** hasta obtener un resultado con la entrega real de G1. No se comprueba la reputación de una bodega, la legitimidad de un certificado ni el contenido físico de una botella.

## Evidencia G1 desde la aplicación (solo lectura)

La misma lógica del comprobador (`expectedBatch` + `readTestnetReceipt` en `backend/src/services/testnet-receipt.ts`) está expuesta en la API. El contrato es uno por instalación; la **identidad de cada bodega se resuelve de su propio perfil** — una bodega solo puede producir evidencia válida para la cuenta que ella misma declaró, nunca para la de otra:

| Variable | Contenido |
|---|---|
| `STELLAR_G1_CONTRACT_ID` | ID del contrato Soroban de Testnet (`C…`) — sin esta variable no hay superficie G1 |
| cuenta pública de bodega | `stellarAccount` en `PATCH /api/winery` (validada como Ed25519) — es la identidad on-chain del tenant |
| `STELLAR_G1_WINERY_ID` + `STELLAR_G1_WINERY_PUBLIC_KEY` | **override de piloto** opcional: fija la identidad de UN tenant para pruebas sin editar perfiles. Si el par no coincide con ese tenant, la resolución falla cerrada (sin evidencia), nunca cae en silencio a otra identidad |

Importante: el `batchId` del handoff y del contrato es **SHA-256 simple del id de lote** (`batchIdHash` en `services/hash.ts`), NO la hoja Merkle domain-separated de las unidades. Son dos digests distintos por diseño: uno identifica el lote ante el contrato, el otro compromete cada botella en el árbol.

- `POST /api/bottling-lots/:id/receipt {txHash}` (dueño, lote cerrado+publicado+serializado+no retirado): relee la transacción y el `get_batch` **actual** contra `https://soroban-testnet.stellar.org` (timeout 10 s, sin URL arbitraria) y guarda la evidencia en `g1_receipt`. Una tx distinta para el mismo lote → 409; nunca sobrescribe.
- `GET /api/l/:id/receipt` (público, rate-limit `RATE_LIMIT_RECEIPT`): `unregistered` / `unavailable` / `matches` — la lectura es **fresca en cada llamada**; config desvíada, lote retirado o RPC caído nunca devuelven positivo. `/api/l/:id` y `/api/v/:code` solo agregan el booleano `hasReceipt` para no gastar lecturas RPC.
- En el panel: descarga de `{payload,dataHash}` (snapshot) y del handoff `register_batch` sin firmar; con G1 configurado, campo para registrar un `txHash` existente. Las fichas públicas muestran "Verificar en Stellar Testnet" solo cuando hay evidencia, y el cliente **recomputa la huella del payload mostrado** antes de pintar verde.
- **Limitación de perfil:** un solo contrato por instalación (no multi-contrato), pero la identidad es multi-tenant por perfil de bodega. No hay firma, envío, patrocinio ni llamadas a otros ambientes; `/anchor` sigue en 503 honesto.

## Publicación

El `Dockerfile` construye web y API en etapas separadas. La imagen final corre como usuario `node`, con misma procedencia para SPA y `/api`, y SQLite en `/data`. Un solo proceso escritor y **volumen persistente**; no usar un filesystem efímero o múltiples réplicas desconectadas. Las variables de registro y acceso van en secretos del entorno, nunca en `VITE_*`. El proxy de la plataforma termina TLS y publica el dominio configurado en `PUBLIC_BASE_URL`; solo el proxy debe llegar al puerto privado de la API.

### Despliegue en Railway (paso a paso)

1. **Crear el servicio** desde el repo (Railway detecta el `Dockerfile` raíz automáticamente). No hace falta `railway.toml`.
2. **Volumen persistente**: agregar un Volume montado en `/data`. Sin volumen, SQLite vive en el filesystem efímero del contenedor y **cada redeploy borra bodegas, lotes y seriales**.
3. **Variables de entorno** (en la pestaña Variables del servicio):

   | Variable | Valor | Para qué |
   |---|---|---|
   | `PUBLIC_BASE_URL` | `https://<tu-dominio>.up.railway.app` (o el dominio propio, con https) | Obligatoria: sin https el proceso no arranca con `HOST=0.0.0.0`. También firma la cookie `Secure`, valida el origen de las escrituras y es el dominio que va impreso en los QR. |
   | `REGISTRATION_KEY` | secreto largo aleatorio (32+ caracteres) | Exigida para dar de alta la primera bodega. Sin ella el registro queda deshabilitado — que es el estado correcto cuando ya no se incorporan bodegas. |

   `PORT` la inyecta Railway y la app la respeta; `HOST`, `TRUST_PROXY_HOPS=1`, `DATABASE_PATH` y `WEB_DIST` ya vienen en la imagen. `TRUST_PROXY_HOPS=1` hace que los rate limits por IP usen la IP real del cliente que el edge escribe en `X-Forwarded-For` — sin eso todo el tráfico compartiría el bucket del proxy.
4. **Dominio**: en Settings → Networking generar el dominio público (o conectar uno propio) y copiar ese valor exacto en `PUBLIC_BASE_URL`. Redeploy tras cambiarla.
5. **Alta de la primera bodega**: entrar a `https://<dominio>/bodega`, registrarse con email, contraseña y la `REGISTRATION_KEY`. El primer operador de cada bodega es `admin` y desde ahí crea operadores (rol `operator`). La sesión es una cookie `vt_session` HttpOnly `SameSite=Strict` `Secure` de 8 h — no hay nada más que configurar para los inicios de sesión.
6. **Cerrar el registro** cuando no se incorporen más bodegas: borrar `REGISTRATION_KEY` (o dejarla sin publicar); el endpoint responde "registro deshabilitado".

Verificación posterior al deploy: `/health` responde `{"ok":true}`; `/api/mode` responde `{"mode":"app"}`; registrar una bodega y cerrar sesión/reingresar; abrir la ficha pública de una botella desde un teléfono sin Wi-Fi de desarrollo.

No apuntar QRs impresos a `localhost`. Antes de distribuirlos, comprobar en un teléfono sin Wi-Fi de desarrollo que la URL HTTPS abre la ficha sin sesión y corresponde al lote correcto. Ensayar reinicio con el mismo volumen, probar ingreso y cierre de sesión y mantener una copia de seguridad fuera del volumen. Build local, pipeline definido y despliegue público son tres hitos distintos.
