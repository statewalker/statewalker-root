// Fake Claude endpoint: Messages (JSON + SSE), count_tokens, models, files. Mimics the real API's CORS rule:
// cross-origin access only with anthropic-dangerous-direct-browser-access.
import { createServer } from "node:http";
export function startFake() {
  const seen = []; const tries = {}; let closedEarly = 0;
  const srv = createServer(async (q, r) => {
    const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "*" };
    if (q.method === "OPTIONS") {
      const h = String(q.headers["access-control-request-headers"] ?? "");
      const ok = h.includes("anthropic-dangerous-direct-browser-access");
      seen.push({ preflight: h, ok });
      r.writeHead(ok ? 204 : 403, ok ? { ...cors, "access-control-allow-headers": h, "access-control-allow-methods": "*" } : {}); return r.end();
    }
    const chunks = []; for await (const c of q) chunks.push(c);
    const raw = Buffer.concat(chunks); let b = {}; try { b = JSON.parse(raw); } catch {}
    const path = q.url.split("?")[0];
    seen.push({ path, headers: q.headers, body: b, bytes: raw.length });
    const json = (s, o, h = {}) => { r.writeHead(s, { "content-type": "application/json", "request-id": "req_fake", ...cors, ...h }); r.end(JSON.stringify(o)); };
    const err = (s, type, h) => json(s, { type: "error", error: { type, message: `fake ${type}` }, request_id: "req_fake" }, h);
    if (!q.headers["x-api-key"] && !q.headers.authorization) return err(401, "authentication_error");
    if (path.endsWith("/count_tokens")) return json(200, { input_tokens: 7 });
    if (path === "/v1/models") return json(200, { data: [{ type: "model", id: "claude-opus-5-6", display_name: "x", created_at: "2026-12-01T00:00:00Z" }], has_more: false });
    if (path.startsWith("/v1/files")) return json(200, { id: "file_1", type: "file", filename: /filename="([^"]+)"/.exec(raw.toString("latin1"))?.[1], size_bytes: raw.length, mime_type: "text/plain", created_at: "2026-12-01T00:00:00Z" });
    if (!path.endsWith("/v1/messages")) return err(404, "not_found_error");
    const m = b.model; tries[m] = (tries[m] ?? 0) + 1;
    if (m === "limited") return err(429, "rate_limit_error", { "retry-after": "0" });
    if (m === "flaky" && tries[m] % 2 === 1) return err(529, "overloaded_error", { "retry-after-ms": "5" });
    const last = b.messages.at(-1);
    const result = Array.isArray(last.content) && last.content.find((c) => c.type === "tool_result");
    const question = JSON.stringify(b.messages.find((x) => x.role === "user")?.content);
    let content, stop = "end_turn";
    if (b.tools?.length && !result) { content = [{ type: "thinking", thinking: "", signature: "SIG-EMPTY" }, { type: "text", text: "Looking." }, { type: "tool_use", id: "toolu_1", name: b.tools.find((t) => /answer/.test(t.name))?.name ?? b.tools.find((t) => t.name === "read")?.name ?? b.tools[0].name, input: b.tools.some((t) => t.name === "read") ? { path: "notes/code.md" } : {} }]; stop = "tool_use"; }
    else if (b.output_config?.format) content = [{ type: "text", text: '{"answer":42}' }];
    else content = [{ type: "text", text: result ? `The answer is ${JSON.stringify(result.content)}.` : `héllo ✓ ${question}` }];
    const base = { id: "msg_1", type: "message", role: "assistant", model: m, stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 1, cache_read_input_tokens: 3, cache_creation_input_tokens: 0 } };
    if (!b.stream && m === "slow") await new Promise((d) => setTimeout(d, 600));
    if (!b.stream) return json(200, { ...base, content, stop_reason: stop, usage: { ...base.usage, output_tokens: 9 } });
    r.writeHead(200, { "content-type": "text/event-stream", "request-id": "req_fake", ...cors });
    r.on("close", () => { if (!r.writableEnded) closedEarly++; });
    const ev = (type, o) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`);
    const nap = (ms) => new Promise((d) => setTimeout(d, ms));
    ev("message_start", { message: { ...base, content: [] } });
    for (const [index, c] of content.entries()) {
      ev("content_block_start", { index, content_block: c.type === "text" ? { type: "text", text: "" } : c.type === "thinking" ? { type: "thinking", thinking: "", signature: "" } : { ...c, input: {} } });
      if (c.type === "text") for (const ch of c.text.match(/.{1,6}/gsu)) { ev("content_block_delta", { index, delta: { type: "text_delta", text: ch } }); await nap(m === "slow" ? 300 : 15); if (r.destroyed) return; }
      else if (c.type === "thinking") ev("content_block_delta", { index, delta: { type: "signature_delta", signature: c.signature } });
      else ev("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(c.input) } });
      ev("content_block_stop", { index });
    }
    ev("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 9 } });
    ev("message_stop", {}); r.end();
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${srv.address().port}`, seen, get closedEarly() { return closedEarly; }, close: () => { srv.closeAllConnections(); srv.close(); } })));
}
