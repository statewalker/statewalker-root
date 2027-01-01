// A drawing in a Durable Object, given to the page in two ways: what is drawn as vector tiles, and all
// the rest as A2UI surfaces: which tiles and layers there are, the part in sight, what is selected,
// what can be dragged where, and the commands.
import "./widths.js";
import { DurableObject } from "cloudflare:workers";
import { serve, ui } from "@statewalker/webrun-views";
import { connectionViewId, DeclarativeViews, type DeclarativeType } from "@statewalker/webrun-views/declarative";
import { fromGeojsonVt } from "@maplibre/vt-pbf";
import { clipPolygon, clipPolyline } from "lineclip";
import { parse } from "opentype.js";
import { COMMANDS, frameOf, tops } from "../src/commands.js";
import { kindOf, type Op } from "../src/kinds.js";
import { type Box, boxOf, corners, I, type Point } from "../src/matrix.js";
import { type Node, Scene } from "../src/scene.js";
import { diagram, note } from "../src/samples.js";
import { begin, editor, type Grab, type Lifted } from "./hand.js";
import { type Letters, type Part, partsOf, SIZE, ZOOM } from "./parts.js";
import { deal, type Placed } from "./slots.js";
import regular from "./out/geist-400.ttf"; import semibold from "./out/geist-600.ttf";

const EXTENT = 8192, MAX = 18, NEAR = 64 * 16, FEW = 400;
const fonts: Record<string, any> = {}, glyphs = new Map<string, Op[]>();
const letters: Letters = (text, weight) => {
  const key = `${weight >= 600 ? 600 : 400} ${text}`; let o = glyphs.get(key); if (o) return o; const font = (fonts[key.slice(0, 3)] ??= parse(weight >= 600 ? semibold : regular));
  o = font.getPath(text, 0, 0, 1000).commands.map((c: any) => (c.type === "Z" ? ["Z"] : c.type === "Q" ? ["Q", c.x1 / 1000, c.y1 / 1000, c.x / 1000, c.y / 1000] : c.type === "C" ? ["C", c.x1 / 1000, c.y1 / 1000, c.x2 / 1000, c.y2 / 1000, c.x / 1000, c.y / 1000] : [c.type, c.x / 1000, c.y / 1000])) as Op[];
  if (glyphs.size > 3000) glyphs.clear(); glyphs.set(key, o); return o;
};
/** The layers of MapLibre's style for `count` slots: from the tiles, and above them, in the same slot, from what is dragged. */
function layers(count: number) {
  const shown = ["case", ["boolean", ["feature-state", "out"], false], 0, ["get", "o"]], size = (k: string) => ["interpolate", ["exponential", 2], ["zoom"], ...Array.from({ length: 23 }, (_, z) => [z, ["*", ["get", k], 2 ** (z - ZOOM)]]).flat()], out: any[] = [];
  for (let s = 0; s < count; s++) for (const source of ["drawing", "live"]) for (const pass of ["f", "l", "g", "t"]) {
    const from = source === "live" ? { source, filter: ["all", ["==", ["get", "s"], s], ["==", ["get", "pass"], pass]] } : { source, "source-layer": pass + s }, id = `${source}-${s}${pass}`, o = source === "live" ? ["get", "o"] : shown, off = { visibility: source === "live" ? "none" : "visible" };
    if (pass === "t") out.push({ id, type: "symbol", ...from, layout: { ...off, "text-field": ["get", "t"], "text-font": ["match", ["get", "b"], 1, ["literal", ["Geist Semibold"]], ["literal", ["Geist Regular"]]], "text-size": size("z"), "text-rotate": ["get", "r"], "text-rotation-alignment": "map", "text-pitch-alignment": "map", "text-allow-overlap": true, "text-ignore-placement": true, "text-padding": 0, "text-max-width": 1000, "text-letter-spacing": ["get", "e"] }, paint: { "text-color": ["get", "c"], "text-opacity": o } });
    else if (pass === "l") out.push({ id, type: "line", ...from, layout: { ...off, "line-join": "round", "line-cap": "round" }, paint: { "line-color": ["get", "c"], "line-width": size("w"), "line-opacity": o } });
    else out.push({ id, type: "fill", ...from, layout: off, paint: { "fill-color": ["get", "c"], "fill-opacity": o, "fill-antialias": false } });
  }
  return out;
}
const meets = (a: Box, b: Box) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;

class Drawing {
  scene: Scene; dealt!: ReturnType<typeof deal>; at = new Map<string, Placed>(); n = 0; tiles: string[] = []; #off = 0;
  constructor(readonly id: string, readonly sql: SqlStorage, sample: () => Scene) {
    this.scene = new Scene(); for (const r of sql.exec<{ node: string }>("SELECT node FROM nodes WHERE drawing = ?", id)) this.scene.put(JSON.parse(r.node));
    if (!this.scene.nodes.size) { this.scene = sample(); for (const n of this.scene.nodes.values()) this.#keep(n.id, n); } this.scene.forget(); this.#deal();
  }
  #keep(id: string, n?: Node) { if (n) this.sql.exec("INSERT OR REPLACE INTO nodes VALUES (?, ?, ?)", this.id, id, JSON.stringify(n)); else this.sql.exec("DELETE FROM nodes WHERE drawing = ? AND id = ?", this.id, id); }
  #deal() { this.dealt = deal(this.scene); this.at = new Map(this.dealt.all.map((p) => [p.id, p])); }
  find = (b: Box) => this.dealt.tree.search({ minX: b.x, minY: b.y, maxX: b.x + b.w, maxY: b.y + b.h }).map((p) => p.node);
  /** Runs `work`, writes what changed, and forgets the tiles that showed it. */
  change(work: () => void) {
    const nodes = new Map(this.scene.nodes), was = this.at; work(); const moved = new Set<string>();
    for (const [id, n] of this.scene.nodes) if (nodes.get(id) !== n) { moved.add(id); this.#keep(id, n); } for (const id of nodes.keys()) if (!this.scene.get(id)) this.#keep(id);
    this.#deal(); const boxes: Box[] = [], key = (p?: Placed) => p && JSON.stringify([p.box, p.slot]);
    for (const [id, p] of this.at) { const o = was.get(id); if (!o || o.node !== p.node || key(o) !== key(p)) { boxes.push(p.box); if (o) boxes.push(o.box); } } for (const [id, o] of was) if (!this.at.has(id)) boxes.push(o.box);
    const gone = new Set<string>(); for (const b of boxes) for (let z = 0; z <= MAX; z++) { const s = SIZE / 2 ** z, c = (v: number) => Math.max(0, Math.min(2 ** z - 1, Math.floor((v + SIZE / 2) / s))), e = s / 8; for (const r of this.sql.exec<{ x: number; y: number }>("DELETE FROM tiles WHERE drawing = ? AND z = ? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ? RETURNING x, y", this.id, z, c(b.x - e), c(b.x + b.w + e), c(b.y - e), c(b.y + b.h + e))) gone.add(`${z}/${r.x}/${r.y}`); }
    this.#off++; this.n++; this.tiles = [...gone];
  }
  async tile(z: number, x: number, y: number) {
    const had = this.sql.exec<{ data: ArrayBuffer }>("SELECT data FROM tiles WHERE drawing = ? AND z = ? AND x = ? AND y = ?", this.id, z, x, y).toArray()[0]; if (had) return had.data;
    const at = this.#off, data = await new Response(new Blob([this.cut(z, x, y) as any]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(); if (at === this.#off) this.sql.exec("INSERT OR REPLACE INTO tiles VALUES (?, ?, ?, ?, ?)", this.id, z, x, y, data); return data;
  }
  cut(z: number, x: number, y: number): Uint8Array {
    const u = SIZE / 2 ** z, k = 512 / u, q = EXTENT / u, ox = x * u - SIZE / 2, oy = y * u - SIZE / 2, out: Record<string, { features: any[] }> = {};
    const to = (p: Point): [number, number] => [(p.x - ox) * q, (p.y - oy) * q], whole = (ps: [number, number][]) => ps.map(([a, b]) => [Math.round(a), Math.round(b)]);
    const put = (p: Placed, t: Part) => {
      let type = 3, geometry: any[] = [];
      if (t.pass === "t") { const [a, b] = to(t.at); if (a < 0 || b < 0 || a >= EXTENT || b >= EXTENT || t.p.z * k < 0.6) return; type = 1; geometry = [[Math.round(a), Math.round(b)]]; }
      else if (t.pass === "l") { type = 2; const e = Math.min(8000, NEAR + (t.p.w * q) / 2 + 16); for (const l of t.lines) for (const c of clipPolyline(l.map(to), [-e, -e, EXTENT + e, EXTENT + e])) if (c.length > 1) geometry.push(whole(c as any)); }
      else for (const a of t.areas) for (const r of a) { const c = clipPolygon(r.map(to), [-NEAR, -NEAR, EXTENT + NEAR, EXTENT + NEAR]); if (c?.length > 2) { const w = whole(c as any); w.push(w[0]); geometry.push(w); } }
      if (geometry.length) (out[t.pass + p.slot] ??= { features: [] }).features.push({ type, geometry, tags: { id: p.id, ...t.p } });
    };
    const e = u / 8; for (const p of this.dealt.tree.search({ minX: ox - e, minY: oy - e, maxX: ox + u + e, maxY: oy + u + e }).sort((a, b) => a.i - b.i)) for (const t of partsOf(p.node, this.scene, k, letters)) put(p, t);
    return fromGeojsonVt(out as any, { version: 2, extent: EXTENT } as any);
  }
  get box(): Box { return boxOf(this.dealt.all.flatMap((p) => corners(I, p.box))); }
  /** What `ids` is made of, and what follows it. */
  lift(ids: string[], grab: Grab, inGroup?: string): Lifted | null {
    const e = editor(this.scene, ids, grab, inGroup, this.find), d = begin(e, grab); const reach = d?.reach?.(grab.at); d?.cancel?.(); if (!reach) { ids.splice(0, ids.length, ...e.selection); return null; } ids.splice(0, ids.length, ...e.selection);
    const moving = new Set<string>(), nodes = new Map<string, Node>(), add = (n?: Node) => { for (; n && !nodes.has(n.id); n = n.parent ? this.scene.get(n.parent) : undefined) nodes.set(n.id, n); }, all = (n: Node) => { add(n); if (kindOf(n).holds) for (const c of this.scene.children(n.id)) all(c); else moving.add(n.id); }; for (const i of ids) all(this.scene.get(i)!);
    for (const p of this.dealt.all) if (kindOf(p.node).follows?.(p.node).some((f) => nodes.has(f) && !this.scene.get(f)!.locked && [...moving].some((m) => { for (let q = this.scene.get(m); q; q = q.parent ? this.scene.get(q.parent) : undefined) if (q.id === f) return true; return false; }))) { add(p.node); moving.add(p.id); for (const f of kindOf(p.node).follows!(p.node)) { add(this.scene.get(f)); for (const c of this.scene.under(f)) add(c); } }
    return { grab, ids: [...ids], moving: [...moving].map((id) => ({ id, s: this.at.get(id)?.slot ?? 0 })), nodes: [...nodes.values()], reach };
  }
}

interface Ctx { get(id: string): Drawing; views: () => DeclarativeViews<Ctx>; origin: string; changed(id: string): Promise<void> }
/** What everybody sees of a drawing. */
const Board: DeclarativeType<Ctx> = {
  type: "drawing", data: ["title", "sources", "layers", "changed", "box"],
  async load(v, c) {
    const d = c.get(v.id); v.data.title = v.params.title; v.data.box = d.box; v.data.changed = { n: d.n, tiles: d.tiles };
    v.data.sources = { drawing: { type: "vector", tiles: [`${c.origin}/tiles/${v.id}/{z}/{x}/{y}${v.params.key ? `?key=${v.params.key}` : ""}`], minzoom: 0, maxzoom: MAX, promoteId: "id" }, live: { type: "geojson", data: { type: "FeatureCollection", features: [] } } };
    v.data.layers = layers(Math.max(d.dealt.count, v.data.layers?.length / 8 || 0));
  },
  components: () => [ui.component("root", "VectorMap", { sources: { "@path": "/sources" }, layers: { "@path": "/layers" }, changed: { "@path": "/changed" }, box: { "@path": "/box" }, title: { "@path": "/title" } })],
  actions: { /** Another address for the same tiles: for a key that ran out, or tiles kept elsewhere. */ async address({ object, input }) { object.params.key = input.key; }, async open({ object, by, context, input }) { const id = connectionViewId(object.id, by); await context.views().open({ id, type: "hand", of: object.id, client: by }, input.camera ? { camera: input.camera } : {}); } },
  watches: (v, uri) => uri === v.id,
};
/** Six thousand cards with a text, lying over one another by chance. */
const many = () => { const s = new Scene(); let seed = 5; const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647) / 2147483647) * n; for (let i = 0; i < 3000; i++) { const x = rnd(9000), y = rnd(6000), order = `a${String(i).padStart(5, "0")}`; s.put({ id: `r${i}`, kind: "rect", parent: null, order: order + "a", m: [1, 0, 0, 1, x, y], style: { fill: COLORS[i % 5], stroke: "#111214", width: 2 }, props: { w: 120, h: 60, r: 8 } }); s.put({ id: `t${i}`, kind: "text", parent: null, order: order + "b", m: [1, 0, 0, 1, x + 10, y + 10], style: { fill: i % 5 ? "#111214" : "#ffffff" }, props: { text: `Card number ${i}`, size: 14, w: 100 } }); } s.forget(); return s; };
const COLORS = ["#111214", "#ff4f00", "#ffb38f", "#c9d3d9", "#ffffff"];
const run = (name: string) => async ({ object: o, context: c, input }: any) => { const d = c.get(o.of), { base: _, ...args } = input; let ids: any; d.change(() => { ids = name === "undo" || name === "redo" ? void d.scene[name]() : d.scene.transact(() => COMMANDS[name].run(d.scene, { ids: o.data.selection, ...args })); }); if (Array.isArray(ids)) o.data.selection = ids; await c.changed(o.of); };
/** What one person has in hand: the part in sight, the selection, a drag. */
const Hand: DeclarativeType<Ctx> = {
  type: "hand", fields: ["camera"], data: ["selection", "frame", "lifted", "label"],
  async load(v, c) {
    const d = c.get(v.of!); v.data.selection = (v.data.selection ?? []).filter((i: string) => d.scene.get(i)); v.data.frame = v.data.selection.length ? frameOf(d.scene, v.data.selection) ?? null : null; v.data.lifted ??= null; v.fields.camera ??= null;
    const one = d.scene.get(v.data.selection[0]); v.data.label = !one ? "Nothing selected" : v.data.selection.length > 1 ? `${v.data.selection.length} objects` : (one.name ?? kindOf(one).title);
  },
  components: () => [
    ui.row("root", ["label", "duplicate", "front", "back", ...COLORS.map((_, i) => `c${i}`), "delete", "undo", "redo"], { align: "center" }), ui.text("label", { "@path": "/label" }),
    ...ui.button("duplicate", "Duplicate", "duplicate", { base: false }), ...ui.button("front", "To front", "order", { context: { to: "front" }, base: false }), ...ui.button("back", "To back", "order", { context: { to: "back" }, base: false }),
    ...COLORS.flatMap((fill, i) => ui.button(`c${i}`, ["Black", "Orange", "Peach", "Grey", "White"][i], "style", { context: { style: { fill } }, base: false })), ...ui.button("delete", "Delete", "delete", { base: false }), ...ui.button("undo", "Undo", "undo", { base: false }), ...ui.button("redo", "Redo", "redo", { base: false }),
  ],
  actions: {
    async grab({ object: o, context: c, input }) { const ids = [...o.data.selection]; o.data.lifted = c.get(o.of!).lift(ids, input.grab); o.data.selection = ids; },
    async keys({ object: o, context: c, input }) { const l = o.data.lifted as Lifted | null; if (!l) return; const e = editor(c.get(o.of!).scene, l.ids, l.grab, undefined, c.get(o.of!).find), d = begin(e, l.grab), reach = d?.reach?.(input.keys); d?.cancel?.(); if (reach) o.data.lifted = { ...l, reach }; },
    async drop({ object: o, context: c, input }) { const l = o.data.lifted as Lifted | null, d = c.get(o.of!); o.data.lifted = null; if (!l || !input.at) return; d.change(() => { const e = editor(d.scene, l.ids, l.grab, undefined, d.find), g = begin(e, l.grab); g?.move?.(input.at); g?.end?.(input.at, true); o.data.selection = e.selection; }); await c.changed(o.of!); },
    async select({ object: o, context: c, input }) { const d = c.get(o.of!); if (input.box) { const b = input.box as Box, found = new Set<string>(); for (const n of d.find(b)) { if (d.scene.is("locked", n)) continue; let t = n; for (let p = n.parent ? d.scene.get(n.parent) : undefined; p && p.kind !== "layer"; p = p.parent ? d.scene.get(p.parent) : undefined) t = p; if (meets(b, d.at.get(n.id)!.box)) found.add(t.id); } o.data.selection = tops(d.scene, [...found]).map((n) => n.id); } else o.data.selection = input.ids ?? []; },
    duplicate: run("duplicate"), order: run("order"), style: run("style"), delete: run("delete"), transform: run("transform"), create: run("create"), undo: run("undo"), redo: run("redo"),
  },
};
export class Boards extends DurableObject {
  #all = new Map<string, Drawing>(); #views?: DeclarativeViews<Ctx>; #ready?: Promise<unknown>;
  constructor(ctx: DurableObjectState, env: unknown) { super(ctx, env as never); ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS nodes (drawing TEXT, id TEXT, node TEXT, PRIMARY KEY (drawing, id)) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS tiles (drawing TEXT, z INTEGER, x INTEGER, y INTEGER, data BLOB, PRIMARY KEY (drawing, z, x, y)) WITHOUT ROWID"); }
  #get = (id: string) => { let d = this.#all.get(id); if (!d) this.#all.set(id, d = new Drawing(id, this.ctx.storage.sql, id === "note" ? note : id === "many" ? many : diagram)); return d; };
  #open(origin: string) {
    const views: DeclarativeViews<Ctx> = (this.#views ??= new DeclarativeViews<Ctx>({ types: (t) => ({ drawing: Board, hand: Hand })[t], context: { get: this.#get, origin, views: () => views, changed: (id) => views.resourceChanged(id) } }));
    return (this.#ready ??= Promise.all([views.open({ id: "note", type: "drawing", params: { title: "A note" } }), views.open({ id: "diagram", type: "drawing", params: { title: "A diagram" } }), views.open({ id: "many", type: "drawing", params: { title: "Many cards" } })]));
  }
  async fetch(q: Request) {
    const u = new URL(q.url), p = u.pathname.split("/").slice(1); await this.#open(u.origin);
    if (p[0] === "tiles") { const t = performance.now(), data = await this.#get(p[1]).tile(+p[2], +p[3], +p[4]); return new Response(data, { encodeBody: "manual", headers: { "content-encoding": "gzip", "content-type": "application/x-protobuf", "cache-control": "no-store", "access-control-allow-origin": "*" } }); }
    if (p[0] === "stats") { const d = this.#get(p[1]); const s = performance.now(); for (let i = 0; i < 20; i++) deal(d.scene); return Response.json({ objects: d.dealt.all.length, slots: d.dealt.count }); }
    if (q.headers.get("upgrade") !== "websocket") return new Response("?", { status: 404 });
    const { 0: page, 1: own } = new WebSocketPair(); own.accept(); const me = u.searchParams.get("me")!;
    const off = serve(this.#views!.hub, { postMessage: (m) => own.send(m), addEventListener: (_, l) => own.addEventListener("message", (e) => l({ data: e.data })) }, { clientId: () => me });
    own.addEventListener("close", () => { off(); this.#views!.disconnected(me); }); return new Response(null, { status: 101, webSocket: page });
  }
}
export default { fetch: (r: Request, env: any) => env.BOARDS.get(env.BOARDS.idFromName("one")).fetch(r) };
