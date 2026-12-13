import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MlMap, NavigationControl } from "maplibre-gl";
import {
  BaseSnap,
  CreateDraw,
  GeoJsonSnap,
  PreserveDrawLayers,
  RenderedLayerSnap,
  SelfSnap,
  SummarizeSelection,
  type Draw,
  type DrawMode,
  type DrawSplitAs,
  type DrawState,
  type GeoJsonInput,
  type SelfIntersectionMode,
  type SnapProvider,
} from "@kazamap/draw";
import { SAMPLE } from "./sample";
import { BOUNDARIES, BOUNDARY_LAYERS, CENTER, PAGES, PARCELS, STYLE_A, STYLE_B } from "./shared";

// The draw with no React and no UI of the library, only @kazamap/draw and a few DOM buttons. Everything the
// default toolbar does is here, each button made only of the draw's public API and `state` (if one could not be, the
// UI would be leaning on the core's inside). The value is held by this page (controlled): each `finish.after` is
// passed back, or `finish.before` to refuse it

/** A button of this page's toolbar: what it calls, and from the state whether it is available or pressed */
type Tool = {
  label: string;
  run: (draw: Draw, state: DrawState) => unknown;
  enabled?: (state: DrawState) => boolean;
  pressed?: (state: DrawState) => boolean;
};

const MODES: DrawMode[] = ["select", "point", "line", "polygon", "rectangle", "circle", "split"];

/**
 * Nothing can be done while an operation is worked out; while a split waits for a choice or its pieces are picked, only
 * the mode buttons and the choice or pick ones
 */
const Free = (s: DrawState) => !s.busy && s.picking === null && s.splitChoice === null;

const TOOLS: Record<string, Tool[]> = {
  Modes: MODES.map((mode) => ({
    label: mode,
    // Pressing the current mode again turns it off (`static`), as the default toolbar does
    run: (d, s) => d.setMode(s.mode === mode ? "static" : mode),
    enabled: (s) => !s.busy,
    pressed: (s) => s.mode === mode,
  })),
  // The can* flags already say whether the call would do something now (none while busy or picking)
  History: [
    { label: "undo", run: (d) => d.undo(), enabled: (s) => s.canUndo },
    { label: "redo", run: (d) => d.redo(), enabled: (s) => s.canRedo },
  ],
  Selection: [
    { label: "delete", run: (d) => Log(d.deleteSelection()), enabled: (s) => s.canDelete },
    { label: "nudge east", run: (d) => Log(d.moveSelection([0.002, 0])), enabled: (s) => Free(s) && s.selection.length > 0 },
    { label: "join", run: (d) => d.joinLines().then(Log), enabled: (s) => s.canJoin },
    { label: "union", run: (d) => d.unionPolygons().then(Log), enabled: (s) => s.canUnion },
    { label: "subtract", run: (d) => d.subtractPolygons().then(Log), enabled: (s) => s.canSubtract },
    { label: "split by selection", run: (d) => d.splitSelection().then(Log), enabled: (s) => s.canSplit },
    { label: "select all", run: (d) => d.setSelection(AllFeatures(d)), enabled: Free },
    { label: "deselect", run: (d) => d.setSelection([]), enabled: (s) => Free(s) && s.selection.length > 0 },
  ],
  Drawing: [
    { label: "finish shape", run: (d) => Log(d.finishSketch()), enabled: (s) => s.sketchPoints > 0 },
    { label: "remove last point", run: (d) => d.removeSketchPoint(), enabled: (s) => s.sketchPoints > 0 },
    { label: "cancel shape", run: (d) => d.cancelSketch(), enabled: (s) => s.sketchPoints > 0 },
  ],
  Split: [
    { label: "cut with blades", run: (d) => d.splitWithBlades().then(Log), enabled: (s) => Free(s) && s.mode === "split" && (s.blades > 0 || s.sketchPoints > 0) },
    { label: "drop blades", run: (d) => d.clearBlades(), enabled: (s) => Free(s) && s.blades > 0 },
    // splitAs "ask" (the default): the ways that fit are in state.splitChoice
    { label: "keep all (multi)", run: (d) => d.chooseSplit("multi"), enabled: (s) => !!s.splitChoice?.options.includes("multi") },
    { label: "as features", run: (d) => d.chooseSplit("features"), enabled: (s) => !!s.splitChoice?.options.includes("features") },
    { label: "choose (pick)", run: (d) => d.chooseSplit("pick"), enabled: (s) => !!s.splitChoice?.options.includes("pick") },
    { label: "cancel split", run: (d) => d.cancelSplit(), enabled: (s) => s.splitChoice !== null },
    { label: "keep picked", run: (d) => d.confirmPick(), enabled: (s) => s.picking !== null && s.picking.refused === null },
    { label: "next set (Tab)", run: (d) => d.cyclePick(), enabled: (s) => s.picking !== null },
    { label: "cancel pick", run: (d) => d.cancelPick(), enabled: (s) => s.picking !== null },
  ],
  Toggles: [
    { label: "snapping", run: (d, s) => d.setSnapping(!s.snapping), enabled: Free, pressed: (s) => s.snapping },
    { label: "join on snap", run: (d, s) => d.setJoinOnSnap(!s.joinOnSnap), enabled: Free, pressed: (s) => s.joinOnSnap },
  ],
};

function AllFeatures(d: Draw) {
  const v = d.getValue();
  return v.type === "FeatureCollection" ? v.features.map((f) => ({ kind: "feature" as const, featureId: f.id!, path: [] })) : [];
}

/** What to do next, from the state alone */
function Hint(s: DrawState): string {
  if (s.busy) return "Working it out…";
  if (s.splitChoice) return `Cut into ${s.splitChoice.pieces} pieces: ${s.splitChoice.options.join(" / ")}? · Enter takes the first · Esc cancels`;
  if (s.picking)
    return `Click pieces to keep or drop (${s.picking.kept} of ${s.picking.pieces} kept${s.picking.refused ? `, can not keep: ${s.picking.refused.reason}` : ""}) · Tab: next set · Enter keeps · Esc cancels`;
  switch (s.mode) {
    case "static":
      return "The map behaves as without the draw";
    case "select":
      return "Click, Shift + click, Shift + drag to select · drag to move · Delete";
    case "point":
      return "Click to place a point";
    case "split":
      return s.sketchPoints > 0
        ? "Click to add points · Enter finishes the blade"
        : s.blades > 0
          ? "Enter or right click cuts · Esc drops the blades"
          : "Draw a line across what to cut";
    default:
      return s.sketchPoints === 0 ? `Click to start a ${s.mode}` : `${s.sketchPoints} points · Enter or double click finishes · Esc cancels`;
  }
}

// ---- the page ----

/** An element with attributes (a false one is left out) and children */
const El = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false) el.setAttribute(k, v === true ? "" : v);
  el.append(...children);
  return el;
};

const root = document.getElementById("root")!;
root.style.display = "flex";
const container = El("div", { style: "flex: 1" });
const panel = El("div", {
  style: "width: 380px; display: flex; flex-direction: column; gap: 8px; padding: 8px; box-sizing: border-box; border-left: 1px solid #ddd; overflow: auto",
});
root.append(container, panel);

const nav = El("nav", { style: "display: flex; gap: 8px; flex-wrap: wrap" });
for (const p of PAGES) nav.append(p.href === "./headless.html" ? El("strong", {}, p.title) : El("a", { href: p.href }, p.title));
const status = El("div", { role: "status", style: "font: 12px ui-monospace, monospace; white-space: pre-wrap; background: #f6f6f6; padding: 6px" });
const logEl = El("div", { style: "font: 11px ui-monospace, monospace; white-space: pre-wrap; color: #444; min-height: 12em" });
panel.append(nav);

const lines: string[] = [];
function LogLine(line: string) {
  lines.unshift(`${new Date().toLocaleTimeString()} ${line}`);
  lines.length = Math.min(lines.length, 14);
  logEl.textContent = lines.join("\n");
}
/** The result of a call (the reason of a refusal also reaches `reject`) */
function Log(r: { ok: boolean; reason?: string }) {
  if (!r.ok) LogLine(`→ ${r.reason}`);
}

let draw: Draw | null = null;
/** This page's value: the draw shows it (controlled) */
let value: GeoJsonInput = SAMPLE;
let accept = true;
const buttons: { tool: Tool; el: HTMLButtonElement }[] = [];

for (const [group, tools] of Object.entries(TOOLS)) {
  const row = El("div", { style: "display: flex; gap: 4px; flex-wrap: wrap; align-items: center" }, El("span", { style: "width: 64px; color: #666" }, group));
  for (const tool of tools) {
    const el = El("button", { type: "button" }, tool.label);
    el.addEventListener("click", () => draw && tool.run(draw, draw.getState()));
    buttons.push({ tool, el });
    row.append(el);
  }
  panel.append(row);
}

function Render(s: DrawState) {
  for (const { tool, el } of buttons) {
    el.disabled = !(tool.enabled?.(s) ?? true);
    const pressed = tool.pressed?.(s);
    if (pressed !== undefined) el.setAttribute("aria-pressed", String(pressed));
    el.style.fontWeight = pressed ? "bold" : "";
    el.style.background = pressed ? "#dbeafe" : "";
  }
  const sel = SummarizeSelection(s.selection);
  status.textContent = [
    `mode: ${s.mode}${s.busy ? " (busy)" : ""}${s.dragging ? " (dragging)" : ""}`,
    `selection: ${s.selection.length ? `${sel.features} shape(s), ${sel.part} part, ${sel.ring} ring, ${sel.segment} segment, ${sel.vertex} vertex` : "none"}`,
    `sketch points: ${s.sketchPoints} · blades: ${s.blades} · splitAs: ${s.splitAs}`,
    Hint(s),
  ].join("\n");
}

// The options that are not in the state: this page holds them
const Select = <T extends string>(label: string, options: T[], initial: T, onChange: (v: T) => void) => {
  const el = El("select", { "aria-label": label });
  for (const o of options) el.append(El("option", { value: o, selected: o === initial }, `${label}: ${o}`));
  el.addEventListener("change", () => onChange(el.value as T));
  return el;
};
const Check = (label: string, initial: boolean, onChange: (v: boolean) => void) => {
  const input = El("input", { type: "checkbox", checked: initial });
  input.addEventListener("change", () => onChange(input.checked));
  return El("label", {}, input, ` ${label}`);
};
const SNAP: Record<string, () => SnapProvider[]> = {
  self: () => [SelfSnap(), BaseSnap()],
  rendered: () => [SelfSnap(), BaseSnap(), RenderedLayerSnap({ layers: BOUNDARY_LAYERS })],
  geojson: () => [SelfSnap(), BaseSnap(), GeoJsonSnap(BOUNDARIES)],
};
const options = El("div", { style: "display: flex; gap: 8px; flex-wrap: wrap; align-items: center" });
let styleB = false;
const SetStyle = (preserve: boolean) => {
  styleB = !styleB;
  map.setStyle(styleB ? STYLE_B : STYLE_A, preserve ? { diff: true, transformStyle: PreserveDrawLayers("kzd") } : { diff: true });
  map.once("idle", () => LogLine(`setStyle(${preserve ? "PreserveDrawLayers" : "diff only"}) → kzd-fill ${map.getLayer("kzd-fill") ? "present" : "gone"}`));
};
const StyleButton = (label: string, preserve: boolean) => {
  const b = El("button", { type: "button" }, label);
  b.addEventListener("click", () => SetStyle(preserve));
  return b;
};
const LogValue = El("button", { type: "button" }, "log the value");
LogValue.addEventListener("click", () => console.log("value", draw?.getValue()));
const Reset = El("button", { type: "button" }, "sample");
Reset.addEventListener("click", () => {
  value = SAMPLE;
  draw?.setValue(value);
});
options.append(
  Select<DrawSplitAs>("splitAs", ["features", "multi", "pick"], "features", (v) => draw?.setSplitAs(v)),
  Select<SelfIntersectionMode>("selfIntersection", ["refuse", "allow"], "refuse", (v) => draw?.setSelfIntersection(v)),
  Select("snap", Object.keys(SNAP), "rendered", (v) => draw?.setSnap(SNAP[v]!())),
  Check("base", true, (on) => draw?.setBase(on ? PARCELS : null)),
  Check("keyboard", true, (on) => draw?.setKeyboard(on)),
  Check("accept edits", true, (on) => (accept = on)),
  StyleButton("setStyle (diff)", false),
  StyleButton("setStyle (Preserve)", true),
  Reset,
  LogValue,
);
panel.append(options, status, logEl);

const map = new MlMap({ container, style: STYLE_A, center: CENTER, zoom: 11, attributionControl: false });
map.addControl(new NavigationControl(), "top-right");
map.on("load", () => {
  const d = CreateDraw(map, { value, base: PARCELS, snap: SNAP.rendered!(), beforeSplit: (e) => (LogLine(`beforeSplit: ${e.cuts.length} cut(s), as ${e.splitAs}`), true) });
  draw = d;
  d.on("state", Render);
  d.on("finish", (e) => {
    const issues = e.issues.length ? ` (issues: ${e.issues.map((i) => i.kind).join(", ")})` : "";
    if (!accept) {
      LogLine(`finish: ${e.action}${issues} → refused`);
      d.setValue(e.before); // the round trip: `before` refuses the operation
      return;
    }
    value = e.after;
    d.setValue(value); // a no-op: the object the draw handed out
    LogLine(`finish: ${e.action}${issues}`);
  });
  d.on("reject", (e) => LogLine(`reject: ${e.action} ${e.reason}${e.detail === undefined ? "" : ` ${JSON.stringify(e.detail).slice(0, 80)}`}`));
  Render(d.getState());
  Object.assign(window, { __draw: d, __map: map });
});
