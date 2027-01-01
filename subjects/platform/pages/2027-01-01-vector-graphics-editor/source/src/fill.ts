// An area as triangles that never lie over one another. Earcut is the fastest, but wants outlines
// that don't cross themselves and holes it is told of; Clipper2 makes such ones of any others.
import earcut, { flatten } from "earcut";
import { FillRule, union } from "clipper2-ts";
import { inside } from "./kinds.js";
import type { Point } from "./matrix.js";

const FINE = 64;
const size = (r: Point[]) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j].x * r[i].y - r[i].x * r[j].y; return s; };
/** Outlines that don't cross, each with its holes. */
export function clean(rings: Point[][], rule: "nonzero" | "evenodd"): Point[][][] {
  const out = union(rings.map((r) => r.map((p) => ({ x: Math.round(p.x * FINE), y: Math.round(p.y * FINE) }))), [], rule === "nonzero" ? FillRule.NonZero : FillRule.EvenOdd).map((r) => r.map((p) => ({ x: p.x / FINE, y: p.y / FINE })));
  const outer = out.filter((r) => size(r) > 0).sort((a, b) => size(a) - size(b)).map((r) => [r]);
  for (const h of out) if (size(h) < 0) outer.find((o) => inside([o[0]], h[0]))?.push(h);
  return outer;
}
/** `simple`: one outline that is known not to cross itself. */
export function triangles(rings: Point[][], rule: "nonzero" | "evenodd", simple = false) {
  const positions: number[] = [], indices: number[] = [];
  for (const area of simple ? [rings] : clean(rings, rule)) { const d = flatten(area.map((r) => r.map((p) => [p.x, p.y]))), from = positions.length / 2; for (const v of d.vertices) positions.push(v); for (const i of earcut(d.vertices, d.holes, d.dimensions)) indices.push(i + from); }
  return { positions, indices };
}
