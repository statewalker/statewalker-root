# Trials of self-hosted maps

Throwaway code behind [the plan](../../2027-01-01-self-hosted-maps.md). Run `npm install` here first.

The builds of Protomaps stay online for about a week: put a newer date into the addresses in
`extract.mjs`, `latency.mjs`, `app/trial.mjs` and `app/verify.mjs` (https://maps.protomaps.com/builds).

| Run | What it shows |
| --- | --- |
| `node extract.mjs` | What a region of the 140 GB world file costs: tiles, bytes, requests. Only the plan is read |
| `node mbtiles.mjs [url]` | Tiles of an MBTiles file read by HTTP ranges, without SQLite |
| `node plainmb.mjs` | The same on an ordinary MBTiles file, compared with SQLite (Node 22.13 or later) |
| `node latency.mjs` | Time of range requests in a very large file |
| `node cells.mjs` | How many pieces a tile touches: grid squares, GeoHash, H3. With `b = -1e-6` in place of `64 / 4096`, without the margin: the numbers of the plan |

`app/` is one Worker: a Workflow that copies a region into R2 in parts (part 2 breaks once on
purpose), one for the fonts and icons, an object that serves the archive, and objects that hold
shapes by squares of zoom 8. Summaries for far zooms are not in it.

```sh
cd app
npx esbuild worker.js --bundle --format=esm --external:cloudflare:workers --outfile=dist/worker.js
npx workerd serve . --experimental -s http=127.0.0.1:8801 --data-dir data-wd   # or: node cellb.mjs (port 8802)
node trial.mjs http://127.0.0.1:8801          # download, then some tiles
node verify.mjs                               # tiles compared with the source (CellB's port)
node mine.mjs http://127.0.0.1:8801 100000    # test houses, tiles, edits
npx esbuild page/map.js page/leaf.js --bundle --format=esm --outdir=page/out
```

The page's files are stored with `PUT /<name>`: `map.js`, `leaf.js`, maplibre-gl's worker as
`worker.mjs`, both style sheets, and `map.html` / `leaf.html` with a `<div id=map>`. `shot.cjs`
then opens them in Chromium, counts the requests by server and takes pictures.
