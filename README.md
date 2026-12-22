# react-maplibre-draw

[![CI](https://github.com/kazamap-hq/react-maplibre-draw/actions/workflows/ci.yml/badge.svg)](https://github.com/kazamap-hq/react-maplibre-draw/actions/workflows/ci.yml)
[![CodeQL](https://github.com/kazamap-hq/react-maplibre-draw/actions/workflows/codeql.yml/badge.svg)](https://github.com/kazamap-hq/react-maplibre-draw/actions/workflows/codeql.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

**[Try the demo](https://kazamap-hq.github.io/react-maplibre-draw/)**

Edit GeoJSON shapes on [MapLibre GL JS](https://maplibre.org/): polygons with holes and Multi\* geometries as they
are, with the feel of Illustrator's path editing (select vertices or segments, pull them into shape), snapping to your
own and other layers, joining, combining and splitting — and **no silent failures**.

> **Status:** feature-complete for the first version, not yet on npm (0.x). The public API is frozen in
> [`api-report.md`](api-report.md) (and the core's [`api-report.md`](https://github.com/kazamap-hq/kazamap-draw/blob/main/api-report.md)) and only grows from here.

- **A headless core** ([`@kazamap/draw`](https://github.com/kazamap-hq/kazamap-draw)) that depends on neither React nor any DOM UI, and a
  **React layer** (`@kazamap/react-maplibre-draw`, this repository): a hook and a default toolbar built only on
  the core's public API
- **Stays GeoJSON**: holes, MultiPolygon, MultiLineString and MultiPoint are edited in place, never broken apart
- **Never fails silently**: input it cannot accept and operations it cannot do come back with a reason
- **Guards its own layers**: a `setStyle` does not lose them
- **Controlled**: you can own the value (`value` / `onChange`), and refuse an edit by not passing it back
- **Fast**: 50,000 vertices move within two frames

## Why

It grew out of years of fighting [terra-draw](https://github.com/JamesLMilner/terra-draw) in a real application. These
are the traps that started it, and what this library does instead:

| In terra-draw | Here |
|---|---|
| `setStyle(…, { diff: true })` removes its layers and sources with no error, and they never come back (`stop()` then throws) | The draw adds them back on `styledata`; [`PreserveDrawLayers`](#keeping-the-layers-across-setstyle) keeps them from being removed at all |
| Features with more than 9 decimal places silently disappear (the rejection is only in a return value) | Coordinates are **rounded** to `precision` (default 7, about 1 cm), never refused for their digits. Anything that is refused comes with a reason, through the result and a `reject` event |
| Polygons with holes cannot be added (validation assumes one ring) | Holes and Multi\* are first-class: a vertex is addressed by `[part, ring, index]` |
| The distance to grab a vertex or a midpoint does not follow one setting | One `hitTolerance` (css px) for vertices, midpoints, edges and shapes, and [a documented rule](#the-hit-rule) for which wins |
| Polygons with many vertices are slow (a quadratic self-intersection check on every move, a feature per marker) | Vertices are drawn straight from the shapes' source, hits come from a spatial index, only changed features are sent to MapLibre. 50,000 vertices move within two frames; terra-draw took over 100 ms per move at 10,000 even with its checks off ([measurements](https://github.com/kazamap-hq/kazamap-draw/blob/main/docs/performance.md)) |

## What it does

- **Edit** Point, MultiPoint, LineString, MultiLineString, Polygon (with holes) and MultiPolygon. Select shapes,
  parts, rings, vertices and segments (click, Shift + click, Shift + drag a rectangle or a plain drag with the toolbar's toggle, double click to go up a level);
  drag them or nudge them with the arrow keys; insert vertices (midpoints, Cmd / Ctrl + click on an edge); delete
  vertices, parts, holes and shapes
- **Draw** points, lines, polygons, rectangles and circles (as polygons): as new features, as parts of a Multi\*, or as holes
- **Snap** to the vertices and edges of the shapes, of other rendered layers (`RenderedLayerSnap`), of GeoJSON of your
  own (`GeoJsonSnap`) and of base shapes shown under the edited ones (`base`). Hold Alt / Option to snap no more for a
  moment
- **Join** lines end to end, **combine** polygons (union; a shape inside another becomes a hole) and **subtract** them,
  **split** lines and polygons with blades drawn on the map or with other shapes (asking how to keep the pieces), and
  **join on snap** (drag the end of a line onto another line, or draw a line between the ends of two)
- **Allowed geometry types** (`geometryTypes`, as the type of the column the value is saved to): what cannot fit is not
  offered or is refused, and a Polygon where only MultiPolygon is allowed becomes one (as `ST_Multi`)
- **Self-intersections** are shown in red while dragging or drawing, and refused (or allowed and reported)
- **Undo / redo**, one step per operation
- **A default toolbar** (a MapLibre control): any corner, vertical or horizontal, light / dark / auto, English and
  Japanese (any other language as plain data), replaceable icons and buttons, keyboard and screen-reader friendly

Not in scope: circles, freehand, rotation and scaling, typing coordinates, topology (shared borders that move
together), panels and property editors.

## Packages

| Package | |
|---|---|
| [`@kazamap/draw`](https://github.com/kazamap-hq/kazamap-draw) | The core (headless). Peer: `maplibre-gl` `^5.24.0 \|\| ^6.0.0` |
| `@kazamap/react-maplibre-draw` (this repository) | The hook `useMapLibreDraw` (no UI) and the default UI (`<MapLibreDraw>`, the toolbar and its parts). Re-exports all of `@kazamap/draw`. Peers: `maplibre-gl`, `react` / `react-dom` 19 |

Both are ESM only, with types. Shape operations come from [turf](https://turfjs.org/)'s per-function packages and
the hit test from [flatbush](https://github.com/mourner/flatbush); nothing else.

## Install

```bash
npm install @kazamap/react-maplibre-draw maplibre-gl
```

or, without React:

```bash
npm install @kazamap/draw maplibre-gl
```

**Vite and maplibre-gl 6.** maplibre-gl 6 loads its worker from a file next to it
(`new URL("./maplibre-gl-worker.mjs", import.meta.url)`), which Vite copies neither for the dev server nor into a build
("Worker failed to load"). Give it the address once, before the first map (maplibre-gl 5 needs none of this):

```ts
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

setWorkerUrl(workerUrl);
```

This needs maplibre-gl 6.13 or later: before that, the worker imports a second file, which is missing from a build.

## Usage

There are three ways to use it, from the most ready-made to the barest. Everything the toolbar does can be done in all
three.

### 1. With the default UI

```tsx
import { useState } from "react";
import { MapLibreDraw, type GeoJsonInput } from "@kazamap/react-maplibre-draw";
import "@kazamap/react-maplibre-draw/style.css";

function Editor({ map }: { map: maplibregl.Map | null }) {
  const [value, setValue] = useState<GeoJsonInput>(initial); // a Geometry, a Feature or a FeatureCollection (with ids)
  return <MapLibreDraw map={map} value={value} onChange={setValue} />;
}
```

`<MapLibreDraw>` adds the toolbar to the map as a control and edits `value`. Not passing a new value back refuses the
edit (the shape snaps back). For an uncontrolled draw, give `defaultValue` instead. See
[the value](docs/guide.md#the-value-value-and-defaultvalue) and [the default UI](docs/guide.md#the-default-ui-maplibredraw).

### 2. With the hook and a UI of your own

```tsx
import { useMapLibreDraw } from "@kazamap/react-maplibre-draw";

function MyToolbar({ map }: { map: maplibregl.Map | null }) {
  const { draw, state } = useMapLibreDraw(map, { defaultValue: initial, onFinish: (e) => save(e.after) });
  if (draw === null || state === null) return null;
  return (
    <div>
      <button aria-pressed={state.mode === "polygon"} onClick={() => draw.setMode("polygon")}>Polygon</button>
      <button disabled={!state.canUndo} onClick={() => draw.undo()}>Undo</button>
      <button disabled={!state.canUnion} onClick={() => draw.unionPolygons()}>Combine</button>
    </div>
  );
}
```

`state` re-renders your UI on every change, and each `can*` flag says whether the call would do something now. See
[a UI of your own](docs/guide.md#a-ui-of-your-own).

### 3. Without React

```ts
import { Map } from "maplibre-gl";
import { CreateDraw } from "@kazamap/draw";

const map = new Map({ container: "map", style });
map.once("load", () => {
  const draw = CreateDraw(map, { value: initial, mode: "select" });
  draw.on("finish", (e) => save(e.after)); // one per operation: action, before, after, issues
  draw.on("state", (s) => updateButtons(s));
  draw.on("reject", (e) => console.warn(e.action, e.reason, e.detail));
});
```

### With react-map-gl

The draw takes the maplibre-gl `Map` underneath, which `useMap()` gives to any component inside `<Map>`:

```tsx
import Map, { useMap } from "react-map-gl/maplibre";
import { MapLibreDraw } from "@kazamap/react-maplibre-draw";

function Draw() {
  const { current } = useMap();
  const [value, setValue] = useState<GeoJsonInput>(initial);
  return <MapLibreDraw map={current?.getMap()} value={value} onChange={setValue} />;
}

<Map initialViewState={view} mapStyle={style}>
  <Draw />
</Map>;
```

## The hit rule

What is under the pointer, all within `hitTolerance` css px (default 8):

1. a vertex or a midpoint of an active shape (a shape with anything selected in it): the nearest one (a vertex when as
   near)
2. otherwise an edge of any shape: the nearest one
3. otherwise a shape: the topmost one drawn there (points, then lines, then fills)

Midpoints are shown only while their edge is at least twice `hitTolerance` long on screen, so crowded vertices stay
grabbable. Every input is in [the guide](docs/guide.md#selecting-select-mode).

## How many vertices

The guideline is **50,000 vertices**: one move within two frames (33 ms at 60 Hz), selecting within about 40 ms,
holes or not. The self-intersection check that runs while dragging takes about 23 ms at 50,000 vertices. The numbers
and how they were measured are in [the core's docs/performance.md](https://github.com/kazamap-hq/kazamap-draw/blob/main/docs/performance.md).

## Keeping the layers across `setStyle`

The draw's sources and layers start with its `idPrefix` (default `"kzd"`). After a `setStyle`, it adds back whatever
is gone on `styledata`, so editing goes on. To keep them from being removed at all (no flicker, nothing rebuilt),
carry them over with `transformStyle`:

```ts
import { PreserveDrawLayers } from "@kazamap/draw";

map.setStyle(nextStyle, { transformStyle: PreserveDrawLayers(draw.idPrefix) });
```

Two draws on one map need different `idPrefix`es (a clash throws, rather than silently sharing layers).

## Examples

The [playground](playground) (`npm run dev`, http://localhost:5200) has a page for each way of using it:

| Page | |
|---|---|
| [`index.html`](playground/src/App.tsx) | `<MapLibreDraw>` with every option to try: corners, themes, languages, snapping targets, base shapes, `setStyle`, refusing edits |
| [`headless.html`](playground/src/headless.ts) | `@kazamap/draw` alone with plain DOM buttons: every operation of the toolbar, no React |
| [`drawer.html`](playground/src/DrawerApp.tsx) | `useMapLibreDraw` and a toolbar of its own, pulled out from under the map, with Save / Discard |
| [`react-map-gl.html`](playground/src/react-map-gl.tsx) | `<MapLibreDraw>` on react-map-gl's `<Map>` |
| [`linked.html`](playground/src/linked.tsx) | Shared borders: vertices on the same position move together (`linked`) |

The same pages are on GitHub Pages: [the demo](https://kazamap-hq.github.io/react-maplibre-draw/). They need no network
(the map styles are made of a background colour and GeoJSON in the page, no tiles, no keys), so the demo does not break
when a tile service changes.

## Documentation

- [Guide](docs/guide.md): every input, option and rule
- [Performance](https://github.com/kazamap-hq/kazamap-draw/blob/main/docs/performance.md): the measurements behind the 50,000-vertex guideline

## Development

The core, its golden tests of the pure operations and the draw on a fake map are in
[kazamap-hq/kazamap-draw](https://github.com/kazamap-hq/kazamap-draw); this repository uses it from npm.

```bash
npm install
npm run dev               # the playground (http://localhost:5200)
npm test                  # vitest: the hook and the UI on a fake map, the API report
npx playwright install chromium  # once, for the next line
npm run test:e2e          # the draw and the toolbar on a real map in Chromium (vitest browser mode)
npm run typecheck         # type-check the package, the tests, the playground and e2e
npm run build             # ESM and .d.ts with tsc (dist)
npm run build:demo        # the static demo (playground/dist), as deployed to GitHub Pages
```

The public API is written to [`api-report.md`](api-report.md) (every export with its type) by
`scripts/api-report.test.ts`. A change of the API fails the test until it is accepted with `npx vitest run -u`, so it
shows in the diff.

### Checks on GitHub

- **CI** ([`ci.yml`](.github/workflows/ci.yml)): everything above (format, types, unit, E2E in Chromium, the demo
  build) on each push to `main` and each pull request
- **Pages** ([`pages.yml`](.github/workflows/pages.yml)): deploys the demo when a release is published, built from
  the release's tag, so the demo is the version on npm
- **Release** ([`release.yml`](.github/workflows/release.yml)): on a version tag, runs CI on it and stages the version
  on npm
- **CodeQL** ([`codeql.yml`](.github/workflows/codeql.yml)): GitHub's static security analysis of the code and the
  workflows
- **Security review** ([`security-review.yml`](.github/workflows/security-review.yml)): an AI review for security only,
  by Claude on Amazon Bedrock, on the changed code **with its comments removed**, so text written in a pull request
  cannot steer it ([`scripts/security-review.ts`](scripts/security-review.ts)). Needs the `AWS_BEARER_TOKEN_BEDROCK`
  secret (a Bedrock API key); pull requests from forks are skipped
- Copilot's code review reads [`.github/copilot-instructions.md`](.github/copilot-instructions.md)

### Releasing

Releases go through npm's [staged publishing](https://docs.npmjs.com/staged-publishing): GitHub Actions stages the
version with trusted publishing (no npm token anywhere), and it is public only once a maintainer approves it.
[`scripts/release.sh`](scripts/release.sh) drives it from an up-to-date `main`:

```bash
scripts/release.sh prepare minor  # patch (the default), minor or major: opens the pull request "Release vX.Y.Z"
scripts/release.sh publish        # once that is merged: pushes the tag vX.Y.Z
# the Release workflow runs CI on the tag and stages the version: approve it on npmjs.com (2FA), then
scripts/release.sh publish        # again: creates the GitHub release
```

`prepare` also raises any `@kazamap/*` dependency to its latest version on npm. `publish` stops unless CI passed on
main's commit, and skips what is already done, so the same command goes on from where it stopped.

## License

[Apache-2.0](LICENSE)
