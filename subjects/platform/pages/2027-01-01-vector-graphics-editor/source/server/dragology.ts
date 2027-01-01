// The same gestures, asked of Dragology itself and of reach.ts.
import { createElement } from "react";
import { dragSpecToBehavior, getElementPositionCheap, lessThan, moreThan, param, Vec2 } from "dragology";
import { follow, Reaches, type Point } from "../src/reach.js";
import { at, around, turn, skew, mul, move } from "../src/matrix.js";
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function theirs(grab: (s: any) => Point, start: any, spec: (d: any) => any) { let d: any; const ctx: any = { draggable: (p: any) => { d ??= p.d; const q = grab(p.state); return createElement("g", { id: "grabbed", transform: `translate(${q.x},${q.y})` }); }, draggedPath: "grabbed/", draggedId: "grabbed", anchorPos: Vec2(0), startState: start, debug: { varyVisualizer: false } }; getElementPositionCheap(ctx, start); const run = dragSpecToBehavior(spec(d), ctx); return (p: Point) => run({ pointer: Vec2(p.x, p.y) }) as any; }
const f = mul(move(300, 200), mul(turn(0.5), skew(0.4))), by = (r: number) => around(300, 200, turn(r));
const cases: [string, (s: any) => Point, any, (d: any) => any, (d: Reaches<any>) => any][] = [
  ["move", (s) => ({ x: 400 + s.x, y: 300 + s.y }), { x: 0, y: 0 }, (d) => d.vary({ x: 0, y: 0 }, [param("x"), param("y")]), (d) => d.vary({ x: 0, y: 0 }, ["x", "y"])],
  ["size, turned and skewed", (s) => at(f, s.w, s.h), { w: 120, h: 80 }, (d) => d.vary({ w: 120, h: 80 }, [param("w"), param("h")], { constraint: (s: any) => [moreThan(s.w, 1), moreThan(s.h, 1)] }), (d) => d.vary({ w: 120, h: 80 }, ["w", "h"], { w: [1, 1e9], h: [1, 1e9] })],
  ["size, kept proportions", (s) => at(f, s.w, s.h), { w: 120, h: 80 }, (d) => d.varyFunc([1], ([k]: number[]) => ({ w: 120 * k, h: 80 * k }), { constraint: (s: any) => moreThan(s.w, 1) }), (d) => d.varyFunc([1], ([k]) => ({ w: 120 * k, h: 80 * k }), [[1 / 120, 1e9]])],
  ["turn", (s) => at(by(s.r), 420, 200), { r: 0 }, (d) => d.vary({ r: 0 }, param("r")), (d) => d.vary({ r: 0 }, ["r"], { r: [-Math.PI, Math.PI] })],
  ["skew", (s) => at(skew(s.k), 50, 100), { k: 0 }, (d) => d.vary({ k: 0 }, param("k"), { constraint: (s: any) => [lessThan(s.k, 1.4), moreThan(s.k, -1.4)] }), (d) => d.vary({ k: 0 }, ["k"], { k: [-1.4, 1.4] })],
  ["one axis, sticky", (s) => ({ x: 400 + s.x, y: 300 + s.y }), { x: 0, y: 0 }, (d) => d.closest([d.vary({ x: 0, y: 0 }, param("x")), d.vary({ x: 0, y: 0 }, param("y"))], { stickiness: 4 }), (d) => d.closest([d.vary({ x: 0, y: 0 }, ["x"]), d.vary({ x: 0, y: 0 }, ["y"])], 4)],
  ["24 steps", (s) => at(by(s.r), 420, 200), { r: 0 }, (d) => d.closest(Array.from({ length: 24 }, (_, i) => ({ r: (i * Math.PI) / 12 }))), (d) => d.only(Array.from({ length: 24 }, (_, i) => ({ r: (i * Math.PI) / 12 })))],
  ["between five", (s) => ({ x: s.x, y: s.y }), { x: 100, y: 100 }, (d) => d.between([[100, 100], [500, 120], [450, 400], [140, 380], [320, 260]].map(([x, y]) => ({ x, y }))), (d) => d.between([[100, 100], [500, 120], [450, 400], [140, 380], [320, 260]].map(([x, y]) => ({ x, y })))],
];
for (const [name, grab, start, a, b] of cases) {
  const run = theirs(grab, start, a), d = new Reaches<any>(grab, 0.1), t0 = performance.now(); let r: any; for (let i = 0; i < 50; i++) r = b(d); const make = (performance.now() - t0) / 50; const text = JSON.stringify(r); r = JSON.parse(text);
  const p0 = grab(start), ps = Array.from({ length: 400 }, () => ({ x: 0, y: 0 })); let p = { ...p0 }; for (const q of ps) { p = { x: p.x + (rnd() - 0.5) * 60 + (p0.x - p.x) * 0.02, y: p.y + (rnd() - 0.5) * 60 + (p0.y - p.y) * 0.02 }; Object.assign(q, p); }
  let t = performance.now(); const A = ps.map(run), ta = (performance.now() - t) / 400; t = performance.now(); let way = ""; const B = ps.map((q) => { const z = follow<any>(r, q, way); way = z.way; return z; }), tb = (performance.now() - t) / 400;
  let worse = 0, better = 0, most = 0; A.forEach((x, i) => { const dist = x.grabPos.sub ? Math.hypot(x.grabPos.x - B[i].at.x, x.grabPos.y - B[i].at.y) : 0; most = Math.max(most, dist); if (B[i].gap > x.gap + 0.2) worse++; if (x.gap > B[i].gap + 0.2) better++; });
  console.log(name.padEnd(26), "apart at most", most.toFixed(2), "px | ours nearer", better, "theirs nearer", worse, "of 400 |", text.length, "bytes, made in", make.toFixed(2), "ms | a move", ta.toFixed(3), "->", tb.toFixed(4), "ms");
}
