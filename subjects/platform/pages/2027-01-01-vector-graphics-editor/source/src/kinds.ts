// The kinds of objects. Each says its outline as a path; who draws it, hits it or writes it as SVG
// needs nothing else. In the platform each is an adapter, and another fragment can add one.
import getStroke from "perfect-freehand";
import { getArrow, getBoxToBoxArrow } from "perfect-arrows";
import { layoutWithLines, prepareWithSegments } from "@chenglou/pretext";
import { at, type Box, boxOf, corners, inv, type Matrix, mul, type Point } from "./matrix.js";
import type { Node, Scene } from "./scene.js";

export type Op = ["M" | "L", number, number] | ["Q", number, number, number, number] | ["C", number, number, number, number, number, number] | ["Z"];
export interface Anchor { x: number; y: number; in?: [number, number]; out?: [number, number] }
export interface Sub { closed: boolean; points: Anchor[] }
export interface End { node?: string; x: number; y: number }
/** What of it is drawn: a path, filled and stroked as the style says, or only filled (ink). */
export interface Drawn { ops: Op[]; paint?: "style" | "ink"; head?: Op[] }
export interface Lines { lines: string[]; size: number; height: number; font: string; align: "left" | "center" | "right"; width: number }
export interface Kind<P = any> {
  title: string;
  draw(node: Node<P>, scene: Scene): Drawn;
  text?(node: Node<P>): Lines;
  /** Its own box; its outline's without one. */
  box?(node: Node<P>, scene: Scene): Box;
  /** A new size as its own values, so that its line keeps its width; else it is scaled. */
  resize?(node: Node<P>, to: Box): Partial<Node<P>>;
  /** The anchors a person can drag. */
  anchors?: boolean;
  /** Others it follows. */
  follows?(node: Node<P>): string[];
  holds?: boolean;
}
const K = 0.5522847498;
const rect = (w: number, h: number, r = 0): Op[] => {
  const k = Math.min(r, w / 2, h / 2), q = k * (1 - K);
  return !k ? [["M", 0, 0], ["L", w, 0], ["L", w, h], ["L", 0, h], ["Z"]]
    : [["M", k, 0], ["L", w - k, 0], ["C", w - q, 0, w, q, w, k], ["L", w, h - k], ["C", w, h - q, w - q, h, w - k, h], ["L", k, h], ["C", q, h, 0, h - q, 0, h - k], ["L", 0, k], ["C", 0, q, q, 0, k, 0], ["Z"]];
};
const sized = (n: Node, b: Box): Partial<Node> => ({ m: mul(n.m, [1, 0, 0, 1, b.x, b.y]), props: { ...n.props, w: b.w, h: b.h } });
const wh = (n: Node): Box => ({ x: 0, y: 0, w: n.props.w, h: n.props.h });
export function subOps(subs: readonly Sub[]): Op[] {
  const out: Op[] = [];
  for (const { points: p, closed } of subs) {
    if (!p.length) continue;
    out.push(["M", p[0].x, p[0].y]);
    for (let i = 1; i < p.length + (closed ? 1 : 0); i++) {
      const a = p[i - 1], b = p[i % p.length];
      if (a.out || b.in) out.push(["C", a.x + (a.out?.[0] ?? 0), a.y + (a.out?.[1] ?? 0), b.x + (b.in?.[0] ?? 0), b.y + (b.in?.[1] ?? 0), b.x, b.y]);
      else if (i < p.length) out.push(["L", b.x, b.y]);
    }
    if (closed) out.push(["Z"]);
  }
  return out;
}
const poly = (ps: readonly number[][]): Op[] => ps.length ? [...ps.map(([x, y], i) => [i ? "L" : "M", x, y] as Op), ["Z"]] : [];
const textCache = new WeakMap<object, Lines>();
export const FONT = "Geist, 'Helvetica Neue', Arial, sans-serif";
export function linesOf(n: Node): Lines {
  let l = textCache.get(n.props);
  if (!l) {
    const { text, size = 16, w, weight = 400, align = "left", lead } = n.props, height = lead ?? size * 1.3, font = `${weight} ${size}px ${FONT}`;
    const r = layoutWithLines(prepareWithSegments(text || " ", font, { whiteSpace: "pre-wrap" }), w, height);
    l = { lines: r.lines.map((x) => x.text), size, height, font, align, width: w };
    textCache.set(n.props, l);
  }
  return l;
}
const worldBox = (id: string, scene: Scene): Box | undefined => { const n = scene.get(id); return n && boundsOf(n, scene, scene.world(n)); };
function arrowOf(n: Node<{ from: End; to: End; bow?: number }>, scene: Scene): number[] {
  const back = inv(scene.world(scene.get(n.parent ?? "")));
  const end = (e: End): Box => { const b = e.node && worldBox(e.node, scene); return b ? boxOf(corners(back, b)) : { ...at(n.m, e.x, e.y), w: 0, h: 0 }; };
  const a = end(n.props.from), b = end(n.props.to), o = { bow: n.props.bow ?? 0.15, stretch: 0.08, stretchMax: 300, padStart: 6, padEnd: 14 };
  const r = a.w || b.w ? getBoxToBoxArrow(a.x, a.y, a.w, a.h, b.x, b.y, b.w, b.h, o) : getArrow(a.x, a.y, b.x, b.y, o);
  const own = inv(n.m), p = [[r[0], r[1]], [r[2], r[3]], [r[4], r[5]]].map(([x, y]) => at(own, x, y));
  return [...p.flatMap((q) => [q.x, q.y]), r[6]];
}
/** Where an arrow starts or ends, in the coordinates of the drawing. */
export const arrowTip = (n: Node, scene: Scene, which: "from" | "to") => { const r = arrowOf(n, scene), m = scene.world(n); return which === "from" ? at(m, r[0], r[1]) : at(m, r[4], r[5]); };
export const KINDS: Record<string, Kind> = {
  layer: { title: "Layer", holds: true, draw: () => ({ ops: [] }) },
  group: { title: "Group", holds: true, draw: () => ({ ops: [] }) },
  rect: { title: "Rectangle", draw: (n) => ({ ops: rect(n.props.w, n.props.h, n.props.r) }), box: wh, resize: sized },
  ellipse: {
    title: "Ellipse", box: wh, resize: sized,
    draw: ({ props: { w, h } }) => { const a = w / 2, b = h / 2, p = a * K, q = b * K; return { ops: [["M", w, b], ["C", w, b + q, a + p, h, a, h], ["C", a - p, h, 0, b + q, 0, b], ["C", 0, b - q, a - p, 0, a, 0], ["C", a + p, 0, w, b - q, w, b], ["Z"]] }; },
  },
  path: { title: "Path", anchors: true, draw: (n) => ({ ops: subOps(n.props.subs) }) },
  ink: {
    title: "Ink",
    draw: ({ props: { points, size } }) => {
      const ps: number[][] = []; for (let i = 0; i < points.length; i += 3) ps.push([points[i], points[i + 1], points[i + 2]]);
      return { ops: poly(getStroke(ps, { size, thinning: 0.6, smoothing: 0.5, streamline: 0.35, simulatePressure: !ps.some((p) => p[2] !== 0.5), last: true })), paint: "ink" };
    },
  },
  text: {
    title: "Text", text: linesOf, draw: () => ({ ops: [] }),
    box: (n) => ({ x: 0, y: 0, w: n.props.w, h: linesOf(n).lines.length * linesOf(n).height }),
    resize: (n, b) => ({ m: mul(n.m, [1, 0, 0, 1, b.x, b.y]), props: { ...n.props, w: Math.max(20, b.w) } }),
  },
  arrow: {
    title: "Arrow", follows: (n) => [n.props.from.node, n.props.to.node].filter(Boolean),
    draw: (n, scene) => {
      const [sx, sy, cx, cy, ex, ey, angle] = arrowOf(n, scene), s = 5 + (n.style?.width ?? 2) * 2.2;
      const tip = (d: number, r: number) => [ex + Math.cos(angle + d) * r, ey + Math.sin(angle + d) * r];
      return { ops: [["M", sx, sy], ["Q", cx, cy, ex, ey]], head: poly([tip(0, s * 0.7), tip(2.5, s), tip(-2.5, s)]) };
    },
  },
};
export const kindOf = (n: Node): Kind => KINDS[n.kind];

/** The path as points, each piece apart. */
export function flat(ops: readonly Op[], steps = 14): Point[][] {
  const out: Point[][] = []; let now: Point[] = [], p = { x: 0, y: 0 };
  for (const o of ops) {
    if (o[0] === "M") { now = [p = { x: o[1], y: o[2] }]; out.push(now); }
    else if (o[0] === "L") now.push(p = { x: o[1], y: o[2] });
    else if (o[0] === "Z") { if (now[0]) now.push(now[0]); }
    else {
      const a = p, c = o[0] === "Q" ? [a.x + (o[1] - a.x) * 2 / 3, a.y + (o[2] - a.y) * 2 / 3, o[3] + (o[1] - o[3]) * 2 / 3, o[4] + (o[2] - o[4]) * 2 / 3, o[3], o[4]] : (o.slice(1) as number[]);
      for (let i = 1; i <= steps; i++) { const t = i / steps, u = 1 - t, [q, r, s, v] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; now.push({ x: q * a.x + r * c[0] + s * c[2] + v * c[4], y: q * a.y + r * c[1] + s * c[3] + v * c[5] }); }
      p = now[now.length - 1];
    }
  }
  return out;
}
/** The box of `n`'s outline in its own coordinates; of a group, all that is in it. */
export function ownBox(n: Node, scene: Scene): Box | undefined {
  const k = kindOf(n);
  if (k.holds) {
    const bs = scene.children(n.id).flatMap((c) => { const b = ownBox(c, scene); return b ? corners(c.m, b) : []; });
    return bs.length ? boxOf(bs) : undefined;
  }
  const b = k.box?.(n, scene) ?? boxOf(flat(k.draw(n, scene).ops, 6).flat());
  // nothing in it yet: a box of no numbers would spoil the index
  return Number.isFinite(b.w) && Number.isFinite(b.x) ? b : undefined;
}
export function boundsOf(n: Node, scene: Scene, m: Matrix = scene.world(n)): Box | undefined {
  const b = ownBox(n, scene); return b && boxOf(corners(m, b));
}
export function inside(rings: readonly Point[][], { x, y }: Point): boolean {
  let is = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) is = !is; }
  return is;
}
export function near(rings: readonly Point[][], { x, y }: Point, by: number): boolean {
  for (const r of rings) for (let i = 1; i < r.length; i++) {
    const a = r[i - 1], b = r[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(a.x + t * dx - x, a.y + t * dy - y) <= by) return true;
  }
  return false;
}
/** Whether `p`, in the world, is on `n`. */
export function hits(n: Node, scene: Scene, p: Point, slack: number): boolean {
  const k = kindOf(n); if (k.holds) return false;
  const m = scene.world(n), q = at(inv(m), p.x, p.y), by = slack / (Math.hypot(m[0], m[1]) || 1);
  if (k.text) { const b = k.box!(n, scene); return q.x >= b.x && q.y >= b.y && q.x <= b.x + b.w && q.y <= b.y + b.h; }
  const d = k.draw(n, scene), rings = flat(d.ops);
  const filled = d.paint === "ink" || (n.style?.fill && n.style.fill !== "none" && n.kind !== "arrow");
  return (filled && inside(rings, q)) || near(rings, q, (n.style?.stroke ? (n.style.width ?? 1) / 2 : 0) + by);
}
