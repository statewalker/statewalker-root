// TypeScript 7.1's language server from its WASM package, under Node's WASI: one completion asked
// over the language server protocol. Usage: node wasm-lsp.mjs
import { WASI } from "node:wasi";
import fs from "node:fs";
import { spawn } from "node:child_process";
if (process.argv[2] === "child") {
  const wasi = new WASI({
    version: "preview1",
    args: ["tsc", "--lsp", "--stdio"],
    env: {},
    preopens: { "/": "project" },
    returnOnExit: true,
  });
  const t = performance.now();
  const m = await WebAssembly.compile(
    fs.readFileSync("node_modules/@typescript/typescript-wasip1-wasm/lib/tsc.wasm"),
  );
  const i = await WebAssembly.instantiate(m, wasi.getImportObject());
  console.error("instantiated", (performance.now() - t) | 0, "ms");
  process.on("exit", () => {});
  setInterval(() => 0, 1e3);
  wasi.start(i);
  console.error("exit; memory MB", (i.exports.memory.buffer.byteLength / 1e6) | 0);
  process.exit();
}
fs.mkdirSync("project", { recursive: true });
const text = "const c = [1];\nc.";
fs.writeFileSync("project/main.ts", text);
fs.writeFileSync("project/tsconfig.json", '{"compilerOptions":{"strict":true}}');
const p = spawn(process.execPath, ["--no-warnings", "wasm-lsp.mjs", "child"], {
  stdio: ["pipe", "pipe", "inherit"],
});
let b = Buffer.alloc(0);
const w = new Map();
p.stdout.on("data", (d) => {
  b = Buffer.concat([b, d]);
  for (;;) {
    const h = b.indexOf("\r\n\r\n");
    if (h < 0) return;
    const n = +/Content-Length: (\d+)/.exec(b.subarray(0, h))[1];
    if (b.length < h + 4 + n) return;
    const m = JSON.parse(b.subarray(h + 4, h + 4 + n));
    b = b.subarray(h + 4 + n);
    if (m.method && m.id !== undefined)
      send({
        id: m.id,
        result: m.method === "workspace/configuration" ? m.params.items.map(() => null) : null,
      });
    else if (w.has(m.id)) w.get(m.id)(m);
  }
});
const send = (o) => {
  const s = JSON.stringify({ jsonrpc: "2.0", ...o });
  p.stdin.write(`Content-Length: ${Buffer.byteLength(s)}\r\n\r\n${s}`);
};
let id = 0;
const req = (method, params) =>
  new Promise((r) => {
    w.set(++id, r);
    send({ id, method, params });
  });
setTimeout(() => {
  console.log("timeout");
  p.kill();
  process.exit(1);
}, 45000);
const t0 = performance.now();
const init = await req("initialize", { processId: null, rootUri: "file:///", capabilities: {} });
console.log(
  "init ms",
  (performance.now() - t0) | 0,
  Object.keys(init.result?.capabilities ?? init).join(" "),
);
send({ method: "initialized", params: {} });
const uri = "file:///main.ts";
send({
  method: "textDocument/didOpen",
  params: { textDocument: { uri, languageId: "typescript", version: 1, text } },
});
for (let k = 0; k < 2; k++) {
  const t = performance.now();
  const c = await req("textDocument/completion", {
    textDocument: { uri },
    position: { line: 1, character: 2 },
  });
  const l = c.result?.items ?? c.result ?? [];
  console.log(
    "completion ms",
    (performance.now() - t) | 0,
    l.length,
    l.some?.((x) => x.label === "map"),
    c.error,
  );
}
console.log(
  "rss MB",
  (+fs.readFileSync(`/proc/${p.pid}/status`, "utf8").match(/VmRSS:\s+(\d+)/)[1] / 1e3) | 0,
);
p.kill();
process.exit();
