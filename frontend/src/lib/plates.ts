import type { Cultivar } from "./types";

// Láminas del Herbario — arte público del dominio (Viala & Vermorel,
// Ampélographie) recortado localmente. Ver public/plates/CREDITS.md.
export interface Plate {
  id: string;
  cultivar: Cultivar;
  src: string;
  alt: string;
  synonym: string;
  folio: string;
  caption: string;
  // Focos de los detalles del diálogo (object-position): hoja arriba,
  // racimo abajo — medidos sobre el arte recortado, no estirados.
  crops: { hoja: string; racimo: string };
}

export const PLATES: Record<string, Plate> = {
  malbec: {
    id: "malbec",
    cultivar: "Malbec",
    src: "/plates/malbec-cot.webp",
    alt: "Lámina botánica del Côt (Malbec): racimo de uvas y hojas de vid, dibujo entintado sobre papel",
    synonym: "Côt / Malbec",
    folio: "Lám. I",
    caption: "Racimo y pámpanos del Côt, según la Ampélographie.",
    crops: { hoja: "39% 31%", racimo: "68% 70%" },
  },
  chardonnay: {
    id: "chardonnay",
    cultivar: "Chardonnay",
    src: "/plates/chardonnay.webp",
    alt: "Lámina botánica del Chardonnay (Pinot blanc): racimo de uvas y hojas de vid, dibujo entintado sobre papel",
    synonym: "Pinot blanc / Chardonnay",
    folio: "Lám. II",
    caption: "Racimo y pámpanos del Chardonnay, según la Ampélographie.",
    crops: { hoja: "43% 31%", racimo: "57% 68%" },
  },
};

export function plateFor(product: string): Plate {
  return PLATES[product.toLowerCase()] ?? PLATES.malbec;
}

// Variante SIN fallback: cepas sin lámina conocida devuelven null para
// que la UI pinte una fila neutra — nunca ilustrar Malbec como si fuera
// la variedad real.
export function plateForOpt(product: string | null | undefined): Plate | null {
  if (!product) return null;
  return PLATES[product.toLowerCase()] ?? null;
}
