import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Dashboard } from "./pages/Dashboard";
import { LotNew } from "./pages/LotNew";
import { LotDetail } from "./pages/LotDetail";
import { Attest } from "./pages/Attest";
import { PublicPage } from "./pages/PublicPage";

// Spec técnica §6/§7 — rutas del panel + páginas públicas del QR
const router = createBrowserRouter([
  { path: "/", element: <Dashboard /> },
  { path: "/lots/new", element: <LotNew /> },
  { path: "/lots/:id", element: <LotDetail /> },
  { path: "/attest/:token", element: <Attest /> },
  { path: "/l/:lot", element: <PublicPage /> },   // opción A — QR por lote
  { path: "/v/:code", element: <PublicPage /> },  // opción B — por botella
]);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
