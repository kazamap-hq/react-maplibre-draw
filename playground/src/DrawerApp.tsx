import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { Map as MlMap } from "maplibre-gl";
import type { Geometry } from "geojson";
import {
  BaseSnap,
  RenderedLayerSnap,
  SelfSnap,
  SummarizeSelection,
  useMapLibreDraw,
  type Draw,
  type DrawMode,
  type DrawState,
  type GeoJsonInput,
  type RejectEvent,
} from "@kazamap/react-maplibre-draw";
import { SAMPLE } from "./sample";
import { BOUNDARY_LAYERS, CENTER, PAGES, PARCELS, STYLE_A } from "./shared";

// A toolbar of one's own on useMapLibreDraw (no part of the library's UI), as an app would build it: a handle at the
// bottom of the map pulls the toolbar out. Closed, the map is only looked at (`static`);
// open, it is edited (`select` first). The edits are kept as unsaved until Save (or Discard), as a page would buffer
// them before writing them to a server. Everything here reads `state` and calls the draw's public API

const SNAP = [SelfSnap(), BaseSnap(), RenderedLayerSnap({ layers: BOUNDARY_LAYERS })];
/** Where the page remembers whether the drawer is open (a per-viewer preference) */
const OPEN_KEY = "rmd-playground-drawer-open";

type Tool = { mode: DrawMode; key: string; label: string };
const TOOLS: Tool[] = [
  { mode: "select", key: "v", label: "Select" },
  { mode: "point", key: "p", label: "Point" },
  { mode: "line", key: "l", label: "Line" },
  { mode: "polygon", key: "g", label: "Polygon" },
  { mode: "rectangle", key: "r", label: "Rectangle" },
  { mode: "circle", key: "c", label: "Circle" },
  { mode: "split", key: "k", label: "Knife" },
];

function ReadOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}
function WriteOpen(open: boolean): void {
  try {
    localStorage.setItem(OPEN_KEY, open ? "1" : "0");
  } catch {
    // Not remembered (private window, blocked storage): the drawer still works
  }
}

/** The features of a value by id (a single Geometry / Feature as one feature) */
function ById(v: GeoJsonInput): Map<string, string> {
  const features = v.type === "FeatureCollection" ? v.features : [v.type === "Feature" ? v : { id: "", geometry: v }];
  return new Map(features.map((f) => [String(f.id), JSON.stringify(f)]));
}

/** How many features differ between two values: added, removed or changed */
function Unsaved(saved: GeoJsonInput, value: GeoJsonInput): number {
  if (saved === value) return 0;
  const [a, b] = [ById(saved), ById(value)];
  let n = 0;
  for (const [id, f] of b) if (a.get(id) !== f) n++;
  for (const id of a.keys()) if (!b.has(id)) n++;
  return n;
}

function VertexCount(g: Geometry | null): number {
  if (!g) return 0;
  if (g.type === "GeometryCollection") return g.geometries.reduce((n, x) => n + VertexCount(x), 0);
  const Count = (c: unknown): number => (Array.isArray(c) && typeof c[0] === "number" ? 1 : Array.isArray(c) ? c.reduce((n: number, x) => n + Count(x), 0) : 0);
  return Count(g.coordinates);
}

/** What is selected, for the handle: the features' ids and their vertices */
function Selected(draw: Draw | null, state: DrawState | null): string | null {
  if (!draw || !state || state.selection.length === 0) return null;
  const value = draw.getValue();
  const ids = new Set(state.selection.map((s) => s.featureId));
  const features = value.type === "FeatureCollection" ? value.features.filter((f) => ids.has(f.id!)) : [];
  const vertices = features.reduce((n, f) => n + VertexCount(f.geometry), 0);
  const names = [...ids].map((id) => String(id).slice(0, 8)).join(", ");
  return `${names} · ${vertices} vertices`;
}

/** What to do next, in one line */
function Hint(state: DrawState): string {
  if (state.busy) return "Working it out…";
  if (state.splitChoice) return `Cut into ${state.splitChoice.pieces} pieces: choose how to keep them`;
  if (state.picking) return `Click the pieces to keep or drop (${state.picking.kept} / ${state.picking.pieces}) · Tab: another set · Enter keeps them · Esc cancels`;
  const n = state.sketchPoints;
  switch (state.mode) {
    case "select": {
      if (state.selection.length === 0) return "Click a shape to edit it, or pick a tool to draw one";
      const s = SummarizeSelection(state.selection);
      return `${s.features} selected · drag to move · Delete removes · Esc deselects`;
    }
    case "point":
      return "Click to place a point";
    case "line":
      return n === 0 ? "Click to start a line" : "Click to add vertices · double click or Enter finishes · Esc cancels";
    case "polygon":
      return n === 0 ? "Click to start a polygon" : n < 3 ? "Click to add vertices · Esc cancels" : "Click the first vertex, double click or Enter to finish";
    case "rectangle":
      return n === 0 ? "Click a corner" : "Click the opposite corner";
    case "circle":
      return n === 0 ? "Click the centre" : "Click a point on the circle";
    case "split":
      return n > 0 ? "Click to add points · Enter finishes the knife" : state.blades > 0 ? "Enter cuts · Esc drops the knives" : "Draw a knife across what to cut";
    default:
      return "";
  }
}

const S: Record<string, CSSProperties> = {
  handle: {
    position: "absolute",
    left: "50%",
    transform: "translateX(-50%)",
    border: "1px solid #cbd5e1",
    borderRadius: "10px 10px 0 0",
    background: "#fff",
    boxShadow: "0 -1px 4px rgb(0 0 0 / 0.12)",
    padding: "2px 16px 4px",
    font: "12px system-ui",
    color: "#334155",
    cursor: "grab",
    touchAction: "none",
    userSelect: "none",
  },
  grip: { display: "block", width: 32, height: 4, borderRadius: 2, background: "#94a3b8", margin: "2px auto 3px" },
  // Below the map, not over it: the map gives it the room (MapLibre follows its container's size), so the
  // attribution and the map's controls stay in sight
  drawer: {
    background: "#fff",
    borderTop: "1px solid #cbd5e1",
    padding: "6px 10px",
    display: "flex",
    flexDirection: "column",
    gap: 4,
    font: "12px system-ui",
  },
  row: { display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" },
};

function ToolButton({ label, keyHint, pressed, disabled, onClick }: { label: string; keyHint?: string; pressed?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      title={keyHint ? `${label} (${keyHint.toUpperCase()})` : label}
      style={{
        padding: "3px 8px",
        borderRadius: 6,
        border: "1px solid #cbd5e1",
        background: pressed ? "#1d4ed8" : "#fff",
        color: pressed ? "#fff" : disabled ? "#94a3b8" : "#0f172a",
      }}
    >
      {label}
      {keyHint && <kbd style={{ marginLeft: 4, opacity: 0.6, font: "10px ui-monospace, monospace" }}>{keyHint.toUpperCase()}</kbd>}
    </button>
  );
}

export function DrawerApp() {
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MlMap | null>(null);
  const [value, setValue] = useState<GeoJsonInput>(SAMPLE);
  const [saved, setSaved] = useState<GeoJsonInput>(SAMPLE);
  const [open, setOpen] = useState(ReadOpen);
  const [reject, setReject] = useState<RejectEvent | null>(null);

  useEffect(() => {
    const m = new MlMap({ container: el.current!, style: STYLE_A, center: CENTER, zoom: 11 });
    m.on("load", () => setMap(m));
    return () => {
      setMap(null);
      m.remove();
    };
  }, []);

  const { draw, state } = useMapLibreDraw(map, {
    value,
    base: PARCELS,
    snap: SNAP,
    // Closed: the map is only looked at. Opening starts in `select`
    mode: open ? "select" : "static",
    onFinish: (e) => {
      setValue(e.after);
      setReject(null);
    },
    onReject: setReject,
  });

  useEffect(() => {
    if (draw) Object.assign(window, { __draw: draw, __map: map });
  }, [draw, map]);

  function Toggle(next = !open) {
    if (!next && draw && !draw.destroyed) {
      // Only what is being drawn or picked is dropped; the edits stay unsaved
      draw.cancelSplit();
      draw.cancelPick();
      draw.cancelSketch();
      draw.clearBlades();
    }
    setOpen(next);
    WriteOpen(next);
  }

  // The page's own keys: the tools, snapping and E for the drawer. The draw keeps its own (Esc, Delete, Enter, undo)
  useEffect(() => {
    const OnKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
      const key = e.key.toLowerCase();
      if (key === "e") return Toggle();
      if (!open || !draw || !state || state.busy) return;
      const tool = TOOLS.find((t) => t.key === key);
      if (tool) draw.setMode(tool.mode);
      else if (key === "s") draw.setSnapping(!state.snapping);
    };
    window.addEventListener("keydown", OnKey);
    return () => window.removeEventListener("keydown", OnKey);
  });

  // The handle opens and closes with a click, or with a drag up / down
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  const OnHandleDown = (e: ReactPointerEvent) => {
    drag.current = { y: e.clientY, moved: false };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const OnHandleMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || d.moved) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) < 12) return;
    d.moved = true;
    if (dy < 0 !== open) Toggle(dy < 0);
  };
  const OnHandleUp = () => {
    if (drag.current && !drag.current.moved) Toggle();
    drag.current = null;
  };

  const unsaved = useMemo(() => Unsaved(saved, value), [saved, value]);
  const selected = Selected(draw, state);
  const ready = !!draw && !!state && !state.busy && !state.picking && !state.splitChoice;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <nav style={{ display: "flex", gap: 12, padding: "4px 8px", borderBottom: "1px solid #ddd" }}>
        {PAGES.map((p) =>
          p.href === "./drawer.html" ? (
            <strong key={p.href}>{p.title}</strong>
          ) : (
            <a key={p.href} href={p.href}>
              {p.title}
            </a>
          ),
        )}
        <span style={{ color: "#666" }}>E opens the drawer</span>
      </nav>
      <div style={{ position: "relative", flex: 1 }}>
        <div ref={el} style={{ position: "absolute", inset: 0 }} />
        <div
          role="button"
          aria-expanded={open}
          aria-label={open ? "Close the editing tools" : "Open the editing tools"}
          title="Click or drag (E)"
          style={{ ...S.handle, bottom: 0, fontWeight: selected || unsaved ? 600 : 400 }}
          onPointerDown={OnHandleDown}
          onPointerMove={OnHandleMove}
          onPointerUp={OnHandleUp}
        >
          <span style={S.grip} />
          {selected ?? "Edit"}
          {unsaved > 0 && <span style={{ marginLeft: 6, color: "#b45309" }}>● {unsaved}</span>}
        </div>
      </div>
      {open && state && draw && (
        <div style={S.drawer}>
          <div style={S.row}>
            {TOOLS.map((t) => (
              <ToolButton key={t.mode} label={t.label} keyHint={t.key} pressed={state.mode === t.mode} disabled={state.busy} onClick={() => draw.setMode(t.mode)} />
            ))}
            <span style={{ width: 8 }} />
            <ToolButton label="Delete" keyHint="⌫" disabled={!state.canDelete} onClick={() => draw.deleteSelection()} />
            <ToolButton label="Undo" disabled={!state.canUndo} onClick={() => draw.undo()} />
            <ToolButton label="Redo" disabled={!state.canRedo} onClick={() => draw.redo()} />
            <span style={{ width: 8 }} />
            <ToolButton label="Join" disabled={!state.canJoin} onClick={() => void draw.joinLines()} />
            <ToolButton label="Union" disabled={!state.canUnion} onClick={() => void draw.unionPolygons()} />
            <ToolButton label="Subtract" disabled={!state.canSubtract} onClick={() => void draw.subtractPolygons()} />
            <ToolButton label="Cut" disabled={!state.canSplit} onClick={() => void draw.splitSelection()} />
            {state.mode === "split" && (
              <ToolButton label="Cut with knives" keyHint="↩" disabled={!ready || (state.blades === 0 && state.sketchPoints === 0)} onClick={() => void draw.splitWithBlades()} />
            )}
            <span style={{ width: 8 }} />
            <ToolButton label="Snap" keyHint="s" pressed={state.snapping} disabled={!ready} onClick={() => draw.setSnapping(!state.snapping)} />
          </div>
          <div style={S.row}>
            <span aria-live="polite" style={{ flex: 1, color: reject ? "#b91c1c" : "#334155" }}>
              {reject ? `Not done: ${reject.reason}` : Hint(state)}
            </span>
            {state.splitChoice?.options.map((way) => (
              <ToolButton key={way} label={{ multi: "Keep all", features: "Separate shapes", pick: "Choose" }[way]} onClick={() => draw.chooseSplit(way)} />
            ))}
            {state.splitChoice && <ToolButton label="Cancel" onClick={() => draw.cancelSplit()} />}
            <span style={{ color: "#64748b" }}>{unsaved > 0 ? `${unsaved} unsaved` : "saved"}</span>
            <ToolButton
              label="Discard"
              disabled={unsaved === 0 || !ready}
              onClick={() => setValue(saved)} // a value the draw did not hand out: its history is cleared
            />
            <ToolButton
              label="Save"
              disabled={unsaved === 0 || !ready}
              onClick={() => {
                setSaved(value);
                draw.clearHistory(); // as an app would after writing: undo does not go past what was saved
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
