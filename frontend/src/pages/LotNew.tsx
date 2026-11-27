// Spec §2 paso 5 — crear lote de embotellado:
// producto (SKU) → lote(s) de vino + % → cantidad → fecha, añada,
// nutrición final, materiales secos → POST /bottling-lots → /codes → /qr
export function LotNew() {
  // TODO: wizard de embotellado; el número L-AAAA-NNNN lo asigna el backend
  return <main>Nuevo lote de embotellado — wizard</main>;
}
