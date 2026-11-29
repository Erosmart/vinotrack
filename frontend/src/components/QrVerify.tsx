import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

// Verificador de botellas del Herbario: pega el código o la URL del QR,
// o escanea con la cámara. Sin dependencias — usa la API nativa
// BarcodeDetector (Chrome/Edge/Safari 17.4+); donde no existe, queda
// el ingreso manual que siempre funciona.

interface DetectorCtor {
  // la API nativa no está en los tipos estándar de TS dom lib viejo
  new (opts?: { formats?: string[] }): {
    detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]>;
  };
}

function barcodeDetector(): DetectorCtor | null {
  const w = window as unknown as { BarcodeDetector?: DetectorCtor };
  return w.BarcodeDetector ?? null;
}

// acepta código crudo (VT-XXXX), path (/v/VT-XXXX) o URL completa del QR
export function extractUnitCode(input: string): string | null {
  const t = input.trim();
  if (!t) return null;
  const m = t.match(/\/v\/([A-Za-z0-9_-]{4,64})/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{4,64}$/.test(t) && !t.includes("/")) return t;
  return null;
}

function ScannerModal({ onCode, onClose }: { onCode: (raw: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let dead = false;
    const Detector = barcodeDetector();
    if (!Detector) {
      setError("Este navegador no soporta lectura de QR nativa — ingresá el código manualmente.");
      return;
    }
    const detector = new Detector({ formats: ["qr_code"] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        if (dead) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play().catch(() => {});
        }
        const tick = async () => {
          if (dead) return;
          try {
            if (videoRef.current && videoRef.current.readyState >= 2) {
              const found = await detector.detect(videoRef.current);
              if (found.length > 0 && found[0].rawValue) {
                onCode(found[0].rawValue);
                return;
              }
            }
          } catch { /* frame malo — seguir */ }
          timer = window.setTimeout(() => void tick(), 280);
        };
        void tick();
      })
      .catch(() => setError("No se pudo acceder a la cámara — revisá el permiso o ingresá el código manualmente."));
    return () => {
      dead = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);

  return (
    <div className="scanner-modal" role="dialog" aria-modal="true" aria-label="Escanear QR de botella" onClick={onClose}>
      <div className="scanner-modal__caja" onClick={(e) => e.stopPropagation()}>
        <h3>Apuntá al QR de la botella</h3>
        {error ? (
          <p className="scanner-modal__nota" role="alert">{error}</p>
        ) : (
          <video ref={videoRef} muted playsInline aria-label="video de la cámara" />
        )}
        <p className="scanner-modal__nota">La lectura ocurre en tu dispositivo — no se envía video a ningún servidor.</p>
        <button ref={closeBtnRef} type="button" className="btn btn--linea scanner-modal__cerrar" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </div>
  );
}

export function QrVerify() {
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const go = (raw: string) => {
    const code = extractUnitCode(raw);
    if (!code) {
      setError("No reconocí un código de botella ahí — pegá el código (VT-…) o la URL completa del QR.");
      return;
    }
    setScanning(false);
    navigate(`/v/${encodeURIComponent(code)}`);
  };

  return (
    <section className="verificador" aria-labelledby="t-verificador">
      <h2 id="t-verificador">Verificá una botella</h2>
      <p>
        Escaneá el QR de la etiqueta o pegá el código impreso. La verificación
        recomputa la prueba criptográfica en tu dispositivo.
      </p>
      <div className="verificador__fila">
        <input
          value={input}
          onChange={(e) => { setInput(e.target.value); setError(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") go(input); }}
          placeholder="VT-… o URL del QR"
          aria-label="código de botella o URL del QR"
        />
        <button type="button" className="btn btn--tinta" onClick={() => go(input)}>
          Verificar
        </button>
        {barcodeDetector() && (
          <button type="button" className="btn btn--linea" onClick={() => setScanning(true)}>
            Escanear con cámara
          </button>
        )}
      </div>
      {error && <p className="verificador__error" role="alert">{error}</p>}
      {scanning && <ScannerModal onCode={go} onClose={() => setScanning(false)} />}
    </section>
  );
}
