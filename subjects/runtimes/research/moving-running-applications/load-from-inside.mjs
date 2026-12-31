import { DatabaseSync } from "node:sqlite"; import { readdirSync, copyFileSync } from "node:fs"; import v8 from "node:v8";
const call = async (name, method, ...args) => (await fetch("http://127.0.0.1:18791", { method: "POST", body: JSON.stringify({ name, method, args }) })).json();
for (const ns of ["notes-AppRuntimeDO","notes-FragmentDO","notes-miniflare-workflows-org-statewalker-notes-export--export"]) for (const f of readdirSync(`/tmp/trial/cellb/${ns}`).filter((f) => /^[0-9a-f]{64}\.sqlite$/.test(f))) {
  copyFileSync(`/tmp/trial/cellb/${ns}/${f}`, "/tmp/trial/inside/x.sqlite"); const db = new DatabaseSync("/tmp/trial/inside/x.sqlite");
  const all = db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL").all();
  const virt = all.filter((s) => /^CREATE VIRTUAL/i.test(s.sql)); const shadow = (n) => virt.some((v) => n.startsWith(`${v.name}_`) && /_(data|idx|content|docsize|config)$/.test(n));
  const schema = all.filter((s) => !s.name.startsWith("_cf_") && !s.name.startsWith("sqlite_") && !shadow(s.name));
  const rows = (t) => db.prepare(`SELECT * FROM "${t}"`).all().map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Uint8Array ? { b64: Buffer.from(v).toString("base64") } : v])));
  const virtuals = virt.map((v) => ({ name: v.name, sql: v.sql }));
  const tables = schema.filter((s) => s.type === "table" && !virt.some((v) => v.name === s.name)).map((s) => ({ name: s.name, rows: rows(s.name) }));
  for (const v of virt) if (!/content\s*=/.test(v.sql)) tables.push({ name: v.name, rows: db.prepare(`SELECT rowid, * FROM "${v.name}"`).all() });
  let kv = []; try { kv = db.prepare("SELECT key, value FROM _cf_KV").all().map((r) => [r.key, v8.deserialize(r.value)]); } catch {}
  const t0 = Date.now(); const name = f.slice(0, 8) + Date.now(); const r = await call(name, "load", { schema, tables, kv });
  const same = []; for (const t of schema.filter((s) => s.type === "table")) { const n = db.prepare(`SELECT count(*) n FROM "${t.name}"`).get().n; const m = (await call(name, "query", `SELECT count(*) n FROM "${t.name}"`)); if (m[0]?.n !== n) same.push([t.name, n, m]); }
  console.log(ns.slice(0, 26), f.slice(0, 8), `${schema.length} objects, ${tables.reduce((n, t) => n + t.rows.length, 0)} rows, ${kv.length} kv, ${Date.now() - t0} ms`, r.n ? `ERRORS ${r.n} ${JSON.stringify(r.errors).slice(0, 900)}` : "ok", same.length ? `DIFF ${JSON.stringify(same).slice(0,400)}` : "", virtuals.length ? `virtual: ${virtuals.map((v) => v.sql.replace(/\s+/g, " ")).join(" | ").slice(0, 500)}` : "");
  for (const v of virtuals) console.log("   match on the original:", JSON.stringify(tryq(db, `SELECT count(*) n FROM "${v.name}" WHERE "${v.name}" MATCH 'zeppelin'`)), " after:", JSON.stringify(await call(name, "query", `SELECT count(*) n FROM "${v.name}" WHERE "${v.name}" MATCH 'zeppelin'`)));
  for (const v of virtuals) if (/content\s*=/.test(v.sql)) { const x = await call(name, "query", `INSERT INTO "${v.name}"("${v.name}") VALUES('rebuild')`); console.log("   rebuild:", JSON.stringify(x), JSON.stringify(await call(name, "query", `SELECT count(*) n FROM "${v.name}" WHERE "${v.name}" MATCH 'zeppelin'`))); }
}
function tryq(db, q) { try { return db.prepare(q).all(); } catch (e) { return String(e.message); } }
