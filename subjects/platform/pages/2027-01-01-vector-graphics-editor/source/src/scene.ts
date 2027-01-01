// The model: a flat table of records. It knows no renderer, no DOM and no kind of shape.
import { generateKeyBetween } from "fractional-indexing";
import { I, type Matrix, mul } from "./matrix.js";

export interface Style { fill?: string; stroke?: string; width?: number; opacity?: number; dash?: number[] }
/** One object. `props` belongs to its kind; everything else is the same for all. */
export interface Node<P = any> {
  id: string; kind: string; parent: string | null; order: string;
  /** Its place in its parent: any affine transform, so it can be skewed too. */
  m: Matrix;
  name?: string; hidden?: boolean; locked?: boolean; style?: Style; props: P;
}
export type Change = { id: string; before?: Node; after?: Node };
let n = 0;
export const newId = () => `n${Date.now().toString(36)}${(n++).toString(36)}`;

export class Scene {
  readonly nodes = new Map<string, Node>();
  #kids = new Map<string | null, string[]>();
  #open: Map<string, Change> | undefined;
  #undo: Change[][] = []; #redo: Change[][] = [];
  readonly listeners = new Set<(changes: Change[]) => void>();

  get(id: string) { return this.nodes.get(id); }
  /** The children of `id`, from the bottom to the top. */
  children(id: string | null): Node[] {
    let ids = this.#kids.get(id);
    if (!ids) {
      ids = [...this.nodes.values()].filter((x) => x.parent === id).sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : 1)).map((x) => x.id);
      this.#kids.set(id, ids);
    }
    return ids.map((i) => this.nodes.get(i)!);
  }
  world(node: Node | undefined): Matrix {
    let m: Matrix = I;
    for (let p = node; p; p = p.parent ? this.nodes.get(p.parent) : undefined) m = mul(p.m, m);
    return m;
  }
  *under(id: string | null): Generator<Node> { for (const c of this.children(id)) { yield c; yield* this.under(c.id); } }
  is(what: "hidden" | "locked", node: Node | undefined): boolean {
    for (let p = node; p; p = p.parent ? this.nodes.get(p.parent) : undefined) if (p[what]) return true;
    return false;
  }
  /** A place in the order of `parent`: above `below`, or on top. */
  above(parent: string | null, below?: string): string {
    const all = this.children(parent), i = below ? all.findIndex((c) => c.id === below) : all.length - 1;
    return generateKeyBetween(all[i]?.order ?? null, all[i + 1]?.order ?? null);
  }
  under1(parent: string | null, top: string): string {
    const all = this.children(parent), i = all.findIndex((c) => c.id === top);
    return generateKeyBetween(all[i - 1]?.order ?? null, all[i]?.order ?? null);
  }
  /** All that `work` changes is one step to take back; one that runs in another joins it. */
  transact<T>(work: () => T): T {
    if (this.#open) return work();
    this.begin();
    try { const r = work(); this.commit(); return r; } catch (e) { this.cancel(); throw e; }
  }
  begin() { this.#open ??= new Map(); }
  commit() {
    const all = [...(this.#open?.values() ?? [])].filter((c) => c.before !== c.after);
    this.#open = undefined;
    if (all.length) { this.#undo.push(all); this.#redo = []; if (this.#undo.length > 300) this.#undo.shift(); }
  }
  cancel() {
    const all = [...(this.#open?.values() ?? [])]; this.#open = undefined;
    this.#apply(all.map(({ id, before, after }) => ({ id, before: after, after: before })));
  }
  put(node: Node) { this.#write([{ id: node.id, before: this.nodes.get(node.id), after: node }]); return node; }
  patch(id: string, part: Partial<Node>) { const was = this.nodes.get(id); if (was) this.put({ ...was, ...part }); }
  remove(id: string) {
    const all = [...this.under(id)].reverse(); const own = this.nodes.get(id);
    this.#write([...all, ...(own ? [own] : [])].map((x) => ({ id: x.id, before: x })));
  }
  #write(changes: Change[]) {
    if (!this.#open) { this.begin(); this.#write(changes); this.commit(); return; }
    for (const c of changes) { const was = this.#open.get(c.id); this.#open.set(c.id, { id: c.id, before: was ? was.before : c.before, after: c.after }); }
    this.#apply(changes);
  }
  #apply(changes: Change[]) {
    for (const { id, before, after } of changes) {
      if (after) this.nodes.set(id, after); else this.nodes.delete(id);
      if (!before || !after || before.parent !== after.parent || before.order !== after.order) { this.#kids.delete(before?.parent ?? null); this.#kids.delete(after?.parent ?? null); if (!after) this.#kids.delete(id); }
    }
    for (const l of this.listeners) l(changes);
  }
  /** Changes that are no step of the person: an object taken out of the tiles, or put back. */
  quiet(work: () => void) { const open = this.#open; this.#open = new Map(); try { work(); } finally { this.#open = open; } }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }
  undo() { const c = this.#undo.pop(); if (c) { this.#apply(c.map(({ id, before, after }) => ({ id, before: after, after: before })).reverse()); this.#redo.push(c); } }
  redo() { const c = this.#redo.pop(); if (c) { this.#apply(c); this.#undo.push(c); } }
  forget() { this.#undo = []; this.#redo = []; }
  /** One object on each line: two people's changes of two objects are changes of two lines. */
  toText() { return [...this.under(null)].map((x) => JSON.stringify(x)).join("\n"); }
  static fromText(text: string) { const s = new Scene(); for (const l of text.split("\n")) if (l) s.put(JSON.parse(l)); s.forget(); return s; }
}
