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
    E -->|Winery/Admin revoke| X[event.revoked]
    E -->|Actor/Admin revoke_attestation| AR[attestation revoked<br/>level recalculado]
    B -->|Winery mark_exported| EX[Exported]
    B -->|Winery/Admin recall_batch| RC[Recalled]
    O -->|set_unit_state| U[Unit state<br/>sin registro→Active/Scanned/Opened/Voided/Suspicious]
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
| D7 | Nivel 2 | La spec define nivel 2 “documentado”, pero el contrato no puede inferirlo solo del hash | **Resuelto en la implementación:** `add_event` recibe `doc_hash: Option<BytesN<32>>`; `Some(non_zero)` inicia en nivel 2 y `None` inicia en nivel 1 |
| D8 | Tipo de evento | Strings libres permiten inconsistencias | **Resuelto en la implementación:** `EventKind` enum con valores estables `#[repr(u32)]` |
| D9 | TTL | La spec no contempla state archival | Política `persistent` + bump en constructor/escrituras + job de mantenimiento; las lecturas no extienden TTL |

Estas decisiones ya quedaron reflejadas en la ABI implementada para el MVP de
testnet. Cambios posteriores de ABI exigen redeploy porque el contrato es
inmutable.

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

| Estado/condición | On-chain u off-chain | Significado |
| --- | --- | --- |
| sin `UnitRecord` (`None`) | pre-on-chain / Merkle-only | Código generado e incluido en el Merkle tree, sin escritura individual todavía |
| `Active = 1` | on-chain | Código válido tras cierre del lote |
| `Scanned = 2` | on-chain | Código escaneado al menos una vez |
| `Opened = 3` | on-chain | Botella abierta; terminal |
| `Voided = 4` | on-chain | Código anulado/roto/no usado; terminal |
| `Suspicious = 5` | on-chain | Posible clone/re-scan/geografía incompatible |

`Generated` queda únicamente como estado lógico/off-chain. No existe en la ABI
on-chain: para evitar escrituras innecesarias, la ausencia de `UnitRecord`
significa que el código todavía solo se valida por Merkle proof. La primera
escritura puede pasar directamente a cualquiera de los cinco estados on-chain.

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
| `event_hash` | `BytesN<32>` | `sha256(canonical_event_json)` |
| `batch_id` | `BytesN<32>` | Lote al que apunta |
| `kind` | `EventKind` | Tipo controlado del evento |
| `doc_hash` | `Option<BytesN<32>>` | Hash del documento/PDF de respaldo; `Some(non_zero)` implica nivel inicial 2 |
| `author` | `Address` | En MVP, la bodega del lote |
| `timestamp` | `u64` | Timestamp ledger |
| `level` | `u32` | Nivel actual 1–4 |
| `revoked` | `bool` | Si fue invalidado |
| `attestors` | `Vec<Address>` | Actores que ya firmaron |

#### `Attestation`

| Campo | Significado |
| --- | --- |
| `batch_id` | Lote dueño del evento |
| `event_hash` | Evento attestado |
| `actor` | Firmante |
| `role` | Rol del firmante al momento de firmar |
| `level` | Nivel aportado por esa firma |
| `timestamp` | Timestamp ledger |
| `revoked` | Si el actor/admin retiró esta attestation |

### 5.3 Claves de storage

| Key | Storage | Valor | Comentario |
| --- | --- | --- | --- |
| `Admin` | instance | `Address` | Config global mínima |
| `PendingAdmin` | instance | `Address` | Segunda etapa de rotación admin |
| `Actor(address)` | persistent | `Actor` | Registro de actores |
| `Operator(address)` | persistent | `bool` | Operators de escaneo |
| `Batch(batch_id)` | persistent | `Batch` | Lote anclado |
| `BatchEvents(batch_id)` | persistent | `Vec<BytesN<32>>` | Índice paginable de eventos por lote |
| `Event(batch_id,event_hash)` | persistent | `ChainEvent` | Evento individual con clave compuesta anticolisión |
| `Attestation(batch_id,event_hash,actor)` | persistent | `Attestation` | Una attestation por actor/evento/lote |
| `Unit(code_hash)` | persistent | `UnitRecord` | Estado y timestamp de botella/código |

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
- Un lote retirado no admite nuevos eventos ni nuevas attestations. La
  implementación sí permite `revoke` y `revoke_attestation` después del recall
  como limpieza/auditoría posterior, porque esas operaciones no revalidan el
  lote ni crean nueva evidencia positiva.

### 6.2 Unidad/botella

```mermaid
stateDiagram-v2
    [*] --> Active: primera escritura on-chain
    [*] --> Scanned: primera escritura on-chain
    [*] --> Opened: primera escritura on-chain
    [*] --> Voided: primera escritura on-chain
    [*] --> Suspicious: primera escritura on-chain
    Active --> Scanned
    Active --> Opened
    Active --> Suspicious
    Active --> Voided
    Scanned --> Opened
    Scanned --> Suspicious
    Scanned --> Voided
    Suspicious --> Active: corrección operador
    Suspicious --> Scanned: corrección operador
    Suspicious --> Opened
    Suspicious --> Voided
    Opened --> [*]
    Voided --> [*]
```

Reglas:

- `Opened` es irreversible.
- `Voided` es terminal.
- No existen transiciones al mismo estado. En particular, backend no debe
  enviar `Scanned -> Scanned` en escaneos repetidos; debe registrar la señal
  off-chain y solo escribir on-chain cuando haya un cambio de estado real.
- La ausencia de entrada (`None`) equivale a código Merkle-only/pre-on-chain;
  cualquiera de los cinco estados on-chain puede ser la primera escritura.
- La validez real del código no depende solo de `UnitRecord`: depende de que el
  código esté incluido en el Merkle tree cuyo root está en `Batch`.
- Reescaneos repetidos después de `Opened` son alertas anti-clone off-chain; no
  generan transiciones on-chain adicionales.
- `Suspicious` puede corregirse porque el anti-clone usa señales off-chain y
  puede tener falsos positivos.

---

## 7. API del contrato propuesta

### 7.1 Administración y actores

#### `__constructor(admin)`

- Se ejecuta una vez durante deploy.
- Guarda `Admin` en instance storage.
- Requiere firma de `admin`.
- No existe una función `init` posterior que pueda front-runearse.

#### `propose_admin(new_admin)` / `accept_admin()`

- Rotación de admin en dos pasos.
- `propose_admin` requiere firma del admin actual y guarda `PendingAdmin`.
- `accept_admin` requiere firma del `PendingAdmin`; solo entonces reemplaza al
  admin y limpia el pendiente.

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

- Auth: admin; al habilitar también firma `operator`.
- Al deshabilitar solo firma admin, para poder revocar una cuenta comprometida
  o con clave perdida.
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

#### `recall_batch(batch_id, caller)`

- Auth: `caller`.
- `caller` debe ser la winery activa del lote o admin para recall de emergencia.
- Transición a `Recalled`.
- Las botellas deben mostrar alerta en frontend.

### 7.3 Eventos

#### `add_event(batch_id, event_hash, kind, doc_hash, author)`

- Auth: `author`.
- En MVP `author` debe ser exactamente la winery activa del lote.
- `event_hash` debe ser `sha256(canonical_event_json)` y no puede ser cero.
- `kind` es `EventKind` enum; no hay strings libres.
- `doc_hash` es `Option<BytesN<32>>` y si está presente no puede ser cero.
- Falla si ya existe un evento con la clave compuesta `(batch_id,event_hash)`.
- Nace con `level = 2` si `doc_hash.is_some()`; con `level = 1` si no hay
  documento asociado.
- Falla para lotes `Recalled`.
- En MVP, terceros no crean eventos directamente: la bodega crea el evento y el
  tercero lo certifica con `attest`.

#### `attest(batch_id, event_hash, actor)`

- Auth: actor.
- Actor debe existir y estar activo.
- La bodega autora no puede attestarse a sí misma.
- La pareja `(EventKind, ActorRole)` debe estar permitida por la matriz exacta
  de attestations; `Winery` no puede attestar en MVP.
- Una sola attestation por `(batch_id,event_hash,actor)`. Si esa attestation es
  revocada, el registro histórico sigue existiendo y el mismo actor no puede
  volver a attestar: un segundo intento devuelve `AlreadyAttested`.
- Si el evento está revocado o el lote retirado, falla.
- El nivel sube pero nunca baja por agregar attestations de menor nivel.
- Devuelve el nivel resultante.

#### `revoke(batch_id, event_hash, caller)`

- Auth: `caller`.
- `caller` debe ser la winery activa del lote o admin para revocación de
  emergencia.
- Marca `event.revoked = true`.
- No borra el evento: queda como historial.
- Doble revocación falla.
- Puede ejecutarse también después de recall como limpieza/auditoría.
- Las lecturas públicas deben interpretarlo como inválido para verificación vigente.

#### `revoke_attestation(batch_id, event_hash, actor, caller)`

- Auth: `caller`.
- `caller` debe ser el actor attestante activo o admin.
- Marca `Attestation.revoked = true` sin borrar historial.
- Recalcula `event.level` desde el nivel base documental y las attestations no
  revocadas restantes, por lo que el nivel sí puede bajar al retirar una firma.
- Está permitida incluso sobre eventos revocados o lotes retirados para poder
  corregir evidencia histórica.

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
| `get_admin()` | `Address` o error | Administrador actual |
| `get_pending_admin()` | `Option<Address>` o error | Rotación en curso |
| `get_actor(actor)` | `Actor` o error | Útil para backend/admin |
| `get_batch(batch_id)` | `Batch` o error | Verificación pública principal |
| `get_event(batch_id,event_hash)` | `ChainEvent` o error | Detalle de evento por clave compuesta |
| `get_event_count(batch_id)` | `u32` o error | Total de eventos para paginación |
| `get_events(batch_id,start,limit)` | `Vec<ChainEvent>` | Historial paginado; `limit` se clampa a 25 |
| `get_attestation(batch_id,event_hash,actor)` | `Attestation` o error | Verificación puntual de firma |
| `get_unit(code_hash)` | `Option<UnitRecord>` | `None` si nunca se escribió on-chain |
| `is_operator(operator)` | `bool` | Diagnóstico/backend |

Todas las lecturas son puras: no extienden TTL.

---

## 8. Vocabulario de eventos

`EventKind` es un enum on-chain con discriminantes estables `#[repr(u32)]`:

| Valor | Discriminante | Uso |
| --- | ---: | --- |
| `Harvest` | 1 | Cosecha/entrega de uva |
| `Elaboration` | 2 | Elaboración/insumos/movimientos |
| `Aging` | 3 | Crianza |
| `Analysis` | 4 | Análisis de laboratorio/INV |
| `Bottling` | 5 | Embotellado |
| `Export` | 6 | VI-1/embarque/exportación |
| `Import` | 7 | Recepción/importador |
| `Cert` | 8 | Certificado/auditoría independiente |
| `Correction` | 9 | Corrección visible de datos |

Matriz exacta de attestations implementada (`—` significa `UnauthorizedRole`):

| `EventKind` | Farm | Supplier | Lab | Auditor | Importer |
| --- | --- | --- | --- | --- | --- |
| `Harvest` | 3 | — | — | 4 | — |
| `Elaboration` | — | 3 | — | 3 | — |
| `Aging` | — | 3 | — | 3 | — |
| `Analysis` | — | — | 4 | 4 | — |
| `Bottling` | — | 3 | — | 3 | — |
| `Export` | — | 3 | 4 | 4 | 3 |
| `Import` | — | — | — | 3 | 3 |
| `Cert` | — | — | 4 | 4 | — |
| `Correction` | 3 | 3 | 4 | 4 | 3 |

`Winery` no puede attestar en MVP. Esto refleja la decisión final: `Export` sí
puede alcanzar nivel 4 cuando una attestation válida proviene de `Lab` o
`Auditor`; `Supplier`/`Importer` solo aportan nivel 3.

---

## 9. Niveles de verificación

| Nivel | Significado | Cómo se alcanza |
| --- | --- | --- |
| 1 | Autodeclarado | Evento creado por la bodega sin `doc_hash` |
| 2 | Documentado | Evento creado con `doc_hash = Some(non_zero)` |
| 3 | Firmado por actor de cadena | `attest` permitido de Farm/Supplier/Importer/Auditor según matriz |
| 4 | Certificado por tercero | `attest` permitido de Lab/Auditor según matriz |

Reglas implementadas:

```text
base = 2 si doc_hash.is_some() si no 1
nivel_aporte = matriz_exacta(EventKind, ActorRole) o UnauthorizedRole
event.level = max(event.level, nivel_aporte) al agregar attestations
```

Al revocar una attestation, el contrato recalcula el nivel desde `base` y las
attestations no revocadas restantes. Por tanto, el nivel es monótono mientras
solo se agregan firmas, pero puede bajar correctamente cuando una firma válida
es retirada.

Desactivar un actor con `set_actor_active(actor,false)` bloquea operaciones
futuras, pero no modifica attestations históricas ni baja niveles ya alcanzados.
Si una firma histórica queda comprometida, admin o el propio actor debe revocar
esa attestation explícitamente con `revoke_attestation`.

---

## 10. Eventos de contrato/indexación

El contrato emite eventos Soroban con topic 0 único (`symbol_short!`, máximo 9
caracteres) y máximo 4 topics:

| Evento lógico | Topic 0 | Topics | Data |
| --- | --- | --- | --- |
| AdminProposed | `adm_prop` | current_admin, new_admin | `()` |
| AdminAccepted | `adm_acc` | old_admin, new_admin | `()` |
| ActorRegistered | `act_reg` | actor | role |
| ActorStatusChanged | `act_stat` | actor | active |
| OperatorSet | `op_set` | operator | enabled |
| BatchRegistered | `bat_reg` | batch_id, winery | `(data_hash, merkle_root)` |
| BatchExported | `bat_exp` | batch_id | winery |
| BatchRecalled | `bat_rec` | batch_id | caller |
| EventAdded | `evt_add` | batch_id, event_hash | `(kind, author, doc_hash, level)` |
| EventAttested | `evt_att` | batch_id, event_hash, actor | `(role, level)` |
| EventRevoked | `evt_rev` | batch_id, event_hash | caller |
| AttestationRevoked | `att_rev` | batch_id, event_hash, actor | `(caller, new_level)` |
| UnitStateChanged | `unit_st` | code_hash | `(old_state, new_state, operator)` |

Los topics son parte de la interfaz de indexación: cambiarlos rompe indexadores.

---

## 11. Errores previstos

| Código | Error | Motivo |
| ---: | --- | --- |
| 1 | `NotInitialized` | No hay admin/configuración inicial |
| 2 | `ActorAlreadyRegistered` | Alta duplicada de actor |
| 3 | `ActorNotFound` | Actor inexistente |
| 4 | `ActorInactive` | Actor desactivado |
| 5 | `UnauthorizedRole` | Rol incorrecto para la operación o matriz `(EventKind,ActorRole)` |
| 6 | `UnauthorizedOperator` | Cuenta no autorizada para unidades |
| 7 | `BatchAlreadyExists` | Batch duplicado |
| 8 | `BatchNotFound` | Batch inexistente |
| 9 | `EventAlreadyExists` | Evento duplicado en el mismo batch |
| 10 | `EventNotFound` | Evento inexistente |
| 11 | `EventBatchMismatch` | Reservado/inalcanzable en MVP por claves compuestas |
| 12 | `EventRevoked` | Evento ya revocado |
| 13 | `AlreadyAttested` | Mismo actor firma dos veces el mismo evento |
| 14 | `SelfAttestation` | Autor intenta validar su propio evento |
| 15 | `InvalidEventKind` | Reservado/inalcanzable en MVP porque `kind` es enum |
| 16 | `InvalidHash` | Hash cero o inválido |
| 17 | `InvalidStateTransition` | Transición prohibida |
| 18 | `BatchRecalled` | Operación no permitida en lote retirado |
| 19 | `TooManyEvents` | Excede 256 eventos por lote |
| 20 | `TooManyAttestations` | Excede 32 attestations por evento |
| 21 | `AttestationNotFound` | No existe attestation actor/evento |
| 22 | `UnauthorizedCaller` | Caller no autorizado para recall/revoke |
| 23 | `NoPendingAdmin` | No hay rotación admin pendiente |
| 24 | `AttestationRevoked` | La attestation ya fue revocada |

Los códigos de error forman parte de la ABI pública: no renumerarlos en upgrades.

---

## 12. Límites y TTL

Límites implementados:

- 256 eventos por lote;
- 32 attestations por evento;
- lecturas paginadas de eventos con máximo 25 por página;
- `kind` representado como enum, sin strings libres;
- actores/eventos/lotes/units en persistent storage;
- admin/pending admin en instance storage;
- constructor y escrituras extienden instance y entries persistentes tocadas
  con threshold de 30 días y extensión objetivo de 120 días;
- lecturas no extienden TTL.

Importante: Stellar no extiende TTL automáticamente por lectura. El backend debe
tener un job de mantenimiento que identifique entries activos y extienda TTL o
los restaure cuando corresponda. Antes de mainnet conviene clampear la extensión
al `max_ttl` efectivo de la red si se desea compatibilidad con sandboxes locales
de TTL corto.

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
2. `data_hash = sha256(canonical_json)` con claves ordenadas por UTF-16 code
   units, UTF-8, sin whitespace insignificante y formato numérico finito estable.
3. `event_hash = sha256(canonical_event_json)`. Si existe un documento/PDF de
   respaldo, su hash exacto va aparte en `doc_hash`; no se mezclan ambos conceptos.
4. `code_hash = leafHash(code) = sha256(0x00 || utf8(code))`. Backend usa este
   mismo digest como clave DB, hoja Merkle y key de `set_unit_state/get_unit`.
5. Merkle leaves/nodes deben tener dominio separado:
   `sha256(0x00 || utf8(code))` para hojas y
   `sha256(0x01 || left_32bytes || right_32bytes)` para nodos internos.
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
- agregar attestations de menor nivel no reduce el nivel;
- revocar attestations recalcula correctamente el nivel;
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

## 17. Decisiones resueltas y pendientes posteriores al MVP

Resueltas en la implementación de testnet:

1. Nivel 2 va on-chain mediante `doc_hash: Option<BytesN<32>>`, no mediante un
   booleano.
2. `Export` puede llegar a nivel 4 con attestation de `Lab`/`Auditor`; actores
   de cadena solo lo llevan a nivel 3.
3. En MVP solo la winery crea eventos; terceros attestan. Eventos creados por
   otros actores quedan para una versión posterior.
4. Admin puede ejecutar recall/revoke de emergencia y revocar attestations.
5. La pérdida de clave de una bodega se mitiga con recall/revoke de emergencia
   por admin; no implica transferir la titularidad histórica del lote.
6. El contrato MVP es inmutable: upgrades de ABI/lógica implican nuevo deploy y
   nueva configuración backend.
7. Los estados de botella los escriben operators autorizados o admin; habilitar
   operator requiere admin+operator y deshabilitar solo admin.
8. La rotación admin es de dos pasos con `propose_admin`/`accept_admin`.
9. Los límites MVP son 256 eventos/lote, 32 attestations/evento y páginas de 25.
10. Los eventos de indexación usan topics cortos únicos y solo hashes/roles/estados.

Pendientes para versiones posteriores/mainnet:

- cancelar explícitamente una rotación admin pendiente;
- vincular on-chain `set_unit_state` con `batch_id`/Merkle proof si se quiere
  reducir el blast radius de un operator comprometido;
- definir si se agrega control de upgrades o se mantiene la política de nuevo deploy;
- revisar límites reales con datos de bodegas grandes;
- decidir si eventos de terceros se agregan como autores directos en una V2.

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
