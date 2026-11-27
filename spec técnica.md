# VinoTrack – Circuito de trazabilidad (spec técnica)

El circuito tiene **tres niveles de producto**: un catálogo fijo (cepas y productos), lotes que se crean en cada producción y unidades (botellas) que se generan dentro de cada lote de embotellado. Cada botella hereda toda la información de su lote, así que la bodega carga los datos **una vez por lote, no una vez por botella**.

## 1. Modelo de datos

```mermaid
erDiagram
    BODEGA ||--o{ FINCA : "compra uva a"
    BODEGA ||--o{ PRODUCTO : "tiene"
    CEPA ||--o{ PRODUCTO : "compone"
    FINCA ||--o{ LOTE_COSECHA : "entrega"
    LOTE_COSECHA }o--o{ LOTE_VINO : "se elabora en"
    LOTE_VINO ||--o{ LOTE_EMBOTELLADO : "se embotella en"
    PRODUCTO ||--o{ LOTE_EMBOTELLADO : "es de"
    LOTE_EMBOTELLADO ||--o{ UNIDAD : "genera"
    LOTE_EMBOTELLADO ||--o{ DOCUMENTO : "respalda"
    LOTE_EMBOTELLADO ||--o{ EVENTO : "registra"
    UNIDAD ||--o{ ESCANEO : "recibe"
```

| Entidad | Qué es | Cuándo se crea | Ejemplo |
| --- | --- | --- | --- |
| Bodega | La empresa cliente | Al darse de alta en VinoTrack | Bodega Los Andes S.A., INV C-12345 |
| Finca | Proveedor de uva (propia o de terceros) | Una vez, al sumar un proveedor | Finca El Algarrobo, Tupungato |
| Cepa | Varietal (catálogo global) | Precargado; la bodega solo elige | Malbec, Torrontés |
| Producto (SKU) | Un vino comercial con su etiqueta | Una vez por vino que vende la bodega | "Los Andes Reserva Malbec 750 ml" |
| Lote de cosecha | Una entrega de uva de una finca | En cada entrega en vendimia | 20.000 kg Malbec, 12/03/2026 |
| Lote de vino (granel) | Vino en tanque o barrica, antes de embotellar | Al iniciar la elaboración | Tanque T-07, Malbec 2026 |
| Lote de embotellado | Una tirada de botellas de un producto | En cada embotellado | L-2026-0412, 6.000 botellas |
| Unidad | Una botella con su código único | Automático, al cerrar el lote de embotellado | L-2026-0412-000153 |

**El lote que importa para la etiqueta y para la UE es el lote de embotellado.** Un mismo producto tiene muchos lotes de embotellado a lo largo del año, y cada uno tiene su propio análisis, fecha y cantidad.

## 2. Circuito completo

```mermaid
flowchart TD
    A[Alta de bodega y fincas] --> B[Alta de producto / SKU<br/>cepa, formato, etiqueta]
    B --> C[Vendimia: lote de cosecha<br/>finca confirma la entrega]
    C --> D[Elaboración: lote de vino<br/>insumos, crianza]
    D --> E[Análisis de laboratorio / INV]
    E --> F[Crear lote de embotellado<br/>producto + lote de vino + cantidad]
    F --> G[Generar códigos únicos<br/>uno por botella]
    G --> H[Imprimir etiquetas o stickers QR]
    H --> I[Embotellado y cierre de lote<br/>se activan los códigos]
    I --> J[Anclaje en Stellar<br/>hash del lote + raíz Merkle de códigos]
    J --> K[Exportación: VI-1, importador]
    K --> L[Consumidor escanea QR]
    L --> M[Página pública: e-label UE,<br/>origen, cadena, verificación]
```

### Paso 1. Alta de la bodega

- Razón social, CUIT, número de inscripción en el INV y dirección.
- VinoTrack le crea una cuenta en Stellar (custodiada y con comisiones patrocinadas): la bodega nunca maneja cripto.
- Invita a sus proveedores (fincas, tonelería, laboratorio, fabricante de corchos). Cada uno, si acepta, recibe su propia cuenta para firmar (nivel 3).

### Paso 2. Alta de cepa y producto

- **Cepa:** se elige de un catálogo cerrado (Malbec, Cabernet Sauvignon, Bonarda, Torrontés, etc.). No se carga a mano, para evitar errores.
- **Producto:** se define una vez y sirve para todos sus lotes futuros:
  - Nombre comercial y marca.
  - Composición: cepa única o corte con porcentajes.
  - Formato: 750 ml, 375 ml, magnum.
  - Indicación Geográfica (Valle de Uco, Cafayate, etc.).
  - Plantilla de la etiqueta electrónica UE: ingredientes, alérgenos y valores nutricionales base.
  - Fotos, descripción y notas de cata (van en la sección comercial, no en la e-label).

### Paso 3. Vendimia y elaboración

- Cada entrega de uva crea un **lote de cosecha**: finca, cepa, kilos, fecha, grado Brix. Si la finca firma, el dato pasa a nivel 3.
- Uno o varios lotes de cosecha se combinan en un **lote de vino** (tanque o barrica). Se registran insumos enológicos, crianza y movimientos.
- La relación es de muchos a muchos: un tanque puede mezclar uva de varias fincas, y una cosecha puede repartirse en varios tanques. Se guarda el porcentaje de cada aporte.

### Paso 4. Análisis

- El laboratorio o el INV carga el análisis del lote de vino (alcohol, acidez total y volátil, SO₂ total, extracto seco).
- El PDF se guarda en VinoTrack y su hash va a Stellar. Si el laboratorio firma con su cuenta, el dato es de nivel 4.

### Paso 5. Crear el lote de embotellado

Es el paso central: **cada embotellado es un lote nuevo**, aunque sea el mismo vino de siempre.

La bodega completa un formulario:

| Campo | Ejemplo | Nota |
| --- | --- | --- |
| Producto (SKU) | Los Andes Reserva Malbec 750 ml | Trae cepa, IG y plantilla de e-label |
| Lote(s) de vino de origen | Tanque T-07 (100%) | Trae cosecha, fincas, insumos y análisis |
| Cantidad planificada | 6.000 botellas | Define cuántos códigos se generan |
| Fecha de embotellado | 15/04/2026 |  |
| Añada | 2026 |  |
| Graduación alcohólica | 13,5% vol | Viene del análisis; no se tipea |
| Valores nutricionales finales | 83 kcal / 100 ml | Calculados o del laboratorio |
| Fecha de consumo preferente | Solo aceite de oliva | El vino no lleva vencimiento en la UE |
| Materiales secos | Corcho lote X, botella lote Y | Proveedor + lote de cada uno |

Al guardar, el sistema asigna un número de lote con formato fijo, por ejemplo `L-2026-0412` (año + correlativo). Ese número va impreso en la botella, como exige la UE.

### Paso 6. Generar códigos e imprimir etiquetas

Hay dos formas de resolver la relación botella–lote, según el plan y el tipo de vino:

**Opción A: QR por lote (plan básico).**

- Un solo QR para todo el lote, impreso en la etiqueta o en la contraetiqueta junto al número de lote.
- Se imprime con la etiqueta normal: la imprenta recibe un solo archivo.
- Desventaja: no sirve contra falsificaciones.

**Opción B: QR único por botella (plan profesional y premium).**

- El sistema genera N códigos (cantidad planificada + 2% de margen por roturas).
- Cada código es un identificador aleatorio no adivinable, no un número correlativo, para que nadie pueda inventar códigos válidos.
- Hay tres formas de imprimirlos:
  1. **Rollo de stickers pre-serializado:** VinoTrack exporta un archivo (CSV o PDF) y una imprenta de datos variables imprime el rollo. El sticker se pega en la contraetiqueta o la cápsula en la línea de embotellado. Es la opción más simple para bodegas chicas.
  2. **Impresión en línea:** una impresora térmica o láser en la línea de embotellado imprime cada código en la etiqueta mientras pasa. Requiere integración con la máquina.
  3. **Tags NFC pre-codificados:** igual que el rollo, pero con chips. Para alta gama.
- Los códigos nacen en estado `generado` y **no funcionan hasta que se activa el lote**. Si se roban stickers sin usar, no sirven.

### Paso 7. Cierre del lote y activación

- Al terminar el embotellado, la bodega confirma la **cantidad real** (por ejemplo, 5.940 botellas).
- Los códigos usados pasan a `activo`; los sobrantes o rotos se marcan `anulado`.
- Opcional: escanear el primer y el último sticker del rollo para activar ese rango exacto.
- El lote queda **cerrado**: sus datos ya no se pueden editar. Cualquier corrección posterior es un evento nuevo que queda visible en el historial.

### Paso 8. Anclaje en Stellar

No se registra cada botella como una transacción aparte: sería caro e innecesario.

- Se arma un JSON canónico con todos los datos del lote, se calcula su hash (SHA-256) y se ancla en Stellar.
- Con todos los códigos activos se arma un **árbol de Merkle**, y solo su raíz va a Stellar. Una sola transacción prueba la existencia de las 5.940 botellas.
- Para verificar una botella, la página muestra la *prueba de Merkle* de ese código contra la raíz registrada.
- Cada evento posterior (exportación, VI-1, auditoría) es otro registro firmado que apunta al hash del lote.
- Costo: unas pocas transacciones por lote, una fracción de centavo de dólar en total.

```mermaid
sequenceDiagram
    participant B as Bodega (panel)
    participant API as Backend VinoTrack
    participant DB as Base de datos
    participant S as Stellar / Soroban
    B->>API: Cerrar lote L-2026-0412 (5.940 u.)
    API->>DB: Marcar códigos activos / anulados
    API->>API: Hash del lote + raíz Merkle
    API->>S: register_batch(hash, merkle_root, bodega)
    S-->>API: tx_id
    API->>DB: Guardar tx_id en el lote
    API-->>B: Lote cerrado y anclado
```

### Paso 9. Exportación

- Se carga el VI-1 (número, fecha y PDF), el importador y el embarque.
- Se puede marcar en qué rango de códigos va cada envío, para detectar luego botellas escaneadas fuera de su mercado.

### Paso 10. Escaneo del consumidor

- El QR abre una dirección del tipo `vinotrack.app/v/{codigo}` (o `/l/{lote}` en la opción A).
- La página muestra, en este orden:
  1. Estado de autenticidad ("Botella auténtica – primer escaneo" o una alerta).
  2. Etiqueta electrónica UE, en el idioma del navegador y sin publicidad.
  3. Producto: bodega, vino, cepa, añada, IG, lote y fecha de embotellado.
  4. Cadena de suministro con el nivel de verificación de cada dato.
  5. Botón "Verificar en Stellar" con el enlace a la transacción.
- Cada escaneo guarda código, fecha y país aproximado (sin datos personales) y alimenta la detección de clones.

## 3. Estados

| Objeto | Estados |
| --- | --- |
| Lote de embotellado | borrador → en embotellado → cerrado → anclado → exportado (o retirado) |
| Unidad (botella) | generado → activo → escaneado → abierto (o anulado, o sospechoso) |
| Documento o evento | cargado → firmado por tercero → anclado (o revocado) |

Si hay un problema sanitario, la bodega marca el lote como **retirado** y todas sus botellas muestran una alerta al escanearse.

## 4. Arquitectura sugerida para el MVP

| Capa | Tecnología sugerida | Función |
| --- | --- | --- |
| Panel de la bodega | Next.js o React | Altas, lotes, impresión, documentos |
| Página pública del QR | Next.js (renderizado en servidor, rápida en celulares) | e-label, cadena, verificación |
| Backend / API | Node.js (NestJS) o Python (FastAPI) | Lógica, hashes, Merkle, firmas |
| Base de datos | PostgreSQL | Datos completos y códigos |
| Archivos | S3 o equivalente | PDFs de análisis, VI-1, certificados |
| Blockchain | Stellar + contrato Soroban (Rust) | Registro de lotes, eventos y firmas |
| Cuentas | Cuentas custodiadas + fee sponsorship | Nadie necesita XLM |

### Contrato Soroban mínimo

- `register_actor(address, rol)`: alta de bodega, finca, laboratorio o auditor.
- `register_batch(batch_id, data_hash, merkle_root)`: lo firma la bodega.
- `add_event(batch_id, event_hash, tipo)`: eventos de cualquier etapa.
- `attest(batch_id, event_hash)`: un tercero confirma un dato (sube el nivel de verificación).
- `revoke(batch_id, event_hash)`: anula un certificado o retira un lote.
- `get_batch(batch_id)`: lectura pública para verificar.

## 5. Orden de desarrollo sugerido

1. Modelo de datos y panel: bodega, producto y lote de embotellado.
2. Página pública con QR por lote y e-label UE (ya es vendible).
3. Anclaje del hash del lote en Stellar (testnet primero).
4. Códigos únicos por botella, exportación para imprenta y árbol de Merkle.
5. Invitación y firma de proveedores (nivel 3).
6. Laboratorios y auditores (nivel 4), detección de clones y retiro de lotes.

## 6. API REST (stack elegido: Express + TypeScript, SQLite dev → Postgres prod)

Las rutas públicas no llevan tracking (Reg. (UE) 2021/2117); los escaneos van
a un endpoint separado. Spec de rutas completa en `backend/openapi.yaml`.

| Método | Ruta | Descripción |
| --- | --- | --- |
| POST | `/wineries` | Alta de bodega (+ cuenta Stellar custodiada) |
| POST | `/actors` | Alta de finca/proveedor/lab/auditor/importador |
| POST | `/products` | Alta de SKU: cepa(s), formato, IG, plantilla e-label |
| GET | `/cepas` | Catálogo cerrado de varietales |
| POST | `/harvest-lots` | Lote de cosecha (finca, cepa, kg, fecha, Brix) |
| POST | `/wine-lots` | Lote de vino: mezcla de cosechas con % + insumos/crianza |
| POST | `/wine-lots/:id/analysis` | Análisis lab/INV → hash del PDF a Stellar |
| POST | `/bottling-lots` | Crear lote de embotellado (nº `L-AAAA-NNNN`) |
| POST | `/bottling-lots/:id/codes` | Generar códigos únicos (cantidad + 2%) |
| POST | `/bottling-lots/:id/close` | Cierre: cantidad real, activa códigos |
| POST | `/bottling-lots/:id/anchor` | Hash del lote + raíz Merkle → `register_batch` |
| POST | `/events` | Evento de cualquier etapa (apunta al lote) |
| POST | `/events/:id/attest` | Tx firmada por tercero → sube nivel |
| POST | `/events/:id/revoke` | Anula certificado o retira lote |
| GET | `/bottling-lots/:id` | Vista completa: cosechas, eventos, docs, niveles |
| GET | `/bottling-lots/:id/elabel` | e-label UE (ingredientes, nutrición/100 ml, alérgenos) |
| GET | `/bottling-lots/:id/qr` | QR por lote (`/l/:lote`) o tira de códigos |
| GET | `/bottling-lots/:id/qr.pdf` | Hoja imprimible para imprenta |
| GET | `/bottling-lots/:id/codes.csv` | Export para imprenta de datos variables |
| GET | `/l/:lot` | Página pública — opción A (QR por lote) |
| GET | `/v/:code` | Página pública — opción B (código por botella) + prueba Merkle |
| GET | `/v/:code/verify` | Re-hash + prueba Merkle vs raíz on-chain → `{verified, txUrl}` |
| POST | `/v/:code/scan` | Evento de escaneo (país aprox, device) → anti-clone |

## 7. Estructura de carpetas

```
vinotrack/
├── spec técnica.md             # ESTE DOCUMENTO — spec canónica
├── contracts/batch_registry/   # Soroban (Rust): §4 "Contrato Soroban mínimo"
├── backend/                    # Express + TS: rutas §6, openapi.yaml, src/
├── frontend/                   # React + Vite: panel + página pública QR
├── docs/                       # ARCHITECTURE.md, TASKS.md
└── assets/                     # logos, plantillas QR
```

Nota de stack: la §4 sugiere Next.js/NestJS/Postgres/S3 como destino. El MVP
arranca con React+Vite y Express+SQLite (ya scaffolded); se migra a Postgres
y almacenamiento S3-compatible para producción. Si la página pública necesita
SSR/SEO, `/v` y `/l` pueden pasar a Next.js sin tocar el resto.

## 8. Verificación

1. `payload_hash = sha256(canonical_json)` con claves ordenadas, UTF-8
   (`backend/src/services/hash.ts`).
2. Códigos por botella → árbol de Merkle → raíz on-chain (`merkle.ts`).
3. "Verificar en Stellar": la página re-hashea lo mostrado y pide la prueba
   de Merkle del código → match contra la raíz anclada + link a Stellar Expert.
4. Documentos (VI-1, análisis): `doc_hash = sha256(pdf)` anclado al lote.
