// Ornamentos originales del Herbario — trazos finos al estilo de los
// vinetas grabados: vid, roseta y filetes. Inline SVG, sin assets externos.

export function MarcaVinoTrack({ className = "" }: { className?: string }) {
  // Marca de madera: zarcillo de vid con hoja y racimo, trazo doble.
  return (
    <svg
      className={`ornamento ${className}`}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      >
        {/* zarcillo enrollado */}
        <path d="M24 44c-8-2-12-8-12-15 0-6 4-10 9-11-3 3-4 7-3 11 1 5 5 8 9 9" />
        <path d="M24 44c8-2 12-8 12-15 0-6-4-10-9-11 3 3 4 7 3 11-1 5-5 8-9 9" />
        {/* hoja */}
        <path d="M24 30c-4-6-3-12 1-16 4 4 5 10 1 16z" />
        <path d="M24 30v-14M24 22l-4-3M24 22l4-3" strokeWidth="0.9" />
        {/* racimo */}
        <circle cx="19" cy="37" r="1.6" />
        <circle cx="24" cy="39" r="1.6" />
        <circle cx="29" cy="37" r="1.6" />
        <circle cx="21.5" cy="41.5" r="1.6" />
        <circle cx="26.5" cy="41.5" r="1.6" />
        {/* tallo */}
        <path d="M24 30V18" strokeWidth="1.1" />
      </g>
    </svg>
  );
}

export function FileteCentral({ className = "" }: { className?: string }) {
  // Filete con roseta central — separa secciones como en un herbario.
  return (
    <svg
      className={`ornamento ${className}`}
      viewBox="0 0 320 14"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      >
        <line x1="0" y1="7" x2="138" y2="7" />
        <line x1="182" y1="7" x2="320" y2="7" />
        {/* roseta central */}
        <path d="M160 2l2.2 3.4 3.8.4-2.8 2.6.8 3.7-3.9-2-3.9 2 .8-3.7-2.8-2.6 3.8-.4z" />
        <circle cx="160" cy="7" r="1.1" />
        <path d="M146 7h-6M174 7h6" strokeWidth="0.8" />
      </g>
    </svg>
  );
}

export function Zarcillo({ className = "" }: { className?: string }) {
  // Zarcillo de vid en trazo fino — motivo botánico de anotación al
  // margen, emparentado con la marca de madera.
  return (
    <svg
      className={`ornamento ${className}`}
      viewBox="0 0 64 96"
      aria-hidden="true"
      focusable="false"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      >
        {/* tallo principal con espiral */}
        <path d="M32 92C20 84 14 70 18 56c3-11 12-17 20-14-4 4-5 10-3 16 2 7 8 11 14 10" />
        <path d="M32 92c12-8 18-22 14-36-3-11-12-17-20-14 4 4 5 10 3 16-2 7-8 11-14 10" />
        {/* hojas pequeñas */}
        <path d="M32 66c-4-5-3-10 0-13 3 3 4 8 0 13z" strokeWidth="0.9" />
        <path d="M32 66V52M32 60l-4-2M32 60l4-2" strokeWidth="0.8" />
        <path d="M26 46c-3-4-2-8 1-10 3 2 3 6 1 10z" strokeWidth="0.8" />
        <path d="M38 44c3-4 2-8-1-10-3 2-3 6 1 10z" strokeWidth="0.8" />
        {/* zarcillo terminal enrollado */}
        <path d="M32 30c6-2 10 1 10 6 0 5-4 8-9 7" strokeWidth="0.9" />
        <path d="M33 30c-5-1-8 2-8 6 0 4 3 6 7 6" strokeWidth="0.9" />
      </g>
    </svg>
  );
}

export function Roseta({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`ornamento ${className}`}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      >
        <circle cx="16" cy="16" r="3" />
        {[0, 60, 120, 180, 240, 300].map((a) => {
          const r = (a * Math.PI) / 180;
          const x1 = 16 + Math.cos(r) * 5;
          const y1 = 16 + Math.sin(r) * 5;
          const x2 = 16 + Math.cos(r) * 12;
          const y2 = 16 + Math.sin(r) * 12;
          return (
            <path
              key={a}
              d={`M${x1.toFixed(1)} ${y1.toFixed(1)}Q${(16 + Math.cos(r + 0.5) * 9).toFixed(1)} ${(16 + Math.sin(r + 0.5) * 9).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
            />
          );
        })}
      </g>
    </svg>
  );
}
