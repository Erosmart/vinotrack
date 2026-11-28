// Sección explicativa con los tutoriales en video del piloto.
// Los MP4 viven en /videos/ (frontend/public/videos) y se sirven estáticos.

const VIDEOS = [
  {
    src: "/videos/tutorial-lote.mp4",
    poster: "/videos/tutorial-lote.jpg",
    titulo: "Cómo registrar un lote",
    bajada:
      "El recorrido completo del productor: catálogo, orígenes, embotellado, documentos y la publicación que ancla el lote en la blockchain de Stellar.",
  },
  {
    src: "/videos/tutorial-cadena.mp4",
    poster: "/videos/tutorial-cadena.jpg",
    titulo: "Cómo confirma la cadena de suministro",
    bajada:
      "Proveedores, transportista, laboratorio e importador confirman su propio paso con un link de un solo uso — y cada confirmación queda anclada como atestación.",
  },
] as const;

export function Tutoriales() {
  return (
    <section className="tutoriales" aria-labelledby="t-tutoriales">
      <p className="tutoriales__kicker">Tutoriales en video</p>
      <h2 id="t-tutoriales">Cómo funciona VinoTrack</h2>
      <div className="tutoriales__grid">
        {VIDEOS.map((v) => (
          <figure key={v.src} className="tutoriales__item">
            <video
              className="tutoriales__video"
              src={v.src}
              poster={v.poster}
              controls
              preload="none"
              playsInline
            />
            <figcaption>
              <strong>{v.titulo}</strong>
              <span>{v.bajada}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="tutoriales__nota">
        Grabados sobre la instancia de demostración: la bodega, los actores y el
        lote son ficticios; el anclaje en Stellar testnet es real y verificable.
      </p>
    </section>
  );
}
