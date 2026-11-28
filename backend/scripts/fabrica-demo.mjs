// =====================================================================
// Fábrica de demo — VinoTrack
// ---------------------------------------------------------------------
// Simula a una bodega que da de alta UN producto completo, de punta a punta,
// usando SOLO la API pública del backend (no toca código ni la base a mano):
//
//   bodega → actores de la cadena → producto con e-label UE → cosechas →
//   vino en tanque + análisis de laboratorio → lote de embotellado con
//   insumos → documentos (VI-1, análisis, certificado IG) → eventos de la
//   cadena (cosecha, elaboración, crianza, análisis, embotellado, sellos,
//   exportación) → confirmaciones de terceros → códigos por botella →
//   cierre → publicación → QRs.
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

async function main() {
  console.log(`\nVinoTrack · fábrica de demo → ${API}\n`);

  /* ---------- 1. Bodega ---------- */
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
  await must("PATCH", "/winery", {
    cuit: "30-00000000-0 (ficticio)",
    invNumber: "INV A-00000 (ficticio)",
    address: "Ruta 89 km 12, Tupungato, Valle de Uco, Mendoza",
  });
  step("perfil de bodega: CUIT, inscripción INV y dirección");

  /* ---------- 2. Actores de la cadena ---------- */
  const actorDefs = {
    finca: { name: "Finca El Cepillo", role: "farm", location: "San Carlos, Valle de Uco, Mendoza" },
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
  step("7 actores: finca, 2 proveedores de insumos, laboratorio, auditor, importador y transportista");

  /* ---------- 3. Producto (SKU) con e-label UE ---------- */
  const productName = "Los Andes Reserva Malbec 750 ml";
  const product = await findOrCreate("/products", (p) => p.name === productName, "/products", {
    name: productName,
    cultivar: "Malbec",
    formatMl: 750,
    region: "IG Valle de Uco",
    elabel: {
      lang: "es",
      // Reglamento (UE) 2021/2117: ingredientes en orden decreciente
      ingredients: ["uvas Malbec", "conservante: dióxido de azufre (sulfitos)"],
      allergens: ["sulfitos"],
      per100ml: {
        energyKj: 351, energyKcal: 84,
        fatMg: 0, saturatesMg: 0,
        carbsMg: 2600, sugarsMg: 600,
        proteinMg: 0, saltMg: 10,
      },
    },
  });
  step(`producto: ${productName} (e-label UE: ingredientes, alérgenos, nutrición)`);

  /* ---------- 4. Cosechas ---------- */
  const cepas = await must("GET", "/cepas");
  const malbec = cepas.find((c) => /malbec/i.test(c.name));
  if (!malbec) throw new Error("la cepa Malbec no está en el catálogo");
  const cosecha1 = await must("POST", "/harvest-lots", {
    farmId: actors.finca.id, cepaId: malbec.id, kg: 18000, deliveredOn: "2026-03-18", brix: 25.1,
  });
  const cosecha2 = await must("POST", "/harvest-lots", {
    farmId: actors.finca.id, cepaId: malbec.id, kg: 12000, deliveredOn: "2026-03-24", brix: 24.6,
  });
  step(`cosechas ${cosecha1.id} (18.000 kg) y ${cosecha2.id} (12.000 kg) de Finca El Cepillo`);

  /* ---------- 5. Vino en tanque + análisis ---------- */
  const vino = await must("POST", "/wine-lots", {
    vessel: "Tanque T-07 → barricas de roble francés",
    startedOn: "2026-03-26",
    volumeLiters: 21000,
    sources: [{ id: cosecha1.id, pct: 60 }, { id: cosecha2.id, pct: 40 }],
  });
  await must("POST", `/wine-lots/${vino.id}/analysis`, {
    number: "LEA-2026-1187",
    issuedAt: "2026-10-30",
    pdfBase64: await demoPdf("Análisis de laboratorio — Malbec, Tanque T-07", [
      "Laboratorio Enológico Andino (ficticio)",
      "Grado alcohólico: 14,0 % vol",
      "Acidez total: 5,4 g/l · Azúcares reductores: 1,8 g/l",
      "SO2 total: 98 mg/l (límite UE tintos: 150 mg/l)",
      "Materias colorantes no permitidas (HPLC, método INV): NO DETECTADAS",
      "Aromatizantes / saborizantes añadidos: NO DETECTADOS",
      "Resultado: apto. Producto genuino según Ley General de Vinos N° 14.878.",
    ]),
  });
  step(`vino ${vino.id} (21.000 l, corte 60/40 de las cosechas) + análisis LEA-2026-1187`);

  /* ---------- 6. Lote de embotellado ---------- */
  const PLANNED = 12;
  const ACTUAL = 12;
  const lote = await must("POST", "/bottling-lots", {
    productId: product.id,
    vintage: 2026,
    plannedQty: PLANNED,
    bottledOn: "2026-11-20",
    sources: [{ id: vino.id, pct: 100 }],
    materials: {
      corcho: "Corchos del Sur SA · corcho natural 49 mm · lote CS-2611",
      botella: "Vidriería Cuyana SA · Bordelesa 750 ml · lote VC-0457",
      etiqueta: "Etiqueta con QR único por botella · tirada ET-2026-11",
    },
  });
  step(`lote de embotellado ${lote.id} (${PLANNED} botellas de demo)`);

  /* ---------- 7. Documentos de exportación ---------- */
  const docs = [
    ["vi1", "VI1-AR-2026-004521", "2026-11-22", "Documento VI-1 — importación de vino en la UE", [
      "Reglamento Delegado (UE) 2018/273",
      "Emisor: Instituto Nacional de Vitivinicultura (autoridad competente)",
      `Producto: ${productName} · Lote ${lote.id} · Añada 2026`,
      "Certificado: elaborado con prácticas enológicas OIV/UE autorizadas",
      "Informe de análisis adjunto: LEA-2026-1187",
      "Destino: Vinos del Plata GmbH, Hamburgo (DE)",
    ]],
    ["lab_analysis", "LEA-2026-1187", "2026-10-30", "Análisis de laboratorio del lote", [
      "Ver informe del vino de origen (Tanque T-07).",
      "Sin colorantes ni saborizantes añadidos.",
    ]],
    ["ig_cert", "IG-VU-2026-0193", "2026-11-21", "Certificado de Indicación Geográfica", [
      "IG Valle de Uco — uvas 100% de Finca El Cepillo, San Carlos, Mendoza.",
    ]],
    ["conformity", "AUD-ETA-2026-077", "2026-04-15", "Informe de auditoría social de cosecha", [
      "Certificadora Ética Agraria (ficticia)",
      "Alcance: cosecha 2026, Finca El Cepillo",
      "Verificado: sin trabajo infantil · registro laboral de cosechadores · edad mínima",
      "Resultado: conforme.",
    ]],
  ];
  for (const [type, number, issuedAt, titulo, lineas] of docs) {
    await must("POST", `/bottling-lots/${lote.id}/docs`, {
      type, number, issuedAt, pdfBase64: await demoPdf(titulo, lineas),
    });
  }
  step("documentos: VI-1, análisis, certificado IG, auditoría social (PDF privados + huella)");

  /* ---------- 8. Eventos de la cadena + sellos ---------- */
  const eventos = [
    ["harvest", "finca", "Cosecha manual de Malbec en Finca El Cepillo, San Carlos (Valle de Uco). 30.000 kg en dos entregas, 18 y 24 de marzo de 2026."],
    ["elaboration", "transporte", "Acarreo de la uva cosechada desde Finca El Cepillo hasta la bodega: 2 camiones con registro de cadena de custodia TAC-2026-118/119, mismo día de corte en ambas entregas."],
    ["elaboration", null, "Fermentación en Tanque T-07 con levaduras seleccionadas. Sin colorantes, sin saborizantes, sin agregado de alcohol."],
    ["aging", null, "Crianza de 8 meses en barricas de roble francés."],
    ["analysis", "lab", "Análisis LEA-2026-1187: 14,0 % vol, SO2 total 98 mg/l. Colorantes no permitidos y saborizantes: NO DETECTADOS."],
    ["bottling", "corchos", `Embotellado el 20/11/2026: corcho natural Corchos del Sur (lote CS-2611), botella Vidriería Cuyana (lote VC-0457).`],
    ["cert", "auditor", "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco, sin colorantes ni saborizantes (Ley General de Vinos N° 14.878, art. 20). Avalado por análisis LEA-2026-1187."],
    ["cert", "auditor", "SELLO «Libre de trabajo infantil»: auditoría social de la cosecha 2026 en Finca El Cepillo (informe AUD-ETA-2026-077)."],
    ["export", "transporte", "Salida terrestre del lote hacia el puerto de Buenos Aires — remito TAC-R-2026-334, precinto aduanero AFIP-BCN-009811 verificado en origen y destino."],
    ["export", "importador", "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004521 emitido por el INV y e-label UE por QR (Reglamento (UE) 2021/2117)."],
  ];
  const creados = [];
  for (const [kind, actorKey, description] of eventos) {
    const ev = await must("POST", "/events", {
      lotId: lote.id, kind, description,
      ...(actorKey ? { actorId: actors[actorKey].id } : {}),
    });
    creados.push({ ev, actorKey });
  }
  step(`${eventos.length} eventos de la cadena, incluidos los sellos «Vino argentino genuino» y «Libre de trabajo infantil»`);

  /* ---------- 9. Confirmación de terceros ---------- */
  // La bodega invita a cada actor a confirmar SU evento. En la demo el script
  // hace de tercero y acepta la invitación. Con Stellar testnet configurado en
  // el servidor, cada aceptación se ancla como atestación on-chain y el
  // contrato sube el nivel (3 finca/proveedor/importador, 4 laboratorio/auditor).
  let confirmados = 0;
  for (const { ev, actorKey } of creados) {
    if (!actorKey) continue;
    const inv = await must("POST", `/events/${ev.id}/invitations`, { actorId: actors[actorKey].id });
    const saved = cookie;
    cookie = ""; // el tercero no tiene sesión de la bodega
    await must("POST", `/invitations/${inv.token}/acknowledge`, {});
    cookie = saved;
    confirmados++;
  }
  step(`${confirmados} eventos confirmados por su actor (finca, laboratorio, proveedor, auditor, importador)`);

  /* ---------- 10. Códigos por botella, cierre y publicación ---------- */
  await must("POST", `/bottling-lots/${lote.id}/codes`, {});
  await must("POST", `/bottling-lots/${lote.id}/close`, { actualQty: ACTUAL });
  await must("POST", `/bottling-lots/${lote.id}/publish`, {});
  step(`códigos únicos generados, lote cerrado (${ACTUAL} botellas activas, sobrantes anulados) y publicado`);

  /* ---------- 11. QRs ---------- */
  mkdirSync(OUT, { recursive: true });
  const csv = (await must("GET", `/bottling-lots/${lote.id}/codes.csv`)).toString("utf8").replace(/^\uFEFF/, "");
  const rows = csv.split(/\r?\n/).slice(1).filter(Boolean)
    .map((l) => l.split('","').map((s) => s.replace(/^"|"$/g, "")));
  const activos = rows.filter((c) => c[3] === "active");
  writeFileSync(path.join(OUT, "codigos.csv"), csv);

  // QR del lote (ficha completa) — lo genera el propio backend
  const qrLote = await must("GET", `/bottling-lots/${lote.id}/qr`);
  writeFileSync(path.join(OUT, "qr-ficha-completa.png"), qrLote);

  // Hoja A4 de etiquetas por botella — también del backend
  const pdf = await must("GET", `/bottling-lots/${lote.id}/qr.pdf?page=1&per=9`);
  writeFileSync(path.join(OUT, "etiquetas-botellas.pdf"), pdf);

  // Las URLs salen del CSV del propio servidor (usa su PUBLIC_BASE_URL), así
  // los QR de botella apuntan al mismo sitio que las etiquetas impresas.
  const sesion = await must("GET", "/session");
  const urls = [];
  for (const [i, c] of activos.slice(0, 3).entries()) {
    urls.push(c[2]);
    await QRCode.toFile(path.join(OUT, `qr-estado-botella-${i + 1}.png`), c[2], {
      errorCorrectionLevel: "M", margin: 2, width: 600,
    });
  }
  const fichaUrl = urls[0].replace(/\/v\/[^/]+$/, `/l/${lote.id}`);

  const resumen = [
    `# Producto de demo — ${productName}`,
    "",
    `Bodega: ${sesion.winery?.name ?? "Finca Los Andes (bodega ficticia)"} · operador \`${EMAIL}\``,
    `Lote: **${lote.id}** · ${ACTUAL} botellas · añada 2026 · embotellado 20/11/2026`,
    "",
    "## Los dos QR",
    "",
    `- **qr-estado-botella-N.png** → verifica el ESTADO de esa botella (código único, activa/escaneada/retirada, prueba criptográfica).`,
    ...urls.map((u, i) => `  - botella ${i + 1}: ${u}`),
    `- **qr-ficha-completa.png** → toda la información del lote: e-label UE, origen, cadena de suministro y sellos.`,
    `  - ${fichaUrl}`,
    "",
    "## Qué se cargó",
    "",
    "- Actores: Finca El Cepillo (finca), Corchos del Sur y Vidriería Cuyana (proveedores), Laboratorio Enológico Andino, Certificadora Ética Agraria (auditor), Vinos del Plata GmbH (importador).",
    "- E-label UE: uvas Malbec, sulfitos; 84 kcal / 100 ml.",
    "- Cosechas 18.000 + 12.000 kg → vino Tanque T-07 (21.000 l) → lote de embotellado con corcho y botella trazados.",
    "- Documentos: VI-1, análisis de laboratorio, certificado IG, auditoría social.",
    "- Sellos: «Vino argentino genuino» y «Libre de trabajo infantil», confirmados por el auditor.",
    "",
    "Todos los datos y PDFs son ficticios.",
    "",
  ].join("\n");
  writeFileSync(path.join(OUT, "LEEME.md"), resumen);

  console.log(`\nListo. Archivos en ${OUT}`);
  console.log(`  ficha completa : ${fichaUrl}`);
  urls.forEach((u, i) => console.log(`  botella ${i + 1}      : ${u}`));
  console.log("");
}

main().catch((e) => {
  console.error(`\n✗ ${e.message}\n`);
  process.exit(1);
});
