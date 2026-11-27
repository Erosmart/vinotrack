# VinoTraza – Trazabilidad verificable de vinos sobre Stellar

*Nombre provisorio. Descripción general del proyecto.*

## Resumen

VinoTraza es una plataforma SaaS para bodegas argentinas (Mendoza, Cafayate, San Juan, Patagonia, etc.) que registra la cadena de suministro de cada lote de vino, la ancla en la blockchain de Stellar y la muestra al importador y al consumidor a través de un simple código QR en la botella.

El QR lleva a una página pública con:

- La **etiqueta electrónica** que exige la Unión Europea (ingredientes y valores nutricionales).
- Los **datos del producto**: bodega, varietal, cosecha, región, lote y fecha de embotellado.
- La **cadena de suministro** del lote: qué insumos se usaron, de qué proveedores, y con qué nivel de verificación está respaldado cada dato.
- Los **documentos de exportación**, como el VI-1 y el análisis del INV, con un sello verificable en blockchain.

## El problema

- Para exportar a la UE, una bodega tiene que juntar información dispersa: análisis de laboratorio, certificado VI-1, número de lote, etiqueta con ingredientes y nutrición y registros de proveedores. Hoy todo eso vive en PDFs, planillas y mails.
- La trazabilidad que pide la ley es mínima ("un paso atrás, un paso adelante"). Nadie tiene una vista completa de la cadena de un vino, y el importador o el consumidor no puede comprobar nada.
- Lo que dice una bodega sobre su producto (origen, insumos, certificaciones) es autodeclarado y no se puede verificar.

## La solución

Una plataforma donde cada actor de la cadena registra eventos sobre un lote, y donde **cada dato muestra quién lo respalda**. La huella digital (hash) de cada registro y documento se ancla en Stellar, de modo que nadie, ni siquiera VinoTraza, puede modificarlo después sin que se note.

## Niveles de verificación

Es el corazón del producto. Cada dato de la cadena muestra un nivel de confianza:

| Nivel | Nombre | Quién respalda el dato | Ejemplo |
| --- | --- | --- | --- |
| 1 | Autodeclarado | Solo la bodega | "Usamos uva de la finca X en Luján de Cuyo" |
| 2 | Documentado | La bodega, con un documento adjunto | Factura o remito del proveedor de uva |
| 3 | Confirmado por el proveedor | El proveedor firma el registro con su propia cuenta de Stellar | La finca confirma que entregó 20.000 kg de Malbec el 12/03 |
| 4 | Certificado por un tercero | Laboratorio, certificadora u organismo oficial | Análisis del INV, certificación orgánica, Indicación Geográfica |

El consumidor ve en la página un indicador simple (por ejemplo, de una a cuatro marcas) y puede abrir el detalle. A medida que más proveedores se suman y confirman lo que entregaron, la red se vuelve más valiosa: así se arma la trazabilidad **punto a punto**.

## Qué información se registra por lote

### Identificación del producto

- Bodega: razón social, CUIT, número de inscripción en el INV y dirección.
- Marca y nombre del vino.
- Varietal o corte (con porcentajes).
- Año de cosecha.
- Región e Indicación Geográfica (por ejemplo, Valle de Uco, Mendoza; Cafayate, Valles Calchaquíes, Salta).
- Número de lote y fecha de embotellado.
- Graduación alcohólica y volumen.

*Nota: la UE no exige fecha de vencimiento para el vino. Lo que corresponde mostrar es el lote y la fecha de embotellado.*

### Etiqueta electrónica UE

Obligatoria para vinos que se venden en la Unión Europea:

- Lista de ingredientes, incluidos aditivos como los sulfitos.
- Declaración nutricional: valor energético, grasas, hidratos de carbono, azúcares, proteínas y sal (por 100 ml).
- Alérgenos destacados (por ejemplo, "contiene sulfitos").
- Sin contenido de marketing en esta sección, como exige la norma. La historia y la información comercial van en una sección separada.

### Cadena de suministro (insumos y proveedores)

- **Uva:** finca o productor, ubicación, varietal, kilos y fecha de entrega.
- **Elaboración:** levaduras, enzimas, clarificantes y otros aditivos enológicos (proveedor y lote).
- **Crianza:** barricas (tonelería, origen del roble, tiempo de crianza).
- **Materiales secos:** botellas, corchos o tapas, etiquetas y cajas (proveedor y lote).
- **Embotellado:** fecha, línea y cantidad de botellas del lote.

Cada uno de estos registros tiene su nivel de verificación.

### Documentación de exportación a la UE

- **Certificado VI-1** emitido por el INV: se registra su número, la fecha y el hash del documento.
- **Análisis de laboratorio** asociado al VI-1: graduación alcohólica, acidez total, acidez volátil, anhídrido sulfuroso total, etc.
- Declaración de que el vino se elaboró con prácticas enológicas aceptadas (OIV o UE).
- Datos del importador y del envío: un paso adelante en la cadena.

## Requisitos de la UE para vinos importados, en detalle

Para entrar a la UE, un vino argentino tiene que cumplir cinco bloques de requisitos. VinoTraza puede guardar la prueba de cada uno. *Esta lista es de referencia: hay que confirmarla con el INV, un despachante y el importador antes de usarla comercialmente.*

### 1. Etiqueta física (en la botella)

| Mención | Obligatoria | Qué registra VinoTraza |
| --- | --- | --- |
| Categoría del producto ("vino") | Sí | Categoría del lote |
| Graduación alcohólica (% vol) | Sí | Valor del análisis del INV (nivel 4) |
| País de origen ("Producto de Argentina") | Sí | Origen de la uva confirmado por las fincas |
| Volumen nominal (ml) | Sí | Formato del lote |
| Embotellador e importador (nombre y dirección) | Sí | Datos de la bodega y del importador |
| Número de lote | Sí | Identificador único del lote |
| Alérgenos (sulfitos y, si se usaron, clarificantes de huevo o leche) | Sí | Insumos de elaboración declarados |
| Valor energético (kcal) | Sí | Dato calculado o de laboratorio |
| Indicación Geográfica (por ejemplo, Valle de Uco) | Si se usa | Fincas dentro del área + registro de la IG |
| Varietal y añada | Optativas, con reglas de porcentaje mínimo | Kilos por varietal y por cosecha |

### 2. Etiqueta electrónica (por QR)

- Lista completa de ingredientes, en orden y con los aditivos por categoría.
- Declaración nutricional completa por 100 ml.
- En el idioma del país donde se vende.
- Sin publicidad ni recolección de datos del usuario en esa página.

### 3. Documentación de importación

- **Documento VI-1**, emitido por el INV, con certificado y análisis. Los datos analíticos habituales son el grado alcohólico adquirido y total, el extracto seco total, la acidez total, la acidez volátil y el anhídrido sulfuroso total.
- Hay excepciones para envíos chicos: el volumen exacto hay que confirmarlo.
- Factura comercial, packing list y documentos de transporte.

### 4. Composición y seguridad alimentaria

- **Prácticas enológicas autorizadas** (OIV o UE): qué aditivos y tratamientos se usaron.
- **Límites de residuos de plaguicidas** en la uva: registros de aplicaciones en la finca.
- **Contaminantes** como el plomo o la ocratoxina A.
- **Materiales en contacto con el vino** (botellas, corchos, tapas, tanques): declaración de conformidad de cada proveedor.

### 5. Trazabilidad legal

- Registro de proveedores (un paso atrás) y de clientes (un paso adelante).
- Capacidad de identificar y retirar rápido un lote del mercado.

Cada fila de estas listas puede ser un registro con su nivel de verificación. Por ejemplo, la declaración de conformidad del fabricante de corchos es un dato de nivel 3 si la firma él mismo.

## Cadena de suministro punto a punto

Cada etapa es un evento firmado en Stellar, y cada evento apunta al anterior. Así se forma una cadena continua desde el viñedo hasta la góndola.

| Etapa | Quién registra | Datos clave | Nivel máximo posible |
| --- | --- | --- | --- |
| 1. Viñedo | Finca o productor | Ubicación (coordenadas), varietal, hectáreas, aplicaciones de agroquímicos, riego | 3 (o 4 con certificación orgánica) |
| 2. Cosecha y entrega | Finca + bodega | Fecha, kilos, varietal, grado Brix, remito, Declaración de Cosecha del INV | 4 |
| 3. Elaboración | Bodega + proveedores de insumos | Tanque, levaduras, enzimas, clarificantes, sulfitos (proveedor y lote de cada uno) | 3 |
| 4. Crianza | Bodega + tonelería | Barricas (origen del roble, tostado, usos), meses de crianza | 3 |
| 5. Análisis | Laboratorio o INV | Análisis fisicoquímico, certificado de libre circulación o de exportación | 4 |
| 6. Embotellado | Bodega + proveedores de materiales secos | Fecha, lote, cantidad, botellas, corchos, etiquetas (con declaración de conformidad) | 3 |
| 7. Exportación | Bodega + INV + despachante | VI-1, factura, contenedor, fecha de embarque | 4 |
| 8. Importación y distribución | Importador europeo | Fecha de ingreso, depósito, distribuidores o comercios | 3 |
| 9. Consumidor | Quien escanea el QR | Escaneos: lugar aproximado y fecha | — |

Si un eslabón no participa, el dato queda en nivel 1 o 2 y la página lo muestra con transparencia. **Lo que se ve no es "todo verificado" o "nada verificado", sino cuánto de la cadena está respaldado.**

## Autenticidad de la botella (anti-falsificación)

La blockchain prueba que un dato no se alteró, pero no que la botella que tenemos en la mano sea la original. Para eso hace falta un **vínculo físico** entre la botella y su registro.

### Opciones de identificación, de menor a mayor seguridad

| Opción | Cómo funciona | Seguridad | Costo estimado por botella |
| --- | --- | --- | --- |
| QR por lote | Un mismo QR para todo el lote | Baja: se copia fácil | Casi nulo |
| QR único por botella | Cada botella tiene su código serializado | Media: detecta copias por escaneos repetidos | Centavos |
| QR único + código oculto | Un segundo código bajo la cápsula o un raspadito, que solo se ve al abrir | Media-alta | Centavos |
| Tag NFC | Chip con un identificador que no se puede clonar fácil, leído con el celular | Alta | Entre US$ 0,10 y 0,50 (a confirmar con proveedores) |
| NFC anti-apertura | El chip detecta si se rompió el precinto o la cápsula | Muy alta | Más de US$ 0,50 (a confirmar) |

### Funcionalidades de autenticación

- **Detección de clones:** si el mismo código se escanea en Mendoza y en Shanghái el mismo día, se marca como sospechoso.
- **Estado de la botella en Stellar:** "en bodega", "exportada", "vendida" o "abierta". Una botella marcada como abierta no puede volver a aparecer como nueva.
- **Primer escaneo del consumidor:** quien abre la botella la registra como consumida, y así se evita la reutilización del envase.
- **Alerta a la bodega** cuando aparecen patrones raros (muchos escaneos, países fuera de su red de distribución).
- **Mensaje claro al consumidor:** "Botella auténtica, primer escaneo" o "Atención: este código ya fue escaneado 47 veces".

### Dónde conviene ofrecerla

- **Vinos de alta gama** y de exportación a Asia, donde la falsificación es más común.
- **Aceite de oliva extra virgen premium**, donde el fraude por mezcla con aceites más baratos es frecuente.
- Para vinos de precio bajo y medio alcanza con el QR por lote; la autenticación por botella sería un adicional pago.

## Cómo funciona (técnico, simplificado)

- Los datos completos y los documentos se guardan en la base de datos de VinoTraza.
- En la blockchain de Stellar se guarda solo la **huella digital (hash)** de cada registro, con la fecha y la firma de quien lo cargó. Es barato y no expone datos comerciales sensibles.
- Cada actor (bodega, proveedor, laboratorio) tiene su propia cuenta de Stellar. VinoTraza paga las comisiones de red mediante patrocinio, así que nadie necesita tener criptomonedas ni saber de blockchain.
- Un contrato en Soroban vincula los registros de un lote con sus firmas y su nivel de verificación.
- La página pública del QR tiene un botón "Verificar en blockchain" que compara el dato mostrado con el hash registrado.

## Auditoría y certificaciones éticas y de calidad

VinoTraza quiere que cada vino pueda probar, de forma verificable, que cumple con estándares éticos, sociales y de calidad. La idea es parecida a lo que hacen Fairtrade con el chocolate o el Proceso de Kimberley con los diamantes. El resultado de cada auditoría se firma y se ancla en Stellar, y se muestra en el QR como un dato de nivel 4.

### Qué se puede auditar y certificar

| Área | Ejemplos de lo que se verifica |
| --- | --- |
| Trabajo | Ausencia de trabajo infantil y de trabajo forzoso, trabajadores registrados, condiciones de seguridad en finca y bodega |
| Comercio justo | Precio justo pagado al productor de uva o aceituna, pagos en tiempo |
| Ambiente | Uso de agua, huella de carbono, manejo de residuos, uso de agroquímicos |
| Producción | Orgánico, biodinámico, vegano (sin clarificantes animales) |
| Origen y calidad | Indicación Geográfica, análisis de laboratorio, aceite extra virgen real |

### Hoja de ruta: de plataforma a ente auditor

1. **Fase 1, alianza con auditores acreditados.** VinoTraza no certifica: trabaja con certificadoras y auditores ya acreditados, que cargan y firman sus resultados en la blockchain con su propia cuenta. VinoTraza cobra por la plataforma y puede cobrar una comisión por cada auditoría que se gestione por ella.
2. **Fase 2, protocolo propio de verificación.** Se crea un sello propio, por ejemplo "Verificado VinoTraza", basado en criterios públicos. Las inspecciones las siguen haciendo terceros acreditados con ese protocolo, y VinoTraza administra el sello.
3. **Fase 3, ente certificador propio.** VinoTraza se acredita como organismo de certificación de productos (en Argentina, ante el OAA y bajo la norma ISO/IEC 17065) y audita y certifica en forma directa.

### Credibilidad e independencia

- Si la misma empresa vende la plataforma y certifica, puede haber conflicto de interés. Por eso, en la fase 3 el área de certificación tiene que funcionar separada de la comercial, con auditores independientes y criterios publicados.
- Cada auditoría en la blockchain guarda quién auditó, cuándo, con qué estándar, el resultado y la fecha de vencimiento del certificado.
- Si un certificado se suspende o se vence, el estado cambia en Stellar y el QR lo muestra al instante.

### Ingresos que suma la auditoría

- Comisión por auditoría gestionada (fase 1).
- Licencia de uso del sello propio (fase 2).
- Honorarios por auditoría y certificación directa (fase 3).

## Funcionalidades a futuro

Cuatro líneas que aprovechan los datos y los pagos de Stellar para sumar ingresos después del MVP.

### 1. Tokenización de barricas y preventa

- La bodega emite tokens que representan una parte de una barrica o de una cosecha antes de embotellarla (al estilo *en primeur*).
- El comprador paga hoy y recibe las botellas, o puede revender su token, cuando el vino está listo.
- La bodega se financia sin pedir un préstamo, y el token está atado a un lote trazado.
- Ingreso para VinoTraza: comisión sobre cada preventa. *Ojo: puede considerarse una oferta de valores, así que hay que revisarlo con un abogado y con la CNV.*

### 2. Pagos a productores en USDC

- Cuando la finca confirma la entrega de uva o aceituna (evento firmado), la bodega le paga en USDC sobre Stellar.
- El pago queda vinculado al evento de entrega: sirve como prueba de pago en tiempo y de precio justo para las auditorías.
- El productor puede convertirlo a pesos con anchors locales de Stellar.
- Ingreso: una comisión chica por pago.

### 3. Inteligencia de mercado con los escaneos

- Cada escaneo del QR deja la ubicación aproximada, la fecha y el tipo de dispositivo, sin datos personales.
- Panel para la bodega: en qué países y ciudades se toman sus vinos, cuánto tardan en venderse después del embotellado y qué etiquetas generan más interés.
- Detecta ventas fuera de la red de distribución acordada (mercado gris).
- Ingreso: módulo pago dentro del plan Profesional o Corporativo.
- *Fuera de la sección de la etiqueta electrónica UE, que no puede recolectar datos de usuarios.*

### 4. Club de beneficios para el consumidor

- Quien escanea una botella auténtica suma puntos, que pueden ser un token en Stellar.
- Los puntos se canjean por descuentos, visitas a bodegas, catas o vinos exclusivos.
- La bodega obtiene un canal directo con el consumidor (con su consentimiento), y el escaneo refuerza la anti-falsificación.
- Ingreso: cuota por bodega participante o comisión sobre los canjes.

## Modelo de negocio

Suscripción mensual fija para la bodega:

| Plan | Para quién | Incluye |
| --- | --- | --- |
| Básico | Bodegas chicas | Etiqueta electrónica UE, QR por lote, datos del producto, hasta X lotes por año |
| Profesional | Bodegas medianas exportadoras | Todo lo anterior, más cadena de suministro completa, proveedores invitados, documentos VI-1 y estadísticas de escaneos |
| Corporativo | Grupos bodegueros y cámaras | Lotes ilimitados, integración con sus sistemas (ERP), soporte dedicado y marca propia |

- **Los proveedores se suman gratis:** su confirmación aumenta el valor para la bodega que paga y genera efecto red.
- **Ingresos adicionales posibles:** QR seriados por botella o tags NFC anti-apertura, y convenios con cámaras o Indicaciones Geográficas para todos sus socios.

## Propuesta de valor

- **Para la bodega:** cumple la etiqueta electrónica de la UE y ordena su documentación de exportación en un solo lugar. Además, se diferencia con información verificable.
- **Para el importador:** recibe datos de origen y documentos que puede verificar sin depender de mails ni PDFs.
- **Para el consumidor:** con un QR ve de dónde viene el vino, quién participó y qué está certificado.

## Aclaración importante

La UE **no exige** blockchain. La trazabilidad legal se cumple con registros de proveedores y clientes, el número de lote y el VI-1. VinoTraza no reemplaza esos requisitos: los **organiza y les suma una capa de verificación** que hoy no existe. Por eso conviene venderlo como diferenciación y orden, no como obligación legal.

## Próximos pasos

1. Validar con 5 a 10 bodegas exportadoras de Mendoza y Salta.
2. Construir un MVP: carga de lotes, etiqueta electrónica, QR y anclaje en Stellar.
3. Sumar a un laboratorio o certificadora como primer verificador de nivel 4.
4. Presentarse al Stellar Community Fund para buscar financiamiento.
5. Más adelante: extenderlo al aceite de oliva premium (La Rioja, Catamarca, San Juan).
