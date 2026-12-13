import { useContext, useLayoutEffect, useMemo, useRef, type FocusEvent, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import type { Draw, DrawState } from "@kazamap/draw";
import { DrawLocaleContext } from "./context.js";
import { DrawShortcutsFor, type DrawShortcuts } from "./keys.js";
import { DrawToolGroup } from "./DrawToolGroup.js";
import {
  DEFAULT_TOOLBAR_ICONS,
  DEFAULT_TOOLBAR_LABELS,
  DEFAULT_TOOLS,
  DrawDeleteButton,
  DrawJoinButton,
  DrawBoxSelectButton,
  DrawJoinOnSnapButton,
  DrawLinkButton,
  DrawPickCycleButton,
  DrawSplitConfirmButton,
  DrawSplitPickButton,
  DrawSplitSelectionButton,
  DrawSubtractButton,
  DrawUnionButton,
  DrawModeButton,
  DrawRedoButton,
  DrawSeparator,
  DrawSnapButton,
  DrawToolbarContext,
  DrawUndoButton,
  useDrawToolbar,
  type DrawButtonRenderer,
  type DrawTool,
  type DrawToolbarIcons,
  type DrawToolbarLabels,
  type DrawToolbarOrientation,
} from "./parts.js";

// The default toolbar. Built only on the draw's public API and its state (anything it does, a toolbar of your own
// can do the same way). Only buttons that work are shown

export type DrawToolbarProps = {
  draw: Draw | null;
  state: DrawState | null;
  /**
   * The mode buttons to show (default all: DEFAULT_TOOLS): select on its own, the drawing modes as one group, in this
   * order. Undo, redo, delete, the operations (with `split` mode), snap, join on snap and picking are always shown
   */
  tools?: readonly DrawTool[];
  /** Laid over the labels of the <DrawLocaleProvider> above (English without one) */
  labels?: Partial<DrawToolbarLabels>;
  /** Default "vertical" (as MapLibre's own controls) */
  orientation?: DrawToolbarOrientation;
  /** The keys shown in the tooltips (default: the keys the draw handles, written for this platform) */
  shortcuts?: Partial<DrawShortcuts>;
  /** Laid over the default icons (DEFAULT_TOOLBAR_ICONS): any React node, e.g. an icon of your icon library */
  icons?: Partial<DrawToolbarIcons>;
  /**
   * Draws every button of the toolbar your own way (e.g. your design system's icon button): spread `props` onto a
   * <button>. A function, not a component, so an inline one does not remount the buttons on every render
   */
  renderButton?: DrawButtonRenderer;
  className?: string;
  /**
   * The buttons, in place of the default ones: the parts (<DrawModeButton>, <DrawUndoButton>, <DrawSeparator>, …) in
   * any order, and buttons of your own (<DrawButton>, reading the draw with `useDrawToolbar()`)
   */
  children?: ReactNode;
};

/**
 * The default buttons: select and the drawing modes (one group), then undo, redo, delete and the operations on the
 * selection with `split` mode (one group), and the confirm button while it is useful (in `split` mode, and while
 * pieces are picked) with the cycle button while pieces are picked, then selecting with a rectangle, snapping, join on snap and picking the pieces of a split (toggles, so not in a group:
 * their state stays in sight)
 */
export function DefaultToolbarButtons({ tools = DEFAULT_TOOLS }: { tools?: readonly DrawTool[] }): ReactElement {
  const { labels } = useDrawToolbar();
  return (
    <>
      {tools.includes("select") && <DrawModeButton tool="select" />}
      <DrawToolGroup label={labels.drawGroup}>
        {tools
          .filter((tool) => tool !== "select")
          .map((tool) => (
            <DrawModeButton key={tool} tool={tool} />
          ))}
      </DrawToolGroup>
      {tools.length > 0 && <DrawSeparator />}
      <DrawUndoButton />
      <DrawRedoButton />
      <DrawDeleteButton />
      <DrawToolGroup label={labels.operationGroup}>
        <DrawJoinButton />
        <DrawUnionButton />
        <DrawSubtractButton />
        <DrawSplitSelectionButton />
        <DrawModeButton tool="split" />
      </DrawToolGroup>
      <DrawSplitConfirmButton />
      <DrawPickCycleButton />
      <DrawSeparator />
      <DrawBoxSelectButton />
      <DrawSnapButton />
      <DrawLinkButton />
      <DrawJoinOnSnapButton />
      <DrawSplitPickButton />
    </>
  );
}

const NEXT_KEYS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

export function DrawToolbar({ draw, state, tools, labels, orientation = "vertical", shortcuts, icons, renderButton, className, children }: DrawToolbarProps): ReactElement {
  const base = useContext(DrawLocaleContext)?.labels ?? DEFAULT_TOOLBAR_LABELS;
  const context = useMemo(
    () => ({
      draw,
      state,
      labels: { ...base, ...labels },
      shortcuts: { ...DrawShortcutsFor(), ...shortcuts },
      orientation,
      icons: icons ? { ...DEFAULT_TOOLBAR_ICONS, ...icons } : DEFAULT_TOOLBAR_ICONS,
      renderButton,
    }),
    [draw, state, base, labels, shortcuts, orientation, icons, renderButton],
  );
  const el = useRef<HTMLDivElement>(null);
  /** The button that takes the Tab stop (the last one focused) */
  const current = useRef<HTMLButtonElement | null>(null);
  const All = () => [...(el.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  /** The buttons the arrow keys go through: not those of a closed group (hidden) */
  const Buttons = () => All().filter((b) => !b.closest("[hidden]"));
  // One Tab stop for the whole toolbar, arrow keys between the buttons (WAI-ARIA toolbar). After every render, as
  // buttons of your own may come and go
  const Rove = (to: HTMLButtonElement | undefined) => {
    current.current = to ?? null;
    for (const b of All()) b.tabIndex = b === to ? 0 : -1;
  };
  useLayoutEffect(() => {
    const buttons = Buttons();
    Rove(current.current && buttons.includes(current.current) ? current.current : buttons[0]);
  });
  const OnFocus = (e: FocusEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLButtonElement) Rove(e.target);
  };
  const OnKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Buttons();
    if (buttons.length === 0) return;
    const at = buttons.indexOf(e.target as HTMLButtonElement);
    let to: number;
    if (e.key === "Home") to = 0;
    else if (e.key === "End") to = buttons.length - 1;
    else if (e.key in NEXT_KEYS) to = (Math.max(at, 0) + NEXT_KEYS[e.key]! + buttons.length) % buttons.length;
    else return;
    e.preventDefault();
    buttons[to]!.focus();
  };
  return (
    <DrawToolbarContext.Provider value={context}>
      <div
        ref={el}
        role="toolbar"
        aria-label={context.labels.toolbar}
        aria-orientation={orientation}
        className={["rmd-toolbar", `rmd-${orientation}`, className].filter(Boolean).join(" ")}
        onFocus={OnFocus}
        onKeyDown={OnKeyDown}
      >
        {children ?? <DefaultToolbarButtons tools={tools} />}
      </div>
    </DrawToolbarContext.Provider>
  );
}
