// Everything a person, a script or an agent can do to a drawing, by name, with plain JSON arguments.
import { around, at, type Box, boxOf, corners, I, inv, join, type Matrix, move, mul } from "./matrix.js";
import { boundsOf, kindOf, ownBox, type Sub, subOps, type Op } from "./kinds.js";
import { generateKeyBetween } from "fractional-indexing";
import { type Node, newId, type Scene } from "./scene.js";

export interface Command<A = any> { title: string; run(scene: Scene, args: A): string[] | void | Promise<string[] | void> }
/** Those of `ids` that are in none of the others. */
export const tops = (scene: Scene, ids: readonly string[]): Node[] =>
  ids.map((i) => scene.get(i)).filter((n): n is Node => !!n && !scene.is("locked", n)).filter((n) => { for (let p = n.parent; p; p = scene.get(p)?.parent ?? null) if (ids.includes(p)) return false; return true; });
/** In the order they are drawn. */
const drawn = (scene: Scene, ids: readonly string[]) => { const all = new Map([...scene.under(null)].map((n, i) => [n.id, i])); return tops(scene, ids).sort((a, b) => all.get(a.id)! - all.get(b.id)!); };
const to = (scene: Scene, n: Node, world: Matrix, parent = n.parent): Matrix => mul(inv(scene.world(parent ? scene.get(parent) : undefined)), world);
function copy(scene: Scene, n: Node, parent: string | null, m: Matrix, names = new Map<string, string>()): string {
  const id = newId(); names.set(n.id, id);
  scene.put({ ...n, id, parent, m, order: scene.above(parent) });
  for (const c of scene.children(n.id)) copy(scene, c, id, c.m, names);
  return id;
}
export const toSubs = (ops: readonly Op[]): Sub[] => {
  const out: Sub[] = []; let s: Sub | undefined;
  for (const o of ops) {
    const p = s?.points, last = p?.[p.length - 1];
    if (o[0] === "M") out.push(s = { closed: false, points: [{ x: o[1], y: o[2] }] });
    else if (o[0] === "L") p!.push({ x: o[1], y: o[2] });
    else if (o[0] === "Z") { s!.closed = true; const a = p![0], z = p![p!.length - 1]; if (p!.length > 2 && Math.hypot(a.x - z.x, a.y - z.y) < 1e-6) { a.in = z.in; p!.pop(); } }
    else {
      const c = o[0] === "Q" ? [last!.x + (o[1] - last!.x) * 2 / 3, last!.y + (o[2] - last!.y) * 2 / 3, o[3] + (o[1] - o[3]) * 2 / 3, o[4] + (o[2] - o[4]) * 2 / 3, o[3], o[4]] : (o.slice(1) as number[]);
      last!.out = [c[0] - last!.x, c[1] - last!.y]; p!.push({ x: c[4], y: c[5], in: [c[2] - c[4], c[3] - c[5]] });
    }
  }
  return out;
};
export const pathText = (ops: readonly Op[], m: Matrix = I, digits = 2) => ops.map((o) => {
  const v: string[] = []; for (let i = 1; i < o.length; i += 2) { const p = at(m, o[i] as number, o[i + 1] as number); v.push(`${+p.x.toFixed(digits)} ${+p.y.toFixed(digits)}`); }
  return o[0] + v.join(" ");
}).join("");

export const COMMANDS: Record<string, Command> = {
  create: { title: "Create", run: (s, { node }) => { const id = node.id ?? newId(); s.put({ m: I, parent: null, props: {}, ...node, id, order: node.order ?? s.above(node.parent ?? null) }); return [id]; } },
  delete: { title: "Delete", run: (s, { ids }) => { for (const n of tops(s, ids)) s.remove(n.id); return []; } },
  /** Carries them through `matrix`, in the coordinates of the world. */
  transform: { title: "Transform", run: (s, { ids, matrix }) => { for (const n of tops(s, ids)) s.patch(n.id, { m: to(s, n, mul(matrix, s.world(n))) }); return ids; } },
  style: {
    title: "Style", run: (s, { ids, style }) => {
      const on = (n: Node) => { if (kindOf(n).holds && style.opacity === undefined) s.children(n.id).forEach(on); else s.patch(n.id, { style: { ...n.style, ...style } }); };
      tops(s, ids).forEach(on); return ids;
    },
  },
  set: { title: "Set", run: (s, { ids, props, ...part }) => { for (const id of ids) { const n = s.get(id); if (n) s.patch(id, { ...part, ...(props && { props: { ...n.props, ...props } }) }); } return ids; } },
  group: {
    title: "Group", run: (s, { ids }) => {
      const all = drawn(s, ids); if (all.length < 1) return ids;
      const top = all[all.length - 1], id = newId();
      s.put({ id, kind: "group", parent: top.parent, order: s.above(top.parent, top.id), m: I, props: {} });
      for (const n of all) { const m = to(s, n, s.world(n), id); s.patch(n.id, { parent: id, order: s.above(id), m }); }
      return [id];
    },
  },
  ungroup: {
    title: "Ungroup", run: (s, { ids }) => tops(s, ids).flatMap((g) => {
      if (g.kind !== "group") return [g.id];
      let below = g.id;
      const out = s.children(g.id).map((c) => { s.patch(c.id, { parent: g.parent, order: s.above(g.parent, below), m: mul(g.m, c.m) }); return (below = c.id); });
      s.remove(g.id); return out;
    }),
  },
  duplicate: { title: "Duplicate", run: (s, { ids, by = [16, 16] }) => drawn(s, ids).map((n) => copy(s, n, n.parent, to(s, n, mul(move(by[0], by[1]), s.world(n))))) },
  order: {
    title: "Order", run: (s, { ids, to: where }) => {
      for (const n of drawn(s, ids)) {
        const all = s.children(n.parent), i = all.findIndex((c) => c.id === n.id);
        if (where === "front") s.patch(n.id, { order: s.above(n.parent) });
        else if (where === "back") s.patch(n.id, { order: s.under1(n.parent, all[0].id) });
        else if (where === "up" && all[i + 1]) s.patch(n.id, { order: s.above(n.parent, all[i + 1].id) });
        else if (where === "down" && all[i - 1]) s.patch(n.id, { order: s.under1(n.parent, all[i - 1].id) });
      }
      return ids;
    },
  },
  /** Puts one right above `above`, or at the bottom, in `parent`; it stays where it is on the drawing. */
  place: {
    title: "Move in layers", run: (s, { id, parent, above }) => {
      const n = s.get(id)!; for (let p = parent; p; p = s.get(p)?.parent ?? null) if (p === id) throw new Error("A group can't hold itself.");
      const m = to(s, n, s.world(n), parent), all = s.children(parent).filter((c) => c.id !== id), i = above ? all.findIndex((c) => c.id === above) : -1;
      s.patch(id, { parent, m, order: generateKeyBetween(all[i]?.order ?? null, all[i + 1]?.order ?? null) }); return [id];
    },
  },
  align: {
    title: "Align", run: (s, { ids, to: side }) => {
      const all = tops(s, ids).map((n) => ({ n, b: boundsOf(n, s)! })).filter((x) => x.b), w = join(all.map((x) => x.b));
      for (const { n, b } of all) {
        const dx = side === "left" ? w.x - b.x : side === "right" ? w.x + w.w - b.x - b.w : side === "center" ? w.x + w.w / 2 - b.x - b.w / 2 : 0;
        const dy = side === "top" ? w.y - b.y : side === "bottom" ? w.y + w.h - b.y - b.h : side === "middle" ? w.y + w.h / 2 - b.y - b.h / 2 : 0;
        s.patch(n.id, { m: to(s, n, mul(move(dx, dy), s.world(n))) });
      }
      return ids;
    },
  },
  flip: { title: "Flip", run: (s, { ids, across = "x" }) => { const all = tops(s, ids), b = join(all.map((n) => boundsOf(n, s)!)); return COMMANDS.transform.run(s, { ids, matrix: around(b.x + b.w / 2, b.y + b.h / 2, across === "x" ? [-1, 0, 0, 1, 0, 0] : [1, 0, 0, -1, 0, 0]) }); } },
  outline: {
    title: "Convert to Path", run: (s, { ids }) => {
      for (const n of tops(s, ids)) { const k = kindOf(n); if (k.holds || k.text || n.kind === "path") continue; const d = k.draw(n, s); s.put({ ...n, kind: "path", style: d.paint === "ink" ? { fill: n.style?.stroke } : n.style, props: { subs: toSubs(d.ops) } }); }
      return ids;
    },
  },
  /** unite, subtract, intersect, exclude: curves stay curves. */
  combine: {
    title: "Combine Shapes", run: async (s, { ids, how = "unite" }) => {
      const { default: paper } = await import("paper/dist/paper-core.js" as string);
      const all = drawn(s, ids).filter((n) => !kindOf(n).holds && !kindOf(n).text); if (all.length < 2) return ids;
      paper.setup(new paper.Size(1, 1));
      const shapes = all.map((n) => new paper.CompoundPath(pathText(kindOf(n).draw(n, s).ops, s.world(n), 6)));
      const out = shapes.slice(1).reduce((a: any, b: any) => a[how](b, { insert: false }), shapes[0]);
      const subs: Sub[] = (out.children ?? [out]).map((c: any) => ({ closed: c.closed, points: c.segments.map((g: any) => ({ x: g.point.x, y: g.point.y, ...(g.handleIn.isZero() ? {} : { in: [g.handleIn.x, g.handleIn.y] }), ...(g.handleOut.isZero() ? {} : { out: [g.handleOut.x, g.handleOut.y] }) })) }));
      const low = all[0], id = newId(), b = boxOf(subs.flatMap((x) => x.points));
      if (!subs.some((x) => x.points.length)) return ids;
      return s.transact(() => {
        // from its own corner, so that its numbers stay small wherever it is
        for (const x of subs) for (const p of x.points) { p.x -= b.x; p.y -= b.y; }
        s.put({ id, kind: "path", parent: low.parent, order: s.above(low.parent, all[all.length - 1].parent === low.parent ? all[all.length - 1].id : undefined), style: low.style, m: to(s, low, move(b.x, b.y)), props: { subs } });
        for (const n of all) s.remove(n.id);
        return [id];
      });
    },
  },
};
/** The box and the axes of a selection: one object keeps its own, several have the world's. */
export function frameOf(s: Scene, ids: readonly string[]): { m: Matrix; box: Box } | undefined {
  const all = tops(s, ids).length ? tops(s, ids) : ids.map((i) => s.get(i)).filter((n): n is Node => !!n);
  if (all.length === 1) { const box = ownBox(all[0], s); return box && { m: s.world(all[0]), box }; }
  const bs = all.map((n) => boundsOf(n, s)).filter((b): b is Box => !!b);
  return bs.length ? { m: I, box: join(bs) } : undefined;
}
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** The drawing as SVG: the same kinds, another renderer, without a browser. */
export function toSvg(s: Scene, only?: readonly string[]): string {
  const roots = only?.length ? tops(s, only) : s.children(null), bs = roots.filter((n) => !n.hidden).map((n) => boundsOf(n, s)).filter((b): b is Box => !!b), b = bs.length ? join(bs) : { x: 0, y: 0, w: 1, h: 1 };
  const f = (n: number) => String(+n.toFixed(3)), tf = (m: Matrix) => (m.every((v, i) => v === I[i]) ? "" : ` transform="matrix(${m.map((v) => +v.toFixed(5)).join(" ")})"`);
  const one = (n: Node, m: Matrix, pad: string): string => {
    if (n.hidden) return "";
    const k = kindOf(n), y = n.style ?? {}, o = y.opacity !== undefined && y.opacity < 1 ? ` opacity="${f(y.opacity)}"` : "", name = n.name ? `<title>${esc(n.name)}</title>` : "";
    if (k.holds) return `${pad}<g id="${n.id}"${tf(m)}${o}>${name}\n${s.children(n.id).map((c) => one(c, c.m, `${pad}  `)).join("")}${pad}</g>\n`;
    if (k.text) { const t = k.text(n), x = t.align === "center" ? t.width / 2 : t.align === "right" ? t.width : 0; return `${pad}<text id="${n.id}"${tf(m)}${o} font-family="Geist, sans-serif" font-size="${f(t.size)}" font-weight="${n.props.weight ?? 400}" fill="${y.fill ?? "#000"}"${t.align === "left" ? "" : ` text-anchor="${t.align === "center" ? "middle" : "end"}"`}>${t.lines.map((l, i) => `<tspan x="${f(x)}" y="${f((i + 0.77) * t.height)}">${esc(l)}</tspan>`).join("")}</text>\n`; }
    const d = k.draw(n, s), ink = d.paint === "ink";
    const head = d.head ? `<path d="${pathText(d.head)}" fill="${y.stroke}"/>` : "";
    const path = `<path${head ? "" : ` id="${n.id}"${tf(m)}${o}`} d="${pathText(d.ops)}" fill="${ink ? y.stroke : n.kind === "arrow" ? "none" : (y.fill ?? "none")}"${ink ? "" : ' fill-rule="evenodd"'}${!ink && y.stroke && y.stroke !== "none" ? ` stroke="${y.stroke}" stroke-width="${f(y.width ?? 1)}" stroke-linejoin="round" stroke-linecap="round"${y.dash ? ` stroke-dasharray="${y.dash.join(" ")}"` : ""}` : ""}`;
    return pad + (head ? `<g id="${n.id}"${tf(m)}${o}>${path}/>${head}</g>` : name ? `${path}>${name}</path>` : `${path}/>`) + "\n";
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(b.x - 8)} ${f(b.y - 8)} ${f(b.w + 16)} ${f(b.h + 16)}">\n${roots.map((n) => one(n, s.world(n), "  ")).join("")}</svg>\n`;
}
export { corners };
