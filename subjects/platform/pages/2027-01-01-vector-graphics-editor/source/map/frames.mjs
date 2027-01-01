import { open, stop } from "./run.mjs";
const pan = (a) => a.evaluate(async () => { const t = []; let last = performance.now(); for (let i = 0; i < 16; i++) { look({ x: 4500 + i * 8, y: 3000, zoom: 1 }); await new Promise((d) => requestAnimationFrame(d)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return t[8] | 0; });
try { const a = await open("many"); await a.evaluate(() => { look({ x: 4500, y: 3000, zoom: 1 }); return new Promise((d) => map.once("idle", d)); }); console.log("all", await pan(a));
 const off = (re) => a.evaluate((re) => { for (const l of map.getStyle().layers) if (new RegExp(re).test(l.id)) map.setLayoutProperty(l.id, "visibility", "none"); }, re);
 await off("live"); console.log("no live", await pan(a)); await off("t$"); console.log("no text", await pan(a)); await off("l$"); console.log("no lines", await pan(a)); await off("."); console.log("nothing", await pan(a)); } finally { await stop(); }
