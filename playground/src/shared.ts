// The map data the playground's pages share: styles that need no network, boundaries and a road to snap to, and
// parcels to show as the draw's base
import type { Feature, FeatureCollection } from "geojson";
import type { StyleSpecification } from "maplibre-gl";

export const CENTER: [number, number] = [139.75, 35.68];

/** Boundaries and a road of no draw's own, to snap to. They cross tile edges at zoom 11 and up */
export const BOUNDARIES: FeatureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { kind: "boundary" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [139.66, 35.66],
            [139.69, 35.6],
            [139.75, 35.585],
            [139.79, 35.6],
            [139.835, 35.66],
            [139.82, 35.73],
            [139.76, 35.745],
            [139.7, 35.73],
            [139.66, 35.66],
          ],
          [
            [139.735, 35.73],
            [139.755, 35.735],
            [139.765, 35.72],
            [139.745, 35.715],
            [139.735, 35.73],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "road" },
      geometry: {
        type: "LineString",
        coordinates: [
          [139.62, 35.7],
          [139.68, 35.69],
          [139.74, 35.7],
          [139.79, 35.685],
          [139.87, 35.69],
        ],
      },
    },
  ],
};
export const BOUNDARY_LAYERS = ["boundary-line", "road-line"];
const BOUNDARY_SOURCES: StyleSpecification["sources"] = { boundaries: { type: "geojson", data: BOUNDARIES } };
const BOUNDARY_LAYER_SPECS: StyleSpecification["layers"] = [
  { id: "boundary-line", type: "line", source: "boundaries", filter: ["==", ["get", "kind"], "boundary"], paint: { "line-color": "#0f766e", "line-width": 2 } },
  { id: "road-line", type: "line", source: "boundaries", filter: ["==", ["get", "kind"], "road"], paint: { "line-color": "#a16207", "line-width": 4, "line-opacity": 0.6 } },
];

/** Parcels and a well, shown by the draw under the shapes and not edited */
const PARCEL = (w: number, s: number, e: number, n: number): Feature => ({
  type: "Feature",
  properties: { kind: "parcel" },
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ],
  },
});
export const PARCELS: FeatureCollection = {
  type: "FeatureCollection",
  features: [
    PARCEL(139.7, 35.6, 139.74, 35.635),
    PARCEL(139.74, 35.6, 139.775, 35.635),
    PARCEL(139.775, 35.61, 139.81, 35.64),
    { type: "Feature", properties: { kind: "well" }, geometry: { type: "Point", coordinates: [139.72, 35.618] } },
  ],
};

// Styles that need no network. The second one has another background and a layer of its own, to switch between
export const STYLE_A: StyleSpecification = {
  version: 8,
  sources: { ...BOUNDARY_SOURCES },
  layers: [{ id: "bg", type: "background", paint: { "background-color": "#f4f1ea" } }, ...BOUNDARY_LAYER_SPECS],
};
export const STYLE_B: StyleSpecification = {
  version: 8,
  sources: {
    ...BOUNDARY_SOURCES,
    grid: {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [0, 1, 2, 3, 4].map((i) => ({
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [
              [139.6, 35.6 + i * 0.03],
              [139.9, 35.6 + i * 0.03],
            ],
          },
        })),
      },
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#e7eef3" } },
    { id: "grid", type: "line", source: "grid", paint: { "line-color": "#94a3b8", "line-dasharray": [2, 2] } },
    ...BOUNDARY_LAYER_SPECS,
  ],
};

/** The playground's pages, linked from each of them */
export const PAGES = [
  { href: "./", title: "UI (<MapLibreDraw>)" },
  { href: "./headless.html", title: "Headless (@kazamap/draw only)" },
  { href: "./drawer.html", title: "Own toolbar (useMapLibreDraw)" },
  { href: "./react-map-gl.html", title: "react-map-gl" },
  { href: "./linked.html", title: "Shared borders (linked)" },
] as const;
