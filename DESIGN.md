---
name: VinoTrack — Herbario de cepas
description: Una lámina botánica para el consumidor, un cuaderno de campo para la bodega.
colors:
  papel: "#f4eedf"
  tinta: "#30271f"
  granate: "#653245"
  hoja: "#435540"
  siena: "#9a6242"
typography:
  titulo:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontWeight: 600
  etiqueta:
    fontFamily: "Alegreya Sans, sans-serif"
    fontWeight: 700
rounded:
  control: "2px"
components:
  accion:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.papel}"
    rounded: "{rounded.control}"
    padding: "12px 22px"
---

# Herbario de cepas

## Overview

Dirección 4, elegida para toda la aplicación. Una hoja permite reconocer la variedad; el folio permite identificar el lote. **No son la misma prueba:** la ilustración histórica identifica una cepa, mientras que la comprobación de huella compara datos. Ninguna certifica por sí sola lo que contiene una botella.

## Colors

El papel y la tinta sostienen la lectura. El granate señala títulos y acentos editoriales; el verde hoja acompaña anotaciones botánicas. El color más intenso debe venir de la ilustración, no de los controles. Los estados también se nombran con palabras: «borrador», «cerrado», «publicado».

## Typography

Cormorant Garamond para el nombre de la variedad y los títulos de lámina; su itálica funciona como anotación de campo. Alegreya Sans para controles, unidades y etiquetas. Mantener ingredientes y alérgenos en letra regular y permitir seleccionar/copiar datos. Las fuentes se sirven localmente.

## Layout

La portada es un pliego abierto: título e índice de acceso en una cara, espécimen a color en la otra. En el celular se conserva una sola columna y la lámina se puede ampliar. La ficha pública separa ilustración, datos del lote, etiqueta electrónica y comprobación. En el cuaderno se invierte la prioridad: identificar el lote y su próxima acción antes que ornamentar.

## Components

- **Lámina:** imagen local de la variedad, folio, leyenda y ampliación accesible. Conservar las proporciones, el crédito y la salida por teclado.
- **Registro:** filas comparables por lote; el filtro vacío debe explicar cómo volver a ver resultados.
- **Cierre:** mostrar la cantidad que se va a fijar antes de confirmar. El diseño no disfraza una escritura como navegación.
- **Evidencia:** nombrar qué datos se compararon y contra qué registro. «Coincide localmente» no se reemplaza por un sello de autenticidad.

## Do's and Don'ts

Usar los filetes, viñetas e ilustraciones para orientar la vista; no superponer texto funcional al dibujo. No reproducir toda la textura del papel detrás de una tabla si le resta contraste. Mantener la etiqueta sin marketing ni medición de escaneos. Fuentes visuales y licencias: [créditos de las láminas](frontend/public/plates/CREDITS.md). Implementación: [estilos del herbario](frontend/src/herbario.css).
