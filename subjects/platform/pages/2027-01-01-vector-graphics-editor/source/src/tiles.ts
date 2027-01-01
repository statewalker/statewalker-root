// A layer with very many areas: kept whole, drawn from tiles, and edited one by one as ordinary
// objects. A tile's shapes are cut and simplified, so they are only ever drawn.
import { GeoJSONVT } from "@maplibre/geojson-vt";
import RBush from "rbush";
import { Container, Graphics, Mesh, MeshGeometry, Texture } from "pixi.js";
import earcut from "earcut";
import type { Box, Point } from "./matrix.js";
import { inside } from "./kinds.js";
export interface Area { id: number; rings: number[][][]; color: number }
interface Item { minX: number; minY: number; maxX: number; maxY: number; id: number }
const EXTENT = 4096, BUFFER = 32;
export const COLORS = [0xd9b48f, 0xc98f6b, 0xe6d3b3, 0x9fb7a5, 0x86a8b8];
/** A ring's line, without the edges that the cut made: those lie on the tile's border. */
const border = (g: Graphics, r: number[][]) => { let pen = false; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], cut = [0, 1].some((j) => a[j] === b[j] && (a[j] <= -BUFFER || a[j] >= EXTENT + BUFFER)); if (cut) { pen = false; continue; } if (!pen) g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); pen = true; } };
export class TileLayer {
  readonly box = new Container(); readonly areas = new Map<number, Area>(); readonly index = new RBush<Item>();
  #items = new Map<number, Item>(); #vt!: GeoJSONVT; #tiles = new Map<string, { box: Container; used: number; n: number }>(); #clock = 0;
  built = { ms: 0 }; lastEdit = 0; drawnTiles = 0; drawnAreas = 0;
  /** `size`: the side of the square that holds them all, in the units of the world. */
  constructor(readonly size: number, areas: readonly Area[], readonly maxZoom = 12) {
    const t = performance.now(); for (const a of areas) { this.areas.set(a.id, a); this.#items.set(a.id, this.#item(a)); }
    this.index.load([...this.#items.values()]);
    this.#vt = new GeoJSONVT({ type: "FeatureCollection", features: areas.map((a) => this.#feature(a)) } as any, { maxZoom, indexMaxZoom: 4, indexMaxPoints: 20000, tolerance: 2, extent: EXTENT, buffer: BUFFER, updateable: true, coordinates: "unitSquare", wrap: false } as any);
    this.built.ms = performance.now() - t;
  }
  #item(a: Area): Item { let x = Infinity, y = Infinity, X = -Infinity, Y = -Infinity; for (const [p, q] of a.rings[0]) { x = Math.min(x, p); y = Math.min(y, q); X = Math.max(X, p); Y = Math.max(Y, q); } return { minX: x, minY: y, maxX: X, maxY: Y, id: a.id }; }
  #feature(a: Area) { return { type: "Feature", id: a.id, properties: { c: a.color }, geometry: { type: "Polygon", coordinates: a.rings.map((r) => { const q = r.map(([x, y]) => [x / this.size, y / this.size]); q.push(q[0]); return q; }) } }; }
  find(p: Point): Area | undefined { return this.index.search({ minX: p.x, minY: p.y, maxX: p.x, maxY: p.y }).filter((i) => !this.#out.has(i.id)).map((i) => this.areas.get(i.id)!).find((a) => inside(a.rings.map((r) => r.map(([x, y]) => ({ x, y }))), p)); }
  /** Those that are objects now: the tiles they are in are drawn without them, and the index of all
   * the tiles, which takes longer the more areas there are, stays as it is until `change`. */
  readonly #out = new Set<number>();
  out(id: number, is: boolean) { const t = performance.now(); if (is) this.#out.add(id); else this.#out.delete(id); this.#again([this.#item(this.areas.get(id)!)]); this.lastEdit = performance.now() - t; }
  /** Writes changed areas into the tiles, all in one pass. */
  change(out: readonly number[], put: readonly Area[]) {
    const t = performance.now(), touched: Item[] = [];
    for (const id of out) { const i = this.#items.get(id); if (i) { touched.push(i); this.index.remove(i); this.#items.delete(id); this.areas.delete(id); } this.#out.delete(id); }
    for (const a of put) { const i = this.#item(a); touched.push(i); this.#items.set(a.id, i); this.index.insert(i); this.areas.set(a.id, a); }
    this.#vt.updateData({ remove: [...out], add: put.map((a) => this.#feature(a)) } as any);
    this.#again(touched);
    this.lastEdit = performance.now() - t;
  }
  #again(touched: readonly Item[]) {
    for (const [key, tile] of this.#tiles) {
      const [z, x, y] = key.split("/").map(Number), s = this.size / 2 ** z, edge = s / 64;
      if (touched.some((i) => i.maxX >= x * s - edge && i.minX <= (x + 1) * s + edge && i.maxY >= y * s - edge && i.minY <= (y + 1) * s + edge)) { tile.box.destroy({ children: true }); this.#tiles.delete(key); }
    }
  }
  #make(z: number, x: number, y: number) {
    const tile = this.#vt.getTile(z, x, y), box = new Container(), byColor = new Map<number, { p: number[]; i: number[] }>(), lines = new Graphics(); let n = 0;
    for (const f of (tile?.features ?? []) as any[]) {
      if (this.#out.has(f.id)) continue; n++; const c = f.tags.c as number; let g = byColor.get(c); if (!g) byColor.set(c, g = { p: [], i: [] });
      let data: number[] = [], holes: number[] = []; const base = g.p.length / 2, rings = f.geometry as number[][][];
      for (const r of rings) { if (data.length) holes.push(data.length / 2); for (const [a, b] of r) data.push(a, b); if (z >= 3) border(lines, r); }
      for (const i of earcut(data, holes)) g.i.push(base + i); for (const v of data) g.p.push(v);
    }
    for (const [c, { p, i }] of byColor) { const geometry = new MeshGeometry({ positions: new Float32Array(p), uvs: new Float32Array(p.length), indices: new Uint32Array(i) }); geometry.batchMode = "no-batch"; const m = new Mesh({ geometry, texture: Texture.WHITE }); m.tint = COLORS[c]; box.addChild(m); }
    if (n && z >= 3) { lines.stroke({ color: 0x6b5744, pixelLine: true, alpha: 0.7 }); box.addChild(lines); }
    const s = this.size / 2 ** z; box.position.set(x * s, y * s); box.scale.set(s / EXTENT); this.box.addChild(box); return { box, used: 0, n };
  }
  frame(v: Box, zoom: number) {
    this.#clock++; const z = Math.max(0, Math.min(this.maxZoom, Math.round(Math.log2((this.size * zoom) / 512)))), s = this.size / 2 ** z, last = 2 ** z - 1, c = (n: number) => Math.max(0, Math.min(last, Math.floor(n / s)));
    for (const t of this.#tiles.values()) t.box.visible = false; this.drawnTiles = this.drawnAreas = 0;
    if (v.x > this.size || v.y > this.size || v.x + v.w < 0 || v.y + v.h < 0) return;
    for (let x = c(v.x); x <= c(v.x + v.w); x++) for (let y = c(v.y); y <= c(v.y + v.h); y++) { const key = `${z}/${x}/${y}`; let t = this.#tiles.get(key); if (!t) this.#tiles.set(key, t = this.#make(z, x, y)); t.box.visible = true; t.used = this.#clock; this.drawnTiles++; this.drawnAreas += t.n; }
    if (this.#tiles.size > 160) for (const [key, t] of this.#tiles) if (t.used < this.#clock - 60) { t.box.destroy({ children: true }); this.#tiles.delete(key); }
  }
}
/** A made-up town: streets, blocks and houses in them. */
export function town(size: number, side: number): Area[] {
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), out: Area[] = [], cell = size / side; let id = 1;
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    if ((i % 9 === 0) || (j % 7 === 0) || Math.hypot(i - side * 0.62, j - side * 0.4) < side * 0.045 || Math.abs(j - side * 0.7 - Math.sin(i / side * 9) * side * 0.06) < side * 0.018) continue;
    const a = (Math.sin(i / side * 5) + Math.cos(j / side * 4)) * 0.25, w = cell * (0.55 + r() * 0.35), h = cell * (0.5 + r() * 0.4), cx = (i + 0.5) * cell, cy = (j + 0.5) * cell, cut = r() < 0.4 ? 0.35 + r() * 0.3 : 0;
    const p = cut ? [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h * (cut - 0.5)], [w * (0.5 - cut), h * (cut - 0.5)], [w * (0.5 - cut), h / 2], [-w / 2, h / 2]] : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    out.push({ id: id++, color: Math.floor(r() * r() * 5), rings: [p.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)])] });
  }
  return out;
}
