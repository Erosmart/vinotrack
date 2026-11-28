# G1 — Blueprint del smart contract `batch_registry`

**Estado:** documento de estructuración y diseño. No implica código implementado.
El contrato actual del repo sigue siendo el scaffold inicial con funciones
pendientes.

## 1. Alcance exacto de G1

G1 cubre únicamente el contrato Soroban/Rust en `contracts/batch_registry`:

- actores y roles;
- anclaje de lotes con `data_hash` y `merkle_root`;
- eventos de cadena de suministro;
- attestations/firmas de terceros;
- revocación de eventos y retiro de lotes;
- estados anti-clone de unidades/botellas;
- lecturas públicas;
- tests, build WASM y deploy a testnet.

G1 **no** cubre:

- login ni creación de cuentas de usuario;
- custodia real de claves;
- fee-bump;
- emisión de QR;
- Merkle tree off-chain;
- canonical JSON;
- backend/API;
- frontend/panel/página pública.

Esas partes pertenecen a G2/G3, pero este blueprint define la interfaz que
deberán consumir.

---

## 2. Evaluación de factibilidad e innovación

Evaluación hecha con Stellar Raven MCP (`search` + `execute`) y documentación
oficial de Stellar.

### 2.1 Factibilidad técnica

**Alta.** El diseño es adecuado para Soroban porque:

- no guarda datos comerciales completos on-chain;
- no hace una transacción por botella;
- una raíz Merkle representa miles de códigos;
- los eventos y attestations son pocas escrituras por lote;
- las lecturas públicas son simples;
- los costos deberían ser bajos incluso con varias firmas por lote.

La parte técnicamente más delicada no es el contrato sino la integración:

1. canonicalización exacta del JSON antes del hash;
2. construcción/verificación de Merkle proofs;
3. custodia de claves y firma de actores;
4. fee-bump para que usuarios no manejen XLM;
5. mantenimiento de TTL para evitar archival del estado.

### 2.2 Innovación

**Moderada e incremental, no radical.** Raven muestra prior art relevante:

| Proyecto | Qué hace | Relación con Vinotrack |
| --- | --- | --- |
| TERWA | Vault/tokenización de vino como RWA | Usa vino + Stellar, pero apunta a inversión/tokenización, no e-label ni trazabilidad operativa por botella |
| DeFarm | Trazabilidad agrícola colaborativa y privacy-preserving | Muy cercano conceptualmente, pero no específico de vino/aceite ni e-label UE |
| AgTrail | Food traceability con IoT/QR | Similar en QR y supply chain, otro mercado y enfoque |
| TRAK | Registro genérico de recorrido de productos | Similar en trazabilidad genérica |
| Autify | Supply chain con blockchain/AI | Similar en trazabilidad empresarial |

Conclusión: **“trazabilidad con QR en blockchain” ya existe**. El diferencial
potencial de Vinotrack está en la combinación:

1. e-label UE y datos de exportación VI-1;
2. foco específico en vino y aceite;
3. modelo exacto de cosecha → vino → embotellado → unidad;
4. raíz Merkle para códigos únicos de botella;
5. niveles de verificación 1–4 por actor;
6. anti-clone por estado de unidad;
7. UX sin cripto mediante cuentas custodiadas y fee sponsorship.

### 2.3 Riesgos principales

- **Integridad off-chain:** Stellar prueba que un hash existió, no que el dato
  sea verdadero.
- **Gobernanza de actores:** si cualquiera puede autodeclararse laboratorio,
  el nivel 4 pierde sentido. Debe existir aprobación administrativa o validación
  externa.
- **Centralización del escaneo:** los estados de botella requieren un operador
  del backend; no es un flujo totalmente descentralizado.
- **Estado archival/TTL:** los datos persistentes deben mantenerse.
- **Adopción:** la viabilidad comercial depende de que bodegas, laboratorios y
  proveedores realmente firmen eventos.

---

## 3. Diseño general on-chain

```mermaid
flowchart TD
    A[Admin VinoTrack] -->|register_actor| R[Actor registrado<br/>Winery/Farm/Supplier/Lab/Auditor/Importer]
    A -->|set_operator| O[Operator de escaneos]
    R -->|Winery firma register_batch| B[Batch anclado<br/>data_hash + merkle_root]
    B -->|Winery firma add_event| E[ChainEvent level 1/2]
    E -->|Farm/Supplier/Importer firma attest| L3[level hasta 3]
    E -->|Lab/Auditor firma attest| L4[level hasta 4 si el tipo lo permite]
    E -->|Winery revoke| X[event.revoked]
    B -->|Winery mark_exported| EX[Exported]
    B -->|Winery recall_batch| RC[Recalled]
    O -->|set_unit_state| U[Unit state<br/>Generated→Active→Scanned/Opened]
```

Principio central:

```text
Datos completos off-chain → hash/raíz/estado/firmas on-chain
```

El contrato no debe almacenar nombres comerciales, CUIT, PDFs, coordenadas,
datos personales ni composición completa del producto.

---

## 4. Decisiones de diseño que hay que validar antes de programar

La spec actual es correcta como visión, pero tiene algunos huecos de seguridad
y ejecución. Estas son las decisiones recomendadas:

| ID | Tema | Problema en la spec | Recomendación |
| --- | --- | --- | --- |
| D1 | Inicialización | No existe admin definido | Agregar `__constructor(admin)` para evitar front-running y definir gobernanza |
| D2 | Alta de actores | Si el actor se autoregistra como Lab, cualquiera puede fingir nivel 4 | `register_actor` debe requerir admin + actor |
| D3 | Autor de eventos | `add_event` no recibe autor y Soroban no tiene un `msg.sender` confiable para esto | MVP: solo la bodega del lote crea eventos; terceros usan `attest` |
| D4 | Revocación vs recall | `revoke(batch,event)` mezcla revocar evento y retirar lote | Separar `revoke` y `recall_batch` |
| D5 | Exportación | No hay función para pasar a `Exported` | Agregar `mark_exported` |
| D6 | Estado de unidades | `set_unit_state` sin actor sería escribible por cualquiera | Agregar operators autorizados por admin |
| D7 | Nivel 2 | La spec define nivel 2 “documentado”, pero el contrato no puede inferirlo solo del hash | Decidir: parámetro `documented: bool` en `add_event` o mantener nivel 2 solo off-chain |
| D8 | Tipo de evento | Strings libres permiten inconsistencias | Vocabulario controlado en minúsculas y validado |
| D9 | TTL | La spec no contempla state archival | Política `persistent` + bump-on-access/write + job de mantenimiento |

Estas decisiones conviene confirmarlas antes de implementar porque afectan la
ABI del contrato y el backend.

---

## 5. Modelo de datos on-chain propuesto

### 5.1 Enums

#### `ActorRole`

| Valor | Uso |
| --- | --- |
| `Winery` | Bodega dueña/responsable del lote |
| `Farm` | Finca/proveedor de uva |
| `Supplier` | Proveedor de insumos o materiales |
| `Lab` | Laboratorio |
| `Auditor` | Auditor/certificador independiente |
| `Importer` | Importador/actor de exportación |

#### `BatchState`

| Estado | On-chain u off-chain | Significado |
| --- | --- | --- |
| `Draft` | off-chain | Borrador del lote |
| `Bottling` | off-chain | Embotellado en curso |
| `Closed` | off-chain/pre-anclaje | Datos cerrados, todavía no anclados |
| `Anchored` | on-chain | Hash y Merkle root registrados |
| `Exported` | on-chain | Lote exportado/embarcado |
| `Recalled` | on-chain | Lote retirado/alerta sanitaria |

Recomendación: el contrato empieza a custodiar el lote recién en `Anchored`.
Los tres primeros estados pertenecen al backend.

#### `UnitState`

| Estado | Significado |
| --- | --- |
| `Generated` | Código creado, todavía no activo |
| `Active` | Código válido tras cierre del lote |
| `Scanned` | Código escaneado al menos una vez |
| `Opened` | Botella abierta; terminal |
| `Voided` | Código anulado/roto/no usado; terminal |
| `Suspicious` | Posible clone/re-scan/geografía incompatible |

### 5.2 Structs

#### `Actor`

| Campo | Tipo conceptual | Significado |
| --- | --- | --- |
| `role` | `ActorRole` | Rol verificado/administrado |
| `active` | `bool` | Si puede firmar/attest |
| `registered_at` | `u64` | Timestamp ledger de alta |

#### `Batch`

| Campo | Tipo conceptual | Significado |
| --- | --- | --- |
| `id` | `BytesN<32>` | Hash del identificador de lote |
| `winery` | `Address` | Cuenta Stellar de la bodega |
| `data_hash` | `BytesN<32>` | `sha256(canonical_json)` |
| `merkle_root` | `BytesN<32>` | Raíz del árbol de códigos; puede ser cero en modo QR por lote |
| `state` | `BatchState` | Estado actual |
| `anchored_at` | `u64` | Timestamp ledger de anclaje |

#### `ChainEvent`

| Campo | Tipo conceptual | Significado |
| --- | --- | --- |
| `event_hash` | `BytesN<32>` | Hash del documento/payload del evento |
| `batch_id` | `BytesN<32>` | Lote al que apunta |
| `kind` | `String` corta | Tipo controlado del evento |
| `author` | `Address` | En MVP, la bodega del lote |
| `timestamp` | `u64` | Timestamp ledger |
| `level` | `u32` | Nivel actual 1–4 |
| `revoked` | `bool` | Si fue invalidado |
| `attestors` | `Vec<Address>` | Actores que ya firmaron |

#### `Attestation`

| Campo | Significado |
| --- | --- |
| `event_hash` | Evento attestado |
| `actor` | Firmante |
| `role` | Rol del firmante al momento de firmar |
| `level` | Nivel aportado por esa firma |
| `timestamp` | Timestamp ledger |

### 5.3 Claves de storage

| Key | Storage | Valor | Comentario |
| --- | --- | --- | --- |
| `Admin` | instance | `Address` | Config global mínima |
| `Actor(address)` | persistent | `Actor` | Registro de actores |
| `Operator(address)` | persistent | `bool` | Operators de escaneo |
| `Batch(batch_id)` | persistent | `Batch` | Lote anclado |
| `BatchEvents(batch_id)` | persistent | `Vec<BytesN<32>>` | Índice de eventos por lote |
| `Event(event_hash)` | persistent | `ChainEvent` | Evento individual |
| `Attestation(event_hash,actor)` | persistent | `Attestation` | Una attestation por actor/evento |
| `Unit(code_hash)` | persistent | `UnitState` | Estado de botella/código |

---

## 6. Máquinas de estado

### 6.1 Lote

```mermaid
stateDiagram-v2
    [*] --> Anchored: register_batch
    Anchored --> Exported: mark_exported
    Anchored --> Recalled: recall_batch
    Exported --> Recalled: recall_batch
    Recalled --> [*]
```

Reglas:

- `register_batch` crea directamente en `Anchored`.
- `mark_exported` solo debe permitir `Anchored → Exported`.
- `recall_batch` debe permitir `Anchored → Recalled` y `Exported → Recalled`.
- `Recalled` es terminal.
- No tiene sentido permitir nuevos eventos/attestations sobre un lote retirado,
  salvo correcciones administrativas explícitas off-chain.

### 6.2 Unidad/botella

```mermaid
stateDiagram-v2
    [*] --> Generated
    Generated --> Active
    Generated --> Voided
    Active --> Scanned
    Active --> Opened
    Active --> Suspicious
    Active --> Voided
    Scanned --> Opened
    Scanned --> Suspicious
    Suspicious --> Active: corrección operador
    Suspicious --> Opened
    Suspicious --> Voided
    Opened --> [*]
    Voided --> [*]
```

Reglas:

- `Opened` es irreversible.
- `Voided` es terminal.
- `Generated` es el valor por defecto de un código sin entrada explícita.
- La validez real del código no depende solo de `Unit`: depende de que el código
  esté incluido en el Merkle tree cuyo root está en `Batch`.
- `Suspicious` puede corregirse porque el anti-clone usa señales off-chain y
  puede tener falsos positivos.

---

## 7. API del contrato propuesta

### 7.1 Administración y actores

#### `__constructor(admin)`

- Se ejecuta una vez durante deploy.
- Guarda `Admin` en instance storage.
- Requiere firma de `admin`.
- No debe existir una función `init` posterior que pueda front-runearse.

#### `register_actor(actor, role)`

- Auth: admin + actor.
- Falla si el actor ya existe.
- Crea `Actor { active: true }`.
- La doble firma representa: admin valida el rol y actor acepta la cuenta.

#### `set_actor_active(actor, active)`

- Auth: admin.
- Permite desactivar cuentas comprometidas o dadas de baja.
- No borra historial.

#### `set_operator(operator, enabled)`

- Auth: admin; al habilitar también debería firmar `operator`.
- Controla qué cuentas pueden actualizar estados de botellas.

### 7.2 Lotes

#### `register_batch(batch_id, data_hash, merkle_root, winery)`

- Auth: `winery`.
- `winery` debe ser actor activo con role `Winery`.
- Falla si el batch ya existe.
- Falla si `batch_id` o `data_hash` son cero.
- `merkle_root` puede ser cero si el lote usa QR por lote sin códigos únicos.
- Crea batch en estado `Anchored`.

#### `mark_exported(batch_id)`

- Auth: winery del lote.
- Transición `Anchored → Exported`.

#### `recall_batch(batch_id)`

- Auth: winery del lote.
- Transición a `Recalled`.
- Las botellas deben mostrar alerta en frontend.

### 7.3 Eventos

#### `add_event(batch_id, event_hash, kind)`

Versión mínima compatible con la spec. Si se adopta D7, la forma recomendada es:

```text
add_event(batch_id, event_hash, kind, documented)
```

- Auth: winery del lote.
- `event_hash` no puede ser cero.
- `kind` debe pertenecer al vocabulario controlado.
- Falla si el evento ya existe.
- Nace con:
  - `level = 1` si es autodeclarado;
  - `level = 2` solo si el contrato incorpora `documented` y el backend lo usa
    correctamente para hashes de documentos.
- En MVP, terceros no crean eventos directamente: la bodega crea el evento y el
  tercero lo certifica con `attest`.

#### `attest(batch_id, event_hash, actor)`

- Auth: actor.
- Actor debe existir y estar activo.
- La bodega autora no puede attestarse a sí misma.
- `Winery` no debería attestar eventos de otras bodegas en MVP.
- Una sola attestation por actor/evento.
- Si el evento está revocado o el lote retirado, falla.
- El nivel sube pero nunca baja.

#### `revoke(batch_id, event_hash)`

- Auth: winery del lote.
- Marca `event.revoked = true`.
- No borra el evento: queda como historial.
- Las lecturas públicas deben interpretarlo como inválido para verificación vigente.

### 7.4 Unidades

#### `set_unit_state(code_hash, new_state, operator)`

- Auth: operator autorizado o admin.
- `code_hash` no puede ser cero.
- Debe validar la máquina de estados.
- No se vincula on-chain cada código con el batch para evitar N escrituras por
  botella; esa relación la prueba el Merkle proof off-chain.

### 7.5 Lecturas

| Función | Retorno | Comentario |
| --- | --- | --- |
| `get_actor(actor)` | `Actor` o error | Útil para backend/admin |
| `get_batch(batch_id)` | `Batch` o error | Verificación pública principal |
| `get_event(event_hash)` | `ChainEvent` o error | Detalle de evento |
| `get_events(batch_id)` | `Vec<ChainEvent>` | Historial del lote |
| `get_attestation(event_hash,actor)` | `Attestation` o error | Verificación puntual de firma |
| `get_unit(code_hash)` | `UnitState` | `Generated` si no existe entrada |
| `is_operator(operator)` | `bool` | Diagnóstico/backend |

---

## 8. Vocabulario de eventos

Valores permitidos, exactos y en minúsculas:

| `kind` | Uso | Cap recomendado |
| --- | --- | --- |
| `harvest` | Cosecha/entrega de uva | 3 |
| `elaboration` | Elaboración/insumos/movimientos | 3 |
| `aging` | Crianza | 3 |
| `analysis` | Análisis de laboratorio/INV | 4 |
| `bottling` | Embotellado | 3 |
| `export` | VI-1/embarque/exportación | 3 o 4 según decisión final |
| `import` | Recepción/importador | 3 |
| `cert` | Certificado/auditoría independiente | 4 |
| `correction` | Corrección visible de datos | 3 |

Punto a validar: si `export` debería permitir nivel 4 por intervención de un
auditor o autoridad. La recomendación conservadora inicial es cap 3, salvo que
se modele un certificado separado como `cert`.

---

## 9. Niveles de verificación

| Nivel | Significado | Cómo se alcanza |
| --- | --- | --- |
| 1 | Autodeclarado | Evento creado por la bodega |
| 2 | Documentado | Hash de documento asociado; requiere decisión D7 |
| 3 | Firmado por proveedor/actor de cadena | `attest` de Farm/Supplier/Importer |
| 4 | Certificado por tercero | `attest` de Lab/Auditor en tipos permitidos |

Reglas propuestas:

```text
nivel_aporte = min(cap_por_rol, cap_por_tipo_evento)
event.level = max(event.level, nivel_aporte)
```

Caps por rol:

| Rol | Cap |
| --- | --- |
| Farm | 3 |
| Supplier | 3 |
| Importer | 3 |
| Lab | 4 |
| Auditor | 4 |
| Winery | no attest en MVP |

---

## 10. Eventos de contrato/indexación

El contrato debería emitir eventos Soroban para indexadores y auditoría:

| Evento lógico | Topics sugeridos | Data mínima |
| --- | --- | --- |
| ActorRegistered | `actor` | role |
| ActorStatusChanged | `actor` | active |
| OperatorSet | `operator` | enabled |
| BatchRegistered | `batch_id` | winery, data_hash, merkle_root |
| EventAdded | `batch_id`, `event_hash` | kind, author |
| EventAttested | `event_hash`, `actor` | batch_id, level |
| EventRevoked | `event_hash` | batch_id |
| BatchExported | `batch_id` | — |
| BatchRecalled | `batch_id` | — |
| UnitStateChanged | `code_hash` | state, operator |

Los topics deben ser cortos y estables; cambiarlos rompe indexadores.

---

## 11. Errores previstos

| Error | Motivo |
| --- | --- |
| `NotInitialized` | No hay admin/configuración inicial |
| `ActorAlreadyRegistered` | Alta duplicada de actor |
| `ActorNotFound` | Actor inexistente |
| `ActorInactive` | Actor desactivado |
| `UnauthorizedRole` | Rol incorrecto para la operación |
| `UnauthorizedOperator` | Cuenta no autorizada para unidades |
| `BatchAlreadyExists` | Batch duplicado |
| `BatchNotFound` | Batch inexistente |
| `EventAlreadyExists` | Evento duplicado |
| `EventNotFound` | Evento inexistente |
| `EventBatchMismatch` | Evento no pertenece al batch indicado |
| `EventRevoked` | Evento ya revocado |
| `AlreadyAttested` | Mismo actor firma dos veces el mismo evento |
| `SelfAttestation` | Bodega intenta validar su propio evento |
| `InvalidEventKind` | Tipo fuera del vocabulario |
| `InvalidHash` | Hash cero o inválido |
| `InvalidStateTransition` | Transición prohibida |
| `BatchRecalled` | Operación no permitida en lote retirado |
| `TooManyEvents` | Excede límite por lote |
| `TooManyAttestations` | Excede límite por evento |
| `AttestationNotFound` | No existe attestation actor/evento |

Los códigos de error forman parte de la ABI pública: no renumerarlos en upgrades.

---

## 12. Límites y TTL

Recomendaciones iniciales:

- 256 eventos por lote;
- 32 attestations por evento;
- `kind` corto, máximo 32 caracteres;
- actores/eventos/lotes/units en persistent storage;
- admin en instance storage;
- bump-on-access/write con threshold 30 días y extensión a 120 días.

Importante: Stellar no extiende TTL automáticamente por lectura. El backend debe
tener un job de mantenimiento que identifique entries activos y extienda TTL o
los restaure cuando corresponda.

---

## 13. Secuencias de integración

### 13.1 Alta de actor

```mermaid
sequenceDiagram
    participant W as Actor/Bodega
    participant API as Backend VinoTrack
    participant C as batch_registry
    W->>API: Acepta invitación y valida identidad
    API->>C: register_actor(actor, role)
    Note over C: Requiere auth de admin + actor
    C-->>API: OK / error
    API-->>W: Actor habilitado
```

### 13.2 Anclaje de lote

```mermaid
sequenceDiagram
    participant B as Bodega
    participant API as Backend
    participant DB as DB off-chain
    participant C as batch_registry
    B->>API: Cerrar lote
    API->>DB: Congelar datos y códigos
    API->>API: sha256(canonical_json)
    API->>API: Merkle root de códigos
    API->>C: register_batch(batch_id,data_hash,merkle_root,winery)
    C-->>API: OK
    API->>DB: Guardar tx/contract metadata
    API-->>B: Lote anclado
```

### 13.3 Attestation de tercero

```mermaid
sequenceDiagram
    participant T as Tercero
    participant API as Backend
    participant C as batch_registry
    T->>API: Revisa documento/evento
    API->>C: attest(batch_id,event_hash,actor)
    Note over C: actor.require_auth() + role/cap validation
    C-->>API: level actualizado
    API-->>T: Confirmación
```

### 13.4 Escaneo de botella

```mermaid
sequenceDiagram
    participant U as Consumidor
    participant API as Backend
    participant DB as DB off-chain
    participant C as batch_registry
    U->>API: GET /v/:code
    API->>DB: Buscar código + Merkle proof
    API->>C: get_batch(batch_id)
    API->>C: get_unit(code_hash)
    C-->>API: Estado on-chain
    API-->>U: Autenticidad + e-label + trazabilidad
    U->>API: POST /v/:code/scan
    API->>DB: Guardar scan sin datos personales
    API->>C: set_unit_state(code_hash,state,operator)
```

---

## 14. Convenciones que G2 debe respetar

Estas convenciones deben quedar fijadas antes de implementar backend:

1. `batch_id = sha256(lot_number_normalizado)` o UUID hash; elegir una sola
   convención y documentarla.
2. `data_hash = sha256(canonical_json)` con claves ordenadas, UTF-8, sin espacios
   ambiguos y con formato numérico estable.
3. `event_hash = sha256(canonical_event_json)` o `sha256(pdf)` según tipo.
4. `code_hash = sha256(código_único_de_botella)`.
5. Merkle leaves deben tener dominio separado, por ejemplo:
   `sha256(0x00 || code)` para hojas y `sha256(0x01 || left || right)` para nodos.
6. La raíz Merkle cero significa “sin códigos únicos” solo si así se documenta.
7. Los PDFs nunca van on-chain; solo su hash.
8. Los escaneos personales/telemetría nunca van en la sección e-label.

---

## 15. Plan de implementación detallado

### Fase 0 — Toolchain y alineación de spec

Entregables:

- `soroban-sdk` alineado al protocolo objetivo;
- `stellar-cli` actualizado;
- decisiones D1–D9 confirmadas;
- firma exacta de funciones congelada.

Nota de entorno detectada: testnet reportó protocolo 30 mientras el CLI local
instalado era v28. Antes de build/deploy real conviene actualizar el CLI a una
versión compatible, por ejemplo 30.x.

### Fase 1 — Tipos y storage

Entregables:

- enums de roles/estados;
- structs;
- DataKey;
- errores tipados;
- política TTL.

Aceptación:

- compila sin warnings;
- no se guardan datos comerciales.

### Fase 2 — Admin, actores y operators

Entregables:

- constructor;
- alta/baja de actores;
- operators;
- eventos de indexación.

Aceptación:

- actor duplicado falla;
- actor inactivo no puede operar;
- operator no autorizado no puede cambiar unidades.

### Fase 3 — Lotes

Entregables:

- `register_batch`;
- `mark_exported`;
- `recall_batch`;
- reads de batch.

Aceptación:

- solo winery registrada puede anclar;
- duplicados fallan;
- transiciones inválidas fallan.

### Fase 4 — Eventos y attestations

Entregables:

- `add_event`;
- `attest`;
- `revoke`;
- vocabulario de `kind`;
- caps de nivel.

Aceptación:

- self-attestation rechazada;
- attest duplicada rechazada;
- nivel nunca baja;
- eventos revocados no aceptan nuevas attestations.

### Fase 5 — Unidades/anti-clone

Entregables:

- `set_unit_state`;
- matriz de transiciones;
- operators.

Aceptación:

- `Opened` terminal;
- `Voided` terminal;
- transiciones inválidas fallan;
- solo operator/admin puede escribir.

### Fase 6 — Tests nativos

Cobertura mínima:

| Área | Tests |
| --- | --- |
| Constructor | admin queda configurado |
| Actores | alta, duplicado, inactive, role incorrecto |
| Batch | alta, duplicado, hash cero, lifecycle |
| Eventos | kind válido/inválido, duplicado, límite |
| Attestations | level 3, level 4, caps, duplicado, self, inactive |
| Revocación | revoke, doble revoke, attest post-revoke |
| Recall | recall, operaciones posteriores |
| Units | todas las transiciones válidas e inválidas |
| Operators | admin, operator habilitado/deshabilitado, extraño |
| Reads | batch/event/events/unit/actor/attestation |
| Events | topics/data publicados |
| TTL | al menos smoke test de extensiones si testutils lo permite |

### Fase 7 — Build y deploy testnet

Comandos previstos:

```bash
cd contracts/batch_registry
cargo fmt --check
cargo test
cargo clippy --all-targets -- -D warnings
stellar contract build
```

Deploy conceptual:

```bash
stellar contract deploy \
  --wasm target/wasm32v1-none/release/batch_registry.wasm \
  --source-account <admin-alias> \
  --network testnet \
  -- \
  --admin <admin-address>
```

Registrar en `contracts/DEPLOYMENTS.md`:

- fecha;
- network;
- contract id;
- wasm hash;
- admin address;
- identidad/alias usado;
- commit hash;
- notas de configuración.

---

## 16. Criterios de aceptación de G1

G1 debería considerarse terminado solo cuando:

1. la ABI quedó congelada y documentada;
2. todos los tests nativos pasan;
3. `cargo fmt --check` pasa;
4. `cargo clippy --all-targets -- -D warnings` pasa;
5. `stellar contract build` produce WASM;
6. el WASM fue deployado a testnet;
7. se ejecutó un smoke test on-chain de:
   - registrar actor;
   - registrar batch;
   - agregar evento;
   - attest;
   - leer batch/evento;
8. `contracts/DEPLOYMENTS.md` contiene los datos del deploy;
9. backend tiene documentadas las convenciones de hash/Merkle que debe implementar.

---

## 17. Riesgos/pendientes que conviene discutir antes de codear

1. ¿Nivel 2 va on-chain con `documented: bool` o queda calculado off-chain?
2. ¿`export` puede llegar a nivel 4 o siempre cap 3?
3. ¿Los actores pueden crear eventos propios en una versión posterior?
4. ¿Admin puede revocar en emergencia o solo winery?
5. ¿Qué pasa si una bodega pierde su clave?
6. ¿Se necesita upgradeability o el contrato MVP será inmutable?
7. ¿Cómo se prueba la relación operator-backend sin exponer una sola clave crítica?
8. ¿Cuál es la política de rotación de operators?
9. ¿Qué límites reales de eventos/attestations necesita una bodega grande?
10. ¿Qué información mínima debe emitirse como evento para indexar sin filtrar datos?

---

## 18. Recomendación final de estructuración

Para el MVP conviene mantener el contrato pequeño y explícito:

- **Sí on-chain:** identidad de actor por address/rol, hashes, raíces, niveles,
  estados, firmas, revocaciones.
- **No on-chain:** documentos, datos personales, trazas completas, geolocalización,
  contenido de e-label, relación exhaustiva de cada botella.

La complejidad de negocio debe vivir en backend; la verificación pública debe
poder reconstruirse con:

```text
canonical_json → data_hash
código botella + proof → merkle_root
evento/documento → event_hash
actor → attestation
```

Esa separación mantiene el contrato auditable, barato y alineado con la idea de
innovación real del proyecto.
