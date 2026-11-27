import { useParams } from "react-router-dom";

// Spec §2 paso 10 — página PÚBLICA del QR, mobile-first, en este orden:
//  1. autenticidad ("Botella auténtica – primer escaneo" o alerta)
//  2. e-label UE (idioma del navegador, SIN publicidad, SIN tracking)
//  3. producto: bodega, vino, cepa, añada, IG, lote, fecha embotellado
//  4. cadena de suministro con nivel de verificación 1–4 por dato
//  5. botón "Verificar en Stellar" → /v/:code/verify + link Stellar Expert
// El scan (POST /v/:code/scan) se reporta UNA vez fuera de la sección e-label.
export function PublicPage() {
  const { lot, code } = useParams();
  // TODO: code ? GET /v/:code : GET /l/:lot → secciones ordenadas arriba
  return <main>{code ? `Botella ${code}` : `Lote ${lot}`} — página pública</main>;
}
