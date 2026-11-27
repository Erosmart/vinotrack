import QRCode from "qrcode";

// Spec §2 paso 10 — QR apunta a {PUBLIC_BASE_URL}/l/:lot (opción A, por lote)
// o /v/:code (opción B, por botella).
const base = () => process.env.PUBLIC_BASE_URL ?? "http://localhost:5173";

export const lotUrl = (lot: string) => `${base()}/l/${lot}`;
export const unitUrl = (code: string) => `${base()}/v/${code}`;

export async function qrPng(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, { errorCorrectionLevel: "M", margin: 2 });
}
