// Where a grabbed point can go, as plain data. One side works out the states a gesture can reach (the
// page itself, or the server that holds the drawing); the other follows the pointer through them
// without asking again. The ways to say it, and how they answer, are those of Dragology (MIT):
// vary, closest with its stickiness, between with its triangles.
import Delaunator from "delaunator";

export interface Point { x: number; y: number }
type Nums = number[];
/** What can be reached. Numbers of a state are in the order of `keys`; `rest` is the same in all of it. */
export type Reach =
  /** All of a line or a plane: from `at` by any amounts of `by`, within `lim`. Exact. */
  | { t: "flat"; keys: string[]; rest: object; at: Nums; v: Nums; by: Nums[]; dv: Nums[]; lim: [number | null, number | null][] }
  /** States at points, and the lines or triangles between them. */
  | { t: "net"; keys: string[]; rest: object; at: Nums[]; v: Nums[]; cells: Nums[] }
  | { t: "closest"; of: Reach[]; stick: number }
  /** Pulled to lines of other objects: `x`, `y` are how far the state must go to lie on one. */
  | { t: "snap"; of: Reach; far: number; x: [number, number][]; y: [number, number][] };
export interface Found<S> { s: S; at: Point; gap: number; /** Which of the choices: another one than before is a change to be shown. */ way: string }

const round = (v: number) => +v.toPrecision(9);
const nums = (s: any) => Object.keys(s).filter((k) => typeof s[k] === "number");
const split = (s: any, keys: string[]) => ({ rest: Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k))), v: keys.map((k) => round(s[k])) });
/** Says what can be reached; `grab` is where a state puts the grabbed point, `far` the error in it that nobody sees. */
export class Reaches<S extends object> {
  constructor(readonly grab: (s: S) => Point, readonly far: number) {}
  #at = (s: S): Nums => { const p = this.grab(s); return [round(p.x), round(p.y)]; };
  /** One number or two of `from`, each within its limits. */
  vary(from: S, params: (keyof S & string)[], lim: Partial<Record<string, [number, number]>> = {}): Reach {
    return this.varyFunc(params.map((k) => from[k] as number), (v) => ({ ...from, ...Object.fromEntries(params.map((k, i) => [k, v[i]])) }), params.map((k) => lim[k] ?? [-Infinity, Infinity]));
  }
  varyFunc(from: Nums, make: (v: Nums) => S, lim: [number, number][] = from.map(() => [-Infinity, Infinity])): Reach {
    const s0 = make(from), keys = nums(s0), a = split(s0, keys), at = this.#at(s0), all = (v: Nums) => { const s = make(v); return [...this.#at(s), ...split(s, keys).v]; }, o = all(from);
    const size = from.map((v, i) => Math.min(Math.max(1, Math.abs(v)), (lim[i][1] - lim[i][0]) / 2)), dir = from.map((v, i) => (v + size[i] <= lim[i][1] ? 1 : -1));
    const d = from.map((_, i) => all(from.with(i, from[i] + size[i] * dir[i])).map((v, k) => (v - o[k]) / size[i] / dir[i]));
    // Is it straight? Then three numbers say all of it. Looked at halfway, and at both together.
    const straight = [from.map((_, i) => size[i] * dir[i] * 0.37), ...from.map((_, j) => from.map((_, i) => (i === j ? size[i] * dir[i] * 0.5 : 0)))].every((step) => { const w = all(from.map((v, i) => v + step[i])); return w.every((v, k) => Math.abs(v - o[k] - step.reduce((n, t, i) => n + t * d[i][k], 0)) <= (k < 2 ? this.far / 100 : 1e-6 * (1 + Math.abs(v)))); });
    if (straight) return { t: "flat", keys, rest: a.rest, at, v: a.v, by: d.map((q) => q.slice(0, 2).map(round)), dv: d.map((q) => q.slice(2).map(round)), lim: lim.map(([l, h], i) => [l === -Infinity ? null : round(l - from[i]), h === Infinity ? null : round(h - from[i])]) };
    if (from.length > 1 || !lim[0].every(Number.isFinite)) throw new Error("What bends needs one number, with limits");
    // A curve: points so near one another that the line between two is the curve.
    const [lo, hi] = lim[0], list: { t: number; w: Nums }[] = [], add = (t: number, w: Nums) => list.push({ t, w }), cut = (l: number, L: Nums, h: number, H: Nums, deep: number) => { const m = (l + h) / 2, M = all([m]); if (deep < 3 || (deep < 12 && Math.hypot(M[0] - (L[0] + H[0]) / 2, M[1] - (L[1] + H[1]) / 2) > this.far)) { cut(l, L, m, M, deep + 1); cut(m, M, h, H, deep + 1); } else add(h, H); };
    add(lo, all([lo])); cut(lo, list[0].w, hi, all([hi]), 0);
    return { t: "net", keys, rest: a.rest, at: list.map((q) => q.w.slice(0, 2)), v: list.map((q) => q.w.slice(2)), cells: list.slice(1).map((_, i) => [i, i + 1]) };
  }
  /** Just these states. */
  only(states: S[]): Reach { const keys = nums(states[0]); return { t: "net", keys, rest: split(states[0], keys).rest, at: states.map(this.#at), v: states.map((s) => split(s, keys).v), cells: [] }; }
  /** These states and all that lies between them. */
  between(states: S[]): Reach {
    const r = this.only(states) as Reach & { t: "net" }, t = states.length > 2 ? Delaunator.from(r.at as [number, number][]).triangles : [];
    for (let i = 0; i < t.length; i += 3) r.cells.push([t[i], t[i + 1], t[i + 2]]); if (!r.cells.length) r.cells = r.at.slice(1).map((_, i) => [i, i + 1]); return r;
  }
  closest(of: Reach[], stick = 0): Reach { return { t: "closest", of, stick }; }
  snap(of: Reach, far: number, x: [number, number][], y: [number, number][]): Reach { return { t: "snap", of, far, x, y }; }
}

const clamp = (v: number, [l, h]: [number | null, number | null]) => Math.min(h ?? Infinity, Math.max(l ?? -Infinity, v));
const along = (p: Point, a: Nums, b: Nums) => { const n = b[0] * b[0] + b[1] * b[1]; return n ? ((p.x - a[0]) * b[0] + (p.y - a[1]) * b[1]) / n : 0; };
const state = (keys: string[], rest: object, v: Nums): any => { const s: any = { ...rest }; keys.forEach((k, i) => { s[k] = v[i]; }); return s; };
/** The state nearest to the pointer. `last` is the way taken before, which closest may stick to. */
export function follow<S>(r: Reach, p: Point, last = ""): Found<S> {
  if (r.t === "closest") {
    const was = +last.split("/")[0], deep = last.slice(last.indexOf("/") + 1); let best: Found<S> | undefined, least = Infinity;
    r.of.forEach((o, i) => { const f = follow<S>(o, p, i === was ? deep : ""), g = f.gap - (last && i === was ? r.stick : 0); if (g < least) { least = g; best = { ...f, way: `${i}/${f.way}` }; } });
    return best!;
  }
  if (r.t === "snap") {
    const f = follow<S & Record<string, any>>(r.of, p, last), s: any = { ...f.s, lines: [] }, o: any = r.of.t === "closest" ? r.of.of[+f.way.split("/")[0]] : r.of;
    for (const [k, all, q] of [["dx", r.x, "x"], ["dy", r.y, "y"]] as const) { if (o.t === "flat" && !o.dv.some((d: Nums) => d[o.keys.indexOf(k)])) continue; let to = r.far, line: number | undefined; for (const [d, at] of all) if (Math.abs(d - s[k]) < Math.abs(to)) { to = d - s[k]; line = at; } if (line !== undefined) { s[k] += to; s.lines.push({ [q]: line }); } }
    return { ...f, s };
  }
  if (r.t === "flat") {
    const { at: a, by, lim } = r, d = (u: Nums) => Math.hypot(a[0] + u.reduce((n, t, i) => n + t * by[i][0], 0) - p.x, a[1] + u.reduce((n, t, i) => n + t * by[i][1], 0) - p.y); let u = [clamp(along(p, a, by[0]), lim[0])];
    if (by.length > 1) {
      const [b, c] = by, k = b[0] * c[1] - b[1] * c[0], x = p.x - a[0], y = p.y - a[1]; u = [(x * c[1] - y * c[0]) / k, (b[0] * y - b[1] * x) / k];
      // Out of its limits, the nearest place is on one of the edges.
      if (!k || u.some((v, i) => clamp(v, lim[i]) !== v)) { const edges = lim.flatMap((l, i) => l.filter((v) => v !== null).map((v) => { const o = 1 - i, t = clamp(along(p, [a[0] + v * by[i][0], a[1] + v * by[i][1]], by[o]), lim[o]); return i ? [t, v] : [v, t]; })); u = edges.sort((m, n) => d(m) - d(n))[0] ?? [clamp(along(p, a, b), lim[0]), 0]; }
    }
    const at = { x: a[0] + u.reduce((n, t, i) => n + t * by[i][0], 0), y: a[1] + u.reduce((n, t, i) => n + t * by[i][1], 0) };
    return { s: state(r.keys, r.rest, r.v.map((v, k) => v + u.reduce((n, t, i) => n + t * r.dv[i][k], 0))), at, gap: Math.hypot(at.x - p.x, at.y - p.y), way: "" };
  }
  let gap = Infinity, on: [number, number][] = [], at = p, way = ""; const A = r.at;
  const edge = (i: number, j: number) => { const a = A[i], b = [A[j][0] - a[0], A[j][1] - a[1]], t = clamp(along(p, a, b), [0, 1]), x = a[0] + b[0] * t, y = a[1] + b[1] * t, g = Math.hypot(x - p.x, y - p.y); if (g < gap) { gap = g; on = [[i, 1 - t], [j, t]]; at = { x, y }; } };
  if (!r.cells.length) A.forEach((a, i) => { const g = Math.hypot(a[0] - p.x, a[1] - p.y); if (g < gap) { gap = g; on = [[i, 1]]; at = { x: a[0], y: a[1] }; way = String(i); } });
  for (const c of r.cells) {
    if (c.length === 2) { edge(c[0], c[1]); continue; } const [a, b, d] = c.map((i) => A[i]), k = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]), v = ((p.x - a[0]) * (d[1] - a[1]) - (p.y - a[1]) * (d[0] - a[0])) / k, w = ((b[0] - a[0]) * (p.y - a[1]) - (b[1] - a[1]) * (p.x - a[0])) / k;
    if (v >= 0 && w >= 0 && v + w <= 1) { gap = 0; at = p; on = [[c[0], 1 - v - w], [c[1], v], [c[2], w]]; break; } edge(c[0], c[1]); edge(c[1], c[2]); edge(c[2], c[0]);
  }
  return { s: state(r.keys, r.rest, r.keys.map((_, k) => on.reduce((n, [i, t]) => n + r.v[i][k] * t, 0))), at, gap, way };
}
