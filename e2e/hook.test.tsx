import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Map as MlMap } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import { SelfSnap, type GeoJsonInput } from "@kazamap/draw";
import { useMapLibreDraw, type UseMapLibreDraw, type UseMapLibreDrawOptions } from "@kazamap/react-maplibre-draw";
import { CloseMap, OpenMap } from "./map";

// The hook when the draw goes away (the map is taken away or replaced, `idPrefix` or `precision` change, unmount) in
// the same render as another option changes. The draw is destroyed in the cleanup, but the `draw` state of that
// render is still the destroyed one: the effects that apply the options must leave it alone

const Line = (id: string): FeatureCollection => ({
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id,
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [139.73, 35.68],
          [139.77, 35.68],
        ],
      },
    },
  ],
});

/** The default `idPrefix` */
const PREFIX = "kzd";
/** The layers of the draw that are on the map */
const Layers = (m: MlMap, prefix = PREFIX) => m.getStyle().layers.filter((l) => l.id.startsWith(prefix));

let map: MlMap;
let other: MlMap | null;
let root: Root;
/** What React could not recover from (an effect that threw, without an error boundary) */
let errors: unknown[];
/** What the hook returned in the last render */
let last: UseMapLibreDraw;

function Page({ map, options }: { map: MlMap | null; options: UseMapLibreDrawOptions }) {
  last = useMapLibreDraw(map, options);
  return null;
}

/** Every way the tests are run: as it is, and under StrictMode (as in development) */
const WRAPPERS: [string, (children: ReactNode) => ReactNode][] = [
  ["", (children) => children],
  [" (StrictMode)", (children) => <StrictMode>{children}</StrictMode>],
];

beforeEach(async () => {
  map = await OpenMap();
  other = null;
  errors = [];
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host, { onUncaughtError: (e) => errors.push(e) });
});

afterEach(() => {
  act(() => root.unmount());
  CloseMap(map);
  if (other) CloseMap(other);
});

describe.each(WRAPPERS)("when the draw goes away as another option changes%s", (_, wrap) => {
  const Render = (m: MlMap | null, options: UseMapLibreDrawOptions) => act(async () => root.render(wrap(<Page map={m} options={options} />)));

  it("the map is taken away as the value changes", async () => {
    await Render(map, { value: Line("a") });
    const first = last.draw!;
    expect(Layers(map).length).toBeGreaterThan(0);

    await Render(null, { value: Line("b") });
    expect(errors).toEqual([]);
    expect(first.destroyed).toBe(true);
    expect(last).toEqual({ draw: null, state: null });
    expect(Layers(map)).toEqual([]);
  });

  it("the map is taken away as only the base changes", async () => {
    const value = Line("a");
    await Render(map, { value, base: Line("base-a") });

    await Render(null, { value, base: Line("base-b") });
    expect(errors).toEqual([]);
    expect(last).toEqual({ draw: null, state: null });
    expect(Layers(map)).toEqual([]);
  });

  it("the map is taken away as every option applied with a setter changes", async () => {
    await Render(map, { value: Line("a"), mode: "select", snap: [SelfSnap()] });

    await Render(null, {
      value: Line("b"),
      base: Line("base"),
      styles: { vertex: { "circle-radius": 9 } },
      hitTolerance: 9,
      mode: "static",
      keyboard: false,
      snapping: false,
      snap: [SelfSnap()],
      selfIntersection: "allow",
      joinOnSnap: true,
      editShapes: false,
      splitAs: "pick",
      geometryTypes: ["LineString"],
    });
    expect(errors).toEqual([]);
    expect(last).toEqual({ draw: null, state: null });
  });

  it("the map is replaced by another as the value and the base change: the new draw has them", async () => {
    await Render(map, { value: Line("a"), base: Line("base-a") });
    const first = last.draw!;
    other = await OpenMap();
    const value = Line("b");
    const base = Line("base-b");

    await Render(other, { value, base });
    expect(errors).toEqual([]);
    expect(first.destroyed).toBe(true);
    expect(last.draw).not.toBe(first);
    expect(last.draw!.destroyed).toBe(false);
    expect(last.draw!.getValue()).toBe(value);
    expect(last.draw!.getBase()).toBe(base);
    expect(last.state).toBe(last.draw!.getState());
    expect(Layers(map)).toEqual([]);
    expect(Layers(other).length).toBeGreaterThan(0);
  });

  it("the map is removed and the next render still holds it (as a hot reload does): no draw until the new map", async () => {
    await Render(map, { value: Line("a") });
    const first = last.draw!;
    const removed = map;
    // As the page does on a hot reload: its own effect removes the map, and the effects run again with it
    await act(async () => root.render(wrap(null)));
    CloseMap(removed);
    map = await OpenMap(); // closed by afterEach

    await Render(removed, { value: Line("a") });
    expect(errors).toEqual([]);
    expect(first.destroyed).toBe(true);
    expect(last).toEqual({ draw: null, state: null });

    const value = Line("b");
    await Render(map, { value });
    expect(errors).toEqual([]);
    expect(last.draw!.destroyed).toBe(false);
    expect(last.draw!.getValue()).toBe(value);
    expect(Layers(map).length).toBeGreaterThan(0);
  });

  it("idPrefix changes as the value changes", async () => {
    await Render(map, { value: Line("a"), idPrefix: "one" });
    const first = last.draw!;
    const value = Line("b");

    await Render(map, { value, idPrefix: "two" });
    expect(errors).toEqual([]);
    expect(first.destroyed).toBe(true);
    expect(last.draw!.getValue()).toBe(value);
    expect(Layers(map, "one")).toEqual([]);
    expect(Layers(map, "two").length).toBeGreaterThan(0);
  });

  it("precision changes as the value and the mode change", async () => {
    await Render(map, { value: Line("a"), precision: 6, mode: "select" });
    const first = last.draw!;
    const value = Line("b");

    await Render(map, { value, precision: 4, mode: "static" });
    expect(errors).toEqual([]);
    expect(first.destroyed).toBe(true);
    expect(last.draw!.getValue()).toBe(value);
    expect(last.state!.mode).toBe("static");
  });

  it("uncontrolled: the draw on the map given again goes on from the value the last one had", async () => {
    const value = Line("a") as GeoJsonInput;
    await Render(map, { defaultValue: value, mode: "select" });

    await Render(null, { defaultValue: value, mode: "static" });
    expect(errors).toEqual([]);
    expect(last).toEqual({ draw: null, state: null });

    await Render(map, { defaultValue: Line("ignored"), mode: "static" });
    expect(errors).toEqual([]);
    expect(last.draw!.getValue()).toBe(value);
  });

  it("unmounts", async () => {
    await Render(map, { value: Line("a"), base: Line("base") });
    const first = last.draw!;

    await act(async () => root.render(null));
    expect(errors).toEqual([]);
    expect(first.destroyed).toBe(true);
    expect(Layers(map)).toEqual([]);
  });

  it("the map is removed before the hook hears of it", async () => {
    await Render(map, { value: Line("a") });
    other = await OpenMap();
    const gone = map;
    map = other; // closed in afterEach
    other = null;
    CloseMap(gone);

    await Render(null, { value: Line("b") });
    expect(errors).toEqual([]);
    expect(last).toEqual({ draw: null, state: null });
  });
});
