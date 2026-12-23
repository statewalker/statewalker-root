// The same checks on every host, over the real API (Cap'n Web on a WebSocket at /api).
import { newWebSocketRpcSession } from "capnweb";
export type Opts = { socket: () => WebSocket; modelUrl: string; log: (s: string) => void; gatekeepers?: string[]; resume?: State };
export type State = { token: string; workspaceId: string; chatId: number; gadgetId?: number };
const MODEL = "local-scripted";
const text = async (ws: any, chat: number) => JSON.stringify((await ws.getChatHistory(chat)).messages);
const step = async <T>(o: Opts, name: string, f: () => Promise<T>): Promise<T | undefined> => {
  const t = performance.now();
  try { const r = await f(); o.log(`PASS ${name} (${Math.round(performance.now() - t)} ms)${typeof r === "string" ? `: ${r}` : ""}`); return r; }
  catch (e: any) { o.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 900)}`); return undefined; }
};
export async function runChecks(o: Opts): Promise<State | undefined> {
  const api: any = newWebSocketRpcSession(o.socket() as never);
  const turn = async (ws: any, chat: number | undefined, prompt: string) => {
    if (chat === undefined) chat = (await ws.newChat(prompt, MODEL, "auto")) as number; else await ws.sendChatMessage(chat, prompt, MODEL);
    await ws.waitForAgent(chat); return chat;
  };
  if (o.resume) {
    const s = o.resume; const user = await api.authenticate(s.token);
    await step(o, "state after restart", async () => {
      const list = await user.listWorkspaces(); const ws = await user.openWorkspace(s.workspaceId); const h = await text(ws, s.chatId);
      if (!h.includes("6*7=42")) throw new Error("history lost"); return `${list.length} workspace(s), history kept`;
    });
    if (s.gadgetId !== undefined) await step(o, "gadget after restart", async () => {
      const ws = await user.openWorkspace(s.workspaceId); const g = await ws.getGadget(s.gadgetId);
      const md = await new Response(await g.export("markdown")).text(); if (!md.includes("Written by the agent")) throw new Error(md.slice(0, 300)); return `${md.length} chars of Markdown`;
    });
    api[Symbol.dispose](); return s;
  }
  const name = `lab${Date.now().toString(36)}`; let user: any;
  const token = await step(o, "sign-up", async () => {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(name)));
    const t = await api.createAccount(name, "Lab", hash); if (!t) throw new Error("no token"); user = await api.authenticate(t); await user.whoami(); return t as string;
  }); if (!token) return;
  await step(o, "model settings", async () => {
    await user.addModel({ type: "agent", id: MODEL, name: "Scripted model" }, { provider: "ollama", model: "scripted", apiUrl: o.modelUrl, apiToken: "" });
    await user.setQuickModel(null); await user.setPreferredModel(MODEL); await user.completeOnboarding();
  });
  if (o.gatekeepers) await step(o, "gatekeepers: add", async () => {
    const offered = (await user.listAddableGatekeepers()).map((g: any) => g.id);
    for (const g of o.gatekeepers!) await user.provisionAmbientAccount(g); return `offered ${offered.join(", ")}`;
  });
  let ws: any; let id = "";
  await step(o, "workspace", async () => { ws = await user.newWorkspace(); id = (await ws.getMetadata()).id; });
  const chat = await step(o, "chat turn, executeCode in a Dynamic Worker", async () => {
    const c = await turn(ws, undefined, `CALL executeCode ${JSON.stringify({ code: "export default async function () { return '6*7=' + 6 * 7; }" })}`);
    const h = await text(ws, c); if (!h.includes("6*7=42")) throw new Error(h.slice(-900)); return c;
  }); if (chat === undefined) return;
  const gadgetId = await step(o, "gadget from the Docs blueprint, filled by the agent, exported", async () => {
    const c = await turn(ws, undefined, `CALL createGadget ${JSON.stringify({ title: "Plan", bindingName: "PLAN", blueprintId: "format.document" })}`);
    let h = await text(ws, c); const g = /\\?"gadgetId\\?":\s*\\?"?([\w-]+)/.exec(h)?.[1]; if (!g) throw new Error("no gadget: " + h.slice(-900));
    await turn(ws, c, `CALL executeCode ${JSON.stringify({ code: `export default async function (self, env) { const r = await env.PLAN.rpc.setMarkdown({ markdown: "# Plan\\n\\nWritten by the agent." }); return r.status; }` })}`);
    h = await text(ws, c); await ws.mergeChanges(c);
    const md = await new Response(await (await ws.getGadget(Number(g))).export("markdown")).text(); if (!md.includes("Written by the agent")) throw new Error("export: " + md.slice(0, 200) + " history: " + h.slice(-700));
    return Number(g);
  });
  if (o.gatekeepers) {
    for (const [g, code] of Object.entries({ context: "return 'got ' + JSON.stringify(await env.CONTEXT.list())", scheduler: "return 'got ' + JSON.stringify(await env.SCHEDULER.list())" }))
      if (o.gatekeepers.includes(g)) await step(o, `gatekeeper ${g}: the agent calls it`, async () => {
        const c = await turn(ws, undefined, `CALL executeCode ${JSON.stringify({ code: `export default async function (self, env) { ${code}; }` })}`);
        const h = await text(ws, c); const m = /got [^`]{0,160}/.exec(h.slice(h.indexOf("RESULT")))?.[0]; if (!h.includes("RESULT: Return value: got")) throw new Error(h.slice(-900)); return m!;
      });
  }
  api[Symbol.dispose](); return { token, workspaceId: id, chatId: chat, gadgetId };
}
