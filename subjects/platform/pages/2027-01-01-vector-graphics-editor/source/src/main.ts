import { Editor } from "./editor.js";
import { COMMANDS, frameOf, toSvg } from "./commands.js";
import { around, at, type Box, mul, inv, move, parts, whole } from "./matrix.js";
import { FONT, kindOf, linesOf } from "./kinds.js";
import { type Node, Scene } from "./scene.js";
import { TOOLS } from "./tools.js";
import { diagram, empty, note, plan } from "./samples.js";
import { type Rows, showLayers } from "./layers.js";
import { cost } from "./drag.js";
import { TileLayer, town } from "./tiles.js";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, P = (d: string) => `<path d="${d}"/>`;
const ICON: Record<string, string> = {
  select: P("M5 3l6 17 2.5-7L20 10.5z"), anchors: P("M6 18C6 10 10 6 18 6") + '<rect x="3.5" y="15.500" width="5" height="5"/><rect x="15.500" y="3.500" width="5" height="5"/>', ink: P("M4 20l1-5L16 4l4 4L9 19z M14 6l4 4"), marker: P("M9 15l-3 3H3l3-6 9-9 6 6-9 9z M12 21h9"), eraser: P("M4 15l9-9 7 7-7 7H9z M9 10l7 7 M13 20h8"), rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>', ellipse: '<ellipse cx="12" cy="12" rx="9" ry="7"/>', path: P("M4 18C4 8 20 16 20 6") + '<circle cx="4" cy="19" r="1.500"/><circle cx="20" cy="5" r="1.500"/>', arrow: P("M5 19L19 5 M9 5h10v10"), text: P("M5 6V4h14v2 M12 4v16 M9 20h6"), hand: P("M7 12V6a1.500 1.500 0 013 0v5 M10 10V4.500a1.500 1.500 0 013 0V11 M13 10V6a1.500 1.500 0 013 0v6 M16 11V8.500a1.500 1.500 0 013 0V15c0 4-3 6-6 6s-5-1-7-4l-2.500-4a1.500 1.500 0 012.500-1.500L7 13"),
  undo: P("M8 5L3 10l5 5 M3 10h11a6 6 0 010 12h-3"), redo: P("M16 5l5 5-5 5 M21 10H10a6 6 0 000 12h3"), eye: P("M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z") + '<circle cx="12" cy="12" r="3"/>', off: P("M3 3l18 18 M9 5.500A10 10 0 0112 5c6 0 10 7 10 7a18 18 0 01-3 3.600 M6 7a18 18 0 00-4 5s4 7 10 7a10 10 0 004-.8"), lock: '<rect x="5" y="11" width="14" height="9" rx="1"/>' + P("M8 11V8a4 4 0 018 0v3"), open: '<rect x="5" y="11" width="14" height="9" rx="1"/>' + P("M8 11V8a4 4 0 017.500-2"),
};
const esc = (t: unknown) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const e = new Editor($("canvas"), $("over") as unknown as SVGSVGElement);
const docs: Record<string, { scene?: Scene; make: () => Scene; layer: string; tiles?: TileLayer; cam?: [number, number, number]; tip: string }> = {
  note: { make: note, layer: "pen", tip: "Take the pen and write on the page, or double-click a text to change it." },
  diagram: { make: diagram, layer: "main", tip: "Move a card: its arrows follow. Alt-drag a side to skew. Drag rows in Layers to reorder." },
  plan: { make: plan, layer: "things", tip: "Turn the sofa, then press “In space”: the same objects, drawn by three.js." },
  town: { make: () => empty("Changed houses"), layer: "changed", tip: "Click a house to take it out of its tile. Zoom with the wheel; drag with the hand (G)." },
};
let doc = ""; let space: { chosen(ids: readonly string[]): void; stop(): void } | undefined;
async function openDoc(name: string) {
  if (!docs[name]) name = "note"; if (space) toggleSpace(); if (doc) docs[doc].cam = [e.view.x, e.view.y, e.view.zoom]; doc = name; const d = docs[name];
  if (name === "town" && !d.tiles) { $("note").textContent = "Cutting the town into tiles…"; await new Promise((r) => setTimeout(r, 40)); const size = 8000; d.tiles = new TileLayer(size, town(size, innerWidth < 700 ? 220 : 380)); }
  d.scene ??= d.make(); e.open(d.scene, d.layer, d.tiles); if (d.cam) { [e.view.x, e.view.y, e.view.zoom] = d.cam; } else if (d.tiles) e.view.fit({ x: 3300, y: 2200, w: 900, h: 600 }, 0); else e.fitAll();
  for (const b of document.querySelectorAll<HTMLElement>("#docs button")) b.setAttribute("aria-selected", String(b.dataset.doc === name)); $("space").hidden = name !== "plan"; $("bake").hidden = $("whole").hidden = name !== "town"; $("note").textContent = d.tip; layersKey = "";
}
async function toggleSpace() {
  const b = $("space"); if (space) { space.stop(); space = undefined; $("stage").classList.remove("space"); b.setAttribute("aria-pressed", "false"); return; }
  b.setAttribute("aria-pressed", "true"); $("stage").classList.add("space"); const { showSpace } = await import("./three.js"); space = showSpace($("solid"), e.scene, { x: 0, y: 0, w: 900, h: 600 }, (id) => { let n = id ? e.scene.get(id) : undefined; while (n?.parent && e.scene.get(n.parent)?.kind === "group") n = e.scene.get(n.parent); e.select(n ? [n.id] : []); }); space.chosen(e.selection);
}
// ── the tools ─────────────────────────────────────────────────────────────────────────────────
$("tools").innerHTML = Object.entries(TOOLS).map(([id, t]) => `<button data-tool="${id}" title="${t.title} (${t.key})" aria-label="${t.title}">${svg(ICON[t.icon])}</button>`).join("");
$("tools").onclick = (v) => { const b = (v.target as Element).closest<HTMLElement>("[data-tool]"); if (b) { e.take(b.dataset.tool!); e.over.focus(); } };
$("docs").onclick = (v) => { const b = (v.target as Element).closest<HTMLElement>("[data-doc]"); if (b) { location.hash = b.dataset.doc!; } }; addEventListener("hashchange", () => openDoc(location.hash.slice(1)));
$("undo").innerHTML = svg(ICON.undo); $("redo").innerHTML = svg(ICON.redo); $("undo").onclick = () => e.undo(); $("redo").onclick = () => e.redo();
$("in").onclick = () => e.zoomBy(1.4); $("out").onclick = () => e.zoomBy(1 / 1.4); $("fit").onclick = () => (e.tiles && !e.selection.length ? (e.view.fit({ x: 0, y: 0, w: 8000, h: 8000 }, 8), e.changed()) : e.fitAll(e.selection)); $("whole").onclick = () => { e.view.fit({ x: 0, y: 0, w: 8000, h: 8000 }, 8); e.changed(); }; $("space").onclick = toggleSpace; $("bake").onclick = () => { const n = e.bake(); $("note").textContent = n ? `${n} changed ${n === 1 ? "house" : "houses"} written into the tiles in ${e.tiles!.lastEdit.toFixed(1)} ms.` : "No house is changed yet. Click one and move it."; };
$("panels").onclick = () => $("side").classList.toggle("shown");
$("svg").onclick = () => { ($("code") as HTMLTextAreaElement).value = toSvg(e.scene, e.selection); $("sheet").hidden = false; $("copy").textContent = "Copy"; $("copy").focus(); }; $("shut").onclick = () => { $("sheet").hidden = true; }; $("copy").onclick = async () => { const c = $("code") as HTMLTextAreaElement; try { await navigator.clipboard.writeText(c.value); $("copy").textContent = "Copied"; } catch { c.select(); $("copy").textContent = "Press Ctrl+C"; } };
addEventListener("keydown", (v) => { if ((v.target as Element).closest("input,textarea,select")) return; if (v.key === "Escape" && !$("sheet").hidden) { $("sheet").hidden = true; return; } if ((v.target as Element).closest("button") && (v.key === " " || v.key === "Enter")) return; e.key(v); }); addEventListener("keyup", (v) => { if (v.key === " ") e.space = false; });
// ── layers ────────────────────────────────────────────────────────────────────────────────────
const folded = new Set<string>(["wall"]); const nameOf = (n: Node) => n.name ?? (n.kind === "text" ? n.props.text.split("\n")[0].slice(0, 40) || "Text" : kindOf(n).title); let layersKey = ""; const seenDocs = new Set<Scene>();
function layers() {
  const s = e.scene; if (!seenDocs.has(s)) { seenDocs.add(s); for (const n of s.under(null)) if (n.kind === "group") folded.add(n.id); }
  const rows: Rows = { rows: {}, kids: {} }; let left = 300;
  const walk = (at: string) => { rows.kids[at] = []; for (const n of [...s.children(at || null)].reverse()) { if (left-- <= 0) return; const holds = !!kindOf(n).holds, open = holds && !folded.has(n.id); rows.kids[at].push(n.id); rows.rows[n.id] = { id: n.id, name: nameOf(n), layer: n.kind === "layer", holds, open, on: e.selection.includes(n.id), now: e.layer === n.id, hidden: !!n.hidden, locked: !!n.locked }; if (open) walk(n.id); } }; walk("");
  const key = JSON.stringify(rows); if (key === layersKey) return; layersKey = key; draw(rows);
}
const draw = showLayers($("layers"), {
  fold(id) { folded.has(id) ? folded.delete(id) : folded.add(id); e.changed(); }, hide(id) { e.now("set", { ids: [id], hidden: !e.scene.get(id)!.hidden }); }, lock(id) { e.now("set", { ids: [id], locked: !e.scene.get(id)!.locked }); },
  place(id, parent, above) { e.now("place", { id, parent, above }); e.changed(); },
  go(id, more) { const n = e.scene.get(id)!; if (n.kind === "layer") { e.layer = id; e.select([]); return; } const p = n.parent ? e.scene.get(n.parent) : undefined; e.inGroup = p?.kind === "group" ? p.id : undefined; e.select(more ? [...e.selection, id] : [id]); },
});
// ── properties ────────────────────────────────────────────────────────────────────────────────
const num = (id: string, label: string, v: number | undefined, unit = "", step = 1) => `<label>${label}<input id="p-${id}" type="number" step="${step}" value="${v === undefined ? "" : +v.toFixed(2)}">${unit ? `<span>${unit}</span>` : ""}</label>`; const col = (id: string, label: string, v: string | undefined) => `<label>${label}<input id="p-${id}" type="color" value="${v && v !== "none" ? v : "#ffffff"}">${id === "fill" ? `<button id="p-nofill" type="button" aria-pressed="${!v || v === "none"}">None</button>` : ""}</label>`; const acts = (l: [string, string, any?][]) => `<div class="acts">${l.map(([c, t, a]) => `<button data-run="${c}" data-args='${JSON.stringify(a ?? {})}'>${t}</button>`).join("")}</div>`;
let propsKey = "";
function first(ids: readonly string[]): Node | undefined { const n = e.scene.get(ids[0]); let p = n; while (p && kindOf(p).holds) p = e.scene.children(p.id)[0]; return p; }
function properties() {
  const ids = e.selection, n = ids.length === 1 ? e.scene.get(ids[0]) : undefined, f = ids.length ? frameOf(e.scene, ids) : undefined, lead = first(ids); const key = JSON.stringify([ids, n?.m, n?.style, n && n.kind !== "ink" && n.kind !== "path" && n.props, f?.box, lead?.style, e.tool === "ink"]); if (key === propsKey || (document.activeElement?.id.startsWith("p-") && ids.join() === propsIds)) return; propsKey = key; propsIds = ids.join(); const box = $("props");
  if (!f) { box.innerHTML = `<p>${ids.length ? "An empty group." : "Nothing is selected. New shapes get these:"}</p><div class="grid">${col("fill", "Fill", e.paint.fill)}${col("stroke", "Line", e.paint.stroke)}${num("width", "Width", e.paint.width, "", 0.5)}${col("ink", "Pen", e.inkColor)}</div>`; return; }
  const t = parts(n ? n.m : [1, 0, 0, 1, f.box.x, f.box.y]), y = lead?.style ?? {}, c = n ? { x: n.m[4], y: n.m[5] } : { x: f.box.x, y: f.box.y }, deg = 180 / Math.PI;
  box.innerHTML = `<h3>${n ? esc(nameOf(n)) : `${ids.length} objects`}</h3><div class="grid">${num("x", "X", c.x)}${num("y", "Y", c.y)}${num("w", "Wide", f.box.w * (n ? t.sx : 1))}${num("h", "High", f.box.h * (n ? Math.abs(t.sy) : 1))}${n ? num("turn", "Turn", t.turn * deg, "°") + num("skew", "Skew", t.skew * deg, "°") : num("turn", "Turn", 0, "°")}${num("opacity", "Opacity", (n?.style?.opacity ?? 1) * 100, "%", 5)}${n?.kind === "rect" ? num("r", "Corner", n.props.r ?? 0) : ""}${n?.kind === "text" ? num("size", "Size", n.props.size) : ""}${n?.props.height !== undefined ? num("height", "Height", n.props.height) : ""}${n?.kind === "arrow" ? num("bow", "Bow", n.props.bow ?? 0.15, "", 0.05) : ""}${lead?.kind !== "ink" && lead?.kind !== "arrow" ? col("fill", lead?.kind === "text" ? "Color" : "Fill", y.fill) : ""}${lead?.kind !== "text" ? col("stroke", lead?.kind === "ink" ? "Ink" : "Line", y.stroke) + (lead?.kind !== "ink" ? num("width", "Width", y.stroke ? (y.width ?? 1) : 0, "", 0.5) : num("isize", "Width", lead.props.size, "", 0.5)) : ""}</div>${acts([["order", "To front", { to: "front" }], ["order", "To back", { to: "back" }], ["duplicate", "Duplicate"], ["flip", "Flip"], n?.kind === "group" ? ["ungroup", "Ungroup"] : ["group", "Group"], ...(n && !kindOf(n).holds && n.kind !== "path" && n.kind !== "text" && n.kind !== "arrow" ? [["outline", "To path"] as [string, string]] : []), ["delete", "Delete"]])}${ids.length > 1 ? `<h3>Together</h3>${acts([["align", "Left", { to: "left" }], ["align", "Center", { to: "center" }], ["align", "Top", { to: "top" }], ["align", "Middle", { to: "middle" }], ["combine", "Unite", { how: "unite" }], ["combine", "Subtract", { how: "subtract" }], ["combine", "Intersect", { how: "intersect" }]])}` : ""}`;
}
let propsIds = "";
$("props").onclick = (v) => { const b = (v.target as Element).closest<HTMLElement>("button"); if (!b) return; if (b.id === "p-nofill") { if (e.selection.length) void e.run("style", { style: { fill: "none" } }); else { e.paint.fill = undefined; propsKey = ""; e.changed(); } } else if (b.dataset.run) void e.run(b.dataset.run, JSON.parse(b.dataset.args!)); };
$("props").addEventListener("change", (v) => {
  const i = v.target as HTMLInputElement, k = i.id.slice(2), x = Number(i.value), ids = e.selection; if (i.type === "number" && (i.value === "" || !Number.isFinite(x))) return; propsKey = "";
  if (!ids.length) { if (k === "ink") e.inkColor = i.value; else (e.paint as any)[k] = k === "width" ? x : i.value; e.changed(); return; }
  const n = ids.length === 1 ? e.scene.get(ids[0]) : undefined, f = frameOf(e.scene, ids)!, c: Box = f.box; i.blur();
  if (k === "fill" || k === "stroke") void e.run("style", { style: { [k]: i.value } }); else if (k === "width") void e.run("style", { style: { width: Math.max(0, x) } }); else if (k === "opacity") void e.run("style", { style: { opacity: Math.max(0, Math.min(1, x / 100)) } }); else if (k === "r" || k === "size" || k === "height" || k === "bow") void e.run("set", { props: { [k]: k === "bow" ? x : Math.max(k === "size" ? 1 : 0, x) } }); else if (k === "isize") void e.run("set", { ids: [first(ids)!.id], props: { size: Math.max(0.2, x) } });
  else if (n) { const t = parts(n.m); if ((k === "w" || k === "h") && kindOf(n).resize) { const own = k === "w" ? x / t.sx : x / Math.abs(t.sy); void e.run("set", { ...kindOf(n).resize!(n, { ...c, [k]: Math.max(0.1, own) }) as any }); return; } const mid = at(n.m, c.x + c.w / 2, c.y + c.h / 2); if (k === "x") t.x = x; if (k === "y") t.y = x; if (k === "turn") t.turn = (x * Math.PI) / 180; if (k === "skew") t.skew = (Math.max(-80, Math.min(80, x)) * Math.PI) / 180; if (k === "w" && c.w) t.sx = Math.max(0.1, x) / c.w; if (k === "h" && c.h) t.sy = (Math.sign(t.sy) * Math.max(0.1, x)) / c.h; let m = whole(t); if (k === "turn" || k === "skew") { const q = at(m, c.x + c.w / 2, c.y + c.h / 2); m = mul(move(mid.x - q.x, mid.y - q.y), m); } const w = e.scene.world(n.parent ? e.scene.get(n.parent) : undefined); void e.run("transform", { matrix: mul(mul(w, mul(m, inv(n.m))), inv(w)) }); }
  else void e.run("transform", { matrix: k === "x" ? move(x - c.x, 0) : k === "y" ? move(0, x - c.y) : k === "turn" ? around(c.x + c.w / 2, c.y + c.h / 2, whole({ x: 0, y: 0, sx: 1, sy: 1, skew: 0, turn: (x * Math.PI) / 180 })) : around(c.x, c.y, k === "w" ? [x / (c.w || 1), 0, 0, 1, 0, 0] : [1, 0, 0, x / (c.h || 1), 0, 0]) });
});
// ── what the page says ────────────────────────────────────────────────────────────────────────
const short = (v: any): any => (typeof v === "number" ? +v.toFixed(3) : Array.isArray(v) ? (v.length > 8 ? `${v.length} values` : v.map(short)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "order").map(([k, x]) => [k, short(x)])) : v);
e.listeners.add(() => {
  for (const b of document.querySelectorAll<HTMLElement>("#tools button")) b.setAttribute("aria-pressed", String(b.dataset.tool === e.tool)); ($("undo") as HTMLButtonElement).disabled = !e.scene.canUndo; ($("redo") as HTMLButtonElement).disabled = !e.scene.canRedo; $("fit").textContent = `${e.view.zoom < 0.1 ? (e.view.zoom * 100).toFixed(1) : Math.round(e.view.zoom * 100)}%`; layers(); properties(); space?.chosen(e.selection);
  const t = e.tiles; $("count").textContent = t ? `${t.areas.size.toLocaleString("en")} houses, ${t.drawnAreas.toLocaleString("en")} shapes drawn from ${t.drawnTiles} tiles, ${e.live} changed` : `${e.scene.nodes.size} objects`; $("last").textContent = e.last ? `${e.last.name} ${JSON.stringify(short(e.last.args))}` : "Each thing you do is a command; the last one is shown here.";
});
(window as any).drawing = { editor: e, commands: COMMANDS, toSvg, Scene, TileLayer, town, cost, linesOf, FONT };
await Promise.race([Promise.all(["400 16px Geist", "600 16px Geist"].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
await e.start(); await openDoc(location.hash.slice(1)); e.take("select"); $("stage").classList.add("ready");
