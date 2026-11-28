# Cómo sabemos que VinoTrack funciona

**Puerta de entrega:** una segunda persona crea, cierra y ancla un lote; otra, sin sesión ni wallet, escanea el QR y comprueba qué datos quedaron registrados. Refrescar la página no cambia el resultado. Un dato alterado, una caída de RPC o una clave sin permiso nunca pueden producir un éxito visual.

Este documento **es la matriz objetivo, no un informe de pruebas pasadas**. La primera implementación de G2/G3 tiene una [suite Playwright ejecutable](../tests/e2e/README.md) y [pruebas de la API](../backend/src/demo/herbario.test.ts). Corren contra un registro **local** y prueban, entre otras cosas, cierre, publicación, lectura de etiqueta y alteración de datos. No validan autorización entre bodegas, firma en Testnet ni lectura desde un teléfono físico. La galería de mockups tampoco cuenta como validación del producto.

**Responsabilidad:** Sebastián (G2/G3) escribe y ejecuta pruebas de datos, API, adaptador Stellar y navegador. G1 entrega resultados de sus pruebas Rust, ABI y despliegue; se consumen como evidencia externa. Los fallos locales de G2/G3 no se atribuyen al contrato sin reproducirlos con su ABI. La demo integrada necesita a ambos, pero la suite local G2/G3 no depende de G1 ni de Internet.

## Preparar una corrida reproducible

1. Crear una base SQLite temporal **por worker**; sembrar bodega A, operadora A, bodega B, producto y lote de vino. Reloj fijo, mismo huso y locale. Un caso no depende de que otro se haya ejecutado. Nunca resetear la base del equipo.
2. Arrancar Express y Vite reales. Autenticar a la operadora de pruebas con la misma validación de sesión que producción. Abrir otro contexto de navegador (sin cookies) para el consumidor.
3. Para CI inyectar un `Registry` de prueba **solo en servidor**: escenarios `confirmado`, `pendiente`, `timeout` y `hash distinto`, configurados por la fixture del test, no por un parámetro de la web pública. API y DB no se interceptan en el recorrido principal. Para TDD de pantallas aisladas sí se permiten respuestas HTTP controladas, identificadas como pruebas de UI.
4. Usar Playwright con selectores por rol y nombre visible (`getByRole`, `getByLabel`); esperar estado/URL o respuesta observable, nunca `sleep` fijo. Artefactos: trace al fallar, screenshot del estado final y reporte con ID de aceptación, commit y entorno. Un skip no cuenta como pase.

## Matriz E2E: accionar, no solo renderizar

Nombres de botones propuestos. G3 puede cambiar el texto con el diseño elegido; debe conservar la acción, el nombre accesible y el resultado. Los estados se confirman tras **recargar o consultar por otra vía** cuando hay escrituras.

| ID / entorno | Preparación y gesto del usuario | Aserción que debe cumplirse |
|---|---|---|
| AC-01 · local | Con sesión y lista vacía: «Nuevo lote» → elegir SKU y origen → cargar cantidad válida → «Crear». | Se abre el detalle con ID y estado borrador; volver a la lista y recargar: exactamente un lote. |
| AC-02 · local | Probar sin cantidad, con cero o negativo y con mezcla que no suma 100%; corregir y enviar. | Mensaje asociado al campo, foco recuperable, no persiste un lote inválido. Con datos corregidos sí se crea. |
| AC-03 · local | «Cerrar lote» → revisar resumen y cancelar; luego confirmar. Intentar editar después. | Cancelar no cambia el borrador. Confirmar congela cantidad y etiqueta; UI bloquea edición y API rechaza la escritura. |
| AC-04 · local | En lote cerrado: doble clic en «Anclar», actualizar mientras está pendiente; completar la confirmación del doble de cadena. | Pendiente **no** aparece verificado. Hay una sola operación y un solo registro; tras recargar aparecen anclado y su referencia de tx. |
| AC-05 · local | Simular timeout después de aceptar la tx. Desde el detalle: «Consultar estado» o «Reintentar». | Recupera la tx ya aceptada por lote + hash. No firma otra a ciegas. Si aún no hay confirmación, mantiene pendiente. |
| AC-06 · local / HTTPS | Clic en «Descargar QR»; decodificar los bytes PNG con un lector independiente. Abrir **esa URL** en contexto móvil nuevo. | El PNG apunta al lote correcto; el deep link devuelve HTML y la llamada `/api/l/...` JSON. Recarga directa funciona; nunca login ni modal de wallet. |
| AC-07 · local | Desde el QR leer ingredientes, alérgenos y nutrición por 100 ml, con teclado y en móvil de 375 px. | Se identifica «sulfitos» sin depender del color; datos de etiqueta separados de contenido comercial. No se envía `/scan` ni request a trackers; sin scroll horizontal. |
| AC-08 · local | En ficha sin verificar: «Verificar en Stellar» con payload y hash del vector coincidentes. Abrir evidencia. | Muestra **qué** coincidió, red Testnet y enlace construido con tx válida. Sin afirmar «botella original». Test del enlace local comprueba destino, no disponibilidad del explorador externo. |
| AC-09 · local | Repetir verificación cambiando **solo** la añada del payload servido, manteniendo el registro. | Muestra «Los datos no coinciden»; no hay confirmación verde ni reutilización del resultado anterior. |
| AC-10 · local | RPC caída durante la lectura; restaurarla y tocar «Reintentar». | La ficha sigue legible, verificación no disponible (distinta de discrepancia); vuelve a comprobar al reintentar. |
| AC-11 · local | Abrir código inexistente, borrador ajeno y enlace privado sin sesión; intentar acción de bodega A como operadora B. | Página pública neutra para lote no publicado/inexistente; `401/403` en operaciones privadas según corresponda. Cero mutaciones y cero datos internos en la respuesta pública. |
| AC-12 · dispositivo / Testnet | Desde despliegue HTTPS y con autorización de demo, cerrar y registrar **un lote nuevo**. Escanear el QR físico en un segundo dispositivo y tocar «Verificar». | Anotar contract ID, hash, tx confirmada, URL y captura sin claves. Contrastar con lectura independiente del contrato por CLI o RPC. No sustituir este caso con el doble de CI. |
| AC-13 · P1, condicional | Abrir invitación válida, revisar evento → firmar; repetir con firma rechazada, otro actor y token vencido/reusado. | Solo el actor autorizado sube el nivel del evento correcto, una vez y después de confirmación. Rechazo mantiene estado anterior. |
| AC-14 · P2, condicional | Si se implementan seriales: escanear activos, anulados y retirados; verificar una prueba correcta y luego otra con un hermano distinto. | Prueba válida solo para unidad activa y raíz registrada; mostrar alerta de retiro aunque el hash histórico coincida. Nunca tratar «no registrado» como «original». |

Repetir el trayecto público en Chromium móvil y WebKit móvil; en escritorio probar además foco visible, navegación con Tab/Enter, validación anunciada y contraste con axe. La emulación no reemplaza el escaneo físico de AC-12. En cada pantalla inventariar sus botones **antes** de cerrarla: cada acción habilitada tiene un caso de éxito y el fallo relevante; no alcanza con un test que comprueba que existe.

## Debajo del navegador

| Capa | Pruebas pequeñas que localizan el fallo | Dónde corre |
|---|---|---|
| Contrato G1 | Alta autorizada; denegar autoasignación y escritura por tercero usando auth real de testutils, no solo `mock_all_auths`. Registrar y leer; comparar los 32 bytes; duplicado no pisa contenido; ausente devuelve error tipado. P1: firmas ligadas al lote/evento/rol; revocar no borra la historia. | `cargo test` en `contracts/batch_registry` más build WASM con Stellar CLI compatible. Inspección de autorización y estado, no solo «no falló». |
| Datos G2/G3 | G2 (Node) y G3 (Web Crypto) deben reproducir el vector congelado **independientemente**. Cambiar orden de claves conserva hash; cambiar añada u orden de ingredientes lo cambia. Validar escala/unidades; rechazar entradas no admitidas por schema. | Vitest en cada capa. Si se agregan seriales: árboles de 1/2/3 hojas, duplicación impar y dirección izquierda/derecha explícita de cada hermano, prueba alterada y política de árbol vacío. |
| API G2 | Supertest + SQLite temporal: schemas, pertenencia a bodega, close/anchor idempotentes; dos solicitudes concurrentes no crean dos jobs; no publicar borrador ni secretos. DB y snapshot persisten entre requests. | Sin Internet, SDK detrás del puerto; test de contrato HTTP con fixtures compartidas. No usar mocks de DB para comprobar atomicidad. |
| Integración real | Build de frontend y backend, WASM y lectura de Testnet. La prueba con firma/transacción se dispara a mano, con cuentas de demo dedicadas y aprobación, **nunca por cada PR**. | H0 lectura sin mutación; H3 smoke AC-12 y video de respaldo marcado con fecha/red. |

## Secuencia de ejecución prevista

Para el corte local ya ejecutable (desde la raíz, con las dependencias de ambos paquetes y [Playwright para Python](../tests/e2e/README.md) instalados):

```text
npm --prefix backend run build
npm --prefix backend test
npm --prefix frontend run build
python tests/e2e/test_herbario.py
```

Comprobación separada que se pide **a G1** junto a la entrega de su ABI: `cargo test && stellar contract build` en `contracts/batch_registry/`. No es un comando que Sebastián necesite para arrancar el panel, la API ni su suite local.

La suite local levanta Express y el build de Vite contra SQLite temporal y usa Chromium. Próximos pasos antes del pitch: WebKit móvil, revisión de accesibilidad, autorización real del panel y el flujo de red con G1. No crear una segunda suite TypeScript solo para duplicar la de Python. En PR de G2/G3: build, API y E2E locales. Antes del pitch: mismo commit + evidencia del contrato de G1 + AC-12 manual. **No-go** para afirmar verificación en Stellar si solo pasó la verificación local.
