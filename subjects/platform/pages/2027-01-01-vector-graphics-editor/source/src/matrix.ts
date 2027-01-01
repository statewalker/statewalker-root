// Affine transforms, in double precision: x' = a·x + c·y + e, y' = b·x + d·y + f.
export type Matrix = readonly [number, number, number, number, number, number];
export interface Point { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export const I: Matrix = [1, 0, 0, 1, 0, 0];
/** First `n`, then `m`. */
export const mul = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
export const inv = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const k = a * d - b * c || 1e-12;
  return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k];
};
export const at = (m: Matrix, x: number, y: number): Point => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
export const move = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];
export const around = (x: number, y: number, m: Matrix): Matrix => mul(move(x, y), mul(m, move(-x, -y)));
export const turn = (r: number): Matrix => [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
export const scale = (x: number, y = x): Matrix => [x, 0, 0, y, 0, 0];
export const skew = (x: number, y = 0): Matrix => [1, Math.tan(y), Math.tan(x), 1, 0, 0];
/** The parts a person reads and sets: m = move · turn · skew · scale. */
export function parts([a, b, c, d, e, f]: Matrix) {
  const sx = Math.hypot(a, b) || 1e-12;
  return { x: e, y: f, turn: Math.atan2(b, a), sx, skew: Math.atan2(a * c + b * d, a * d - b * c), sy: (a * d - b * c) / sx };
}
export const whole = (p: ReturnType<typeof parts>): Matrix => mul(mul(mul(move(p.x, p.y), turn(p.turn)), skew(p.skew)), scale(p.sx, p.sy));
export const corners = (m: Matrix, b: Box): Point[] => [at(m, b.x, b.y), at(m, b.x + b.w, b.y), at(m, b.x + b.w, b.y + b.h), at(m, b.x, b.y + b.h)];
export function boxOf(ps: readonly Point[]): Box {
  let x = Infinity, y = Infinity, X = -Infinity, Y = -Infinity;
  for (const p of ps) { if (p.x < x) x = p.x; if (p.y < y) y = p.y; if (p.x > X) X = p.x; if (p.y > Y) Y = p.y; }
  return { x, y, w: X - x, h: Y - y };
}
export const join = (bs: readonly Box[]): Box => boxOf(bs.flatMap((b) => [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y + b.h }]));
