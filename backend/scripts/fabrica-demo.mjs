// =====================================================================
// Fábrica de demo — VinoTrack
// ---------------------------------------------------------------------
// Simula a una bodega que da de alta CINCO productos completos, de punta
// a punta, usando SOLO la API pública del backend (no toca código ni la
// base a mano). Cada lote es una variación distinta de la cadena de
// suministro y del nivel de verificación:
//
//   1. Reserva Malbec 2026  — exportación UE completa, todo confirmado
//   2. Torrontés 2026       — vino joven de consumo nacional, confirmación
//                             PARCIAL (el transportista nunca acusó recibo)
//   3. Cabernet Sauvignon   — guarda de 14 meses con un evento INVALIDADO
//      2024                   (un análisis erróneo que el laboratorio corrigió)
//   4. Gran Corte 2025      — blend de dos vinos de dos fincas (multi-origen)
//   5. Rosado 2026          — lote publicado y luego RETIRADO (verificación
//                             negativa: la botella avisa «no consumir»)
//
// Pipeline por lote: producto con e-label UE → cosechas → vino(s) en
// tanque + análisis → lote de embotellado con insumos → documentos →
// eventos de la cadena → confirmaciones/invalidaciones de terceros →
// códigos por botella → cierre → publicación (→ retiro) → QRs.
//
// Requiere el backend corriendo en modo app (VINOTRACK_APP=1).
//
// Uso (desde backend/):
//   node scripts/fabrica-demo.mjs
//
// Variables opcionales:
//   VT_API            URL del backend           (default http://127.0.0.1:3000)
//   REGISTRATION_KEY  la misma que usa el server (obligatoria si el server la exige)
//   VT_EMAIL          email del operador demo   (default demo@fincalosandes.test)
//   VT_PASSWORD       clave del operador demo   (default demo-vinotrack-2026)
//   VT_OUT            carpeta de salida         (default ../demo-fabrica)
//
// Los QR apuntan a la PUBLIC_BASE_URL que tenga configurada el servidor.
// Todos los datos y PDFs son FICTICIOS y lo dicen explícitamente.
// =====================================================================
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import PDFDocument from "pdfkit";

const API = (process.env.VT_API ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const EMAIL = process.env.VT_EMAIL ?? "demo@fincalosandes.test";
const PASSWORD = process.env.VT_PASSWORD ?? "demo-vinotrack-2026";
const REG_KEY = process.env.REGISTRATION_KEY ?? "";
const OUT = path.resolve(process.env.VT_OUT ?? "../demo-fabrica");

let cookie = "";

async function call(method, p, body) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(API + "/api" + p, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const buf = Buffer.from(await res.arrayBuffer());
  const type = res.headers.get("content-type") ?? "";
  const data = type.includes("application/json") ? JSON.parse(buf.toString("utf8") || "null") : buf;
  return { status: res.status, data };
}

async function must(method, p, body, ok = [200, 201]) {
  const r = await call(method, p, body);
  if (!ok.includes(r.status)) {
    const msg = Buffer.isBuffer(r.data) ? r.data.toString("utf8").slice(0, 300) : JSON.stringify(r.data);
    throw new Error(`${method} ${p} → ${r.status}: ${msg}`);
  }
  return r.data;
}

const step = (msg) => console.log(`  ✓ ${msg}`);

// PDF ficticio y explícitamente rotulado como tal (la API exige %PDF-).
function demoPdf(titulo, lineas) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: "A4", margin: 56 });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks).toString("base64")));
    doc.fontSize(9).fillColor("#b00").text("DOCUMENTO DE DEMOSTRACIÓN — DATOS FICTICIOS — SIN VALIDEZ LEGAL");
    doc.moveDown().fillColor("#000").fontSize(16).text(titulo);
    doc.moveDown().fontSize(11);
    for (const l of lineas) doc.text(l);
    doc.end();
  });
}

async function findOrCreate(listPath, match, createPath, body) {
  const list = await must("GET", listPath);
  const hit = Array.isArray(list) ? list.find(match) : null;
  if (hit) return hit;
  return must("POST", createPath, body);
}

// =====================================================================
// Definición de los 5 lotes de la demo — cada uno una variación de la
// cadena de suministro y del nivel de verificación.
//
// Esquema por lote:
//   producto   ficha comercial + e-label UE
//   cosechas   entregas de uva (cepa por nombre, finca por clave de actor)
//   vinos      tanques — sources: [índiceCosecha, pct]
//   analisis   informe de laboratorio del vino principal (opcional)
//   lote       embotellado — sources: [índiceVino, pct]
//   docs       documentos privados con huella (tipo, número, fecha)
//   eventos    [kind, actorKey|null, descripción]
//   confirmar  índices de eventos cuyo actor acusa recibo (el resto
//              queda declarado sin confirmar — variación honesta)
//   invalidar  { indice, reason } — evento revocado tras publicarse
//   retirar    reason — el lote se retira después de publicar
// =====================================================================
const LOTES = [
  {
    etiqueta: "Reserva Malbec — exportación UE completa",
    producto: {
      name: "Los Andes Reserva Malbec 750 ml",
      cultivar: "Malbec",
      formatMl: 750,
      region: "IG Valle de Uco",
      elabel: {
        lang: "es",
        ingredients: ["uvas Malbec", "conservante: dióxido de azufre (sulfitos)"],
        allergens: ["sulfitos"],
        per100ml: { energyKj: 351, energyKcal: 84, fatMg: 0, saturatesMg: 0, carbsMg: 2600, sugarsMg: 600, proteinMg: 0, saltMg: 10 },
      },
    },
    cosechas: [
      { cepa: /malbec/i, finca: "finca", kg: 18000, deliveredOn: "2026-03-18", brix: 25.1 },
      { cepa: /malbec/i, finca: "finca", kg: 12000, deliveredOn: "2026-03-24", brix: 24.6 },
    ],
    vinos: [{
      vessel: "Tanque T-07 → barricas de roble francés",
      startedOn: "2026-03-26",
      volumeLiters: 21000,
      sources: [[0, 60], [1, 40]],
    }],
    analisis: {
      number: "LEA-2026-1187", issuedAt: "2026-10-30",
      titulo: "Análisis de laboratorio — Malbec, Tanque T-07",
      lineas: [
        "Laboratorio Enológico Andino (ficticio)",
        "Grado alcohólico: 14,0 % vol",
        "Acidez total: 5,4 g/l · Azúcares reductores: 1,8 g/l",
        "SO2 total: 98 mg/l (límite UE tintos: 150 mg/l)",
        "Materias colorantes no permitidas (HPLC, método INV): NO DETECTADAS",
        "Aromatizantes / saborizantes añadidos: NO DETECTADOS",
        "Resultado: apto. Producto genuino según Ley General de Vinos N° 14.878.",
      ],
    },
    lote: {
      vintage: 2026, plannedQty: 12, bottledOn: "2026-11-20",
      sources: [[0, 100]],
      materials: {
        corcho: "Corchos del Sur SA · corcho natural 49 mm · lote CS-2611",
        botella: "Vidriería Cuyana SA · Bordelesa 750 ml · lote VC-0457",
        etiqueta: "Etiqueta con QR único por botella · tirada ET-2026-11",
      },
    },
    docs: [
      ["vi1", "VI1-AR-2026-004521", "Documento VI-1 — importación de vino en la UE", [
        "Reglamento Delegado (UE) 2018/273",
        "Emisor: Instituto Nacional de Vitivinicultura (autoridad competente)",
        "Producto: Los Andes Reserva Malbec 750 ml · Añada 2026",
        "Certificado: elaborado con prácticas enológicas OIV/UE autorizadas",
        "Informe de análisis adjunto: LEA-2026-1187",
        "Destino: Vinos del Plata GmbH, Hamburgo (DE)",
      ]],
      ["lab_analysis", "LEA-2026-1187", "Análisis de laboratorio del lote", [
        "Ver informe del vino de origen (Tanque T-07).",
        "Sin colorantes ni saborizantes añadidos.",
      ]],
      ["ig_cert", "IG-VU-2026-0193", "Certificado de Indicación Geográfica", [
        "IG Valle de Uco — uvas 100% de Finca El Cepillo, San Carlos, Mendoza.",
      ]],
      ["conformity", "AUD-ETA-2026-077", "Informe de auditoría social de cosecha", [
        "Certificadora Ética Agraria (ficticia)",
        "Alcance: cosecha 2026, Finca El Cepillo",
        "Verificado: sin trabajo infantil · registro laboral de cosechadores · edad mínima",
        "Resultado: conforme.",
      ]],
    ],
    eventos: [
      ["harvest", "finca", "Cosecha manual de Malbec en Finca El Cepillo, San Carlos (Valle de Uco). 30.000 kg en dos entregas, 18 y 24 de marzo de 2026."],
      ["elaboration", "transporte", "Acarreo de la uva cosechada desde Finca El Cepillo hasta la bodega: 2 camiones con registro de cadena de custodia TAC-2026-118/119, mismo día de corte en ambas entregas."],
      ["elaboration", null, "Fermentación en Tanque T-07 con levaduras seleccionadas. Sin colorantes, sin saborizantes, sin agregado de alcohol."],
      ["aging", null, "Crianza de 8 meses en barricas de roble francés."],
      ["analysis", "lab", "Análisis LEA-2026-1187: 14,0 % vol, SO2 total 98 mg/l. Colorantes no permitidos y saborizantes: NO DETECTADOS."],
      ["bottling", "corchos", "Embotellado el 20/11/2026: corcho natural Corchos del Sur (lote CS-2611), botella Vidriería Cuyana (lote VC-0457)."],
      ["cert", "auditor", "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco, sin colorantes ni saborizantes (Ley General de Vinos N° 14.878, art. 20). Avalado por análisis LEA-2026-1187."],
      ["cert", "auditor", "SELLO «Libre de trabajo infantil»: auditoría social de la cosecha 2026 en Finca El Cepillo (informe AUD-ETA-2026-077)."],
      ["export", "transporte", "Salida terrestre del lote hacia el puerto de Buenos Aires — remito TAC-R-2026-334, precinto aduanero AFIP-BCN-009811 verificado en origen y destino."],
      ["export", "importador", "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004521 emitido por el INV y e-label UE por QR (Reglamento (UE) 2021/2117)."],
    ],
    confirmar: "todos",
  },

  {
    etiqueta: "Torrontés — consumo nacional, confirmación parcial",
    producto: {
      name: "El Cepillo Torrontés de Altura 750 ml",
      cultivar: "Torrontés",
      formatMl: 750,
      region: "IG Valle de Uco",
      elabel: {
        lang: "es",
        ingredients: ["uvas Torrontés", "conservante: dióxido de azufre (sulfitos)"],
        allergens: ["sulfitos"],
        per100ml: { energyKj: 320, energyKcal: 77, fatMg: 0, saturatesMg: 0, carbsMg: 3100, sugarsMg: 1400, proteinMg: 0, saltMg: 9 },
      },
    },
    cosechas: [
      { cepa: /torront[eé]s$/i, finca: "finca", kg: 9000, deliveredOn: "2026-02-20", brix: 22.8 },
    ],
    vinos: [{
      vessel: "Tanque de acero A-02",
      startedOn: "2026-02-23",
      volumeLiters: 6800,
      sources: [[0, 100]],
    }],
    analisis: {
      number: "LEA-2026-1204", issuedAt: "2026-06-11",
      titulo: "Análisis de laboratorio — Torrontés, Tanque A-02",
      lineas: [
        "Laboratorio Enológico Andino (ficticio)",
        "Grado alcohólico: 12,8 % vol",
        "Acidez total: 6,1 g/l · Azúcares reductores: 3,2 g/l",
        "SO2 total: 112 mg/l (límite UE blancos secos: 200 mg/l)",
        "Resultado: apto para consumo nacional.",
      ],
    },
    lote: {
      vintage: 2026, plannedQty: 12, bottledOn: "2026-07-02",
      sources: [[0, 100]],
      materials: {
        corcho: "Corchos del Sur SA · corcho técnico 38 mm · lote CT-0873",
        botella: "Vidriería Cuyana SA · Borgoña 750 ml · lote VC-0512",
        etiqueta: "Etiqueta con QR único por botella · tirada ET-2026-07",
      },
    },
    docs: [
      ["lab_analysis", "LEA-2026-1204", "Análisis de laboratorio del lote", [
        "Ver informe del vino de origen (Tanque A-02).",
      ]],
    ],
    eventos: [
      ["harvest", "finca", "Cosecha manual de Torrontés en Finca El Cepillo, parrales de altura (1.450 msnm). 9.000 kg el 20 de febrero de 2026."],
      ["elaboration", "transporte", "Acarreo de la uva hasta la bodega en un camión con registro TAC-2026-041."],
      ["elaboration", null, "Fermentación en tanque de acero A-02 a 14 °C durante 21 días. Vino joven, sin crianza."],
      ["analysis", "lab", "Análisis LEA-2026-1204: 12,8 % vol, SO2 total 112 mg/l. Apto para consumo nacional."],
      ["bottling", "corchos", "Embotellado el 02/07/2026: corcho técnico Corchos del Sur (lote CT-0873), botella Vidriería Cuyana (lote VC-0512)."],
      ["note", null, "Lote destinado al mercado interno — distribución en Mendoza y Buenos Aires."],
    ],
    // El transportista NUNCA acusó recibo — variación honesta: la
    // invitación existe pero quedó sin usar (como pasa en la cadena real).
    confirmar: [0, 3, 4],
    invitarSinConfirmar: [1],
    escanearPrimera: true,
  },

  {
    etiqueta: "Cabernet de guarda — con un evento invalidado",
    producto: {
      name: "Vino deMonte Cabernet Sauvignon 750 ml",
      cultivar: "Cabernet Sauvignon",
      formatMl: 750,
      region: "IG Valle de Uco",
      elabel: {
        lang: "es",
        ingredients: ["uvas Cabernet Sauvignon", "conservante: dióxido de azufre (sulfitos)"],
        allergens: ["sulfitos"],
        per100ml: { energyKj: 358, energyKcal: 86, fatMg: 0, saturatesMg: 0, carbsMg: 2400, sugarsMg: 400, proteinMg: 0, saltMg: 11 },
      },
    },
    cosechas: [
      { cepa: /cabernet/i, finca: "finca2", kg: 11000, deliveredOn: "2024-04-02", brix: 25.8 },
    ],
    vinos: [{
      vessel: "Cuba C-03 → barricas de roble americano",
      startedOn: "2024-04-05",
      volumeLiters: 8400,
      sources: [[0, 100]],
    }],
    analisis: {
      number: "LEA-2025-0962", issuedAt: "2025-08-19",
      titulo: "Análisis de laboratorio — Cabernet, Cuba C-03",
      lineas: [
        "Laboratorio Enológico Andino (ficticio)",
        "Grado alcohólico: 14,4 % vol",
        "Acidez total: 5,7 g/l · Azúcares reductores: 1,5 g/l",
        "SO2 total: 89 mg/l",
        "Resultado: apto — vino de guarda en evolución correcta.",
      ],
    },
    lote: {
      vintage: 2024, plannedQty: 12, bottledOn: "2025-09-15",
      sources: [[0, 100]],
      materials: {
        corcho: "Corchos del Sur SA · corcho natural 49 mm · lote CS-2405",
        botella: "Vidriería Cuyana SA · Bordelesa conica 750 ml · lote VC-0389",
        etiqueta: "Etiqueta con QR único por botella · tirada ET-2025-09",
      },
    },
    docs: [
      ["vi1", "VI1-AR-2025-003870", "Documento VI-1 — importación de vino en la UE", [
        "Reglamento Delegado (UE) 2018/273",
        "Producto: Vino deMonte Cabernet Sauvignon 750 ml · Añada 2024",
        "Informe de análisis adjunto: LEA-2025-0962",
        "Destino: Vinos del Plata GmbH, Hamburgo (DE)",
      ]],
      ["lab_analysis", "LEA-2025-0962", "Análisis de laboratorio del lote", [
        "Ver informe del vino de origen (Cuba C-03).",
      ]],
    ],
    eventos: [
      ["harvest", "finca2", "Cosecha manual de Cabernet Sauvignon en Finca La Consulta. 11.000 kg el 2 de abril de 2024, añada de guarda."],
      ["elaboration", null, "Fermentación en Cuba C-03 con maceración extendida de 28 días."],
      ["aging", null, "Crianza de 14 meses en barricas de roble americano."],
      ["analysis", "lab", "Análisis preliminar LEA-2025-0958: parámetros provisorios de guarda."],
      ["analysis", "lab", "Análisis definitivo LEA-2025-0962: 14,4 % vol, SO2 total 89 mg/l — vino de guarda en evolución correcta."],
      ["bottling", "corchos", "Embotellado el 15/09/2025: corcho natural Corchos del Sur (lote CS-2405), botella Vidriería Cuyana (lote VC-0389)."],
      ["export", "transporte", "Salida terrestre hacia el puerto de Buenos Aires — remito TAC-R-2025-289, precinto AFIP-BCN-007722."],
      ["export", "importador", "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2025-003870 y e-label UE por QR."],
    ],
    // El análisis preliminar (índice 3) se cargó con un dato erróneo y el
    // laboratorio lo invalidó — queda visible como revocado, con el
    // definitivo al lado. La cadena real también corrige: lo importante
    // es que la corrección quede a la vista.
    confirmar: [0, 4, 5, 7],
    invalidar: { indice: 3, reason: "Informe preliminar reemplazado por el análisis definitivo LEA-2025-0962 — se había cargado con unidades incorrectas." },
  },

  {
    etiqueta: "Gran Corte — blend multi-origen de dos fincas",
    producto: {
      name: "Gran Corte Andino 750 ml",
      cultivar: "Malbec",
      formatMl: 750,
      region: "IG Valle de Uco",
      elabel: {
        lang: "es",
        ingredients: ["uvas Malbec, Bonarda y Cabernet Sauvignon", "conservante: dióxido de azufre (sulfitos)"],
        allergens: ["sulfitos"],
        per100ml: { energyKj: 355, energyKcal: 85, fatMg: 0, saturatesMg: 0, carbsMg: 2500, sugarsMg: 500, proteinMg: 0, saltMg: 10 },
      },
    },
    cosechas: [
      { cepa: /malbec/i, finca: "finca", kg: 8000, deliveredOn: "2025-03-20", brix: 25.4 },
      { cepa: /bonarda/i, finca: "finca2", kg: 5000, deliveredOn: "2025-04-08", brix: 24.9 },
      { cepa: /cabernet/i, finca: "finca2", kg: 3000, deliveredOn: "2025-04-10", brix: 25.2 },
    ],
    vinos: [
      {
        vessel: "Tanque T-11 (Malbec)",
        startedOn: "2025-03-24",
        volumeLiters: 6100,
        sources: [[0, 100]],
      },
      {
        vessel: "Cuba C-05 (Bonarda + Cabernet)",
        startedOn: "2025-04-12",
        volumeLiters: 5900,
        sources: [[1, 62], [2, 38]],
      },
    ],
    analisis: {
      number: "LEA-2026-1099", issuedAt: "2026-06-28",
      titulo: "Análisis de laboratorio — Gran Corte, ensamblaje final",
      lineas: [
        "Laboratorio Enológico Andino (ficticio)",
        "Grado alcohólico: 14,2 % vol",
        "Acidez total: 5,6 g/l · Azúcares reductores: 1,7 g/l",
        "SO2 total: 94 mg/l",
        "Corte: 60% Malbec (T-11) + 40% Bonarda-Cabernet (C-05)",
        "Resultado: apto. Producto genuino según Ley General de Vinos N° 14.878.",
      ],
    },
    lote: {
      vintage: 2025, plannedQty: 12, bottledOn: "2026-08-05",
      sources: [[0, 60], [1, 40]],
      materials: {
        corcho: "Corchos del Sur SA · corcho natural 49 mm · lote CS-2550",
        botella: "Vidriería Cuyana SA · Bordelesa 750 ml · lote VC-0440",
        etiqueta: "Etiqueta con QR único por botella · tirada ET-2026-08",
      },
    },
    docs: [
      ["vi1", "VI1-AR-2026-004620", "Documento VI-1 — importación de vino en la UE", [
        "Reglamento Delegado (UE) 2018/273",
        "Producto: Gran Corte Andino 750 ml · Añada 2025",
        "Informe de análisis adjunto: LEA-2026-1099",
        "Destino: Vinos del Plata GmbH, Hamburgo (DE)",
      ]],
      ["lab_analysis", "LEA-2026-1099", "Análisis de laboratorio del lote", [
        "Ver informe del ensamblaje final.",
      ]],
      ["ig_cert", "IG-VU-2026-0211", "Certificado de Indicación Geográfica", [
        "IG Valle de Uco — uvas de Finca El Cepillo (San Carlos) y Finca La Consulta.",
      ]],
    ],
    eventos: [
      ["harvest", "finca", "Cosecha de Malbec en Finca El Cepillo — 8.000 kg el 20 de marzo de 2025."],
      ["harvest", "finca2", "Cosecha de Bonarda y Cabernet Sauvignon en Finca La Consulta — 8.000 kg entre el 8 y el 10 de abril de 2025."],
      ["elaboration", null, "Fermentaciones separadas: Malbec en Tanque T-11, Bonarda y Cabernet en Cuba C-05."],
      ["aging", null, "Crianza de 10 meses — 60% en barricas de roble francés, 40% en cubas de guarda."],
      ["elaboration", null, "Ensamblaje final del corte: 60% Malbec + 40% Bonarda-Cabernet."],
      ["analysis", "lab", "Análisis LEA-2026-1099 del ensamblaje: 14,2 % vol, SO2 total 94 mg/l. Producto genuino."],
      ["bottling", "corchos", "Embotellado el 05/08/2026: corcho natural Corchos del Sur (lote CS-2550), botella Vidriería Cuyana (lote VC-0440)."],
      ["cert", "auditor", "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco. Avalado por análisis LEA-2026-1099."],
      ["export", "transporte", "Salida terrestre hacia el puerto — remito TAC-R-2026-355, precinto AFIP-BCN-009955."],
      ["export", "importador", "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004620 y e-label UE por QR."],
    ],
    confirmar: "todos",
  },

  {
    etiqueta: "Rosado — lote retirado (verificación negativa)",
    producto: {
      name: "Rosado de Los Andes 750 ml",
      cultivar: "Malbec",
      formatMl: 750,
      region: "IG Valle de Uco",
      elabel: {
        lang: "es",
        ingredients: ["uvas Malbec", "conservante: dióxido de azufre (sulfitos)"],
        allergens: ["sulfitos"],
        per100ml: { energyKj: 315, energyKcal: 76, fatMg: 0, saturatesMg: 0, carbsMg: 3300, sugarsMg: 1600, proteinMg: 0, saltMg: 8 },
      },
    },
    cosechas: [
      { cepa: /malbec/i, finca: "finca", kg: 6000, deliveredOn: "2026-03-19", brix: 23.2 },
    ],
    vinos: [{
      vessel: "Tanque de acero A-05",
      startedOn: "2026-03-22",
      volumeLiters: 4500,
      sources: [[0, 100]],
    }],
    analisis: {
      number: "LEA-2026-1140", issuedAt: "2026-06-02",
      titulo: "Análisis de laboratorio — Rosado, Tanque A-05",
      lineas: [
        "Laboratorio Enológico Andino (ficticio)",
        "Grado alcohólico: 12,5 % vol",
        "SO2 total: 118 mg/l",
        "Resultado: apto en origen.",
      ],
    },
    lote: {
      vintage: 2026, plannedQty: 12, bottledOn: "2026-06-20",
      sources: [[0, 100]],
      materials: {
        corcho: "Corchos del Sur SA · corcho técnico 38 mm · lote CT-0901",
        botella: "Vidriería Cuyana SA · Borgoña 750 ml · lote VC-0520",
        etiqueta: "Etiqueta con QR único por botella · tirada ET-2026-06",
      },
    },
    docs: [
      ["lab_analysis", "LEA-2026-1140", "Análisis de laboratorio del lote", [
        "Ver informe del vino de origen (Tanque A-05).",
      ]],
    ],
    eventos: [
      ["harvest", "finca", "Cosecha de Malbec para rosado — 6.000 kg el 19 de marzo de 2026, prensado directo."],
      ["elaboration", null, "Fermentación corta en tanque de acero A-05 a 13 °C. Rosado joven, sin crianza."],
      ["analysis", "lab", "Análisis LEA-2026-1140: 12,5 % vol — apto en origen."],
      ["bottling", "corchos", "Embotellado el 20/06/2026: corcho técnico Corchos del Sur (lote CT-0901)."],
    ],
    confirmar: [0, 2],
    // Variación crítica: el lote se publica y después se retira. Las
    // botellas escaneadas muestran RETIRADA en vez del veredicto verde.
    retirar: "Control posterior detectó SO2 fuera de rango en una fracción del lote — retiro voluntario por precaución.",
  },
];

async function main() {
  console.log(`\nVinoTrack · fábrica de demo → ${API}\n`);

  /* ---------- 1. Bodega ---------- */
  // Login primero: si la bodega demo ya existe no hace falta el alta (ni
  // la REGISTRATION_KEY, que solo gobierna el registro de bodegas nuevas).
  const loginPrevio = await call("POST", "/session", { email: EMAIL, password: PASSWORD });
  if (loginPrevio.status === 200) {
    step(`bodega existente — sesión iniciada como ${EMAIL}`);
  } else {
    cookie = ""; // el login fallido pudo dejar cookie inconsistente
    const signup = await call("POST", "/wineries", {
      name: "Finca Los Andes (bodega ficticia)",
      email: EMAIL,
      password: PASSWORD,
      ...(REG_KEY ? { registrationKey: REG_KEY } : {}),
    });
    if (signup.status === 409) {
      await must("POST", "/session", { email: EMAIL, password: PASSWORD });
      step(`bodega existente — sesión iniciada como ${EMAIL}`);
    } else if (signup.status === 201) {
      step(`bodega creada — operador ${EMAIL}`);
    } else {
      throw new Error(`alta de bodega → ${signup.status}: ${JSON.stringify(signup.data)}` +
        (signup.status === 403 || signup.status === 400 ? "\n  ¿Falta REGISTRATION_KEY?" : ""));
    }
  }
  await must("PATCH", "/winery", {
    cuit: "30-00000000-0 (ficticio)",
    invNumber: "INV A-00000 (ficticio)",
    address: "Ruta 89 km 12, Tupungato, Valle de Uco, Mendoza",
  });
  step("perfil de bodega: CUIT, inscripción INV y dirección");

  /* ---------- 2. Actores de la cadena ---------- */
  const actorDefs = {
    finca: { name: "Finca El Cepillo", role: "farm", location: "San Carlos, Valle de Uco, Mendoza" },
    finca2: { name: "Finca La Consulta", role: "farm", location: "La Consulta, San Carlos, Mendoza" },
    corchos: { name: "Corchos del Sur SA", role: "supplier", location: "Godoy Cruz, Mendoza" },
    vidrio: { name: "Vidriería Cuyana SA", role: "supplier", location: "Luján de Cuyo, Mendoza" },
    lab: { name: "Laboratorio Enológico Andino", role: "lab", location: "Ciudad de Mendoza" },
    auditor: { name: "Certificadora Ética Agraria", role: "auditor", location: "Ciudad de Mendoza" },
    importador: { name: "Vinos del Plata GmbH", role: "importer", location: "Hamburgo, Alemania" },
    transporte: { name: "Transporte Andino de Cargas", role: "supplier", location: "Maipú, Mendoza" },
  };
  const actors = {};
  for (const [k, def] of Object.entries(actorDefs)) {
    actors[k] = await findOrCreate("/actors", (a) => a.name === def.name, "/actors", def);
  }
  step("8 actores: 2 fincas, 2 proveedores de insumos, laboratorio, auditor, importador y transportista");

  const cepas = await must("GET", "/cepas");
  const cepaPorNombre = (re) => {
    const c = cepas.find((x) => re.test(x.name));
    if (!c) throw new Error(`la cepa ${re} no está en el catálogo`);
    return c;
  };

  mkdirSync(OUT, { recursive: true });
  const resumenLotes = [];

  /* ==================================================================
     Pipeline por lote
     ================================================================== */
  // VT_LOTES=2,3 corre solo esos lotes (índice 1-based según la tabla de
  // la cabecera) — útil contra una instancia que ya tiene algunos sembrados.
  const solo = (process.env.VT_LOTES ?? "").trim();
  const indices = solo
    ? solo.split(",").map((x) => Number.parseInt(x.trim(), 10) - 1).filter((i) => i >= 0 && i < LOTES.length)
    : LOTES.map((_, i) => i);
  if (!indices.length) throw new Error(`VT_LOTES=${solo} no selecciona ningún lote`);

  for (const idx of indices) {
    const def = LOTES[idx];
    console.log(`\n— ${def.etiqueta}`);

    /* producto con e-label UE */
    const product = await findOrCreate("/products", (p) => p.name === def.producto.name, "/products", def.producto);
    step(`producto: ${def.producto.name}`);

    /* cosechas */
    const cosechas = [];
    for (const c of def.cosechas) {
      cosechas.push(await must("POST", "/harvest-lots", {
        farmId: actors[c.finca].id, cepaId: cepaPorNombre(c.cepa).id,
        kg: c.kg, deliveredOn: c.deliveredOn, brix: c.brix,
      }));
    }
    step(`${cosechas.length} cosecha(s): ${cosechas.map((c) => `${c.id} (${c.kg.toLocaleString("es-AR")} kg)`).join(", ")}`);

    /* vinos en tanque */
    const vinos = [];
    for (const v of def.vinos) {
      vinos.push(await must("POST", "/wine-lots", {
        vessel: v.vessel,
        startedOn: v.startedOn,
        volumeLiters: v.volumeLiters,
        sources: v.sources.map(([i, pct]) => ({ id: cosechas[i].id, pct })),
      }));
    }
    step(`${vinos.length} vino(s): ${vinos.map((v) => v.id).join(", ")}`);

    /* análisis del vino principal */
    if (def.analisis) {
      await must("POST", `/wine-lots/${vinos[0].id}/analysis`, {
        number: def.analisis.number,
        issuedAt: def.analisis.issuedAt,
        pdfBase64: await demoPdf(def.analisis.titulo, def.analisis.lineas),
      });
      step(`análisis ${def.analisis.number}`);
    }

    /* lote de embotellado */
    const lote = await must("POST", "/bottling-lots", {
      productId: product.id,
      vintage: def.lote.vintage,
      plannedQty: def.lote.plannedQty,
      bottledOn: def.lote.bottledOn,
      sources: def.lote.sources.map(([i, pct]) => ({ id: vinos[i].id, pct })),
      materials: def.lote.materials,
    });
    step(`lote de embotellado ${lote.id} (${def.lote.plannedQty} botellas)`);

    /* documentos */
    for (const [type, number, titulo, lineas] of def.docs) {
      await must("POST", `/bottling-lots/${lote.id}/docs`, {
        type, number, pdfBase64: await demoPdf(titulo, lineas),
      });
    }
    if (def.docs.length) step(`${def.docs.length} documento(s) privados con huella`);

    /* eventos de la cadena */
    const creados = [];
    for (const [kind, actorKey, description] of def.eventos) {
      const ev = await must("POST", "/events", {
        lotId: lote.id, kind, description,
        ...(actorKey ? { actorId: actors[actorKey].id } : {}),
      });
      creados.push({ ev, actorKey });
    }
    step(`${def.eventos.length} eventos de la cadena`);

    /* confirmaciones de terceros — el índice marca qué eventos acusan
       recibo; los demás quedan declarados sin confirmar (variación
       honesta de la cadena real) */
    const aConfirmar = def.confirmar === "todos"
      ? creados.map((_, i) => i)
      : def.confirmar ?? [];
    let confirmados = 0;
    for (const i of aConfirmar) {
      const { ev, actorKey } = creados[i];
      if (!actorKey) continue;
      const inv = await must("POST", `/events/${ev.id}/invitations`, { actorId: actors[actorKey].id });
      const saved = cookie;
      cookie = ""; // el tercero no tiene sesión de la bodega
      await must("POST", `/invitations/${inv.token}/acknowledge`, {});
      cookie = saved;
      confirmados++;
    }
    /* invitaciones emitidas pero nunca consumidas — quedan pendientes */
    let pendientes = 0;
    for (const i of def.invitarSinConfirmar ?? []) {
      const { ev, actorKey } = creados[i];
      if (!actorKey) continue;
      await must("POST", `/events/${ev.id}/invitations`, { actorId: actors[actorKey].id });
      pendientes++;
    }
    step(`${confirmados} eventos confirmados por su actor` +
      (pendientes ? ` · ${pendientes} invitación pendiente sin acuse` : ""));

    /* invalidación de un evento (corrección visible de la cadena) */
    if (def.invalidar) {
      const { ev } = creados[def.invalidar.indice];
      await must("POST", `/events/${ev.id}/revoke`, { reason: def.invalidar.reason });
      step(`evento invalidado: ${def.invalidar.reason.slice(0, 60)}…`);
    }

    /* códigos, cierre y publicación */
    await must("POST", `/bottling-lots/${lote.id}/codes`, {});
    await must("POST", `/bottling-lots/${lote.id}/close`, { actualQty: def.lote.plannedQty });
    await must("POST", `/bottling-lots/${lote.id}/publish`, {});
    step(`códigos generados, lote cerrado y publicado`);

    /* retiro posterior — la variación de verificación negativa. El
       evento recall se declara DESPUÉS del retiro para que la línea de
       tiempo cuente la historia en orden real. */
    if (def.retirar) {
      await must("POST", `/bottling-lots/${lote.id}/recall`, { reason: def.retirar });
      await must("POST", "/events", {
        lotId: lote.id, kind: "recall",
        description: `RETIRO VOLUNTARIO: ${def.retirar} — no consumir.`,
      });
      step(`lote RETIRADO: ${def.retirar.slice(0, 70)}…`);
    }

    /* escaneos de muestra — variación de estado de las botellas: alguna
       ya fue leída por alguien (scanCount y primera lectura visibles) */
    if (def.escanearPrimera) {
      const csvScan = (await must("GET", `/bottling-lots/${lote.id}/codes.csv`)).toString("utf8").replace(/^﻿/, "");
      const filasScan = csvScan.split(/\r?\n/).slice(1).filter(Boolean)
        .map((l) => l.split('","').map((x) => x.replace(/^"|"$/g, "")));
      const primera = filasScan.find((c) => c[3] === "active");
      if (primera) {
        const code = primera[2].split("/v/").pop();
        await must("POST", `/v/${encodeURIComponent(code)}/scan`, { scanId: crypto.randomUUID(), country: "AR" });
        step(`primera botella escaneada — estado «escaneada» con primera lectura`);
      }
    }

    /* QRs del lote */
    const dirLote = path.join(OUT, lote.id);
    mkdirSync(dirLote, { recursive: true });
    const csv = (await must("GET", `/bottling-lots/${lote.id}/codes.csv`)).toString("utf8").replace(/^﻿/, "");
    const rows = csv.split(/\r?\n/).slice(1).filter(Boolean)
      .map((l) => l.split('","').map((s) => s.replace(/^"|"$/g, "")));
    const activos = rows.filter((c) => c[3] === "active");
    writeFileSync(path.join(dirLote, "codigos.csv"), csv);

    const qrLote = await must("GET", `/bottling-lots/${lote.id}/qr`);
    writeFileSync(path.join(dirLote, "qr-ficha-completa.png"), qrLote);

    const pdf = await must("GET", `/bottling-lots/${lote.id}/qr.pdf?page=1&per=9`);
    writeFileSync(path.join(dirLote, "etiquetas-botellas.pdf"), pdf);

    const urls = [];
    for (const [i, c] of activos.slice(0, 3).entries()) {
      urls.push(c[2]);
      await QRCode.toFile(path.join(dirLote, `qr-botella-${i + 1}.png`), c[2], {
        errorCorrectionLevel: "M", margin: 2, width: 600,
      });
    }
    const fichaUrl = urls[0].replace(/\/v\/[^/]+$/, `/l/${lote.id}`);
    resumenLotes.push({
      lote: lote.id, producto: def.producto.name, variacion: def.etiqueta,
      fichaUrl, botellaUrls: urls, retirado: Boolean(def.retirar),
    });
    console.log(`  ${lote.id} · ${def.producto.name}`);
    console.log(`    ficha   : ${fichaUrl}`);
    urls.forEach((u, i) => console.log(`    botella ${i + 1}: ${u}`));
  }

  /* ---------- resumen ---------- */
  const sesion = await must("GET", "/session");
  const resumen = [
    `# Demo — ${resumenLotes.length} productos de Finca Los Andes (bodega ficticia)`,
    "",
    `Bodega: ${sesion.winery?.name ?? "Finca Los Andes"} · operador \`${EMAIL}\``,
    "",
    "## Los cinco lotes y sus variaciones de verificación",
    "",
    ...resumenLotes.flatMap((l) => [
      `### ${l.lote} — ${l.producto}`,
      "",
      `_${l.variacion}_`,
      "",
      `- ficha completa: ${l.fichaUrl}`,
      ...l.botellaUrls.map((u, i) => `- botella ${i + 1}: ${u}`),
      "",
    ]),
    "Cada carpeta `L-XXXX-XXXX/` tiene los QR imprimibles: `qr-botella-N.png`",
    "(estado de cada botella), `qr-ficha-completa.png` (toda la información",
    "del lote) y `etiquetas-botellas.pdf` (hoja A4 de etiquetas).",
    "",
    "Todos los datos y PDFs son ficticios.",
    "",
  ].join("\n");
  writeFileSync(path.join(OUT, "LEEME.md"), resumen);

  console.log(`\nListo. Archivos en ${OUT}\n`);
}

main().catch((e) => {
  console.error(`\n✗ ${e.message}\n`);
  process.exit(1);
});
