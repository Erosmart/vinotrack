import { useParams } from "react-router-dom";

// Spec §2 pasos 6-9 — detalle del lote: generar códigos, imprimir/exportar,
// cerrar (activación), anclar en Stellar, carga VI-1 e importador
export function LotDetail() {
  const { id } = useParams();
  // TODO: GET /bottling-lots/:id → timeline + acciones por estado
  // (codes → close → anchor → export) + invitar actores + descargar QR/CSV/PDF
  return <main>Lote {id} — detalle y acciones</main>;
}
