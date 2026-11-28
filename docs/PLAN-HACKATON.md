# VinoTrack: del lote al QR verificable

**Decisión propuesta:** demostrar un lote de vino, no una plataforma completa. Una operadora cierra el lote, la bodega firma el registro en Stellar Testnet y otra persona escanea el QR desde su celular, sin wallet. La prueba decisiva: si cambia un dato cubierto por la firma, la ficha deja de mostrar coincidencia.

[Dirección elegida: Herbario de cepas](direcciones/index.html#herbario-qr) · [Matriz de aceptación y pruebas](PRUEBAS-HACKATON.md) · [Vector de interoperabilidad](vector-lote-v1.json)

Esta es una propuesta local de recorte sobre [`spec técnica.md`](../spec%20técnica.md), [las tareas](TASKS.md) y [la arquitectura](ARCHITECTURE.md), revisadas en `5e93d0b`. **Sebastián toma G2 (backend/API) y G3 (frontend).** De punta a punta es responsable de los datos, la integración TypeScript con Stellar, las pantallas y las pruebas del recorrido. **G1 es otro frente:** implementa y prueba el contrato Rust y entrega su despliegue. La siguiente propuesta no cambia la spec ni compromete a G1 hasta acordar la interfaz.

## Qué entra en la primera demo

| Prioridad | Resultado que debe poder ver el jurado | Qué no estamos prometiendo |
|---|---|---|
| P0 · Bodega | Con sesión de operadora y un SKU de ejemplo precargado: crear lote de embotellado, revisar, cerrar una vez, anclar, abrir o descargar su QR. | No hacen falta altas de toda la cadena ni un ERP. |
| P0 · Consumidor | Escanear `/l/L-2026-0412`, leer lote, procedencia declarada y etiqueta electrónica sin cuenta. Verificar el contenido y abrir la transacción de Testnet. | Un hash prueba integridad desde el registro; no prueba que el vino dentro de la botella sea auténtico ni certifica el origen o el cumplimiento legal. |
| P1 · Tercero | Si P0 ya pasó con red real: una finca invitada firma un evento; el público distingue declaración de la bodega de confirmación del proveedor. | No etiquetar a un proveedor como laboratorio o auditor ni subir el nivel por un clic sin firma. |
| P2 · Ampliación | Seriales por botella, activación/anulación, prueba Merkle por unidad; después revocaciones/retiros, PDFs VI-1, alertas de clones, idiomas adicionales. | Nada de esto bloquea el QR por lote. Nunca dibujar un botón que simule estas garantías en la demo real. |

**Dirección elegida: 4, Herbario de cepas, en todas las superficies.** La galería conserva las cinco propuestas para consulta; no es la aplicación. La ficha del consumidor toma la forma de una lámina ampelográfica ampliable, con identificación del ejemplar, etiqueta y procedencia de los datos. El panel toma la forma de un cuaderno de campo: filas legibles, estado del lote y una siguiente acción explícita. Formularios, errores y alérgenos se leen en tipografía regular, nunca manuscrita. La textura y el color son material de la página, no indicios de certificación. Las ilustraciones históricas representan la variedad, no una fotografía ni un análisis del lote de ejemplo.

**Corte local antes de G1:** crear, cerrar y publicar la ficha de un lote ficticio no debe requerir claves ni red Stellar. En este modo la comparación de huellas se hace contra el snapshot local, no contra un tercero independiente. «Publicar ficha local» no equivale a «Anclar»; `published` no equivale a `anchored`. Las pruebas y el entregable de Testnet siguen siendo un hito separado. Los datos de etiqueta requieren revisión de la bodega antes de cualquier uso comercial.

## Stack y límites

| Dueño | Decisión | Límite que simplifica las pruebas |
|---|---|---|
| G1 | Rust + Soroban; partir de `soroban-sdk` 22 ya declarado. Construir WASM y comprobar compatibilidad de SDK, CLI y protocolo Testnet antes de congelar versiones. | El contrato conoce direcciones, roles y hashes; no nombres comerciales, PDFs ni información nutricional. |
| G2 | Node LTS compatible con las dependencias nativas, TypeScript estricto, Express 4, Zod, SQLite. Sin migrar a Nest, Postgres ni S3 en P0. | Adaptador HTTP → caso de uso → repositorio SQLite y puerto de cadena. Solo el adaptador RPC usa `stellar-sdk`. Una instancia de API con disco persistente; no SQLite efímero en funciones serverless. |
| G3 | React 18 + Vite + React Router + TypeScript; CSS y variables de la dirección elegida. No sumar Next, Redux ni una librería por pantalla. | `pages` arma pantallas, `features/lots` concentra formulario y estados, `lib/api` traduce HTTP a datos/errores tipados. Ficha pública sin wallet, fuentes remotas ni monitoreo de terceros. |
| Equipo | Git registra versiones de Node/Rust/CLI y lockfiles al montar el entorno. Vitest + Supertest, `soroban-sdk/testutils`, Playwright. | Mismo origen en producción: SPA para `/l/*`, `/v/*` y panel; `/api/*` siempre va al backend. En desarrollo Vite replica la separación. |

Aplicación concreta de SOLID: introducir **un** puerto `Registry` para las dos dependencias distintas que realmente necesitamos: RPC y un doble controlable en pruebas. Separar el cálculo del hash (puro) de la firma y del almacenamiento. No diseñar microservicios ni interfaces por cada tabla.

## Qué pedirle a G1 y qué entrega Sebastián

**Pedir a G1:** ABI versionada (o bindings), errores tipados y reglas de autorización antes de integrar; luego red/passphrase, ID público del contrato, dirección de bodega de demo autorizada y una transacción de referencia. No pedir semillas. El backend necesita saber qué firma la bodega y qué paga el sponsor: pagar la comisión no autoriza el registro.

**Propuesta para discutir con G1.** Conservar `register_actor`, `register_batch` y `get_batch`. Solo la autoridad de alta concede el rol bodega. `register_batch` exige la autorización de la bodega registrada, rechaza un ID existente y persiste `{winery, data_hash, merkle_root, state, anchored_at}`. `get_batch` es público y distingue «no existe» de error de red. Para el QR por lote proponemos `merkle_root: Option<BytesN<32>>` (`None`): **cambia la firma del scaffold**. G1 decide ese cambio con G2 antes de generar bindings. Si G1 conserva la raíz obligatoria, G2 puede generar y persistir códigos activos y calcular su raíz real al cierre; revisar el costo de ese recorte antes de H2. Nunca inventar una raíz ni afirmar verificación por botella en el modo por lote.

**Datos que firman las tres capas.** Usar [el vector v1](vector-lote-v1.json) como ejemplo congelado, con valores de nutrición simulados. `batchId = SHA-256(UTF-8(lot))`; para v1 el número de lote es único en todo el registro, no un correlativo local por bodega. Formato visible `L-AAAA-NNNN`, asignado en transacción con restricción única. JSON público versionado: solo el objeto `payload` entra en `dataHash`, ni su envoltorio, ni los estados de RPC, ni la URL del explorador. Claves ASCII permitidas por el esquema, orden ordinal recursivo (no `localeCompare`), texto UTF-8 NFC, arrays preservan orden, sin espacios/BOM/salto final, enteros seguros en unidades explícitas, sin floats ni valores indefinidos. El contrato recibe los 32 bytes, no 64 bytes ASCII de hex. G2 congela ese snapshot al cerrar; G3 rehashea los datos que muestra, no confía solo en una bandera `verified`. Lo traducido o agregado después se distingue del original firmado.

**API propuesta, no implementada.** Prefijo `/api` sobre las rutas de la spec. Mutaciones privadas con sesión y autorización por bodega; nada que firme desde el navegador con una clave de servicio. Fijar en OpenAPI DTOs, ejemplos y errores `{code, message}` antes de implementar.

| Acción / interfaz | Resultado esperado |
|---|---|
| `GET /api/bottling-lots` y consulta de catálogo para el formulario | Lista paginable (vacía es `200`), SKU y vino origen precargados. El listado no existe en el scaffold. |
| `POST /api/bottling-lots` → `GET /api/bottling-lots/:id` | `201 {id,state:"draft"}`; validar origen, composición y cantidades; detalle `200` con la próxima acción permitida. |
| `POST .../:id/close` con cantidad real | Congelar snapshot y hash en transacción. `200 closed`; petición idéntica repetida no duplica nada; cierre incompatible `409`. Sin edición del snapshot. |
| `POST .../:id/anchor` y `GET .../:id` | Trabajo idempotente por lote + hash. Responder `202` si en curso, no «anclado». Persistir referencia de tx, consultar estado/reconciliar antes de reintentar. `anchored` solo tras confirmación y lectura coincidente. Exponer conflictos y fallos reintentables por separado. |
| `GET .../:id/qr` y página `/l/:lot` | PNG que codifica URL pública HTTPS, **no** JSON ni `localhost`. `/l/:lot` sirve HTML incluso por acceso directo; la web lee `GET /api/l/:lot` para el payload público. Borrador/no publicado no se expone. |
| `GET /api/l/:lot/verify` (nueva, para el modo sin seriales) | Leer en RPC el `batchId` del registro Testnet configurado; devolver `dataHash` registrado, red, ID de contrato, tx y estado, o indisponibilidad explícita. G3 compara contra el payload y genera el enlace desde red + hash de tx válidos. |

**Estados de UI.** Lote: `draft → closed → anchored` en P0 (paso operativo `bottling` se reserva para serialización); el intento de anclaje tiene su propio estado `pending / failed / confirmed`. En consumidor: «Sin verificar» al cargar, «Datos coinciden con el registro de Testnet», «Los datos no coinciden», «No se pudo consultar Stellar; reintentar». Una indisponibilidad no es fraude. Nada de tracking al cargar la etiqueta: no llamar a `/scan` desde esa página en P0.

## Trabajo propio de G2 que destraba G3

1. **Persistencia.** Separar creación de la app y arranque del servidor para inyectar una DB de prueba. Versionar migraciones y seed de demo. Agregar snapshot público inmutable al cerrar y registro de intentos de anclaje con unicidad por lote + hash. Guardar el intento antes del envío; tras timeout consultar la tx o el registro. No mantener una transacción SQLite abierta mientras se espera al RPC.
2. **HTTP y sesiones.** Montar `/api`, validar entradas con Zod, autorizar cada mutación contra la bodega de la sesión y responder con DTOs que excluyan datos internos. Mantener misma procedencia, cookie `HttpOnly`, `Secure` en HTTPS, protección CSRF en mutaciones. Precargar una operadora de demo sin exponer credenciales en la SPA.
3. **Adaptador Stellar.** Encapsular lectura, construcción/simulación, autorización, envío y consulta. En P0 la clave de bodega autoriza y el sponsor paga según el acuerdo con G1; solo en servidor, nunca en variables `VITE_*`, DB sin cifrar, fixtures ni trazas. Fallar al arrancar si la red configurada para esta demo no es Testnet. El doble local no publica tx ni enlaces como si fueran reales.
4. **Primera integración.** Conectar la ficha pública a Express + SQLite antes de que llegue G1. Con el adaptador de prueba, ejercitar pendiente, confirmado, discrepancia y error. Cuando llegue el contrato, reemplazar solo el adaptador, no los endpoints ni las pantallas.

## Orden de trabajo y puntos de corte

| Hito | Sebastián · G2 + G3 | Dependencia externa · G1 | Puerta para avanzar |
|---|---|---|---|
| H0 · Acordar | Elegir dirección; fijar `/api`, esquema del snapshot, sesión de demo, DTOs/errores y vector. Pin de Node y lockfiles tras build. | Acordar ABI, representación de raíz ausente, auth y comportamiento ante duplicados. | Node + navegador reproducen el vector. G2/G3 tienen fixture y pueden avanzar aunque G1 todavía no despliegue. |
| H1 · Primero lectura | G2: migraciones, seed, listado y lectura pública. G3: ficha `/l/:lot`, etiqueta y estados sin wallet. | G1 desarrolla y prueba el contrato en paralelo; nada suyo bloquea esta lectura local. | La misma ficha muestra el seed desde la API real y maneja un lote inexistente. |
| H2 · Cerrar el circuito | G2: alta, cierre, QR, reintentos y doble de `Registry`. G3: lista → alta → cerrar → anclar → QR y recuperación. | Obtener bindings o ABI estable para completar el adaptador real en paralelo. | E2E con Express + SQLite reales, incluida recarga y fallo RPC. No se cuenta como Testnet. |
| H3 · Red real | Conectar adaptador TS a Testnet, configurar custodia, desplegar API/SPA en HTTPS con DB persistente y probar desde celular. | Recibir contrato desplegado por G1, cuenta pública autorizada y tx de referencia comprobable. | Con aprobación de demo: escanear un QR recién emitido, comprobar hash y tx. Evidencia sin secretos. |
| H4 · Extender o congelar | Si H3 pasó: invitación de un uso ligada a evento/actor, portal de firma y envío de tx firmada. | Recibir `add_event` y `attest` operativos con roles y errores documentados. | Solo el proveedor autorizado confirma su evento. Si no llega G1 o falta tiempo, entregar P0 sin este botón. |

**Riesgos que conviene resolver temprano:** no hay deploy confirmado ni tests de negocio del contrato en el punto de partida. Probar Testnet en H0 con lectura de red, no descubrir incompatibilidades al final. Para H4, ajustar el wrapper Freighter v3 (`requestAccess`/`getAddress`, `isConnected` y `signedTxXdr` en objetos) y verificar rechazo de firma. Si la red falla el día de la demo: mostrar última evidencia de Testnet como **registro previo**, nunca como verificación en vivo. Revisar con una bodega ingredientes, alérgenos, unidades y textos antes de publicar como etiqueta real.

**Forma de trabajo:** criterio y fixture primero (SDD); primer test rojo del comportamiento → implementación mínima → refactor (TDD); integrar por recorrido, no por cantidad de pantallas. Un hito termina cuando alguien distinto al autor reproduce el resultado de la [matriz](PRUEBAS-HACKATON.md). Las tareas originales no se marcan completas por tener un mockup.
