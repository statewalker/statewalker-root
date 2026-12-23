import { createServer } from "node:http";
createServer(async (q, r) => { let b = ""; for await (const c of q) b += c; r.setHeader("access-control-allow-origin", "*"); r.setHeader("access-control-allow-headers", "*"); r.setHeader("access-control-allow-methods", "*"); if (q.method === "OPTIONS") return r.end();
 console.log(q.method, q.url, b.slice(0, 150)); r.setHeader("content-type", "text/event-stream");
 const c = (d, f = null) => r.write("data: " + JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: d, finish_reason: f }] }) + "\n\n");
 c({ role: "assistant", content: "fake-" }); c({ content: "llm says hi" }); c({}, "stop"); r.write("data: " + JSON.stringify({ id: "c1", choices: [], usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8, cost: 0 } }) + "\n\n"); r.end("data: [DONE]\n\n"); }).listen(9100, "127.0.0.1");
