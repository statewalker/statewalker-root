// Plan (and do) a region's extract of a remote PMTiles archive with range requests, in plain JS.
import { bytesToHeader, readVarint, zxyToTileId, tileIdToZxy } from "pmtiles";

const pipe = async (b, t) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());
export const un = (b) => pipe(b, new DecompressionStream("gzip"));
export const gz = (b) => pipe(b, new CompressionStream("gzip"));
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
  
  const root = directory(await un(head.subarray(h.rootDirectoryOffset, h.rootDirectoryOffset + h.rootDirectoryLength)));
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
      for (let k = i; k <= j; k++) { leaves++; await walk(directory(await un(b.subarray(jobs[k].offset - at, jobs[k].offset - at + jobs[k].length)))); }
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

// ---- writing: header, root, leaves; the tiles' bytes come in the order of the source
const varints = (a) => { const o = []; for (let v of a) { while (v > 127) { o.push((v % 128) | 128); v = Math.floor(v / 128); } o.push(v); } return new Uint8Array(o); };
const pack = (e) => gz(varints([e.length, ...e.map((x, i) => x.tileId - (i ? e[i - 1].tileId : 0)), ...e.map((x) => x.runLength), ...e.map((x) => x.length), ...e.map((x, i) => (i && x.offset === e[i - 1].offset + e[i - 1].length ? 0 : x.offset + 1))]));
export async function front(p, maxz, bbox, src) {
  const where = new Map(); let at = 0; for (const [o, l] of p.sorted) { where.set(o, at); at += l; }
  const entries = p.found.map((f) => ({ ...f, offset: where.get(f.offset) }));
  let leaves = [], root = await pack(entries);
  if (root.length > 16384 - 127) { const r = []; let off = 0; for (let i = 0; i < entries.length; i += 4096) { const b = await pack(entries.slice(i, i + 4096)); r.push({ tileId: entries[i].tileId, offset: off, length: b.length, runLength: 0 }); leaves.push(b); off += b.length; } root = await pack(r); }
  const leafLen = leaves.reduce((s, b) => s + b.length, 0), dataAt = 127 + root.length + src.meta.length + leafLen;
  const out = new Uint8Array(dataAt); out.set(src.head.subarray(0, 127)); const v = new DataView(out.buffer); const u = (o, n) => v.setBigUint64(o, BigInt(n), true);
  u(8, 127); u(16, root.length); u(24, 127 + root.length); u(32, src.meta.length); u(40, 127 + root.length + src.meta.length); u(48, leafLen); u(56, dataAt); u(64, at);
  u(72, p.found.reduce((s, f) => s + f.runLength, 0)); u(80, entries.length); u(88, p.sorted.length); v.setUint8(101, maxz);
  [bbox[0], bbox[1], bbox[2], bbox[3]].forEach((d, i) => v.setInt32(102 + 4 * i, Math.round(d * 1e7), true));
  let o = 127; for (const b of [root, src.meta, ...leaves]) { out.set(b, o); o += b.length; }
  return out;
}
