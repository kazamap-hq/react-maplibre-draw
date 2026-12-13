import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import { DrawerApp } from "./DrawerApp";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DrawerApp />
  </StrictMode>,
);
