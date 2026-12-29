// A thin LSP adapter over TypeScript's own LanguageService: what the fragment would add over its service.
import { restore } from "./hide.js";
import ts from "typescript";
import { files, libs } from "./files.js";
restore();
const path = (u) => new URL(u).pathname;
export function serve(ws) {
  const docs = new Map(); let version = 0;
  const get = (p) => docs.get(p)?.text ?? (p.startsWith("/lib/") ? libs[p.slice(5)] : files[p]);
  const options = ts.parseJsonConfigFileContent(JSON.parse(files["/w/tsconfig.json"]), { fileExists: () => false, readFile: () => undefined, readDirectory: () => [], useCaseSensitiveFileNames: true }, "/w").options;
  const ls = ts.createLanguageService({
    getCompilationSettings: () => options, getCurrentDirectory: () => "/w", getProjectVersion: () => String(version),
    getScriptFileNames: () => [...new Set([...Object.keys(files).filter((f) => f.endsWith(".ts")), ...docs.keys()])],
    getScriptVersion: (p) => String(docs.get(p)?.version ?? 0),
    getScriptSnapshot: (p) => { const t = get(p); return t === undefined ? undefined : ts.ScriptSnapshot.fromString(t); },
    getDefaultLibFileName: (o) => "/lib/" + ts.getDefaultLibFileName(o),
    fileExists: (p) => get(p) !== undefined, readFile: get,
  });
  const starts = (t) => ts.computeLineStarts(t);
  const off = (t, p) => starts(t)[p.line] + p.character;
  const pos = (t, o) => { const c = ts.computeLineAndCharacterOfPosition(starts(t), o); return { line: c.line, character: c.character }; };
  const range = (t, s) => ({ start: pos(t, s.start), end: pos(t, s.start + s.length) });
  const send = (m) => ws.send(JSON.stringify({ jsonrpc: "2.0", ...m }));
  const check = (p, uri) => { const t = get(p);
    send({ method: "textDocument/publishDiagnostics", params: { uri, version: docs.get(p).version, diagnostics: [...ls.getSyntacticDiagnostics(p), ...ls.getSemanticDiagnostics(p)].map((d) => ({ range: range(t, d), severity: 1, code: d.code, source: "ts", message: ts.flattenDiagnosticMessageText(d.messageText, "\n") })) } }); };
  const answer = {
    initialize: () => ({ capabilities: { textDocumentSync: 2, completionProvider: { triggerCharacters: ["."] }, hoverProvider: true, definitionProvider: true } }),
    "textDocument/completion": ({ textDocument, position }) => { const p = path(textDocument.uri);
      return { isIncomplete: false, items: (ls.getCompletionsAtPosition(p, off(get(p), position), {})?.entries ?? []).map((e) => ({ label: e.name, sortText: e.sortText })) }; },
    "textDocument/hover": ({ textDocument, position }) => { const p = path(textDocument.uri), q = ls.getQuickInfoAtPosition(p, off(get(p), position));
      return q ? { contents: { kind: "markdown", value: "```ts\n" + ts.displayPartsToString(q.displayParts) + "\n```\n" + ts.displayPartsToString(q.documentation) } } : null; },
    "textDocument/definition": ({ textDocument, position }) => { const p = path(textDocument.uri);
      return (ls.getDefinitionAtPosition(p, off(get(p), position)) ?? []).map((d) => ({ uri: "file://" + d.fileName, range: range(get(d.fileName), d.textSpan) })); },
    "textDocument/didOpen": ({ textDocument: d }) => { docs.set(path(d.uri), { text: d.text, version: d.version }); version++; setTimeout(() => check(path(d.uri), d.uri)); },
    "textDocument/didChange": ({ textDocument: d, contentChanges }) => { const p = path(d.uri); let t = get(p);
      for (const c of contentChanges) t = c.range ? t.slice(0, off(t, c.range.start)) + c.text + t.slice(off(t, c.range.end)) : c.text;
      docs.set(p, { text: t, version: d.version }); version++; setTimeout(() => check(p, d.uri)); },
  };
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data);
    try { const result = answer[m.method]?.(m.params); if (m.id !== undefined) send({ id: m.id, result: result ?? null }); }
    catch (x) { if (m.id !== undefined) send({ id: m.id, error: { code: -32603, message: String(x?.stack ?? x) } }); } });
}
