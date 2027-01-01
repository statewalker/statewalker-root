// What of an object is drawn, as MapLibre can draw it: areas, lines and words, in the coordinates of
// the drawing. The Durable Object cuts its tiles from these; the page draws with the same code what
// is being dragged.
import { EndType, FillRule, inflatePaths, JoinType, union } from "clipper2-ts";
import simplify from "simplify-js";
import { clean } from "../src/fill.js";
import { boundsOf, flat, kindOf, type Op } from "../src/kinds.js";
import { at, type Box, type Matrix, type Point } from "../src/matrix.js";
import type { Node, Scene } from "../src/scene.js";

/** Drawn in this order within a slot: areas, lines, then words and the areas that lie over lines. */
export const PASS = { f: 0, l: 1, g: 2, t: 2 } as const;
export type Part =
  | { pass: "f" | "g"; areas: Point[][][]; p: { c: string; o: number } }
  | { pass: "l"; lines: Point[][]; p: { c: string; o: number; w: number } }
  | { pass: "t"; at: Point; p: { c: string; o: number; t: string; z: number; r: number; b: number; e: number } };
/** The outlines of letters, where a font is there: for skewed and very large ones. */
export type Letters = (text: string, weight: number) => Op[] | undefined;
const W = 2 ** 20;
/** The drawing lies in the middle of a flat square, `W` units wide: at zoom 11 a unit is a pixel. */
export const toMap = (x: number, y: number): [number, number] => [((x + W / 2) / W) * 180 - 90, 90 - ((y + W / 2) / W) * 180];
export const fromMap = (lng: number, lat: number): Point => ({ x: ((lng + 90) / 180) * W - W / 2, y: ((90 - lat) / 180) * W - W / 2 });
export const ZOOM = Math.log2(W / 512), SIZE = W;
const straight = ([a, b, c, d]: Matrix) => { const n = Math.hypot(a, b), m = Math.hypot(c, d); return Math.abs(a * c + b * d) < 1e-3 * n * m && Math.abs(n - m) < 1e-3 * n && a * d - b * c > 0; };
/** Passes of `n` without working out its outline: enough to say which may share a slot. */
export function passes(n: Node, scene: Scene): [number, number] {
  const k = kindOf(n), y = n.style ?? {}; if (k.text) return [2, 2]; if (n.kind === "ink") return [0, 0];
  const line = y.stroke && y.stroke !== "none" && (y.width ?? 1) > 0 ? (straight(scene.world(n)) ? 1 : 2) : 0, fill = n.kind === "arrow" || (y.fill && y.fill !== "none"); return [fill ? 0 : line, line];
}
const dashed = (lines: Point[][], dash: number[]) => { const out: Point[][] = []; for (const l of lines) { let on = true, left = dash[0], i = 0, now: Point[] = [l[0]]; for (let j = 1; j < l.length; j++) { let a = l[j - 1]; const b = l[j]; for (;;) { const d = Math.hypot(b.x - a.x, b.y - a.y); if (d <= left) { if (on) now.push(b); left -= d; break; } a = { x: a.x + ((b.x - a.x) * left) / d, y: a.y + ((b.y - a.y) * left) / d }; if (on) { now.push(a); out.push(now); } on = !on; now = [a]; left = dash[++i % dash.length]; } } if (on && now.length > 1) out.push(now); } return out; };
const words = (line: string) => [...line.matchAll(/\S+/g)].map((m) => ({ text: m[0], from: m.index! }));
let pen: { font: string; measureText(t: string): { width: number } } | undefined;
const width = (font: string, text: string) => { pen ??= new OffscreenCanvas(1, 1).getContext("2d") as any; pen!.font = font; return pen!.measureText(text).width; };

/** The parts of `n` for a screen where a unit is `k` pixels. */
export function partsOf(n: Node, scene: Scene, k: number, letters?: Letters): Part[] {
  const kind = kindOf(n), m = scene.world(n), y = n.style ?? {}, grow = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), out: Part[] = []; let o = 1; for (let p: Node | undefined = n; p; p = p.parent ? scene.get(p.parent) : undefined) o *= p.style?.opacity ?? 1;
  const world = (r: Point[]) => r.map((p) => at(m, p.x, p.y)), far = 0.1 / k, steps = (ops: readonly Op[]) => Math.max(6, Math.min(96, Math.round(9 * Math.sqrt(grow * k * (ops.length > 40 ? 1 : 4)))));
  if (kind.text) {
    const t = kind.text(n), weight = n.props.weight ?? 400, c = y.fill ?? "#111", outline = !straight(m) || t.size * grow * k >= 48;
    t.lines.forEach((line, i) => {
      const all = width(t.font, line.trimEnd()), x0 = t.align === "center" ? (t.width - all) / 2 : t.align === "right" ? t.width - all : 0, base = (i + 0.5) * t.height + t.size * 0.355;
      for (const w of words(line)) {
        const x = x0 + width(t.font, line.slice(0, w.from)), ops = outline ? letters?.(w.text, weight) : undefined;
        if (ops) { const rings = flat(ops, Math.max(3, Math.min(16, Math.round(Math.sqrt(t.size * grow * k) / 2)))).map((r) => world(r.map((p) => ({ x: x + p.x * t.size, y: base + p.y * t.size })))); out.push({ pass: "g", areas: clean(rings.map((r) => simplify(r, far, true)), "nonzero"), p: { c, o } }); continue; }
        out.push({ pass: "t", at: at(m, x + width(t.font, w.text) / 2, (i + 0.5) * t.height), p: { c, o, t: w.text, z: t.size * grow, r: (Math.atan2(m[1], m[0]) * 180) / Math.PI, b: weight >= 600 ? 1 : 0, e: +(([...w.text].reduce((n, c) => n - width(t.font, c), width(t.font, w.text))) / w.text.length / t.size).toFixed(4) } });
      }
    });
    return out;
  }
  const d = kind.draw(n, scene), rings = flat(d.ops, steps(d.ops)), area = (rs: Point[][], rule: "nonzero" | "evenodd"): Point[][][] => clean(rs.map(world).map((r) => simplify(r, far, true)), rule);
  if (d.paint === "ink") return [{ pass: "f", areas: area(rings, "nonzero"), p: { c: y.stroke ?? "#111", o } }];
  if (y.fill && y.fill !== "none" && n.kind !== "arrow") out.push({ pass: "f", areas: area(rings.filter((r) => r.length > 2), "evenodd"), p: { c: y.fill, o } });
  if (d.head) out.push({ pass: "f", areas: [[world(flat(d.head)[0])]], p: { c: y.stroke ?? "#111", o } });
  const w = y.width ?? 1;
  if (y.stroke && y.stroke !== "none" && w > 0) {
    const open = rings.filter((r) => r.length > 1), lines = y.dash ? dashed(open, y.dash) : open;
    if (straight(m)) out.push({ pass: "l", lines: lines.map(world).map((r) => simplify(r, far, true)), p: { c: y.stroke, o, w: w * grow } });
    // A line on something skewed is thicker one way than the other: its outline is skewed with it.
    else { const F = 256, fat = union(inflatePaths(lines.map((r) => r.map((p) => ({ x: Math.round(p.x * F), y: Math.round(p.y * F) }))), (w * F) / 2, JoinType.Round, EndType.Round, 2, F * 0.02), [], FillRule.NonZero).map((r) => r.map((p) => ({ x: p.x / F, y: p.y / F }))); out.push({ pass: "g", areas: clean(fat.map(world), "evenodd"), p: { c: y.stroke, o } }); }
  }
  return out;
}
/** The box of all that is drawn of `n`. */
export function drawnBox(n: Node, scene: Scene): Box | undefined {
  const b = boundsOf(n, scene); if (!b) return; const m = scene.world(n), e = ((n.style?.width ?? 0) / 2 + (n.kind === "arrow" ? 12 : 0)) * Math.hypot(...m.slice(0, 4)) + 0.5, t = kindOf(n).text ? 4 * Math.hypot(m[0], m[1]) : 0;
  return { x: b.x - e - t, y: b.y - e - t, w: b.w + 2 * (e + t), h: b.h + 2 * (e + t) };
}
/** As MapLibre's own objects, for what is drawn in the page itself. */
export const toFeatures = (id: string, s: number, parts: readonly Part[]) => parts.map((q) => ({
  type: "Feature" as const, properties: { id, s, pass: q.pass, ...q.p },
  geometry: q.pass === "t" ? { type: "Point", coordinates: toMap(q.at.x, q.at.y) } : q.pass === "l" ? { type: "MultiLineString", coordinates: q.lines.map((l) => l.map((p) => toMap(p.x, p.y))) } : { type: "MultiPolygon", coordinates: q.areas.map((a) => a.map((r) => { const c = r.map((p) => toMap(p.x, p.y)); c.push(c[0]); return c; })) },
}));
