import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { Frame } from "./components/Frame";
import { Home } from "./pages/Home";
import { Dashboard } from "./pages/Dashboard";
import { LotNew } from "./pages/LotNew";
import { LotDetail } from "./pages/LotDetail";
import { PublicPage } from "./pages/PublicPage";
import { UnitPage } from "./pages/UnitPage";
import { AppPanel } from "./pages/AppPanel";
import { InvitePage } from "./pages/InvitePage";
import { Unavailable } from "./pages/Notices";
import { modeInfo, type ModeInfo } from "./lib/mode";
import "./herbario.css";

// Rutas públicas compartidas por ambos modos.
const publicRoutes = [
  { path: "/l/:lot", element: <PublicPage /> },
  { path: "/v/:code", element: <UnitPage /> },
  { path: "/attest/:token", element: <InvitePage /> },
];

function ModeError() {
  return (
    <div className="aviso-page">
      <h1>No se pudo determinar el modo</h1>
      <p>
        No se pudo consultar <code>/api/mode</code>. El backend puede estar
        apagado o la API no responde — no se muestra ninguna superficie
        para no confundir demo con datos reales.
      </p>
      <button type="button" className="btn btn--tinta" onClick={() => location.reload()}>
        Reintentar
      </button>
    </div>
  );
}

function ModeNone() {
  return (
    <div className="aviso-page">
      <h1>Servicio en mantenimiento</h1>
      <p>
        Este servidor solo expone <code>/health</code>: no hay demo ni
        registro de bodegas activo en esta instalación.
      </p>
    </div>
  );
}

async function boot() {
  let info: ModeInfo;
  try {
    info = await modeInfo();
  } catch {
    ReactDOM.createRoot(document.getElementById("root")!).render(<ModeError />);
    return;
  }
  const routes =
    info.mode === "none"
      ? [{ path: "*", element: <ModeNone /> }]
      : info.mode === "app"
      ? [
          // modo app: / es el Herbario PÚBLICO de fichas publicadas;
          // la bodega vive en /bodega (alias /app). Las rutas del demo
          // de un operador no aplican y redirigen al panel.
          { path: "/", element: <Home mode="app" /> },
          { path: "/bodega", element: <AppPanel /> },
          { path: "/app", element: <AppPanel /> },
          { path: "/lots/new", element: <Navigate to="/bodega" replace /> },
          { path: "/lots/:id", element: <Navigate to="/bodega" replace /> },
          ...publicRoutes,
          { path: "*", element: <Unavailable kind="404" /> },
        ]
      : [
          { path: "/", element: <Home mode="demo" /> },
          { path: "/bodega", element: <Dashboard /> },
          { path: "/lots/new", element: <LotNew /> },
          { path: "/lots/:id", element: <LotDetail /> },
          // en demo /v/:code muestra el aviso honesto de PublicPage
          { path: "/l/:lot", element: <PublicPage /> },
          { path: "/v/:code", element: <PublicPage /> },
          { path: "/attest/:token", element: <InvitePage /> },
          { path: "*", element: <Unavailable kind="404" /> },
        ];

  const router = createBrowserRouter([{ element: <Frame />, children: routes }]);
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <RouterProvider router={router} />
    </React.StrictMode>,
  );
}

void boot();
