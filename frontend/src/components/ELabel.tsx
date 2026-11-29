import { useMemo, useState } from "react";
import type { Per100ml } from "../lib/types";

// Etiqueta electrónica renderizada desde el payload CONGELADO del lote —
// los mismos valores que entraron al data_hash. Los mg almacenados se
// muestran en gramos sin alterar el hash; los textos de ingredientes y
// alérgenos quedan en el idioma declarado (etiquetado, no traducidos).

export type ELabelPayload = {
  lang?: string;
  ingredients?: string[];
  allergens?: string[];
  per100ml?: Per100ml | Record<string, number>;
};

const LANGS = ["es", "en", "it", "fr", "pt", "de"] as const;

const T: Record<string, Record<string, string>> = {
  es: {
    title: "Información de la etiqueta",
    per100: "Valores nutricionales por 100 ml",
    energy: "Energía",
    fat: "Grasas",
    saturates: "de las cuales saturadas",
    carbs: "Hidratos de carbono",
    sugars: "de los cuales azúcares",
    protein: "Proteínas",
    salt: "Sal",
    ingredients: "Ingredientes",
    allergens: "Contiene",
    sourceLang: "texto original declarado",
    declared: "Datos declarados por la bodega — sin certificación externa.",
    kj: "kJ", kcal: "kcal", g: "g",
  },
  en: {
    title: "Label information",
    per100: "Nutrition values per 100 ml",
    energy: "Energy",
    fat: "Fat",
    saturates: "of which saturates",
    carbs: "Carbohydrates",
    sugars: "of which sugars",
    protein: "Protein",
    salt: "Salt",
    ingredients: "Ingredients",
    allergens: "Contains",
    sourceLang: "original declared text",
    declared: "Data declared by the winery — no external certification.",
    kj: "kJ", kcal: "kcal", g: "g",
  },
  it: {
    title: "Informazioni sull'etichetta",
    per100: "Valori nutrizionali per 100 ml",
    energy: "Energia",
    fat: "Grassi",
    saturates: "di cui saturi",
    carbs: "Carboidrati",
    sugars: "di cui zuccheri",
    protein: "Proteine",
    salt: "Sale",
    ingredients: "Ingredienti",
    allergens: "Contiene",
    sourceLang: "testo originale dichiarato",
    declared: "Dati dichiarati dalla cantina — nessuna certificazione esterna.",
    kj: "kJ", kcal: "kcal", g: "g",
  },
  fr: {
    title: "Informations de l'étiquette",
    per100: "Valeurs nutritionnelles pour 100 ml",
    energy: "Énergie",
    fat: "Matières grasses",
    saturates: "dont saturées",
    carbs: "Glucides",
    sugars: "dont sucres",
    protein: "Protéines",
    salt: "Sel",
    ingredients: "Ingrédients",
    allergens: "Contient",
    sourceLang: "texte original déclaré",
    declared: "Données déclarées par le domaine — aucune certification externe.",
    kj: "kJ", kcal: "kcal", g: "g",
  },
  pt: {
    title: "Informação do rótulo",
    per100: "Valores nutricionais por 100 ml",
    energy: "Energia",
    fat: "Gorduras",
    saturates: "das quais saturadas",
    carbs: "Hidratos de carbono",
    sugars: "dos quais açúcares",
    protein: "Proteínas",
    salt: "Sal",
    ingredients: "Ingredientes",
    allergens: "Contém",
    sourceLang: "texto original declarado",
    declared: "Dados declarados pela adega — sem certificação externa.",
    kj: "kJ", kcal: "kcal", g: "g",
  },
  de: {
    title: "Etiketteninformationen",
    per100: "Nährwerte pro 100 ml",
    energy: "Energie",
    fat: "Fett",
    saturates: "davon gesättigte Fettsäuren",
    carbs: "Kohlenhydrate",
    sugars: "davon Zucker",
    protein: "Eiweiß",
    salt: "Salz",
    ingredients: "Zutaten",
    allergens: "Enthält",
    sourceLang: "ursprünglich deklarierter Text",
    declared: "Von der Kellerei deklarierte Daten — keine externe Zertifizierung.",
    kj: "kJ", kcal: "kcal", g: "g",
  },
};

const NUTRI_FIELDS: { key: string; label: string; unit: "kj" | "kcal" | "g"; mg?: boolean }[] = [
  { key: "energyKj", label: "energy", unit: "kj" },
  { key: "energyKcal", label: "energyKcal", unit: "kcal" },
  { key: "fatMg", label: "fat", unit: "g", mg: true },
  { key: "saturatesMg", label: "saturates", unit: "g", mg: true },
  { key: "carbsMg", label: "carbs", unit: "g", mg: true },
  { key: "sugarsMg", label: "sugars", unit: "g", mg: true },
  { key: "proteinMg", label: "protein", unit: "g", mg: true },
  { key: "saltMg", label: "salt", unit: "g", mg: true },
];

// "energy" y "energyKcal" comparten etiqueta visible con su unidad —
// se muestran como dos filas: kJ y kcal.
const FIELD_LABEL: Record<string, string> = {
  energyKj: "energy",
  energyKcal: "energy",
  fatMg: "fat",
  saturatesMg: "saturates",
  carbsMg: "carbs",
  sugarsMg: "sugars",
  proteinMg: "protein",
  saltMg: "salt",
};

function detectLang(): string {
  const nav = typeof navigator !== "undefined" ? navigator.language ?? "es" : "es";
  const base = nav.toLowerCase().split("-")[0];
  return (LANGS as readonly string[]).includes(base) ? base : "es";
}

function fmt(value: number, unit: "kj" | "kcal" | "g", mg: boolean): string {
  const v = mg ? value / 1000 : value;
  const rounded = mg ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10;
  return `${rounded} ${unit === "g" ? "g" : unit}`;
}

export function ELabel({ payload }: { payload: ELabelPayload | null | undefined }) {
  const [lang, setLang] = useState<string>(() => detectLang());
  const t = T[lang] ?? T.es;

  const fields = useMemo(() => {
    if (!payload?.per100ml) return [] as { label: string; text: string }[];
    const p = payload.per100ml as Record<string, number>;
    return NUTRI_FIELDS
      .filter((f) => typeof p[f.key] === "number")
      .map((f) => ({
        label: `${t[FIELD_LABEL[f.key]]} (${f.unit})`,
        text: fmt(p[f.key], f.unit, !!f.mg),
      }));
  }, [payload, t]);

  if (!payload) return null;
  const srcLang = payload.lang ?? "es";

  return (
    <section className="elabel" aria-label={t.title}>
      <header className="elabel__head">
        <h3 className="elabel__titulo">{t.title}</h3>
        <div className="elabel__langs" role="group" aria-label="Idioma de la etiqueta">
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              className={`elabel__lang${lang === l ? " is-on" : ""}`}
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {fields.length > 0 && (
        <div className="elabel__nutri">
          <h4>{t.per100}</h4>
          <dl>
            {fields.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {!!payload.ingredients?.length && (
        <div className="elabel__sec">
          <h4>
            {t.ingredients}{" "}
            <span className="elabel__src">({t.sourceLang}: {srcLang.toUpperCase()})</span>
          </h4>
          <ul className="elabel__lista" lang={srcLang}>
            {payload.ingredients.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      )}

      {!!payload.allergens?.length && (
        <div className="elabel__sec">
          <h4>
            {t.allergens}{" "}
            <span className="elabel__src">({t.sourceLang}: {srcLang.toUpperCase()})</span>
          </h4>
          <p className="elabel__alergenos" lang={srcLang}>
            {payload.allergens.join(", ")}
          </p>
        </div>
      )}

      <p className="elabel__nota">{t.declared}</p>
    </section>
  );
}
