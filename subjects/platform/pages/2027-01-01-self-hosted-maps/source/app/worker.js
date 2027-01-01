import { DurableObject, WorkerEntrypoint, WorkflowEntrypoint } from "cloudflare:workers";
import { PMTiles, bytesToHeader } from "pmtiles";
import { GeoJSONVT } from "./vt.js";
import { plan, front, range, requests, un, stats } from "./plan.js";
const PART = 16 * 2 ** 20;
export class Download extends WorkflowEntrypoint {
  async run(event, step) {
    const { url, bbox, maxz, name } = event.payload, R2 = this.env.R2;
    const t0 = Date.now();
    const info = await step.do("plan", async () => {
      const head = await fetch(url, { method: "HEAD" }); const etag = head.headers.get("etag");
      const p = await plan(url, bbox, maxz); const h = p.h;
      const raw = await range(url, 0, 127), meta = await range(url, h.jsonMetadataOffset, h.jsonMetadataLength);
      const first = await front(p, maxz, bbox, { head: raw, meta });
      // where each piece of the new file comes from: [offset in the new file, offset in the source, length]
      const map = []; let at = first.length; for (const [o, l] of p.sorted) { const m = map.at(-1); if (m && m[1] + m[2] === o) m[2] += l; else map.push([at, o, l]); at += l; }
      await R2.put(`plans/${name}.front`, first); await R2.put(`plans/${name}.json`, JSON.stringify({ map, dataAt: h.tileDataOffset }));
      const up = await R2.createMultipartUpload(`maps/${name}.pmtiles`);
      return { etag, size: at, parts: Math.ceil(at / PART), upload: up.uploadId, tiles: p.found.length };
    });
    const t1 = Date.now(); const done = [];
    for (let k = 0; k < info.parts; k += 3) done.push(...(await Promise.all([k, k + 1, k + 2].filter((i) => i < info.parts).map((i) => step.do(`part ${i}`, { retries: { limit: 5, delay: 300, backoff: "exponential" } }, (ctx) => this.part(i, ctx, info, url, name))))));
    const r = await step.do("join", async () => { const o = await R2.resumeMultipartUpload(`maps/${name}.pmtiles`, info.upload).complete(done.map(({ partNumber, etag }) => ({ partNumber, etag }))); await R2.delete([`plans/${name}.front`, `plans/${name}.json`]); return { size: o.size }; });
    return { ...info, ...r, planMs: t1 - t0, dataMs: Date.now() - t1, requests: done.reduce((s, d) => s + d.requests, 0), again: done.filter((d) => d.attempt > 1).length };
  }
  async part(i, ctx, info, url, name) {
    if (i === 2 && ctx.attempt === 1) throw new Error("the line broke (made on purpose)");
    const a = i * PART, b = Math.min(info.size, a + PART), out = new Uint8Array(b - a);
    const { map, dataAt } = await (await this.env.R2.get(`plans/${name}.json`)).json();
    if (map[0][0] > a) { const f = new Uint8Array(await (await this.env.R2.get(`plans/${name}.front`)).arrayBuffer()); out.set(f.subarray(a, Math.min(f.length, b))); }
    const need = map.filter(([at, , l]) => at < b && at + l > a).map(([at, o, l]) => { const s = Math.max(at, a), e = Math.min(at + l, b); return { s, o: o + s - at, l: e - s }; });
    const { out: reqs } = requests(need.map((n) => [n.o, n.l]), b - a, 0.05, PART);
    const queue = [...reqs]; const work = async () => { for (let q; (q = queue.shift()); ) {
      const r = await fetch(url, { headers: { range: `bytes=${dataAt + q.o}-${dataAt + q.end - 1}`, "if-match": info.etag } });
      if (r.status === 412) throw new Error("the source changed"); if (r.status !== 206) throw new Error(`answered ${r.status}`);
      const bytes = new Uint8Array(await r.arrayBuffer()); if (bytes.length !== q.end - q.o) throw new Error("cut short");
      for (const n of need) if (n.o >= q.o && n.o < q.end) out.set(bytes.subarray(n.o - q.o, n.o - q.o + n.l), n.s - a); } };
    await Promise.all([work(), work()]);
    const p = await this.env.R2.resumeMultipartUpload(`maps/${name}.pmtiles`, info.upload).uploadPart(i + 1, out);
    return { ...p, requests: reqs.length, attempt: ctx.attempt };
  }
}
export class Assets extends WorkflowEntrypoint {
  async run(event, step) {
    const base = "https://protomaps.github.io/basemaps-assets/"; const fonts = ["Noto Sans Regular", "Noto Sans Medium", "Noto Sans Italic"]; let total = 0, files = 0;
    const take = async (names) => { let n = 0; const q = [...names]; const w = async () => { for (let f; (f = q.shift()); ) { const r = await fetch(base + f.split("/").map(encodeURIComponent).join("/")); if (!r.ok) throw new Error(`${f} ${r.status}`); const b = await r.arrayBuffer(); await this.env.R2.put("assets/" + f, b); n += b.byteLength; } }; await Promise.all([w(), w(), w(), w(), w(), w()]); return n; };
    for (const f of fonts) { total += await step.do(f, () => take(Array.from({ length: 256 }, (_, i) => `fonts/${f}/${i * 256}-${i * 256 + 255}.pbf`))); files += 256; }
    total += await step.do("icons", () => take(["light", "light@2x"].flatMap((n) => [`sprites/v4/${n}.json`, `sprites/v4/${n}.png`])));
    return { files: files + 4, MB: total / 1e6 };
  }
}
// One archive: keeps its directories awake, answers tiles out of R2.
export class Archive extends DurableObject {
  async tile(name, z, x, y) {
    this.reads ??= 0; const self = this;
    this.pm ??= new PMTiles({ getKey: () => name, async getBytes(o, l) { self.reads++; const r = await self.env.R2.get(`maps/${name}.pmtiles`, { range: { offset: o, length: l } }); return { data: await r.arrayBuffer(), etag: r.etag }; } });
    const before = this.reads, t = await this.pm.getZxy(z, x, y); return { data: t?.data, reads: this.reads - before };
  }
}
// ---- the person's own data: one object for each square of zoom 8, and one for everything above
const lonx = (l) => (l + 180) / 360, laty = (l) => { const s = Math.sin((l * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const PIECE = 8;
const boxOf = (g) => { let b = [2, 2, -1, -1]; const go = (c) => { if (typeof c[0] === "number") { const x = lonx(c[0]), y = laty(c[1]); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; } else c.forEach(go); }; go(g.coordinates); return b; };
const piecesOf = (b) => { const n = 2 ** PIECE, m = 64 / 4096 / 1, o = []; for (let x = Math.floor(b[0] * n - m); x <= Math.floor(b[2] * n + m); x++) for (let y = Math.floor(b[1] * n - m); y <= Math.floor(b[3] * n + m); y++) o.push(`${x}-${y}`); return o; };
export class Data extends DurableObject {
  constructor(c, e) { super(c, e); this.sql = c.storage.sql;
    this.sql.exec("create table if not exists f(id text primary key, x0 real,y0 real,x1 real,y1 real, geo text, cell int)"); this.sql.exec("create index if not exists fc on f(cell)");
    this.sql.exec("create table if not exists t(z int,x int,y int,data blob, primary key(z,x,y)) without rowid"); }
  // cells of zoom 14 on a Z-order curve: a tile is one run of them
  cell(x, y, z = 14) { let c = 0; for (let i = z - 1; i >= 0; i--) c = c * 4 + (((y >> i) & 1) << 1 | ((x >> i) & 1)); return c; }
  put(list) { const touched = []; this.ctx.storage.transactionSync(() => { for (const f of list) { const old = [...this.sql.exec("select x0,y0,x1,y1 from f where id=?", f.id)][0]; if (old) touched.push([old.x0, old.y0, old.x1, old.y1]);
      if (f.geometry === null) { this.sql.exec("delete from f where id=?", f.id); continue; }
      const b = boxOf(f.geometry); touched.push(b); const n = 2 ** 14; this.sql.exec("insert or replace into f values(?,?,?,?,?,?,?)", f.id, ...b, JSON.stringify(f), this.cell(Math.floor(((b[0] + b[2]) / 2) * n), Math.floor(((b[1] + b[3]) / 2) * n))); } });
    let dropped = 0; if (list.length < 100) for (const b of touched) for (let z = PIECE; z <= 16; z++) { const n = 2 ** z, m = 64 / 4096; for (let x = Math.floor(b[0] * n - m); x <= Math.floor(b[2] * n + m); x++) for (let y = Math.floor(b[1] * n - m); y <= Math.floor(b[3] * n + m); y++) dropped += this.sql.exec("delete from t where z=? and x=? and y=?", z, x, y).rowsWritten ? 1 : 0; } else this.sql.exec("delete from t");
    return dropped; }
  tile(z, x, y) {
    const kept = [...this.sql.exec("select data from t where z=? and x=? and y=?", z, x, y)][0]; if (kept) return { data: kept.data, kept: true };
    const n = 2 ** z, m = 64 / 4096, k = 14 - z; let rows;
    // features are found by the cell of their middle; +1 cell around for those that reach in
    const ranges = []; if (k >= 0) { const len = 4 ** k; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const c = this.cell(x + dx, y + dy, z) * len; ranges.push([c, c + len]); } } else { const s = -k; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const c = this.cell((x >> s) + dx, (y >> s) + dy); ranges.push([c, c + 1]); } }
    const a = [(x - m) / n, (y - m) / n, (x + 1 + m) / n, (y + 1 + m) / n]; rows = ranges.flatMap(([p, q]) => [...this.sql.exec("select geo from f where cell>=? and cell<? and x0<=? and x1>=? and y0<=? and y1>=?", p, q, a[2], a[0], a[3], a[1])]);
    const data = GeoJSONVT(rows.map((r) => JSON.parse(r.geo)), z, x, y); this.sql.exec("insert or replace into t values(?,?,?,?)", z, x, y, data); return { data, features: rows.length };
  }
  count() { return this.sql.exec("select count(*) c, (select count(*) from t) t from f").one(); }
}
export default { async fetch(req, env, ctx) {
  const u = new URL(req.url), p = decodeURIComponent(u.pathname).split("/").slice(1); let m;
  if (p[0] === "start") { const w = await env[p[1]].create({ params: await req.json() }); return new Response(w.id); }
  if (p[0] === "status") return Response.json(await (await env[p[1]].get(p[2])).status());
  if (p[0] === "tiles") { const [, name, z, x, y] = p; const t = await env.ARCHIVE.getByName(name).tile(name, +z, +x, +y); return new Response(t.data ?? null, { status: t.data ? 200 : 204, headers: { "content-type": "application/x-protobuf", "x-reads": "" + t.reads } }); }
  if (p[0] === "data" && req.method === "POST") { const list = await req.json(), by = new Map(); for (const f of list) for (const k of f.pieces ?? piecesOf(boxOf(f.geometry))) by.has(k) ? by.get(k).push(f) : by.set(k, [f]); const r = await Promise.all([...by].map(([k, l]) => env.DATA.getByName(k).put(l))); return Response.json({ pieces: [...by.keys()], dropped: r }); }
  if (p[0] === "data") { const [, z, x, y] = p.map(Number); const k = z - PIECE; if (k < 0) return new Response(null, { status: 204 }); const t = await env.DATA.getByName(`${x >> k}-${y >> k}`).tile(z, x, y); return new Response(t.data, { headers: { "content-type": "application/x-protobuf", "x-kept": "" + !!t.kept, "x-features": "" + t.features } }); }
  if (p[0] === "count") return Response.json(await env.DATA.getByName(p[1]).count());
  if (req.method === "PUT") { await env.R2.put("page/" + p.join("/"), await req.arrayBuffer()); return new Response("ok"); }
  const o = await env.R2.get((p[0] === "assets" ? "" : "page/") + p.join("/")); if (!o) return new Response("no " + u.pathname, { status: 404 });
  const ext = u.pathname.split(".").pop(); return new Response(o.body, { headers: { "content-type": { html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", png: "image/png" }[ext] ?? "application/octet-stream" } });
} };
