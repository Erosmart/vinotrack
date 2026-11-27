import express from "express";
import { catalogRouter } from "./routes/catalog.js";
import { lotsRouter } from "./routes/lots.js";
import { eventsRouter } from "./routes/events.js";
import { publicRouter } from "./routes/public.js";

const app = express();
app.use(express.json({ limit: "5mb" }));

// Spec técnica §6 — API REST
app.use(catalogRouter);   // /wineries /actors /cepas /products
app.use(lotsRouter);      // /harvest-lots /wine-lots /bottling-lots
app.use("/events", eventsRouter);
app.use(publicRouter);    // /l/:lot /v/:code (públicas, sin tracking)

app.get("/health", (_req, res) => res.json({ ok: true }));

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`vinotrack-backend listening on :${port}`));
