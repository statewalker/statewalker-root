import { DurableObject } from "cloudflare:workers";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { betaMemoryTool } from "@anthropic-ai/sdk/helpers/beta/memory";
import { BetaLocalFilesystemMemoryTool } from "@anthropic-ai/sdk/tools/memory/node";
import { z } from "zod";
const MODEL = "claude-opus-5-6";
const user = (t: string) => [{ role: "user" as const, content: t }];
const checks: Record<string, (c: Anthropic, env: any) => Promise<unknown>> = {
  create: async (c) => { const m = await c.messages.create({ model: MODEL, max_tokens: 100, messages: user("hi") }); return { text: (m.content[0] as any).text, id: m._request_id }; },
  stream: async (c) => { let n = 0; const at: number[] = []; const s = c.messages.stream({ model: MODEL, max_tokens: 100, messages: user("stream please") }); s.on("text", () => { n++; at.push(Date.now()); }); const f = await s.finalMessage(); return { deltas: n, spreadMs: at.at(-1)! - at[0], text: (f.content[0] as any).text, stop: f.stop_reason }; },
  toolRunner: async (c) => { let ran = 0; const t = betaZodTool({ name: "lookup_answer", description: "d", inputSchema: z.object({}), run: async () => { ran++; return "42"; } }); const m = await c.beta.messages.toolRunner({ model: MODEL, max_tokens: 100, messages: user("answer?"), tools: [t] }); return { ran, text: (m.content[0] as any).text }; },
  toolRunnerStream: async (c) => { let ev = 0; const t = betaZodTool({ name: "lookup_answer", description: "d", inputSchema: z.object({}), run: async () => "42" }); const r = c.beta.messages.toolRunner({ model: MODEL, max_tokens: 100, messages: user("answer?"), tools: [t], stream: true }); for await (const s of r) for await (const _ of s) ev++; return { ev, text: ((await r.done()).content[0] as any).text }; },
  structured: async (c) => (await c.messages.parse({ model: MODEL, max_tokens: 100, messages: user("json"), output_config: { format: zodOutputFormat(z.object({ answer: z.number() })) } })).parsed_output,
  countTokens: async (c) => (await c.messages.countTokens({ model: MODEL, messages: user("hi") })).input_tokens,
  models: async (c) => { const ids = []; for await (const m of c.models.list()) ids.push(m.id); return ids; },
  upload: async (c) => { const f = await c.files.upload({ file: new File(["hello"], "a.txt", { type: "text/plain" }) }); return f.filename; },
  retry529: async (c) => ((await c.messages.create({ model: "flaky", max_tokens: 10, messages: user("hi") })).content[0] as any).text,
  typed429: async (c) => { try { await c.withOptions({ maxRetries: 0 }).messages.create({ model: "limited", max_tokens: 10, messages: user("hi") }); return "no error"; } catch (e: any) { return { rate: e instanceof Anthropic.RateLimitError, status: e.status, type: e.type }; } },
  abort: async (c) => { const s = c.messages.stream({ model: "slow", max_tokens: 10, messages: user("a long slow message to be cut") }); await new Promise((r) => s.once("text", r as any)); s.abort(); try { await s.finalMessage(); return "not aborted"; } catch (e: any) { return { cls: e.constructor.name, isAbort: e instanceof Anthropic.APIUserAbortError, msg: e.message, cause: e.cause && { n: e.cause.name, m: e.cause.message, c: e.cause.constructor?.name } }; } },
  timeout: async (c) => { try { await c.withOptions({ maxRetries: 0, timeout: 100 }).messages.create({ model: "slow", stream: false, max_tokens: 10, messages: user("x") }); return "answered"; } catch (e: any) { return e.constructor.name; } },
  proxyStream: async () => "see /proxy",
  memoryCustom: async () => betaMemoryTool({ view: async () => "ok" } as any).type,
  memoryNode: async () => { const m: any = await BetaLocalFilesystemMemoryTool.init("/tmp/sdk-mem-probe"); await m.create({ command: "create", path: "/memories/a.txt", file_text: "x" }); return String(await m.view({ command: "view", path: "/memories/a.txt" })); },
  envKey: async (_c, env) => { const c = new Anthropic({ baseURL: env.CLAUDE_URL }); return { apiKeyFromProcessEnv: c.apiKey }; },
  noKey: async (_c, env) => { const c = new Anthropic({ baseURL: env.CLAUDE_URL, apiKey: null as any, authToken: null as any, maxRetries: 0 }); await c.messages.create({ model: MODEL, max_tokens: 10, messages: user("hi") }); return "sent"; },
};
async function run(env: any, browserFlag: boolean) {
  const out: Record<string, unknown> = { window: typeof (globalThis as any).window, process: typeof (globalThis as any).process };
  for (const [name, f] of Object.entries(checks)) {
    try { const c = new Anthropic({ apiKey: "test-key", baseURL: env.CLAUDE_URL, dangerouslyAllowBrowser: browserFlag }); out[name] = { ok: await Promise.race([f(c, env), new Promise((_, no) => setTimeout(() => no(new Error('PROBE TIMEOUT')), 4000))]) }; }
    catch (e: any) { out[name] = { error: `${e?.constructor?.name}: ${String(e?.message ?? e).slice(0, 260)}${e?.cause ? ` / cause ${String(e.cause?.message ?? e.cause).slice(0, 120)}` : ""}` }; }
  }
  return out;
}
export class Agent extends DurableObject<any> {
  async run(flag: boolean) {
    const r = await run(this.env, flag);
    this.ctx.storage.sql.exec("create table if not exists t(x)"); this.ctx.storage.sql.exec("insert into t values (?)", JSON.stringify(r.create));
    return { ...r, stored: this.ctx.storage.sql.exec("select count(*) n from t").one().n };
  }
  async fetch(req: Request) { return proxy(req, this.env); }
}
// The other direction in miniature: an Anthropic-compatible endpoint served by a Worker/DO, passing the stream through.
async function proxy(req: Request, env: any) {
  const headers = new Headers(req.headers); headers.delete("host"); headers.set("x-api-key", "test-key"); headers.delete("content-length");
  headers.set("anthropic-dangerous-direct-browser-access", "true");
  return fetch(env.CLAUDE_URL + new URL(req.url).pathname, { method: req.method, headers, body: await req.text() });
}
export default {
  async fetch(req: Request, env: any) {
    const u = new URL(req.url); const flag = u.searchParams.get("flag") === "1";
    const stub = env.AGENT.get(env.AGENT.idFromName("a"));
    if (u.pathname === "/worker") return Response.json(await run(env, flag));
    if (u.pathname === "/do") return Response.json(await stub.run(flag));
    if (u.pathname.startsWith("/v1/")) return stub.fetch(req);
    // An SDK client in the Worker driving the DO's Anthropic-compatible endpoint through a custom fetch.
    if (u.pathname === "/loop") { const c = new Anthropic({ apiKey: "k", baseURL: "http://agent", dangerouslyAllowBrowser: flag, fetch: (i: any, o: any) => stub.fetch(new Request(i, o)) }); const r: any = {}; for (const n of ["create", "stream", "toolRunner", "structured", "typed429"]) try { r[n] = { ok: await checks[n](c, env) }; } catch (e: any) { r[n] = { error: String(e) }; } return Response.json(r); }
    return new Response("?", { status: 404 });
  },
};
