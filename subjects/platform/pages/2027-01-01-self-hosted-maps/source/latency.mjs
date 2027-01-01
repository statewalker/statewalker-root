// A random tile of the 140 GB planet against a small archive's: time of a range request.
import { PMTiles } from "pmtiles"; import { range, stats } from "./extract.mjs";
const url = "https://build.protomaps.com/20261230.pmtiles"; await range(url, 0, 100);
const t = async (f) => { const a = []; for (let i = 0; i < 25; i++) { const s = performance.now(); await f(i); a.push(performance.now() - s); } a.sort((x, y) => x - y); return `median ${a[12].toFixed(0)} ms, slowest ${a[24].toFixed(0)}`; };
console.log("random 30 KB in 140 GB:", await t(() => range(url, Math.floor(Math.random() * 1.4e11), 30000)));
console.log("the same place again:", await t(() => range(url, 5e9, 30000)));
console.log("small object, whole (tar 375 B list):", await t(async () => (await fetch("https://assets.openfreemap.com/files.txt")).arrayBuffer()));
let s = performance.now(); await range(url, 9e9, 16 * 2 ** 20); let d = performance.now() - s; console.log("16 MiB one connection", (16.8 / d * 1000).toFixed(0), "MB/s");
s = performance.now(); await Promise.all([1,2,3,4].map((i) => range(url, 2e10 + i * 3e9, 16 * 2 ** 20))); d = performance.now() - s; console.log("4 x 16 MiB side by side", (67.1 / d * 1000).toFixed(0), "MB/s");
