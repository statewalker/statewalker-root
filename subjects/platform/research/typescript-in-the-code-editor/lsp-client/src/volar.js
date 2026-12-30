import { restore } from "./hide.js";
import ts from "typescript";
import { create as tsPlugins } from "volar-service-typescript";
import { createConnection, AbstractMessageReader, AbstractMessageWriter } from "vscode-languageserver/browser";
import { createServerBase } from "@volar/language-server/lib/server.js";
import { createTypeScriptProject } from "@volar/language-server/lib/project/typescriptProject.js";
import { files, libs } from "./files.js";
restore();
class Reader extends AbstractMessageReader {
  constructor(ws) { super(); this.ws = ws; }
  listen(cb) { this.ws.addEventListener("message", (e) => cb(JSON.parse(e.data))); return { dispose() {} }; }
}
class Writer extends AbstractMessageWriter {
  constructor(ws) { super(); this.ws = ws; }
  async write(m) { this.ws.send(JSON.stringify(m)); }
  end() {}
}
const read = (p) => p.startsWith("/lib/") ? libs[p.slice(5)] : files[p];
const all = [...Object.keys(files), ...Object.keys(libs).map((l) => "/lib/" + l)];
const fs = {
  stat(u) {
    const t = read(u.path);
    if (t !== undefined) return { type: 1, ctime: 0, mtime: 0, size: t.length };
    if (all.some((f) => f.startsWith(u.path.replace(/\/$/, "") + "/"))) return { type: 2, ctime: 0, mtime: 0, size: 0 };
  },
  readFile: (u) => read(u.path),
  readDirectory(u) {
    const d = u.path.replace(/\/$/, "") + "/", r = new Map();
    for (const f of all) if (f.startsWith(d)) { const [n, ...rest] = f.slice(d.length).split("/"); r.set(n, rest.length ? 2 : 1); }
    return [...r];
  },
};
export function serve(ws) {
  const c = createConnection(new Reader(ws), new Writer(ws));
  const server = createServerBase(c, { timer: { setImmediate: (f, ...a) => setTimeout(f, 0, ...a) } });
  server.fileSystem.install("file", fs);
  c.onInitialize((p) => server.initialize(p, createTypeScriptProject(ts, undefined, () => ({ languagePlugins: [], setup({ project }) {
    project.typescript.languageServiceHost.getDefaultLibFileName = (o) => "/lib/" + ts.getDefaultLibFileName(o);
  } })), tsPlugins(ts)));
  c.onInitialized(server.initialized);
  c.onShutdown(server.shutdown);
  c.listen();
}
