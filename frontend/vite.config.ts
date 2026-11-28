import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiTarget = process.env.API_ORIGIN ?? "http://127.0.0.1:3000";
const port = Number(process.env.FRONTEND_PORT ?? 5173);

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port,
    proxy: {
      // API del Herbario demo (/api/*) → backend local
      "/api": apiTarget,
      // backend API (spec §6) — rutas públicas /v y /l las sirve el frontend
      "/wineries": apiTarget,
      "/actors": apiTarget,
      "/cepas": apiTarget,
      "/products": apiTarget,
      "/harvest-lots": apiTarget,
      "/wine-lots": apiTarget,
      "/bottling-lots": apiTarget,
      "/events": apiTarget,
    },
  },
  preview: {
    host: "127.0.0.1",
    port: Number(process.env.FRONTEND_PORT ?? 4173),
    proxy: { "/api": apiTarget },
  },
});
