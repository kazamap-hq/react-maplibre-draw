import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { CreateDraw, type ChangeEvent, type Draw, type DrawOptions, type DrawState, type FinishEvent, type GeoJsonInput, type RejectEvent } from "@kazamap/draw";

export type UseMapLibreDrawOptions = Omit<DrawOptions, "value"> & {
  /**
   * The shapes shown under the editable ones and not edited (see `DrawOptions.base`). Passed to `draw.setBase` whenever
   * it is another object: keep the same one while it does not change (state, a constant or useMemo), as a new object
   * is indexed for snapping again. One that is not GeoJSON reaches `onReject` (it does not throw)
   */
  base?: GeoJsonInput | null;
  /**
   * Controlled value: the shapes are what this is. Every change of it is passed to `draw.setValue` (passing back
   * `finish.after` is a no-op, so the round trip is cheap). After each operation, a `value` that was not changed to
   * `finish.after` refuses it: the draw goes back to `value` (and the operation leaves the history). So store
   * `e.after` in `onFinish` (in the same handler, not later). Leave it out to let the draw hold the value (uncontrolled)
   */
  value?: GeoJsonInput;
  /**
   * Controlled: keep the undo history when `value` changes to something the draw did not hand out (see
   * `SetValueOptions`). Default false: such a value clears the history (ask with `beforeClearHistory`)
   */
  keepHistory?: boolean;
  /**
   * Uncontrolled: the initial value, read once when the draw is first created. Later changes of it are ignored. When
   * the draw is recreated (`map`, `idPrefix` or `precision` changed), it starts from the previous draw's value
   */
  defaultValue?: GeoJsonInput;
  /** Once per operation. Controlled: store `e.after` and pass it back as `value` */
  onFinish?: (e: FinishEvent) => void;
  /** While an operation is in progress (at most once per animation frame) */
  onLiveChange?: (e: ChangeEvent) => void;
  /** An input or operation that was not accepted (including a `value` that `setValue` refused) */
  onReject?: (e: RejectEvent) => void;
};

export type UseMapLibreDraw = {
  /** null until the map is given (and between a map change and the new draw, and while the map given has been removed) */
  draw: Draw | null;
  /** The draw's state; null while there is no draw */
  state: DrawState | null;
};

/**
 * The headless React binding: creates a draw for the map and keeps it in step with the options. No UI.
 * The draw is recreated only when `map`, `idPrefix` or `precision` change (they shape the layers and the value);
 * `snap` is applied whenever it is another array: keep the same one between renders (a constant, or useMemo), as a
 * new SelfSnap() starts its index again.
 * `historyLimit` is read when it is created, `beforeClearHistory`, `beforeSplit` and `createId` when they are needed (the latest ones), and the other options are applied with the draw's setters. Safe under StrictMode (the draw is destroyed on cleanup).
 * A map that has been removed (`map.remove()`) is taken as null.
 * With react-map-gl, pass `useMap().current?.getMap()`
 */
export function useMapLibreDraw(map: MapLibreMap | null | undefined, options: UseMapLibreDrawOptions = {}): UseMapLibreDraw {
  const latest = useRef(options);
  latest.current = options;
  const [draw, setDraw] = useState<Draw | null>(null);
  /** The value of the draw that was destroyed, for the one that replaces it */
  const held = useRef<GeoJsonInput | undefined>(undefined);
  /** Counts the operations, so the controlled `value` is checked against the draw after each (even when it did not change) */
  const [finishes, setFinishes] = useState(0);
  const {
    idPrefix,
    precision,
    value,
    base,
    styles,
    hitTolerance,
    mode,
    keyboard,
    snap,
    snapping,
    selfIntersection,
    joinOnSnap,
    boxSelect,
    linked,
    editShapes,
    circleSteps,
    splitAs,
    geometryTypes,
  } = options;

  useEffect(() => {
    // A map already removed is taken as no map: a render can still hold it after map.remove() (an unmount on its way,
    // a hot reload that runs the effects again), and the draw that replaces it comes with the next map
    if (!map || map._removed) return;
    const o = latest.current;
    const d = CreateDraw(map, {
      idPrefix: o.idPrefix,
      precision: o.precision,
      hitTolerance: o.hitTolerance,
      styles: o.styles,
      mode: o.mode,
      keyboard: o.keyboard,
      snap: o.snap,
      snapping: o.snapping,
      selfIntersection: o.selfIntersection,
      joinOnSnap: o.joinOnSnap,
      boxSelect: o.boxSelect,
      linked: o.linked,
      editShapes: o.editShapes,
      circleSteps: o.circleSteps,
      splitAs: o.splitAs,
      geometryTypes: o.geometryTypes,
      historyLimit: o.historyLimit,
      beforeClearHistory: (e) => latest.current.beforeClearHistory?.(e),
      beforeSplit: (e) => latest.current.beforeSplit?.(e),
      // Read when a shape is drawn, so a new function each render is fine
      createId: (g) => (latest.current.createId ?? (() => crypto.randomUUID()))(g),
    });
    d.on("finish", (e) => {
      latest.current.onFinish?.(e);
      if (latest.current.value !== undefined) setFinishes((n) => n + 1);
    });
    d.on("change", (e) => latest.current.onLiveChange?.(e));
    d.on("reject", (e) => latest.current.onReject?.(e));
    // Set after subscribing, so a value that is not accepted reaches onReject instead of throwing
    const initial = o.value ?? held.current ?? o.defaultValue;
    if (initial !== undefined) d.setValue(initial);
    setDraw(d);
    return () => {
      held.current = d.getValue(); // uncontrolled: the next draw goes on from here, not from defaultValue
      d.destroy();
      setDraw(null);
    };
  }, [map, idPrefix, precision]);

  useEffect(() => {
    // The same object as the draw's: nothing. `finish.before` (not passed back): the operation is refused
    if (draw && !draw.destroyed && value !== undefined) draw.setValue(value, { keepHistory: latest.current.keepHistory });
  }, [draw, value, finishes]);
  useEffect(() => {
    // After subscribing (the draw is created without it), so a base that is not accepted reaches onReject
    if (draw && !draw.destroyed) draw.setBase(base ?? null);
  }, [draw, base]);
  useEffect(() => {
    if (draw && !draw.destroyed && styles) draw.setStyles(styles);
  }, [draw, styles]);
  useEffect(() => {
    if (draw && !draw.destroyed && hitTolerance !== undefined) draw.setHitTolerance(hitTolerance);
  }, [draw, hitTolerance]);
  useEffect(() => {
    if (draw && !draw.destroyed && mode !== undefined) draw.setMode(mode);
  }, [draw, mode]);
  useEffect(() => {
    if (draw && !draw.destroyed && keyboard !== undefined) draw.setKeyboard(keyboard);
  }, [draw, keyboard]);
  useEffect(() => {
    if (draw && !draw.destroyed && snapping !== undefined) draw.setSnapping(snapping);
  }, [draw, snapping]);
  useEffect(() => {
    if (draw && !draw.destroyed && snap) draw.setSnap(snap);
  }, [draw, snap]);
  useEffect(() => {
    if (draw && !draw.destroyed && selfIntersection !== undefined) draw.setSelfIntersection(selfIntersection);
  }, [draw, selfIntersection]);
  useEffect(() => {
    if (draw && !draw.destroyed && joinOnSnap !== undefined) draw.setJoinOnSnap(joinOnSnap);
  }, [draw, joinOnSnap]);
  useEffect(() => {
    if (draw && !draw.destroyed && boxSelect !== undefined) draw.setBoxSelect(boxSelect);
  }, [draw, boxSelect]);
  useEffect(() => {
    if (draw && !draw.destroyed && linked !== undefined) draw.setLinked(linked);
  }, [draw, linked]);
  useEffect(() => {
    if (draw && !draw.destroyed && editShapes !== undefined) draw.setEditShapes(editShapes);
  }, [draw, editShapes]);
  useEffect(() => {
    if (draw && !draw.destroyed && circleSteps !== undefined) draw.setCircleSteps(circleSteps);
  }, [draw, circleSteps]);
  useEffect(() => {
    if (draw && !draw.destroyed && splitAs !== undefined) draw.setSplitAs(splitAs);
  }, [draw, splitAs]);
  useEffect(() => {
    // Compared by content in the draw: a new array of the same types each render does nothing
    if (draw && !draw.destroyed && geometryTypes !== undefined) draw.setGeometryTypes(geometryTypes);
  }, [draw, geometryTypes]);

  const subscribe = useCallback((onStoreChange: () => void) => (draw ? draw.on("state", onStoreChange) : () => {}), [draw]);
  const state = useSyncExternalStore(subscribe, () => draw?.getState() ?? null);
  return { draw, state };
}
