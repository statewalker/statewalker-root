import { AsyncLocalStorage } from "node:async_hooks";
import { WorkerEntrypoint } from "cloudflare:workers";
export const als = new AsyncLocalStorage();
export const host = () => { const h = als.getStore(); if (!h) throw new Error("no run"); return h; };
let vars = {};
globalThis.Deno = { env: { get: (k) => vars[k], toObject: () => ({ ...vars }), has: (k) => k in vars } };
for (const level of ["log", "warn", "error"]) { const own = console[level].bind(console);
  console[level] = (...a) => { own(...a); als.getStore()?.logs.push([level, a.map((x) => typeof x === "string" ? x : x instanceof Error ? x.stack : JSON.stringify(x)).join(" ")]); }; }
export const serve = (entries) => class extends WorkerEntrypoint {
  async run(file, arg, api, env) {
    vars = env; const logs = [];
    return als.run({ api, logs }, async () => {
      try { const e = entries[file]; const m = await e.load();
        const fn = m.default ?? Object.values(m).find((v) => typeof v === "function");
        const value = await fn(e.type === "http" ? arg : arg);
        if (e.type !== "http") return { ok: true, logs };
        const body = new Uint8Array(await value.arrayBuffer());
        return { ok: true, status: value.status, headers: [...value.headers], body, logs };
      } catch (err) { console.error(err); return { ok: false, error: String(err), logs }; }
    });
  }
};
