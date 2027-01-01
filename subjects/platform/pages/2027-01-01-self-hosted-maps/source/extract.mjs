// Plan (and do) a region's extract of a remote PMTiles archive with range requests, in plain JS.
import { bytesToHeader, readVarint, zxyToTileId, tileIdToZxy } from "pmtiles";
import { gunzipSync, gzipSync } from "node:zlib";
export const stats = { requests: 0, bytes: 0, ms: [] };
export async function range(url, off, len) {
  const t = performance.now();
  const r = await fetch(url, { headers: { range: `bytes=${off}-${off + len - 1}` } });
  if (r.status !== 206) throw new Error(`${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length !== len) throw new Error("short");
  stats.requests++; stats.bytes += len; stats.ms.push(performance.now() - t);
  return b;
}
export function directory(raw) {
  const p = { buf: raw, pos: 0 }; const n = readVarint(p); const e = [];
  let id = 0; for (let i = 0; i < n; i++) { id += readVarint(p); e.push({ tileId: id, offset: 0, length: 0, runLength: 1 }); }
  for (let i = 0; i < n; i++) e[i].runLength = readVarint(p);
  for (let i = 0; i < n; i++) e[i].length = readVarint(p);
  for (let i = 0; i < n; i++) { const v = readVarint(p); e[i].offset = v === 0 && i > 0 ? e[i - 1].offset + e[i - 1].length : v - 1; }
  return e;
}
const tx = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const ty = (lat, z) => { const s = Math.sin((lat * Math.PI) / 180); return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z); };
// The ranges of Hilbert ids a box covers: at most 4 cells more per level, a tile quad is one range.
export function wantedRanges([w, s, e, n], maxz) {
  const out = []; let tiles = 0;
  for (let z = 0; z <= maxz; z++) {
    const x0 = tx(w, z), x1 = tx(e, z), y0 = ty(n, z), y1 = ty(s, z);
    tiles += (x1 - x0 + 1) * (y1 - y0 + 1);
    const visit = (qz, qx, qy) => {
      const k = z - qz, ax = qx << k, ay = qy << k, size = 1 << k;
      if (ax > x1 || ay > y1 || ax + size - 1 < x0 || ay + size - 1 < y0) return;
      if (ax >= x0 && ay >= y0 && ax + size - 1 <= x1 && ay + size - 1 <= y1) {
        // a quad of 4^k tiles is contiguous on the curve; its start is aligned to 4^k within the zoom
        const base = zxyToTileId(z, 0, 0), id = zxyToTileId(z, ax, ay) - base, len = 4 ** k;
        const start = base + Math.floor(id / len) * len; out.push([start, start + len]); return;
      }
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) visit(qz + 1, qx * 2 + dx, qy * 2 + dy);
    };
    visit(0, 0, 0);
  }
  out.sort((a, b) => a[0] - b[0]);
  const m = []; for (const r of out) { const l = m.at(-1); if (l && l[1] === r[0]) l[1] = r[1]; else m.push([...r]); }
  return { ranges: m, tiles };
}
export async function plan(url, bbox, maxz) {
  const head = await range(url, 0, 16384);
  const h = bytesToHeader(head.buffer);
  const un = (b) => new Uint8Array(gunzipSync(b));
  const root = directory(un(head.subarray(h.rootDirectoryOffset, h.rootDirectoryOffset + h.rootDirectoryLength)));
  const { ranges, tiles } = wantedRanges(bbox, Math.min(maxz, h.maxZoom));
  const hits = (a, b) => { // does [a,b) meet a wanted range
    let lo = 0, hi = ranges.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ranges[m][1] <= a) lo = m + 1; else hi = m; }
    return lo < ranges.length && ranges[lo][0] < b ? lo : -1; };
  const found = []; let leaves = 0;
  const walk = async (dir) => {
    const jobs = [];
    for (let i = 0; i < dir.length; i++) {
      const d = dir[i];
      if (d.runLength === 0) {
        const end = dir[i + 1]?.tileId ?? Infinity;
        if (hits(d.tileId, end) >= 0) jobs.push(d);
      } else for (let k = hits(d.tileId, d.tileId + d.runLength); k >= 0 && k < ranges.length && ranges[k][0] < d.tileId + d.runLength; k++) {
        const a = Math.max(d.tileId, ranges[k][0]), b = Math.min(d.tileId + d.runLength, ranges[k][1]);
        found.push({ tileId: a, runLength: b - a, offset: d.offset, length: d.length });
      }
    }
    // neighbouring leaves come in one request
    for (let i = 0; i < jobs.length; ) {
      let j = i; while (j + 1 < jobs.length && jobs[j + 1].offset === jobs[j].offset + jobs[j].length) j++;
      const at = jobs[i].offset, len = jobs[j].offset + jobs[j].length - at;
      const b = await range(url, h.leafDirectoryOffset + at, len);
      for (let k = i; k <= j; k++) { leaves++; await walk(directory(un(b.subarray(jobs[k].offset - at, jobs[k].offset - at + jobs[k].length)))); }
      i = j + 1;
    }
  };
  await walk(root);
  found.sort((a, b) => a.tileId - b.tileId);
  const blobs = new Map(); for (const f of found) blobs.set(f.offset, f.length);
  const sorted = [...blobs].sort((a, b) => a[0] - b[0]);
  const size = sorted.reduce((s, b) => s + b[1], 0);
  return { h, found, sorted, size, tiles, leaves, ranges: ranges.length };
}
// Joins blobs into requests: gaps are downloaded too while they stay under `over` of the whole, and no request passes `max`.
export function requests(sorted, size, over = 0.05, max = 16 * 2 ** 20) {
  let parts = sorted.map(([o, l]) => ({ o, end: o + l }));
  const gaps = parts.slice(1).map((p, i) => ({ i, gap: p.o - parts[i].end })).sort((a, b) => a.gap - b.gap);
  const join = new Set(); let spent = 0; for (const g of gaps) { if (spent + g.gap > size * over) break; spent += g.gap; join.add(g.i); }
  const out = []; parts.forEach((p, i) => { const l = out.at(-1); if (l && join.has(i - 1) && p.end - l.o <= max) l.end = p.end; else out.push({ ...p }); });
  return { out, over: spent };
}
if (process.argv[1].endsWith("extract.mjs")) {
  const url = "https://build.protomaps.com/20261230.pmtiles";
  const areas = { paris: [2.22, 48.81, 2.47, 48.91], "ile-de-france": [1.44, 48.12, 3.56, 49.24], france: [-5.2, 41.3, 9.6, 51.1] };
  for (const [name, maxz] of [["paris", 15], ["ile-de-france", 15], ["ile-de-france", 14], ["france", 15], ["france", 14], ["france", 12]]) {
    stats.requests = stats.bytes = 0; const t = performance.now();
    const p = await plan(url, areas[name], maxz); const q = requests(p.sorted, p.size);
    console.log(JSON.stringify({ name, maxz, tiles: p.tiles, differentBlobs: p.sorted.length, MB: +(p.size / 1e6).toFixed(1), planRequests: stats.requests, planKB: Math.round(stats.bytes / 1e3), planMs: Math.round(performance.now() - t), leaves: p.leaves, dataRequests: q.out.length, overMB: +(q.over / 1e6).toFixed(1) }));
  }
  const world = await plan(url, [-180, -85, 180, 85], 6); console.log("world z6 MB", world.size / 1e6, world.sorted.length);
}
