import "./shim.ts";
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import { loadProject } from "@statewalker/cellb/browser";
import { withUpgrade } from "@statewalker/cellb";
import { runChecks } from "./checks.ts";
const problems: string[] = []; for (const l of ["warn", "error"] as const) { const r = console[l].bind(console); console[l] = (...a: any[]) => { problems.push(l + ": " + a.map((x) => (x instanceof Error ? x.stack : typeof x === "object" ? JSON.stringify(x) : String(x))).join(" ").slice(0, 500)); r(...a); }; }
self.onmessage = async (e: any) => {
  const { adminKey, run } = e.data; const post = (m: any) => (self as any).postMessage(m);
  try {
    const sqlite3 = await (sqlite3InitModule as any)({ locateFile: (n: string) => "/" + n, print() {}, printErr() {} });
    const t = performance.now(); const start = () => loadProject(e.data.app, { data: "camel-" + run, sqlite3 } as any);
    let p: any = await start(); post({ log: `loaded in ${Math.round(performance.now() - t)} ms; unsupported: ${JSON.stringify(p.unsupported)}` });
    const base = "http://camel.local"; const f: any = (i: any, init?: any) => p.fetch(new Request(i, init));
    const upgrade = async (path: string) => { const r = await p.fetch(withUpgrade(new Request(base + path), "websocket")); if (r.status !== 101) throw new Error("status " + r.status + " " + (await r.text())); const ws = r.webSocket; ws.accept(); return new Promise((ok) => { ws.addEventListener("message", (m: any) => ok(m.data)); setTimeout(() => ok("(open, no frame)"), 1500); }); };
    const r = await runChecks({ base, adminKey, f, upgrade, llm: "http://127.0.0.1:9100/v1", log: (s) => post({ log: s }) });
    await p.close(); p = await start(); const l = await (await p.fetch(new Request(base + "/v2/agents/chat/runs", { headers: { Authorization: "Bearer " + r.apiKey } }))).text();
    post({ log: "history after reload: " + (/hello lab/.test(l) && /tick-lab/.test(l)) }); await p.close(); post({ done: true, problems });
  } catch (err: any) { post({ log: "ERROR " + (err?.stack ?? err), done: true, problems }); }
};
