// web/: the tab's files. web/app = the backend; web/merged = the backend and two gatekeepers in one script.
import { build } from "esbuild"; import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, copyFileSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { join } from "node:path";
const P = ".work/cellb/project", M = ".work/merged"; rmSync(M, { recursive: true, force: true }); cpSync(P, M, { recursive: true });
for (const g of ["context", "scheduler"]) { mkdirSync(join(M, g)); for (const f of readdirSync(`.work/gk-${g}`)) if (!/\.map$|README/.test(f)) copyFileSync(`.work/gk-${g}/${f}`, join(M, g, f)); }
writeFileSync(join(M, "main.js"), `export * from "./server.js"; export { default } from "./server.js";
export { GatekeeperVendor as ContextVendor, ContextAccount, ContextVerifier, ContextGatekeeper, ContextCollectionDurableObject, UserLibraryDurableObject, LibraryRegistryDurableObject } from "./context/index.js";
export { GatekeeperVendor as SchedulerVendor, ScheduleAccount, ScheduleHookController, ScheduleVerifier, SchedulerGatekeeper, ScheduleDriver } from "./scheduler/worker.js";\n`);
const c = JSON.parse(readFileSync(join(M, "wrangler.json"), "utf8")); c.main = "main.js"; c.kv_namespaces.push({ binding: "CONTEXT_COLLECTIONS", preview_id: "ctx" });
c.migrations.push({ tag: "gk", new_sqlite_classes: ["ContextCollectionDurableObject", "UserLibraryDurableObject", "LibraryRegistryDurableObject", "ContextGatekeeper", "ScheduleDriver", "SchedulerGatekeeper"] });
c.services = [{ binding: "GATEKEEPER_CONTEXT", service: c.name, entrypoint: "ContextVendor", props: { sharingDomain: "dev" } }, { binding: "GATEKEEPER_SCHEDULER", service: c.name, entrypoint: "SchedulerVendor" }];
writeFileSync(join(M, "wrangler.json"), JSON.stringify(c, null, 1));
if (process.argv[2] === "shim") { rmSync(".work/app-shim", { recursive: true, force: true }); cpSync(P, ".work/app-shim", { recursive: true });
  for (const d of [".work/app-shim", M]) { const f = join(d, "server.js"); const t = readFileSync(f, "utf8"); if (!t.includes('from"node:zlib"')) throw new Error("no zlib import"); writeFileSync(f, t.replace('from"node:zlib"', 'from"./zlib-shim.js"')); copyFileSync("tab/zlib-shim.js", join(d, "zlib-shim.js")); } }
const A = process.argv[2] === "shim" ? ".work/app-shim" : P;
for (const [d, o] of [[A, "web/app"], [M, "web/merged"]]) { rmSync(o, { recursive: true, force: true }); execFileSync("npx", ["cellb", "build", d, "--out", o], { stdio: "inherit" }); }
const D = "node_modules/@statewalker/cellb/dist", S = "node_modules/@sqlite.org/sqlite-wasm/dist";
await build({ entryPoints: { host: "tab/host.ts", "shard-worker": "tab/shard-worker.ts", "isolate-worker": `${D}/isolate/isolate-worker.js`, "cellb-sw": "tab/sw.ts" }, bundle: true, format: "esm", outdir: "web", target: "es2022", loader: { ".wasm": "file" }, logLevel: "error", external: ["node:*"], define: { "process.env.NODE_ENV": '"production"' } });
copyFileSync(`${D}/page-websocket.global.js`, "web/page-websocket.global.js"); copyFileSync(`${S}/sqlite3.wasm`, "web/sqlite3.wasm"); writeFileSync("web/index.html", "<!doctype html><title>Host tab</title><script type=module src=/__cellb/host.js></script>");
