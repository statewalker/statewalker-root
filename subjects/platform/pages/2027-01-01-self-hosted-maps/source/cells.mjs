// How many pieces (Durable Objects) one map view and one tile touch, for four ways to cut the world.
import { polygonToCells, latLngToCell, cellToBoundary } from "h3-js"; import { zxyToTileId } from "pmtiles";
const lon = (x, z) => (x / 2 ** z) * 360 - 180, lat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
const box = (z, x, y, b = 64 / 4096) => [lon(x - b, z), lat(y + 1 + b, z), lon(x + 1 + b, z), lat(y - b, z)];
const geohashSize = (n) => { const bits = n * 5, l = Math.ceil(bits / 2), a = bits - l; return [360 / 2 ** l, 180 / 2 ** a]; };
const geohash = ([w, s, e, n], p) => { const [dx, dy] = geohashSize(p); return (Math.floor((e + 180) / dx) - Math.floor((w + 180) / dx) + 1) * (Math.floor((n + 90) / dy) - Math.floor((s + 90) / dy) + 1); };
// every H3 cell that meets the box, by dense sampling
const h3 = ([w, s, e, n], r) => { const set = new Set(); for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) set.add(latLngToCell(s + ((n - s) * i) / 24, w + ((e - w) * j) / 24, r)); return set.size; };
const quad = (b, z) => { const tx = (l) => Math.floor(((l + 180) / 360) * 2 ** z), ty = (l) => { const q = Math.sin((l * Math.PI) / 180); return Math.floor((0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI)) * 2 ** z); }; return (tx(b[2]) - tx(b[0]) + 1) * (ty(b[1]) - ty(b[3]) + 1); };
const avg = (f) => { let s = 0, m = 0; const N = 400; for (let i = 0; i < N; i++) { const v = f(); s += v; m = Math.max(m, v); } return `${(s / N).toFixed(2)} (max ${m})`; };
const near = () => [-5 + Math.random() * 14, 42 + Math.random() * 9];
for (const z of [10, 12, 14]) { const pick = () => { const [lo, la] = near(); const x = Math.floor(((lo + 180) / 360) * 2 ** z), q = Math.sin((la * Math.PI) / 180), y = Math.floor((0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI)) * 2 ** z); return [z, x, y]; };
  // pieces of about the same size: z8 tile ~100 km at 48N, geohash 3 ~156x105 km, H3 r3 ~ 12,400 km2
  console.log("z" + z, "one tile with its margin: quadtree z8", avg(() => { const t = pick(); return 1; }), "| with features cut at pieces' borders", avg(() => quad(box(...pick()), 8)), "| geohash 3", avg(() => geohash(box(...pick()), 3)), "| H3 r3", avg(() => h3(box(...pick()), 3))); }
