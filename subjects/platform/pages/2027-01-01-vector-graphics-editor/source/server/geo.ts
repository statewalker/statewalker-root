// A layer of very many shapes in one Durable Object: the shapes in SQLite, tiles cut from it when
// asked for and kept until a shape in them changes. Cutting and simplifying as in Leaflet and geojson-vt.
import { DurableObject } from "cloudflare:workers";
import { clipPolygon } from "lineclip";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { fromGeojsonVt } from "@maplibre/vt-pbf";
import { difference, FillRule, intersect } from "clipper2-ts";
const BITS = 26, W = 2 ** BITS, DEEP = 11, MAX = 12, EXTENT = 4096, BUFFER = 64;
type Ring = number[]; /** x, y, x, y … as whole numbers from 0 to W */
interface Box { x: number; y: number; X: number; Y: number }
const pack = (rings: Ring[]) => { const o: number[] = []; const put = (v: number) => { let n = v < 0 ? -v * 2 - 1 : v * 2; while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); }; let x = 0, y = 0; for (const r of rings) { put(r.length / 2); for (let i = 0; i < r.length; i += 2) { put(r[i] - x); put(r[i + 1] - y); x = r[i]; y = r[i + 1]; } } return new Uint8Array(o); };
const unpack = (buf: ArrayBuffer): Ring[] => { const b = new Uint8Array(buf), out: Ring[] = []; let i = 0, x = 0, y = 0; const get = () => { let n = 0, k = 1, c; do { c = b[i++]; n += (c & 127) * k; k *= 128; } while (c & 128); return n % 2 ? -(n + 1) / 2 : n / 2; }; while (i < b.length) { const n = get(), r: Ring = []; for (let j = 0; j < n; j++) { x += get(); y += get(); r.push(x, y); } out.push(r); } return out; };
const boxOf = (rings: Ring[]): Box => { let x = W, y = W, X = 0, Y = 0; for (const r of rings) for (let i = 0; i < r.length; i += 2) { if (r[i] < x) x = r[i]; if (r[i] > X) X = r[i]; if (r[i + 1] < y) y = r[i + 1]; if (r[i + 1] > Y) Y = r[i + 1]; } return { x, y, X, Y }; };
/** Cells along one line that stays near itself: all in one cell follow one another. */
const spread = (v: number) => { let r = 0; for (let i = 0; i < 13; i++) r |= ((v >> i) & 1) << (2 * i); return r; };
const cell = (l: number, x: number, y: number) => l * 2 ** 28 + spread(x) + 2 * spread(y);
const START = (l: number) => l * 2 ** 28;
/** Every shape stands in the cells it touches, of the level where it is about as large as a cell: one to four. */
function cells(b: Box): number[] { const l = Math.max(0, Math.min(DEEP, BITS - Math.ceil(Math.log2(Math.max(1, b.X - b.x, b.Y - b.y) * 1.1)))), s = W / 2 ** l, e = s / 64, last = 2 ** l - 1, c = (v: number) => Math.max(0, Math.min(last, Math.floor(v / s))), out: number[] = []; for (let x = c(b.x - e); x <= c(b.X + e); x++) for (let y = c(b.y - e); y <= c(b.Y + e); y++) out.push(cell(l, x, y)); return out; }
/** Douglas and Peucker's way: what is nearer than `far` to the line of the others goes. */
function simplify(p: number[][], far: number): number[][] { if (p.length < 5) return p; const keep = new Uint8Array(p.length), stack = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1; while (stack.length) { const [a, b] = stack.pop()!; let most = far * far, at = 0; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], n = dx * dx + dy * dy; for (let i = a + 1; i < b; i++) { let x = p[i][0] - p[a][0], y = p[i][1] - p[a][1]; const t = n ? Math.max(0, Math.min(1, (x * dx + y * dy) / n)) : 0; x -= dx * t; y -= dy * t; const d = x * x + y * y; if (d > most) { most = d; at = i; } } if (at) { keep[at] = 1; stack.push([a, at], [at, b]); } } return p.filter((_, i) => keep[i]); }
export class Geo extends DurableObject {
  sql = this.ctx.storage.sql;
  constructor(ctx: DurableObjectState, env: unknown) { super(ctx, env as never); this.sql.exec("CREATE TABLE IF NOT EXISTS shapes (id INTEGER PRIMARY KEY, color INTEGER, name TEXT, turn REAL, rings BLOB); CREATE TABLE IF NOT EXISTS at (cell INTEGER, id INTEGER, PRIMARY KEY (cell, id)) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS tiles (z INTEGER, x INTEGER, y INTEGER, n INTEGER, data BLOB, PRIMARY KEY (z, x, y)) WITHOUT ROWID"); }
  #put(id: number, color: number, name: string, turn: number, rings: Ring[]) { this.sql.exec("INSERT OR REPLACE INTO shapes VALUES (?, ?, ?, ?, ?)", id, color, name, turn, pack(rings)); for (const c of cells(boxOf(rings))) this.sql.exec("INSERT OR IGNORE INTO at VALUES (?, ?)", c, id); }
  #out(id: number, b: Box) { for (const c of cells(b)) this.sql.exec("DELETE FROM at WHERE cell = ? AND id = ?", c, id); this.sql.exec("DELETE FROM shapes WHERE id = ?", id); }
  /** Shapes that may touch the cell (z, x, y): those of the larger cells it lies in, and of all the smaller ones in it. */
  *#in(z: number, x: number, y: number) { const d = Math.min(z, DEEP), seen = new Set<number>(); x >>= z - d; y >>= z - d; for (let l = 0; l <= DEEP; l++) { const lo = l <= d ? cell(l, x >> (d - l), y >> (d - l)) : START(l) + (cell(d, x, y) - START(d)) * 4 ** (l - d), n = l <= d ? 1 : 4 ** (l - d); for (const r of this.sql.exec<{ id: number; color: number; name: string; turn: number; rings: ArrayBuffer }>("SELECT s.* FROM at JOIN shapes s ON s.id = at.id WHERE at.cell >= ? AND at.cell < ?", lo, lo + n)) { if (seen.has(r.id)) continue; seen.add(r.id); yield { ...r, rings: unpack(r.rings) }; } } }
  #box(b: Box) { const s = Math.max(b.X - b.x, b.Y - b.y, 1), z = Math.max(0, Math.min(DEEP, BITS - Math.ceil(Math.log2(s)))), w = W / 2 ** z, all = new Map<number, ReturnType<Geo["at"]> & object>(); for (let x = Math.floor(Math.max(0, b.x) / w); x <= Math.floor(Math.min(W - 1, b.X) / w); x++) for (let y = Math.floor(Math.max(0, b.y) / w); y <= Math.floor(Math.min(W - 1, b.Y) / w); y++) for (const r of this.#in(z, x, y)) { const q = boxOf(r.rings); if (q.x <= b.X && q.X >= b.x && q.y <= b.Y && q.Y >= b.y) all.set(r.id, r as any); } return [...all.values()]; }
  at(x: number, y: number) { for (const r of this.#box({ x, y, X: x, Y: y }) as any[]) { let on = false; for (const q of r.rings as Ring[]) for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if (q[i + 1] > y !== q[j + 1] > y && x < ((q[j] - q[i]) * (y - q[i + 1])) / (q[j + 1] - q[i + 1]) + q[i]) on = !on; if (on) return r as { id: number; color: number; name: string; turn: number; rings: Ring[] }; } }
  /** Shapes as a tile draws them. `dust`: smaller than three pixels, so one square of that size stands for several, and a town stays as dense as it is. */
  #maker(z: number, x: number, y: number) {
    const houses: any[] = [], labels: any[] = [], k = (2 ** z / W) * EXTENT, ox = x * EXTENT, oy = y * EXTENT, lo = -BUFFER, hi = EXTENT + BUFFER; let dust = 0;
    const square = (id: number, c: number, l: number, t: number, size: number) => { dust += size; if (dust < 196) return; dust -= 196; const X = Math.round(l), Y = Math.round(t); houses.push({ id, type: 3, geometry: [[[X, Y], [X + 14, Y], [X + 14, Y + 14], [X, Y + 14], [X, Y]]], tags: { c } }); };
    const shape = (r: { id: number; color: number; name: string; turn: number; rings: Ring[] }) => {
      const b = boxOf(r.rings), l = b.x * k - ox, t = b.y * k - oy, R = b.X * k - ox, B = b.Y * k - oy; if (R < lo || l > hi || B < lo || t > hi) return;
      if ((R - l) * (B - t) < 196) return square(r.id, r.color, l, t, (R - l) * (B - t));
      const over = l < lo || R > hi || t < lo || B > hi, g: number[][][] = [];
      for (const q of r.rings) { let p: number[][] = []; for (let i = 0; i < q.length; i += 2) p.push([q[i] * k - ox, q[i + 1] * k - oy]); p = simplify(p, 3); if (over) p = clipPolygon(p as any, [lo, lo, hi, hi]) as any; if (!p?.length || p.length < 3) continue; const c = p.map(([a, b]) => [Math.round(a), Math.round(b)]); c.push(c[0]); g.push(c); }
      if (g.length) houses.push({ id: r.id, type: 3, geometry: g, tags: { c: r.color } });
      if (z >= 5) { const X = Math.round((l + R) / 2), Y = Math.round((t + B) / 2); if (X >= 0 && X < EXTENT && Y >= 0 && Y < EXTENT) labels.push({ id: r.id, type: 1, geometry: [[X, Y]], tags: { t: r.name, r: r.turn } }); }
    };
    return { houses, labels, square, shape };
  }
  /** From the database where a tile has few shapes; above that from the four tiles below it, so that
   * no tile costs more than some thousand shapes, however many there are. */
  async cut(z: number, x: number, y: number) {
    const { houses, labels, square, shape } = this.#maker(z, x, y), all = this.sql.exec<{ n: number }>("SELECT max(id) n FROM shapes").one().n;
    if (all / 4 ** z < 1500) for (const r of this.#in(z, x, y)) shape(r);
    else {
      const whole = new Set<number>();
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const t = await this.tile(z + 1, x * 2 + i, y * 2 + j), v = new VectorTile(new PbfReader(await new Response(new Blob([t.data as any]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())).layers.houses; if (!v) continue;
        for (let f = 0; f < v.length; f++) { const h = v.feature(f), g = h.loadGeometry(), c = h.properties.c as number; let l = Infinity, t = Infinity, R = -Infinity, B = -Infinity; for (const p of g[0]) { l = Math.min(l, p.x); t = Math.min(t, p.y); R = Math.max(R, p.x); B = Math.max(B, p.y); }
          const X = (l + i * EXTENT) / 2, Y = (t + j * EXTENT) / 2, size = ((R - l) * (B - t)) / 4;
          if (size < 196) { const mx = (l + R) / 2, my = (t + B) / 2; if (mx >= 0 && mx < EXTENT && my >= 0 && my < EXTENT) square(h.id!, c, X, Y, size); continue; }
          // What lies over the edge of a tile below was cut there, so it is taken whole from the database.
          if (l <= 0 || t <= 0 || R >= EXTENT || B >= EXTENT) { whole.add(h.id!); continue; }
          const q = g.map((r) => { const p = simplify(r.slice(0, -1).map((p) => [(p.x + i * EXTENT) / 2, (p.y + j * EXTENT) / 2]), 3).map((p) => p.map(Math.round)); p.push(p[0]); return p; }).filter((p) => p.length > 3); if (q.length) houses.push({ id: h.id, type: 3, geometry: q, tags: { c } }); }
      }
      for (const id of whole) for (const r of this.sql.exec<any>("SELECT * FROM shapes WHERE id = ?", id)) shape({ ...r, rings: unpack(r.rings) });
    }
    return { n: houses.length, data: fromGeojsonVt({ houses: { features: houses }, labels: { features: labels } } as any, { version: 2, extent: EXTENT } as any) as Uint8Array };
  }
  /** Goes up with every change: a tile cut before one and finished after it isn't kept. */
  #changes = 0;
  async tile(z: number, x: number, y: number) {
    const had = this.sql.exec<{ data: ArrayBuffer; n: number }>("SELECT data, n FROM tiles WHERE z = ? AND x = ? AND y = ?", z, x, y).toArray()[0]; if (had) return { data: had.data, n: had.n, kept: true };
    const at = this.#changes, t = await this.cut(z, x, y), data = await new Response(new Blob([t.data as any]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(); if (at === this.#changes && data.byteLength < 2e6) this.sql.exec("INSERT OR REPLACE INTO tiles VALUES (?, ?, ?, ?, ?)", z, x, y, t.n, data); return { data, n: t.n, kept: false };
  }
  /** Forgets the tiles a change lies in, and says which they were. */
  #stale(boxes: Box[]) { this.#changes++; if (boxes.length > 50) boxes = [boxes.reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), X: Math.max(a.X, b.X), Y: Math.max(a.Y, b.Y) }))]; const out: string[] = []; for (const b of boxes) for (let z = 0; z <= MAX; z++) { const s = W / 2 ** z, e = s / 64, c = (v: number) => Math.max(0, Math.min(2 ** z - 1, Math.floor(v / s))); for (const r of this.sql.exec<{ x: number; y: number }>("DELETE FROM tiles WHERE z = ? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ? RETURNING x, y", z, c(b.x - e), c(b.X + e), c(b.y - e), c(b.Y + e))) out.push(`${z}/${r.x}/${r.y}`); } return out; }
  #change(before: any[], after: any[]) { const boxes = [...before, ...after].map((r) => boxOf(r.rings)); for (const r of before) this.#out(r.id, boxOf(r.rings)); for (const r of after) this.#put(r.id, r.color, r.name, r.turn, r.rings); return { out: before.map((r) => r.id).filter((i) => !after.some((a) => a.id === i)), put: after, tiles: this.#stale(boxes) }; }
  async fetch(q: Request) {
    const u = new URL(q.url), p = u.pathname.split("/").slice(1), body = q.method === "POST" ? ((await q.json()) as any) : undefined;
    if (p[0] === "tiles") { const t = await this.tile(+p[1], +p[2], +p[3]); return new Response(t.data as any, { encodeBody: "manual", headers: { "content-encoding": "gzip", "content-type": "application/x-protobuf", "x-shapes": String(t.n), "x-kept": String(t.kept), "cache-control": "no-store", "access-control-allow-origin": "*" } }); }
    if (p[0] === "load") { this.ctx.storage.transactionSync(() => { for (const a of body) this.#put(a[0], a[1], a[2], a[3], a[4]); }); return Response.json({ size: this.sql.databaseSize }); }
    if (p[0] === "forget") { this.sql.exec("DELETE FROM tiles"); return new Response(); }
    if (p[0] === "at") return Response.json(this.at(body.x, body.y) ?? null);
    if (p[0] === "inside") return Response.json(this.#box(body).length);
    if (p[0] === "move") return Response.json(this.ctx.storage.transactionSync(() => { const was = body.ids.map((i: number) => this.sql.exec<any>("SELECT * FROM shapes WHERE id = ?", i).one()).map((r: any) => ({ ...r, rings: unpack(r.rings) })); return this.#change(was, was.map((r: any) => ({ ...r, rings: r.rings.map((g: Ring) => g.map((v, i) => v + body.by[i % 2])) }))); }));
    // One shape taken from all it touches: found in the database, cut by Clipper2, written back.
    if (p[0] === "subtract") return Response.json(this.ctx.storage.transactionSync(() => { const path = (g: Ring) => Array.from({ length: g.length / 2 }, (_, i) => ({ x: g[i * 2], y: g[i * 2 + 1] })), knife = [path(body.ring)], was: any[] = [], now: any[] = []; for (const r of this.#box(boxOf([body.ring])) as any[]) { const s = r.rings.map(path); if (!intersect(s, knife, FillRule.EvenOdd).length) continue; was.push(r); const d = difference(s, knife, FillRule.EvenOdd); if (d.length) now.push({ ...r, rings: d.map((g) => g.flatMap((v) => [v.x, v.y])) }); } return this.#change(was, now); }));
    if (q.method === "GET" && p[0] === "") return new Response("ok");
    return new Response("?", { status: 404 });
  }
}
export default { fetch: (r: Request, env: any) => env.GEO.get(env.GEO.idFromName("town")).fetch(r) };
