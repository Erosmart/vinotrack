# Láminas — origen y licencias

Las dos láminas usadas en el Herbario son reproducciones de obra pública
del dominio, tomadas de Wikimedia Commons y recortadas localmente para esta
demo (sin modificar el dibujo; solo se retiraron márgenes de página).

| Archivo local | Obra | Fuente |
|---|---|---|
| `malbec-cot.webp` | «Côt - Ampélographie» — Viala & Vermorel, *Ampélographie* (dominio público) | https://upload.wikimedia.org/wikipedia/commons/a/a5/C%C3%B4t_-_Amp%C3%A9lographie.jpg |
| `chardonnay.webp` | «Pinot blanc / Chardonnay - Ampélographie» — Viala & Vermorel, *Ampélographie* (dominio público) | https://upload.wikimedia.org/wikipedia/commons/2/2b/Pinot_blanc_Chardonnay_-_Amp%C3%A9lographie.jpg |

- Originales JPEG descargados en `src/` (se conservan para referencia).
- Recortes: `malbec-cot` → x30-770, y20-1090; `chardonnay` → x55-745, y8-1160
  (la lámina de Chardonnay conserva su filete de puntos original).
- Optimización: WebP q84. Se muestran con `mix-blend-mode: multiply` sobre
  papel, por lo que el blanco del papel original deja ver el fondo crema.

## Tipografías (SIL Open Font License 1.1)

En `frontend/public/fonts/`:

- **Cormorant Garamond** (roman + itálica, variable) — titulación y texto
  largo. Licencia: `OFL-cormorantgaramond.txt`.
- **Alegreya Sans** (regular, negrita, itálica) — etiquetas funcionales.
  Licencia: `OFL-alegreyasans.txt`.

Ambas proceden del repositorio google/fonts (github.com/google/fonts,
`ofl/`).
