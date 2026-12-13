import { useEffect, useMemo, useRef, useState } from "react";
import { LngLatBounds, Map as MlMap, NavigationControl, type ControlPosition } from "maplibre-gl";
import type { Feature, FeatureCollection, Geometry, Polygon, Position } from "geojson";
import {
  BaseSnap,
  GeoJsonSnap,
  PreserveDrawLayers,
  RenderedLayerSnap,
  SelfSnap,
  type Draw,
  type EditableType,
  type FinishEvent,
  type GeoJsonInput,
  type RejectEvent,
  type Result,
} from "@kazamap/draw";
import {
  DRAW_LOCALE_EN,
  DRAW_LOCALE_JA,
  DrawButton,
  DrawDeleteButton,
  DrawJoinButton,
  DrawJoinOnSnapButton,
  DrawLinkButton,
  DrawModeButton,
  DrawRedoButton,
  DrawSeparator,
  DrawSnapButton,
  DrawSplitConfirmButton,
  DrawSplitPickButton,
  DrawSplitSelectionButton,
  DrawSubtractButton,
  DrawUndoButton,
  DrawUnionButton,
  MapLibreDraw,
  useDrawToolbar,
  type DrawTheme,
  type DrawToolbarOrientation,
} from "@kazamap/react-maplibre-draw";
import { SAMPLE } from "./sample";
import { BOUNDARIES, BOUNDARY_LAYERS, CENTER, PAGES, PARCELS, STYLE_A, STYLE_B } from "./shared";

// The page for checking things by hand: <MapLibreDraw> controlled by this page's state, the JSON box to replace the
// value, and setStyle buttons to check that the draw layers survive. Refusing the operations (this page does not pass
// the value back) to check that the draw goes back. Drawing (the toolbar's mode buttons), and "Empty" to start from
// nothing. The toolbar's corner, orientation, theme and language, and a toolbar of its own parts (reordered, with a
// button of this page). Snapping (the toolbar's snap button), also to other layers (the boundaries and the road of both
// styles, rendered or as GeoJSON). Base shapes the draw shows and snaps to, not edited ("Base": parcels south of the
// sample). The allowed geometry types ("Types", as the column a value is saved to)

type GeoJson = Geometry | Feature | FeatureCollection;

/** The allowed geometry types to try, as the types of a PostGIS column; "" for any */
const TYPES: Record<string, EditableType[] | null> = {
  "": null,
  Polygon: ["Polygon"],
  MultiPolygon: ["MultiPolygon"],
  "Polygon, MultiPolygon": ["Polygon", "MultiPolygon"],
  LineString: ["LineString"],
  MultiLineString: ["MultiLineString"],
  Point: ["Point"],
};

/** Where the pointer snaps to besides the draw's own shapes */
type SnapTo = "self" | "rendered" | "geojson";

/** A toolbar of the parts: fewer modes, undo / redo first, and a button of this page that reads the draw */
function CustomButtons() {
  const { draw } = useDrawToolbar();
  return (
    <>
      <DrawUndoButton />
      <DrawRedoButton />
      <DrawSeparator />
      <DrawModeButton tool="select" />
      <DrawModeButton tool="polygon" />
      <DrawDeleteButton />
      <DrawJoinButton />
      <DrawUnionButton />
      <DrawSubtractButton />
      <DrawSplitSelectionButton />
      <DrawModeButton tool="split" />
      <DrawSplitConfirmButton />
      <DrawSnapButton />
      <DrawLinkButton />
      <DrawJoinOnSnapButton />
      <DrawSplitPickButton />
      <DrawSeparator />
      <DrawButton
        label="Log the value"
        icon={<span style={{ font: "bold 11px system-ui" }}>{"{}"}</span>}
        disabled={!draw}
        onClick={() => console.log("value", draw?.getValue())}
      />
    </>
  );
}

const GEOMETRY_TYPES = new Set(["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon", "GeometryCollection"]);

/** Reads the text as GeoJSON, or says why not (the library checks the rest: ids, coordinates) */
function Parse(text: string): Result<GeoJson> {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    return { ok: false, reason: "invalid-json", detail: (e as Error).message };
  }
  const type = (v as { type?: unknown } | null)?.type;
  if (type === "Feature" || type === "FeatureCollection" || (typeof type === "string" && GEOMETRY_TYPES.has(type))) {
    return { ok: true, value: v as GeoJson };
  }
  return { ok: false, reason: "not-geojson", detail: `type: ${JSON.stringify(type)}` };
}

/** Bounds of a shape (to fit the map to it): the nested coordinates, flattened into MapLibre's LngLatBounds */
function Bounds(g: GeoJson): LngLatBounds | null {
  const b = new LngLatBounds();
  const Walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") b.extend(c as [number, number]);
    else if (Array.isArray(c)) c.forEach(Walk);
  };
  const Geom = (x: Geometry | null): void => {
    if (!x) return;
    if (x.type === "GeometryCollection") x.geometries.forEach(Geom);
    else Walk(x.coordinates);
  };
  if (g.type === "FeatureCollection") g.features.forEach((f) => Geom(f.geometry));
  else if (g.type === "Feature") Geom(g.geometry);
  else Geom(g);
  return b.isEmpty() ? null : b;
}

/** A circle polygon with `n` vertices and two holes, for feeling the weight */
function BigPolygon(n: number): FeatureCollection<Polygon> {
  const Ring = (cx: number, cy: number, r: number, count: number): Position[] => {
    const ring: Position[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      ring.push([+(cx + r * Math.cos(a)).toFixed(7), +(cy + r * 0.8 * Math.sin(a)).toFixed(7)]);
    }
    ring.push(ring[0]!);
    return ring;
  };
  const hole = Math.max(4, Math.floor(n / 10));
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: `circle-${n}`,
        properties: {},
        geometry: { type: "Polygon", coordinates: [Ring(139.75, 35.68, 0.08, n - hole * 2), Ring(139.72, 35.68, 0.015, hole), Ring(139.78, 35.68, 0.015, hole)] },
      },
    ],
  };
}

export function App() {
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MlMap | null>(null);
  const [value, setValue] = useState<GeoJsonInput>(SAMPLE);
  const [text, setText] = useState(() => JSON.stringify(SAMPLE, null, 2));
  const [message, setMessage] = useState<{ ok: boolean; text: string }>({ ok: true, text: "" });
  const [log, setLog] = useState<string[]>([]);
  const draw = useRef<Draw | null>(null);
  const styleB = useRef(false);
  const [accept, setAccept] = useState(true);
  const [keepHistory, setKeepHistory] = useState(false);
  const [position, setPosition] = useState<ControlPosition>("top-left");
  const [orientation, setOrientation] = useState<DrawToolbarOrientation>("vertical");
  const [theme, setTheme] = useState<DrawTheme>("light");
  const [ja, setJa] = useState(false);
  const [custom, setCustom] = useState(false);
  const [look, setLook] = useState(false);
  const [snapTo, setSnapTo] = useState<SnapTo>("rendered");
  const [base, setBase] = useState(true);
  const [types, setTypes] = useState("");
  // The same array while the choice stays (a new one is applied with setSnap)
  const snap = useMemo(
    () =>
      snapTo === "rendered"
        ? [SelfSnap(), BaseSnap(), RenderedLayerSnap({ layers: BOUNDARY_LAYERS })]
        : snapTo === "geojson"
          ? [SelfSnap(), BaseSnap(), GeoJsonSnap(BOUNDARIES)]
          : [SelfSnap(), BaseSnap()],
    [snapTo],
  );

  useEffect(() => {
    const m = new MlMap({ container: el.current!, style: STYLE_A, center: CENTER, zoom: 11, attributionControl: false });
    // MapLibre's own control in a corner too, to see the toolbar beside it
    m.addControl(new NavigationControl(), "top-right");
    m.on("load", () => setMap(m));
    return () => {
      setMap(null);
      m.remove();
    };
  }, []);

  const Log = (line: string) => setLog((l) => [`${new Date().toLocaleTimeString()} ${line}`, ...l].slice(0, 12));

  function OnChange(after: GeoJsonInput, e: FinishEvent) {
    const issues = e.issues.length ? ` (issues: ${e.issues.map((i) => i.kind).join(", ")})` : "";
    if (!accept) {
      Log(`finish: ${e.action}${issues} → refused (not passed back)`);
      return;
    }
    setValue(after);
    setText(JSON.stringify(after, null, 2));
    Log(`finish: ${e.action}${issues}`);
  }

  function OnReject(e: RejectEvent) {
    Log(`reject: ${e.action} ${e.reason} ${JSON.stringify(e.detail)}`);
    if (e.action === "setValue") setMessage({ ok: false, text: `Not accepted (${e.reason}): ${JSON.stringify(e.detail)}` });
  }

  function Apply(next?: GeoJson) {
    let v = next;
    if (!v) {
      const r = Parse(text);
      if (!r.ok) {
        setMessage({ ok: false, text: `Not accepted (${r.reason}): ${String(r.detail)}` });
        return;
      }
      v = r.value;
    }
    // Ask the draw first, so a value it refuses does not become this page's state
    const r = draw.current?.setValue(v);
    if (r && !r.ok) return; // OnReject shows why
    setValue(v);
    if (next) setText(JSON.stringify(next, null, 2));
    const issues = r?.ok ? r.value.issues : [];
    setMessage({ ok: true, text: issues.length ? `Set, with issues: ${issues.map((i) => i.kind).join(", ")}` : "Set" });
    const b = Bounds(v);
    if (map && b) map.fitBounds(b, { padding: 40, duration: 0 });
  }

  function SwitchStyle(preserve: boolean) {
    if (!map) return;
    styleB.current = !styleB.current;
    const next = styleB.current ? STYLE_B : STYLE_A;
    map.setStyle(next, preserve ? { diff: true, transformStyle: PreserveDrawLayers("kzd") } : { diff: true });
    // Right after setStyle: without the transform our layers are gone until `styledata` puts them back
    Log(`setStyle(${preserve ? "PreserveDrawLayers" : "diff only"}): kzd-fill right after = ${map.getLayer("kzd-fill") ? "present" : "gone"}`);
    map.once("idle", () => Log(`… after idle: kzd-fill ${map.getLayer("kzd-fill") ? "present" : "gone"}`));
  }

  return (
    <div style={{ display: "flex", height: "100%" }}>
      <div ref={el} style={{ flex: 1 }} />
      <MapLibreDraw
        map={map}
        value={value}
        onChange={OnChange}
        onReject={OnReject}
        snap={snap}
        base={base ? PARCELS : null}
        geometryTypes={TYPES[types]}
        position={position}
        orientation={orientation}
        theme={theme}
        locale={ja ? DRAW_LOCALE_JA : DRAW_LOCALE_EN}
        icons={look ? { undo: "↶", redo: "↷", delete: "✕" } : undefined}
        renderButton={
          look
            ? ({ props, icon, pressed, disabled }) => (
                <button
                  {...props}
                  style={{
                    margin: 2,
                    borderRadius: 6,
                    font: "bold 15px system-ui",
                    color: pressed ? "#fff" : "#7c3aed",
                    background: pressed ? "#7c3aed" : "transparent",
                    opacity: disabled ? 0.3 : 1,
                  }}
                >
                  {icon}
                </button>
              )
            : undefined
        }
        beforeClearHistory={(e) => {
          Log(`beforeClearHistory: ${e.undoCount} undo / ${e.redoCount} redo would be lost${keepHistory ? " → kept" : ""}`);
          return !keepHistory;
        }}
        onDraw={(d) => {
          draw.current = d;
          if (d) Object.assign(window, { __draw: d, __map: map });
        }}
      >
        {custom ? <CustomButtons /> : undefined}
      </MapLibreDraw>
      <div style={{ width: 360, display: "flex", flexDirection: "column", gap: 8, padding: 8, boxSizing: "border-box", borderLeft: "1px solid #ddd" }}>
        <nav style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {PAGES.map((p, i) =>
            i === 0 ? (
              <strong key={p.href}>{p.title}</strong>
            ) : (
              <a key={p.href} href={p.href}>
                {p.title}
              </a>
            ),
          )}
        </nav>
        <strong>Value (GeoJSON: Geometry / Feature / FeatureCollection)</strong>
        <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} style={{ flex: 1, font: "12px ui-monospace, monospace" }} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => Apply()}>Set</button>
          <button onClick={() => setText(JSON.stringify(value, null, 2))}>Back to current</button>
          <button onClick={() => Apply(SAMPLE)}>Sample</button>
          <button onClick={() => Apply({ type: "FeatureCollection", features: [] })}>Empty</button>
          <button onClick={() => Apply(BigPolygon(10_000))}>10k vertices</button>
          <button onClick={() => Apply(BigPolygon(50_000))}>50k vertices</button>
        </div>
        <div role="status" style={{ minHeight: "1.5em", color: message.ok ? "#15803d" : "#b91c1c", overflowWrap: "anywhere" }}>
          {message.text}
        </div>
        <label>
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} /> Accept edits (controlled: pass <code>after</code> back)
        </label>
        <label>
          <input type="checkbox" checked={keepHistory} onChange={(e) => setKeepHistory(e.target.checked)} /> Keep the history on Set (<code>beforeClearHistory</code> returns false)
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => SwitchStyle(false)}>setStyle (diff only)</button>
          <button onClick={() => SwitchStyle(true)}>setStyle (PreserveDrawLayers)</button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select value={position} onChange={(e) => setPosition(e.target.value as ControlPosition)} aria-label="Toolbar corner">
            {["top-left", "top-right", "bottom-left", "bottom-right"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <select value={orientation} onChange={(e) => setOrientation(e.target.value as DrawToolbarOrientation)} aria-label="Toolbar orientation">
            <option>vertical</option>
            <option>horizontal</option>
          </select>
          <select value={theme} onChange={(e) => setTheme(e.target.value as DrawTheme)} aria-label="Toolbar theme">
            <option>light</option>
            <option>dark</option>
            <option>auto</option>
          </select>
          <label>
            <input type="checkbox" checked={ja} onChange={(e) => setJa(e.target.checked)} /> 日本語
          </label>
          <label>
            <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} /> Own parts
          </label>
          <label>
            <input type="checkbox" checked={base} onChange={(e) => setBase(e.target.checked)} /> Base
          </label>
          <select value={snapTo} onChange={(e) => setSnapTo(e.target.value as SnapTo)} aria-label="Snap to">
            <option value="self">Snap: own shapes</option>
            <option value="rendered">Snap: + rendered layers</option>
            <option value="geojson">Snap: + GeoJSON</option>
          </select>
          <label>
            <input type="checkbox" checked={look} onChange={(e) => setLook(e.target.checked)} /> Own look
          </label>
          <select value={types} onChange={(e) => setTypes(e.target.value)} aria-label="Allowed geometry types">
            {Object.keys(TYPES).map((t) => (
              <option key={t} value={t}>
                {t ? `Types: ${t}` : "Types: any"}
              </option>
            ))}
          </select>
        </div>
        <div style={{ font: "11px ui-monospace, monospace", whiteSpace: "pre-wrap", minHeight: "12em", color: "#444" }}>{log.join("\n")}</div>
      </div>
    </div>
  );
}
