import { createContext, useContext, useRef, type ButtonHTMLAttributes, type MouseEvent, type ReactElement, type ReactNode } from "react";
import type { Draw, DrawingMode, DrawSplitAs, DrawState } from "@kazamap/draw";
import {
  BoxSelectIcon,
  CircleIcon,
  ConfirmIcon,
  DeleteIcon,
  JoinIcon,
  JoinOnSnapIcon,
  LinkIcon,
  LineIcon,
  PickCycleIcon,
  PointIcon,
  PolygonIcon,
  RectangleIcon,
  RedoIcon,
  SelectIcon,
  SnapIcon,
  SplitIcon,
  SplitPickIcon,
  SplitSelectionIcon,
  SubtractIcon,
  UndoIcon,
  UnionIcon,
} from "./icons.js";
import { AriaShortcuts, FormatShortcut, WithShortcut, type DrawShortcut, type DrawShortcuts } from "./keys.js";

// The parts of the toolbar, for arranging them differently or adding buttons of your own inside <DrawToolbar>.
// The draw's parts read the draw, its state and the labels from the toolbar around them (a context); <DrawButton> and
// <DrawSeparator> need nothing and work anywhere. All of them use only the draw's public API and its state

/** A mode button of the toolbar */
export type DrawTool = "select" | DrawingMode;

/** All mode buttons, in their default order (`split` is with the operations in the default toolbar) */
export const DEFAULT_TOOLS: readonly DrawTool[] = ["select", "point", "line", "polygon", "rectangle", "circle"];

export type DrawToolbarLabels = {
  toolbar: string;
  select: string;
  point: string;
  line: string;
  polygon: string;
  rectangle: string;
  circle: string;
  undo: string;
  redo: string;
  delete: string;
  join: string;
  union: string;
  subtract: string;
  /** `split` mode: draw blades to cut with */
  split: string;
  /** Cut the first selected shape with the other selected ones */
  splitSelection: string;
  /** Cut with the blades drawn (`split` mode) */
  splitConfirm: string;
  /** Keep the pieces picked */
  pickConfirm: string;
  /** Pick the pieces to keep when cutting (`splitAs: "pick"`) */
  splitPick: string;
  /** Keep the next set of pieces while picking (Tab) */
  pickCycle: string;
  /** The group of the drawing modes (its triangle opens it) */
  drawGroup: string;
  /** The group of the operations on the selection (join, union, subtract, split) */
  operationGroup: string;
  snap: string;
  /** Added to the snap button's tooltip after the Alt key ("⌥ held: …") */
  snapHold: string;
  joinOnSnap: string;
  /** Added to the join-on-snap button's tooltip after the Shift key ("⇧ on release: …") */
  joinOnSnapHold: string;
  /** Moving vertices on the same position together (`linked`) */
  link: string;
  boxSelect: string;
  /** Added to the box-select button's tooltip after the Shift key ("⇧ + drag: …") */
  boxSelectHold: string;
};

export const DEFAULT_TOOLBAR_LABELS: DrawToolbarLabels = {
  toolbar: "Drawing tools",
  select: "Select and edit",
  point: "Draw points",
  line: "Draw a line",
  polygon: "Draw a polygon",
  rectangle: "Draw a rectangle",
  circle: "Draw a circle",
  undo: "Undo",
  redo: "Redo",
  delete: "Delete the selection",
  join: "Join the selected lines",
  union: "Combine the selected polygons",
  subtract: "Subtract the others from the first selected polygon",
  split: "Cut with lines (draw blades)",
  splitSelection: "Cut the first selected shape with the others",
  splitConfirm: "Cut with the blades",
  pickConfirm: "Keep the pieces picked",
  splitPick: "Choose the pieces to keep when cutting",
  pickCycle: "Keep another set of pieces",
  drawGroup: "Choose a shape to draw",
  operationGroup: "Choose an operation",
  snap: "Snap to shapes",
  snapHold: "held: no snapping",
  joinOnSnap: "Join what snaps together",
  joinOnSnapHold: "held on release: join this once",
  link: "Move shared vertices together",
  boxSelect: "Select by dragging a rectangle",
  boxSelectHold: "+ drag: this once",
};

export type DrawToolbarOrientation = "vertical" | "horizontal";

/** The buttons of the toolbar that have an icon of their own (the mode buttons, undo, redo, delete, the operations and snap) */
export type DrawToolbarIcons = Record<
  DrawTool | "undo" | "redo" | "delete" | "join" | "union" | "subtract" | "splitSelection" | "confirm" | "pickCycle" | "splitPick" | "snap" | "link" | "joinOnSnap" | "boxSelect",
  ReactNode
>;

/** The icons of the default toolbar (inline SVG, 20 × 20, drawn with currentColor) */
export const DEFAULT_TOOLBAR_ICONS: DrawToolbarIcons = {
  select: <SelectIcon />,
  point: <PointIcon />,
  line: <LineIcon />,
  polygon: <PolygonIcon />,
  rectangle: <RectangleIcon />,
  circle: <CircleIcon />,
  undo: <UndoIcon />,
  redo: <RedoIcon />,
  delete: <DeleteIcon />,
  join: <JoinIcon />,
  union: <UnionIcon />,
  subtract: <SubtractIcon />,
  split: <SplitIcon />,
  splitSelection: <SplitSelectionIcon />,
  confirm: <ConfirmIcon />,
  pickCycle: <PickCycleIcon />,
  splitPick: <SplitPickIcon />,
  snap: <SnapIcon />,
  link: <LinkIcon />,
  joinOnSnap: <JoinOnSnapIcon />,
  boxSelect: <BoxSelectIcon />,
};

/** What a toolbar button is made of, for drawing it your own way (`renderButton`) */
export type DrawButtonRenderProps = {
  /**
   * Spread these onto the <button> you render: the type, the class, the tooltip, the ARIA attributes, the click (it
   * does nothing while unavailable) and the rest given to the button
   */
  props: ButtonHTMLAttributes<HTMLButtonElement>;
  icon: ReactNode;
  label: string;
  /** A toggle that is on (true) or off (false); undefined for a plain button */
  pressed: boolean | undefined;
  /** Unavailable (shown with aria-disabled; keep the button focusable) */
  disabled: boolean;
};

/**
 * Draws a toolbar button in place of the default <button>. It must render a <button> (the toolbar moves the focus
 * between its buttons with the arrow keys)
 */
export type DrawButtonRenderer = (button: DrawButtonRenderProps) => ReactElement;

export type DrawToolbarContextValue = {
  draw: Draw | null;
  state: DrawState | null;
  labels: DrawToolbarLabels;
  shortcuts: DrawShortcuts;
  orientation: DrawToolbarOrientation;
  icons: DrawToolbarIcons;
  renderButton?: DrawButtonRenderer;
};

export const DrawToolbarContext = createContext<DrawToolbarContextValue | null>(null);

/** The draw, its state and the labels of the toolbar around (for buttons of your own inside <DrawToolbar>) */
export function useDrawToolbar(): DrawToolbarContextValue {
  const c = useContext(DrawToolbarContext);
  if (!c) throw new Error("react-maplibre-draw: the toolbar parts go inside <DrawToolbar>");
  return c;
}

/** A draw to act on: alive, and not working an operation out (`state.busy`: every button is unavailable meanwhile) */
const Alive = (c: DrawToolbarContextValue): c is DrawToolbarContextValue & { draw: Draw; state: DrawState } =>
  c.draw !== null && c.state !== null && !c.draw.destroyed && !c.state.busy;

/**
 * Alive, and no pieces of a split being picked (`state.picking`: only the mode buttons, which stop picking, and the
 * confirm button are available meanwhile). The buttons of a `can*` flag need only that flag: it is false meanwhile
 */
const Ready = (c: DrawToolbarContextValue): c is DrawToolbarContextValue & { draw: Draw; state: DrawState } => Alive(c) && c.state.picking === null;

export type DrawButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "title"> & {
  /** The accessible name, also the tooltip (with the key hint) */
  label: string;
  icon: ReactNode;
  /** The keys that do the same, shown in the tooltip and given as `aria-keyshortcuts` */
  shortcuts?: readonly DrawShortcut[];
  /** A toggle (`aria-pressed`); leave it out for a plain button */
  pressed?: boolean;
  /** The tooltip in place of the label and its key hint */
  tooltip?: string;
};

/**
 * A toolbar button. `disabled` is shown with `aria-disabled` (not the native attribute), so the button keeps its
 * focus and its place in the arrow-key order when it becomes unavailable (WAI-ARIA toolbar); clicks do nothing then.
 * Inside a toolbar given `renderButton`, that draws it
 */
export function DrawButton({ label, icon, shortcuts, pressed, tooltip, disabled, onClick, className, ...rest }: DrawButtonProps): ReactElement {
  const render = useContext(DrawToolbarContext)?.renderButton;
  const props: ButtonHTMLAttributes<HTMLButtonElement> = {
    type: "button",
    ...rest,
    className: ["rmd-button", className].filter(Boolean).join(" "),
    title: tooltip ?? WithShortcut(label, shortcuts),
    "aria-label": label,
    "aria-keyshortcuts": shortcuts?.length ? AriaShortcuts(shortcuts) : undefined,
    "aria-pressed": pressed,
    "aria-disabled": disabled || undefined,
    onClick: (e: MouseEvent<HTMLButtonElement>) => {
      if (!disabled) onClick?.(e);
    },
  };
  return render ? render({ props, icon, label, pressed, disabled: disabled ?? false }) : <button {...props}>{icon}</button>;
}

/** A line between groups of buttons (across the toolbar) */
export function DrawSeparator({ className }: { className?: string }): ReactElement {
  const orientation = useContext(DrawToolbarContext)?.orientation ?? "vertical";
  // A separator runs across the toolbar: horizontal in a vertical toolbar
  return <div role="separator" aria-orientation={orientation === "vertical" ? "horizontal" : "vertical"} className={["rmd-separator", className].filter(Boolean).join(" ")} />;
}

/** The props of the toolbar's parts: each replaces what the toolbar would give */
export type DrawPartProps = { label?: string; icon?: ReactNode; className?: string };

/** Each part has a class of its own (`rmd-button-undo`, …), for styling one button with CSS (as MapLibre's controls) */
const PartClass = (name: keyof DrawToolbarIcons, className: string | undefined): string => [`rmd-button-${name}`, className].filter(Boolean).join(" ");

/**
 * A mode button. Pressing the current mode again turns it off (`static`: the map behaves as without the draw).
 * Unavailable when the allowed geometry types take no shape of it (`state.modes`)
 */
export function DrawModeButton({ tool, label, icon, className }: DrawPartProps & { tool: DrawTool }): ReactElement {
  const c = useDrawToolbar();
  const pressed = c.state?.mode === tool;
  return (
    <DrawButton
      label={label ?? c.labels[tool]}
      icon={icon ?? c.icons[tool]}
      className={PartClass(tool, className)}
      pressed={pressed}
      disabled={!Alive(c) || !c.state.modes.includes(tool)}
      onClick={() => c.draw?.setMode(pressed ? "static" : tool)}
    />
  );
}

export function DrawUndoButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.undo}
      icon={icon ?? c.icons.undo}
      className={PartClass("undo", className)}
      shortcuts={c.shortcuts.undo}
      disabled={!Alive(c) || !c.state.canUndo}
      onClick={() => c.draw?.undo()}
    />
  );
}

export function DrawRedoButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.redo}
      icon={icon ?? c.icons.redo}
      className={PartClass("redo", className)}
      shortcuts={c.shortcuts.redo}
      disabled={!Alive(c) || !c.state.canRedo}
      onClick={() => c.draw?.redo()}
    />
  );
}

/** Deletes the selection (`deleteSelection`): shapes, parts, rings, or else vertices */
export function DrawDeleteButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.delete}
      icon={icon ?? c.icons.delete}
      className={PartClass("delete", className)}
      shortcuts={c.shortcuts.delete}
      disabled={!Alive(c) || !c.state.canDelete}
      onClick={() => c.draw?.deleteSelection()}
    />
  );
}

/** Joins the selected lines into one (`joinLines`); available while two lines or more are selected (`state.canJoin`) */
export function DrawJoinButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.join}
      icon={icon ?? c.icons.join}
      className={PartClass("join", className)}
      disabled={!Alive(c) || !c.state.canJoin}
      onClick={() => void c.draw?.joinLines()}
    />
  );
}

/** Combines the selected polygons into one (`unionPolygons`); available while two polygons or more are selected (`state.canUnion`) */
export function DrawUnionButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.union}
      icon={icon ?? c.icons.union}
      className={PartClass("union", className)}
      disabled={!Alive(c) || !c.state.canUnion}
      onClick={() => void c.draw?.unionPolygons()}
    />
  );
}

/** Subtracts the other selected polygons from the first selected one (`subtractPolygons`; `state.canSubtract`) */
export function DrawSubtractButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.subtract}
      icon={icon ?? c.icons.subtract}
      className={PartClass("subtract", className)}
      disabled={!Alive(c) || !c.state.canSubtract}
      onClick={() => void c.draw?.subtractPolygons()}
    />
  );
}

/** Cuts the first selected shape with the other selected ones (`splitSelection`; `state.canSplit`) */
export function DrawSplitSelectionButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.splitSelection}
      icon={icon ?? c.icons.splitSelection}
      className={PartClass("splitSelection", className)}
      disabled={!Alive(c) || !c.state.canSplit}
      onClick={() => void c.draw?.splitSelection()}
    />
  );
}

/**
 * While pieces are picked, keeps the ones picked (`confirmPick`; unavailable while they cannot be kept:
 * `state.picking.refused`); in `split` mode, cuts with the blades drawn (`splitWithBlades`; available once there is
 * one: `state.blades`). Elsewhere it renders nothing
 */
export function DrawSplitConfirmButton({ label, icon, className }: DrawPartProps): ReactElement | null {
  const c = useDrawToolbar();
  const picking = c.state?.picking != null;
  if (!picking && c.state?.mode !== "split") return null;
  return (
    <DrawButton
      label={label ?? (picking ? c.labels.pickConfirm : c.labels.splitConfirm)}
      icon={icon ?? c.icons.confirm}
      className={PartClass("confirm", className)}
      shortcuts={c.shortcuts.confirm}
      disabled={!Alive(c) || c.state.splitChoice !== null || (picking ? c.state.picking!.refused !== null : c.state.blades === 0 && c.state.sketchPoints === 0)}
      onClick={() => (picking ? c.draw?.confirmPick() : void c.draw?.splitWithBlades())}
    />
  );
}

/** While pieces are picked, keeps the next set of them (`cyclePick`, as Tab does). Elsewhere it renders nothing */
export function DrawPickCycleButton({ label, icon, className }: DrawPartProps): ReactElement | null {
  const c = useDrawToolbar();
  if (c.state?.picking == null) return null;
  return (
    <DrawButton
      label={label ?? c.labels.pickCycle}
      icon={icon ?? c.icons.pickCycle}
      className={PartClass("pickCycle", className)}
      shortcuts={c.shortcuts.cycle}
      disabled={!Alive(c)}
      onClick={() => c.draw?.cyclePick()}
    />
  );
}

/**
 * Turns picking the pieces on and off (`setSplitAs("pick")`; `state.splitAs`). Turned off, it goes back to how it was
 * before (`ask` when it started as `pick`)
 */
export function DrawSplitPickButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  const pressed = c.state?.splitAs === "pick";
  const before = useRef<DrawSplitAs>("ask");
  if (c.state && c.state.splitAs !== "pick") before.current = c.state.splitAs;
  return (
    <DrawButton
      label={label ?? c.labels.splitPick}
      icon={icon ?? c.icons.splitPick}
      className={PartClass("splitPick", className)}
      pressed={pressed}
      disabled={!Ready(c)}
      onClick={() => c.draw?.setSplitAs(pressed ? before.current : "pick")}
    />
  );
}

/** Turns snapping on and off (`setSnapping`; `state.snapping`). The tooltip tells that holding Alt turns it off for the moment */
export function DrawSnapButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  const name = label ?? c.labels.snap;
  return (
    <DrawButton
      label={name}
      icon={icon ?? c.icons.snap}
      className={PartClass("snap", className)}
      tooltip={`${name} (${FormatShortcut(["Alt"])} ${c.labels.snapHold})`}
      pressed={c.state?.snapping ?? false}
      disabled={!Ready(c)}
      onClick={() => c.draw?.setSnapping(!c.state?.snapping)}
    />
  );
}

/**
 * Turns moving vertices on the same position together on and off (`setLinked`; `state.linked`): dragging a vertex
 * that neighbouring shapes share moves theirs too. Off, a vertex moves alone
 */
export function DrawLinkButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  return (
    <DrawButton
      label={label ?? c.labels.link}
      icon={icon ?? c.icons.link}
      className={PartClass("link", className)}
      pressed={c.state?.linked ?? false}
      disabled={!Ready(c)}
      onClick={() => c.draw?.setLinked(!c.state?.linked)}
    />
  );
}

/**
 * Turns join on snap on and off (`setJoinOnSnap`; `state.joinOnSnap`): what is dragged onto a shape joins with it on
 * release, and a line started on a line's end draws it on. The tooltip tells that Shift held on release does it once
 */
export function DrawJoinOnSnapButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  const name = label ?? c.labels.joinOnSnap;
  return (
    <DrawButton
      label={name}
      icon={icon ?? c.icons.joinOnSnap}
      className={PartClass("joinOnSnap", className)}
      tooltip={`${name} (${FormatShortcut(["Shift"])} ${c.labels.joinOnSnapHold})`}
      pressed={c.state?.joinOnSnap ?? false}
      disabled={!Ready(c)}
      onClick={() => c.draw?.setJoinOnSnap(!c.state?.joinOnSnap)}
    />
  );
}

/**
 * Turns selecting with a rectangle without Shift on and off (`setBoxSelect`; `state.boxSelect`): in `select` mode, a
 * drag that would pan the map selects what is inside the rectangle (the vertices, or the shapes with `editShapes` off). The tooltip tells that Shift + drag does it once
 */
export function DrawBoxSelectButton({ label, icon, className }: DrawPartProps): ReactElement {
  const c = useDrawToolbar();
  const name = label ?? c.labels.boxSelect;
  return (
    <DrawButton
      label={name}
      icon={icon ?? c.icons.boxSelect}
      className={PartClass("boxSelect", className)}
      tooltip={`${name} (${FormatShortcut(["Shift"])} ${c.labels.boxSelectHold})`}
      pressed={c.state?.boxSelect ?? false}
      disabled={!Ready(c)}
      onClick={() => c.draw?.setBoxSelect(!c.state?.boxSelect)}
    />
  );
}
