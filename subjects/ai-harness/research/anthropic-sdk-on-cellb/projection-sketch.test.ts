import { sessionRpcClient } from "@statewalker/ai-sessions";
import { startChat, chatCompletion, chatChunks } from "@statewalker/ai-openai-compat";
import { createServer } from "node:http";
import { afterAll, beforeAll, expect, it } from "vitest";
// @ts-ignore
import Anthropic from "@anthropic-ai/sdk";
// @ts-ignore
import { startFake } from "./fake.mjs";
import { type Deployment, login, restClient, seed, startDeployment } from "../src/index.js";
const HOST = new URL("../../ai-host-do/", import.meta.url); const ADMIN = "conformance-admin-key";
let d: Deployment, fake: any, token: string, client: any, front: any, base: string;
// The projection, sketched: POST …/agents/default/v1/messages on the Chat Completions functions.
const err = (s: number, type: string, message: string) => Response.json({ type: "error", error: { type, message } }, { status: s });
async function messages(req: Request): Promise<Response> {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? req.headers.get("x-api-key");
  if (!bearer) return err(401, "authentication_error", "no token");
  const up: any = await d.fetch("/v1/rpc", { headers: { upgrade: "websocket" } }); up.webSocket.accept(); const api: any = (await sessionRpcClient(up.webSocket, bearer)).api; const b: any = await req.json();
  if (b.tools?.length) return err(400, "invalid_request_error", "client tools are not supported: the agent has its own");
  const msgs = [...(b.system ? [{ role: "system", content: typeof b.system === "string" ? b.system : b.system.map((x: any) => x.text).join("\n") }] : []), ...b.messages];
  try {
    const started = await startChat(api, { project: "p", agent: "default" }, { model: b.model, messages: msgs });
    const wrap = (id: string, model: string, text: string | null, u?: any) => ({ id: id.replace("chatcmpl-", "msg_"), type: "message", role: "assistant", model, content: text === null ? [] : [{ type: "text", text, citations: null }], stop_reason: text === null ? null : "end_turn", stop_sequence: null, usage: { input_tokens: u?.prompt_tokens ?? 0, output_tokens: u?.completion_tokens ?? 0 } });
    if (!b.stream) { const c: any = await chatCompletion(api, started); return Response.json(wrap(c.id, c.model, c.choices[0].message.content, c.usage)); }
    const enc = new TextEncoder();
    return new Response(new ReadableStream({ async start(c) {
      const ev = (type: string, o: any = {}) => c.enqueue(enc.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`)); let open = false; let usage: any;
      for await (const k of chatChunks(api, started, { keepAliveMs: 1000, includeUsage: true }) as any) {
        if (k.idle) { ev("ping"); continue; } if (k.error) { ev("error", { error: { type: "api_error", message: k.error.message } }); break; }
        if (k.usage) usage = k.usage; const delta = k.choices?.[0]?.delta;
        if (delta?.role) ev("message_start", { message: wrap(k.id, k.model, null) });
        if (delta?.content) { if (!open) { open = true; ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } }); } ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: delta.content } }); }
      }
      if (open) ev("content_block_stop", { index: 0 }); ev("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: usage?.completion_tokens ?? 0 } }); ev("message_stop"); c.close();
    } }), { headers: { "content-type": "text/event-stream" } });
  } catch (e: any) { return err(e.status ?? 500, "api_error", String(e.message ?? e)); }
}
beforeAll(async () => {
  fake = await startFake(); const host = new URL(fake.url).hostname;
  d = await startDeployment(HOST, { DEV_LOGIN: "true", ADMIN_KEY: ADMIN, CK: "test-key", DEPLOYMENT_SECRETS: JSON.stringify({ CK: { plugins: ["model-gateway"], hosts: [host] } }),
    MODELS: JSON.stringify({ providers: [{ id: "claude", api: "anthropic-messages", baseUrl: fake.url, ...(process.env.CONFORMANCE_RUNTIME === "browser" ? {} : { secret: "CK" }) }], models: [{ id: "claude/claude-opus-5-6", alias: "default", maxTokens: 2048 }], default: "claude/claude-opus-5-6" }) });
  await seed(d, ADMIN, { "/p/notes/code.md": "code word heron-1\n", "/p/.system/access": JSON.stringify({ u: "editor" }) });
  token = await login(d, "u"); client = restClient(d, token);
}, 60_000);
afterAll(async () => { const q = fake.seen.filter((s: any) => s.body?.model); console.log("SEEN", q.length, "auth", q[0]?.headers["x-api-key"] === "test-key", "assistant replay", JSON.stringify(q[1]?.body.messages.filter((m: any) => m.role === "assistant"))); await d?.close(); fake.close(); });
it("a harness agent runs on a Claude endpoint", async () => {
  const s = await client.startSession({ project: "p" }); const t = await client.sendMessage(s.id, { content: "read it" });
  if (t.status !== "completed") console.log("TURN", JSON.stringify(t).slice(0, 1500), JSON.stringify(fake.seen.map((x: any) => x.preflight ?? [x.path, x.body?.model]))); expect(t.status).toBe("completed"); expect(JSON.stringify(t.items)).toContain("heron-1");
}, 30_000);
it("the Anthropic SDK drives a harness agent through a projection", async () => {
  const c = new Anthropic({ apiKey: token, baseURL: "http://h/v1/projects/p/agents/default", fetch: (i: any, o: any) => messages(new Request(i, o)), maxRetries: 0 });
  const m = await c.messages.create({ model: "claude/claude-opus-5-6", max_tokens: 100, messages: [{ role: "user", content: "read it" }] });
  expect(m.content[0].text).toContain("heron-1"); expect(m.usage.output_tokens).toBeGreaterThan(0);
  const f = await c.messages.stream({ model: "claude/claude-opus-5-6", max_tokens: 100, system: "Be terse.", messages: [{ role: "user", content: "read it" }] }).finalMessage();
  expect(f.content[0].text).toContain("heron-1"); expect(f.stop_reason).toBe("end_turn");
  await expect(c.messages.create({ model: "x", max_tokens: 1, tools: [{ name: "t", input_schema: { type: "object" } }], messages: [{ role: "user", content: "x" }] })).rejects.toBeInstanceOf(Anthropic.BadRequestError);
}, 30_000);
