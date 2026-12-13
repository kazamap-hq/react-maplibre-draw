# Guide

How to use `@kazamap/draw` and `@kazamap/react-maplibre-draw` in detail: every input, option and rule. Start with the
[README](../README.md) for installing and the first steps.

- [Selecting](#selecting-select-mode): the hit rule and the inputs; [linked vertices](#vertices-on-the-same-position-move-together-linked), [deleting](#deleting),
  [joining lines](#joining-lines), [combining polygons](#combining-polygons), [splitting](#splitting),
  [operations that take a while](#operations-that-take-a-while)
- [Drawing](#drawing-point-line-polygon-rectangle-circle-modes)
- [Snapping](#snapping): [joining on snap](#joining-on-snap), [other layers](#snapping-to-other-layers)
- [Base shapes](#base-shapes-base)
- [Allowed geometry types](#allowed-geometry-types-geometrytypes)
- [Self-intersections](#self-intersections)
- [The value](#the-value-value-and-defaultvalue): controlled and uncontrolled, history, without React
- [A UI of your own](#a-ui-of-your-own)
- [The default UI](#the-default-ui-maplibredraw)

## Selecting (`select` mode)

The hit rule — what is under the pointer, all within `hitTolerance` css px (default 8):

1. a vertex or a midpoint of an active shape (a shape with anything selected in it): the nearest one (a vertex when
   as near)
2. otherwise an edge of any shape: the nearest one (highlighted under the pointer)
3. otherwise a shape: the topmost one drawn there (points, then lines, then fills)

Vertices and midpoints are shown and hit only on active shapes; an edge of any shape is selected in one click. To
select a whole line, or a polygon from its edge, double click (repeat to go up). A midpoint is shown only while its edge
is at least twice `hitTolerance` long on screen (so there are none between crowded vertices; the length is estimated
from the zoom, so it is approximate under pitch and on globe). There is no limit on the number of vertices for this.

| Input | Does |
|---|---|
| Click | Selects what is hit (a vertex, an edge, or the whole shape). On nothing: deselects |
| Shift + click | Adds what is hit to the selection, or removes it if it is selected |
| Shift + drag | Selects the vertices inside the rectangle (of any shape), added to the selection. Replaces MapLibre's box zoom while in `select` mode |
| Drag from where nothing is dragged, with `boxSelect` on | The same, without Shift (see below). Without `boxSelect`: pans the map |
| Double click | Selects one level up: the ring (Polygon / MultiPolygon) or the part (MultiLineString / MultiPoint) of the vertex or edge, or the whole LineString; inside a MultiPolygon, the part under the pointer. Again on the same ring / part: the whole shape. On nothing, the map zooms as usual |
| Drag a vertex of an active shape | If it is itself selected: moves the whole selection. Otherwise moves it alone, and it becomes the selection. A vertex of a selected edge, ring or shape moves alone (the end of a line whose edge you clicked moves alone; drag the middle of the line to move the edge) |
| Drag an edge of an active shape | If it is in the selection (itself, or through a selected ring, part or shape): moves the whole selection. Otherwise moves it (both ends) alone, and it becomes the selection. A press that does not move is a click |
| Drag inside a shape | If a ring, a part or the whole of it is selected: moves the selection. Otherwise pans the map |
| Press a midpoint | Inserts a vertex there and drags it until release (a click just inserts it). The new vertex is selected |
| Cmd / Ctrl + press an edge | Inserts a vertex at the nearest point of the edge (any shape), as a midpoint does |
| Delete / Backspace | Deletes the selection: the selected shapes, parts and rings if there are any, otherwise the selected vertices (see "Deleting") |
| Arrow keys | Move the selection by 1 css px (Shift: 10px). Held down (or pressed again before release), one operation until the keys are released. With nothing selected, the map's own keys |
| Cmd / Ctrl + Z | Undo. Shift + Cmd / Ctrl + Z or Ctrl + Y: redo |
| Esc | Deselects, or cancels a drag / the rectangle (an inserted vertex goes away) |
| Drag anywhere else | Pans the map as usual |

Nothing moves until the pointer has gone 3px. Each drag, insertion, deletion and arrow key press is one operation: one
`finish` (`moveVertices`, `moveSegment` (a segment moved), `moveFeature` (a ring, a part or a shape moved),
`insertVertex`, `deleteVertices`, `deleteFeatures`, `deleteParts`) and one undo step. The self-intersection check runs
once, at the end of each. `keyboard: false` turns the keys off. The same operations are in the API:
`moveSelection(delta)`, `insertVertex(segment, position)`, `deleteVertices()`, `deleteSelection()` (they return the new
value or the reason).

To select from outside the map (a row of your own list, say), give the items to `draw.setSelection(items)`: a whole
shape is `{ kind: "feature", featureId, path: [] }`, so several shapes are
`draw.setSelection(ids.map((featureId) => ({ kind: "feature", featureId, path: [] })))`, and `[]` deselects. An item
that is not in the value is refused (`unknown-feature`, `invalid-path`) and the selection stays as it was.

### Selecting with a rectangle without Shift (`boxSelect`)

`boxSelect: true` / `draw.setBoxSelect(true)` (the toolbar's dashed-rectangle button; `state.boxSelect`) makes a plain
drag select with a rectangle, for those who would not guess Shift + drag. In `select` mode, a drag that would pan the
map (one that starts on the empty map, on an edge of a shape that is not active, or inside a shape with nothing of it
selected) selects the vertices inside the rectangle instead, added to the selection, as Shift + drag does. Everything
else stays: a press that does not move is a click (on nothing, it deselects), and vertices, edges of active shapes and
selected shapes are dragged. **The map does not pan by dragging while it is on** (the wheel, the keys and the other
modes are untouched), so the toolbar's button is a toggle, and the hint says so while it is on.

### Selecting without editing the shapes (`editShapes`)

`editShapes: false` / `draw.setEditShapes(false)` (`state.editShapes`; default true) is for an app where shapes are
picked and deleted, combined or split, but not reshaped by hand (shapes the app works out itself, say). While it is
off:

- **what is selected is whole shapes**: a click on an edge, a vertex or inside a shape selects the shape, Shift + click
  adds or removes it, a rectangle (Shift + drag, or `boxSelect`) adds the shapes with a vertex inside it, and
  `setSelection` and the operations' results are taken up to whole shapes too. Turning it off does the same to what
  is selected (and cancels a drag in progress)
- vertices and midpoints are not shown or hit (`hitTest` gives only `{ kind: "feature" }`), a press on a shape does
  not drag it (the map pans, or with `boxSelect` a rectangle starts), arrow keys are the map's, and Cmd / Ctrl + press
  inserts nothing
- in the drawing modes a shape is always a new feature (not a part or a hole of the selected one; with a single
  Geometry / Feature value every shape is then refused, `not-single-feature`), and a line is not drawn on from another
  line's end
- left as they are: Delete / Backspace, undo / redo, Esc, union, subtract, split, and the methods: `moveSelection`,
  `insertVertex` and the rest still do what they say (the option is about the user's input, not the app's)

Until then the only way was to refuse each edit in `onChange`, so the shape moved under the pointer and jumped back.

### Vertices on the same position move together (`linked`)

Neighbouring shapes whose borders were snapped together share positions: a corner of one sits exactly on a corner of
the other. With `linked` (on by default; `draw.setLinked(false)`, the toolbar's chain button, `state.linked`), moving a
vertex moves every vertex of the value on the same position with it, so the border stays closed:

- **what moves along**: every vertex whose position equals (both coordinates, exactly) that of a vertex that moves, in
  any feature, part or ring (another polygon, a hole touching its outer ring, a Point on the corner). Not `base`, not
  blades. Exact equality only: snapping and rounding (`precision`) are what make positions equal, and a vertex 0.0000001°
  away is not linked
- **when**: dragging a vertex or an edge, the arrow keys and `moveSelection` with vertices or edges selected. **A ring,
  a part or a shape moved as a whole takes nothing with it** (moving a whole shape takes it away from its neighbours)
- it is worked out from the coordinates at the start of each move; nothing is remembered, and the value stays plain
  GeoJSON (no topology is stored)
- the vertices that move along do so only for that move: **the selection does not change** (Delete, union and the rest
  act on what was selected). They are left out of snapping, and a neighbour the move makes cross itself is shown in red
  and refused like the shape moved (see [Self-intersections](#self-intersections))
- one operation: one `finish` (with its usual action, `moveVertices` or `moveSegment`), every changed shape in `after`,
  one undo step
- **seen before it moves**: while it is on, a ring is drawn around the selected vertices and the vertex under the
  pointer that have others on their position, and around them while they move (style role `linkedVertex`)

To move one shape's vertex away from its neighbour, turn it off for that move. Inserting a vertex on a shared edge adds
it to one shape only (the next drag of that vertex pulls the border apart), and deleting a shared vertex deletes it
from the shape it was selected in only. The same search is a pure function,
`LinkedVertices(value, selection)`: the vertex items that would move along, to add to the selection for a `Move` of
your own.

### Deleting

Delete / Backspace (or the toolbar's delete button, or `draw.deleteSelection()`) deletes:

- the selected shapes, parts and rings, when any are selected: a hole goes away from its polygon; an outer ring takes
  its polygon with it (the part of a MultiPolygon, or the whole Polygon); a Multi* whose parts all go is removed.
  `finish` is `deleteFeatures` when whole shapes went, otherwise `deleteParts`
- otherwise the selected vertices (`deleteVertices`). Refused, with the reason, when a line would have fewer than 2 or a
  ring fewer than 3 (`too-few-vertices`; nothing is deleted then), or when only segments are selected
  (`no-vertices-selected`: segments are not deleted)

A value given as a single Geometry or Feature can not lose its shape (`not-single-feature`).

### Joining lines

With two lines or more selected (anything in them: a segment, a vertex, a part, the whole shape; `state.canJoin`),
the toolbar's join button (or `await draw.joinLines()`; see "Operations that take a while") joins them into one line, as one operation (`finish` is `joinLines`):

- the nearest ends are joined first; with three lines or more, the line whose end is nearest to an end of the line
  joined so far goes next. The order you select them in does not matter for that
- ends that cross the other line near its end (an overshoot) are cut at the crossing, when the crossing is within
  `trim` of both ends (along each line). A crossing farther in is not cut
- ends within `merge` of each other become one point (the first line's end); farther ends are joined with a segment
- the first selected line keeps its feature (id and properties) or its part of a MultiLineString, and its direction;
  the others are reversed as needed and removed (a part from its MultiLineString, a feature when nothing is left of
  it). Types do not change: a MultiLineString whose parts are all joined stays a MultiLineString with one part

`trim` and `merge` are css px (`draw.joinLines({ trim, merge })`; defaults 3 × and 1 × `hitTolerance`), turned into
meters at the selection. Lines that cross in the middle are joined by their ends as they are, so the result crosses
itself and is refused under `selfIntersection: "refuse"` (the default), like any other operation. Something selected in
a shape that is not a line is refused (`not-a-line`), as is a single line (`too-few-lines`).

Without a map, `JoinLines(value, selection, items, { trim, merge })` does the same with `trim` and `merge` in meters.

### Combining polygons

With two polygons or more selected (anything in them: a vertex, a segment, a ring, a part, the whole shape; a whole
MultiPolygon is all its parts), the toolbar's union button (or `draw.unionPolygons()`, `state.canUnion`) combines
them into one shape, as one operation (`finish` is `unionPolygons`):

- overlapping and touching polygons become one; polygons apart (or touching at a point only) become parts of a
  MultiPolygon. A Polygon whose result has more than one part becomes a MultiPolygon; otherwise types do not change
- **a polygon inside another becomes its hole**, and one inside that hole an island again (even-odd, by how deep each
  one is nested among the selected ones). One inside a hole that is already there is apart from it: an island part.
  To absorb an inner polygon instead, delete it
- the first selected polygon keeps its feature (id and properties), at its part of a MultiPolygon; the others are
  removed (a part from its MultiPolygon, a feature when nothing is left of it)

The subtract button (or `draw.subtractPolygons()`, `state.canSubtract`) subtracts all the other selected polygons from
the first selected shape (`finish` is `subtractPolygons`). The first shape keeps its feature; the polygons subtracted
are removed. A cut through it can leave it in pieces (a Polygon then becomes a MultiPolygon), one inside it becomes a
hole.

The work is done by `@turf/union` and `@turf/difference` (polyclip-ts), on longitude / latitude as they are: the
vertices that were there stay exactly where they were, only the crossings are new and rounded to `precision`. Vertices
on a straight run are dropped (where two polygons share an edge), outer rings come out counterclockwise and holes
clockwise. Nothing is mended: a ring that rounding collapses is refused (`degenerate-result`), a result that crosses
itself is refused under `selfIntersection: "refuse"` like any operation, and an input polyclip-ts can not handle is
refused with its message (`operation-failed`). Also refused: something that is not a polygon (`not-a-polygon`), a
single polygon or nothing to subtract (`too-few-polygons`), and nothing left (`empty-result`; e.g. a shape subtracted
by one that covers it). The cost is polyclip-ts's: about 0.6 s for two polygons of 50,000 vertices each.

Without a map, `UnionPolygons(value, selection, items)` and `SubtractPolygons(value, selection, items)` do the same
(`CanUnionPolygons`, `CanSubtractPolygons` tell whether they have something to do).

### Splitting

Lines and polygons are cut in two ways, as one operation (`finish` is `split`):

- **`split` mode** (the scissors in the toolbar's operations, or `draw.setMode("split")`): draw lines as in `line`
  mode; each one finished is a **blade**, drawn dashed and waiting (not in the value, the history or `finish`). Draw
  as many as you like; drag a blade's vertex to move it (it snaps), or its edge to move the whole blade. **Enter** (with
  no blade being drawn), a **right click**, or the toolbar's check button (`draw.splitWithBlades()`) cuts with all of
  them at once: the selected shapes, or every line and polygon the blades cross when nothing is selected. The blades go
  when the cut is made and stay when it is refused. Esc drops the blade being drawn, then the blades; Backspace /
  Delete or Cmd / Ctrl + Z removes the last point, then the last blade; leaving the mode drops them (`state.blades`)
- **the selected shapes** (`draw.splitSelection()`, `state.canSplit`): the first selected shape (all its parts) is cut
  by the other selected ones, lines or polygons, which stay as they are (to cut a parcel along a road, or by a building)

What is cut where:

| Cut | By a line | By a polygon |
|---|---|---|
| A line | Where the blade crosses or touches it (`@turf/line-split`) | Where it goes in and out |
| A polygon | Across it: the blade must cross it. An end inside it (or in one of its holes) is refused (`blade-end-enclosed`): the blade is never drawn on through the shape | Into what is inside the blade and what is outside it (`@turf/intersect`, `@turf/difference`) |

Holes and the parts of a Multi* are cut as they are; parts no blade crosses are left alone (none at all: `not-crossed`).
A polygon is cut by a line by drawing the blade on from both ends, straight along longitude or latitude, out of the
shape to a box around it, and taking the shape on each side (polyclip-ts, as combining). A blade's end snapped onto an
edge is on it (within one unit of `precision`). As for combining, it is worked out in longitude / latitude, the
vertices that were there stay, the crossings are rounded, and nothing is mended (`degenerate-result`,
`operation-failed`). Also refused: points (`not-splittable`), a blade that crosses itself (`blade-crosses-itself`) or
has one point (`invalid-blade`), nothing to cut with (`no-blade`).

**Where the pieces go** is `splitAs` (an option, `setSplitAs`, `state.splitAs`; the toolbar's last toggle turns
`pick` on and off):

| `splitAs` | The pieces |
|---|---|
| `ask` (default) | Shown on the map in place of the shapes being cut, and the draw **waits for a choice** (`state.splitChoice`: how many pieces, and the ways that fit) among the three below that fit the value's shape and the [allowed geometry types](#allowed-geometry-types-geometrytypes), in this order: `multi` ("keep both"), `features` ("as separate shapes", with a FeatureCollection as the value), `pick` ("choose what to keep"). `chooseSplit(way)` goes on that way (Enter on the map: the first), `cancelSplit()` cuts nothing and the blades stay (Enter asks again). Pressing on the map, Esc or any other key but Tab and the modifiers also cancels it. With one way only it is taken without asking (a single Polygon on a `geometry(Polygon)` column goes straight to `pick`); with none, the cut is refused with the reason of `multi` |
| `features` | Each in a feature of its own. The first piece (of a line from its start, of a polygon the largest) keeps the feature (id, properties); the others are new features right after it (`createId`) with a copy of the properties and the same type. With a single Geometry / Feature as the value it is refused (`not-single-feature`): use `multi` |
| `multi` | Parts of the same feature (a LineString / Polygon becomes a Multi*); the id stays |
| `pick` | Shown on the map to pick from (`state.picking`: how many pieces, how many kept, and `refused`, why they can not be kept now), the shapes being cut hidden meanwhile. **The largest piece of each part cut is kept at first** (area for polygons, length for lines), so trimming a sliver off is Enter right away. **Tab** (`cyclePick()`, the toolbar's cycle button) keeps the next set: all → the largest → the next largest → … → the smallest → all (all is left out when the allowed types do not take it). A click on a piece keeps it or drops it. Enter or a right click (`confirmPick()`) keeps the ones picked, as parts of the feature they were cut from (one piece left: the type stays); it is refused, and picking goes on, while `refused` is set (`empty-result` with none kept, `type-not-allowed` when they would make a type not allowed). Esc or another mode (`cancelPick()`) cuts nothing |

While it waits for a choice or a pick, other operations, undo and redo are refused (`busy`) and the `can*` flags are
false.

**Asking first: `beforeSplit`.** `CreateDraw(map, { beforeSplit })` (or the hook's option) is called with the pieces
(`cuts`), the way they go (`splitAs`: with `ask`, the one chosen), and the value `before` and `after` the cut. Return true (or nothing) to make it, false to make
nothing (`cancelled`, no `reject`), or a value to make in its place (checked as `setValue` checks a value: ids,
rounding; refused with its reason otherwise). It may return a Promise, to ask the user first: the draw is not blocked
meanwhile, and when the value has changed by the time it resolves, nothing is cut (`value-changed`). There is no
`afterSplit`: change what `finish` hands you (controlled) instead.

```ts
const draw = CreateDraw(map, {
  splitAs: "features",
  beforeSplit: async ({ cuts }) => window.confirm(`Cut into ${cuts.reduce((n, c) => n + c.pieces.length, 0)} pieces?`),
});
```

Without a map, `SplitShapes(value, items, blades)` and `SplitByShapes(value, items)` give the pieces of each part cut
(always an array; `CanSplitByShapes` tells whether there is something to cut and something to cut it with), and
`PlaceSplit(value, selection, cuts, { as })` puts them in the value. A polygon of 50,000 vertices is cut in about 0.6 s.
Style roles: `blade`, `bladeVertex` (the blades), `pickKeepFill`, `pickKeepLine`, `pickDropLine` (the pieces to pick,
and to choose for).

### Operations that take a while

`joinLines()`, `unionPolygons()`, `subtractPolygons()`, `splitSelection()` and `splitWithBlades()` return a Promise of the result. They run on the page (no
worker), so the page stops while they work; to show it, the draw first sets `state.busy` and the map's `progress`
cursor, lets the browser paint once, and then works it out on the value and selection of that moment. While
`state.busy`, the pointer and the keys edit nothing, presses made while it worked (which the browser hands over only
after) are dropped, and other operations, undo and redo are refused (`busy`). The default toolbar shows every button
unavailable meanwhile; a toolbar of your own reads the same `state.busy` (there is no other event for it):

```ts
draw.on("state", (s) => (spinner.hidden = !s.busy));
const r = await draw.unionPolygons();
if (!r.ok) console.log(r.reason);
```

Nothing selected is refused at once. A draw destroyed while one waits resolves it with `destroyed`.

## Drawing (`point`, `line`, `polygon`, `rectangle`, `circle` modes)

`draw.setMode("polygon")` (or the toolbar's buttons). Dragging pans the map as usual in every drawing mode; double
click does not zoom (its clicks finish the shape).

| Mode | Input |
|---|---|
| `point` | A click places a point (a double click places one) |
| `line` | Clicks place points. Clicking the last point again (a double click does) or Enter finishes |
| `polygon` | Clicks place points. Clicking the first point (marked under the pointer once there are 3), clicking the last point again, or Enter finishes |
| `rectangle` | A click places a corner, a second click the opposite corner (along longitude and latitude) |
| `circle` | A click places the centre, a second click a point on the circle |

A circle is only a way of drawing: GeoJSON has no circle, so what is drawn is a **Polygon** of `circleSteps` vertices
(default 64, an integer from 3 to 1,024; `draw.setCircleSteps(n)`), all at the same distance on the ground from the
centre (`@turf/circle`). Its radius is not remembered: once drawn it is a polygon like any other (its vertices move one
by one), and it goes where a drawn polygon goes (a new feature, a part, a hole). Far from the equator or when large, a
circle of equal ground distance is not round on a Mercator map. The second click snaps like any drawn point.

While drawing: Backspace / Delete or Cmd / Ctrl + Z removes the last point, Esc cancels the shape (Esc while nothing is
being drawn deselects). `state.sketchPoints` is the number of points placed. Finishing with too few points (a line needs
2, a polygon 3, a rectangle some area, a circle a radius) is refused with `too-few-vertices`, and the shape stays to go on with. Leaving the
mode finishes the shape, or drops it with that reason. The drawing modes stay on after each shape.

**Where a shape goes.** The selection stays when you switch to a drawing mode: the feature it is in is the target (with
a value given as a single Geometry or Feature, its only feature is the target without selecting it).

| Drawn | Target | Becomes (`finish` action) |
|---|---|---|
| A point | MultiPoint | A new part (`drawPart`) |
| A line | MultiLineString | A new part (`drawPart`) |
| A polygon / rectangle / circle | Polygon / MultiPolygon, and the shape is inside one of its parts and outside its holes, touching none of its rings | A hole of that part (`drawHole`) |
| A polygon / rectangle / circle | MultiPolygon, and the shape is apart from every part (inside a hole counts: an island) | A new part (`drawPart`) |
| Anything else | | A new feature (`drawFeature`), with `properties: {}` and the id from `createId` (default `crypto.randomUUID()`) |

With a single Geometry or Feature value, a shape that would be a new feature is refused (`not-single-feature`; the
default UI says to draw inside the shape). The
drawn item becomes the selection (the new feature, part or hole), so a polygon drawn inside a polygon you have just
drawn is a hole of it; press Esc first to draw a separate shape there. Drawn coordinates are rounded to `precision`,
repeated points are dropped, and polygon rings are made counterclockwise (outer) or clockwise (holes), as RFC 7946
recommends. Each shape is one operation (one undo step).

The same in the API: `addShape(geometry)` (a Point, LineString, or Polygon with one ring, placed by the same rule),
`finishSketch()`, `cancelSketch()`, `removeSketchPoint()`. The pure function `AddShape(value, geometry, options)` is
exported too.

## Snapping

While a vertex is dragged (also one just inserted from a midpoint or an edge), and for the points placed while drawing
(and the pointer the shape follows), the pointer snaps to what is near it, within `hitTolerance` css px:

- **a vertex first**, the nearest one, even when an edge is nearer (the edges that meet at a vertex are always at least
  as near as it, so "the nearest" alone would hardly ever give a vertex)
- otherwise **the nearest point on an edge**. It is the nearest point on screen, so it lies on the edge as MapLibre
  draws it (straight in Web Mercator)

A marker shows where it snaps to: a ring around a vertex; a dot on an edge, with the edge (style roles `snapVertex`,
`snapEdge`, `snapLine`). Hold **Alt (Option)** to place freely for the moment (also pressed in the middle of a drag).
`snapping: false` / `draw.setSnapping(false)` (or the toolbar's magnet button) turns it off; `state.snapping` tells.

What moves is left out: the dragged vertices and the edges that touch them. Everything else is a candidate, the same
shape's other vertices included (snapping onto a neighbour puts two vertices at the same place). Dragging an edge or a
whole shape does not snap (there is no vertex under the pointer to snap with), unless joining on snap is asked for
(below). Arrow keys do not snap.

Where it snaps to comes from providers (`snap`, default `[SelfSnap(), BaseSnap()]`: the draw's own shapes and its
`base`; `[]` for none; `draw.setSnap(providers)` to change them). A provider is a function: given the pointer (`point`
in css px, `lngLat`), the `tolerance`, the draw's `value` and `base` and what is `moving`, it returns its best candidate
(`{ kind: "vertex" | "edge", coordinate, distance, source, segment?, ref? }`) or null; the draw takes the best of all
of them by the rule above (`PickSnap`). With React, keep the same `snap` array between renders (a constant or
`useMemo`). `SelfSnap` gives `ref`, the vertex (or the edge's first vertex) of the draw's value it found.

### Joining on snap

Snapping puts things at the same place; joining on snap also makes them one (useful for drawing roads). Ask for it by
pressing **Shift during a drag** (after the press: Shift at the press selects with a rectangle; Shift is read on
release), or for every drag with `joinOnSnap: true` / `draw.setJoinOnSnap(true)` (the toolbar's button next to the
magnet; `state.joinOnSnap`). Released on one of the draw's own shapes:

| Dragged | Released on | Result (`finish.action`) |
|---|---|---|
| a line's end | another line's end | one line (`joinLines`; see "Joining lines") |
| a line's end | another line's edge | a T junction: that line gets a vertex there and is not cut (`addJunction`) |
| a line's end | a vertex in the middle of another line | a plain move (the junction is there already) |
| a polygon's vertex, or a polygon dragged by an edge or its inside | another polygon | one polygon (`unionPolygons`) when they now share an edge or overlap; only touching at a point → `not-connected` |

"Another" line or polygon is another feature, or another part of the same Multi*. **The shape snapped to keeps its
feature** (id, properties) and, for a line, its direction; the one dragged is removed. Nothing about the connection is
remembered afterwards (no topology). It is one operation, undone in one step, and refused like any other when it makes
a shape cross itself.

While joining is asked for, a shape dragged by an edge or its inside snaps by its moving vertex nearest to something
(one that would join first; not with more than 1,000 vertices moving), and the marker turns green where releasing would
join (style role `snapJoin`). Released with Shift where nothing would join → `reject` with `nothing-to-join`, and what
moved goes back; with only `joinOnSnap` on, it is a plain move.

In `line` mode, the ends of a drawn line join the lines they snap to (Shift on the click, or `joinOnSnap`):

| Drawn | Result (`finish.action`) |
|---|---|
| started on a line's end (Shift + click there, or a click with `joinOnSnap`) | that line is drawn on (`extendLine`): the points go after its last end, or before its first end, so it keeps its feature and direction |
| finished on a line's end (its last point placed there, with Shift on that click, on the closing click or on Enter, or `joinOnSnap`) | that line is drawn on backwards from that end (`extendLine`): its direction, id and `properties` stay. On a single LineString / MultiLineString value too, where a new line would be refused |
| started on one line's end and finished on another's | the two lines and the line drawn become one (`joinLines`): the line started from keeps its feature and direction; the other is removed (a part from its MultiLineString). Parts of the same MultiLineString are joined within it |
| started and finished on the same line (the same end, or its other end) | refused, nothing drawn (`closes-ring`: it would close a ring); the shape stays to go on with |

The green marker shows where finishing (or starting) would join. Only the ends join: a drawn line that starts or
finishes on another line's edge just snaps there (no vertex is added to that line). Each is one operation, undone in
one step. Shift + click where no line ends, to start a line → `nothing-to-join`. Without a map:
`ConnectDrawnLine(value, selection, positions, { start, end })`.

### Snapping to other layers

Two providers snap to what is not the draw's own. Add them to `SelfSnap()` to keep snapping to the shapes:

```ts
import { GeoJsonSnap, RenderedLayerSnap, SelfSnap } from "@kazamap/draw";

const snap = [
  SelfSnap(),
  // features rendered in layers of the map (GeoJSON or vector tiles), approximate
  RenderedLayerSnap({ layers: ["boundary-line", "road-line"] }),
  // GeoJSON of your own, exact
  GeoJsonSnap(boundaries),
];
```

- `RenderedLayerSnap({ layers, filter? })` asks `queryRenderedFeatures` for the box of `hitTolerance` around the
  pointer (once per animation frame at most; it takes well under a millisecond). It snaps to the geometry in the tiles,
  so it is **approximate**: tiles round coordinates to their grid (about 1e-6 degrees at z14; a few 1e-6 at z11 in the
  playground) and simplify lines at low zooms. Only what is rendered can be snapped to (not outside the view, not a
  hidden layer). A feature that crosses tiles comes once per tile, cut a little beyond the tile's edge: those cuts are
  not in your data, so vertices outside a piece's tile and edges that do not reach into it are left out (this uses the
  tile MapLibre gives each rendered feature, `_x` / `_y` / `_z`)
- `GeoJsonSnap(data)` snaps to GeoJSON you give: a Geometry, a Feature or a FeatureCollection, with or without ids,
  GeometryCollections too. **Exact** (the coordinates as given). It is indexed once, so many vertices are fine. Data
  that is not GeoJSON throws `SnapDataError` (with `reason` and `detail.where`), not skipped
- `GeoJsonSnap(ctx => data)` for data that changes (e.g. boundaries an API returns for the area in view): the function
  is called on every snap and the data is indexed again only when it returns another object, so keep the same object
  until new data comes (in a variable or a ref). Return null for none

```ts
let towns: FeatureCollection | null = null;
map.on("moveend", async () => {
  towns = await fetchTowns(map.getBounds()); // a new object: indexed on the next snap
});
const snap = [SelfSnap(), GeoJsonSnap(() => towns)];
```

The rule is the same across providers: a vertex of any of them comes before an edge. A candidate says where it came
from (`source`: `"self"`, `"base"`, `"rendered"`, `"geojson"`).

## Base shapes (`base`)

Shapes to show under the editable ones and not edit: parcels to trace, the boundary a shape has to fit, a
plan. The draw draws them and the pointer snaps to them:

```tsx
<MapLibreDraw map={map} value={value} onChange={setValue} base={parcels} />
// or CreateDraw(map, { base: parcels }), and draw.setBase(next) / draw.setBase(null)
```

- Any GeoJSON: a Geometry, a Feature or a FeatureCollection, GeometryCollections too, **ids not needed**. Not in the
  value, the history or `finish`; not selectable and not hit (a click on them is a click on the empty map)
- Drawn as given, in a source of the draw's own (`{idPrefix}-base`) under all the other draw layers, so it is kept
  across `setStyle` like the others (and carried by `PreserveDrawLayers`). Style roles `baseFill`, `baseLine`,
  `basePoint` (quiet gray by default); their paint can use the features' own properties
  (`{ baseLine: { "line-color": ["match", ["get", "kind"], "road", "#a16207", "#64748b"] } }`)
- Snapped to **exactly** (the coordinates as given, not rounded; the point placed is rounded to `precision`), by
  `BaseSnap()`, which is in the default `snap`. With a `snap` of your own, add `BaseSnap()` to keep it
- Not GeoJSON: `setBase` returns the reason (`not-geojson`, `unsupported-geometry`, `invalid-coordinates`, with
  `detail.where`) and emits `reject` (action `setBase`), keeping the base it had; the `base` option of `CreateDraw`
  throws a `DrawInputError` (`option: "base"`). With React, it reaches `onReject`
- It is indexed once per object: with React, keep the same object while it does not change (state, a constant or
  `useMemo`). For data that comes and goes with the view, without showing it, `GeoJsonSnap(ctx => data)` is the tool

## Allowed geometry types (`geometryTypes`)

A value saved to a typed column (`geometry(Polygon)`, `geometry(MultiPolygon)`, …) can be held to its types:
`geometryTypes: ["MultiPolygon"]` (an option, `draw.setGeometryTypes(types)` or `null` for any, the hook's option;
`state.geometryTypes`). Not given: any type, as before. Only what an operation makes is held to them: a feature it
makes, or whose type it changes.

- **Known in advance**: the drawing modes whose shape no allowed type takes are not offered (`state.modes`; the
  toolbar shows them unavailable, `setMode` refuses them with `type-not-allowed`, and `setGeometryTypes` leaves such a
  mode for `select`). With `["Polygon"]`: no point or line mode (holes can still be drawn). Combining and subtracting
  (`canUnion`, `canSubtract`) need a polygon type; cutting (`canSplit`, `split` mode) a line or polygon type, as one
  piece of each part cut can always be kept (its type stays), and the [choice](#splitting) narrows the rest
- **Known only from the result**: polygons apart combined become a MultiPolygon, and with only `Polygon` allowed that is
  refused (`type-not-allowed`, `detail: { featureId, type }`, the type it would have had); nothing changes
- **Only the Multi\* allowed**: a Point, LineString or Polygon is made that Multi\* with one part, as PostGIS' `ST_Multi`
  does (a polygon drawn as a new feature into a `geometry(MultiPolygon)` value is a MultiPolygon)
- **A value with other types** (`setValue`, `value`) is accepted as it is, and they are reported in `issues`
  (`type-not-allowed`, path `[]`), as self-intersections are: nothing is dropped or changed. Editing such a feature
  without changing its type is not refused

The check is in the draw, so the same rule applies to the API and to the toolbar; the pure functions take a value and
give the result as they did. A `beforeSplit` answer is taken as `setValue` takes a value, whatever its types.

## Self-intersections

While something is dragged (or moved with the arrow keys) and while a line or a polygon is drawn, the segments that
cross their own shape and where they cross are shown in red: a dashed line on a white casing and a hollow ring at
each crossing, so they are told apart from the orange selection by their shape too (style roles `intersectionLine`,
`intersectionCasing`, `intersectionPoint`).
Nothing stops in the middle: you can go on past the crossing and out the other side.

`selfIntersection` (default `"refuse"`) decides what happens when the operation ends with the shape crossing itself:
the drag goes back on release, the held arrow keys go back when released, a vertex is not deleted, a drawn shape is
not added and stays to go on with — each with a `reject` (reason `self-intersection`, `detail.issues`). With
`"allow"` it goes through and `finish.issues` tells. `draw.setSelfIntersection(mode)` changes it.

What crosses is the validator's rule (`ValidateFeature`, the same code): a line with itself, and a polygon's rings with
each other (a hole touching its outer ring at a vertex too), but not the parts of a Multi* with each other. Segments of
the same ring that share a vertex do not cross (two vertices snapped onto each other are fine); an end on another
segment does (a touch); overlapping collinear segments do not. A part that already crossed itself before the operation
is not refused, so a shape that came in broken can be mended step by step. Undo, redo and `setValue` are never refused.

## The value: `value` and `defaultValue`

The shapes being edited are one GeoJSON value. Either the draw holds it (**uncontrolled**, `defaultValue`), or you
hold it and the draw shows it (**controlled**, `value`). Pick one per component, and do not switch between them while
it is mounted (as with React's `<input>`).

### What a value is

- A Geometry, a Feature or a FeatureCollection. GeometryCollection is not supported
- In a FeatureCollection every feature needs an `id` (string or number), unique in the collection: selection and undo
  are tied to it. A value without ids is refused with `missing-id` (`AssignIds(fc)` adds them; the draw never adds
  them on its own). A single Geometry or Feature needs none
- The value comes back in the shape it was given in: a FeatureCollection as a FeatureCollection, a Feature as a
  Feature. A Geometry comes back wrapped in a Feature (a Geometry has nowhere to keep an id)
- Coordinates are rounded to `precision` decimal places (default 7, about 1 cm), never refused for having more.
  `id`, `properties` and other members are passed through untouched; `bbox` is dropped from a feature whose shape
  changed (it would be stale)
- Longitudes are kept as they are (never wrapped or rewritten). MapLibre draws the world again every 360°, and what
  comes from the pointer goes next to what it works on: a point drawn on a world copy goes into the value within ±180
  (and shows on every copy); the next points of the same shape, a vertex dragged and a snap go next to the shape's own
  longitudes, so a shape drawn across the antimeridian is continuous (179.99 → 180.01, not → -179.99), also when the
  map wrapped its center back after a pan. Such a shape has longitudes outside ±180: wrap or cut it yourself if what
  stores it needs ±180 (RFC 7946 asks to cut at the antimeridian; the draw does not). Shapes wider than 180° are not
  handled
- A value that is not accepted (not GeoJSON, invalid coordinates, missing or duplicate ids) is never dropped
  silently: `onReject` gets the reason, and the draw keeps the value it had. Invalid shapes (self-intersections, rings
  not closed) are accepted and reported as `issues` (`setValue`'s result, and `finish.issues`)

### Uncontrolled: `defaultValue`

```tsx
<MapLibreDraw map={map} defaultValue={initial} onChange={(value) => save(value)} />
```

- `defaultValue` is read once, when the draw is first created. Changing it later does nothing
- The draw holds the value. `onChange(value, e)` (or `onFinish(e)` with `e.after`) tells you each new value; there is
  nothing to pass back. `draw.getValue()` returns it at any time
- To load another value, call `draw.setValue(next)` (the undo history is cleared), or give the component another
  React `key` to start over with a new `defaultValue`
- When the draw is recreated because `map`, `idPrefix` or `precision` changed, it goes on from the value it had (not
  from `defaultValue`)

### Controlled: `value` and `onChange`

```tsx
const [value, setValue] = useState<GeoJsonInput>(initial);
<MapLibreDraw map={map} value={value} onChange={(next) => setValue(next)} />
```

- The shapes on the map are always `value`. Each operation (a drag, an insertion, an undo, …) proposes a new value in
  `onChange(next, e)` / `onFinish(e)` (`e.after`), and **you accept it by passing it back as `value`**
- **Not passing it back refuses the operation**: right after the handler, the draw sees that `value` did not change,
  goes back to it, and the operation leaves the undo history (it can not be redone). This is how to veto an edit:

  ```tsx
  onChange={(next, e) => {
    if (e.issues.length > 0) return; // e.g. refuse self-intersections: the shape snaps back
    setValue(next);
  }}
  ```

- So pass the value back **in the same handler**, not later. Passing it back afterwards (say, after a request) is
  seen as a new value from outside: the shape snaps back first, then jumps, and the history is cleared. To save to a
  server, accept at once and save in the background; if saving fails, set the previous value back yourself
- `value` without `onChange` is a read-only view: every edit snaps back
- Passing back the very object you were given costs nothing (the draw recognises it). An equal copy (e.g. the same
  value back from a server, or through JSON) is recognised by its content: nothing is redrawn and the history is kept
- Any other new `value` replaces the shapes and **clears the undo history**, as for loading another record. Before it
  does, `beforeClearHistory(e)` is asked (when there is something to lose); return false to keep the history.
  `e` has `value` (the new one), `previous`, `undoCount` and `redoCount`. It is synchronous
- If you adjust the values you are handed before passing them back (add properties, normalise, …), the adjusted value
  is "another value", and every edit would clear the history. Set `keepHistory` to keep it, and call
  `draw.clearHistory()` yourself when you load another record
- To add a shape your app worked out (a piece it cut, a shape from a search), hand it to `draw.addShape(geometry)`
  instead of building a new `value`: it is placed as a drawn shape is (see "Drawing"), proposed in `onChange` like any
  operation, and is one undo step. A new `value` with it would clear the history (or, with `keepHistory`, leave a
  history that does not know of it: undo goes back to a value from before it)
- `onLiveChange(e)` reports the value while something is being dragged (at most once per frame). It needs no reply;
  storing `e.value` as `value` is fine too (it is recognised and costs nothing)

### History

Every operation (and every undo / redo) emits one `finish` with `action`, `before` and `after` (in the shape the
value was given in) and the `issues` of the features it changed. While a shape is being drawn, undo removes its last
point instead (and redo does nothing). Undo and redo go back to the value and the selection
before each operation; up to `historyLimit` operations (default 100) are kept. Arrow keys held down are one operation.

### Without React

`@kazamap/draw` works the same way. `CreateDraw(map, { value })` takes the initial value (one that is not accepted
throws a `DrawInputError`). Uncontrolled, just listen to `finish`. Controlled, call `setValue` from the `finish`
listener (or after it): `setValue(input, options)` tells what `input` is:

| `input` | Does |
|---|---|
| The object the draw handed out (`getValue()`, `finish.after`, `change.value`) | Nothing. The round trip costs nothing and keeps the history |
| `finish.before` of the last operation | The operation is refused: the value, the selection and the history go back to before it (it can not be redone) |
| The same content as the current value, as another object | Nothing changes and the history is kept; the draw hands out this object from then on |
| Anything else | Replaces the value and clears the history, unless `{ keepHistory: true }` or `beforeClearHistory` returns false |

The React hook does exactly this: after each `finish` it calls `setValue(value)` with the `value` you hold.

## A UI of your own

The default toolbar is built only on the draw's public API and its `state`, so anything it does can be done without
it, three ways:

1. `<MapLibreDraw>`: the hook and the default toolbar (see "The default UI")
2. `useMapLibreDraw(map, options)` and a UI of your own: it returns `{ draw, state }` (both null until the map is
   given), re-renders on every change of the state, and keeps the draw in step with the options. A map that has been
   removed (`map.remove()`; a render can still hold it, e.g. on a hot reload) is taken as null. `CreateDraw` on such a
   map throws
3. `@kazamap/draw` alone (no React): `CreateDraw(map, options)`, `draw.on("state", …)` to redraw your UI, and the same
   methods

`@kazamap/react-maplibre-draw` re-exports all of `@kazamap/draw` (types, snap providers, pure functions), so with React one
import is enough.

A button needs only the state to know whether it does something now. Each `can*` flag tells whether the call would
do something at this moment: `canUndo` / `undo()`, `canRedo` / `redo()`, `canDelete` / `deleteSelection()`, `canJoin` /
`joinLines()`, `canUnion` / `unionPolygons()`, `canSubtract` / `subtractPolygons()`, `canSplit` / `splitSelection()`.
They are all false while an operation is worked out (`busy`) and while a split waits for a choice (`splitChoice`) or
its pieces are picked (`picking`), as those calls are refused then. The rest of the state: `mode`, `modes` (the modes
offered with `geometryTypes`), `selection` (`SummarizeSelection(selection)` counts it), `sketchPoints` (finish /
cancel / remove a point of the shape being drawn), `blades` (`splitWithBlades()` and `clearBlades()` in `split`
mode), `splitChoice` (`chooseSplit(way)`, `cancelSplit()`), `picking` (`confirmPick()` unless `picking.refused`,
`cancelPick()`, `cyclePick()`), `snapping`, `linked`, `joinOnSnap`, `boxSelect`, `editShapes`, `splitAs`, `geometryTypes`, `dragging`. The options that are not in the state (`setSnap`, `setStyles`, `setSelfIntersection`, …) are the ones
you give, so you hold them already.

The playground has both: `headless.html` (the core and plain DOM buttons, every operation of the toolbar) and
`drawer.html` (the hook with a toolbar pulled out from the bottom of the map: closed, the map is only looked at
(`static`); open, it is edited, with the edits kept as unsaved until Save or Discard).

## The default UI (`<MapLibreDraw>`)

```tsx
import { MapLibreDraw, DRAW_LOCALE_JA } from "@kazamap/react-maplibre-draw";
import "@kazamap/react-maplibre-draw/style.css";

<MapLibreDraw map={map} value={fc} onChange={setFc} position="top-right" orientation="horizontal" theme="auto" locale={DRAW_LOCALE_JA} />
```

| Prop | Default | |
|---|---|---|
| `position` | `"top-left"` | The corner, as a MapLibre control (`addControl`). The notes (what is selected, what to do next, the choice of how to keep the pieces of a split, why something was refused) go beside a vertical toolbar, toward the map, and under (or over, in a bottom corner) a horizontal one |
| `orientation` | `"vertical"` | `"vertical"` (as MapLibre's own controls) or `"horizontal"` |
| `theme` | `"light"` | `"light"`, `"dark"` or `"auto"` (follows `prefers-color-scheme`) |
| `locale` | from `<DrawLocaleProvider>`, else `DRAW_LOCALE_EN` | All the wording at once. `DRAW_LOCALE_JA` is Japanese; for another language, see **Wording** below |
| `labels`, `formatHint`, `formatSelection`, `formatReject` | from `locale` | Replace a part of the wording |
| `tools` | all | The mode buttons (`["select", "polygon"]`): select on its own, the drawing modes as one group, in this order |
| `icons` | `DEFAULT_TOOLBAR_ICONS` | Replace some of the icons (`{ undo: <MyUndo /> }`) |
| `renderButton` | a plain `<button>` | Draw the buttons your own way (see **Buttons and icons** below) |
| `children` | the default buttons | The toolbar's buttons, in place of the default ones (below) |

**Wording.** Give the wording of another language as plain data (strings only, so it can come from a JSON file or your server) and make a locale of it with `CreateDrawLocale`. Anything it leaves out stays English (or the base you pass, e.g. `DRAW_MESSAGES_JA`), so a missing key never shows a blank. `{n}` is a count, worded per plural category of `lang` (`Intl.PluralRules`). `DRAW_MESSAGES_EN` lists every key. Set it once for the whole app with `<DrawLocaleProvider>`; a `locale` (or `labels`, `format*`) prop of a part still wins:

```tsx
import { CreateDrawLocale, DrawLocaleProvider } from "@kazamap/react-maplibre-draw";
import fr from "./locales/draw.fr.json"; // { "lang": "fr", "labels": { "undo": "Annuler" }, "selection": { "vertex": { "one": "{n} sommet", "other": "{n} sommets" } }, … }

const locale = CreateDrawLocale(fr);

<DrawLocaleProvider locale={locale}>
  <App /> {/* every <MapLibreDraw>, <DrawToolbar>, <DrawHint>, … inside speaks French */}
</DrawLocaleProvider>
```

With an i18n library (i18next, react-intl, …), write a `DrawLocale` of functions instead (`labels`, `formatHint`, `formatSelection`, `formatReject`, and `splitChoice`, the wording of the choice of how to keep the pieces of a split) that call it. `useDrawLocale()` gives the current locale to parts of your own.

**Colours** are CSS variables of `style.css`, with the light values as fallbacks: `--rmd-bg`, `--rmd-fg`, `--rmd-muted`, `--rmd-border`, `--rmd-separator`, `--rmd-hover`, `--rmd-pressed-bg`, `--rmd-pressed-fg`, `--rmd-focus`, `--rmd-shadow`, `--rmd-reject-bg`, `--rmd-reject-fg`, `--rmd-reject-ring`, `--rmd-font`, and `--rmd-icon-size` (20px: the most an icon takes; a bigger image or SVG is shrunk to fit, keeping its proportions). Set them on any ancestor of the map (for the dark theme, on `.rmd-theme-dark`, which sets them itself).

**Buttons and icons.** Each button has a class of its own besides `.rmd-button` (`.rmd-button-select`, `-point`, `-line`, `-polygon`, `-rectangle`, `-circle`, `-undo`, `-redo`, `-delete`, `-join`, `-union`, `-subtract`, `-splitSelection`, `-split`, `-confirm`, `-pickCycle`, `-boxSelect`, `-snap`, `-link`, `-joinOnSnap`, `-splitPick`; the choice of how to keep the pieces of a split is `.rmd-split-choice`), and shows its state as `[aria-pressed="true"]` and `[aria-disabled="true"]`, so plain CSS can restyle one button. `icons` replaces some of the default icons with any React node, and `renderButton` draws every button your own way (your design system's icon button, Tailwind classes, …); spread `props` onto the `<button>` you render, as it carries the tooltip, the ARIA attributes and the click:

```tsx
import { Undo2, Redo2, Trash2 } from "lucide-react";

<MapLibreDraw
  map={map}
  value={value}
  onChange={setValue}
  icons={{ undo: <Undo2 size={18} />, redo: <Redo2 size={18} />, delete: <Trash2 size={18} /> }}
  renderButton={({ props, icon, pressed }) => (
    <button {...props} className={`${props.className} my-button${pressed ? " my-button-on" : ""}`}>
      {icon}
    </button>
  )}
/>
```

Inside the MapLibre control, MapLibre's own rules for `.maplibregl-ctrl-group button` (29 × 29 px, no border) apply to your buttons too.

**Rearranging the toolbar, adding a button.** The buttons are exported as parts. Inside `<DrawToolbar>` (or as the `children` of `<MapLibreDraw>`) they read the draw from the toolbar; `useDrawToolbar()` gives the same to a button of your own:

```tsx
function SaveButton() {
  const { draw } = useDrawToolbar();
  return <DrawButton label="Save" icon={<SaveIcon />} shortcuts={[["Mod", "s"]]} onClick={() => save(draw?.getValue())} />;
}

<MapLibreDraw map={map} value={fc} onChange={setFc}>
  <DrawModeButton tool="select" />
  <DrawModeButton tool="polygon" />
  <DrawSeparator />
  <DrawUndoButton />
  <DrawRedoButton />
  <DrawDeleteButton />
  <SaveButton />
</MapLibreDraw>
```

Parts: `DrawModeButton` (`tool`), `DrawUndoButton`, `DrawRedoButton`, `DrawDeleteButton`, `DrawJoinButton`, `DrawUnionButton`, `DrawSubtractButton`, `DrawSplitSelectionButton`, `DrawSplitConfirmButton` (in `split` mode and while picking only), `DrawPickCycleButton` (while picking only), `DrawSplitPickButton`, `DrawBoxSelectButton`, `DrawSnapButton`, `DrawLinkButton`, `DrawJoinOnSnapButton` (each takes `label` and `icon` to replace its own), `DrawSeparator`, `DrawButton` (`label`, `icon`, `shortcuts`, `pressed`, `tooltip`, `disabled`; works anywhere), `DrawToolGroup` (below). `DefaultToolbarButtons` is the default set. Every part uses only the draw's public API and `state` (`state.canUndo`, `canRedo`, `canDelete`, `canJoin`, `canUnion`, `canSubtract`, `canSplit`, `busy`, `mode`, `modes`, `snapping`, `linked`, `joinOnSnap`, `boxSelect`, `splitAs`, `blades`, `splitChoice`, `picking`), so a toolbar of your own, with `useMapLibreDraw` and no parts, can do all the same.

**Groups.** `<DrawToolGroup label>` shows its buttons as one, as the tool groups of drawing apps: the button in use (pressed), else the one picked last (or the first available one while that one is not), acting as that button. The others fly out beside the toolbar from the small triangle in its corner, a long press or a right click; picking one closes it. Each child is one button (a part or a `<DrawButton>`); a single child is shown as it is. The default toolbar groups the drawing modes, and the operations on the selection (join, union, subtract, split, and `split` mode):

```tsx
<DrawToolGroup label="Shapes">
  <DrawModeButton tool="polygon" />
  <DrawModeButton tool="rectangle" />
</DrawToolGroup>
```

**Keyboard and assistive technology.** The toolbar is a WAI-ARIA toolbar: one Tab stop, arrow keys (and Home / End) between the buttons. A group's triangle is a button of its own (`aria-expanded`); opened, its buttons come next in the arrow keys' order, and Escape closes it. Every button has a name (`aria-label`, also the tooltip), mode buttons are toggles (`aria-pressed`), and the buttons the draw has keys for give them in the tooltip, written for the platform ("Undo (⌘Z)", "Undo (Ctrl+Z)"), and as `aria-keyshortcuts`. An unavailable button is `aria-disabled` rather than `disabled`, so it keeps its focus (pressing Undo until there is nothing left to undo leaves the focus there). What is selected is a `status`, the hint is `aria-live`, and the reason of a refusal an `alert`. The choice of how to keep the pieces of a split (`<DrawSplitChoice>`, beside the toolbar) is a `group` of buttons named by its prompt: the first takes the focus, the arrow keys go between them, Enter takes the focused one and Escape cancels; then the focus goes back to the map, so Enter keeps the pieces picked.

