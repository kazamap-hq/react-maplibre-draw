import { StrictMode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Map as MlMap, Marker, NavigationControl, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Feature, FeatureCollection, Geometry, Position } from "geojson";
import type { FinishEvent, GeoJsonInput, RejectEvent } from "@kazamap/draw";
import { DRAW_LOCALE_EN, DRAW_LOCALE_JA, MapLibreDraw } from "@kazamap/react-maplibre-draw";
import "@kazamap/react-maplibre-draw/style.css";
import { PAGES, STYLE_A } from "./shared";

// Shared borders: neighbouring parcels whose borders share positions exactly, so that `linked` moves them together.
// What happens on the next edit: a vertex inserted on a shared edge exists in one parcel only, and a vertex deleted on
// one side stays on the other. The page marks, in red, every vertex that lies on another shape's edge without a vertex
// of that shape there: the places where a drag would open the border (a gap or an overlap). Shown from the start: the
// T-junction under A and B (an edge only partly shared)

const U = 0.004;
const X0 = 139.74;
const Y0 = 35.675;
const P = (x: number, y: number): Position => [Number((X0 + x * U).toFixed(7)), Number((Y0 + y * U).toFixed(7))];

/** A ring from its corners in unit coordinates, closed */
const Ring = (...c: [number, number][]): Position[] => [...c, c[0]!].map(([x, y]) => P(x, y));

const F = (id: string, name: string, geometry: Geometry): Feature => ({ type: "Feature", id, properties: { name }, geometry });

const PARCELS: FeatureCollection = {
  type: "FeatureCollection",
  features: [
    // A and B share the edge x = 1, run in opposite directions (both counterclockwise)
    F("A", "A", { type: "Polygon", coordinates: [Ring([0, 1], [1, 1], [1, 2], [0, 2])] }),
    F("B", "B", { type: "Polygon", coordinates: [Ring([1, 1], [2, 1], [2, 2], [1, 2])] }),
    // C shares x = 2 with B in the same direction (C is clockwise)
    F("C", "C (clockwise)", { type: "Polygon", coordinates: [Ring([2, 1], [2, 2], [3, 2], [3, 1])] }),
    // D's top edge runs under A and B with no vertex at their corner (1, 1): a T-junction
    F("D", "D (T-junction under A and B)", { type: "Polygon", coordinates: [Ring([0, 0], [2, 0], [2, 1], [0, 1])] }),
    // E has a hole that F fills: the hole's ring and F's outer ring are the same positions
    F("E", "E (with a hole)", {
      type: "Polygon",
      coordinates: [Ring([4, 0], [6, 0], [6, 2], [4, 2]), Ring([4.5, 0.5], [4.5, 1.5], [5.5, 1.5], [5.5, 0.5])],
    }),
    F("F", "F (fills E's hole)", { type: "Polygon", coordinates: [Ring([4.5, 0.5], [5.5, 0.5], [5.5, 1.5], [4.5, 1.5])] }),
    // A road along the A / B border, and a pole on the corner of B and C
    F("road", "Road on the A / B border", { type: "LineString", coordinates: [P(1, 3), P(1, 2), P(1, 1)] }),
    F("pole", "Pole on the B / C corner", { type: "Point", coordinates: P(2, 2) }),
  ],
};

/** Half a unit of the default precision (7 digits): closer than this to an edge is on it */
const ON = 0.6e-7;

type Gap = { at: Position; of: string; on: string };

/** The lines of a geometry: its rings and lines */
function Lines(g: Geometry): Position[][] {
  switch (g.type) {
    case "LineString":
      return [g.coordinates];
    case "MultiLineString":
    case "Polygon":
      return g.coordinates;
    case "MultiPolygon":
      return g.coordinates.flat();
    default:
      return [];
  }
}
function Vertices(g: Geometry): Position[] {
  if (g.type === "Point") return [g.coordinates];
  if (g.type === "MultiPoint") return g.coordinates;
  return Lines(g).flat();
}

/** Distance from p to the segment a-b, in degrees (planar: enough at this scale) */
function Distance(p: Position, a: Position, b: Position): number {
  const dx = b[0]! - a[0]!;
  const dy = b[1]! - a[1]!;
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p[0]! - a[0]!) * dx + (p[1]! - a[1]!) * dy) / l));
  return Math.hypot(p[0]! - (a[0]! + t * dx), p[1]! - (a[1]! + t * dy));
}

const Same = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];

/**
 * Vertices that lie on an edge of another line (another feature, or another ring of the same one) where that line has
 * no vertex. O(vertices × segments), which is fine for a page of a few parcels
 */
function Gaps(fc: FeatureCollection): Gap[] {
  const lines = fc.features.flatMap((f) => Lines(f.geometry).map((coords) => ({ id: String(f.id), coords })));
  // Each vertex with the line it belongs to (none for a Point), so that its own line is skipped
  const vertices = fc.features.flatMap((f) =>
    f.geometry.type === "Point" || f.geometry.type === "MultiPoint"
      ? Vertices(f.geometry).map((v) => ({ id: String(f.id), v, own: null as Position[] | null }))
      : Lines(f.geometry).flatMap((own) => own.map((v) => ({ id: String(f.id), v, own }))),
  );
  const gaps: Gap[] = [];
  for (const { id, v, own } of vertices) {
    for (const line of lines) {
      if (line.coords === own) continue;
      if (line.coords.some((c) => Same(c, v))) continue; // a vertex there: shared
      for (let i = 0; i + 1 < line.coords.length; i++) {
        if (Distance(v, line.coords[i]!, line.coords[i + 1]!) < ON) {
          gaps.push({ at: v, of: id, on: line.id });
          break;
        }
      }
    }
  }
  // A ring's closing position repeats its first: count it once
  return gaps.filter((g, i) => gaps.findIndex((h) => h.of === g.of && h.on === g.on && Same(h.at, g.at)) === i);
}

const AsCollection = (v: GeoJsonInput): FeatureCollection => (v.type === "FeatureCollection" ? v : { type: "FeatureCollection", features: [] });

/** The ids of the features that differ between before and after (added, removed or changed) */
function Changed(e: FinishEvent): string[] {
  const before = new Map(AsCollection(e.before).features.map((f) => [String(f.id), JSON.stringify(f.geometry)]));
  const after = new Map(AsCollection(e.after).features.map((f) => [String(f.id), JSON.stringify(f.geometry)]));
  const ids = new Set([...before.keys(), ...after.keys()]);
  return [...ids].filter((id) => before.get(id) !== after.get(id));
}

const LABELS: [string, number, number][] = [
  ["A", 0.5, 1.5],
  ["B", 1.5, 1.5],
  ["C", 2.5, 1.5],
  ["D", 1, 0.5],
  ["E", 4.25, 1.75],
  ["F", 5, 1],
  ["road", 1.25, 2.75],
  ["pole", 2.25, 2.25],
];

const TRY = [
  "Drag the corner shared by A and B (and the road's end): every shape on it moves.",
  "Cmd / Ctrl + click on the B / C border: a vertex is added to one shape only (it turns red). Drag it: the border opens (the neighbour does not get it).",
  "Drag a midpoint of the B / C border: inserted and moved at once, in one shape only (the shapes overlap or a gap opens).",
  "The same on E's hole (F's edge is the same ring), and on the A / B border (the road is on it: a click there takes the road first).",
  "Select a shared corner and press Delete: only that shape loses it, the neighbour keeps it and a gap opens.",
  "Turn the chain button off: a vertex moves alone again.",
];

function App() {
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MlMap | null>(null);
  const [value, setValue] = useState<GeoJsonInput>(PARCELS);
  const [log, setLog] = useState<string[]>([]);
  const [ja, setJa] = useState(true);
  const gaps = useMemo(() => Gaps(AsCollection(value)), [value]);

  useEffect(() => {
    const m = new MlMap({ container: el.current!, style: STYLE_A, attributionControl: false });
    m.addControl(new NavigationControl(), "top-right");
    m.fitBounds([P(-0.2, -0.2) as [number, number], P(6.2, 3.2) as [number, number]], { padding: 30, duration: 0 });
    // Names of the starting shapes, as HTML markers (the styles have no glyphs)
    for (const [text, x, y] of LABELS) {
      const label = document.createElement("div");
      label.textContent = text;
      label.style.cssText = "font: bold 16px system-ui; color: #475569; pointer-events: none";
      new Marker({ element: label }).setLngLat(P(x, y) as [number, number]).addTo(m);
    }
    m.on("load", () => {
      // The red marks are this page's own layer, under the draw's (which it adds after)
      m.addSource("page", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({
        id: "page-gap",
        type: "circle",
        source: "page",
        filter: ["==", ["get", "kind"], "gap"],
        paint: { "circle-color": "#dc2626", "circle-radius": 11, "circle-opacity": 0.35, "circle-stroke-color": "#dc2626", "circle-stroke-width": 1.5 },
      });
      setMap(m);
    });
    return () => {
      setMap(null);
      m.remove();
    };
  }, []);

  useEffect(() => {
    const source = map?.getSource<GeoJSONSource>("page");
    source?.setData({
      type: "FeatureCollection",
      features: gaps.map((g) => ({ type: "Feature", properties: { kind: "gap" }, geometry: { type: "Point", coordinates: g.at } })),
    });
  }, [map, gaps]);

  const Log = (line: string) => setLog((l) => [`${new Date().toLocaleTimeString()} ${line}`, ...l].slice(0, 14));

  function OnChange(after: GeoJsonInput, e: FinishEvent) {
    setValue(after);
    const issues = e.issues.length ? ` (issues: ${e.issues.map((i) => i.kind).join(", ")})` : "";
    Log(`${e.action}: ${Changed(e).join(", ") || "nothing"} changed${issues}`);
  }
  function OnReject(e: RejectEvent) {
    Log(`reject: ${e.action} ${e.reason} ${JSON.stringify(e.detail)}`);
  }

  return (
    <div style={{ display: "flex", height: "100%" }}>
      <div ref={el} style={{ flex: 1 }} />
      <MapLibreDraw map={map} value={value} onChange={OnChange} onReject={OnReject} position="top-left" locale={ja ? DRAW_LOCALE_JA : DRAW_LOCALE_EN} />
      <div style={{ width: 360, display: "flex", flexDirection: "column", gap: 10, padding: 8, boxSizing: "border-box", borderLeft: "1px solid #ddd", overflow: "auto" }}>
        <nav style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {PAGES.map((p) =>
            p.href === "./linked.html" ? (
              <strong key={p.href}>{p.title}</strong>
            ) : (
              <a key={p.href} href={p.href}>
                {p.title}
              </a>
            ),
          )}
        </nav>
        <div>
          <strong>Shapes:</strong> A | B | C in a row (A / B share x = 1 in opposite directions, B / C in the same direction), D under A and B (a T-junction), E with a hole filled
          by F, a road on the A / B border, a pole on the B / C corner.
        </div>
        <div>
          <strong>Try:</strong>
          <ol style={{ margin: "4px 0", paddingLeft: 20 }}>
            {TRY.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </div>
        <div>
          <strong style={{ color: gaps.length ? "#dc2626" : "#15803d" }}>Vertices on a neighbour's edge without its vertex: {gaps.length}</strong>
          <ul style={{ margin: "4px 0", paddingLeft: 20 }}>
            {gaps.map((g, i) => (
              <li key={i}>
                {g.of} on {g.on} at {g.at.join(", ")}
              </li>
            ))}
          </ul>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => {
              setValue(PARCELS);
              Log("reset");
            }}
          >
            Reset
          </button>
          <label>
            <input type="checkbox" checked={ja} onChange={(e) => setJa(e.target.checked)} /> 日本語
          </label>
        </div>
        <div>
          <strong>Log</strong>
          <ul style={{ margin: "4px 0", paddingLeft: 20, fontFamily: "ui-monospace, monospace", fontSize: 12 }}>
            {log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
