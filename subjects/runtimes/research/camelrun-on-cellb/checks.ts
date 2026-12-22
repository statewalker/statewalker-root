// The same checks on every host. `f`: fetch; `ws`: opens the agent WebSocket and returns {next, send}.
import { CamelRun } from "./camelrun/v2/sdk/src/index.ts";
import Anthropic from "./camelrun/v2/node_modules/@anthropic-ai/sdk/index.mjs";
type F = typeof fetch;
export async function runChecks(o: { base: string; adminKey: string; f: F; llm?: string; upgrade?: (path: string) => Promise<any>; bash?: boolean; log: (s: string) => void }) {
  const out: Record<string, string> = {}; const { base, f } = o;
  const check = async (n: string, fn: () => Promise<any>) => {
    const t = Date.now();
    let to: any;
    try { const v = await Promise.race([fn(), new Promise((_, r) => { to = setTimeout(() => r(new Error("timeout 25s")), 25000); })]); out[n] = "PASS " + (Date.now() - t) + "ms " + String(v ?? "").replace(/\s+/g, " ").slice(0, 260); }
    catch (e: any) { out[n] = "FAIL " + String(e?.stack ?? e).replace(/\s+/g, " ").slice(0, 700); }
    clearTimeout(to); o.log(n + ": " + out[n]);
  };
  const ok = (c: any, m: string) => { if (!c) throw new Error(m); };
  await check("health", async () => (await (await f(base + "/healthz")).text()));
  const { apiKey } = await CamelRun.createTenant({ baseUrl: base, adminKey: o.adminKey, name: "lab-" + Date.now(), initialCreditsUsd: 5, fetch: f } as any);
  const camel = new CamelRun({ baseUrl: base, apiKey, fetch: f } as any);
  const H = { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" };
  await check("agent-mock", async () => { const a = await camel.agents.upsert("chat", { model: "mock/default", builtins: [] } as any); const r = await a.run("hello lab"); ok(/hello lab/.test(r.text), JSON.stringify(r).slice(0, 300)); return r.text; });
  await check("sse-events", async () => {
    const ac = new AbortController(); const r = await f(base + "/v2/agents/chat/events?after=0", { headers: { ...H, Accept: "text/event-stream" }, signal: ac.signal });
    ok(r.ok && r.body, "status " + r.status); const rd = r.body!.getReader(); let s = ""; const d = new TextDecoder();
    while (!/hello lab/.test(s)) { const x = await rd.read(); if (x.done) break; s += d.decode(x.value); } ac.abort(); ok(/hello lab/.test(s), "no text: " + s.slice(0, 300)); return s.slice(0, 80); });
  await check("r2-media", async () => {
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAD0lEQVQImWP4z8Dwn4EBAAj+Af/KOtJRAAAAAElFTkSuQmCC"), (c) => c.charCodeAt(0));
    const up = await f(base + "/v2/media", { method: "POST", headers: { ...H, "Content-Type": "image/png" }, body: png }); const b: any = await up.json(); ok(up.ok, JSON.stringify(b));
    const g = await f(base + b.url, { headers: H }); const by = new Uint8Array(await g.arrayBuffer()); ok(by.length === png.length, "len " + by.length); return b.id; });
  await check("codemode", async () => { const a = await camel.agents.upsert("code", { model: "mock/default", builtins: ["codemode"] } as any); const r = await a.run('[CALL:codemode {"code":"const xs=[1,2,3].map(x=>x*14); return xs[2];"}]'); ok(/\b42\b/.test(r.text), r.status + " " + r.text + JSON.stringify((r as any).error ?? "")); return r.text; });
  await check("concurrent-agents", async () => { const rs = await Promise.all([..."abcdef"].map(async (x) => { const a = await camel.agents.upsert("par-" + x, { model: "mock/default", builtins: ["codemode"] } as any); return [x, (await a.run(`q-${x} [CALL:codemode {"code":"return 'r-${x}'"}]`)).text]; })); for (const [x, t] of rs) { ok(t.includes("r-" + x), x + ": " + t); for (const y of "abcdef") ok(y === x || !t.includes("r-" + y), "mixed " + x + ": " + t); } return "6 agents, no mix-up"; });
  await check("files(no shell)", async () => { const repo = await camel.repos.create({ name: "r-" + Date.now() } as any); const a = await camel.agents.upsert("files", { model: "mock/default", repoId: repo.repoId, builtins: ["files"] } as any); const w = await a.run('[CALL:write {"path":"a.txt","content":"from-lineage"}]'); const r = await a.run('[CALL:read {"path":"a.txt"}]'); ok(/from-lineage/.test(r.text), w.text + " || " + r.text); return r.text; });
  await check("bash", async () => { const repo = await camel.repos.create({ name: "b-" + Date.now() } as any); const a = await camel.agents.upsert("sh", { model: "mock/default", repoId: repo.repoId, builtins: ["files", "bash"] } as any); const r = await a.run('[CALL:bash {"command":"echo shell-$((40+2)) > o.txt; cat o.txt"}]'); ok(/shell-42/.test(r.text), r.status + " " + r.text.slice(0, 300)); const c = await camel.repos.read(repo.repoId, { path: "o.txt" }); ok(/shell-42/.test(c.content), JSON.stringify(c)); return r.text; });
  if (o.llm) await check("real-protocol model", async () => {
    const p = await f(base + "/v2/providers/openrouter", { method: "PUT", headers: H, body: JSON.stringify({ apiKey: "sk-lab", baseUrl: o.llm }) }); const pt = await p.text(); ok(p.ok, "provider " + p.status + " " + pt.slice(0, 300));
    const a = await camel.agents.upsert("llm", { model: "openrouter/openai/gpt-4o-mini", builtins: ["codemode"] } as any); const r = await a.run("say hi"); ok(/fake-llm/.test(r.text), r.status + " " + r.text + JSON.stringify(r).slice(0, 400)); return r.text; });
  await check("anthropic-sdk managed agents", async () => {
    const c = new Anthropic({ baseURL: base + "/anthropic", apiKey, fetch: f as any, dangerouslyAllowBrowser: true, maxRetries: 0 });
    const env = await c.beta.environments.create({ name: "d", config: { type: "cloud", networking: { type: "unrestricted" } } } as any);
    const ag = await c.beta.agents.create({ name: "x", model: "mock/echo" } as any); const s = await c.beta.sessions.create({ agent: ag.id, environment_id: env.id } as any);
    const st: any = await c.beta.sessions.events.stream(s.id); await c.beta.sessions.events.send(s.id, { events: [{ type: "user.message", content: [{ type: "text", text: "hi sdk" }] }] } as any);
    const ty: string[] = []; let tx = ""; for await (const e of st) { ty.push(e.type); if (e.type === "agent.message") tx = JSON.stringify(e.content); if (e.type === "session.status_idle") break; } st.controller.abort(); ok(/hi sdk/.test(tx), ty.join()); return ty.length + " events " + tx; });
  if (o.upgrade) await check("websocket", async () => { const a = await camel.agents.get("chat").catch(() => null); const m = await o.upgrade!("/v2/agents/chat/ws?token=" + encodeURIComponent(apiKey)); return "first frame " + String(m).slice(0, 120); });
  await check("schedule(alarm)", async () => {
    const r = await f(base + "/v2/agents/chat/schedules", { method: "POST", headers: H, body: JSON.stringify({ runAt: new Date(Date.now() + 1500).toISOString(), prompt: "tick-lab" }) }); const t = await r.text(); ok(r.ok, r.status + t.slice(0, 300));
    for (let i = 0; i < 40; i++) { await new Promise((x) => setTimeout(x, 400)); const l = await (await f(base + "/v2/agents/chat/runs", { headers: H })).text(); if (/tick-lab/.test(l)) return "fired"; } throw new Error("never fired"); });
  return { out, apiKey };
}
