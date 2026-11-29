import QRCode from "qrcode";

// QR generado en el navegador con la misma paleta herbario que usa el
// backend (tinta sobre papel). Se usa cuando la instancia todavía no
// sembró su demo y la vitrina estática tiene que mostrar la etiqueta
// escaneable igual — el contenido es la URL de esta misma instancia.
const cache = new Map<string, string>();

export async function qrDataUrlHerbario(text: string): Promise<string> {
  const hit = cache.get(text);
  if (hit) return hit;
  const url = await QRCode.toDataURL(text, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 512,
    color: { dark: "#30271f", light: "#f5eedd" },
  });
  cache.set(text, url);
  return url;
}
