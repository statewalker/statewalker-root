// THROWAWAY trial (statewalker/statewalker-root#1146): a script run by a keyed instance of a
// fragment, whose SQL and blobs are of another keyed instance.
import { adapter, adapterToken, command, commandToken, defineFragment, defineServer, type Remote, type ServerContext } from "@statewalker/core.sdk";
import { s } from "@statewalker/core.sdk/schema";
export const ID = "org.example.scripts";
type Ctx = ServerContext;
// biome-ignore lint/suspicious/noExplicitAny: a trial
type Any = any;
const RUNNER = `import { WorkerEntrypoint } from "cloudflare:workers";
export default class extends WorkerEntrypoint {
  async run(input, api) {
    const { default: script } = await import("./script.js");
    return await script(input, api);
  }
}`;
const server = defineServer({
  // the data instance
  sql: (ctx: Ctx, query: string, args: Any[]) => ctx.storage.sql.exec(query, ...args).toArray(),
  putBlob: (ctx: Ctx, key: string, bytes: Uint8Array) => {
    ctx.storage.sql.exec("create table if not exists blobs (key text primary key, bytes blob)");
    ctx.storage.sql.exec("insert or replace into blobs values (?, ?)", key, bytes);
  },
  getBlob: (ctx: Ctx, key: string) => {
    const row = ctx.storage.sql.exec("select bytes from blobs where key = ?", key).toArray()[0] as Any;
    return row ? new Uint8Array(row.bytes) : null;
  },
  ping: () => "pong",
  // the controller
  run: async (ctx: Ctx, version: string, code: string, input: unknown, time: number): Promise<Any> => {
    if (!ctx.loader) return { error: "no loader on this host" };
    const t0 = Date.now();
    const log: string[] = [];
    const data = ctx.instances.get("data") as Any;
    const worker = ctx.loader.get(`${ctx.key}@${version}`, () => ({
      compatibilityDate: "2026-11-01",
      compatibilityFlags: ["nodejs_compat"],
      mainModule: "runner.js",
      modules: { "runner.js": RUNNER, "script.js": code },
      globalOutbound: null,
      limits: { cpuMs: time },
    } as Any)) as Any;
    let timer: Any;
    try {
      const answer = await Promise.race([
        worker.getEntrypoint().run(input, {
          sql: async (q: string, ...a: Any[]) => await data.sql(q, a),
          putBlob: async (k: string, b: Uint8Array) => { await data.putBlob(k, b); },
          getBlob: async (k: string) => await data.getBlob(k),
          log: async (line: string) => { log.push(line); },
        }),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error("over its time")), time); }),
      ]);
      return { answer, log, ms: Date.now() - t0 };
    } catch (e) {
      const ends = typeof worker.dispose === "function" ? "dispose" : typeof worker[Symbol.dispose] === "function" ? "Symbol.dispose" : "none";
      try { worker.dispose ? worker.dispose() : worker[Symbol.dispose]?.(); } catch {}
      return { error: String(e), log, ms: Date.now() - t0, ends };
    } finally { clearTimeout(timer); }
  },
});
export const Do = commandToken(`${ID}/do`, { title: "Do", input: s.object({ key: s.string(), op: s.string(), args: s.unknown() }), output: s.unknown() });
export const counterTokens = { Do };
interface Its { on(key: string): Remote<typeof server> }
const Its = adapterToken<Its>(`${ID}/its`);
export default defineFragment({
  id: ID, server, bindings: { loader: true },
  contributes: [
    adapter<Its, typeof server>(Its, (f) => ({ on: (key) => f.instance(key).server })),
    command(Do, async (ctx, { key, op, args }) => (ctx.get(Its).on(key) as Any)[op](...(args as Any[]))),
  ],
});
