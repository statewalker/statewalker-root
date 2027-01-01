# Drawings as vector tiles, drawn by MapLibre, described in A2UI

A Durable Object holds the drawings, cuts them into vector tiles and serves two kinds of A2UI surfaces: the drawing, and each person's own view of it. The page draws them with one component, `VectorMap`.

| File | Holds |
| --- | --- |
| `board.ts` | The Durable Object: drawings, tiles, the two view types, commands |
| `parts.ts` | What MapLibre draws of an object: areas, lines, words; the same for the tiles and for what is dragged |
| `slots.ts` | Which objects can share MapLibre's layers and keep their order |
| `hand.ts` | A gesture begun on the server, or in the page on the objects it was handed |
| `page.tsx` | `VectorMap` and the page |

Needs Node 22, Playwright with Chromium, and the font Geist as `out/geist-400.ttf` and `out/geist-600.ttf` (from `@fontsource/geist-sans`, its woff2 files written as ttf, as fontTools does). Widths of letters are recorded in the browser at the first run.

    npm install                 # in the directory above
    node map/run.mjs serve      # then open the address it prints
    node map/test.mjs           # two people, drags, commands, zooms
    node map/many.mjs           # 6,000 objects, and an agent
    node map/frames.mjs         # what a frame costs, by kinds of layers
