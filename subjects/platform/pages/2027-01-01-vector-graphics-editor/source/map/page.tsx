// The page: one A2UI component, "VectorMap", and the buttons of the basic catalog. It knows neither
// where the tiles are nor which layers there are: the surface says so.
import { bindSurfaceValue, type ClientStub, ClientStub as Client } from "@statewalker/webrun-views";
import { connectionViewOf } from "@statewalker/webrun-views/declarative";
import { bindable, type ComponentProps, createRegistry, SurfaceCtx, useSurfaceMirror, ViewsSurface } from "@statewalker/webrun-views-react";
import { Map as Plan, setWorkerUrl } from "maplibre-gl";
import { useContext, useEffect, useReducer, useRef } from "react";
import { createRoot } from "react-dom/client";
import { frameOf } from "../src/commands.js";
import { arrowTip } from "../src/kinds.js";
import { at, type Box, corners, type Matrix, type Point } from "../src/matrix.js";
import { Scene } from "../src/scene.js";
import type { Drag, Press } from "../src/tools.js";
import { begin, editor, type Grab, type Lifted } from "./hand.js";
import { fromMap, partsOf, toFeatures, toMap, ZOOM } from "./parts.js";

setWorkerUrl("/maplibre-gl-worker.mjs");
interface Camera { x: number; y: number; zoom: number }
/** The map is this much larger than what is seen of it, so that words whose middle is outside are there too. */
const RIM = 128, NONE = { type: "FeatureCollection" as const, features: [] };
const log: any = ((window as any).log = {});
function VectorMap({ props }: ComponentProps) {
  const { client, surfaceId } = useContext(SurfaceCtx)!, host = useRef<HTMLDivElement>(null), over = useRef<SVGSVGElement>(null), now = useRef(props), me = useRef<ReturnType<typeof attach>>(undefined); now.current = props;
  useEffect(() => { me.current = attach(client as ClientStub, surfaceId, host.current!, over.current!, now.current); return () => me.current!.dispose(); }, [client, surfaceId]);
  useEffect(() => { void me.current?.update(props); }, [props.layers, props.sources, props.changed]);
  return <div className="map" role="application" aria-label={String(props.title)}><div ref={host} className="in" style={{ inset: -RIM }} /><svg ref={over} tabIndex={0} /></div>;
}
function attach(client: ClientStub, drawing: string, host: HTMLElement, over: SVGSVGElement, first: any) {
  const map = new Plan({ container: host, interactive: false, fadeDuration: 0, attributionControl: false, maxZoom: 22, canvasContextAttributes: { antialias: true }, style: { version: 8, projection: { type: "identity" } as any, sources: first.sources, layers: first.layers } }); (window as any).map = map;
  map.on("error", (e) => console.error("map", e.error?.message));
  const size = () => over.getBoundingClientRect(), fit = (b: Box): Camera => { const r = size(), zoom = Math.min((r.width - 64) / b.w, (r.height - 64) / b.h); return { x: b.x + b.w / 2, y: b.y + b.h / 2, zoom }; };
  let cam = fit(first.box), shown = first, n = first.changed.n, drag: { g: Grab; d?: Drag; l?: Lifted; last?: Press; done?: boolean; off?: boolean; t: number } | undefined, local: { scene: Scene; l: Lifted; e: any } | undefined, asked = false, box: { a: Point; b: Point } | undefined; const hidden = new Map<string, number>();
  const toWorld = (x: number, y: number) => { const r = size(); return { x: cam.x + (x - r.width / 2) / cam.zoom, y: cam.y + (y - r.height / 2) / cam.zoom }; }, seen = (): Box => { const r = size(), a = toWorld(0, 0); return { ...a, w: r.width / cam.zoom, h: r.height / cam.zoom }; };
  const look = (c: Camera) => { cam = c; map.jumpTo({ center: toMap(c.x, c.y), zoom: ZOOM + Math.log2(c.zoom) }); draw(); };
  const hand = () => client.surfaceIds().find((i) => connectionViewOf(i)?.of === drawing), model = (): any => { const h = hand(); return h ? client.model(h) : {}; }, run = (name: string, context: object) => client.run(hand()!, { name, context: context as any });
  const src = (id: string): any => map.getSource(id), styled = new Promise<void>((d) => map.once("load", () => d()));
  const hide = (id: string, s: number, on: boolean) => { for (const p of "flgt") { const layer = { source: "drawing", sourceLayer: p + s, id }; if (on) map.setFeatureState(layer, { out: true }); else map.removeFeatureState(layer); } };
  /** What is dragged is drawn in the page, from the same code as the tiles. */
  const live = () => { if (!local) return; const k = cam.zoom, { scene, l } = local; src("live").setData({ type: "FeatureCollection", features: l.moving.flatMap(({ id, s }) => toFeatures(id, s, partsOf(scene.get(id)!, scene, k))) }); };
  /** The layers of what is dragged are there only then: going to and fro between two sources costs more than all else. */
  const lively = (on: boolean) => { const used = new Set(on ? [...hidden.values()] : []); for (const l of shown.layers) if (l.source === "live") { const v = used.has(+/\d+/.exec(l.id)![0]) ? "visible" : "none"; if ((map.getLayoutProperty(l.id, "visibility") ?? "visible") !== v) map.setLayoutProperty(l.id, "visibility", v); } };
  const settle = () => { lively(false); for (const [id, s] of hidden) hide(id, s, false); hidden.clear(); src("live").setData(NONE); };
  const frame = () => { asked = false;
    if (drag?.d && drag.last && !drag.done) { const t = performance.now(); drag.d.move!(drag.last); live(); (log.move ??= []).push(performance.now() - t); }
    const o: string[] = [], r = size(), M: Matrix = [cam.zoom, 0, 0, cam.zoom, r.width / 2 - cam.x * cam.zoom, r.height / 2 - cam.y * cam.zoom], h = model(), ids: string[] = local?.e.selection ?? h.selection ?? [], f = local ? frameOf(local.scene, ids) : h.frame;
    for (const g of local?.e.guides ?? []) o.push(g.x !== undefined ? `<line class="guide" x1="${g.x * M[0] + M[4]}" x2="${g.x * M[0] + M[4]}" y1="0" y2="${r.height}"/>` : `<line class="guide" y1="${g.y * M[3] + M[5]}" y2="${g.y * M[3] + M[5]}" x1="0" x2="${r.width}"/>`);
    if (box) o.push(`<rect class="marquee" x="${Math.min(box.a.x, box.b.x)}" y="${Math.min(box.a.y, box.b.y)}" width="${Math.abs(box.a.x - box.b.x)}" height="${Math.abs(box.a.y - box.b.y)}"/>`);
    if (f) { const c = corners(f.m, f.box).map((p) => at(M, p.x, p.y)), mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), all = [c[0], mid(c[0], c[1]), c[1], mid(c[1], c[2]), c[2], mid(c[2], c[3]), c[3], mid(c[3], c[0])], q = all[1], m = mid(c[0], c[2]), u = Math.hypot(q.x - m.x, q.y - m.y) || 1, t = { x: q.x + ((q.x - m.x) / u) * 26, y: q.y + ((q.y - m.y) / u) * 26 };
      o.push(`<polygon class="frame" points="${c.map((p) => `${p.x},${p.y}`).join(" ")}"/>`, `<line class="frame" x1="${q.x}" y1="${q.y}" x2="${t.x}" y2="${t.y}"/>`, `<circle class="handle" data-handle="turn" cx="${t.x}" cy="${t.y}" r="6"/>`, ...all.map((p, i) => `<rect class="handle" data-handle="${["nw", "n", "ne", "e", "se", "s", "sw", "w"][i]}" x="${p.x - 5}" y="${p.y - 5}" width="10" height="10"/>`)); if (local?.e.hint) o.push(`<text x="${t.x + 14}" y="${t.y + 4}">${local.e.hint}</text>`); }
    over.innerHTML = o.join(""); };
  const draw = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };
  const press = (e: PointerEvent): Press => { const r = size(), x = e.clientX - r.left, y = e.clientY - r.top; return { p: toWorld(x, y), x, y, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, pressure: e.pressure, pen: e.pointerType === "pen" }; };
  // ── the camera: a field of the person's own view, so that it is kept, and can be set by others they let
  let bound: ReturnType<typeof bindSurfaceValue<Camera>> | undefined, resting: any;
  const went = (c: Camera) => { if (resting === undefined) bound?.binding.begin(); clearTimeout(resting); resting = setTimeout(() => { resting = undefined; bound?.binding.end(cam); }, 120); look(c); bound?.binding.move(c); };
  const down = (e: PointerEvent) => { if (e.button) return; over.setPointerCapture(e.pointerId); const a = press(e), handle = (e.target as Element).getAttribute("data-handle") ?? undefined; drag = { g: { handle, at: a, zoom: cam.zoom, seen: seen() }, t: performance.now() }; const mine = drag; void run("grab", { grab: mine.g }).then(() => { if (drag === mine && !mine.l && !model().lifted) mine.off = true; }); };
  const moved = (e: PointerEvent) => { const d = drag; if (!d) return; const b = press(e); if (!d.last && Math.hypot(b.x - d.g.at.x, b.y - d.g.at.y) < 3) return; const k = d.last ?? d.g.at; d.last = b; if (d.l && (k.shift !== b.shift || k.alt !== b.alt || k.ctrl !== b.ctrl)) void run("keys", { keys: b }); if (d.off) { const r = { x: d.g.at.x, y: d.g.at.y }; box = { a: r, b: { x: b.x, y: b.y } }; } draw(); };
  const up = (e: PointerEvent) => { const d = drag; drag = undefined; if (!d) return; if (box) { const a = toWorld(Math.min(box.a.x, box.b.x), Math.min(box.a.y, box.b.y)), b = toWorld(Math.max(box.a.x, box.b.x), Math.max(box.a.y, box.b.y)); box = undefined; draw(); void run("select", { box: { ...a, w: b.x - a.x, h: b.y - a.y } }); return; } if (d.d && d.last) { d.d.move!(press(e)); live(); d.done = true; log.dropped = performance.now(); } void run("drop", d.last ? { at: press(e) } : {}); if (!d.last) { local = undefined; } };
  const wheel = (e: WheelEvent) => { e.preventDefault(); const r = size(), x = e.clientX - r.left, y = e.clientY - r.top; if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 50) return went({ ...cam, x: cam.x + e.deltaX / cam.zoom, y: cam.y + e.deltaY / cam.zoom }); const p = toWorld(x, y), zoom = Math.max(0.01, Math.min(256, cam.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006))); went({ x: p.x - (x - r.width / 2) / zoom, y: p.y - (y - r.height / 2) / zoom, zoom }); };
  over.addEventListener("pointerdown", down); over.addEventListener("pointermove", moved); over.addEventListener("pointerup", up); over.addEventListener("wheel", wheel, { passive: false });
  const key = (e: KeyboardEvent) => { if (e.key === "Delete" || e.key === "Backspace") void run("delete", {}); else if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); void run(e.shiftKey ? "redo" : "undo", {}); } }; over.addEventListener("keydown", key);
  const off = client.onChange((id) => { const h = hand(); if (h && !bound) bound = bindSurfaceValue<Camera>(client, h, "/camera", { apply: (c) => look(c) }); if (id !== h) return;
    const l = model().lifted as Lifted | null | undefined, d = drag;
    if (l && d && !d.l) { d.l = l; log.grabbed = performance.now() - d.t; const scene = new Scene(); for (const n of l.nodes) scene.put(n); scene.forget(); const e = editor(scene, l.ids, l.grab, undefined, undefined, l.reach); d.d = begin(e, l.grab) as Drag; local = { scene, l, e }; if (hidden.size) settle(); void styled.then(() => { if (local?.l !== l) return; live(); for (const m of l.moving) { hidden.set(m.id, m.s); hide(m.id, m.s, true); } lively(true); }); }
    else if (l && d?.l && local) local.e.given = l.reach; draw(); });
  new ResizeObserver(() => { map.resize(); draw(); }).observe(over); look(cam); void client.run(drawing, { name: "open", context: { camera: cam } });
  const update = async (p: any) => { await styled; const was = shown; shown = p;
    if (JSON.stringify(p.sources.drawing.tiles) !== JSON.stringify(was.sources.drawing.tiles)) src("drawing").setTiles(p.sources.drawing.tiles);
    if (p.layers.length !== was.layers.length) for (const l of p.layers) if (!map.getLayer(l.id)) map.addLayer(l);
    const c = p.changed; if (c.n === n) { if (local && !drag) { local = undefined; settle(); } return; } const some = c.n === n + 1; n = c.n; if (!some) { src("drawing").setTiles(p.sources.drawing.tiles); } else if (c.tiles.length) map.refreshTiles("drawing", c.tiles.map((t: string) => { const [z, x, y] = t.split("/").map(Number); return { z, x, y }; }));
    // The objects stay as they were dropped until the tiles that hold them are there.
    const mine = local; await new Promise<void>((d) => { const t = setTimeout(d, 3000), look = () => { if (!map.areTilesLoaded()) return; clearTimeout(t); map.off("sourcedata", look); d(); }; map.on("sourcedata", look); }); log.drawn = performance.now(); if (local === mine && !drag) { local = undefined; settle(); } draw(); };
  Object.assign(window, { look, went, cam: () => cam, client });
  return { update, dispose() { off(); bound?.dispose(); map.remove(); } };
}
const any = bindable({}), registry = createRegistry().registerComponent("VectorMap", VectorMap, { type: "object", properties: { component: { const: "VectorMap" }, sources: any, layers: any, changed: any, box: any, title: any }, required: ["component", "sources", "layers"] } as any);
const q = new URLSearchParams(location.search), drawing = q.get("d") ?? "diagram", who = q.get("me") ?? "ada", ws = new WebSocket(`${q.get("at")}/ws?me=${who}`);
ws.onopen = () => { const client = new Client(who); client.connect({ postMessage: (m) => ws.send(m), addEventListener: (_, l) => ws.addEventListener("message", (e) => { log.bytes = (log.bytes ?? 0) + e.data.length; l({ data: e.data }); }) }); createRoot(document.getElementById("app")!).render(<Page client={client} />); };
function Page({ client }: { client: Client }) { const mirror = useSurfaceMirror(client, { registry }), [, again] = useReducer((n: number) => n + 1, 0); useEffect(() => client.onChange((_, c) => { if (c !== "data") again(); }), [client]); const own = client.surfaceIds().find((i) => connectionViewOf(i)?.of === drawing); return <><header>{mirror && own && <ViewsSurface mirror={mirror} surfaceId={own} />}</header>{mirror && client.surfaceIds().includes(drawing) && <ViewsSurface mirror={mirror} surfaceId={drawing} />}</>; }
