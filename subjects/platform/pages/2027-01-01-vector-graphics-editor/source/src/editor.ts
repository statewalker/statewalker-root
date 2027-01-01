import { COMMANDS, frameOf, tops } from "./commands.js";
import { at, type Box, boxOf, corners, I, inv, type Matrix, mul, type Point } from "./matrix.js";
import { type Sub, kindOf, flat, FONT, boundsOf, arrowTip } from "./kinds.js";
import { View } from "./render.js";
import { type Node, Scene, type Style } from "./scene.js";
import { arrowEnd, byHandle, type Drag, type Press, TOOLS } from "./tools.js";
import type { Reach } from "./reach.js";
import type { Area, TileLayer } from "./tiles.js";

const SIDES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
export class Editor {
  readonly view = new View(); scene = new Scene(); tiles: TileLayer | undefined; selection: string[] = []; inGroup: string | undefined; layer: string | null = null; tool = "select";
  paint: Style = { fill: "#ffb38f", stroke: "#111214", width: 2 }; inkColor = "#1f47b5"; last: { name: string; args: any } | undefined; hint = ""; guides: { x?: number; y?: number }[] = []; marquee: Box | undefined; target: string | undefined; /** What can be reached, where somebody else worked it out. */ given: Reach | undefined; anchor: { s: number; i: number } | undefined;
  listeners = new Set<() => void>(); #lifted = new Map<string, { area: Area; node: Node; touched: boolean }>(); #drag: { d: Drag; a: Press; far: boolean } | undefined; #asked = false; #fingers = new Map<number, Point>(); #pinch: { d: number; zoom: number; c: Point } | undefined; frameMs = 0; field: HTMLTextAreaElement | undefined; space = false;
  constructor(readonly host: HTMLElement, readonly over: SVGSVGElement) {}
  async start() {
    await this.view.start(this.host); const o = this.over;
    o.addEventListener("pointerdown", (e) => this.#down(e)); o.addEventListener("pointermove", (e) => this.#move(e)); o.addEventListener("pointerup", (e) => this.#up(e)); o.addEventListener("pointercancel", (e) => { this.#fingers.delete(e.pointerId); this.cancel(); });
    o.addEventListener("wheel", (e) => { e.preventDefault(); const r = o.getBoundingClientRect(); if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 50 && !e.deltaX) this.zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), e.clientX - r.left, e.clientY - r.top); else { this.view.x -= e.deltaX; this.view.y -= e.deltaY; this.changed(); } }, { passive: false });
    new ResizeObserver(() => { this.view.app.resize(); this.changed(); }).observe(this.host);
  }
  open(scene: Scene, layer: string | null, tiles?: TileLayer) { this.stopWriting(); this.view.below.removeChildren(); this.scene = scene; this.tiles = tiles; if (tiles) this.view.below.addChild(tiles.box); this.selection = []; this.inGroup = this.anchor = undefined; this.#lifted.clear(); this.layer = layer; this.tool = "select"; this.view.open(scene); scene.listeners.add(() => this.changed()); this.changed(); }
  /** Something changed: drawn once in the next frame. */
  changed() { if (this.#asked) return; this.#asked = true; requestAnimationFrame(() => { this.#asked = false; const t = performance.now(); this.tiles?.frame(this.view.seen, this.view.zoom); const v = this.view; v.below.scale.set(v.zoom); v.below.position.set(v.x, v.y); this.#handles(); v.frame(); this.frameMs = performance.now() - t; for (const l of this.listeners) l(); }); }
  now(name: string, args: any): string[] { this.last = { name, args }; return (this.scene.transact(() => COMMANDS[name].run(this.scene, args)) as string[]) ?? []; }
  async run(name: string, args: any = {}) { this.stopWriting(); const a = { ids: this.selection, ...args }; this.last = { name, args: a }; this.touched(a.ids ?? []); const r = COMMANDS[name].run.constructor.name === "AsyncFunction" || name === "combine" ? await COMMANDS[name].run(this.scene, a) : this.scene.transact(() => COMMANDS[name].run(this.scene, a)); if (Array.isArray(r)) this.select(r); this.changed(); }
  select(ids: readonly string[]) { this.selection = [...new Set(ids)].filter((i) => this.scene.get(i)); this.#drop(); this.changed(); }
  take(tool: string) { if (this.tool !== tool) { const was = this.tool; this.tool = tool; TOOLS[was].leave?.(this); } this.over.style.cursor = TOOLS[tool].cursor; this.changed(); }
  edit(n: Node, work: (subs: Sub[]) => void) { const subs = structuredClone(n.props.subs); work(subs); this.touched([n.id]); this.scene.patch(n.id, { props: { ...n.props, subs } }); }
  undo() { this.stopWriting(); this.scene.undo(); this.select(this.selection); } redo() { this.scene.redo(); this.select(this.selection); }
  zoomBy(k: number, x = this.view.size.width / 2, y = this.view.size.height / 2) { const v = this.view, z = Math.max(0.0005, Math.min(256, v.zoom * k)); k = z / v.zoom; v.x = x - (x - v.x) * k; v.y = y - (y - v.y) * k; v.zoom = z; this.changed(); }
  fitAll(ids?: readonly string[]) { const bs = ids?.length ? ids.map((i) => boundsOf(this.scene.get(i)!, this.scene)) : this.scene.children(null).map((n) => boundsOf(n, this.scene)), b = boxOf(bs.filter((q): q is Box => !!q).flatMap((q) => corners(I, q))); if (ids?.length || !this.tiles) this.view.fit(b, Math.min(48, this.view.size.width * 0.05)); this.changed(); }

  // ── tiles: an area becomes an object while it is worked on ─────────────────────────────────
  lift(p: Point): Node | undefined {
    const a = this.tiles?.find(p); if (!a) return; const b = boxOf(a.rings[0].map(([x, y]) => ({ x, y }))), id = `house-${a.id}`;
    this.scene.quiet(() => { this.scene.put({ id, kind: "path", parent: "changed", order: this.scene.above("changed"), m: [1, 0, 0, 1, b.x, b.y], name: `House ${a.id}`, style: { fill: ["#d9b48f", "#c98f6b", "#e6d3b3", "#9fb7a5", "#86a8b8"][a.color], stroke: "#6b5744", width: 0.6 }, props: { subs: a.rings.map((r) => ({ closed: true, points: r.map(([x, y]) => ({ x: x - b.x, y: y - b.y })) })) } }); });
    this.#lifted.set(id, { area: a, node: this.scene.get(id)!, touched: false }); this.tiles!.out(a.id, true); return this.scene.get(id);
  }
  touched(ids: readonly string[]) { for (const i of ids) { const l = this.#lifted.get(i); if (l) l.touched = true; } }
  /** What was taken out and not changed goes back. */
  #drop() { if (this.#drag) return; for (const [id, l] of this.#lifted) if (!l.touched && !this.selection.includes(id) && this.scene.get(id) === l.node) { this.#lifted.delete(id); this.scene.quiet(() => this.scene.remove(id)); this.tiles!.out(l.area.id, false); } }
  /** Writes the changed objects into the tiles: after that they can't be taken back. */
  bake() { const put: Area[] = [], out: number[] = []; this.selection = []; this.scene.quiet(() => { for (const [id, l] of this.#lifted) { out.push(l.area.id); const n = this.scene.get(id); if (n) { const m = this.scene.world(n); put.push({ ...l.area, rings: flat(kindOf(n).draw(n, this.scene).ops).map((r) => r.slice(0, -1).map((p) => { const q = at(m, p.x, p.y); return [q.x, q.y]; })) }); this.scene.remove(id); } } }); this.#lifted.clear(); this.scene.forget(); this.tiles!.change(out, put); this.changed(); return out.length; }
  get live() { return [...this.#lifted.values()].filter((l) => l.touched).length; }

  // ── the pointer ────────────────────────────────────────────────────────────────────────────
  #press(e: PointerEvent): Press { const r = this.over.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return { p: this.view.toWorld(x, y), x, y, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, pressure: e.pressure, pen: e.pointerType === "pen" }; }
  #lastDown = { t: 0, x: 0, y: 0 };
  #down(e: PointerEvent) {
    this.over.setPointerCapture?.(e.pointerId); this.over.focus(); if (this.field) { this.stopWriting(); }
    if (e.pointerType === "touch") { this.#fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.#fingers.size === 2) { this.cancel(); const [a, b] = [...this.#fingers.values()]; this.#pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.view.zoom, c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; return; } }
    const a = this.#press(e), t = e.timeStamp; a.double = t - this.#lastDown.t < 350 && Math.hypot(a.x - this.#lastDown.x, a.y - this.#lastDown.y) < 5; this.#lastDown = { t, x: a.x, y: a.y };
    const handle = (e.target as Element).getAttribute?.("data-handle"); let d: Drag | void;
    if (e.button === 1 || this.space) d = TOOLS.hand.down!(this, a); else if (e.button) return; else if (handle && !a.double) d = handle === "from" || handle === "to" ? arrowEnd(this, a, this.selection[0], handle) : byHandle(this, handle, a); else d = TOOLS[this.tool].down?.(this, a);
    if (d) this.#drag = { d, a, far: false };
  }
  #move(e: PointerEvent) {
    if (this.#fingers.has(e.pointerId)) { this.#fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.#pinch && this.#fingers.size === 2) { const [a, b] = [...this.#fingers.values()], c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, r = this.over.getBoundingClientRect(); this.view.x += c.x - this.#pinch.c.x; this.view.y += c.y - this.#pinch.c.y; this.#pinch.c = c; this.zoomBy((this.#pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.#pinch.d / this.view.zoom, c.x - r.left, c.y - r.top); return; } }
    const g = this.#drag; if (!g) return;
    for (const one of e.getCoalescedEvents?.().length && (this.tool === "ink" || this.tool === "marker") ? e.getCoalescedEvents() : [e]) { const b = this.#press(one); if (!g.far && Math.hypot(b.x - g.a.x, b.y - g.a.y) < 3) return; g.far = true; g.d.move?.(b); } this.changed();
  }
  #up(e: PointerEvent) { this.#fingers.delete(e.pointerId); if (this.#fingers.size < 2) this.#pinch = undefined; const g = this.#drag; this.#drag = undefined; g?.d.end?.(this.#press(e), g.far); if (g) { this.#drop(); this.changed(); } }
  cancel() { const g = this.#drag; this.#drag = undefined; g?.d.cancel?.(); this.changed(); }
  key(e: KeyboardEvent) {
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, done = () => e.preventDefault(); if (TOOLS[this.tool].key2?.(this, k)) return done();
    if (ctrl) { const m: Record<string, () => void> = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), g: () => void this.run(e.shiftKey ? "ungroup" : "group"), d: () => void this.run("duplicate"), a: () => this.select(this.scene.children(this.layer).filter((n) => !n.locked && !n.hidden).map((n) => n.id)), "]": () => void this.run("order", { to: "up" }), "[": () => void this.run("order", { to: "down" }) }; if (m[k.toLowerCase()]) { m[k.toLowerCase()](); done(); } return; }
    if (k === "Escape") { if (this.#drag) this.cancel(); else if (this.tool !== "select") this.take("select"); else if (this.inGroup) { const g = this.inGroup; this.inGroup = undefined; this.select([g]); } else this.select([]); return done(); }
    if (k === "Delete" || k === "Backspace") { void this.run("delete"); return done(); } if (k === " ") { this.space = true; return done(); }
    if (k.startsWith("Arrow") && this.selection.length) { const s = (e.shiftKey ? 10 : 1) / (this.tiles ? this.view.zoom : 1); void this.run("transform", { matrix: [1, 0, 0, 1, k === "ArrowLeft" ? -s : k === "ArrowRight" ? s : 0, k === "ArrowUp" ? -s : k === "ArrowDown" ? s : 0] }); return done(); }
    if (k === "Enter" && this.selection.length === 1 && this.scene.get(this.selection[0])?.kind === "text") { this.write(this.selection[0]); return done(); }
    const t = Object.entries(TOOLS).find(([, x]) => x.key === k.toUpperCase()); if (t) { this.take(t[0]); done(); }
  }

  // ── typing ─────────────────────────────────────────────────────────────────────────────────
  write(id: string) {
    this.stopWriting(); const n = this.scene.get(id)!, f = document.createElement("textarea"), t = kindOf(n).text!(n); this.field = f; this.view.writing = id; f.value = n.props.text; f.className = "typing"; f.setAttribute("aria-label", "Text"); f.spellcheck = false;
    Object.assign(f.style, { font: `${n.props.weight ?? 400} ${t.size}px/${t.height}px ${FONT}`, color: n.style?.fill ?? "#111", textAlign: t.align }); this.host.parentElement!.append(f); this.#placeField();
    f.addEventListener("input", () => { this.scene.quiet(() => this.scene.patch(id, { props: { ...this.scene.get(id)!.props, text: f.value } })); }); f.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { this.stopWriting(); this.over.focus(); } }); setTimeout(() => f.focus(), 0);
    (f as any).done = () => { const now = this.scene.get(id); if (!now) return; if (!f.value.trim()) { this.scene.quiet(() => this.scene.put(n)); this.now("delete", { ids: [id] }); } else if (f.value !== n.props.text) { this.scene.quiet(() => this.scene.put(n)); this.now("set", { ids: [id], props: { text: f.value } }); } }; this.changed();
  }
  stopWriting() { const f = this.field; if (!f) return; this.field = undefined; this.view.writing = undefined; f.remove(); (f as any).done(); this.changed(); }
  #placeField() { const f = this.field, id = this.view.writing, n = id ? this.scene.get(id) : undefined; if (!f || !n) return; const t = kindOf(n).text!(n), m = mul(this.view.matrix, this.scene.world(n)); f.style.width = `${t.width + 2}px`; f.style.height = `${Math.max(1, t.lines.length) * t.height + 4}px`; f.style.transform = `matrix(${m.join(",")})`; }

  // ── what stands over the drawing ───────────────────────────────────────────────────────────
  #handles() {
    this.#placeField(); const o: string[] = [], M = this.view.matrix, P = (m: Matrix, b: Box) => corners(mul(M, m), b), poly = (ps: Point[], cls: string) => `<polygon class="${cls}" points="${ps.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}"/>`;
    const ids = this.selection.filter((i) => this.scene.get(i)), coarse = matchMedia("(pointer: coarse)").matches, { width, height } = this.view.size;
    for (const g of this.guides) o.push(g.x !== undefined ? `<line class="guide" x1="${g.x * M[0] + M[4]}" x2="${g.x * M[0] + M[4]}" y1="0" y2="${height}"/>` : `<line class="guide" y1="${g.y! * M[3] + M[5]}" y2="${g.y! * M[3] + M[5]}" x1="0" x2="${width}"/>`);
    if (this.marquee) o.push(poly(P(I, this.marquee), "marquee")); if (this.target) { const f = frameOf(this.scene, [this.target]); if (f) o.push(poly(P(f.m, f.box), "target")); }
    if (this.inGroup && this.scene.get(this.inGroup)) { const f = frameOf(this.scene, [this.inGroup]); if (f) o.push(poly(P(f.m, f.box), "ingroup")); }
    if (ids.length > 1 && ids.length < 200) for (const i of ids) { const f = frameOf(this.scene, [i]); if (f) o.push(poly(P(f.m, f.box), "one")); }
    const f = ids.length && !this.view.writing ? frameOf(this.scene, ids) : undefined, n = ids.length === 1 ? this.scene.get(ids[0]) : undefined;
    if (f && this.tool === "anchors" && n && kindOf(n).anchors) {
      const m = mul(M, this.scene.world(n));
      n.props.subs.forEach((sub: Sub, s: number) => sub.points.forEach((p, i) => { const q = at(m, p.x, p.y), on = this.anchor?.s === s && this.anchor.i === i; if (on) for (const h of [p.in, p.out]) if (h) { const r = at(m, p.x + h[0], p.y + h[1]); o.push(`<line class="arm" x1="${q.x}" y1="${q.y}" x2="${r.x}" y2="${r.y}"/><circle class="arm" cx="${r.x}" cy="${r.y}" r="4.5"/>`); } o.push(`<rect class="anchor${on ? " on" : ""}" x="${q.x - 4}" y="${q.y - 4}" width="8" height="8"/>`); }));
    } else if (f && this.tool !== "path") {
      const c = P(f.m, f.box), mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); o.push(poly(c, "frame")); const free = n?.kind !== "arrow" && !ids.some((i) => this.scene.is("locked", this.scene.get(i)));
      if (n?.kind === "arrow") for (const w of ["from", "to"] as const) { const p = arrowTip(n, this.scene, w), q = at(M, p.x, p.y); o.push(`<circle class="handle" cx="${q.x}" cy="${q.y}" r="5"/><circle class="reach" data-handle="${w}" style="cursor:move" cx="${q.x}" cy="${q.y}" r="${coarse ? 22 : 10}"/>`); }
      if (free) {
        const at8 = [c[0], mid(c[0], c[1]), c[1], mid(c[1], c[2]), c[2], mid(c[2], c[3]), c[3], mid(c[3], c[0])], t = at8[1], ctr = mid(c[0], c[2]), up = Math.hypot(t.x - ctr.x, t.y - ctr.y) || 1, q = { x: t.x + ((t.x - ctr.x) / up) * 26, y: t.y + ((t.y - ctr.y) / up) * 26 }, big = coarse ? 22 : 9, small = Math.min(Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y), Math.hypot(c[3].x - c[0].x, c[3].y - c[0].y)) < 30;
        o.push(`<line class="frame" x1="${t.x}" y1="${t.y}" x2="${q.x}" y2="${q.y}"/><circle class="handle" cx="${q.x}" cy="${q.y}" r="5"/><circle class="reach" data-handle="turn" style="cursor:grab" cx="${q.x}" cy="${q.y}" r="${big + 2}"/>`);
        at8.forEach((h, i) => { if (small && i % 2) return; if (n?.kind === "text" && !["e", "w"].includes(SIDES[i])) return; const a = (Math.atan2(h.y - ctr.y, h.x - ctr.x) * 180) / Math.PI, cur = ["ew", "nwse", "ns", "nesw"][((Math.round(a / 45) % 4) + 4) % 4]; o.push(`<rect class="handle" x="${h.x - 4}" y="${h.y - 4}" width="8" height="8"/><circle class="reach" data-handle="${SIDES[i]}" style="cursor:${cur}-resize" cx="${h.x}" cy="${h.y}" r="${big}"/>`); });
        if (this.hint) o.push(`<text class="hint" x="${q.x + 14}" y="${q.y + 4}">${this.hint}</text>`);
      }
    }
    this.over.innerHTML = o.join("");
  }
}
export { tops, inv };
