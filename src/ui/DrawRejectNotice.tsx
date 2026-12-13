import { useContext, type ReactElement } from "react";
import type { RejectEvent, RejectReason } from "@kazamap/draw";
import { DrawLocaleContext } from "./context.js";

// Why the last input or operation was not accepted, in a few words (the draw never fails silently). Built only on the
// draw's `reject` event

/**
 * The wording of every reason, plus the ones that depend on the action: too few points to finish a drawn shape, and
 * a `base` that was not accepted (`setBase`; the reasons themselves speak of the value). "{type}" is replaced with the
 * geometry type of `type-not-allowed`
 */
export type RejectMessages = Record<RejectReason, string> & {
  drawTooFewPoints: string;
  /** A drawn shape that would be a new shape, with a single shape as the value (`not-single-feature`) */
  drawNotSingleFeature: string;
  /** A split into shapes of their own, with a single shape as the value (`not-single-feature`) */
  splitNotSingleFeature: string;
  /** Pieces kept that would make a type not allowed (`type-not-allowed` while picking) */
  splitTypeNotAllowed: string;
  /** A mode whose shape the allowed types do not take (`setMode`, `type-not-allowed`) */
  modeNotAllowed: string;
  /** A split that polyclip-ts or line-split could not make (`operation-failed`) */
  splitFailed: string;
  /** A split with no piece kept (`empty-result`) */
  splitNothingKept: string;
  baseNotGeojson: string;
  baseUnsupportedGeometry: string;
  baseInvalidCoordinates: string;
};

export const DEFAULT_REJECT_MESSAGES: RejectMessages = {
  "too-few-vertices": "Too few vertices would be left (a line needs 2, a ring 3)",
  "ring-not-closed": "This ring is not closed, so it cannot be edited",
  "no-vertices-selected": "Segments cannot be deleted: select vertices, rings or shapes",
  "not-single-feature": "The value is a single shape: it cannot gain or lose a shape",
  "no-sketch": "Nothing is being drawn",
  "self-intersection": "The shape would cross itself",
  "too-few-lines": "Select two lines or more to join",
  "not-a-line": "Only lines can be joined: deselect the other shapes",
  "too-few-polygons": "Select two polygons or more",
  "not-a-polygon": "Only polygons can be combined or subtracted: deselect the other shapes",
  "empty-result": "Nothing of the shape would be left",
  "degenerate-result": "Rounding would collapse a ring of the result",
  "operation-failed": "The polygons could not be combined (a ring may cross itself)",
  "nothing-to-join": "Nothing to join with here (a line's end joins a line, a polygon a polygon)",
  "not-connected": "The polygons would only touch at a point: they must share an edge or overlap",
  "not-a-line-end": "That is no longer the end of a line",
  "closes-ring": "The line would come back to itself: finish it on the end of another line",
  "type-not-allowed": "That would make a {type}, which this value does not take",
  "not-splittable": "Only lines and polygons can be cut: deselect the points",
  "no-blade": "Nothing to cut with: draw a blade, or select a shape to cut with after the one to cut",
  "invalid-blade": "A blade needs two points or more",
  "blade-crosses-itself": "A blade crosses itself",
  "blade-end-enclosed": "A blade ends inside a polygon: draw it across, past the edge",
  "not-crossed": "The blades cross nothing to cut",
  cancelled: "Nothing was cut",
  "value-changed": "The shapes changed meanwhile: nothing was cut",
  "nothing-selected": "Nothing is selected",
  busy: "Finish the drag, or wait for the operation to be done",
  destroyed: "The draw has been removed",
  "unknown-feature": "The selection does not match the shapes",
  "invalid-path": "The selection does not match the shapes",
  "invalid-number": "Not a valid position",
  "not-geojson": "The value is not GeoJSON",
  "unsupported-geometry": "The value has a geometry that cannot be edited",
  "invalid-coordinates": "The value has invalid coordinates",
  "missing-id": "A feature of the value has no id",
  "duplicate-id": "Features of the value share an id",
  drawTooFewPoints: "Too few points to finish (a line needs 2, a polygon 3, a rectangle some area)",
  drawNotSingleFeature: "The value is a single shape: draw inside it (a hole, or a part of a Multi*), not beside it",
  splitNotSingleFeature: "The value is a single shape: the pieces cannot be shapes of their own. Keep them as parts, or choose what to keep",
  splitTypeNotAllowed: "The pieces kept would make a {type}, which this value does not take: keep fewer",
  modeNotAllowed: "This value does not take that kind of shape",
  splitFailed: "The shapes could not be cut (a ring may cross itself)",
  splitNothingKept: "Keep one piece or more",
  baseNotGeojson: "The base shapes are not GeoJSON",
  baseUnsupportedGeometry: "The base shapes have an unknown geometry type",
  baseInvalidCoordinates: "The base shapes have invalid coordinates",
};

/** The reasons `setBase` can give, and their wording */
const BASE_MESSAGES: Partial<Record<RejectReason, keyof RejectMessages>> = {
  "not-geojson": "baseNotGeojson",
  "unsupported-geometry": "baseUnsupportedGeometry",
  "invalid-coordinates": "baseInvalidCoordinates",
};

/** A `format` from a table of wordings (a reason the table does not know is shown as it is) */
export function RejectFormatter(messages: RejectMessages): (e: RejectEvent) => string {
  return (e) => {
    if ((e.action === "draw" || e.action === "extendLine") && e.reason === "too-few-vertices") return messages.drawTooFewPoints;
    if (e.action === "draw" && e.reason === "not-single-feature") return messages.drawNotSingleFeature;
    if (e.action === "split" && e.reason === "not-single-feature") return messages.splitNotSingleFeature;
    if (e.action === "setMode" && e.reason === "type-not-allowed") return messages.modeNotAllowed;
    if (e.reason === "type-not-allowed") {
      const type = String((e.detail as { type?: unknown } | undefined)?.type ?? "?");
      return (e.action === "split" ? messages.splitTypeNotAllowed : messages["type-not-allowed"]).replaceAll("{type}", type);
    }
    if (e.action === "split" && e.reason === "operation-failed") return messages.splitFailed;
    if (e.action === "split" && e.reason === "empty-result") return messages.splitNothingKept;
    const base = e.action === "setBase" ? BASE_MESSAGES[e.reason] : undefined;
    return (base && messages[base]) ?? messages[e.reason] ?? e.reason;
  };
}

/** The default wording (English). Replace it with `format`, or for all the parts at once with <DrawLocaleProvider> */
export const FormatReject: (e: RejectEvent) => string = RejectFormatter(DEFAULT_REJECT_MESSAGES);

export type DrawRejectNoticeProps = {
  /** The reject to show; null shows nothing */
  reject: RejectEvent | null;
  /** Default: the locale of <DrawLocaleProvider> (English without one) */
  format?: (e: RejectEvent) => string;
  className?: string;
};

export function DrawRejectNotice({ reject, format, className }: DrawRejectNoticeProps): ReactElement | null {
  const locale = useContext(DrawLocaleContext);
  if (!reject) return null;
  return (
    <div role="alert" className={["rmd-reject", className].filter(Boolean).join(" ")}>
      {(format ?? locale?.formatReject ?? FormatReject)(reject)}
    </div>
  );
}
