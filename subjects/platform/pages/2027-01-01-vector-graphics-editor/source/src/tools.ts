// What the hand does: each tool takes the pointer's events and runs commands.
import { around, at, type Box, boxOf, corners, I, inv, type Matrix, move, mul, parts, type Point, scale, skew, turn } from "./matrix.js";
import { type Anchor, boundsOf, hits, kindOf, ownBox, type Sub } from "./kinds.js";
import { frameOf, tops } from "./commands.js";
import { type Node, newId } from "./scene.js";
import { lessThan, moreThan, param } from "dragology";
import { gesture } from "./drag.js";
import type { Editor } from "./editor.js";

export interface Press { p: Point; x: number; y: number; shift: boolean; alt: boolean; ctrl: boolean; pressure: number; pen: boolean; double?: boolean }
export interface Tool { title: string; key: string; icon: string; cursor: string; down?(e: Editor, a: Press): Drag | void; key2?(e: Editor, key: string): boolean; leave?(e: Editor): void }
export interface Drag { move?(a: Press): void; end?(a: Press, far: boolean): void; cancel?(): void }

export function pick(e: Editor, a: Point): Node | undefined {
  const { scene, view } = e, s = 4 / view.zoom;
  const rank = (n: Node) => { const r: string[] = []; for (let p: Node | undefined = n; p; p = p.parent ? scene.get(p.parent) : undefined) r.unshift(`${p.order} ${p.id}`); return r; };
  const less = (x: string[], y: string[]) => { for (let i = 0; ; i++) { if (x[i] === undefined) return -1; if (y[i] === undefined) return 1; if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; } };
  return view.in({ x: a.x - s, y: a.y - s, w: s * 2, h: s * 2 }).filter((n) => !scene.is("hidden", n) && !scene.is("locked", n) && hits(n, scene, a, s)).map((n) => ({ n, r: rank(n) })).sort((x, y) => less(y.r, x.r))[0]?.n;
}
/** What a click on `n` takes: the outermost group, below the layer or in the group that is open. */
export function taken(e: Editor, n: Node, inGroup?: string): Node {
  let out = n; for (let p = n.parent ? e.scene.get(n.parent) : undefined; p && p.kind !== "layer" && p.id !== inGroup; p = p.parent ? e.scene.get(p.parent) : undefined) out = p;
  return out;
}
const snapTo = (e: Editor, ids: readonly string[], b: Box, far: number) => {
  const mine = new Set(ids.flatMap((i) => [i, ...[...e.scene.under(i)].map((n) => n.id)])), seen = e.view.seen, others = e.view.in(seen).filter((n) => !mine.has(n.id) && n.kind !== "ink" && n.kind !== "arrow" && !e.scene.is("locked", n)).slice(0, 300).map((n) => boundsOf(n, e.scene)!);
  const best = (own: number[], all: number[]) => { let d = far, at: number | undefined; for (const o of own) for (const v of all) if (Math.abs(v - o) < Math.abs(d)) { d = v - o; at = v; } return at === undefined ? { d: 0 } : { d, at }; };
  return { x: best([b.x, b.x + b.w / 2, b.x + b.w], others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])), y: best([b.y, b.y + b.h / 2, b.y + b.h], others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])) };
};
/** To a hundredth of a pixel, so that what is stored has no more digits than were drawn. */
const fine = (e: Editor, v: number) => { const k = 10 ** Math.max(0, Math.ceil(2 + Math.log10(e.view.zoom))); return Math.round(v * k) / k; };
function moving(e: Editor, a: Press): Drag {
  const own = [...e.selection]; let ids = own, copies: string[] | undefined; const was = new Map(tops(e.scene, own).map((n) => [n.id, e.scene.world(n)])), list = [...was.values()];
  const bs = tops(e.scene, own).map((n) => boundsOf(n, e.scene)).filter((b): b is Box => !!b), w = bs.length ? boxOf(bs.flatMap((q) => corners(I, q))) : undefined;
  const put = (id: string, m: Matrix) => { const n = e.scene.get(id)!; e.scene.patch(id, { m: mul(inv(e.scene.world(n.parent ? e.scene.get(n.parent) : undefined)), m) }); };
  type S = { dx: number; dy: number; copy: boolean; lines: { x?: number; y?: number }[] };
  return gesture<S>(e, a, {
    start: { dx: 0, dy: 0, copy: false, lines: [] }, grab: (s) => ({ x: a.p.x + s.dx, y: a.p.y + s.dy }),
    spec(d, { shift, alt, ctrl }) {
      const from: S = { dx: 0, dy: 0, copy: alt, lines: [] }, x = param<S>("dx"), y = param<S>("dy");
      const free = shift ? d.closest([d.vary(from, x), d.vary(from, y)], { stickiness: 4 }) : d.vary(from, [x, y]); if (ctrl || !w) return free;
      return free.changeResult(({ dropState: s }) => { const to = snapTo(e, ids, { ...w, x: w.x + s.dx, y: w.y + s.dy }, 6 / e.view.zoom), okX = !shift || s.dx !== 0, okY = !shift || s.dy !== 0; return { dropState: { ...s, dx: s.dx + (okX ? to.x.d : 0), dy: s.dy + (okY ? to.y.d : 0), lines: [...(okX && to.x.at !== undefined ? [{ x: to.x.at }] : []), ...(okY && to.y.at !== undefined ? [{ y: to.y.at }] : [])] } }; });
    },
    show(s) {
      if (s.copy && !copies) { for (const [id, m] of was) put(id, m); ids = copies = e.now("duplicate", { ids: own, by: [0, 0] }); e.select(ids); }
      if (!s.copy && copies) { e.now("delete", { ids: copies }); copies = undefined; ids = own; e.select(ids); }
      const dx = fine(e, s.dx), dy = fine(e, s.dy); (copies ?? [...was.keys()]).forEach((id, i) => put(id, mul(move(dx, dy), list[i]))); e.guides = s.lines; e.last = { name: "transform", args: { ids, matrix: move(dx, dy) } };
    },
    done(kept) { if (kept) e.touched(ids); else if (copies) e.select(own); },
  });
}
/** Sizes, turns or skews what is selected, by a handle of its frame. */
export function byHandle(e: Editor, what: string, a: Press): Drag | void {
  const f = frameOf(e.scene, e.selection); if (!f) return;
  const ids = tops(e.scene, e.selection).map((n) => n.id), start = new Map(ids.map((i) => [i, e.scene.get(i)!])), b = f.box, mid = at(f.m, b.x + b.w / 2, b.y + b.h / 2), back = inv(f.m), p0 = at(back, a.p.x, a.p.y);
  const restore = () => { for (const n of start.values()) e.scene.put(n); }, touch = (kept: boolean) => { if (kept) e.touched(ids); };
  const carry = (m: Matrix) => { for (const [id, n] of start) { const w = e.scene.world(n.parent ? e.scene.get(n.parent) : undefined); e.scene.patch(id, { m: mul(inv(w), mul(m, mul(w, n.m))) }); } e.last = { name: "transform", args: { ids, matrix: m.map((v) => +v.toFixed(4)) } }; };
  const inFrame = (m: Matrix) => mul(f.m, mul(m, back));
  if (what === "turn") {
    const own = parts(f.m).turn, step = Math.PI / 12, by = (r: number) => around(mid.x, mid.y, turn(r));
    return gesture<{ r: number }>(e, a, { start: { r: 0 }, grab: (s) => at(by(s.r), a.p.x, a.p.y), spec: (d, { shift }) => shift ? d.closest(Array.from({ length: 24 }, (_, i) => ({ r: i * step - own }))) : d.vary({ r: 0 }, param("r")), show(s) { let g = ((s.r * 180) / Math.PI) % 360; if (g > 180) g -= 360; if (g <= -180) g += 360; e.hint = `${Math.round(g)}°`; carry(by(s.r)); }, done: touch });
  }
  const sx = what.includes("w") ? -1 : what.includes("e") ? 1 : 0, sy = what.includes("n") ? -1 : what.includes("s") ? 1 : 0, one = start.size === 1 ? [...start.values()][0] : undefined, own = one && kindOf(one).resize;
  type S = { w: number; h: number; skew: number };
  const box = (s: S): Box => ({ x: sx < 0 ? b.x + b.w - s.w : b.x, y: sy < 0 ? b.y + b.h - s.h : b.y, w: s.w, h: s.h });
  const bent = (s: S) => around(b.x + (sx < 0 ? b.w : 0), b.y + (sy < 0 ? b.h : 0), sx ? skew(0, s.skew * sx) : skew(s.skew * sy, 0));
  const now: S = { w: b.w, h: b.h, skew: 0 };
  return gesture<S>(e, a, {
    start: now, grab(s) { if (s.skew) return at(mul(f.m, bent(s)), p0.x, p0.y); return at(f.m, p0.x + (s.w - b.w) * sx, p0.y + (s.h - b.h) * sy); },
    spec(d, { shift, alt }) {
      if (alt && !(sx && sy)) return d.vary(now, param("skew"), { constraint: (s) => [lessThan(s.skew, 1.4), moreThan(s.skew, -1.4)] });
      const least = 1 / e.view.zoom, atLeast = (s: S) => [moreThan(s.w, least), moreThan(s.h, least)];
      if (shift && sx && sy) return d.varyFunc([1], ([k]) => ({ w: b.w * k, h: b.h * k, skew: 0 }), { constraint: atLeast });
      return d.vary(now, [...(sx ? [param<S>("w")] : []), ...(sy ? [param<S>("h")] : [])], { constraint: (s) => [...(sx ? [moreThan(s.w, least)] : []), ...(sy ? [moreThan(s.h, least)] : [])] });
    },
    show(s) {
      if (s.skew) { if (own) restore(); e.hint = `${Math.round((s.skew * 180) / Math.PI)}° skew`; carry(inFrame(bent(s))); return; }
      const w = Math.max(1e-6, fine(e, s.w)), h = Math.max(1e-6, fine(e, s.h)), to = box({ w, h, skew: 0 }); e.hint = `${Math.round(w)} × ${Math.round(h)}`;
      if (own) { e.scene.patch(one.id, own(one, to)); e.last = { name: "set", args: { ids, props: { w, h } } }; return; }
      carry(inFrame(mul(move(to.x, to.y), mul(scale(b.w ? w / b.w : 1, b.h ? h / b.h : 1), move(-b.x, -b.y)))));
    },
    done: touch,
  });
}
const made = (kind: "rect" | "ellipse"): Tool["down"] => (e, a) => {
  const id = newId(), from = a.p, back = inv(e.scene.world(e.scene.get(e.layer ?? ""))); type S = { w: number; h: number };
  return gesture<S>(e, a, {
    start: { w: 0, h: 0 }, grab: (s) => ({ x: from.x + s.w, y: from.y + s.h }),
    spec: (d, { shift }) => shift ? d.closest([d.varyFunc([0], ([k]) => ({ w: k, h: k })), d.varyFunc([0], ([k]) => ({ w: k, h: -k }))]) : d.vary({ w: 0, h: 0 }, [param("w"), param("h")]),
    show(s) { const w = fine(e, Math.abs(s.w)), h = fine(e, Math.abs(s.h)), part = { m: mul(back, move(from.x + Math.min(0, s.w), from.y + Math.min(0, s.h))), props: { w, h } }; if (e.scene.get(id)) e.scene.patch(id, part); else e.now("create", { node: { id, kind, parent: e.layer, style: { ...e.paint }, ...part } }); e.hint = `${Math.round(w)} × ${Math.round(h)}`; },
    done(kept) { if (!kept) return; e.last = { name: "create", args: { node: e.scene.get(id) } }; e.take("select"); e.select([id]); },
  });
};
/** An end of an arrow: on the shape below the pointer, or free where there is none. */
export function arrowEnd(e: Editor, a: Press, id: string, which: "from" | "to", fresh?: Node): Drag {
  const was = fresh ?? e.scene.get(id)!, m = e.scene.world(was.parent ? e.scene.get(was.parent) : undefined), back = inv(mul(m, was.m)), there = mul(m, was.m); type S = { x: number; y: number; node?: string };
  const p = at(back, a.p.x, a.p.y), start: S = { x: p.x, y: p.y }; let under: string | undefined; const other = was.props[which === "from" ? "to" : "from"].node;
  const g = gesture<S>(e, a, {
    start, grab: (s) => at(there, s.x, s.y),
    spec: (d, { ctrl }) => d.reactTo(() => (ctrl ? undefined : under), (node) => d.vary<S>({ ...start, ...(node && { node }) }, [param("x"), param("y")])),
    show(s) { e.target = s.node; const n = e.scene.get(id) ?? was; e.scene.put({ ...n, order: e.scene.get(id)?.order ?? e.scene.above(was.parent), props: { ...was.props, [which]: { x: fine(e, s.x), y: fine(e, s.y), ...(s.node && { node: s.node }) } } }); },
    done(kept) { if (!kept) return; e.last = { name: fresh ? "create" : "set", args: fresh ? { node: e.scene.get(id) } : { ids: [id], props: { [which]: e.scene.get(id)!.props[which] } } }; if (fresh) e.take("select"); e.select([id]); },
  });
  return { ...g, move(b) { under = shapeAt(e, b.p, id); if (under === other) under = undefined; g.move!(b); } };
}
const shapeAt = (e: Editor, p: Point, not: string) => { const h = pick(e, p); return h && h.id !== not && h.kind !== "arrow" && h.kind !== "ink" ? taken(e, h).id : undefined; };
const ink = (marker: boolean): Tool["down"] => (e, a) => {
  const id = newId(), size = (marker ? 18 : 4.5) / Math.max(0.25, Math.min(4, e.view.zoom)), points = [0, 0, a.pen ? a.pressure : 0.5]; e.scene.begin(); let last = a.p;
  const back = inv(e.scene.world(e.scene.get(e.layer ?? "")));
  const put = () => e.scene.put({ id, kind: "ink", parent: e.layer, order: e.scene.get(id)?.order ?? e.scene.above(e.layer), m: mul(back, move(a.p.x, a.p.y)), style: marker ? { stroke: "#ffd23f", opacity: 0.45 } : { stroke: e.inkColor }, props: { points: [...points], size } });
  put();
  return {
    move(b) { if (Math.hypot(b.p.x - last.x, b.p.y - last.y) * e.view.zoom < 1.2) return; last = b.p; points.push(+(b.p.x - a.p.x).toFixed(2), +(b.p.y - a.p.y).toFixed(2), b.pen ? +b.pressure.toFixed(2) : 0.5); put(); },
    end() { e.scene.commit(); e.last = { name: "create", args: { node: { ...e.scene.get(id)!, props: { size, points: `${points.length / 3} points` } } } }; e.changed(); },
    cancel() { e.scene.cancel(); e.changed(); },
  };
};
const anchorAt = (e: Editor, n: Node<{ subs: Sub[] }>, a: Press) => {
  const m = e.scene.world(n), far = 9 / e.view.zoom, near = (x: number, y: number) => { const p = at(m, x, y); return Math.hypot(p.x - a.p.x, p.y - a.p.y) <= far; };
  for (const [s, sub] of n.props.subs.entries()) for (const [i, p] of sub.points.entries()) {
    if (e.anchor?.s === s && e.anchor.i === i) for (const h of ["in", "out"] as const) { const v = p[h]; if (v && near(p.x + v[0], p.y + v[1])) return { s, i, part: h }; }
    if (near(p.x, p.y)) return { s, i, part: "point" as const };
  }
};
let pen: { id: string; sub: Anchor[] } | undefined;
const endPen = (e: Editor, closed = false) => {
  if (!pen) return; const { id, sub } = pen; pen = undefined;
  if (sub.length < 2) { e.scene.cancel(); e.changed(); return; }
  const n = e.scene.get(id)!; e.scene.patch(id, { props: { subs: [{ closed, points: sub }] }, style: { ...n.style, fill: closed ? e.paint.fill : undefined } }); e.scene.commit(); e.take("select"); e.select([id]);
};
export const TOOLS: Record<string, Tool> = {
  select: {
    title: "Select", key: "V", icon: "select", cursor: "default",
    down(e, a) {
      let hit = pick(e, a.p); if (!hit) hit = e.lift(a.p);
      if (a.double && hit) {
        const now = e.selection[0] && e.scene.get(e.selection[0]);
        if (hit.kind === "text") { e.select([hit.id]); e.write(hit.id); return; }
        if (now && now.kind === "group" && [...e.scene.under(now.id)].some((n) => n.id === hit!.id)) { e.inGroup = now.id; e.select([taken(e, hit, now.id).id]); return; }
        if (kindOf(hit).anchors) { e.select([hit.id]); e.take("anchors"); return; }
      }
      if (!hit) {
        const was = a.shift ? [...e.selection] : []; if (!a.shift) { e.inGroup = undefined; e.select([]); }
        return {
          move(b) { const m = boxOf([a.p, b.p]); e.marquee = m; const found = new Set(was); for (const n of e.view.in(m)) { if (e.scene.is("locked", n) || e.scene.is("hidden", n)) continue; const t = taken(e, n, e.inGroup), q = boundsOf(t, e.scene)!; if (q.x >= m.x && q.y >= m.y && q.x + q.w <= m.x + m.w && q.y + q.h <= m.y + m.h) found.add(t.id); } e.select([...found]); },
          end() { e.marquee = undefined; e.changed(); }, cancel() { e.marquee = undefined; e.select(was); },
        };
      }
      const t = taken(e, hit, e.inGroup).id, had = e.selection.includes(t);
      if (a.shift) { e.select(had ? e.selection.filter((i) => i !== t) : [...e.selection, t]); if (had) return; } else if (!had) e.select([t]);
      const d = moving(e, a); return { ...d, end(b, far) { d.end!(b, far); if (!far && !a.shift && had && e.selection.length > 1) e.select([t]); } };
    },
  },
  anchors: {
    title: "Edit points", key: "N", icon: "anchors", cursor: "default",
    down(e, a) {
      const id = e.selection[0], n = id ? e.scene.get(id) : undefined, hit = n && kindOf(n).anchors ? anchorAt(e, n, a) : undefined;
      if (!n || !hit) { const p = pick(e, a.p) ?? e.lift(a.p); e.anchor = undefined; if (p && kindOf(p).anchors) e.select([p.id]); else { e.select([]); e.take("select"); } return; }
      e.anchor = { s: hit.s, i: hit.i }; e.changed();
      if (a.double && hit.part === "point") { e.edit(n, (subs) => { const p = subs[hit.s].points[hit.i], all = subs[hit.s].points, l = all.length, b = all[(hit.i + 1) % l], c = all[(hit.i - 1 + l) % l], v: [number, number] = [(b.x - c.x) / 6, (b.y - c.y) / 6]; if (p.in || p.out) { delete p.in; delete p.out; } else { p.out = v; p.in = [-v[0], -v[1]]; } }); return; }
      const to = e.scene.world(n), back = inv(to), p0 = at(back, a.p.x, a.p.y), one = n.props.subs[hit.s].points[hit.i], own = hit.part === "point" ? { x: one.x, y: one.y } : { x: one[hit.part]![0], y: one[hit.part]![1] }; type S = { x: number; y: number };
      return gesture<S>(e, a, {
        start: own, grab: (s) => at(to, p0.x + s.x - own.x, p0.y + s.y - own.y),
        spec: (d, { shift }) => shift ? d.closest([d.vary(own, param("x")), d.vary(own, param("y"))], { stickiness: 4 }) : d.vary(own, [param("x"), param("y")]),
        show(s) {
          const subs: Sub[] = structuredClone(n.props.subs), p = subs[hit.s].points[hit.i], x = fine(e, s.x), y = fine(e, s.y);
          if (hit.part === "point") { p.x = x; p.y = y; } else { p[hit.part] = [x, y]; const o = hit.part === "in" ? "out" : "in"; if (p[o] && !a.alt) { const l = Math.hypot(...p[o]!), k = Math.hypot(x, y) || 1; p[o] = [(-x / k) * l, (-y / k) * l]; } }
          e.scene.patch(n.id, { props: { ...n.props, subs } });
        },
        done(kept) { if (kept) e.touched([n.id]); },
      });
    },
    leave(e) { e.anchor = undefined; },
    key2(e, k) { if ((k === "Delete" || k === "Backspace") && e.anchor) { const n = e.scene.get(e.selection[0])!, { s, i } = e.anchor; e.anchor = undefined; if (n.props.subs[s].points.length > 2) e.edit(n, (subs) => subs[s].points.splice(i, 1)); return true; } return false; },
  },
  ink: { title: "Pen", key: "P", icon: "ink", cursor: "crosshair", down: ink(false) },
  marker: { title: "Highlighter", key: "H", icon: "marker", cursor: "crosshair", down: ink(true) },
  eraser: {
    title: "Eraser", key: "X", icon: "eraser", cursor: "cell",
    down(e, a) { e.scene.begin(); const rub = (q: Press) => { const h = pick(e, q.p); if (h?.kind === "ink") e.scene.remove(h.id); }; rub(a); return { move: rub, end() { e.scene.commit(); e.changed(); }, cancel() { e.scene.cancel(); e.changed(); } }; },
  },
  rect: { title: "Rectangle", key: "R", icon: "rect", cursor: "crosshair", down: made("rect") },
  ellipse: { title: "Ellipse", key: "E", icon: "ellipse", cursor: "crosshair", down: made("ellipse") },
  path: {
    title: "Path", key: "B", icon: "path", cursor: "crosshair",
    down(e, a) {
      const back = inv(e.scene.world(e.scene.get(e.layer ?? "")));
      if (!pen) { const id = newId(); e.scene.begin(); e.now("create", { node: { id, kind: "path", parent: e.layer, m: mul(back, move(a.p.x, a.p.y)), style: { stroke: e.paint.stroke ?? "#111214", width: e.paint.width ?? 2 }, props: { subs: [] } } }); pen = { id, sub: [] }; }
      const p = pen, n = e.scene.get(p.id)!, q = at(inv(e.scene.world(n)), a.p.x, a.p.y), first = p.sub[0];
      if (a.double) { endPen(e); return; }
      if (first && p.sub.length > 2 && Math.hypot(first.x - q.x, first.y - q.y) < 9 / e.view.zoom) { endPen(e, true); return; }
      const one: Anchor = { x: q.x, y: q.y }; p.sub.push(one); const put = () => e.scene.patch(p.id, { props: { subs: [{ closed: false, points: structuredClone(p.sub) }] } }); put(); e.select([p.id]);
      return { move(b) { const r = at(inv(e.scene.world(n)), b.p.x, b.p.y); one.out = [r.x - one.x, r.y - one.y]; one.in = [-one.out[0], -one.out[1]]; put(); } };
    },
    key2(e, k) { if (pen && (k === "Enter" || k === "Escape")) { endPen(e); return true; } return false; },
    leave(e) { endPen(e); },
  },
  arrow: {
    title: "Arrow", key: "A", icon: "arrow", cursor: "crosshair",
    down(e, a) {
      const id = newId(), q = at(inv(e.scene.world(e.scene.get(e.layer ?? ""))), a.p.x, a.p.y), node = shapeAt(e, a.p, id);
      return arrowEnd(e, a, id, "to", { id, kind: "arrow", parent: e.layer, order: "", m: I, style: { stroke: e.paint.stroke ?? "#111214", width: 2 }, props: { from: { x: q.x, y: q.y, ...(node && { node }) }, to: { x: q.x, y: q.y } } });
    },
  },
  text: {
    title: "Text", key: "T", icon: "text", cursor: "text",
    down(e, a) { const h = pick(e, a.p); if (h?.kind === "text") { e.select([h.id]); e.take("select"); e.write(h.id); return; } const back = inv(e.scene.world(e.scene.get(e.layer ?? ""))); const size = 18 / Math.min(4, Math.max(0.05, e.view.zoom)); const [id] = e.now("create", { node: { kind: "text", parent: e.layer, m: mul(back, move(a.p.x, a.p.y - size * 0.6)), style: { fill: e.paint.stroke ?? "#111214" }, props: { text: "", size, w: size * 13 } } }); e.take("select"); e.select([id]); e.write(id); },
  },
  hand: { title: "Move around", key: "G", icon: "hand", cursor: "grab", down(e, a) { let { x, y } = a; return { move(b) { e.view.x += b.x - x; e.view.y += b.y - y; x = b.x; y = b.y; e.changed(); } }; } },
};
export { ownBox };
