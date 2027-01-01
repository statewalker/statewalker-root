const B = process.argv[2], N = +process.argv[3]; const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const ms = async (f) => { const s = performance.now(); const r = await f(); return [performance.now() - s, r]; };
// N small houses over Ile-de-France, which four to six squares of zoom 8 share
const house = (i, lon, lat, k = 1) => { const a = 0.00012 * k, b = 0.00008 * k; return { type: "Feature", id: "h" + i, properties: { kind: i % 5, n: i }, geometry: { type: "Polygon", coordinates: [[[lon - a, lat - b], [lon + a, lat - b], [lon + a, lat + b], [lon - a, lat + b], [lon - a, lat - b]]] } }; };
const post = (l) => fetch(B + "/data", { method: "POST", body: JSON.stringify(l) }).then((r) => r.json());
let t = performance.now(), pieces = new Set(); for (let i = 0; i < N; i += 5000) { const l = Array.from({ length: 5000 }, (_, k) => house(i + k, 1.6 + rnd() * 1.8, 48.2 + rnd() * 0.95)); (await post(l)).pieces.forEach((p) => pieces.add(p)); }
console.log("written", N, "in", Math.round(performance.now() - t), "ms; pieces", [...pieces]);
for (const p of pieces) console.log(p, await (await fetch(`${B}/count/${p}`)).json());
const tile = async (z, x, y) => { const r = await fetch(`${B}/data/${z}/${x}/${y}`); const b = (await r.arrayBuffer()).byteLength; return `${b} B kept ${r.headers.get("x-kept")} features ${r.headers.get("x-features")}`; };
for (const c of [[14, 8299, 5636], [12, 2074, 1409], [10, 518, 352], [9, 259, 176]]) for (let k = 0; k < 2; k++) { const [d, r] = await ms(() => tile(...c)); console.log(c.join("/"), d.toFixed(1), "ms", r); }
// a view of 24 tiles at once, cold
const view = (z, x, y) => Promise.all(Array.from({ length: 24 }, (_, i) => tile(z, x + (i % 6), y + Math.floor(i / 6)))); console.log("24 tiles z14 cold", (await ms(() => view(14, 8310, 5650)))[0].toFixed(0), "ms, kept", (await ms(() => view(14, 8310, 5650)))[0].toFixed(0), "ms");
const [e, r] = await ms(() => post([house("x", 2.352, 48.853, 3)])); await view(14, 8297, 5634); const [e2, r2] = await ms(() => post([house("x", 2.353, 48.853, 3)])); console.log("edit", e.toFixed(1), "ms", JSON.stringify(r), "| moved", e2.toFixed(1), "ms", JSON.stringify(r2));
// 200 tiles in 4 pieces against all in one
const many = (pick) => Promise.all(Array.from({ length: 200 }, (_, i) => tile(...pick(i)))); console.log("200 tiles z13 over pieces", (await ms(() => many((i) => [13, 4128 + (i % 20) * 2, 2808 + Math.floor(i / 20) * 3])))[0].toFixed(0), "ms");
