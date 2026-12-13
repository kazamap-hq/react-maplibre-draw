// The initial shapes: a polygon with one hole, and two lines (MultiLineString). Features in a FeatureCollection get an id
import type { FeatureCollection } from "geojson";

export const SAMPLE: FeatureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "poly-1",
      properties: { name: "Polygon with a hole" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [139.7, 35.65],
            [139.8, 35.65],
            [139.8, 35.71],
            [139.7, 35.71],
            [139.7, 35.65],
          ],
          [
            [139.73, 35.67],
            [139.73, 35.69],
            [139.77, 35.69],
            [139.77, 35.67],
            [139.73, 35.67],
          ],
        ],
      },
    },
    {
      type: "Feature",
      id: "lines-1",
      properties: { name: "Two lines" },
      geometry: {
        type: "MultiLineString",
        coordinates: [
          [
            [139.68, 35.63],
            [139.72, 35.62],
            [139.76, 35.635],
          ],
          [
            [139.78, 35.62],
            [139.82, 35.64],
          ],
        ],
      },
    },
  ],
};
