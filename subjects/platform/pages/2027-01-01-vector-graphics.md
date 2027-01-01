# Vector graphics: one model and an editor as a fragment

2027-01-01. Live page: https://claude.ai/artifact/KFQNCwQHP4TQkufZwEC19u (copy of 2027-01-01).

One small model can serve notes, diagrams, plans and maps: build the model and the editor ourselves, and adapt free libraries for drawing, ink, text, dragging and tiles. None of the finished editors fits: tldraw needs a paid license in production, Excalidraw can’t skew and has no open kinds of objects, and the two Rust editors are still in alpha.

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

## Dragging, built on Dragology

Dragology fits, and the trial’s dragging now stands on it. A gesture says which states it can reach; Dragology finds the state that brings the grabbed point under the pointer. Each drag ends in one step to undo.

| Gesture | Declared as |
| --- | --- |
| Move, copy with Alt | Vary x and y, then snap to the lines of other objects |
| Size, keep proportions, skew | Vary width and height, one factor, or an angle, with limits |
| Turn, by 15° with Shift | Vary the angle, or the closest of 24 states |
| Points and arms of a path | Vary x and y; one axis with Shift |
| End of an arrow | On the shape below the pointer, or free |
| Rows in Layers | The closest of all places, with the row floating at the pointer |

**How it is joined.** Dragology draws SVG through React. On the canvas we use only its solver: it sees one invisible point, and PixiJS draws the result. Layers uses its own renderer whole.

**What it costs.** About 0.5 ms for each pointer move, for 1 or 200 selected objects. Dragging in a Layers list of 290 rows had a middle frame of 17 ms and a worst one of 44 ms. React and Dragology add 123 kB compressed to the page; on the platform React is there already.

**What stays our own code.** Pen and eraser strokes, the selection rectangle, moving the view and pinching: these record a movement, they don’t lead to a state.

**What to know before relying on it** (version 0.2.0, MIT, one small research team):

- Its own renderer knows move, turn and scale only. Skew works for us because we give it the point’s place ourselves.
- It handles no cancelled touch, so Layers can’t be reordered by finger in the trial.
- The object that builds a gesture is exported as a type only; we take it through a small detour.
- It asks for plain functions: a state may not change a word such as a class name, or its animation fails.

## Editing big geometries with tiles

Tiles are for drawing only; editing works on whole shapes. A click finds the whole shape, takes it out of its tiles and makes it an ordinary object. All tools then work on it, and it is written back at the end. Terra Draw and Mapbox Draw do the same with two sources.

| Measured in the trial | 104,865 shapes | 1,014,648 shapes |
| --- | --- | --- |
| Cutting into tiles | 0.7 s | 8.0 s |
| Memory | 230 MB | 1.24 GB |
| First close view | 25 ms | 48 ms |
| Taking one shape out | 0.2 ms | under 0.1 ms |
| Writing one back | 54 ms | 580 ms |
| Writing 1,000 back | 92 ms | 1.4 s |

- **Up to about 10,000 objects** no tiles are needed: moving one takes 51 ms a frame without a graphics card, and less with one.
- **Up to a few hundred thousand** the page can cut the tiles itself, in flat coordinates without a map projection.
- **A million and more** belongs on the server: it keeps the shapes, cuts tiles and sends only what is seen.

The drawing stayed exact to the pixel at a distance of a billion units from the origin, at 200 times zoom.

## Adapt or build

**Build:** the model, commands, undo, selection, handles, the kinds, the file format and the tile layer’s editing. In the trial these are about 1,200 lines.

**Adapt:**

| Library | License | For | Verdict |
| --- | --- | --- | --- |
| [PixiJS](https://github.com/pixijs/pixijs) 8.24 | MIT | Drawing on the canvas | Take; its own fill of self-crossing ink is wrong, so we fill with tess2 |
| [Dragology](https://github.com/declarative-dragging/dragology) 0.2 | MIT | Dragging | Take; keep it behind one small file |
| [perfect-freehand](https://github.com/steveruizok/perfect-freehand) 1.2 | MIT | Ink | Take |
| [perfect-arrows](https://github.com/steveruizok/perfect-arrows) 0.3 | MIT | Arrows | Take; no release since 2022, small enough to keep ourselves |
| [pretext](https://github.com/chenglou/pretext) 1.0 | MIT | Breaking text into lines | Take; same line count as the browser for 300 of 300 texts |
| [Paper.js](https://github.com/paperjs/paper.js) 0.17 | MIT | Unite, subtract, intersect | Take, loaded when used; it keeps curves |
| [geojson-vt](https://github.com/maplibre/geojson-vt) 7.1 | ISC | Cutting tiles | Take |
| [rbush](https://github.com/mourner/rbush) 4, fractional-indexing 4, tess2 1.0 | MIT, CC0, SGI-B | Finding, order, filling | Take |
| [three.js](https://github.com/mrdoob/three.js) 0.188 | MIT | 3D view | Take, loaded when used |
| MapLibre GL 6, deck.gl 10, Terra Draw 1.42 | BSD-3, MIT, MIT | Real maps | Later, for a map fragment |
| Excalidraw 0.18, Quickdraw 0.3 | MIT | Whole editors | Not needed; Excalidraw files can be imported |

**Leave out:**

| Library | Reason |
| --- | --- |
| tldraw, @tldraw/editor 5.7 | Own license: production needs a key. Only its schema package is MIT |
| Mapbox GL JS 3 | Own terms |
| planegcs, opencascade.js, replicad | LGPL, or built on it |
| LibreDWG | GPL |
| elkjs | EPL or GPL |

pretext is no faster than the browser for a first measure (0.36 ms against 0.12 ms a text). Its value is the lines themselves, without the page; on a server it still needs a canvas to measure letters.

## On the platform

A fragment `org.statewalker.drawing` with files `*.drawing`. It declares its tools, Properties and Layers, and the page draws them, as all editors now do.

| Use | How it uses the model |
| --- | --- |
| Notes | `![plan](plan.drawing)` in a Markdown note shows the drawing, a click edits it there. Ink over a page or a PDF is a layer |
| SVG files | Today’s SVG editor changes the file’s own text. It stays the way SVG is saved, and gets this editor’s canvas and tools |
| Presentations | A slide is a page with the same objects; PPTX import and export is separate work |
| Plans and CAD | Kinds such as wall, door and dimension. Constraints between them need a solver; the free one found is LGPL |
| Maps | MapLibre below, this editor above, for the shapes taken out of the tiles |
| 3D | three.js raises the same outlines. Editing solids is out of scope |

Two people can work in one drawing, because the file merges by line. Files over 960 KiB don’t fit the draft that editors share, so large drawings need the fragment’s own server part, as tiles do. Ink takes 17 bytes a point as plain numbers and 8 as packed differences, so it is packed.

## Steps

1. **Drawing fragment:** model, commands, file format, PixiJS canvas, shapes, paths, text, arrows, groups, layers, dragging with Dragology, SVG export.
2. **Ink and notes:** pen, highlighter, eraser, drawings inside Markdown notes.
3. **SVG on the same canvas:** the SVG editor keeps its file handling and takes over these tools.
4. **Large drawings:** tiles made on the server, editing by taking shapes out.
5. **Kinds from other fragments:** the floor plan with its 3D view as the first example.

Maps, slides and CAD constraints come after these, each with its own plan.

## Limits of the trial

- Measured in a browser without a graphics card, on made-up shapes; not tried on a real tablet with a pen.
- Opening 50,000 objects without tiles took 23 seconds, which has to be fixed in step 1.
- No images, gradients, frames, guides by hand or work of two people at once on the canvas.

## Sources

The projects’ own repositories and npm pages, linked above, and [Dragology’s page](https://declarative-dragging.github.io/), [tldraw’s license](https://github.com/tldraw/tldraw/blob/main/LICENSE.md), [Graphite](https://github.com/GraphiteEditor/Graphite), [Terra Draw](https://github.com/JamesLMilner/terra-draw) and [Mapbox Draw](https://github.com/mapbox/mapbox-gl-draw). Versions and licenses as of 1 January 2027.
