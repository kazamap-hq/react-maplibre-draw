import { useContext, type ReactElement } from "react";
import type { DrawState } from "@kazamap/draw";
import { DrawLocaleContext } from "./context.js";

// What to do next while drawing or picking the pieces of a split, in a few words. Built only on `state` (the mode,
// the points placed so far, the blades, the picking)

/** The wording of every hint (plain strings, so a table can come from JSON) */
export type HintMessages = {
  point: string;
  lineStart: string;
  lineNext: string;
  polygonStart: string;
  /** Fewer than 3 points placed: the polygon cannot be finished yet */
  polygonNext: string;
  /** 3 points or more: the polygon can be finished */
  polygonFinish: string;
  rectangleStart: string;
  rectangleNext: string;
  circleStart: string;
  circleNext: string;
  /** `select` mode with `boxSelect` on (no hint in `select` mode otherwise) */
  boxSelect: string;
  /** `split` mode, nothing drawn yet */
  splitStart: string;
  /** A blade being drawn */
  splitNext: string;
  /** Blades drawn, waiting to cut */
  splitBlades: string;
  /** The pieces of a split being picked */
  pick: string;
  /** A split waiting for a choice of how to keep the pieces */
  splitChoice: string;
};

export const DEFAULT_HINT_MESSAGES: HintMessages = {
  point: "Click to place a point",
  lineStart: "Click to start a line",
  lineNext: "Click to add points · double click or Enter to finish · Esc cancels",
  polygonStart: "Click to start a polygon",
  polygonNext: "Click to add points · Esc cancels",
  polygonFinish: "Click the first point, double click or Enter to finish · Esc cancels",
  rectangleStart: "Click a corner",
  rectangleNext: "Click the opposite corner · Esc cancels",
  circleStart: "Click the centre",
  circleNext: "Click a point on the circle · Esc cancels",
  boxSelect: "Drag a rectangle to select what is inside · the map does not pan meanwhile",
  splitStart: "Draw a line across what to cut (the selection, or everything it crosses)",
  splitNext: "Click to add points · double click or Enter to finish the blade · Esc cancels",
  splitBlades: "Draw more blades or drag them · Enter or right click cuts · Esc drops them",
  pick: "Click a piece to keep or drop it · Tab keeps another set · Enter or right click keeps them · Esc cancels",
  splitChoice: "Choose how to keep the pieces · pressing the map cancels",
};

/** A `format` from a table of wordings (null: no hint, as in `static`, and in `select` without `boxSelect`) */
export function HintFormatter(m: HintMessages): (state: DrawState) => string | null {
  return (state) => {
    const n = state.sketchPoints;
    if (state.splitChoice) return m.splitChoice;
    if (state.picking) return m.pick;
    switch (state.mode) {
      case "point":
        return m.point;
      case "line":
        return n === 0 ? m.lineStart : m.lineNext;
      case "polygon":
        if (n === 0) return m.polygonStart;
        return n < 3 ? m.polygonNext : m.polygonFinish;
      case "rectangle":
        return n === 0 ? m.rectangleStart : m.rectangleNext;
      case "circle":
        return n === 0 ? m.circleStart : m.circleNext;
      case "select":
        return state.boxSelect ? m.boxSelect : null;
      case "split":
        return n > 0 ? m.splitNext : state.blades > 0 ? m.splitBlades : m.splitStart;
      default:
        return null;
    }
  };
}

/** The default wording (English). Replace it with `format`, or for all the parts at once with <DrawLocaleProvider> */
export const FormatHint: (state: DrawState) => string | null = HintFormatter(DEFAULT_HINT_MESSAGES);

export type DrawHintProps = {
  state: DrawState | null;
  /** Default: the locale of <DrawLocaleProvider> (English without one) */
  format?: (state: DrawState) => string | null;
  className?: string;
};

/** Renders nothing when there is no hint */
export function DrawHint({ state, format, className }: DrawHintProps): ReactElement | null {
  const locale = useContext(DrawLocaleContext);
  const text = state ? (format ?? locale?.formatHint ?? FormatHint)(state) : null;
  if (!text) return null;
  return (
    <div aria-live="polite" className={["rmd-hint", className].filter(Boolean).join(" ")}>
      {text}
    </div>
  );
}
