import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Map as MlMap } from "maplibre-gl";
import type { FeatureCollection, LineString } from "geojson";
import type { GeoJsonInput } from "@kazamap/draw";
import { MapLibreDraw, type MapLibreDrawProps } from "@kazamap/react-maplibre-draw";
import "@kazamap/react-maplibre-draw/style.css";
import { At, Click, CloseMap, Drag, Idle, Mouse, OpenMap, PastDoubleClick } from "./map";

// The default UI on a real map: the toolbar is a MapLibre control, and its buttons drive the draw

const LINE: FeatureCollection<LineString> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "line",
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
};

let map: MlMap;
let root: Root;
let values: GeoJsonInput[];
/** Options of the draw for the next test (set before it renders) */
let extra: Partial<MapLibreDrawProps> = {};

function Page() {
  const [value, setValue] = useState<GeoJsonInput>(LINE);
  return (
    <MapLibreDraw
      {...extra}
      map={map}
      value={value}
      onChange={(v) => {
        values.push(v);
        setValue(v);
      }}
    />
  );
}

async function Render(options: Partial<MapLibreDrawProps> = {}) {
  extra = options;
  await act(async () => root.render(<Page />));
  await Idle(map);
}

beforeEach(async () => {
  map = await OpenMap();
  extra = {};
  values = [];
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Page />));
  await Idle(map);
});

afterEach(() => {
  act(() => root.unmount());
  CloseMap(map);
});

const Coordinates = (value: GeoJsonInput) => ((value as FeatureCollection).features[0]!.geometry as LineString).coordinates;

it("edits through the controlled value, and undoes with the toolbar's button", async () => {
  await expect.element(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  await Click(At(map, [139.75, 35.68])); // the whole line (2 points: its only edge)
  await PastDoubleClick();
  await Drag(At(map, [139.77, 35.68]), At(map, [139.77, 35.7]));
  expect(values).toHaveLength(1);
  expect(Coordinates(values[0]!)[1]![1]).toBeCloseTo(35.7, 3); // the pointer moves in whole px

  await page.getByRole("button", { name: "Undo" }).click();
  expect(values).toHaveLength(2);
  expect(values[1]).toBe(LINE); // the value it had, as the same object
});

it("draws a line after choosing the mode on the toolbar", async () => {
  await page.getByRole("button", { name: "Choose a shape to draw" }).click(); // the drawing modes fly out
  await page.getByRole("button", { name: "Draw a line" }).click();
  await Click({ x: 100, y: 500 });
  await Click({ x: 300, y: 500 });
  await Click({ x: 300, y: 500 }); // the last point again finishes
  expect(values).toHaveLength(1);
  expect((values[0] as FeatureCollection).features).toHaveLength(2);
});

const Enter = () =>
  Mouse([
    { type: "key", key: "down", name: "Enter" },
    { type: "key", key: "up", name: "Enter" },
  ]);

it("cuts a line: Enter asks how to keep the pieces, the choice is picked on the map, and Enter keeps the larger one", async () => {
  // The operations' group shows split mode, the only one available with nothing selected
  await page.getByRole("button", { name: "Cut with lines (draw blades)" }).first().click();
  await Click(At(map, [139.74, 35.69]));
  await PastDoubleClick();
  await Click(At(map, [139.74, 35.67]));
  await Enter(); // finishes the blade
  await Enter(); // cuts: the ways to keep the pieces are offered
  await expect.element(page.getByRole("group", { name: "Cut into 2 pieces:" })).toBeVisible();
  await page.getByRole("button", { name: "Choose what to keep" }).click();
  await expect.element(page.getByRole("button", { name: "Keep the pieces picked" })).toBeVisible();
  await Enter(); // the focus is back on the map: keeps the larger piece, picked at first
  expect(values).toHaveLength(1);
  const line = Coordinates(values[0]!);
  expect(line[0]![0]).toBeCloseTo(139.74, 3); // the pointer moves in whole px
  expect(line[1]).toEqual([139.77, 35.68]);
});

it("with geometryTypes, the drawing modes that take no allowed type are unavailable", async () => {
  await Render({ geometryTypes: ["Polygon", "MultiPolygon"] });
  await page.getByRole("button", { name: "Choose a shape to draw" }).click();
  await expect.element(page.getByRole("button", { name: "Draw a line" })).toHaveAttribute("aria-disabled", "true");
  // The group shows the first one available: polygon (its button, and the same one flying out)
  await expect.element(page.getByRole("button", { name: "Draw a polygon" }).first()).not.toHaveAttribute("aria-disabled");
});
