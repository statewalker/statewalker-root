import { DurableObject } from "cloudflare:workers";
export class Box extends DurableObject {
  async load({ schema, tables, kv, alarm }) {
    const { sql } = this.ctx.storage; const errors = [];
    this.ctx.storage.transactionSync(() => {
      sql.exec("PRAGMA defer_foreign_keys = ON");
      const run = (label, q, ...a) => { try { sql.exec(q, ...a); } catch (e) { errors.push(`${label}: ${e.message}`); } };
      for (const s of schema.filter((s) => s.type === "table")) run(`create ${s.name}`, s.sql);
      for (const t of tables) for (const r of t.rows) { const c = Object.keys(r); run(`insert ${t.name}`, `INSERT OR REPLACE INTO "${t.name}" (${c.map((x) => `"${x}"`).join(",")}) VALUES (${c.map(() => "?").join(",")})`, ...c.map((k) => r[k]?.b64 ? Uint8Array.from(atob(r[k].b64), (x) => x.charCodeAt(0)) : r[k])); }
      for (const s of schema.filter((s) => s.type !== "table")) run(`create ${s.name}`, s.sql);
      for (const [k, v] of kv) this.ctx.storage.kv.put(k, v);
    });
    if (alarm) await this.ctx.storage.setAlarm(alarm);
    return { errors: [...new Set(errors)], n: errors.length };
  }
  query(q) { try { return this.ctx.storage.sql.exec(q).toArray(); } catch (e) { return `ERROR ${e.message}`; } }
}
export default { async fetch(req, env) { const { name, method, args } = await req.json(); return Response.json(await env.BOX.getByName(name)[method](...args)); } };
