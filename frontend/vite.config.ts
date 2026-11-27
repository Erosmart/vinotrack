import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // backend API (spec §6) — rutas públicas /v y /l las sirve el frontend
      "/wineries": "http://localhost:3000",
      "/actors": "http://localhost:3000",
      "/cepas": "http://localhost:3000",
      "/products": "http://localhost:3000",
      "/harvest-lots": "http://localhost:3000",
      "/wine-lots": "http://localhost:3000",
      "/bottling-lots": "http://localhost:3000",
      "/events": "http://localhost:3000",
    },
  },
});
