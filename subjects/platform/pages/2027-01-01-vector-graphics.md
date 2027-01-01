# Vector graphics: one model and an editor as a fragment

2027-01-01. Live page: https://claude.ai/artifact/KFQNCwQHP4TQkufZwEC19u (copy of 2027-01-01).

One small model can serve notes, diagrams, plans and maps: build the model and the editor ourselves, and adapt free libraries for drawing, ink, text, dragging and tiles. None of the finished editors fits: tldraw needs a paid license in production, Excalidraw can’t skew and has no open kinds of objects, and the two Rust editors are still in alpha.

**The server holds the drawing, the page shows it.** A Durable Object keeps the shapes in its database, works out what a drag can reach, cuts shapes and makes vector tiles. Trials of each part ran in the Workers runtime on this machine, with plain JavaScript libraries only.

**Decided on 1 January 2027:** our own model as a full fragment. Vector tiles are the main way from the server to the page, and MapLibre draws them, drawings included. Layers, tile addresses, centre, zoom, selection and editing go through A2UI. Excalidraw may come later as a second fragment.

## The common model

![Tools, the page, scripts and agents all call the commands; the commands change one flat table of objects, which renderers, files and tiles read](2027-01-01-vector-graphics/common-model.webp)

- **One matrix per object.** Move, scale, turn and skew are the same operation, and groups nest without special cases.
- **A kind is an adapter.** It gives an outline, and if it wants to: a text, a way to resize, points to edit, things it follows. A wall, a slide or a dimension line is one more kind, which another fragment can add.
- **Selection belongs to the person, not to the drawing.** Two people can select different things in one file.
- **The file has one object per line.** Two people’s changes to different objects merged without conflict in our own text merge, and git shows a readable difference.

The [trial editor](2027-01-01-vector-graphics-editor/index.html) runs this model on a note, a diagram, a floor plan that also opens in 3D, and a town of 104,865 houses. Reading SVG and GeoJSON files, and kinds from other fragments, are not in the trial.

## What the tools have in common

All keep a tree of objects with a transform and a style, and most keep links as objects of their own. They differ in how free the transform is and whether others can add kinds of objects. I read “Canvas” as Canva.

| Tool | Objects | Transform | Worth taking |
| --- | --- | --- | --- |
| tldraw | Flat records: shapes, bindings | Place and turn, no skew | Flat records, kinds as plug-ins, links apart from shapes |
| Excalidraw | Flat list of elements | Place and turn, no skew | Simple files, versions per element |
| Quickdraw | Shapes | Place and turn | Small size, about 25 kB |
| Figma | Typed tree, vector networks | Full matrix | Frames, components, networks of points |
| Canva | Shape, text, group, embed | Place, size, turn, no skew | One step to undo for each edit session |
| Graphite | Graph of operations | Full matrix | Layers and operations as two views of one thing |
| VectorCraft | Layered documents | Full matrix | Everything is a command, for agents too |
| GoodNotes | Pages, ink, text, shapes | Lasso, size and turn | Pen feel, active layer, eraser by stroke |
| draw.io, Miro, FigJam, Whimsical, AFFiNE, ExcaliDash | Boxes and connectors | Mostly place and turn | Connectors that follow, templates, boards beside documents |
| MapLibre, Mapbox, deck.gl | Features in tiles | Map projection | Tiles, and a small editable source over a large still one |
| three.js | Tree of 3D objects | 4 × 4 matrix | A second renderer of the same outlines |

Frames, components and vector networks are left for later; the model has room for them as further kinds.

## Dragging: states from the server, motion in the page

Dragology’s way of thinking fits: a gesture says which states it can reach, and the state that brings the grabbed point under the pointer is shown. We take its algorithms and split them in two. When somebody grabs something, the object answers once with all reachable states as plain data. The page follows the pointer through them by itself, and the object decides again at the drop.

| Gesture | Declared as |
| --- | --- |
| Move, copy with Alt | Vary x and y, then snap to the lines of other objects |
| Size, keep proportions, skew | Vary width and height, one factor, or an angle, with limits |
| Turn, by 15° with Shift | Vary the angle, or the closest of 24 states |
| Points and arms of a path | Vary x and y; one axis with Shift |
| End of an arrow | On the shape below the pointer, or free |
| Rows in Layers | The closest of all places, with the row floating at the pointer |

**What the object sends.** A plane or a line with its limits, a curve as points close enough together, a list of places, or a choice of these, with the lines to snap to. Against Dragology’s own answers, 3,200 pointer positions in eight gestures were never further from the pointer than its own by more than 0.2 pixels.

| Gesture | Worked out in the object | Sent once |
| --- | --- | --- |
| Move, with the lines of all other shapes | 0.4 ms | 3.7 kB |
| Size | 0.05 ms | 0.2 kB |
| Skew | 0.65 ms | 4.9 kB |
| Turn | 0.2 ms | 2.9 kB |
| A row in a list of 290 | under 4 ms | 14 kB |

**In the page** a pointer move then costs 0.003 to 0.03 ms, instead of up to 0.45 ms with Dragology’s general solver. No move waits for the network; only the first answer does, and it is asked for at the press, before the drag begins.

**With two people.** Others see a few numbers for each step of the drag. When somebody changes the drawing in the middle of a drag, the object sends new states; when the dragged shape was deleted, it says that nothing can be reached. Each change comes with how to show it (200 ms, slowing down), and the page draws the motion.

**What stays our own code.** Pen and eraser strokes, the selection rectangle, moving the view and pinching: these record a movement, they don’t lead to a state.

**Where the trial stands.** All gestures on the canvas use the new code, worked out in the page because the trial editor has no server; the same code ran in the object in a trial of its own. Still missing:

- Layers still uses Dragology whole, so rows can’t be reordered by finger. Its places come from the object in the same way; drawing the motion is small work, and then Dragology and React leave this page.
- What bends in two directions at once isn’t covered; no gesture of the editor needs it.

## Editing big geometries with tiles

Tiles are for drawing only; editing works on whole shapes. A click finds the whole shape, takes it out of its tiles and makes it an ordinary object. All tools then work on it, and it is written back at the end. First measured with the page doing everything by itself:

| Measured in the trial | 104,865 shapes | 1,014,648 shapes |
| --- | --- | --- |
| Cutting into tiles | 0.7 s | 8.0 s |
| Memory | 230 MB | 1.24 GB |
| First close view | 25 ms | 48 ms |
| Taking one shape out | 0.2 ms | under 0.1 ms |
| Writing one back | 54 ms | 580 ms |
| Writing 1,000 back | 92 ms | 1.4 s |

- **Up to about 10,000 objects** no tiles are needed: moving one takes 51 ms a frame without a graphics card, and less with one.
- **Above that** the object keeps the shapes, cuts the tiles and sends only what is seen.

The drawing stayed exact to the pixel at a distance of a billion units from the origin, at 200 times zoom.

## Shapes and tiles in a Durable Object

The whole path works: shapes in the object’s SQLite, found, moved and cut there, tiles cut from the database and kept until a shape in them changes, and MapLibre drawing them.

| Measured | 97,420 shapes | 1,014,648 shapes |
| --- | --- | --- |
| Database | 9.8 MB | 107.5 MB |
| Finding the shape at a point | 4 ms | 5 ms |
| Moving one shape | 6 ms | 15 ms |
| Taking a circle out of all shapes it touches | 55 ms for 226 | slow, see below |
| A close tile (zoom 3 to 11), cut anew | 5 to 25 ms | 4 to 20 ms |
| The tile of the whole drawing after one change | 0.5 s | 0.8 s |
| All overview tiles, the first time | 2.7 s | about 32 s |
| A kept tile | 3 to 30 ms | 3 to 15 ms |

Times include the way to the object and back on one machine. In the page, a moved shape stood in its new place 0.13 s after the command, seven tiles being cut again.

- **Finding:** SQLite in a Durable Object has no spatial index, so each shape is listed under the one to four cells it touches. That does the same.
- **Overview tiles** are made from the four tiles below them, so no tile costs more than some ten thousand shapes. Shapes smaller than three pixels are drawn together as one square. The first time this belongs in a background job: asked for in one go, a million shapes ended the object.
- **While a change is on its way** the page hides the old shape in the tile and shows the new one above it, so nobody waits for tiles.
- **A cut through 2,158 of a million shapes** took 7 seconds in the one run I made, while the machine was compiling something else. I then made forgetting old tiles cheaper: 1,952 of 97,420 take 0.24 s. I haven’t repeated the run with a million.

**What cuts the tiles**

| Candidate | Found | Verdict |
| --- | --- | --- |
| [geojson-vt](https://github.com/mapbox/geojson-vt) 5.0, Mapbox | ISC, JavaScript. Builds 97,420 shapes in 0.4 s, holds 198 MB, more than the 128 MB an object has. Any change means building again. Longitudes and latitudes only | Not on the server |
| [geojson-vt](https://github.com/maplibre/geojson-vt) 7.1, MapLibre | ISC, JavaScript. Same speed, 204 MB. Takes flat coordinates, and changes one shape in 85 ms | In the page, for up to some hundred thousand shapes without a server |
| [Martin](https://github.com/maplibre/martin) 2.1 | MIT or Apache-2.0. A Rust server over PostGIS or files; reads GeoJSON files whole | Out: native code, needs a machine of its own, and PostGIS is GPL |
| [Leaflet](https://github.com/Leaflet/Leaflet) 1.9 | BSD-2. Its clipping and simplifying exist as small packages by the same author: [lineclip](https://github.com/mapbox/lineclip) and simplify-js | Take lineclip |
| [vt-pbf](https://github.com/maplibre/vt-pbf) 4.3, [vector-tile](https://github.com/mapbox/vector-tile-js) 3.0, [pbf](https://github.com/mapbox/pbf) 5.2 | MIT and BSD-3, JavaScript | Take, for writing and reading tiles |

Our own cutter on top of these is about 120 lines and never holds more than one tile in memory.

## MapLibre as the engine

**MapLibre can draw everything, notes and diagrams too.** A second trial keeps the sample note and the diagram in a Durable Object, cuts them into vector tiles there, and has MapLibre GL 6.23 draw them. Order, curves, skewed cards, line breaks and ink come out as in the trial editor. This replaces the earlier plan of PixiJS for drawings.

| Difficulty | What the trial does |
| --- | --- |
| MapLibre draws all areas of a layer, then all lines, then all texts, so a lower card’s text would show through the upper one | Objects are dealt into slots, each with its own layers. An object shares the slot of what it lies on where that keeps the order. The note needs 3 slots, 6,000 cards strewn over one another 8 |
| Curves | Cut into lines on the server, finer with each zoom level |
| Skewed and very large text | Sent as outlines of its letters, from the font file, read by opentype.js |
| Ordinary text | One label for each word, at the place pretext gives it. MapLibre knows no kerning, so the server sends the spacing that makes each word as wide as in the browser |
| Ink, and lines on skewed shapes | Sent as filled outlines |
| Lines and texts that grow with the zoom | One expression in the layer, with the size taken from each shape |
| A word whose middle is outside the window would be missing | The map is 128 pixels larger than its window on each side |
| What is being dragged | Drawn in the page by the same code that cuts the tiles; its copy in the tiles is hidden until the new tiles are there |

| Measured, in a browser without a graphics card |  |
| --- | --- |
| From the press to the server’s answer, on one machine | 19 ms |
| One step of a drag in the page | 1.1 ms |
| From the drop to the new tiles on the screen | 0.24 s |
| 6,000 overlapping objects: a tile, first time and kept | 17 to 164 ms, 4 to 8 ms |
| The same: grab, drop | 14 ms, 64 ms |
| The same: a frame while panning | 95 ms; 53 ms without smoothed edges |
| Code in the object, compressed | 372 kB |
| Code in the page, compressed | 723 kB, of it MapLibre 415 kB |

Flat planes are still marked experimental in MapLibre, so its version has to be pinned. A frame on a real graphics card has to be measured before the first release.

![A card of the diagram being dragged: arrows follow it, a dashed line shows what it lines up with](2027-01-01-vector-graphics/dragging.png)

## The drawing as A2UI surfaces

**Tiles and A2UI fit together:** the surface says what there is and where it is, and only the shapes themselves travel as tiles. The trial uses our own view hub and its page components unchanged, with one new component, `VectorMap`.

| Surface | Holds | Seen by |
| --- | --- | --- |
| The drawing | Tile addresses, MapLibre’s layers, the box of the drawing, and after each change its number and the tiles that are no longer right. 15,000 letters for the diagram | Everybody |
| One person’s hand | Centre and zoom, selection and its frame, what is being dragged and where it can go; buttons such as Duplicate, To front, colours, Undo | That person, and their agent if they let it |

Tried and working:

- **Two people:** the second sees a dropped card at its new place, and keeps their own selection.
- **Centre and zoom:** moving the map writes the field; a value written into the field moves the map.
- **Addresses:** a new tile address in the surface, and the page asks there, without being loaded again.
- **Buttons:** colour, order and undo are plain A2UI buttons, so the page’s own tool system can draw them.
- **An agent:** reads the same surface as text, makes and moves a shape with the same commands, and the page shows it.

Still to be settled when it is built:

- Our short way to declare a view has no continuous fields, which a centre and zoom are. It works as an ordinary field, but sends more than it needs. That is a small addition to webrun-views.
- A value above 256 KiB doesn’t belong into a surface. Objects lifted for a drag have to come by address when they are larger, as tiles do.
- Tile addresses must go through the fragment’s server part, which checks who may see the drawing.
- Undo belongs to each person; in the trial it is shared.

## Excalidraw as a second fragment

**Possible, and best after its next release.** Tried with two Excalidraw 0.18.1 editors side by side in one page:

| Question | Answer |
| --- | --- |
| Our tools, menus and dialogs over it | Our own buttons choose its tools. The released version can’t hide all of its own tools; its current source has a switch, `ui={false}`, still marked as work in progress |
| Saved as files | Yes, `.excalidraw` is JSON with one entry for each element |
| Undo and redo | It keeps its own, and undo takes back only one’s own changes, also while others draw. Our buttons can only clear that history, so they would have to send the keys |
| Editing by several people | It needs no CRDT library. Each element has a version number and a random number; the higher version wins, and the lower random number where they are equal. Deleted elements stay as marks. All of it is one free function, `reconcileElements`, which worked between the two editors |
| How excalidraw.com does it | Changes go to all others over a WebSocket, encrypted, the whole drawing again every 20 seconds, and a copy is stored |
| With Yjs | `y-excalidraw` exists (MIT), last released in December 2024. Not needed: a Durable Object that applies the same rule and stores the elements is simpler |

Two people who change one element at the same moment lose one of the two changes, as in our own model. Text inside an element doesn’t merge either.

## Only what runs in a Durable Object

I ran every library of the server half once inside an object: earcut, clipper2-ts, simplify-js, lineclip, delaunator, rbush, flatbush, polylabel, concaveman, geojson-vt, vt-pbf, vector-tile, pbf, perfect-freehand, perfect-arrows, fractional-indexing, pretext with recorded widths, and Paper.js. All work, all are plain JavaScript, and none brings native code or WebAssembly. The object with the tiles has 29 kB of code compressed, the one with the drawing 82 kB (Paper.js would add 112 kB).

## Adapt or build

**Build:** the model, commands, undo, selection, handles, the kinds, the file format and the tile layer’s editing. In the trial these are about 1,200 lines.

**Adapt:**

| Library | License | For | Verdict |
| --- | --- | --- | --- |
| [PixiJS](https://github.com/pixijs/pixijs) 8.24 | MIT | Drawing on the canvas in the trial editor | Not needed any more, MapLibre draws |
| [Dragology](https://github.com/declarative-dragging/dragology) 0.2 | MIT | Dragging | Take its algorithms, in our own small file that also runs on the server |
| [perfect-freehand](https://github.com/steveruizok/perfect-freehand) 1.2 | MIT | Ink | Take |
| [perfect-arrows](https://github.com/steveruizok/perfect-arrows) 0.3 | MIT | Arrows | Take; no release since 2022, small enough to keep ourselves |
| [pretext](https://github.com/chenglou/pretext) 1.0 | MIT | Breaking text into lines | Take; same line count as the browser for 300 of 300 texts |
| [Paper.js](https://github.com/paperjs/paper.js) 0.17 | MIT | Unite, subtract, intersect | Take, loaded when used; it keeps curves |
| [geojson-vt](https://github.com/maplibre/geojson-vt) 7.1 | ISC | Cutting tiles in the page | Take |
| [rbush](https://github.com/mourner/rbush) 4, fractional-indexing 4 | MIT, CC0 | Finding, order | Take |
| [three.js](https://github.com/mrdoob/three.js) 0.188 | MIT | 3D view | Take, loaded when used |
| MapLibre GL 6, deck.gl 10, Terra Draw 1.42 | BSD-3, MIT, MIT | Real maps | Take MapLibre for all drawing, see above; the others later, for a map fragment |
| Excalidraw 0.18, Quickdraw 0.3 | MIT | Whole editors | Excalidraw later as a second fragment; Quickdraw not needed |

**Leave out:**

| Library | Reason |
| --- | --- |
| tldraw, @tldraw/editor 5.7 | Own license: production needs a key. Only its schema package is MIT |
| Mapbox GL JS 3 | Own terms |
| planegcs, opencascade.js, replicad | LGPL, or built on it |
| LibreDWG | GPL |
| elkjs | EPL or GPL |

pretext is no faster than the browser for a first measure (0.36 ms against 0.12 ms a text). Its value is the lines themselves, without the page, on a server too (see below).

## Geometry

**Filling: earcut replaces tess2.** It is 2 to 10 times faster, but wrong for outlines that cross themselves, as ink does. Clipper2 cleans those first, and earcut fills the result. The trial editor now works this way.

| Filling, in ms | earcut alone | Clipper2, then earcut | tess2 |
| --- | --- | --- | --- |
| 28 ordinary shapes | 0.6 | 1.1 | 1.5 |
| Ink of the note, 64 strokes | 1.5, overlaps painted twice | 5.9 | 9.0 |
| 20 loops that cross themselves | wrong in 30% of the points | 1.8 | 3.3 |
| Star with 10,000 points | 21 | 121 | 198 |
| 20,000 houses | 13 | not measured | 113 |

**Uniting and cutting: Clipper2 for straight edges, Paper.js for curves.** Of the fast libraries, only Clipper2 made no mistake. It also widens and narrows outlines. Only Paper.js keeps curves as curves.

| One operation, in ms | Two 40-point stars | Two 2,000-point stars | 400 boxes and a circle | 300 turned shapes with shared edges |
| --- | --- | --- | --- | --- |
| clipper2-ts 3.0 | 0.13 | 20 | 3.1 | all right |
| martinez-polygon-clipping 0.9 | 0.14 | 27 | 3.9, 2 of 3 wrong | 1 failed, 1 wrong |
| polygon-clipping 0.15 | 0.31 | 129 | 11 | 10 failed |
| jsts 2.12 (JTS in JavaScript) | 0.72 | 437 | 19 | 24 failed |
| Paper.js 0.17 | 1.0 | 817 | 32 | all right |
| polyclip-ts 0.16 (inside @turf/intersect) | 2.6 | 1,876 | 39 | all right |

**The other libraries**, all with free licenses:

| Library | License | For | Verdict |
| --- | --- | --- | --- |
| [earcut](https://github.com/mapbox/earcut) 3.3 | ISC | Filling | Take, in the trial |
| [clipper2-ts](https://www.npmjs.com/package/clipper2-ts) 3.0 | BSL-1.0 | Cleaning outlines, cutting, offsets | Take; in the trial for cleaning |
| [simplify-js](https://github.com/mourner/simplify-js) 1.2 | BSD-2 | Fewer points in ink | Take, in the trial; 2,000 points became 277 at a quarter of a pixel, in 0.2 ms |
| [rbush](https://github.com/mourner/rbush) 4 | MIT | Finding objects that change | Keep; one change takes 0.01 ms |
| [flatbush](https://github.com/mourner/flatbush) 4.10 | ISC | Finding still shapes in tiles | Take in step 4; a million shapes load in 0.23 s instead of 1.3 s, but the list can’t change |
| [polylabel](https://github.com/mapbox/polylabel) 2.1 | ISC | Best place for a label inside a shape | Take when labels come |
| [concaveman](https://github.com/mapbox/concaveman) 2.0 | ISC | Hull around points, also convex | Take when a tool needs it; 5,000 points in 9 ms |
| [which-polygon](https://github.com/mapbox/which-polygon) 2.2 | ISC | Which shape is at a point | Not needed: rbush and our own check do the same |
| [Turf.js](https://github.com/Turfjs/turf) 7.5 | MIT | Lengths, areas, buffers on a globe | Later, for the map fragment; it measures on a sphere, wrong for a flat drawing |

**Java libraries as a source of algorithms.** Porting is allowed: [JTS](https://github.com/locationtech/jts) can be taken under EDL 1.0, a BSD-style license, and [GeoBlitz](https://github.com/micycle1/GeoBlitz) is MIT. Each port keeps the license notice. Worth porting when needed:

- **From JTS:** simplifying neighbouring areas so that shared borders stay shared (for tiles), cutting that survives nearly equal edges, offsets of changing width, and finding a place along a line.
- **From GeoBlitz:** uniting circles while keeping arcs, snapping loose ends together, a fast check of many points against one area. It is marked as experimental.

## Measuring text once

Letter widths can be recorded once in a browser, saved on the server and used for all later line breaking without a canvas. pretext supports this: it takes our widths instead of a canvas.

I recorded the widths of 190 letters (Latin, accents, Cyrillic) and the corrections for pairs of them, in three fonts. Node then broke 900 texts, of 12 to 25 pixels, into lines:

| Font | Same lines as the browser | Without the pairs | Table, compressed |
| --- | --- | --- | --- |
| Inter | 300 of 300 | 254 | 12 kB |
| DejaVu Serif | 297 of 300 | 276 | 2 kB |
| Geist | 298 of 300 | 139 | 18 kB |

- **Cost:** recording all three fonts took half a second, once. Each text then took 0.07 ms.
- **Pairs matter.** Widths of single letters alone are not enough.
- **One table serves every size,** because widths grow with the size. Each weight and style is a font of its own.
- **A letter that isn’t in the table** has to be measured later in a browser and added. Scripts that join letters, such as Arabic, need whole words measured; I haven’t tried them.
- **When one exact result matters,** as in print or shared pages, the drawing should use the lines broken from the table everywhere, in the browser too. Then the few differences vanish.

## On the platform

A fragment `org.statewalker.drawing` with files `*.drawing`. It declares its tools, Properties and Layers, and the page draws them, as all editors now do.

| Use | How it uses the model |
| --- | --- |
| Notes | `![plan](plan.drawing)` in a Markdown note shows the drawing, a click edits it there. Ink over a page or a PDF is a layer |
| SVG files | Today’s SVG editor changes the file’s own text. It stays the way SVG is saved, and gets this editor’s canvas and tools |
| Presentations | A slide is a page with the same objects; PPTX import and export is separate work |
| Plans and CAD | Kinds such as wall, door and dimension. Constraints between them need a solver; the free one found is LGPL |
| Maps | The same component with a map’s tiles below the drawing’s |
| 3D | three.js raises the same outlines. Editing solids is out of scope |

Two people can work in one drawing, because the file merges by line. Files over 960 KiB don’t fit the draft that editors share, so large drawings need the fragment’s own server part, as tiles do. Ink takes 17 bytes a point as plain numbers and 8 as packed differences, so it is packed.

## Steps

1. **Drawing on the server:** model, kinds, commands, file format and undo in the fragment’s server part, tiles cut there, letter widths recorded for each font.
2. **Map in the page:** the `VectorMap` component and the two surfaces, with centre, zoom, selection, moving, sizing, turning and the tools the page draws.
3. **Making shapes:** rectangles, ellipses, paths and their points, text, arrows, groups, layers, SVG export.
4. **Ink and notes:** pen, highlighter, eraser, drawings inside Markdown notes.
5. **Large drawings:** shapes in the object’s database, found, cut and changed there, a million of them.
6. **SVG files and kinds from other fragments:** the SVG editor takes over the canvas; the floor plan with its 3D view is the first foreign kind.

Maps, slides, CAD constraints and the Excalidraw fragment come after these, each with its own plan. The spec is [#1323](https://github.com/statewalker/statewalker-root/issues/1323), its tickets #1324 to #1329.

## Limits of the trial

- Measured in a browser without a graphics card, on made-up shapes; not tried on a real tablet with a pen.
- Opening 50,000 objects without tiles took 23 seconds, which has to be fixed in step 1.
- No images, gradients, frames, guides by hand or work of two people at once on the canvas.

* The server parts ran in the Workers runtime on one machine, not in Cloudflare’s cloud: no real network between page and object.
* The trial with MapLibre selects, moves, sizes, turns and styles; drawing new shapes, ink and typing are only in the trial editor. Cutting shapes on the server can’t be undone yet.

## Sources

The projects’ own repositories and npm pages, linked above, and [Dragology’s page](https://declarative-dragging.github.io/), [tldraw’s license](https://github.com/tldraw/tldraw/blob/main/LICENSE.md), [Graphite](https://github.com/GraphiteEditor/Graphite), [Terra Draw](https://github.com/JamesLMilner/terra-draw) and [Mapbox Draw](https://github.com/mapbox/mapbox-gl-draw). Versions and licenses as of 1 January 2027.
