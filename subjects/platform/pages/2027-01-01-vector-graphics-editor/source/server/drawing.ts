// The Durable Object that holds one drawing. When somebody grabs something, it answers with all the
// states that can be reached (reach.ts); the page follows the pointer through them by itself, and the
// object is asked again only where the drop is. Gestures are those of the page, unchanged.
import "./widths.js";
import { DurableObject } from "cloudflare:workers";
import { boundsOf } from "../src/kinds.js";
import { COMMANDS } from "../src/commands.js";
import { Reaches } from "../src/reach.js";
import { type Node, Scene } from "../src/scene.js";
import { diagram } from "../src/samples.js";
import { arrowEnd, byHandle, type Press, TOOLS } from "../src/tools.js";

/** What was grabbed: enough to begin the same gesture again at the drop. */
export interface Grab { drag: string; ids: string[]; handle?: string; at: Press; zoom: number; seen: { x: number; y: number; w: number; h: number } }
interface Who { name: string; grab?: Grab; keys?: Press; rev?: string }
export class Drawing extends DurableObject {
  scene = new Scene();
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never); const { sql } = ctx.storage; sql.exec("CREATE TABLE IF NOT EXISTS nodes (id TEXT PRIMARY KEY, node TEXT)");
    for (const r of sql.exec<{ node: string }>("SELECT node FROM nodes")) { const n = JSON.parse(r.node); this.scene.put(n); } if (!this.scene.nodes.size) { this.scene = diagram(); for (const n of this.scene.nodes.values()) this.#keep(n.id, n); } this.scene.forget();
  }
  #keep(id: string, n?: Node) { if (n) this.ctx.storage.sql.exec("INSERT OR REPLACE INTO nodes VALUES (?, ?)", id, JSON.stringify(n)); else this.ctx.storage.sql.exec("DELETE FROM nodes WHERE id = ?", id); }
  fetch() { const { 0: page, 1: own } = new WebSocketPair(); this.ctx.acceptWebSocket(own); own.serializeAttachment({ name: crypto.randomUUID().slice(0, 4) } satisfies Who); own.send(JSON.stringify({ t: "drawing", nodes: [...this.scene.nodes.values()] })); return new Response(null, { status: 101, webSocket: page }); }
  /** The gestures ask an editor for the drawing and what is in sight; here both come from the message. */
  #begin(g: Grab) {
    const { scene } = this, box = (n: Node) => boundsOf(n, scene), e: any = { scene, selection: g.ids.filter((i) => scene.get(i)), inGroup: undefined, view: { zoom: g.zoom, seen: g.seen, in: (b: Grab["seen"]) => [...scene.nodes.values()].filter((n) => { const q = n.kind !== "group" && n.kind !== "layer" && box(n); return q && q.x <= b.x + b.w && q.x + q.w >= b.x && q.y <= b.y + b.h && q.y + q.h >= b.y; }) }, changed() {}, touched() {}, take() {}, lift() {}, select(ids: string[]) { e.selection = ids; }, now: (name: string, args: any) => scene.transact(() => COMMANDS[name].run(scene, args)) };
    if (!e.selection.length) return; const a = { ...g.at, shift: false };
    return g.handle === "from" || g.handle === "to" ? arrowEnd(e, a, e.selection[0], g.handle) : g.handle ? byHandle(e, g.handle, a) || undefined : TOOLS.select.down!(e, a) || undefined;
  }
  #reach(ws: WebSocket, who: Who) {
    const d = this.#begin(who.grab!); let to = null; if (d) { to = d.reach?.(who.keys!) ?? null; d.cancel?.(); }
    const text = JSON.stringify(to); if (text === who.rev) return; who.rev = text.length < 1500 ? text : undefined; ws.serializeAttachment(who); ws.send(`{"t":"reach","drag":"${who.grab!.drag}","reach":${text}}`);
  }
  #tell(m: object, not?: WebSocket) { const text = JSON.stringify(m); for (const w of this.ctx.getWebSockets()) if (w !== not) w.send(text); }
  webSocketMessage(ws: WebSocket, text: string) {
    const m = JSON.parse(text), who = ws.deserializeAttachment() as Who;
    if (m.t === "grab") { who.grab = m.grab; who.keys = m.grab.at; who.rev = undefined; this.#reach(ws, who); this.#tell({ t: "grabbed", by: who.name, ids: m.grab.ids }, ws); }
    else if (m.t === "keys" && who.grab) { who.keys = m.keys; this.#reach(ws, who); }
    // What others see while something is dragged: the state alone, a few numbers.
    else if (m.t === "at") this.#tell({ t: "at", by: who.name, s: m.s }, ws);
    else if (m.t === "drop" && who.grab) {
      const g = who.grab, before = new Map(this.scene.nodes), d = this.#begin(g); who.grab = undefined; who.rev = undefined; ws.serializeAttachment(who);
      if (d) { d.move!(m.at); d.end!(m.at, true); } this.#changed(before, { easing: "cubic-out", ms: 200 }, who.name);
    }
    else if (m.t === "run") { const before = new Map(this.scene.nodes); this.scene.transact(() => COMMANDS[m.name].run(this.scene, m.args)); this.#changed(before, { easing: "cubic-out", ms: 200 }, who.name); }
    else if (m.t === "rows") { const t = rows(m.n, m.id); ws.send(JSON.stringify({ t: "rows", ...t })); }
    else if (m.t === "many") { const g = m.grab as Grab; for (let i = 0; i < m.n; i++) { const d = this.#begin(g); d?.reach?.(g.at); d?.cancel?.(); } ws.send('{"t":"many"}'); }
  }
  webSocketClose(ws: WebSocket) { const who = ws.deserializeAttachment() as Who; if (who.grab) this.#tell({ t: "left", by: who.name }, ws); }
  /** Keeps what changed, tells all pages what is new and how to go there, and who is in the middle of a drag gets new states. */
  #changed(before: Map<string, Node>, move: object, by: string) {
    const put: Node[] = [], out: string[] = []; for (const [id, n] of this.scene.nodes) if (before.get(id) !== n) { put.push(n); this.#keep(id, n); } for (const id of before.keys()) if (!this.scene.get(id)) { out.push(id); this.#keep(id); }
    if (put.length || out.length) this.#tell({ t: "changed", by, put, out, move }); for (const w of this.ctx.getWebSockets()) { const who = w.deserializeAttachment() as Who; if (who.grab) this.#reach(w, who); }
  }
}
/** A list of `n` rows in layers of 20: every place where row `id` can stand, as in Layers. */
function rows(n: number, id: number) {
  const H = 32, IN = 14, places: { parent: number; above: number | null }[] = [], states: { i: number; x: number; y: number }[] = []; let y = 0; const add = (parent: number, above: number | null) => { states.push({ i: places.length, x: IN, y }); places.push({ parent, above }); };
  for (let i = 0; i < n; i++) { if (i % 21 === 0) { if (i) { add(Math.floor(i / 21) - 1, null); y += H; } y += H; continue; } if (i === id) continue; add(Math.floor(i / 21), i); y += H; } add(Math.floor((n - 1) / 21), null);
  return { reach: new Reaches<{ i: number; x: number; y: number }>((s) => s, 0.1).only(states), places };
}
export default { fetch: (r: Request, env: any) => env.DRAWING.get(env.DRAWING.idFromName("one")).fetch(r) };
