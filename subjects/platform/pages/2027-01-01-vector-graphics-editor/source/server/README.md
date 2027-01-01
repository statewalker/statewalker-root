# The server half, as trials

Run from the folder above, after `npm install`. The two that open a browser (`view` and
`record-widths.cjs`) also need Playwright with Chromium, installed globally; the second serves the
editor, so run `node build.mjs` before it. Everything the two Durable Objects import is plain
JavaScript: no native code and no WebAssembly.

| Run | What it shows |
| --- | --- |
| `node server/try.mjs` | `drawing.ts`: an object holds the drawing and answers a grab with all states that can be reached (`src/reach.ts`); two pages, one drags |
| `node server/tiles.mjs` | `geo.ts`: 97,420 shapes in an object's SQLite, found, moved and cut there, and the vector tiles cut from them. `1180` after it: a million |
| `node server/tiles.mjs 366 view` | The same, drawn by MapLibre in a browser; pictures go to `server/out` |
| `node --expose-gc server/geojson-vt.mjs mapbox` or `maplibre` | geojson-vt on the same shapes (after `tiles.mjs`) |
| `node server/libs.mjs` | Each library of the server half, run once inside an object |
| `npx esbuild server/dragology.ts --bundle --platform=node --format=cjs --outfile=server/out/d.cjs && node server/out/d.cjs` | The reachable states against Dragology's own answers |
| `node server/record-widths.cjs` | Records the letter widths and pairs of Geist again, into `geist-400.json`, which `widths.ts` reads |
