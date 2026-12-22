// The part of node:zlib Cloudflare OS's git codec uses, on pako: what CellB's browser bundle would need.
import { Deflate, Inflate, gzip, ungzip } from "pako";
import { Transform } from "node:stream"; import { Buffer } from "node:buffer";
export const constants = { Z_NO_FLUSH: 0, Z_PARTIAL_FLUSH: 1, Z_SYNC_FLUSH: 2, Z_FULL_FLUSH: 3, Z_FINISH: 4, Z_BLOCK: 5, Z_BEST_SPEED: 1, Z_BEST_COMPRESSION: 9, Z_DEFAULT_COMPRESSION: -1, Z_DEFAULT_STRATEGY: 0 };
const u8 = (d) => (typeof d === "string" ? Buffer.from(d) : new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength));
const CODES = { "-3": "Z_DATA_ERROR", "-5": "Z_BUF_ERROR", 2: "Z_NEED_DICT", "-2": "Z_STREAM_ERROR" };
const zerr = (n, m) => Object.assign(new Error(m || "zlib error"), { errno: n, code: CODES[n] ?? "Z_DATA_ERROR" });
export function deflateSync(d, o = {}) { const z = new Deflate({ level: o.level ?? -1 }); z.push(u8(d), true); if (z.err) throw zerr(z.err, z.msg); return Buffer.from(z.result.buffer, z.result.byteOffset, z.result.byteLength); }
export function inflateSync(d, o = {}) {
  const z = new Inflate(); let n = 0, over = false; const parts = []; z.onData = (c) => { n += c.length; if (o.maxOutputLength !== undefined && n > o.maxOutputLength) over = true; parts.push(c); };
  z.onEnd = (s) => { z.err = s; }; const input = u8(d); z.push(input, true);
  if (over) throw Object.assign(new RangeError("Cannot create a Buffer larger than " + o.maxOutputLength + " bytes"), { code: "ERR_BUFFER_TOO_LARGE" });
  if (z.err) throw zerr(z.err, z.msg); if (!z.ended) throw zerr(-5, "unexpected end of file");
  const b = Buffer.concat(parts); return o.info ? { buffer: b, engine: { bytesWritten: z.strm.next_in } } : b; }
export const gzipSync = (d, o) => Buffer.from(gzip(u8(d), o)); export const gunzipSync = (d) => Buffer.from(ungzip(u8(d)));
export function createDeflate(o = {}) { const z = new Deflate({ level: o.level ?? -1 }); const t = new Transform({ transform(c, _e, k) { z.push(u8(c), false); k(); }, flush(k) { z.push(new Uint8Array(0), true); k(); } }); z.onData = (c) => t.push(Buffer.from(c)); z.onEnd = () => {}; return t; }
export function createInflate() { const z = new Inflate(); let consumed = 0, done = false; const t = new Transform({ transform(c, _e, k) { if (done) return k(); z.push(u8(c), false); consumed += z.strm.next_in; if (z.err) return k(zerr(z.err, z.msg)); if (z.ended) { done = true; t.push(null); } k(); }, flush(k) { k(done ? null : zerr(-5, "unexpected end of file")); } }); z.onData = (c) => t.push(Buffer.from(c)); z.onEnd = (s) => { z.err = s; }; Object.defineProperty(t, "bytesWritten", { get: () => consumed }); return t; }
const no = (n) => () => { throw new Error("zlib." + n + " is not in the shim"); };
export const createGzip = no("createGzip"), createGunzip = no("createGunzip"), deflateRawSync = no("deflateRawSync"), inflateRawSync = no("inflateRawSync"), crc32 = no("crc32");
export default { constants, deflateSync, inflateSync, gzipSync, gunzipSync, createDeflate, createInflate };
