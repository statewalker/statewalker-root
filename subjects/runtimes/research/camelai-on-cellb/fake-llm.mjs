// A scripted OpenAI-compatible model. "[[tool {json}]]" in the last user message makes it call that tool, once; else it echoes.
import { createServer } from "node:http"; import { appendFileSync } from "node:fs";
createServer(async (q, r) => {
  let b = ""; for await (const c of q) b += c;
  for (const [k, v] of [["origin", "*"], ["headers", "*"], ["methods", "*"]]) r.setHeader("access-control-allow-" + k, v);
  if (q.method === "OPTIONS") return r.end();
  let body = {}; try { body = JSON.parse(b); } catch {}
  appendFileSync("llm.log", JSON.stringify({ url: q.url, model: body.model, stream: body.stream, sys: process.env.DUMP ? body : undefined, tools: (body.tools ?? []).map((t) => t.function?.name), last: body.messages?.at(-1) }).slice(0, process.env.DUMP ? 9e6 : 3000) + "\n");
  const txt = (m) => typeof m?.content === "string" ? m.content : (m?.content ?? []).map((c) => c.text ?? "").join("");
  const ms = body.messages ?? [], lu = ms.findLastIndex((m) => m.role === "user"), user = txt(ms[lu]), done = ms.slice(lu + 1).filter((m) => m.role === "tool");
  const calls = [...user.matchAll(/\[\[(\w+) (\{[\s\S]*?\})\]\]/g)], next = calls[done.length];
  const text = done.length ? `Tool said: ${txt(done.at(-1)).slice(0, 1500)}` : `Scripted reply to: ${user.replace(/<[^>]+>[\s\S]*?<\/[^>]+>/g, "").trim().slice(-200)}`;
  const usage = { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 };
  if (!body.stream) { r.setHeader("content-type", "application/json"); return r.end(JSON.stringify({ id: "c1", object: "chat.completion", model: body.model, choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }], usage })); }
  r.setHeader("content-type", "text/event-stream");
  const c = (delta, f = null) => r.write("data: " + JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason: f }] }) + "\n\n");
  if (next) { c({ role: "assistant", tool_calls: [{ index: 0, id: "call_" + Date.now(), type: "function", function: { name: next[1], arguments: next[2] } }] }); c({}, "tool_calls"); }
  else { c({ role: "assistant", content: "" }); for (const w of text.split(/(?<= )/)) c({ content: w }); c({}, "stop"); }
  r.write("data: " + JSON.stringify({ id: "c1", object: "chat.completion.chunk", model: body.model, choices: [], usage }) + "\n\n"); r.end("data: [DONE]\n\n");
}).listen(9100, "127.0.0.1");
