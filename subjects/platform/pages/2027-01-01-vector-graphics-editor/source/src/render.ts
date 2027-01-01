// Draws a scene with PixiJS: one container for each object, drawn anew only when the object changes
// or the zoom has doubled since.
import "pixi.js/unsafe-eval";
import { Application, Container, Graphics, GraphicsContext, Matrix as PMatrix, Mesh, MeshGeometry, Text, Texture } from "pixi.js";
import { type Box, boxOf, inv, type Matrix, mul, scale } from "./matrix.js";
import { boundsOf, flat, kindOf, type Op, FONT } from "./kinds.js";
import type { Change, Node, Scene } from "./scene.js";
import RBush from "rbush";
import Tess2 from "tess2";

interface Item { minX: number; minY: number; maxX: number; maxY: number; id: string }
interface Shown { box: Container; art?: Container; at: number; node?: Node }
export function trace(g: GraphicsContext, ops: readonly Op[], k: number) {
  for (const o of ops) {
    if (o[0] === "M") g.moveTo(o[1] * k, o[2] * k); else if (o[0] === "L") g.lineTo(o[1] * k, o[2] * k);
    else if (o[0] === "Q") g.quadraticCurveTo(o[1] * k, o[2] * k, o[3] * k, o[4] * k); else if (o[0] === "C") g.bezierCurveTo(o[1] * k, o[2] * k, o[3] * k, o[4] * k, o[5] * k, o[6] * k); else g.closePath();
  }
}
const dashed = (ops: readonly Op[], dash: number[]): Op[] => {
  const out: Op[] = []; let on = true, left = dash[0], i = 0;
  for (const r of flat(ops)) { if (!r.length) continue; out.push(["M", r[0].x, r[0].y]); for (let j = 1; j < r.length; j++) { let a = r[j - 1]; const b = r[j]; for (;;) { const d = Math.hypot(b.x - a.x, b.y - a.y); if (d <= left) { if (on) out.push(["L", b.x, b.y]); left -= d; break; } a = { x: a.x + (b.x - a.x) * left / d, y: a.y + (b.y - a.y) * left / d }; out.push(on ? ["L", a.x, a.y] : ["M", a.x, a.y]); on = !on; left = dash[++i % dash.length]; } } }
  return out;
};
/** An area as triangles that never lie over one another, by SVG's two rules: PixiJS's own fill takes
 * neither an outline that crosses itself (a loop of ink) nor holes it isn't told of. */
export function area(ops: readonly Op[], k: number, rule: "nonzero" | "evenodd", color: string, steps: number): Mesh | undefined {
  const contours = flat(ops, steps).filter((r) => r.length > 2).map((r) => r.flatMap((p) => [p.x * k, p.y * k])); if (!contours.length) return;
  const t = Tess2.tesselate({ contours, windingRule: rule === "nonzero" ? Tess2.WINDING_NONZERO : Tess2.WINDING_ODD, elementType: Tess2.POLYGONS, polySize: 3, vertexSize: 2 }); if (!t?.elements.length) return;
  const m = new Mesh({ geometry: new MeshGeometry({ positions: new Float32Array(t.vertices), uvs: new Float32Array(t.vertices.length), indices: new Uint32Array(t.elements) }), texture: Texture.WHITE }); m.tint = color; return m;
}

export class View {
  readonly app = new Application(); readonly root = new Container(); readonly below = new Container();
  x = 0; y = 0; zoom = 1; readonly index = new RBush<Item>();
  #items = new Map<string, Item>(); #shown = new Map<string, Shown>(); #off = () => {};
  /** Objects by those that follow them: arrows by what they join. */
  #followers = new Map<string, Set<string>>();
  scene!: Scene; redrawn = 0; writing: string | undefined;
  async start(host: HTMLElement) {
    await this.app.init({ resizeTo: host, antialias: true, backgroundAlpha: 0, resolution: devicePixelRatio, autoDensity: true, preference: "webgl", autoStart: false, sharedTicker: false });
    this.app.ticker.stop(); this.app.stage.eventMode = "none";
    host.prepend(this.app.canvas); this.app.stage.addChild(this.below, this.root);
  }
  get size() { return this.app.screen; }
  open(scene: Scene) {
    this.#off(); for (const s of this.#shown.values()) s.box.destroy({ children: true });
    this.root.removeChildren(); this.#shown.clear(); this.#items.clear(); this.#followers.clear(); this.index.clear(); this.scene = scene;
    this.#took([...scene.under(null)].map((after) => ({ id: after.id, after })));
    const l = (c: Change[]) => this.#took(c); scene.listeners.add(l); this.#off = () => scene.listeners.delete(l);
  }
  toWorld(x: number, y: number) { return { x: (x - this.x) / this.zoom, y: (y - this.y) / this.zoom }; }
  get matrix(): Matrix { return [this.zoom, 0, 0, this.zoom, this.x, this.y]; }
  get seen(): Box { const a = this.toWorld(0, 0); return { ...a, w: this.size.width / this.zoom, h: this.size.height / this.zoom }; }
  in(b: Box): Node[] { return this.index.search({ minX: b.x, minY: b.y, maxX: b.x + b.w, maxY: b.y + b.h }).map((i) => this.scene.get(i.id)!).filter(Boolean); }
  fit(b: Box, pad = 48) { const { width, height } = this.size; this.zoom = Math.min((width - pad * 2) / b.w, (height - pad * 2) / b.h); this.x = width / 2 - (b.x + b.w / 2) * this.zoom; this.y = height / 2 - (b.y + b.h / 2) * this.zoom; }

  #took(changes: Change[]) {
    const dirty = new Set<string>(), parents = new Set<string | null>();
    for (const { id, before, after } of changes) {
      if (!before || !after || before.parent !== after.parent || before.order !== after.order) { parents.add(before?.parent ?? null); parents.add(after?.parent ?? null); }
      if (after) { dirty.add(id); for (const f of kindOf(after).follows?.(after) ?? []) { let s = this.#followers.get(f); if (!s) this.#followers.set(f, s = new Set()); s.add(id); } }
      else { const s = this.#shown.get(id); if (s) { if (kindOf(s.node!).holds) s.box.removeChildren(); s.box.destroy({ children: true }); } this.#shown.delete(id); const i = this.#items.get(id); if (i) this.index.remove(i); this.#items.delete(id); }
      if (before && after && before.m !== after.m) for (const c of this.scene.under(id)) dirty.add(c.id);
    }
    for (const id of [...dirty]) { for (const f of this.#followers.get(id) ?? []) dirty.add(f); for (let p = this.scene.get(id)?.parent; p; p = this.scene.get(p)?.parent) for (const f of this.#followers.get(p) ?? []) dirty.add(f); }
    for (const id of dirty) {
      const n = this.scene.get(id); if (!n) continue;
      let s = this.#shown.get(id); if (!s) this.#shown.set(id, s = { box: new Container(), at: 0 });
      s.box.setFromMatrix(new PMatrix(...n.m)); s.box.visible = !n.hidden; s.box.alpha = n.style?.opacity ?? 1;
      if (s.node?.props !== n.props || s.node?.style !== n.style || kindOf(n).follows) s.at = 0;
      s.node = n;
      if (kindOf(n).holds) continue;
      const b = boundsOf(n, this.scene), old = this.#items.get(id); if (old) this.index.remove(old);
      if (b) { const w = (n.style?.width ?? 0) / 2 + 1, i = { minX: b.x - w, minY: b.y - w, maxX: b.x + b.w + w, maxY: b.y + b.h + w, id }; this.#items.set(id, i); changes.length > 5000 ? 0 : this.index.insert(i); }
    }
    if (changes.length > 5000) { this.index.clear(); this.index.load([...this.#items.values()]); }
    for (const p of parents) {
      const box = p ? this.#shown.get(p)?.box : this.root; if (!box) continue;
      const kids = this.scene.children(p).map((c) => this.#shown.get(c.id)!.box); box.removeChildren(); if (kids.length) box.addChild(...kids);
    }
  }
  /** Draws what is seen, at a fineness that suits the zoom. */
  frame() {
    const k = 2 ** Math.ceil(Math.log2(this.zoom * 1.01)), v = this.seen, now = this.index.search({ minX: v.x, minY: v.y, maxX: v.x + v.w, maxY: v.y + v.h }); this.redrawn = 0;
    const see = new Set(now.map((i) => i.id));
    for (const [id, s] of this.#shown) {
      const n = s.node!; if (kindOf(n).holds) continue;
      const on = see.has(id) && !n.hidden && id !== this.writing; s.box.visible = on; if (!on || s.at === k) continue;
      s.at = k; this.redrawn++; s.art?.destroy({ children: true }); s.art = this.#draw(n, k); s.box.addChild(s.art);
    }
    this.root.setFromMatrix(new PMatrix(...this.matrix)); this.app.render();
  }
  #draw(n: Node, k: number): Container {
    const kind = kindOf(n), y = n.style ?? {};
    if (kind.text) {
      const t = kind.text(n), r = Math.min(8, Math.max(1, k * devicePixelRatio)), g = new Container();
      t.lines.forEach((line, i) => { if (!line.trim()) return; const x = new Text({ text: line.trimEnd(), resolution: r, style: { fontFamily: FONT.split(",").map((f) => f.trim().replace(/'/g, "")), fontSize: t.size, fontWeight: String(n.props.weight ?? 400) as any, fill: y.fill ?? "#111", lineHeight: t.height } }); x.anchor.x = t.align === "center" ? 0.5 : t.align === "right" ? 1 : 0; x.position.set(t.align === "center" ? t.width / 2 : t.align === "right" ? t.width : 0, i * t.height); g.addChild(x); });
      return g;
    }
    const d = kind.draw(n, this.scene), box = new Container(), g = new Graphics(), c = g.context; box.scale.set(1 / k);
    const put = (m?: Mesh) => { if (m) box.addChild(m); }, steps = Math.max(8, Math.min(64, Math.round(14 * Math.sqrt(k))));
    if (d.paint === "ink") { put(area(d.ops, k, "nonzero", y.stroke ?? "#111", 1)); return box; }
    if (y.fill && y.fill !== "none" && n.kind !== "arrow") put(area(d.ops, k, "evenodd", y.fill, steps));
    if (y.stroke && y.stroke !== "none" && (y.width ?? 1) > 0) { c.beginPath(); trace(c, y.dash ? dashed(d.ops, y.dash) : d.ops, k); c.stroke({ color: y.stroke, width: (y.width ?? 1) * k, join: "round", cap: "round" }); }
    if (d.head) { c.beginPath(); trace(c, d.head, k); c.fill({ color: y.stroke ?? "#111" }); }
    box.addChild(g); return box;
  }
}
export { boxOf, inv, mul, scale };
