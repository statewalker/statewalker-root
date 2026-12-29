import { DurableObject } from "cloudflare:workers";
import vals from "./vals.json";
export class ValDO extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS _town_blob(k TEXT PRIMARY KEY, v BLOB); CREATE TABLE IF NOT EXISTS _town_log(run INTEGER, level TEXT, text TEXT); CREATE TABLE IF NOT EXISTS _town_mail(m TEXT); CREATE TABLE IF NOT EXISTS _town_kv(k TEXT PRIMARY KEY, v TEXT)"); }
  api() { const sql = this.sql; return {
    sql: async (list) => list.map(({ sql: q, args }) => { const c = sql.exec(q, ...args); const rows = c.toArray(); return { columns: c.columnNames, rows, rowsAffected: c.rowsWritten }; }),
    blobGet: async (k) => { const r = sql.exec("SELECT v FROM _town_blob WHERE k=?", k).toArray()[0]; return r ? new Uint8Array(r.v) : undefined; },
    blobSet: async (k, v) => { sql.exec("INSERT OR REPLACE INTO _town_blob VALUES(?,?)", k, v); },
    blobList: async (p) => sql.exec("SELECT k AS key, length(v) AS size FROM _town_blob WHERE substr(k,1,?)=?", p.length, p).toArray(),
    blobDelete: async (k) => { sql.exec("DELETE FROM _town_blob WHERE k=?", k); },
    email: async (m) => { sql.exec("INSERT INTO _town_mail VALUES(?)", JSON.stringify(m)); return { message: "Email accepted to be sent" }; },
  }; }
  async run(name, file, arg) {
    const v = vals[name];
    const w = this.env.LOADER.get(`${name}@${v.version}`, () => ({ compatibilityDate: "2026-11-01", compatibilityFlags: ["nodejs_compat"], mainModule: "val.js", modules: { "val.js": v.code } }));
    const r = await w.getEntrypoint().run(file, arg, this.api(), { OPENWEATHER_API_KEY: "" });
    for (const [l, t] of r.logs) this.sql.exec("INSERT INTO _town_log VALUES(?,?,?)", Date.now(), l, t);
    return r;
  }
  async fetch(req) {
    const url = new URL(req.url); const [, a, b, ...rest] = url.pathname.split("/"); const name = `${a}/${b}`; const v = vals[name];
    if (rest[0] === "_logs") return Response.json({ logs: this.sql.exec("SELECT level,text FROM _town_log").toArray(), mail: this.sql.exec("SELECT m FROM _town_mail").toArray() });
    if (rest[0] === "_cron") { this.sql.exec("INSERT OR REPLACE INTO _town_kv VALUES('name',?)", name); await this.ctx.storage.setAlarm(Date.now() + 50); return new Response("set"); }
    const e = v.entries.find(([, t]) => t === "http"); if (!e) return new Response("no http trigger", { status: 404 });
    url.pathname = "/" + rest.join("/");
    const r = await this.run(name, e[0], new Request(url, req));
    return r.ok ? new Response(r.body, { status: r.status, headers: r.headers }) : new Response(r.error, { status: 500 });
  }
  async alarm() { const name = this.sql.exec("SELECT v FROM _town_kv WHERE k='name'").one().v; const e = vals[name].entries.find(([, t]) => t === "interval");
    const r = await this.run(name, e[0], { lastRunAt: undefined }); this.sql.exec("INSERT INTO _town_log VALUES(?,?,?)", Date.now(), "cron", r.ok ? "ok" : r.error); }
}
export default { fetch(req, env) { const [, a, b] = new URL(req.url).pathname.split("/"); return env.VAL.get(env.VAL.idFromName(`${a}/${b}`)).fetch(req); } };
