import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ControlPosition, IControl, Map as MapLibreMap } from "maplibre-gl";
import type { DrawState, FinishEvent, GeoJsonInput, RejectEvent, SelectionSummary } from "@kazamap/draw";
import { useMapLibreDraw, type UseMapLibreDraw, type UseMapLibreDrawOptions } from "../hooks/index.js";
import { DrawRejectNotice } from "./DrawRejectNotice.js";
import { DrawSelectionStatus } from "./DrawSelectionStatus.js";
import { DrawHint } from "./DrawHint.js";
import { DrawSplitChoice } from "./DrawSplitChoice.js";
import { DrawToolbar } from "./DrawToolbar.js";
import { useDrawLocale, type DrawLocale } from "./locales.js";
import type { DrawButtonRenderer, DrawTool, DrawToolbarIcons, DrawToolbarLabels, DrawToolbarOrientation } from "./parts.js";

/** "auto" follows the system (`prefers-color-scheme`) */
export type DrawTheme = "light" | "dark" | "auto";

export type MapLibreDrawProps = UseMapLibreDrawOptions & {
  map: MapLibreMap | null | undefined;
  /** Called with `finish.after` once per operation. Controlled: pass it back as `value` */
  onChange?: (value: GeoJsonInput, e: FinishEvent) => void;
  /** Where the toolbar goes, as a MapLibre control (default "top-left") */
  position?: ControlPosition;
  /** Default "vertical" (as MapLibre's own controls) */
  orientation?: DrawToolbarOrientation;
  /** The colours (default "light", as MapLibre's own controls). Fine-tune them with the CSS variables of style.css */
  theme?: DrawTheme;
  /**
   * All the wording (default: the locale of the <DrawLocaleProvider> above, English without one; DRAW_LOCALE_JA for
   * Japanese, CreateDrawLocale(messages) for wording as data). `labels` and `format*` replace parts of it
   */
  locale?: DrawLocale;
  /** The mode buttons of the toolbar, in this order (default all: select, point, line, polygon, rectangle) */
  tools?: readonly DrawTool[];
  labels?: Partial<DrawToolbarLabels>;
  /** Laid over the toolbar's default icons (see DrawToolbarProps.icons) */
  icons?: Partial<DrawToolbarIcons>;
  /** Draws the toolbar's buttons your own way (see DrawToolbarProps.renderButton) */
  renderButton?: DrawButtonRenderer;
  /** The wording of what to do next while drawing, shown beside the toolbar (return null for none) */
  formatHint?: (state: DrawState) => string | null;
  /** The wording of what is selected, shown beside the toolbar ("1 shape · 2 vertices") */
  formatSelection?: (summary: SelectionSummary) => string;
  /** The wording of why something was not accepted, shown beside the toolbar for a few seconds */
  formatReject?: (e: RejectEvent) => string;
  /** The toolbar's buttons in place of the default ones (see DrawToolbarProps.children) */
  children?: ReactNode;
  /** Called whenever the draw is (re)created or goes away, for using its API beside the toolbar */
  onDraw?: (draw: UseMapLibreDraw["draw"]) => void;
};

/** How long the reason of a reject stays under the toolbar */
const REJECT_MS = 4000;

/**
 * The draw with the default toolbar: `useMapLibreDraw` plus `<DrawToolbar>`, and beside it `<DrawSelectionStatus>`,
 * `<DrawHint>`, `<DrawSplitChoice>` and `<DrawRejectNotice>`, in a MapLibre control.
 * Renders nothing in place (the toolbar is put into the map's control corner)
 */
export function MapLibreDraw({
  map,
  onChange,
  onFinish,
  onReject,
  position = "top-left",
  orientation = "vertical",
  theme = "light",
  locale: localeProp,
  tools,
  labels,
  icons,
  renderButton,
  formatHint,
  formatSelection,
  formatReject,
  onDraw,
  children,
  ...options
}: MapLibreDrawProps): ReactElement | null {
  const contextLocale = useDrawLocale();
  const locale = localeProp ?? contextLocale;
  const [reject, setReject] = useState<RejectEvent | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const { draw, state } = useMapLibreDraw(map, {
    ...options,
    onFinish: (e) => {
      onFinish?.(e);
      onChange?.(e.after, e);
      setReject(null);
    },
    onReject: (e) => {
      onReject?.(e);
      setReject(e);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setReject(null), REJECT_MS);
    },
  });
  const container = useControlContainer(map, position, `rmd-control rmd-${orientation} rmd-theme-${theme}`);
  useEffect(() => onDraw?.(draw), [draw]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the draw changes
  return container
    ? createPortal(
        <>
          <DrawToolbar
            draw={draw}
            state={state}
            tools={tools}
            labels={labels ? { ...locale.labels, ...labels } : locale.labels}
            orientation={orientation}
            icons={icons}
            renderButton={renderButton}
          >
            {children}
          </DrawToolbar>
          <div className="rmd-aside">
            <DrawSelectionStatus state={state} format={formatSelection ?? locale.formatSelection} />
            <DrawHint state={state} format={formatHint ?? locale.formatHint} />
            <DrawSplitChoice draw={draw} state={state} messages={locale.splitChoice} formatReject={formatReject ?? locale.formatReject} />
            <DrawRejectNotice reject={reject} format={formatReject ?? locale.formatReject} />
          </div>
        </>,
        container,
      )
    : null;
}

/** A MapLibre control (IControl) whose element the toolbar is rendered into */
function useControlContainer(map: MapLibreMap | null | undefined, position: ControlPosition, className: string): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const classes = `maplibregl-ctrl maplibregl-ctrl-group ${className}`;
  const latest = useRef(classes);
  latest.current = classes;
  useEffect(() => {
    if (el) el.className = classes;
  }, [el, classes]);
  useEffect(() => {
    if (!map) return;
    const div = document.createElement("div");
    div.className = latest.current;
    const control: IControl = { onAdd: () => div, onRemove: () => div.remove() };
    map.addControl(control, position);
    setEl(div);
    return () => {
      if (!map._removed) map.removeControl(control);
      setEl(null);
    };
  }, [map, position]);
  return el;
}
