# Self-hosted maps: design and alternatives

2027-01-01. Live page: https://claude.ai/artifact/L5UbdJwKdFGW1Xc3MbZk5h (copy of 2027-01-01). Ticket: [#1346](https://github.com/statewalker/statewalker-root/issues/1346). The trials are in [2027-01-01-self-hosted-maps/source/](2027-01-01-self-hosted-maps/source/README.md).

The whole map can be served by our own Durable Objects and R2, with no outside server. Trials on workerd and on CellB confirm it: one job fetched the Paris region, its fonts and icons, and MapLibre then drew it with requests to our server only.

## The proposal

- **Base map:** a job copies a region out of a free world file straight into R2, as one PMTiles file. MBTiles files open too, without conversion.
- **Your data:** the file (GeoJSON and others) stays in the project. Durable Objects hold its shapes, cut the tiles and keep them.
- **Splitting:** one object for each layer at first. A large layer is divided by squares of the tile grid, in the order of the Hilbert curve, and not by GeoHash or H3.
- **Editing:** the object that stores a change drops the tiles it touches in the same transaction, then tells the open pages which ones to load again.
- **Drawing:** MapLibre first. Leaflet reads the same tiles and can come later.

![The page asks archive objects for the base map and layer objects for your data; large layers are divided among square objects; files hold the originals](2027-01-01-self-hosted-maps/objects.webp)

The page: MapLibre · asks for tiles by zoom, x and y; loads again only the ones it is told have changed\
base map, fonts, icons\
your layers\
Archive object, one for each map file · keeps the table of contents awake · reads one range of the file for a tile\
Layer object, one for each layer · holds a small layer whole · of a large one: list of squares, far zooms\
Square objects, only for a large layer · shapes, their index and the kept tiles\
summaries\
Files: R2, a folder of the server, or the browser · base maps, fonts and icons, written once by a job and never changed in place · your files in the project: the original, from which the objects can be filled again

## Downloading big files

Range requests inside a Workflow are right, and nothing has to be joined afterwards. R2 takes a file in parts (a multipart upload) and makes one object of them, so no step holds more than one part.

1. **Plan.** Read the source’s size and its ETag (the version mark), open the upload, and store the plan in R2, as a step may return 1 MiB at most.
2. **Parts.** Each step fetches one range with `If-Match` and hands it to R2 as one part. Three or four run side by side.
3. **Finish.** Complete the upload, check the size, and open the new file for reading. Until then the old version serves the map.

A failed part is fetched again alone. If the source changed meanwhile, `If-Match` fails and the job plans anew. A cancelled job must abort its upload, so that its parts are not left behind.

**Take a region, not the world.** PMTiles keeps its table of contents apart from the tiles, so a job can copy only what an area needs. The parts of the new file are then made of many small ranges, which the plan lists. Measured on [Protomaps’ build](https://docs.protomaps.com/basemaps/downloads) of 30 December 2026 (140.7 GB):

| Area | Zooms | Tiles | Size | Requests |
| --- | --- | --- | --- | --- |
| Paris | 0 to 15 | 492 | 34 MB | 37 |
| Île-de-France | 0 to 14 | 10,443 | 121 MB | 64 |
| Île-de-France | 0 to 15 | 40,707 | 304 MB | 78 |
| France | 0 to 14 | 583,686 | 4.5 GB | 335 |
| France | 0 to 15 | 2,329,346 | 9.6 GB | 657 |

Île-de-France to zoom 14 took 9 s on workerd and 35 s on CellB. In both runs one part was broken on purpose and only that part was repeated. 24 tiles compared with the source were identical.

**The limits leave room.** The whole planet in parts of 64 MiB is 2,100 steps and parts; [R2](https://developers.cloudflare.com/r2/platform/limits/) allows 10,000 parts and [Workflows](https://developers.cloudflare.com/workflows/reference/limits/) 10,000 steps. Parts have 5 MiB at least and must be equal, except the last. 64 MiB is also the most that CellB and workerd take for one part. Smaller parts of 16 MiB keep three side by side well under an object’s 128 MB of memory.

**What a fragment lacks today:** it can’t reach R2 itself, and our files interface can’t write a file in parts that outlive a restart. A small store for big files has to come first: begin, put a part, complete, abort, read a range. R2’s own interface does this on Cloudflare, workerd and CellB, in the browser too.

## Sharing tiles between Durable Objects

Objects can own areas, and the best areas are the squares of the tile grid itself. A page asks by zoom, x and y; dropping digits from x and y gives the square, so no table has to be looked up. A tile deeper than the squares always lies in exactly one of them.

| How to divide | Objects for a tile at zoom 10 | at zoom 14 | For tiles |
| --- | --- | --- | --- |
| Squares of the tile grid (zoom 8) | 1 | 1 | Exact fit, no lookup |
| Runs of the Hilbert curve | 1, if cut at squares | 1, if cut at squares | Same squares in an order that keeps neighbours together; runs can be as long as the data needs |
| GeoHash, 3 characters | 1.16, up to 2 | 1.02, up to 2 | Made in degrees, so its borders cross tiles |
| H3, resolution 3 | 1.64, up to 3 | 1.03, up to 2 | Hexagons cross tiles, and small ones don’t fill a large one exactly |

Mean of 400 random tiles over Western Europe, pieces of about the same size. H3 remains the better choice for statistics, such as the number of events in a cell: a cell number in a column of the data, drawn as a layer.

**Proposed rules**

- **Start with one object for a layer.** The [drawing fragment](2027-01-01-vector-graphics.md) already holds a million shapes in one. Divide a layer when it grows past that, or when one object can’t keep up; its soft limit is [1,000 requests a second](https://developers.cloudflare.com/durable-objects/platform/limits/).
- **Divide where the data is.** The layer object keeps the list of squares. A full square is divided into its four children, so Paris may have squares of zoom 11 and the sea none.
- **Copy what crosses a border.** A shape is stored in each square it touches, with a margin of 1/64 of a tile, so that a tile never needs a second object. Rivers and borders that touch more than 16 squares stay in the layer object, cut into pieces.
- **Far zooms come from below.** Each square sends the layer object a simplified summary, made while nobody waits. Without it, small houses vanish at zoom 10 and a tile reads 5,000 shapes.

**Extraction from the base map needs no dividing.** Each tile is one range of a file in R2, and R2 serves many readers at once. One object for each file keeps its table of contents; when it is too busy, several readers can do the same work, as the file never changes.

On our platform a square is a [keyed instance](https://github.com/statewalker/statewalker-root/blob/main/subjects/platform/adr/2026-12-19-keyed-fragment-instances.md) of the fragment, such as `houses:11-1037-704`, which exists today. On Cloudflare [an object is created near its first caller and does not move](https://developers.cloudflare.com/durable-objects/reference/data-location/), so the squares also bring data near the people who look at them.

## Keeping your data and its tiles up to date

An object that holds both the shapes and the finished tiles can drop exactly the tiles an edit touches, in the same transaction. No clock and no purge of a distant cache is needed.

1. An edit reaches the square that holds the middle of the shape. The square stores it and deletes the kept tiles under the old and the new outline.
2. Copies in neighbouring squares follow from a list in the object’s storage, repeated until done. They may be some milliseconds behind.
3. The layer announces the changed tiles, and the page calls MapLibre’s `refreshTiles` for those it shows.
4. Far zooms are made again some seconds later.

| Measured with 100,000 houses in 4 squares | workerd |
| --- | --- |
| Writing all of them | 2.1 s |
| A tile at zoom 14, first time | 6 ms |
| The same tile, kept | 1 ms |
| A view of 24 new tiles | 38 ms |
| Moving a house, its tiles dropped | 2 ms |

All on one machine, without the network between a page and Cloudflare. CellB with 50,000 houses gave similar times.

**What is the original?** The file in the project, as everywhere on the platform: git, search and other fragments see it. The objects are a cache that can be filled again. The drawing fragment already writes edits back to such a file. A very large layer would write its changes as a small file beside the original and merge them from time to time.

**Browser cache:** base map addresses carry the file’s version and may be kept for a year. Tiles of your layers are asked for again with their ETag.

## Alternatives compared

### Keeping the base map

| Way | Good | Bad | Verdict |
| --- | --- | --- | --- |
| PMTiles in R2 | Made for ranges: 1 read for a tile once the contents are known, 3 at first. Regions can be copied out | No changes in place | **Proposed** |
| MBTiles in R2, read as it is | Any MBTiles file works. Our trial reads SQLite’s pages by ranges in 50 lines of JavaScript | 4 to 7 reads one after another; 2 to 5 s for a new tile of the [104 GB world file](https://github.com/hyperknot/openfreemap) | For files you bring; large ones are turned into PMTiles |
| MBTiles loaded into an object’s SQLite | Fast, can be changed tile by tile | 10 GB for an object; the world would need 15 or more, at 11 times the storage price of R2 | For small, changing tile sets |
| One R2 object for each tile | Simplest to serve | France to zoom 15 is 1.7 million writes, about $8, and slow to replace | No |

### Serving your data

| Way | Suits | Limits |
| --- | --- | --- |
| Send the GeoJSON to the page | Up to a few MB | The whole file for everyone |
| One object for each layer | Up to about a million shapes, edited often | One thread. **Proposed first** |
| Objects for squares of the grid | Millions of shapes, many people | Copies at the borders, far zooms. **Proposed second** |
| A job writes PMTiles from the data | Data that changes daily or less | An edit shows after the job; can be combined with a small layer of recent edits on top |
| DuckDB or SQLite asked for each tile | Layers that are the answer of a query, with filters | DuckDB runs in our objects on CellB and workerd, but needs too much memory on Cloudflare |
| FlatGeobuf or GeoParquet in R2, read by ranges | Large data that only needs to be read by area | Poor at far zooms, no edits |
| PostGIS with Martin or Tegola | Teams that have PostGIS | An outside server and native code, against our rules |

**DuckDB’s spatial extension is out.** It can make tiles itself, but [it contains GEOS](https://github.com/duckdb/duckdb-spatial/blob/main/vcpkg.json), which is [LGPL](https://libgeos.org/). Queries can answer longitude and latitude, or GeoJSON, and our JavaScript cuts the tiles. Answers go into a layer object, so they are kept and dropped like any other data.

### Drawing

| Library | Verdict |
| --- | --- |
| MapLibre GL 6 | **Proposed**: used by the drawing fragment already, all styles, turning and tilting |
| Leaflet with protomaps-leaflet | Tried on the same tiles and works without WebGL; fewer label details, no turning. Later, as a second view |

## Map data, fonts, icons and their licenses

![Paris drawn by MapLibre from our own server, with random test houses as coloured squares](2027-01-01-self-hosted-maps/map.webp)

![The same tiles drawn by Leaflet](2027-01-01-self-hosted-maps/leaflet.webp)

This page made 25 requests, all to the trial’s own server. The coloured squares are 100,000 test houses, cut into tiles by the objects.

| Part | Source | License | We must |
| --- | --- | --- | --- |
| World, daily | [Protomaps](https://docs.protomaps.com/basemaps/downloads), PMTiles, 140.7 GB | ODbL, data of OpenStreetMap | Show “© OpenStreetMap contributors” on the map; copy the file, don’t link to it |
| World, weekly | [OpenFreeMap](https://github.com/hyperknot/openfreemap), PMTiles 88 GB or MBTiles 104 GB | Data of OpenStreetMap; [credits OpenMapTiles too](https://openfreemap.org/quick_start/) | Show both credits |
| Fonts | [Noto Sans, 3 styles](https://github.com/protomaps/basemaps-assets), 768 files | SIL Open Font License | Keep the license beside them |
| Icons | Same place | MIT | Keep the license beside them |
| Style | @protomaps/basemaps | BSD-3-Clause | Keep the license |

Fonts and icons together are 11 MB, fetched by the same kind of job in 8 s.

⚠️ **Never fill our store from openstreetmap.org’s tile server.** Its [rules](https://operations.osmfoundation.org/policies/tiles/) forbid downloading in advance and offline use.

The libraries are MIT, BSD or ISC: maplibre-gl, pmtiles, @maplibre/geojson-vt, @maplibre/vt-pbf, leaflet.

## Fragments and steps

| Fragment | What it gives |
| --- | --- |
| `map-archives` | Downloads of regions as jobs, the files with their versions, tiles, fonts and icons |
| `maps` | The map as a file (`<name>.map.json`: layers, colours, place), its editor, a map inside notes |
| `geo-layers` | Layers from your files and queries, kept in objects; search by area for people and agents |

1. **Big files for fragments:** the small store for files in parts, and a download job that goes on after a restart.
2. **Base map:** choose a region, download it, see it. Fonts and icons come with it.
3. **Your files as layers:** GeoJSON first, with the tile code of the drawing fragment moved into a shared package.
4. **Queries as layers:** a query of the SQL tables with longitude and latitude, or a GeoJSON column.
5. **Squares:** large layers divided among objects, far zooms made from below.
6. **MBTiles files you bring, then Leaflet, then relief.**

Steps 1 to 3 give a useful application. Step 5 waits until a layer needs it.

## Still open

- **Where base maps live.** They should be shared by all users of a server, as nobody wants France twice. Fragments keep data per user today, so step 1 has to add a shared, read-only place.
- **Speed on Cloudflare.** The trials ran on one machine. From this sandbox in Chicago, a random 30 KB range of the 140 GB file took 373 ms in the middle, and a small file 98 ms. OpenFreeMap also [reports slow ranges in files of 90 GB](https://github.com/hyperknot/openfreemap#what-about-pmtiles-and-using-the-cloud). Regions, and keeping tiles in the objects, should help; it needs measuring once R2 is active in the account.
- **The browser.** CellB gives R2’s interface there too, but the trial didn’t run in a tab.

**Cost on Cloudflare:** the whole world in R2 is about $2.60 a month [at $0.0185 for a GB](https://developers.cloudflare.com/r2/pricing/), and France to zoom 15 fits in the free 10 GB.
