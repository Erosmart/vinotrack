// Vitrina estática de la demo — copia congelada de la instancia sembrada
// de referencia, con su evidencia on-chain REAL en Stellar testnet pública
// (el lote ancla en el ledger 5976055; la prueba Merkle recomputa en el
// navegador porque la criptografía es autocontenida y no depende del
// servidor que sirva la página).
//
// ¿Por qué existe? La instancia siembra su propia demo viva al arrancar
// (services/demo-seed.ts), pero esa siembra tarda ~1 minuto y depende de
// la red de testnet. La vitrina garantiza que el recorrido completo —
// lámina, QR escaneable, botella con cadena de suministro y sellos — se
// vea SIEMPRE, incluso con la base vacía o la siembra a medio hacer.
// Cuando la API responde con datos propios, la vitrina no aparece: los
// datos vivos de la instancia siempre ganan.
//
// Regenerar: exportar los JSON desde una instancia sembrada y correr
// scripts/build-vitrina.mjs (ver comentario al pie).

export const VITRINA_LOT_ID = "L-2026-0001";
export const VITRINA_CODE = "VT-Yhgj-mihpVC7qg";

import type { UnitInfo } from "../appApi";

type HerbarioRow = {
  id: string; product: string; cultivar: string | null; vintage: number | null;
  bottles: number | null; bottledOn: string | null; state: string; recalled: boolean;
};

type PublicLotPayload = {
  payload: Record<string, unknown>; dataHash: string; merkleRoot: string | null;
  recalled: boolean; recalledReason: string | null; registry: string;
  hasReceipt?: boolean;
  chain?: { status: string; txHash: string | null; ledger: number | null; explorer: string | null } | null;
  timeline: { kind: string; level: number; declaredBy: string; description: string | null; revoked: boolean; at: string }[];
  elabelI18n?: Record<string, Record<string, string>>;
  verify?: { local?: string; anchored?: boolean; note?: string };
};

type LotVerify = {
  lot: string; state: string; recalled: boolean;
  local: { dataHash: string | null; merkleRoot: string | null; snapshotHashOk: boolean | null; registry: string };
  testnet: Record<string, unknown>;
  note: string;
};

export const vitrinaHerbario: HerbarioRow[] = [
  {
    "id": "L-2026-0001",
    "product": "Los Andes Reserva Malbec 750 ml",
    "cultivar": "Malbec",
    "vintage": 2026,
    "bottles": 12,
    "bottledOn": "2026-11-20",
    "state": "closed",
    "recalled": false
  }
];

export const vitrinaUnidad: UnitInfo = {
  "ok": true,
  "unit": {
    "state": "active",
    "firstScanAt": null,
    "scanCount": 0
  },
  "lot": {
    "id": "L-2026-0001",
    "product": "Los Andes Reserva Malbec 750 ml",
    "cultivar": "Malbec",
    "formatMl": 750,
    "state": "closed",
    "recalled": false,
    "recalledReason": null,
    "dataHash": "5d659cc5969ef88d3f2f78dc800789d59a264eac81a5c66771939545121dde1e",
    "hasReceipt": true,
    "chain": {
      "status": "confirmed",
      "txHash": "4d5fe32911b3183c0b61c19bf5c3dab933a2ea7f9221c092949e2b620eb93a7f",
      "ledger": 5976055,
      "explorer": "https://stellar.expert/explorer/testnet/tx/4d5fe32911b3183c0b61c19bf5c3dab933a2ea7f9221c092949e2b620eb93a7f"
    },
    "snapshot": {
      "v": 2,
      "registry": "local",
      "winery": "Finca Los Andes (bodega ficticia)",
      "lot": "L-2026-0001",
      "product": "Los Andes Reserva Malbec 750 ml",
      "cultivar": "Malbec",
      "vintage": 2026,
      "region": "IG Valle de Uco",
      "formatMl": 750,
      "bottledOn": "2026-11-20",
      "bottles": 12,
      "elabel": {
        "lang": "es",
        "ingredients": [
          "uvas Malbec",
          "conservante: dióxido de azufre (sulfitos)"
        ],
        "allergens": [
          "sulfitos"
        ],
        "per100ml": {
          "energyKj": 351,
          "energyKcal": 84,
          "fatMg": 0,
          "saturatesMg": 0,
          "carbsMg": 2600,
          "sugarsMg": 600,
          "proteinMg": 0,
          "saltMg": 10
        }
      },
      "provenance": {
        "declaredBy": "bodega",
        "sources": [
          {
            "kind": "wine",
            "label": "Tanque T-07 → barricas de roble francés",
            "pct": 100,
            "sources": [
              {
                "kind": "harvest",
                "label": "Malbec · Finca El Cepillo",
                "pct": 60
              },
              {
                "kind": "harvest",
                "label": "Malbec · Finca El Cepillo",
                "pct": 40
              }
            ]
          }
        ]
      }
    },
    "elabelI18n": {
      "es": {
        "title": "Etiqueta electrónica",
        "note": "Información obligatoria del producto (datos declarados por la bodega).",
        "ingredients": "Ingredientes",
        "allergens": "Información alérgenos",
        "contains": "Contiene",
        "noAllergens": "Sin alérgenos declarados.",
        "nutrition": "Declaración nutricional (por 100 ml)",
        "energy": "Energía",
        "fat": "Grasas",
        "saturates": "Saturadas",
        "carbs": "Hidratos",
        "sugars": "Azúcares",
        "protein": "Proteínas",
        "salt": "Sal"
      },
      "en": {
        "title": "Electronic label",
        "note": "Mandatory product information (data declared by the winery).",
        "ingredients": "Ingredients",
        "allergens": "Allergen information",
        "contains": "Contains",
        "noAllergens": "No allergens declared.",
        "nutrition": "Nutrition declaration (per 100 ml)",
        "energy": "Energy",
        "fat": "Fat",
        "saturates": "Saturates",
        "carbs": "Carbohydrates",
        "sugars": "Sugars",
        "protein": "Protein",
        "salt": "Salt"
      },
      "it": {
        "title": "Etichetta elettronica",
        "note": "Informazioni obbligatorie sul prodotto (dati dichiarati dal produttore).",
        "ingredients": "Ingredienti",
        "allergens": "Informazioni sugli allergeni",
        "contains": "Contiene",
        "noAllergens": "Nessun allergene dichiarato.",
        "nutrition": "Dichiarazione nutrizionale (per 100 ml)",
        "energy": "Energia",
        "fat": "Grassi",
        "saturates": "Saturi",
        "carbs": "Carboidrati",
        "sugars": "Zuccheri",
        "protein": "Proteine",
        "salt": "Sale"
      },
      "fr": {
        "title": "Étiquette électronique",
        "note": "Informations obligatoires sur le produit (données déclarées par le producteur).",
        "ingredients": "Ingrédients",
        "allergens": "Informations sur les allergènes",
        "contains": "Contient",
        "noAllergens": "Aucun allergène déclaré.",
        "nutrition": "Déclaration nutritionnelle (pour 100 ml)",
        "energy": "Énergie",
        "fat": "Matières grasses",
        "saturates": "Saturées",
        "carbs": "Glucides",
        "sugars": "Sucres",
        "protein": "Protéines",
        "salt": "Sel"
      },
      "pt": {
        "title": "Etiqueta eletrónica",
        "note": "Informação obrigatória do produto (dados declarados pelo produtor).",
        "ingredients": "Ingredientes",
        "allergens": "Informação sobre alergénios",
        "contains": "Contém",
        "noAllergens": "Sem alergénios declarados.",
        "nutrition": "Declaração nutricional (por 100 ml)",
        "energy": "Energia",
        "fat": "Gorduras",
        "saturates": "Saturadas",
        "carbs": "Hidratos",
        "sugars": "Açúcares",
        "protein": "Proteínas",
        "salt": "Sal"
      },
      "de": {
        "title": "Elektronisches Etikett",
        "note": "Pflichtangaben zum Produkt (vom Erzeuger angegebene Daten).",
        "ingredients": "Zutaten",
        "allergens": "Allergeninformationen",
        "contains": "Enthält",
        "noAllergens": "Keine Allergene angegeben.",
        "nutrition": "Nährwertdeklaration (pro 100 ml)",
        "energy": "Energie",
        "fat": "Fett",
        "saturates": "Gesättigte Fettsäuren",
        "carbs": "Kohlenhydrate",
        "sugars": "Zucker",
        "protein": "Eiweiß",
        "salt": "Salz"
      }
    }
  },
  "timeline": [
    {
      "kind": "harvest",
      "description": "Cosecha manual de Malbec en Finca El Cepillo, San Carlos (Valle de Uco). 30.000 kg en dos entregas, 18 y 24 de marzo de 2026.",
      "actorName": "Finca El Cepillo",
      "actorRole": "farm",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "elaboration",
      "description": "Acarreo de la uva cosechada desde Finca El Cepillo hasta la bodega: 2 camiones con registro de cadena de custodia TAC-2026-118/119, mismo día de corte en ambas entregas.",
      "actorName": "Transporte Andino de Cargas",
      "actorRole": "supplier",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "elaboration",
      "description": "Fermentación en Tanque T-07 con levaduras seleccionadas. Sin colorantes, sin saborizantes, sin agregado de alcohol.",
      "actorName": null,
      "actorRole": null,
      "level": 1,
      "confirmed": false,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "aging",
      "description": "Crianza de 8 meses en barricas de roble francés.",
      "actorName": null,
      "actorRole": null,
      "level": 1,
      "confirmed": false,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "analysis",
      "description": "Análisis LEA-2026-1187: 14,0 % vol, SO2 total 98 mg/l. Colorantes no permitidos y saborizantes: NO DETECTADOS.",
      "actorName": "Laboratorio Enológico Andino",
      "actorRole": "lab",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "bottling",
      "description": "Embotellado el 20/11/2026: corcho natural Corchos del Sur (lote CS-2611), botella Vidriería Cuyana (lote VC-0457).",
      "actorName": "Corchos del Sur SA",
      "actorRole": "supplier",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "cert",
      "description": "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco, sin colorantes ni saborizantes (Ley General de Vinos N° 14.878, art. 20). Avalado por análisis LEA-2026-1187.",
      "actorName": "Certificadora Ética Agraria",
      "actorRole": "auditor",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "cert",
      "description": "SELLO «Libre de trabajo infantil»: auditoría social de la cosecha 2026 en Finca El Cepillo (informe AUD-ETA-2026-077).",
      "actorName": "Certificadora Ética Agraria",
      "actorRole": "auditor",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "export",
      "description": "Salida terrestre del lote hacia el puerto de Buenos Aires — remito TAC-R-2026-334, precinto aduanero AFIP-BCN-009811 verificado en origen y destino.",
      "actorName": "Transporte Andino de Cargas",
      "actorRole": "supplier",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "export",
      "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004521 emitido por el INV y e-label UE por QR (Reglamento (UE) 2021/2117).",
      "actorName": "Vinos del Plata GmbH",
      "actorRole": "importer",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "import",
      "description": "Recepción en depósito de Hamburgo: 12 botellas verificadas contra precinto AFIP-BCN-009811, sin roturas ni desviación de temperatura.",
      "actorName": "Vinos del Plata GmbH",
      "actorRole": "importer",
      "level": 1,
      "confirmed": true,
      "revoked": false,
      "at": "2026-11-28 22:43:17"
    }
  ],
  "merkle": {
    "codeHash": "9ba7149275405d918c62432ca32568de7b07a1da631897f63eee62e54c773405",
    "proof": {
      "leafIndex": 10,
      "treeSize": 12,
      "siblings": [
        {
          "position": "right",
          "hash": "ecd80586a34bb3fda84263e8eb7d843874aaf9aa98ad2ca2fe15f55c11371a95"
        },
        {
          "position": "left",
          "hash": "65f4f25b957111c42ae71611db81b1e74cd9bd002db16440814890616d6b629d"
        },
        {
          "position": "left",
          "hash": "ebedf0828c72ae1318f1ce0a77c7823ce6a23b919661f6a6c5c4d5a0b05f514e"
        }
      ]
    },
    "root": "177832226194ada94a631f82c7f3345985c8a100b0077f24ef0b8c4ce2f58ff4",
    "verified": true
  },
  "registry": "local",
  "note": "Verificación de la bodega anclada en Stellar Testnet — sin certificación externa."
};

export const vitrinaUnidadVerify: {
  verified: boolean; codeHash?: string;
  proof?: { leafIndex: number; treeSize: number; siblings: { position: "left" | "right"; hash: string }[] };
  root?: string; reason?: string; registry?: string;
} = {
  "verified": true,
  "codeHash": "9ba7149275405d918c62432ca32568de7b07a1da631897f63eee62e54c773405",
  "proof": {
    "leafIndex": 10,
    "treeSize": 12,
    "siblings": [
      {
        "position": "right",
        "hash": "ecd80586a34bb3fda84263e8eb7d843874aaf9aa98ad2ca2fe15f55c11371a95"
      },
      {
        "position": "left",
        "hash": "65f4f25b957111c42ae71611db81b1e74cd9bd002db16440814890616d6b629d"
      },
      {
        "position": "left",
        "hash": "ebedf0828c72ae1318f1ce0a77c7823ce6a23b919661f6a6c5c4d5a0b05f514e"
      }
    ]
  },
  "root": "177832226194ada94a631f82c7f3345985c8a100b0077f24ef0b8c4ce2f58ff4",
  "registry": "local"
};

export const vitrinaFicha: PublicLotPayload = {
  "payload": {
    "v": 2,
    "registry": "local",
    "winery": "Finca Los Andes (bodega ficticia)",
    "lot": "L-2026-0001",
    "product": "Los Andes Reserva Malbec 750 ml",
    "cultivar": "Malbec",
    "vintage": 2026,
    "region": "IG Valle de Uco",
    "formatMl": 750,
    "bottledOn": "2026-11-20",
    "bottles": 12,
    "elabel": {
      "lang": "es",
      "ingredients": [
        "uvas Malbec",
        "conservante: dióxido de azufre (sulfitos)"
      ],
      "allergens": [
        "sulfitos"
      ],
      "per100ml": {
        "energyKj": 351,
        "energyKcal": 84,
        "fatMg": 0,
        "saturatesMg": 0,
        "carbsMg": 2600,
        "sugarsMg": 600,
        "proteinMg": 0,
        "saltMg": 10
      }
    },
    "provenance": {
      "declaredBy": "bodega",
      "sources": [
        {
          "kind": "wine",
          "label": "Tanque T-07 → barricas de roble francés",
          "pct": 100,
          "sources": [
            {
              "kind": "harvest",
              "label": "Malbec · Finca El Cepillo",
              "pct": 60
            },
            {
              "kind": "harvest",
              "label": "Malbec · Finca El Cepillo",
              "pct": 40
            }
          ]
        }
      ]
    }
  },
  "dataHash": "5d659cc5969ef88d3f2f78dc800789d59a264eac81a5c66771939545121dde1e",
  "merkleRoot": "177832226194ada94a631f82c7f3345985c8a100b0077f24ef0b8c4ce2f58ff4",
  "registry": "local",
  "recalled": false,
  "hasReceipt": true,
  "chain": {
    "status": "confirmed",
    "txHash": "4d5fe32911b3183c0b61c19bf5c3dab933a2ea7f9221c092949e2b620eb93a7f",
    "ledger": 5976055,
    "explorer": "https://stellar.expert/explorer/testnet/tx/4d5fe32911b3183c0b61c19bf5c3dab933a2ea7f9221c092949e2b620eb93a7f"
  },
  "recalledReason": null,
  "timeline": [
    {
      "kind": "harvest",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Cosecha manual de Malbec en Finca El Cepillo, San Carlos (Valle de Uco). 30.000 kg en dos entregas, 18 y 24 de marzo de 2026.",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "elaboration",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Acarreo de la uva cosechada desde Finca El Cepillo hasta la bodega: 2 camiones con registro de cadena de custodia TAC-2026-118/119, mismo día de corte en ambas entregas.",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "elaboration",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Fermentación en Tanque T-07 con levaduras seleccionadas. Sin colorantes, sin saborizantes, sin agregado de alcohol.",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "aging",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Crianza de 8 meses en barricas de roble francés.",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "analysis",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Análisis LEA-2026-1187: 14,0 % vol, SO2 total 98 mg/l. Colorantes no permitidos y saborizantes: NO DETECTADOS.",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "bottling",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Embotellado el 20/11/2026: corcho natural Corchos del Sur (lote CS-2611), botella Vidriería Cuyana (lote VC-0457).",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "cert",
      "level": 1,
      "declaredBy": "bodega",
      "description": "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco, sin colorantes ni saborizantes (Ley General de Vinos N° 14.878, art. 20). Avalado por análisis LEA-2026-1187.",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "cert",
      "level": 1,
      "declaredBy": "bodega",
      "description": "SELLO «Libre de trabajo infantil»: auditoría social de la cosecha 2026 en Finca El Cepillo (informe AUD-ETA-2026-077).",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "export",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Salida terrestre del lote hacia el puerto de Buenos Aires — remito TAC-R-2026-334, precinto aduanero AFIP-BCN-009811 verificado en origen y destino.",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "export",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004521 emitido por el INV y e-label UE por QR (Reglamento (UE) 2021/2117).",
      "revoked": false,
      "at": "2026-11-28 22:11:29"
    },
    {
      "kind": "import",
      "level": 1,
      "declaredBy": "bodega",
      "description": "Recepción en depósito de Hamburgo: 12 botellas verificadas contra precinto AFIP-BCN-009811, sin roturas ni desviación de temperatura.",
      "revoked": false,
      "at": "2026-11-28 22:43:17"
    }
  ],
  "elabelI18n": {
    "es": {
      "title": "Etiqueta electrónica",
      "note": "Información obligatoria del producto (datos declarados por la bodega).",
      "ingredients": "Ingredientes",
      "allergens": "Información alérgenos",
      "contains": "Contiene",
      "noAllergens": "Sin alérgenos declarados.",
      "nutrition": "Declaración nutricional (por 100 ml)",
      "energy": "Energía",
      "fat": "Grasas",
      "saturates": "Saturadas",
      "carbs": "Hidratos",
      "sugars": "Azúcares",
      "protein": "Proteínas",
      "salt": "Sal"
    },
    "en": {
      "title": "Electronic label",
      "note": "Mandatory product information (data declared by the winery).",
      "ingredients": "Ingredients",
      "allergens": "Allergen information",
      "contains": "Contains",
      "noAllergens": "No allergens declared.",
      "nutrition": "Nutrition declaration (per 100 ml)",
      "energy": "Energy",
      "fat": "Fat",
      "saturates": "Saturates",
      "carbs": "Carbohydrates",
      "sugars": "Sugars",
      "protein": "Protein",
      "salt": "Salt"
    },
    "it": {
      "title": "Etichetta elettronica",
      "note": "Informazioni obbligatorie sul prodotto (dati dichiarati dal produttore).",
      "ingredients": "Ingredienti",
      "allergens": "Informazioni sugli allergeni",
      "contains": "Contiene",
      "noAllergens": "Nessun allergene dichiarato.",
      "nutrition": "Dichiarazione nutrizionale (per 100 ml)",
      "energy": "Energia",
      "fat": "Grassi",
      "saturates": "Saturi",
      "carbs": "Carboidrati",
      "sugars": "Zuccheri",
      "protein": "Proteine",
      "salt": "Sale"
    },
    "fr": {
      "title": "Étiquette électronique",
      "note": "Informations obligatoires sur le produit (données déclarées par le producteur).",
      "ingredients": "Ingrédients",
      "allergens": "Informations sur les allergènes",
      "contains": "Contient",
      "noAllergens": "Aucun allergène déclaré.",
      "nutrition": "Déclaration nutritionnelle (pour 100 ml)",
      "energy": "Énergie",
      "fat": "Matières grasses",
      "saturates": "Saturées",
      "carbs": "Glucides",
      "sugars": "Sucres",
      "protein": "Protéines",
      "salt": "Sel"
    },
    "pt": {
      "title": "Etiqueta eletrónica",
      "note": "Informação obrigatória do produto (dados declarados pelo produtor).",
      "ingredients": "Ingredientes",
      "allergens": "Informação sobre alergénios",
      "contains": "Contém",
      "noAllergens": "Sem alergénios declarados.",
      "nutrition": "Declaração nutricional (por 100 ml)",
      "energy": "Energia",
      "fat": "Gorduras",
      "saturates": "Saturadas",
      "carbs": "Hidratos",
      "sugars": "Açúcares",
      "protein": "Proteínas",
      "salt": "Sal"
    },
    "de": {
      "title": "Elektronisches Etikett",
      "note": "Pflichtangaben zum Produkt (vom Erzeuger angegebene Daten).",
      "ingredients": "Zutaten",
      "allergens": "Allergeninformationen",
      "contains": "Enthält",
      "noAllergens": "Keine Allergene angegeben.",
      "nutrition": "Nährwertdeklaration (pro 100 ml)",
      "energy": "Energie",
      "fat": "Fett",
      "saturates": "Gesättigte Fettsäuren",
      "carbs": "Kohlenhydrate",
      "sugars": "Zucker",
      "protein": "Eiweiß",
      "salt": "Salz"
    }
  },
  "verify": {
    "local": "/api/l/:id + /api/v/:code — recomputar SHA-256 del payload",
    "anchored": true,
    "note": "Anclado en Stellar Testnet — verificación de la bodega, sin certificación externa."
  }
};

export const vitrinaFichaVerify: LotVerify = {
  "lot": "L-2026-0001",
  "state": "closed",
  "recalled": false,
  "local": {
    "dataHash": "5d659cc5969ef88d3f2f78dc800789d59a264eac81a5c66771939545121dde1e",
    "merkleRoot": "177832226194ada94a631f82c7f3345985c8a100b0077f24ef0b8c4ce2f58ff4",
    "snapshotHashOk": true,
    "registry": "local"
  },
  "testnet": {
    "status": "confirmed",
    "txHash": "4d5fe32911b3183c0b61c19bf5c3dab933a2ea7f9221c092949e2b620eb93a7f",
    "ledger": 5976055,
    "explorer": "https://stellar.expert/explorer/testnet/tx/4d5fe32911b3183c0b61c19bf5c3dab933a2ea7f9221c092949e2b620eb93a7f"
  },
  "note": "Verificación de la bodega — el estado testnet refleja la escritura real del pipeline; confirmada no equivale a certificación externa."
};

// Regeneración: contra una instancia sembrada —
//   curl $API/api/herbario
//   curl $API/api/v/VT-…           curl $API/api/v/VT-…/verify
//   curl $API/api/l/L-…            curl $API/api/l/L-…/verify
// y reemplazar los literales de arriba (los ids de la demo son fijos).
