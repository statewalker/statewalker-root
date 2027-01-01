import { createServer } from "node:http"; import { Readable } from "node:stream"; import { mkdirSync } from "node:fs";
import * as N from "@statewalker/cellb/node"; import { NodeFilesApi } from "@statewalker/webrun-files-node";
mkdirSync("data-cellb/cells", { recursive: true });
const { runtime, unsupported } = await N.loadNodeProject(process.cwd(), { openSql: N.nodeSqliteOpener("data-cellb/cells"), files: new NodeFilesApi({ rootDir: "data-cellb/files" }) });
console.log("unsupported", unsupported);
createServer(async (q, s) => { try { const r = await runtime.fetch(new Request("http://localhost" + q.url, { method: q.method, headers: q.headers, ...(q.method === "POST" ? { body: Readable.toWeb(q), duplex: "half" } : {}) })); s.writeHead(r.status, Object.fromEntries(r.headers)); if (r.body) Readable.fromWeb(r.body).pipe(s); else s.end(); } catch (e) { s.writeHead(500).end(String(e.stack)); } }).listen(8802, "127.0.0.1");
