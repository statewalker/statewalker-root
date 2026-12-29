import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
import { WebSocketServer } from "ws";
const { chromium } = createRequire(import.meta.url)("playwright");
const [host, kind] = process.argv.slice(2);
const type = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".wasm": "application/wasm" };
const srv = http.createServer((q, r) => { const p = new URL(q.url, "http://x").pathname; if (p === "/") return r.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><script type="module" src="/out/page.js"></script>');
  const f = path.join(process.cwd(), p); if (!f.startsWith(process.cwd()) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end(); r.writeHead(200, { "content-type": type[path.extname(f)] ?? "application/octet-stream" }).end(fs.readFileSync(f)); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const port = srv.address().port;
let ws = "", stop = async () => {};
if (host === "node") { const { loadProject } = await import("@statewalker/cellb/node");
  const p = await loadProject(`proj/${kind}`); ws = `ws://127.0.0.1:${port}/lsp`; stop = () => p.close();
  console.log("unsupported", p.unsupported, "warnings", p.warnings);
  const wss = new WebSocketServer({ server: srv });
  wss.on("connection", async (s) => { const early = []; let far; s.on("message", (m) => far ? far.send(String(m)) : early.push(String(m)));
    const r = await p.fetch(new Request("http://x/", { headers: { Upgrade: "websocket" } })); const w = r.webSocket; if (!w) return console.log("no socket", r.status, await r.text()); w.accept(); w.addEventListener("message", (e) => s.send(e.data)); far = w; early.forEach((m) => w.send(m)); });
}
if (host === "workerd") { const { spawn } = await import("node:child_process"); const bin = createRequire(import.meta.url)("workerd").default;
  const c = spawn(bin, ["serve", `proj/${kind}/w.capnp`, "--control-fd=3"], { stdio: ["ignore", "inherit", "inherit", "pipe"] }); stop = async () => c.kill();
  const p = await new Promise((ok) => { let t = ""; c.stdio[3].on("data", (d) => { t += d; const m = /"port":(\d+)/.exec(t); if (m) ok(m[1]); }); c.on("exit", () => ok(0)); });
  globalThis.rss = () => /VmHWM:\s+(\d+)/.exec(fs.readFileSync(`/proc/${c.pid}/status`, "utf8"))[1] / 1024 | 0; ws = `ws://127.0.0.1:${p}/`; }
const b = await chromium.launch(); const page = await b.newPage(); page.on("console", (m) => console.log("page:", m.text().slice(0, 400))); page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 400)));
await page.goto(`http://127.0.0.1:${port}/?host=${host}&kind=${kind}&ws=${encodeURIComponent(ws)}`); await page.waitForFunction(() => window.run);
try { console.log(host, kind, JSON.stringify(await page.evaluate(() => window.run()), null, 1)); } catch (e) { console.log(host, kind, "FAILED", String(e).slice(0, 600)); }
if (globalThis.rss) console.log("peak MB", rss());
if (process.argv[4]) await page.screenshot({ path: process.argv[4] });
await b.close(); await stop(); srv.closeAllConnections(); srv.close(); process.exit(0);
