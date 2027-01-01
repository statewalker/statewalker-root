// A tile of an MBTiles file (SQLite) read with range requests only, in plain JS, no SQLite and no WebAssembly.
import { gunzipSync } from "node:zlib";
const url = process.argv[2] ?? "https://btrfs.openfreemap.com/areas/planet/20261227_080001_pt/tiles.mbtiles";
let req = 0, bytes = 0, rounds = 0; const cache = new Map();
async function range(off, len) { const r = await fetch(url, { headers: { range: `bytes=${off}-${off + len - 1}` } }); if (r.status !== 206) throw new Error("" + r.status); req++; bytes += len; rounds++; return new Uint8Array(await r.arrayBuffer()); }
const head = await range(0, 65536), dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
let P = dv(head).getUint16(16); if (P === 1) P = 65536; const U = P - head[20];
const page = async (n) => { if (!cache.has(n)) cache.set(n, n * P <= head.length ? head.subarray((n - 1) * P, n * P) : await range((n - 1) * P, P)); return cache.get(n); };
const varint = (b, o) => { let v = 0n; for (let i = 0; i < 9; i++) { const c = b[o + i]; if (i === 8) return [Number((v << 8n) | BigInt(c)), 9]; v = (v << 7n) | BigInt(c & 127); if (!(c & 128)) return [Number(v), i + 1]; } };
const record = (b) => { let [hl, o] = varint(b, 0), p = hl; const out = [], v = dv(b); while (o < hl) { const [t, n] = varint(b, o); o += n;
  const size = [0, 1, 2, 3, 4, 6, 8, 8, 0, 0][t] ?? ((t - 12) >> 1); let x;
  if (t === 0) x = null; else if (t === 8 || t === 9) x = t - 8; else if (t <= 6) { let n = 0n; for (let i = 0; i < size; i++) n = (n << 8n) | BigInt(b[p + i]); x = Number(BigInt.asIntN(size * 8, n)); } else if (t === 7) x = v.getFloat64(p); else { const s = b.subarray(p, p + size); x = t & 1 ? new TextDecoder().decode(s) : s; }
  out.push(x); p += size; } return out; };
const payload = async (b, o, len, max) => { // with the chain of overflow pages, guessed to be contiguous
  if (len <= max) return b.subarray(o, o + len);
  const min = (((U - 12) * 32) / 255 | 0) - 23; let k = min + ((len - min) % (U - 4)); if (k > max) k = min;
  const out = new Uint8Array(len); out.set(b.subarray(o, o + k)); let at = k, next = dv(b).getUint32(o + k);
  while (at < len) { const want = Math.ceil((len - at) / (U - 4)); const r = await range((next - 1) * P, want * P); let i = 0;
    while (i < want && at < len) { const q = r.subarray(i * P, (i + 1) * P); const n = Math.min(U - 4, len - at); out.set(q.subarray(4, 4 + n), at); at += n; const nx = dv(q).getUint32(0); i++; if (nx !== next + 1) { next = nx; break; } next = nx; } }
  return out; };
const cells = (b, n) => { const h = n === 1 ? 100 : 0, type = b[h], inner = type === 2 || type === 5, c = dv(b).getUint16(h + 3); return { type, inner, c, right: inner ? dv(b).getUint32(h + 8) : 0, at: (i) => dv(b).getUint16(h + (inner ? 12 : 8) + 2 * i) }; };
const cmp = (a, k) => { for (let i = 0; i < k.length; i++) { if (a[i] < k[i]) return -1; if (a[i] > k[i]) return 1; } return 0; };
async function byKey(n, key) { const b = await page(n), t = cells(b, n); let lo = 0, hi = t.c, hit;
  while (lo < hi) { const m = (lo + hi) >> 1; let o = t.at(m); if (t.inner) o += 4; const [len, l] = varint(b, o); const r = record(await payload(b, o + l, len, (((U - 12) * 64) / 255 | 0) - 23)); const c = cmp(r, key); if (c === 0) return r; if (c < 0) lo = m + 1; else hi = m; }
  return t.inner ? byKey(lo < t.c ? dv(b).getUint32(t.at(lo)) : t.right, key) : undefined; }
async function byRow(n, id) { const b = await page(n), t = cells(b, n); let lo = 0, hi = t.c;
  while (lo < hi) { const m = (lo + hi) >> 1; const o = t.at(m); const k = t.inner ? varint(b, o + 4)[0] : varint(b, o + varint(b, o)[1])[0]; if (k < id) lo = m + 1; else hi = m; }
  if (t.inner) return byRow(lo < t.c ? dv(b).getUint32(t.at(lo)) : t.right, id);
  if (lo === t.c) return; let o = t.at(lo); const [len, l] = varint(b, o); o += l; const [k, m] = varint(b, o); return k === id ? record(await payload(b, o + m, len, U - 35)) : undefined; }
const schema = []; { const walk = async (n) => { const b = await page(n), t = cells(b, n); for (let i = 0; i < t.c; i++) { let o = t.at(i); if (t.inner) { await walk(dv(b).getUint32(o)); continue; } const [len, l] = varint(b, o); o += l; o += varint(b, o)[1]; schema.push(record(await payload(b, o, len, U - 35))); } if (t.inner) await walk(t.right); }; await walk(1); }
console.log("page", P, schema.map((s) => `${s[0]} ${s[1]} root ${s[3]}: ${String(s[4]).replace(/\s+/g, " ")}`).join("\n"));
const root = (name) => schema.find((s) => s[1] === name)?.[3];
const wr = /without rowid/i.test(schema.find((s) => s[1] === "tiles_shallow")?.[4] ?? ""); const idx = schema.find((s) => s[0] === "index" && /tiles/.test(s[2]));
export async function tile(z, x, y) { const ty = 2 ** z - 1 - y; const key = [z, x, ty];
  if (root("tiles_data")) { const ref = await byKey(wr ? root("tiles_shallow") : idx[3], key); if (!ref) return; const id = wr ? ref[3] : (await byRow(root("tiles_shallow"), ref[3]))[3]; return (await byRow(root("tiles_data"), id)).at(-1); }
  const ref = await byKey(idx[3], key); return ref && (await byRow(root("tiles"), ref[3]))[3]; }
for (const [n, z, x, y] of [["Paris z14", 14, 8299, 5636], ["its neighbour", 14, 8300, 5636], ["Paris z10", 10, 518, 352], ["Tokyo z14", 14, 14552, 6451], ["Tokyo neighbour", 14, 14553, 6451]]) { req = bytes = 0; const t = performance.now(); const d = await tile(z, x, y); console.log(n, d && d.length, "gz", d && gunzipSync(d).length, "requests", req, "KB", Math.round(bytes / 1e3), "ms", Math.round(performance.now() - t)); }
