// Icons of the default toolbar, as inline SVG (no icon dependency). 20 × 20, drawn with currentColor
import type { ReactElement } from "react";

const Svg = (path: string): ReactElement => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path d={path} />
  </svg>
);

/** An arrow pointer (direct selection) */
export const SelectIcon = (): ReactElement => Svg("M5 3.5v12l3.4-3.2 2.3 4.9 2-0.9-2.3-4.9 4.6-0.4z");
export const UndoIcon = (): ReactElement => Svg("M7.5 5.5 4 9l3.5 3.5M4.5 9h7a4 4 0 0 1 0 8H9");
export const RedoIcon = (): ReactElement => Svg("M12.5 5.5 16 9l-3.5 3.5M15.5 9h-7a4 4 0 0 0 0 8H11");
/** A trash can (delete the selected vertices) */
export const DeleteIcon = (): ReactElement => Svg("M4 6h12M8 6V4.5h4V6M5.5 6l.8 10h7.4l.8-10M8.5 9v4.5M11.5 9v4.5");
/** A point */
export const PointIcon = (): ReactElement => Svg("M10 7a3 3 0 1 0 0 6a3 3 0 1 0 0-6z");
/** A line through three points */
export const LineIcon = (): ReactElement => Svg("M3.5 15.5 8 8l4 4 4.5-7.5");
/** A pentagon */
export const PolygonIcon = (): ReactElement => Svg("M10 3.5l6.5 5-2.5 8H6l-2.5-8z");
/** A magnet (snapping) */
export const SnapIcon = (): ReactElement => Svg("M5 4.5v6a5 5 0 0 0 10 0v-6h-3.5v6a1.5 1.5 0 0 1-3 0v-6zM5 7.5h3.5M11.5 7.5H15");
/** Two links of a chain (vertices on the same position move together) */
export const LinkIcon = (): ReactElement => Svg("M8.5 11.5a3 3 0 0 0 4.2 0l2.5-2.5a3 3 0 0 0-4.2-4.2l-.9.9M11.5 8.5a3 3 0 0 0-4.2 0L4.8 11a3 3 0 0 0 4.2 4.2l.9-.9");
/** Two lines whose ends meet at a point, under a small magnet (join on snap) */
export const JoinOnSnapIcon = (): ReactElement => Svg("M3 16.5l5.6-4.4M17 16.5l-5.6-4.4M10 10.3a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3zM7 3v2.3a3 3 0 0 0 6 0V3");
/** Two lines with their ends joined (join lines) */
export const JoinIcon = (): ReactElement =>
  Svg("M3 14.5h3.3M13.7 5.5H17M7.5 13.3a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4zM12.5 4.3a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4zM8.1 13.4l3.8-6.8");
/** Two overlapping squares with one outline (combine polygons) */
export const UnionIcon = (): ReactElement => Svg("M3.5 3.5h8v4h5v9h-8v-4h-5z");
/** A square with a bite out of it, and the square that took it set apart (subtract polygons) */
export const SubtractIcon = (): ReactElement => Svg("M3.5 3.5h8v4h-4v4h-4zM10 10h6.5v6.5H10z");
/** Scissors (cut with blades: `split` mode) */
export const SplitIcon = (): ReactElement => Svg("M5 4a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM5 12a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM6.7 7.1 16.5 14M6.7 12.9 16.5 6");
/** A square in two pieces (cut the first selected shape with the others) */
export const SplitSelectionIcon = (): ReactElement => Svg("M3.5 3.5h5.5l-2 13H3.5zM11 3.5h5.5v13H9z");
/** A check mark (cut with the blades, or keep the pieces picked) */
export const ConfirmIcon = (): ReactElement => Svg("M4 10.5l4 4 8-9");
/** Half a square and a pointer on it (pick the pieces to keep) */
export const SplitPickIcon = (): ReactElement => Svg("M3.5 9.5v-6h13v6M3.5 3.5v13h6M11 11l1.8 6 1.4-2.6 2.6-1.4z");
/** Two arrows going round (keep another set of pieces) */
export const PickCycleIcon = (): ReactElement => Svg("M15.5 8.5a6 6 0 0 0-11-1.5M4.5 4v3h3M4.5 11.5a6 6 0 0 0 11 1.5M15.5 16v-3h-3");
/** A rectangle */
export const RectangleIcon = (): ReactElement => Svg("M3.5 5.5h13v9h-13z");
/** A circle */
export const CircleIcon = (): ReactElement => Svg("M10 3.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z");
/** A dashed rectangle with a pointer at its corner (select with a rectangle) */
export const BoxSelectIcon = (): ReactElement => Svg("M3.5 6v-2.5H6M9 3.5h3M15 3.5h1.5V6M16.5 9v1.5M3.5 9v3M3.5 15v1.5H6M9 16.5h1.5M11.5 11.5l1.8 6 1.4-2.6 2.6-1.4z");
