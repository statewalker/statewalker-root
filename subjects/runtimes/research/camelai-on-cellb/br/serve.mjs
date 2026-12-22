// Static files, plus /__ext/artifacts -> camelAI's own local git server (a tab has none). serve.mjs <port>
import { createServer, request } from "node:http"; import { readFileSync, existsSync, statSync } from "node:fs";
const T = { html: "text/html", js: "text/javascript", json: "application/json", wasm: "application/wasm" };
createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname);
  if (p.startsWith("/__ext/artifacts/")) { const u = request({ host: "127.0.0.1", port: 7001, path: q.url.slice(16), method: q.method, headers: { ...q.headers, host: "127.0.0.1:7001" } }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); }); u.on("error", () => { r.statusCode = 502; r.end(); }); return q.pipe(u); }
  const f = p === "/__cellb/" || p === "/" ? "web/index.html" : p === "/sw.js" ? "web/sw.js" : p.startsWith("/__cellb/") ? "web/" + p.slice(9) : "";
  if (!f || !existsSync(f) || statSync(f).isDirectory()) { r.statusCode = 404; return r.end("no " + p); } r.setHeader("content-type", T[f.split(".").pop()] ?? "application/octet-stream"); r.end(readFileSync(f)); }).listen(+process.argv[2], "127.0.0.1");
