// GENERADO por scripts/export-vitrina.mjs — no editar a mano.
// Copia congelada de la demo de referencia; regenerar contra una instancia
// sembrada y confirmada on-chain. Ver el comentario de ./index.ts.

export const herbarioJson = [
  {
    "id": "L-2026-0001",
    "product": "Los Andes Reserva Malbec 750 ml",
    "cultivar": "Malbec",
    "vintage": 2026,
    "bottles": 12,
    "bottledOn": "2026-11-20",
    "state": "closed",
    "recalled": false
  },
  {
    "id": "L-2026-0002",
    "product": "El Cepillo Torrontés de Altura 750 ml",
    "cultivar": "Torrontés",
    "vintage": 2026,
    "bottles": 12,
    "bottledOn": "2026-07-02",
    "state": "closed",
    "recalled": false
  },
  {
    "id": "L-2026-0003",
    "product": "Vino deMonte Cabernet Sauvignon 750 ml",
    "cultivar": "Cabernet Sauvignon",
    "vintage": 2024,
    "bottles": 12,
    "bottledOn": "2025-09-15",
    "state": "closed",
    "recalled": false
  },
  {
    "id": "L-2026-0004",
    "product": "Gran Corte Andino 750 ml",
    "cultivar": "Malbec",
    "vintage": 2025,
    "bottles": 12,
    "bottledOn": "2026-08-05",
    "state": "closed",
    "recalled": false
  },
  {
    "id": "L-2026-0005",
    "product": "Rosado de Los Andes 750 ml",
    "cultivar": "Malbec",
    "vintage": 2026,
    "bottles": 12,
    "bottledOn": "2026-06-20",
    "state": "recalled",
    "recalled": true
  }
];

export const lotesJson = [
  {
    "lotId": "L-2026-0001",
    "code": "VT-q179yKXtKq6vPg",
    "product": "Los Andes Reserva Malbec 750 ml",
    "recalled": false,
    "ficha": {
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
      "merkleRoot": "140514bae3a7818142dec6ff3e5867e7bd8d92d57f659f93c1d4b1756c3e3f53",
      "registry": "local",
      "recalled": false,
      "hasReceipt": true,
      "chain": {
        "status": "confirmed",
        "txHash": "4f3047a71df4c801f52c61ca03016839684de80b586519e00ba1c55eda868e4d",
        "ledger": 5982833,
        "explorer": "https://stellar.expert/explorer/testnet/tx/4f3047a71df4c801f52c61ca03016839684de80b586519e00ba1c55eda868e4d"
      },
      "recalledReason": null,
      "timeline": [
        {
          "kind": "harvest",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Cosecha manual de Malbec en Finca El Cepillo, San Carlos (Valle de Uco). 30.000 kg en dos entregas, 18 y 24 de marzo de 2026.",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Acarreo de la uva cosechada desde Finca El Cepillo hasta la bodega: 2 camiones con registro de cadena de custodia TAC-2026-118/119, mismo día de corte en ambas entregas.",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Fermentación en Tanque T-07 con levaduras seleccionadas. Sin colorantes, sin saborizantes, sin agregado de alcohol.",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "aging",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Crianza de 8 meses en barricas de roble francés.",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "analysis",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Análisis LEA-2026-1187: 14,0 % vol, SO2 total 98 mg/l. Colorantes no permitidos y saborizantes: NO DETECTADOS.",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "bottling",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Embotellado el 20/11/2026: corcho natural Corchos del Sur (lote CS-2611), botella Vidriería Cuyana (lote VC-0457).",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "cert",
          "level": 1,
          "declaredBy": "bodega",
          "description": "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco, sin colorantes ni saborizantes (Ley General de Vinos N° 14.878, art. 20). Avalado por análisis LEA-2026-1187.",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "cert",
          "level": 1,
          "declaredBy": "bodega",
          "description": "SELLO «Libre de trabajo infantil»: auditoría social de la cosecha 2026 en Finca El Cepillo (informe AUD-ETA-2026-077).",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "export",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Salida terrestre del lote hacia el puerto de Buenos Aires — remito TAC-R-2026-334, precinto aduanero AFIP-BCN-009811 verificado en origen y destino.",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "export",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004521 emitido por el INV y e-label UE por QR (Reglamento (UE) 2021/2117).",
          "revoked": false,
          "at": "2026-11-29 07:36:05"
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
    },
    "fichaVerify": {
      "lot": "L-2026-0001",
      "state": "closed",
      "recalled": false,
      "local": {
        "dataHash": "5d659cc5969ef88d3f2f78dc800789d59a264eac81a5c66771939545121dde1e",
        "merkleRoot": "140514bae3a7818142dec6ff3e5867e7bd8d92d57f659f93c1d4b1756c3e3f53",
        "snapshotHashOk": true,
        "registry": "local"
      },
      "testnet": {
        "status": "confirmed",
        "txHash": "4f3047a71df4c801f52c61ca03016839684de80b586519e00ba1c55eda868e4d",
        "ledger": 5982833,
        "explorer": "https://stellar.expert/explorer/testnet/tx/4f3047a71df4c801f52c61ca03016839684de80b586519e00ba1c55eda868e4d"
      },
      "note": "Verificación de la bodega — el estado testnet refleja la escritura real del pipeline; confirmada no equivale a certificación externa."
    },
    "unidad": {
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
          "txHash": "4f3047a71df4c801f52c61ca03016839684de80b586519e00ba1c55eda868e4d",
          "ledger": 5982833,
          "explorer": "https://stellar.expert/explorer/testnet/tx/4f3047a71df4c801f52c61ca03016839684de80b586519e00ba1c55eda868e4d"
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
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "elaboration",
          "description": "Acarreo de la uva cosechada desde Finca El Cepillo hasta la bodega: 2 camiones con registro de cadena de custodia TAC-2026-118/119, mismo día de corte en ambas entregas.",
          "actorName": "Transporte Andino de Cargas",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "elaboration",
          "description": "Fermentación en Tanque T-07 con levaduras seleccionadas. Sin colorantes, sin saborizantes, sin agregado de alcohol.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "aging",
          "description": "Crianza de 8 meses en barricas de roble francés.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "analysis",
          "description": "Análisis LEA-2026-1187: 14,0 % vol, SO2 total 98 mg/l. Colorantes no permitidos y saborizantes: NO DETECTADOS.",
          "actorName": "Laboratorio Enológico Andino",
          "actorRole": "lab",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "bottling",
          "description": "Embotellado el 20/11/2026: corcho natural Corchos del Sur (lote CS-2611), botella Vidriería Cuyana (lote VC-0457).",
          "actorName": "Corchos del Sur SA",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "cert",
          "description": "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco, sin colorantes ni saborizantes (Ley General de Vinos N° 14.878, art. 20). Avalado por análisis LEA-2026-1187.",
          "actorName": "Certificadora Ética Agraria",
          "actorRole": "auditor",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "cert",
          "description": "SELLO «Libre de trabajo infantil»: auditoría social de la cosecha 2026 en Finca El Cepillo (informe AUD-ETA-2026-077).",
          "actorName": "Certificadora Ética Agraria",
          "actorRole": "auditor",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "export",
          "description": "Salida terrestre del lote hacia el puerto de Buenos Aires — remito TAC-R-2026-334, precinto aduanero AFIP-BCN-009811 verificado en origen y destino.",
          "actorName": "Transporte Andino de Cargas",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        },
        {
          "kind": "export",
          "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004521 emitido por el INV y e-label UE por QR (Reglamento (UE) 2021/2117).",
          "actorName": "Vinos del Plata GmbH",
          "actorRole": "importer",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:05"
        }
      ],
      "merkle": {
        "codeHash": "ac3e36527cd114a9c070069374c553b121da450025e9f30d53407657939d4d81",
        "proof": {
          "leafIndex": 8,
          "treeSize": 12,
          "siblings": [
            {
              "position": "right",
              "hash": "ee1813d930d6fcaf517e5dd33500c9483219da4368dec83096844940c47f4424"
            },
            {
              "position": "right",
              "hash": "4afcc705a84166a1414e78ae7372e04f7ed2218a34c414a2b8c358003d9ca498"
            },
            {
              "position": "left",
              "hash": "b073de4ad90f29bf891f60d2b508dd2aa98fa8dec24776225ed9fef07bb445fb"
            }
          ]
        },
        "root": "140514bae3a7818142dec6ff3e5867e7bd8d92d57f659f93c1d4b1756c3e3f53",
        "verified": true
      },
      "registry": "local",
      "note": "Verificación de la bodega anclada en Stellar Testnet — sin certificación externa."
    },
    "unidadVerify": {
      "verified": true,
      "codeHash": "ac3e36527cd114a9c070069374c553b121da450025e9f30d53407657939d4d81",
      "proof": {
        "leafIndex": 8,
        "treeSize": 12,
        "siblings": [
          {
            "position": "right",
            "hash": "ee1813d930d6fcaf517e5dd33500c9483219da4368dec83096844940c47f4424"
          },
          {
            "position": "right",
            "hash": "4afcc705a84166a1414e78ae7372e04f7ed2218a34c414a2b8c358003d9ca498"
          },
          {
            "position": "left",
            "hash": "b073de4ad90f29bf891f60d2b508dd2aa98fa8dec24776225ed9fef07bb445fb"
          }
        ]
      },
      "root": "140514bae3a7818142dec6ff3e5867e7bd8d92d57f659f93c1d4b1756c3e3f53",
      "registry": "local"
    }
  },
  {
    "lotId": "L-2026-0002",
    "code": "VT-t8XxlIlJZoaxyg",
    "product": "El Cepillo Torrontés de Altura 750 ml",
    "recalled": false,
    "ficha": {
      "payload": {
        "v": 2,
        "registry": "local",
        "winery": "Finca Los Andes (bodega ficticia)",
        "lot": "L-2026-0002",
        "product": "El Cepillo Torrontés de Altura 750 ml",
        "cultivar": "Torrontés",
        "vintage": 2026,
        "region": "IG Valle de Uco",
        "formatMl": 750,
        "bottledOn": "2026-07-02",
        "bottles": 12,
        "elabel": {
          "lang": "es",
          "ingredients": [
            "uvas Torrontés",
            "conservante: dióxido de azufre (sulfitos)"
          ],
          "allergens": [
            "sulfitos"
          ],
          "per100ml": {
            "energyKj": 320,
            "energyKcal": 77,
            "fatMg": 0,
            "saturatesMg": 0,
            "carbsMg": 3100,
            "sugarsMg": 1400,
            "proteinMg": 0,
            "saltMg": 9
          }
        },
        "provenance": {
          "declaredBy": "bodega",
          "sources": [
            {
              "kind": "wine",
              "label": "Tanque de acero A-02",
              "pct": 100,
              "sources": [
                {
                  "kind": "harvest",
                  "label": "Torrontés · Finca El Cepillo",
                  "pct": 100
                }
              ]
            }
          ]
        }
      },
      "dataHash": "9259e27064fa0f72ab069820139f712cd3724bd6700186998941601fbba26a85",
      "merkleRoot": "b3119ae4def3c6895dcc9bf07f8dcaf0c0c4a37a7dda2971051c119b254cbc26",
      "registry": "local",
      "recalled": false,
      "hasReceipt": true,
      "chain": {
        "status": "confirmed",
        "txHash": "b041d1a416fa318ce7a7dcada75007963b7b74edff249ee5d83afe151491a26c",
        "ledger": 5982844,
        "explorer": "https://stellar.expert/explorer/testnet/tx/b041d1a416fa318ce7a7dcada75007963b7b74edff249ee5d83afe151491a26c"
      },
      "recalledReason": null,
      "timeline": [
        {
          "kind": "harvest",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Cosecha manual de Torrontés en Finca El Cepillo, parrales de altura (1.450 msnm). 9.000 kg el 20 de febrero de 2026.",
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Acarreo de la uva hasta la bodega en un camión con registro TAC-2026-041.",
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Fermentación en tanque de acero A-02 a 14 °C durante 21 días. Vino joven, sin crianza.",
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "analysis",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Análisis LEA-2026-1204: 12,8 % vol, SO2 total 112 mg/l. Apto para consumo nacional.",
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "bottling",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Embotellado el 02/07/2026: corcho técnico Corchos del Sur (lote CT-0873), botella Vidriería Cuyana (lote VC-0512).",
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "note",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Lote destinado al mercado interno — distribución en Mendoza y Buenos Aires.",
          "revoked": false,
          "at": "2026-11-29 07:36:07"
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
    },
    "fichaVerify": {
      "lot": "L-2026-0002",
      "state": "closed",
      "recalled": false,
      "local": {
        "dataHash": "9259e27064fa0f72ab069820139f712cd3724bd6700186998941601fbba26a85",
        "merkleRoot": "b3119ae4def3c6895dcc9bf07f8dcaf0c0c4a37a7dda2971051c119b254cbc26",
        "snapshotHashOk": true,
        "registry": "local"
      },
      "testnet": {
        "status": "confirmed",
        "txHash": "b041d1a416fa318ce7a7dcada75007963b7b74edff249ee5d83afe151491a26c",
        "ledger": 5982844,
        "explorer": "https://stellar.expert/explorer/testnet/tx/b041d1a416fa318ce7a7dcada75007963b7b74edff249ee5d83afe151491a26c"
      },
      "note": "Verificación de la bodega — el estado testnet refleja la escritura real del pipeline; confirmada no equivale a certificación externa."
    },
    "unidad": {
      "ok": true,
      "unit": {
        "state": "scanned",
        "firstScanAt": "2026-11-29 07:36:08",
        "scanCount": 1
      },
      "lot": {
        "id": "L-2026-0002",
        "product": "El Cepillo Torrontés de Altura 750 ml",
        "cultivar": "Torrontés",
        "formatMl": 750,
        "state": "closed",
        "recalled": false,
        "recalledReason": null,
        "dataHash": "9259e27064fa0f72ab069820139f712cd3724bd6700186998941601fbba26a85",
        "hasReceipt": true,
        "chain": {
          "status": "confirmed",
          "txHash": "b041d1a416fa318ce7a7dcada75007963b7b74edff249ee5d83afe151491a26c",
          "ledger": 5982844,
          "explorer": "https://stellar.expert/explorer/testnet/tx/b041d1a416fa318ce7a7dcada75007963b7b74edff249ee5d83afe151491a26c"
        },
        "snapshot": {
          "v": 2,
          "registry": "local",
          "winery": "Finca Los Andes (bodega ficticia)",
          "lot": "L-2026-0002",
          "product": "El Cepillo Torrontés de Altura 750 ml",
          "cultivar": "Torrontés",
          "vintage": 2026,
          "region": "IG Valle de Uco",
          "formatMl": 750,
          "bottledOn": "2026-07-02",
          "bottles": 12,
          "elabel": {
            "lang": "es",
            "ingredients": [
              "uvas Torrontés",
              "conservante: dióxido de azufre (sulfitos)"
            ],
            "allergens": [
              "sulfitos"
            ],
            "per100ml": {
              "energyKj": 320,
              "energyKcal": 77,
              "fatMg": 0,
              "saturatesMg": 0,
              "carbsMg": 3100,
              "sugarsMg": 1400,
              "proteinMg": 0,
              "saltMg": 9
            }
          },
          "provenance": {
            "declaredBy": "bodega",
            "sources": [
              {
                "kind": "wine",
                "label": "Tanque de acero A-02",
                "pct": 100,
                "sources": [
                  {
                    "kind": "harvest",
                    "label": "Torrontés · Finca El Cepillo",
                    "pct": 100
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
          "description": "Cosecha manual de Torrontés en Finca El Cepillo, parrales de altura (1.450 msnm). 9.000 kg el 20 de febrero de 2026.",
          "actorName": "Finca El Cepillo",
          "actorRole": "farm",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "elaboration",
          "description": "Acarreo de la uva hasta la bodega en un camión con registro TAC-2026-041.",
          "actorName": "Transporte Andino de Cargas",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "elaboration",
          "description": "Fermentación en tanque de acero A-02 a 14 °C durante 21 días. Vino joven, sin crianza.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "analysis",
          "description": "Análisis LEA-2026-1204: 12,8 % vol, SO2 total 112 mg/l. Apto para consumo nacional.",
          "actorName": "Laboratorio Enológico Andino",
          "actorRole": "lab",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "bottling",
          "description": "Embotellado el 02/07/2026: corcho técnico Corchos del Sur (lote CT-0873), botella Vidriería Cuyana (lote VC-0512).",
          "actorName": "Corchos del Sur SA",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        },
        {
          "kind": "note",
          "description": "Lote destinado al mercado interno — distribución en Mendoza y Buenos Aires.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:07"
        }
      ],
      "merkle": {
        "codeHash": "11f20ca97c9dedecf6b641720a46686f9bfa75e6ff43100405058bd351b9d1ba",
        "proof": {
          "leafIndex": 0,
          "treeSize": 12,
          "siblings": [
            {
              "position": "right",
              "hash": "2441012337ebe6ee91771e01be0b0c93d51fec2fd0a6f10c19f45c5bc062d566"
            },
            {
              "position": "right",
              "hash": "e6f09d0982bff18623ef009a5cf42e0a023353771466b21f8749b6c56019e018"
            },
            {
              "position": "right",
              "hash": "fed083c357ec5b029b23d8160a85b68f923d1ad40a90ff89f25cbb72c7bff100"
            },
            {
              "position": "right",
              "hash": "4a17495cab7b29eaa0d2f737cc0c8e62319fda2e66baea00961fb39c57cce8cd"
            }
          ]
        },
        "root": "b3119ae4def3c6895dcc9bf07f8dcaf0c0c4a37a7dda2971051c119b254cbc26",
        "verified": true
      },
      "registry": "local",
      "note": "Verificación de la bodega anclada en Stellar Testnet — sin certificación externa."
    },
    "unidadVerify": {
      "verified": true,
      "codeHash": "11f20ca97c9dedecf6b641720a46686f9bfa75e6ff43100405058bd351b9d1ba",
      "proof": {
        "leafIndex": 0,
        "treeSize": 12,
        "siblings": [
          {
            "position": "right",
            "hash": "2441012337ebe6ee91771e01be0b0c93d51fec2fd0a6f10c19f45c5bc062d566"
          },
          {
            "position": "right",
            "hash": "e6f09d0982bff18623ef009a5cf42e0a023353771466b21f8749b6c56019e018"
          },
          {
            "position": "right",
            "hash": "fed083c357ec5b029b23d8160a85b68f923d1ad40a90ff89f25cbb72c7bff100"
          },
          {
            "position": "right",
            "hash": "4a17495cab7b29eaa0d2f737cc0c8e62319fda2e66baea00961fb39c57cce8cd"
          }
        ]
      },
      "root": "b3119ae4def3c6895dcc9bf07f8dcaf0c0c4a37a7dda2971051c119b254cbc26",
      "registry": "local"
    }
  },
  {
    "lotId": "L-2026-0003",
    "code": "VT-_1CHlWTjOjWiag",
    "product": "Vino deMonte Cabernet Sauvignon 750 ml",
    "recalled": false,
    "ficha": {
      "payload": {
        "v": 2,
        "registry": "local",
        "winery": "Finca Los Andes (bodega ficticia)",
        "lot": "L-2026-0003",
        "product": "Vino deMonte Cabernet Sauvignon 750 ml",
        "cultivar": "Cabernet Sauvignon",
        "vintage": 2024,
        "region": "IG Valle de Uco",
        "formatMl": 750,
        "bottledOn": "2025-09-15",
        "bottles": 12,
        "elabel": {
          "lang": "es",
          "ingredients": [
            "uvas Cabernet Sauvignon",
            "conservante: dióxido de azufre (sulfitos)"
          ],
          "allergens": [
            "sulfitos"
          ],
          "per100ml": {
            "energyKj": 358,
            "energyKcal": 86,
            "fatMg": 0,
            "saturatesMg": 0,
            "carbsMg": 2400,
            "sugarsMg": 400,
            "proteinMg": 0,
            "saltMg": 11
          }
        },
        "provenance": {
          "declaredBy": "bodega",
          "sources": [
            {
              "kind": "wine",
              "label": "Cuba C-03 → barricas de roble americano",
              "pct": 100,
              "sources": [
                {
                  "kind": "harvest",
                  "label": "Cabernet Sauvignon · Finca La Consulta",
                  "pct": 100
                }
              ]
            }
          ]
        }
      },
      "dataHash": "22cb43c9eb59c9f63fd2820771e6e3789c7dc00c07580cf35fa2bfa824b0c217",
      "merkleRoot": "ed894fcaae29e36955c74958eea216d2eab79d9abe5f7ef54559f49279641153",
      "registry": "local",
      "recalled": false,
      "hasReceipt": true,
      "chain": {
        "status": "confirmed",
        "txHash": "5ebff257205f982b5ce7b5aa26a98065d83071d0c600199a5356e09614c08758",
        "ledger": 5982851,
        "explorer": "https://stellar.expert/explorer/testnet/tx/5ebff257205f982b5ce7b5aa26a98065d83071d0c600199a5356e09614c08758"
      },
      "recalledReason": null,
      "timeline": [
        {
          "kind": "harvest",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Cosecha manual de Cabernet Sauvignon en Finca La Consulta. 11.000 kg el 2 de abril de 2024, añada de guarda.",
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Fermentación en Cuba C-03 con maceración extendida de 28 días.",
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "aging",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Crianza de 14 meses en barricas de roble americano.",
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "analysis",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Análisis preliminar LEA-2025-0958: parámetros provisorios de guarda.",
          "revoked": true,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "analysis",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Análisis definitivo LEA-2025-0962: 14,4 % vol, SO2 total 89 mg/l — vino de guarda en evolución correcta.",
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "bottling",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Embotellado el 15/09/2025: corcho natural Corchos del Sur (lote CS-2405), botella Vidriería Cuyana (lote VC-0389).",
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "export",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Salida terrestre hacia el puerto de Buenos Aires — remito TAC-R-2025-289, precinto AFIP-BCN-007722.",
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "export",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2025-003870 y e-label UE por QR.",
          "revoked": false,
          "at": "2026-11-29 07:36:08"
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
    },
    "fichaVerify": {
      "lot": "L-2026-0003",
      "state": "closed",
      "recalled": false,
      "local": {
        "dataHash": "22cb43c9eb59c9f63fd2820771e6e3789c7dc00c07580cf35fa2bfa824b0c217",
        "merkleRoot": "ed894fcaae29e36955c74958eea216d2eab79d9abe5f7ef54559f49279641153",
        "snapshotHashOk": true,
        "registry": "local"
      },
      "testnet": {
        "status": "confirmed",
        "txHash": "5ebff257205f982b5ce7b5aa26a98065d83071d0c600199a5356e09614c08758",
        "ledger": 5982851,
        "explorer": "https://stellar.expert/explorer/testnet/tx/5ebff257205f982b5ce7b5aa26a98065d83071d0c600199a5356e09614c08758"
      },
      "note": "Verificación de la bodega — el estado testnet refleja la escritura real del pipeline; confirmada no equivale a certificación externa."
    },
    "unidad": {
      "ok": true,
      "unit": {
        "state": "active",
        "firstScanAt": null,
        "scanCount": 0
      },
      "lot": {
        "id": "L-2026-0003",
        "product": "Vino deMonte Cabernet Sauvignon 750 ml",
        "cultivar": "Cabernet Sauvignon",
        "formatMl": 750,
        "state": "closed",
        "recalled": false,
        "recalledReason": null,
        "dataHash": "22cb43c9eb59c9f63fd2820771e6e3789c7dc00c07580cf35fa2bfa824b0c217",
        "hasReceipt": true,
        "chain": {
          "status": "confirmed",
          "txHash": "5ebff257205f982b5ce7b5aa26a98065d83071d0c600199a5356e09614c08758",
          "ledger": 5982851,
          "explorer": "https://stellar.expert/explorer/testnet/tx/5ebff257205f982b5ce7b5aa26a98065d83071d0c600199a5356e09614c08758"
        },
        "snapshot": {
          "v": 2,
          "registry": "local",
          "winery": "Finca Los Andes (bodega ficticia)",
          "lot": "L-2026-0003",
          "product": "Vino deMonte Cabernet Sauvignon 750 ml",
          "cultivar": "Cabernet Sauvignon",
          "vintage": 2024,
          "region": "IG Valle de Uco",
          "formatMl": 750,
          "bottledOn": "2025-09-15",
          "bottles": 12,
          "elabel": {
            "lang": "es",
            "ingredients": [
              "uvas Cabernet Sauvignon",
              "conservante: dióxido de azufre (sulfitos)"
            ],
            "allergens": [
              "sulfitos"
            ],
            "per100ml": {
              "energyKj": 358,
              "energyKcal": 86,
              "fatMg": 0,
              "saturatesMg": 0,
              "carbsMg": 2400,
              "sugarsMg": 400,
              "proteinMg": 0,
              "saltMg": 11
            }
          },
          "provenance": {
            "declaredBy": "bodega",
            "sources": [
              {
                "kind": "wine",
                "label": "Cuba C-03 → barricas de roble americano",
                "pct": 100,
                "sources": [
                  {
                    "kind": "harvest",
                    "label": "Cabernet Sauvignon · Finca La Consulta",
                    "pct": 100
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
          "description": "Cosecha manual de Cabernet Sauvignon en Finca La Consulta. 11.000 kg el 2 de abril de 2024, añada de guarda.",
          "actorName": "Finca La Consulta",
          "actorRole": "farm",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "elaboration",
          "description": "Fermentación en Cuba C-03 con maceración extendida de 28 días.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "aging",
          "description": "Crianza de 14 meses en barricas de roble americano.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "analysis",
          "description": "Análisis preliminar LEA-2025-0958: parámetros provisorios de guarda.",
          "actorName": "Laboratorio Enológico Andino",
          "actorRole": "lab",
          "level": 1,
          "confirmed": false,
          "revoked": true,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "analysis",
          "description": "Análisis definitivo LEA-2025-0962: 14,4 % vol, SO2 total 89 mg/l — vino de guarda en evolución correcta.",
          "actorName": "Laboratorio Enológico Andino",
          "actorRole": "lab",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "bottling",
          "description": "Embotellado el 15/09/2025: corcho natural Corchos del Sur (lote CS-2405), botella Vidriería Cuyana (lote VC-0389).",
          "actorName": "Corchos del Sur SA",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "export",
          "description": "Salida terrestre hacia el puerto de Buenos Aires — remito TAC-R-2025-289, precinto AFIP-BCN-007722.",
          "actorName": "Transporte Andino de Cargas",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        },
        {
          "kind": "export",
          "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2025-003870 y e-label UE por QR.",
          "actorName": "Vinos del Plata GmbH",
          "actorRole": "importer",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:08"
        }
      ],
      "merkle": {
        "codeHash": "e7fbe307cacd8a77f9583216b371287058276edb1d9c9ba3aaeb61f3f8162ed6",
        "proof": {
          "leafIndex": 11,
          "treeSize": 12,
          "siblings": [
            {
              "position": "left",
              "hash": "d142a96739721ae6499fb0fb07b41aefebd43e45c6750215dae3164b025c5dfb"
            },
            {
              "position": "left",
              "hash": "6bdc6e177f8c290fe1602bb2ca15dad048fab4b0c6b3d4a0be29a479ed8450fd"
            },
            {
              "position": "left",
              "hash": "783fece1e44b8817737a243c09693f5628594eb5cb8f11ce8a6da6ddb7813b17"
            }
          ]
        },
        "root": "ed894fcaae29e36955c74958eea216d2eab79d9abe5f7ef54559f49279641153",
        "verified": true
      },
      "registry": "local",
      "note": "Verificación de la bodega anclada en Stellar Testnet — sin certificación externa."
    },
    "unidadVerify": {
      "verified": true,
      "codeHash": "e7fbe307cacd8a77f9583216b371287058276edb1d9c9ba3aaeb61f3f8162ed6",
      "proof": {
        "leafIndex": 11,
        "treeSize": 12,
        "siblings": [
          {
            "position": "left",
            "hash": "d142a96739721ae6499fb0fb07b41aefebd43e45c6750215dae3164b025c5dfb"
          },
          {
            "position": "left",
            "hash": "6bdc6e177f8c290fe1602bb2ca15dad048fab4b0c6b3d4a0be29a479ed8450fd"
          },
          {
            "position": "left",
            "hash": "783fece1e44b8817737a243c09693f5628594eb5cb8f11ce8a6da6ddb7813b17"
          }
        ]
      },
      "root": "ed894fcaae29e36955c74958eea216d2eab79d9abe5f7ef54559f49279641153",
      "registry": "local"
    }
  },
  {
    "lotId": "L-2026-0004",
    "code": "VT-ggSW6XJlv0kCfg",
    "product": "Gran Corte Andino 750 ml",
    "recalled": false,
    "ficha": {
      "payload": {
        "v": 2,
        "registry": "local",
        "winery": "Finca Los Andes (bodega ficticia)",
        "lot": "L-2026-0004",
        "product": "Gran Corte Andino 750 ml",
        "cultivar": "Malbec",
        "vintage": 2025,
        "region": "IG Valle de Uco",
        "formatMl": 750,
        "bottledOn": "2026-08-05",
        "bottles": 12,
        "elabel": {
          "lang": "es",
          "ingredients": [
            "uvas Malbec, Bonarda y Cabernet Sauvignon",
            "conservante: dióxido de azufre (sulfitos)"
          ],
          "allergens": [
            "sulfitos"
          ],
          "per100ml": {
            "energyKj": 355,
            "energyKcal": 85,
            "fatMg": 0,
            "saturatesMg": 0,
            "carbsMg": 2500,
            "sugarsMg": 500,
            "proteinMg": 0,
            "saltMg": 10
          }
        },
        "provenance": {
          "declaredBy": "bodega",
          "sources": [
            {
              "kind": "wine",
              "label": "Tanque T-11 (Malbec)",
              "pct": 60,
              "sources": [
                {
                  "kind": "harvest",
                  "label": "Malbec · Finca El Cepillo",
                  "pct": 100
                }
              ]
            },
            {
              "kind": "wine",
              "label": "Cuba C-05 (Bonarda + Cabernet)",
              "pct": 40,
              "sources": [
                {
                  "kind": "harvest",
                  "label": "Bonarda · Finca La Consulta",
                  "pct": 62
                },
                {
                  "kind": "harvest",
                  "label": "Cabernet Sauvignon · Finca La Consulta",
                  "pct": 38
                }
              ]
            }
          ]
        }
      },
      "dataHash": "9dd828f5ec8cdcd498f3619cc44c2d2deaee17ee93940933e1afee8aabf6153a",
      "merkleRoot": "7b0bf502aa236b1e988487fc4262c1843c6afa45fbe935eb2fbc686a7baec28c",
      "registry": "local",
      "recalled": false,
      "hasReceipt": true,
      "chain": {
        "status": "confirmed",
        "txHash": "591348e853799a671ef4cb31d8a533886b75af795f50e203448bc7c01b8ac264",
        "ledger": 5982860,
        "explorer": "https://stellar.expert/explorer/testnet/tx/591348e853799a671ef4cb31d8a533886b75af795f50e203448bc7c01b8ac264"
      },
      "recalledReason": null,
      "timeline": [
        {
          "kind": "harvest",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Cosecha de Malbec en Finca El Cepillo — 8.000 kg el 20 de marzo de 2025.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "harvest",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Cosecha de Bonarda y Cabernet Sauvignon en Finca La Consulta — 8.000 kg entre el 8 y el 10 de abril de 2025.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Fermentaciones separadas: Malbec en Tanque T-11, Bonarda y Cabernet en Cuba C-05.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "aging",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Crianza de 10 meses — 60% en barricas de roble francés, 40% en cubas de guarda.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Ensamblaje final del corte: 60% Malbec + 40% Bonarda-Cabernet.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "analysis",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Análisis LEA-2026-1099 del ensamblaje: 14,2 % vol, SO2 total 94 mg/l. Producto genuino.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "bottling",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Embotellado el 05/08/2026: corcho natural Corchos del Sur (lote CS-2550), botella Vidriería Cuyana (lote VC-0440).",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "cert",
          "level": 1,
          "declaredBy": "bodega",
          "description": "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco. Avalado por análisis LEA-2026-1099.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "export",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Salida terrestre hacia el puerto — remito TAC-R-2026-355, precinto AFIP-BCN-009955.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "export",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004620 y e-label UE por QR.",
          "revoked": false,
          "at": "2026-11-29 07:36:10"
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
    },
    "fichaVerify": {
      "lot": "L-2026-0004",
      "state": "closed",
      "recalled": false,
      "local": {
        "dataHash": "9dd828f5ec8cdcd498f3619cc44c2d2deaee17ee93940933e1afee8aabf6153a",
        "merkleRoot": "7b0bf502aa236b1e988487fc4262c1843c6afa45fbe935eb2fbc686a7baec28c",
        "snapshotHashOk": true,
        "registry": "local"
      },
      "testnet": {
        "status": "confirmed",
        "txHash": "591348e853799a671ef4cb31d8a533886b75af795f50e203448bc7c01b8ac264",
        "ledger": 5982860,
        "explorer": "https://stellar.expert/explorer/testnet/tx/591348e853799a671ef4cb31d8a533886b75af795f50e203448bc7c01b8ac264"
      },
      "note": "Verificación de la bodega — el estado testnet refleja la escritura real del pipeline; confirmada no equivale a certificación externa."
    },
    "unidad": {
      "ok": true,
      "unit": {
        "state": "active",
        "firstScanAt": null,
        "scanCount": 0
      },
      "lot": {
        "id": "L-2026-0004",
        "product": "Gran Corte Andino 750 ml",
        "cultivar": "Malbec",
        "formatMl": 750,
        "state": "closed",
        "recalled": false,
        "recalledReason": null,
        "dataHash": "9dd828f5ec8cdcd498f3619cc44c2d2deaee17ee93940933e1afee8aabf6153a",
        "hasReceipt": true,
        "chain": {
          "status": "confirmed",
          "txHash": "591348e853799a671ef4cb31d8a533886b75af795f50e203448bc7c01b8ac264",
          "ledger": 5982860,
          "explorer": "https://stellar.expert/explorer/testnet/tx/591348e853799a671ef4cb31d8a533886b75af795f50e203448bc7c01b8ac264"
        },
        "snapshot": {
          "v": 2,
          "registry": "local",
          "winery": "Finca Los Andes (bodega ficticia)",
          "lot": "L-2026-0004",
          "product": "Gran Corte Andino 750 ml",
          "cultivar": "Malbec",
          "vintage": 2025,
          "region": "IG Valle de Uco",
          "formatMl": 750,
          "bottledOn": "2026-08-05",
          "bottles": 12,
          "elabel": {
            "lang": "es",
            "ingredients": [
              "uvas Malbec, Bonarda y Cabernet Sauvignon",
              "conservante: dióxido de azufre (sulfitos)"
            ],
            "allergens": [
              "sulfitos"
            ],
            "per100ml": {
              "energyKj": 355,
              "energyKcal": 85,
              "fatMg": 0,
              "saturatesMg": 0,
              "carbsMg": 2500,
              "sugarsMg": 500,
              "proteinMg": 0,
              "saltMg": 10
            }
          },
          "provenance": {
            "declaredBy": "bodega",
            "sources": [
              {
                "kind": "wine",
                "label": "Tanque T-11 (Malbec)",
                "pct": 60,
                "sources": [
                  {
                    "kind": "harvest",
                    "label": "Malbec · Finca El Cepillo",
                    "pct": 100
                  }
                ]
              },
              {
                "kind": "wine",
                "label": "Cuba C-05 (Bonarda + Cabernet)",
                "pct": 40,
                "sources": [
                  {
                    "kind": "harvest",
                    "label": "Bonarda · Finca La Consulta",
                    "pct": 62
                  },
                  {
                    "kind": "harvest",
                    "label": "Cabernet Sauvignon · Finca La Consulta",
                    "pct": 38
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
          "description": "Cosecha de Malbec en Finca El Cepillo — 8.000 kg el 20 de marzo de 2025.",
          "actorName": "Finca El Cepillo",
          "actorRole": "farm",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "harvest",
          "description": "Cosecha de Bonarda y Cabernet Sauvignon en Finca La Consulta — 8.000 kg entre el 8 y el 10 de abril de 2025.",
          "actorName": "Finca La Consulta",
          "actorRole": "farm",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "elaboration",
          "description": "Fermentaciones separadas: Malbec en Tanque T-11, Bonarda y Cabernet en Cuba C-05.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "aging",
          "description": "Crianza de 10 meses — 60% en barricas de roble francés, 40% en cubas de guarda.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "elaboration",
          "description": "Ensamblaje final del corte: 60% Malbec + 40% Bonarda-Cabernet.",
          "actorName": null,
          "actorRole": null,
          "level": 1,
          "confirmed": false,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "analysis",
          "description": "Análisis LEA-2026-1099 del ensamblaje: 14,2 % vol, SO2 total 94 mg/l. Producto genuino.",
          "actorName": "Laboratorio Enológico Andino",
          "actorRole": "lab",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "bottling",
          "description": "Embotellado el 05/08/2026: corcho natural Corchos del Sur (lote CS-2550), botella Vidriería Cuyana (lote VC-0440).",
          "actorName": "Corchos del Sur SA",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "cert",
          "description": "SELLO «Vino argentino genuino»: elaborado 100% en Argentina con uvas de Valle de Uco. Avalado por análisis LEA-2026-1099.",
          "actorName": "Certificadora Ética Agraria",
          "actorRole": "auditor",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "export",
          "description": "Salida terrestre hacia el puerto — remito TAC-R-2026-355, precinto AFIP-BCN-009955.",
          "actorName": "Transporte Andino de Cargas",
          "actorRole": "supplier",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        },
        {
          "kind": "export",
          "description": "Exportación a Hamburgo (UE) con documento VI-1 N° VI1-AR-2026-004620 y e-label UE por QR.",
          "actorName": "Vinos del Plata GmbH",
          "actorRole": "importer",
          "level": 1,
          "confirmed": true,
          "revoked": false,
          "at": "2026-11-29 07:36:10"
        }
      ],
      "merkle": {
        "codeHash": "e9541ba31cce99e17ad38ccfa3ea78e5ed2bf62a6ae2b968939ebf6987fa8d52",
        "proof": {
          "leafIndex": 10,
          "treeSize": 12,
          "siblings": [
            {
              "position": "right",
              "hash": "f6681ab15bfdad8fa90442874ad68e1d603a46a1125d6b46dc070a7071a53b44"
            },
            {
              "position": "left",
              "hash": "6e74e646537f56777e0221746556695b185826e441edb01276d181c4ecef9bf9"
            },
            {
              "position": "left",
              "hash": "4fff2954ec951f047a301063754a165dce6c23c567a959780d69c5f734d3730a"
            }
          ]
        },
        "root": "7b0bf502aa236b1e988487fc4262c1843c6afa45fbe935eb2fbc686a7baec28c",
        "verified": true
      },
      "registry": "local",
      "note": "Verificación de la bodega anclada en Stellar Testnet — sin certificación externa."
    },
    "unidadVerify": {
      "verified": true,
      "codeHash": "e9541ba31cce99e17ad38ccfa3ea78e5ed2bf62a6ae2b968939ebf6987fa8d52",
      "proof": {
        "leafIndex": 10,
        "treeSize": 12,
        "siblings": [
          {
            "position": "right",
            "hash": "f6681ab15bfdad8fa90442874ad68e1d603a46a1125d6b46dc070a7071a53b44"
          },
          {
            "position": "left",
            "hash": "6e74e646537f56777e0221746556695b185826e441edb01276d181c4ecef9bf9"
          },
          {
            "position": "left",
            "hash": "4fff2954ec951f047a301063754a165dce6c23c567a959780d69c5f734d3730a"
          }
        ]
      },
      "root": "7b0bf502aa236b1e988487fc4262c1843c6afa45fbe935eb2fbc686a7baec28c",
      "registry": "local"
    }
  },
  {
    "lotId": "L-2026-0005",
    "code": "VT-R40GB7p1bOrKSQ",
    "product": "Rosado de Los Andes 750 ml",
    "recalled": true,
    "ficha": {
      "payload": {
        "v": 2,
        "registry": "local",
        "winery": "Finca Los Andes (bodega ficticia)",
        "lot": "L-2026-0005",
        "product": "Rosado de Los Andes 750 ml",
        "cultivar": "Malbec",
        "vintage": 2026,
        "region": "IG Valle de Uco",
        "formatMl": 750,
        "bottledOn": "2026-06-20",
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
            "energyKj": 315,
            "energyKcal": 76,
            "fatMg": 0,
            "saturatesMg": 0,
            "carbsMg": 3300,
            "sugarsMg": 1600,
            "proteinMg": 0,
            "saltMg": 8
          }
        },
        "provenance": {
          "declaredBy": "bodega",
          "sources": [
            {
              "kind": "wine",
              "label": "Tanque de acero A-05",
              "pct": 100,
              "sources": [
                {
                  "kind": "harvest",
                  "label": "Malbec · Finca El Cepillo",
                  "pct": 100
                }
              ]
            }
          ]
        }
      },
      "dataHash": "90602cf2f894b2ea9aadf315062919f77060542d4b8d9753f9d194b19f798f91",
      "merkleRoot": "cd8db1bd092b2aa3780691aaa0d00feae43456ef2d82b02b6c0ebde8ef91621f",
      "registry": "local",
      "recalled": true,
      "hasReceipt": true,
      "chain": {
        "status": "confirmed",
        "txHash": "834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7",
        "ledger": 5982873,
        "explorer": "https://stellar.expert/explorer/testnet/tx/834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7"
      },
      "recalledReason": "Control posterior detectó SO2 fuera de rango en una fracción del lote — retiro voluntario por precaución.",
      "timeline": [
        {
          "kind": "harvest",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Cosecha de Malbec para rosado — 6.000 kg el 19 de marzo de 2026, prensado directo.",
          "revoked": false,
          "at": "2026-11-29 07:36:11"
        },
        {
          "kind": "elaboration",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Fermentación corta en tanque de acero A-05 a 13 °C. Rosado joven, sin crianza.",
          "revoked": false,
          "at": "2026-11-29 07:36:11"
        },
        {
          "kind": "analysis",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Análisis LEA-2026-1140: 12,5 % vol — apto en origen.",
          "revoked": false,
          "at": "2026-11-29 07:36:11"
        },
        {
          "kind": "bottling",
          "level": 1,
          "declaredBy": "bodega",
          "description": "Embotellado el 20/06/2026: corcho técnico Corchos del Sur (lote CT-0901).",
          "revoked": false,
          "at": "2026-11-29 07:36:11"
        },
        {
          "kind": "recall",
          "level": 1,
          "declaredBy": "bodega",
          "description": null,
          "revoked": false,
          "at": "2026-11-29 07:36:11"
        },
        {
          "kind": "recall",
          "level": 1,
          "declaredBy": "bodega",
          "description": "RETIRO VOLUNTARIO: Control posterior detectó SO2 fuera de rango en una fracción del lote — retiro voluntario por precaución. — no consumir.",
          "revoked": false,
          "at": "2026-11-29 07:36:12"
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
        "anchored": false,
        "note": "Registro local de la bodega — sin anclaje confirmado en Stellar."
      }
    },
    "fichaVerify": {
      "lot": "L-2026-0005",
      "state": "recalled",
      "recalled": true,
      "local": {
        "dataHash": "90602cf2f894b2ea9aadf315062919f77060542d4b8d9753f9d194b19f798f91",
        "merkleRoot": "cd8db1bd092b2aa3780691aaa0d00feae43456ef2d82b02b6c0ebde8ef91621f",
        "snapshotHashOk": true,
        "registry": "local"
      },
      "testnet": {
        "status": "confirmed",
        "txHash": "834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7",
        "ledger": 5982873,
        "explorer": "https://stellar.expert/explorer/testnet/tx/834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7"
      },
      "note": "Verificación de la bodega — el estado testnet refleja la escritura real del pipeline; confirmada no equivale a certificación externa."
    },
    "unidad": {
      "ok": false,
      "recalled": true,
      "unit": {
        "state": "active"
      },
      "lot": {
        "id": "L-2026-0005",
        "product": "Rosado de Los Andes 750 ml",
        "cultivar": "Malbec",
        "formatMl": 750,
        "state": "recalled",
        "recalled": true,
        "recalledReason": "Control posterior detectó SO2 fuera de rango en una fracción del lote — retiro voluntario por precaución.",
        "dataHash": "90602cf2f894b2ea9aadf315062919f77060542d4b8d9753f9d194b19f798f91",
        "hasReceipt": true,
        "chain": {
          "status": "confirmed",
          "txHash": "834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7",
          "ledger": 5982873,
          "explorer": "https://stellar.expert/explorer/testnet/tx/834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7"
        },
        "snapshot": {
          "v": 2,
          "registry": "local",
          "winery": "Finca Los Andes (bodega ficticia)",
          "lot": "L-2026-0005",
          "product": "Rosado de Los Andes 750 ml",
          "cultivar": "Malbec",
          "vintage": 2026,
          "region": "IG Valle de Uco",
          "formatMl": 750,
          "bottledOn": "2026-06-20",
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
              "energyKj": 315,
              "energyKcal": 76,
              "fatMg": 0,
              "saturatesMg": 0,
              "carbsMg": 3300,
              "sugarsMg": 1600,
              "proteinMg": 0,
              "saltMg": 8
            }
          },
          "provenance": {
            "declaredBy": "bodega",
            "sources": [
              {
                "kind": "wine",
                "label": "Tanque de acero A-05",
                "pct": 100,
                "sources": [
                  {
                    "kind": "harvest",
                    "label": "Malbec · Finca El Cepillo",
                    "pct": 100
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
      "note": "Lote retirado por la bodega. No consumir."
    },
    "unidadVerify": {
      "ok": false,
      "recalled": true,
      "unit": {
        "state": "active"
      },
      "lot": {
        "id": "L-2026-0005",
        "product": "Rosado de Los Andes 750 ml",
        "cultivar": "Malbec",
        "formatMl": 750,
        "state": "recalled",
        "recalled": true,
        "recalledReason": "Control posterior detectó SO2 fuera de rango en una fracción del lote — retiro voluntario por precaución.",
        "dataHash": "90602cf2f894b2ea9aadf315062919f77060542d4b8d9753f9d194b19f798f91",
        "hasReceipt": true,
        "chain": {
          "status": "confirmed",
          "txHash": "834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7",
          "ledger": 5982873,
          "explorer": "https://stellar.expert/explorer/testnet/tx/834ea9dc46567a86c4b0fb133588b75c90728adb66a40fd2f3d1488c2e8ed0c7"
        },
        "snapshot": {
          "v": 2,
          "registry": "local",
          "winery": "Finca Los Andes (bodega ficticia)",
          "lot": "L-2026-0005",
          "product": "Rosado de Los Andes 750 ml",
          "cultivar": "Malbec",
          "vintage": 2026,
          "region": "IG Valle de Uco",
          "formatMl": 750,
          "bottledOn": "2026-06-20",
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
              "energyKj": 315,
              "energyKcal": 76,
              "fatMg": 0,
              "saturatesMg": 0,
              "carbsMg": 3300,
              "sugarsMg": 1600,
              "proteinMg": 0,
              "saltMg": 8
            }
          },
          "provenance": {
            "declaredBy": "bodega",
            "sources": [
              {
                "kind": "wine",
                "label": "Tanque de acero A-05",
                "pct": 100,
                "sources": [
                  {
                    "kind": "harvest",
                    "label": "Malbec · Finca El Cepillo",
                    "pct": 100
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
      "note": "Lote retirado por la bodega. No consumir.",
      "verified": false
    }
  }
];
