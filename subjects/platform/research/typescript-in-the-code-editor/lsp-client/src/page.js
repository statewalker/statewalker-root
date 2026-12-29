import { EditorView, basicSetup } from "codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { LSPClient, languageServerExtensions } from "@codemirror/lsp-client";
import { startCompletion, currentCompletions } from "@codemirror/autocomplete";
import { forEachDiagnostic } from "@codemirror/lint";
import { LSPPlugin } from "@codemirror/lsp-client";
const q = new URLSearchParams(location.search), host = q.get("host"), kind = q.get("kind");
const until = async (f, ms = 12000) => { const s = performance.now(); for (;;) { const v = await f(); if (v) return v; if (performance.now() - s > ms) throw new Error("timeout: " + f); await new Promise((r) => setTimeout(r, 5)); } };
let bytes = 0; const seen = new Set();
const spy = (h) => (e) => { bytes += e.data.length; h(e.data); };
async function transport() {
  const handlers = new Map();
  if (host === "browser") {
    const w = new Worker(`/out/cellb-worker.js?kind=${kind}`, { type: "module" }); w.onerror = (e) => console.log("worker error", e.message);
    return { send: (m) => w.postMessage(m), subscribe(h) { const f = spy(h); handlers.set(h, f); w.addEventListener("message", f); }, unsubscribe(h) { w.removeEventListener("message", handlers.get(h)); } };
  }
  const ws = new WebSocket(q.get("ws")); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  return { send: (m) => ws.send(m), subscribe(h) { const f = spy(h); handlers.set(h, f); ws.addEventListener("message", f); }, unsubscribe(h) { ws.removeEventListener("message", handlers.get(h)); } };
}
window.run = async () => {
  const out = {}; const t0 = performance.now(); const lap = (n, s) => (out[n] = Math.round(performance.now() - s));
  const client = new LSPClient({ rootUri: "file:///w", timeout: 12000, extensions: languageServerExtensions() }).connect(await transport());
  await client.initializing; lap("initialize ms", t0);
  out.capabilities = Object.keys(client.serverCapabilities);
  const text = `import { add, type User } from "./util.ts";\nconst u: User = { name: "a", age: "b" };\nconst n = add(1, 2);\n`;
  const view = new EditorView({ doc: text, parent: document.body, extensions: [basicSetup, javascript({ typescript: true }), client.plugin("file:///w/main.ts", "typescript")] });
  window.view = view;
  const diags = () => { const r = []; forEachDiagnostic(view.state, (d) => r.push(d.message)); return r; };
  let s = performance.now(); await until(() => diags().length); lap("first diagnostics ms", s); out.diagnostics = diags();
  s = performance.now(); view.dispatch({ changes: { from: view.state.doc.length, insert: "u." }, selection: { anchor: view.state.doc.length + 2 }, userEvent: "input.type" });
  view.focus(); startCompletion(view);
  await until(() => currentCompletions(view.state).some((c) => c.label === "age" || c.label === ".age")); lap("completion ms", s); out.completions = currentCompletions(view.state).map((c) => c.label);
  const at = text.indexOf("add(1") + 1, plugin = LSPPlugin.get(view);
  s = performance.now(); const h = await client.request("textDocument/hover", { position: plugin.toPosition(at), textDocument: { uri: "file:///w/main.ts" } }); lap("hover ms", s); out.hover = JSON.stringify(h.contents);
  const d = await client.request("textDocument/definition", { position: plugin.toPosition(at), textDocument: { uri: "file:///w/main.ts" } }); out.definition = JSON.stringify(d).slice(0, 200);
  s = performance.now(); view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text.replace('"b"', "3") + "add(1, true);\n" }, userEvent: "input" });
  await until(() => diags().some((m) => /boolean/.test(m))); lap("diagnostics after an edit ms", s); out.diagnosticsAfter = diags();
  for (const [m, p] of [["textDocument/codeAction", { textDocument: { uri: "file:///w/main.ts" }, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } }, context: { diagnostics: [] } }]]) out[m] = await client.request(m, p).then((r) => "ok " + JSON.stringify(r)?.slice(0, 80), (e) => String(e).slice(0, 120));
  out["KB received"] = Math.round(bytes / 1024);
  return out;
};
