// SPEC §9 — EU e-label (Reg. (UE) 2021/2117): ordered ingredient list with
// additives by category, full nutrition per 100 ml, highlighted allergens.
// NO marketing copy, NO tracking in this section.
export interface ELabel {
  ingredients: { name: string; category?: string }[]; // ordered
  nutritionPer100ml: {
    energyKj: number;
    energyKcal: number;
    fatG: number;
    carbsG: number;
    sugarsG: number;
    proteinG: number;
    saltG: number;
  };
  allergens: string[]; // e.g. "contains sulphites"
  language: string; // destination-market language, SPEC §7
}

export function buildELabel(_batchId: string, _lang: string): ELabel {
  // TODO: assemble from batch + elaboration records (sulphites, fining agents)
  throw new Error("not implemented");
}
