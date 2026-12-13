import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import Map, { NavigationControl, useMap } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJsonInput } from "@kazamap/draw";
import { MapLibreDraw } from "@kazamap/react-maplibre-draw";
import "@kazamap/react-maplibre-draw/style.css";
import { SAMPLE } from "./sample";
import { CENTER, PAGES, STYLE_A } from "./shared";

// The draw on a map of react-map-gl (its MapLibre flavour): the draw takes the maplibre-gl Map underneath, which
// useMap() gives to any component inside <Map>. The toolbar is a MapLibre control, so it sits among react-map-gl's
// controls. Nothing else is needed: the draw adds its own sources and layers and keeps them across style changes

/** Inside <Map>, so the map is there (react-map-gl renders the children once it has loaded) */
function Draw() {
  const { current } = useMap();
  const [value, setValue] = useState<GeoJsonInput>(SAMPLE);
  return <MapLibreDraw map={current?.getMap()} value={value} onChange={setValue} position="top-left" />;
}

function App() {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <nav style={{ display: "flex", gap: 12, padding: "4px 8px", borderBottom: "1px solid #ddd" }}>
        {PAGES.map((p) =>
          p.href === "./react-map-gl.html" ? (
            <strong key={p.href}>{p.title}</strong>
          ) : (
            <a key={p.href} href={p.href}>
              {p.title}
            </a>
          ),
        )}
      </nav>
      <div style={{ flex: 1 }}>
        <Map initialViewState={{ longitude: CENTER[0], latitude: CENTER[1], zoom: 12 }} mapStyle={STYLE_A}>
          <NavigationControl position="top-right" />
          <Draw />
        </Map>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
