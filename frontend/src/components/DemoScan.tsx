import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { appApi } from "../lib/appApi";

// QR de la botella de muestra de la bodega de demostración (Finca Los Andes,
// ficticia). El visitante lo escanea con el celular y cae en el retrato real
// de la botella — con su recorrido declarado, las confirmaciones de los
// actores y la evidencia verificable en Stellar testnet. Si la demo no está
// sembrada (404), la sección no se muestra.
export function DemoScan() {
  const [demo, setDemo] = useState<{
    lotId: string;
    code: string;
    scanUrl: string;
    qrDataUrl: string;
  } | null>(null);

  useEffect(() => {
    let vivo = true;
    appApi
      .herbarioDemo()
      .then((d) => {
        if (vivo) setDemo(d);
      })
      .catch(() => {
        // sin demo sembrada — la sección simplemente no aparece
      });
    return () => {
      vivo = false;
    };
  }, []);

  if (!demo) return null;

  return (
    <section className="demo-scan" aria-labelledby="t-demo-scan">
      <h2 id="t-demo-scan">Probala con tu celular</h2>
      <div className="demo-scan__cuerpo">
        <a
          className="demo-scan__qr"
          href={demo.scanUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Abrir el retrato de la botella de muestra, código ${demo.code}`}
        >
          <img src={demo.qrDataUrl} alt={`QR de la botella de muestra — abre ${demo.scanUrl}`} width={200} height={200} />
        </a>
        <div className="demo-scan__texto">
          <p>
            Apuntá la cámara del celular a la etiqueta: abre el retrato de una
            botella real de la demo — su recorrido declarado paso a paso, las
            confirmaciones de la finca, el transportista, el laboratorio, el
            auditor y el importador, y la evidencia verificable en vivo contra
            la blockchain de Stellar (testnet).
          </p>
          <div className="demo-scan__acciones">
            <Link className="btn btn--tinta" to={`/v/${demo.code}`}>
              Abrir la botella acá mismo
            </Link>
            <Link className="btn btn--linea" to={`/l/${demo.lotId}`}>
              Ver la ficha del lote
            </Link>
          </div>
          <p className="demo-scan__nota">
            Bodega y datos ficticios; el anclaje en testnet es real.
          </p>
        </div>
      </div>
    </section>
  );
}
