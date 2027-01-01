// A gesture away from the editor: the Durable Object begins it on the whole drawing to say what can
// be reached, and again at the drop; the page begins it on the few objects it was handed.
import { COMMANDS } from "../src/commands.js";
import { boundsOf } from "../src/kinds.js";
import type { Box } from "../src/matrix.js";
import type { Reach } from "../src/reach.js";
import type { Node, Scene } from "../src/scene.js";
import { arrowEnd, byHandle, type Press, TOOLS } from "../src/tools.js";

export interface Grab { handle?: string; at: Press; zoom: number; seen: Box }
/** What the page gets to drag: these objects, all they hang on, and where the pointer can take them. */
export interface Lifted { grab: Grab; ids: string[]; moving: { id: string; s: number }[]; nodes: Node[]; reach: Reach }
export function editor(scene: Scene, selection: string[], g: Pick<Grab, "zoom" | "seen">, inGroup?: string, find?: (b: Box) => Node[], given?: Reach) {
  const all = (b: Box) => [...scene.nodes.values()].filter((n) => { const q = n.kind !== "group" && n.kind !== "layer" && boundsOf(n, scene); return q && q.x <= b.x + b.w && q.x + q.w >= b.x && q.y <= b.y + b.h && q.y + q.h >= b.y; });
  const e: any = { scene, selection: selection.filter((i) => scene.get(i)), inGroup, given, guides: [], hint: "", view: { zoom: g.zoom, seen: g.seen, in: find ?? all }, changed() {}, touched() {}, take() {}, lift() {}, write() {}, select(ids: string[]) { e.selection = [...new Set(ids)]; }, now: (name: string, args: any) => scene.transact(() => COMMANDS[name].run(scene, args)) };
  return e;
}
export function begin(e: any, g: Grab) {
  if (g.handle === "from" || g.handle === "to") return arrowEnd(e, g.at, e.selection[0], g.handle);
  return (g.handle ? byHandle(e, g.handle, g.at) : TOOLS.select.down!(e, g.at)) || undefined;
}
