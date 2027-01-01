// The list of layers and objects, drawn and dragged by Dragology: where a row can go is the list
// of the states it can be in, and everything between them is the library's.
import { useMemo } from "react";
import { createRoot } from "react-dom/client";
import { type Draggable, DraggableRenderer, type Svgx, translate } from "dragology";

export interface Row { id: string; name: string; layer: boolean; holds: boolean; open: boolean; on: boolean; now: boolean; hidden: boolean; locked: boolean }
/** The rows, and who holds whom, from the top to the bottom. `""` holds the layers. */
export interface Rows { rows: Record<string, Row>; kids: Record<string, string[]> }
export interface Acts { go(id: string, more: boolean): void; fold(id: string): void; hide(id: string): void; lock(id: string): void; place(id: string, parent: string | null, above: string | null): void }
const H = 32, IN = 14;
/** Every place where `id` can stand: layers among layers, objects in open layers and groups. */
export function places(s: Rows, id: string): Rows[] {
  const from = Object.keys(s.kids).find((k) => s.kids[k].includes(id))!, rest = { ...s.kids, [from]: s.kids[from].filter((k) => k !== id) }, out: Rows[] = [], layer = s.rows[id].layer;
  const visit = (at: string) => {
    if (at === id) return;
    if (at ? !layer && s.rows[at].open && !s.rows[at].locked : layer) for (let i = 0; i <= rest[at].length; i++) out.push({ ...s, kids: { ...rest, [at]: rest[at].toSpliced(i, 0, id) } });
    for (const k of rest[at] ?? []) if (k !== id && s.rows[k].open) visit(k);
  };
  visit(""); return out;
}
function rowsOf(acts: Acts, width: number, drags: boolean): Draggable<Rows> {
  return ({ state, d, isTracking }) => {
    const size = (id: string): number => 1 + (state.rows[id].open ? state.kids[id] ?? [] : []).reduce((n, k) => n + size(k), 0);
    const list = (ids: string[], depth: number, top: number): Svgx[] => ids.map((id) => { const y = top; top += size(id); return row(id, depth, y); });
    const key = (run: () => void) => (e: any) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); run(); } };
    const button = (id: string, x: number, label: string, pressed: boolean, icon: string, run: () => void, quiet = false) => <g id={id} transform={translate(x, 0)} className="do" {...flag("set", !quiet)} role="button" tabIndex={0} aria-label={label} aria-pressed={pressed || undefined} onClick={(e: any) => { e.stopPropagation(); run(); }} onKeyDown={key(run)}><rect width={26} height={H} fill="transparent" stroke="none" /><path d={icon} transform="translate(5,8) scale(0.667)" /></g>;
    function row(id: string, depth: number, y: number): Svgx {
      const r = state.rows[id], x = 6 + depth * IN, wide = width - x;
      const move = drags && !r.locked ? () => d.closest(places(state, id)).withFloating() : undefined;
      if (isTracking) return <g id={`row-${id}`} transform={translate(depth ? IN : 0, y * H)} dragologyOnDrag={move}>{list(r.open ? state.kids[id] ?? [] : [], depth + 1, 1)}</g>;
      // Dragology waits for four pixels only where the element that is dragged has the click itself.
      return <g id={`row-${id}`} transform={translate(depth ? IN : 0, y * H)} dragologyOnDrag={move} onClick={(e: any) => { e.stopPropagation(); acts.go(id, e.shiftKey); }}>
        <g className={r.layer ? "row layer" : "row"} {...flag("on", r.on)} {...flag("now", r.now)} {...flag("gone", r.hidden)} role="button" tabIndex={0} aria-pressed={r.on || undefined} onKeyDown={key(() => acts.go(id, false))}>
          <rect className="back" x={-x} width={width} height={H} /><text x={r.holds ? 24 : 8} y={21}>{cut(r.name, wide - 84)}</text>
        </g>
        {r.holds ? button(`fold-${id}`, 0, "Open", r.open, r.open ? "M5 8l7 8 7-8" : "M8 5l8 7-8 7", () => acts.fold(id)) : null}
        {button(`hide-${id}`, wide - 56, "Hide", r.hidden, r.hidden ? "M3 3l18 18 M9 5.5A10 10 0 0112 5c6 0 10 7 10 7a18 18 0 01-3 3.6 M6 7a18 18 0 00-4 5s4 7 10 7a10 10 0 004-.8" : "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M9 12a3 3 0 106 0a3 3 0 10-6 0", () => acts.hide(id), !r.hidden)}
        {button(`lock-${id}`, wide - 30, "Lock", r.locked, r.locked ? "M5 11h14v9H5z M8 11V8a4 4 0 018 0v3" : "M5 11h14v9H5z M8 11V8a4 4 0 017.5-2", () => acts.lock(id), !r.locked)}
        {list(r.open ? state.kids[id] ?? [] : [], depth + 1, 1)}
      </g>;
    }
    return <g>{list(state.kids[""], 0, 0)}</g>;
  };
}
/** Dragology blends the values of two drawings, so a state is an attribute that is there or not, never another word. */
const flag = (name: string, on: boolean) => ({ [`data-${name}`]: on ? 1 : undefined });
const cut = (t: string, w: number) => { const n = Math.max(3, Math.floor(w / 7.6)); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
function List({ state, acts, width, drags }: { state: Rows; acts: Acts; width: number; drags: boolean }) {
  const draggable = useMemo(() => rowsOf(acts, width, drags), [acts, width, drags]), count = (at: string): number => state.kids[at].reduce((n, k) => n + 1 + (state.rows[k].open && state.kids[k] ? count(k) : 0), 0);
  return <DraggableRenderer draggable={draggable} state={state} width={width} height={count("") * H} dragThreshold={4} onDropState={(s) => {
    for (const [at, now] of Object.entries(s.kids)) { const was = state.kids[at]; if (now.join() === was.join()) continue; const i = now.findIndex((k, i) => now.length > was.length ? !was.includes(k) : now.filter((x) => x !== k).join() === was.filter((x) => x !== k).join() && k !== was[i]); if (now.length >= was.length && i >= 0) { acts.place(now[i], at || null, now[i + 1] ?? null); return; } }
  }} />;
}
export function showLayers(host: HTMLElement, acts: Acts) {
  const root = createRoot(host), drags = !matchMedia("(pointer: coarse)").matches;
  return (state: Rows) => root.render(<List state={state} acts={acts} width={Math.max(200, host.clientWidth)} drags={drags} />);
}
