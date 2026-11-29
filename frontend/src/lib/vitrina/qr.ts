import QRCode from "qrcode";

// QR generado en el navegador con la misma paleta herbario que usa el
// backend (tinta sobre papel). Se usa cuando la instancia todavía no
// sembró su demo y la vitrina estática tiene que mostrar la etiqueta
// escaneable igual — el contenido es la URL de esta misma instancia.
let cache: { text: string; url: string } | null = null;

export async function qrDataUrlHerbario(text: string): Promise<string> {
  if (cache && cache.text === text) return cache.url;
  const url = await QRCode.toDataURL(text, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 512,
    color: { dark: "#30271f", light: "#f5eedd" },
  });
  cache = { text, url };
  return url;
}
