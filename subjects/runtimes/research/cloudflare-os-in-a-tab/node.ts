// The checks on CellB in Node. node --experimental-async-context-frame tab/node.ts <stock|merged|separate|fragments>
import { rmSync, mkdirSync, cpSync, readFileSync, writeFileSync, readdirSync, copyFileSync } from "node:fs"; import { WebSocket } from "ws";
import { loadProject, createFragmentHost } from "@statewalker/cellb/node"; import { serveNode } from "../src/serve-node.ts"; import { fakeModel } from "../src/fake-model.ts"; import { runChecks } from "./checks.ts";
const mode = process.argv[2]; const model = await fakeModel(); const W = `.work/node-${mode}`; rmSync(W, { recursive: true, force: true }); mkdirSync(W + "/data", { recursive: true });
for (const l of ["log", "warn", "error"] as const) { const r = console[l].bind(console); console[l] = (...a: any[]) => { if (typeof a[0] === "object" && a[0]?.component) { if (l !== "log") r("  [" + l + "]", a[0].event, String(a[0].error ?? "").slice(0, 300)); } else r(...a); }; }
const gks = { context: ["index.js", "GATEKEEPER_CONTEXT", { sharingDomain: "dev" }], scheduler: ["worker.js", "GATEKEEPER_SCHEDULER", undefined] } as const;
const start = async (): Promise<{ fetch(r: Request): Promise<Response>; close(): Promise<void> }> => {
  if (mode === "stock" || mode === "merged") { const p = await loadProject(mode === "stock" ? ".work/cellb/project" : ".work/merged", { data: W + "/data" }); console.log("unsupported:", p.unsupported.join("; ")); return p; }
  cpSync(".work/cellb/project", W + "/backend", { recursive: true }); const c = JSON.parse(readFileSync(W + "/backend/wrangler.json", "utf8"));
  const id = (g: string) => (mode === "fragments" ? `org.example.${g}` : `gatekeeper-${g}`);
  c.services = Object.entries(gks).map(([g, [, binding, props]]) => ({ binding, service: id(g), entrypoint: "GatekeeperVendor", props })); writeFileSync(W + "/backend/wrangler.json", JSON.stringify(c));
  const strip = (s: string) => new Function(`return (${s.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n")})`)();
  for (const [g, [main]] of Object.entries(gks)) { mkdirSync(`${W}/${g}`, { recursive: true }); for (const f of readdirSync(`.work/gk-${g}`)) if (!/\.map$|README/.test(f)) copyFileSync(`.work/gk-${g}/${f}`, `${W}/${g}/${f}`);
    const k = strip(readFileSync(`${process.env.CLOUDFLARE_OS_DIR}/packages/gatekeeper-${g}/wrangler.jsonc`, "utf8")); delete k.build; k.main = main; k.compatibility_flags = [...new Set([...k.compatibility_flags, "nodejs_compat"])]; writeFileSync(`${W}/${g}/wrangler.json`, JSON.stringify(k)); }
  if (mode === "fragments") { const h = createFragmentHost({ data: W + "/data", ingress: "org.example.os" } as any); for (const g of Object.keys(gks)) await h.add(id(g), `${W}/${g}`); console.log("unsupported:", (await h.add("org.example.os", W + "/backend")).unsupported.join("; ")); return h as any; }
  const loaded: Record<string, any> = {}; for (const g of Object.keys(gks)) loaded[id(g)] = await loadProject(`${W}/${g}`, { data: `${W}/data/${g}` });
  const p = await loadProject(W + "/backend", { data: W + "/data/backend", services: (s: string) => ({ kind: "runtime", runtime: loaded[s].runtime }) } as any); console.log("unsupported:", p.unsupported.join("; "));
  return { fetch: (r) => p.fetch(r), close: async () => { await p.close(); for (const l of Object.values(loaded)) await l.close(); } };
};
let p = await start(); let h = (r: Request) => p.fetch(r); const s = await serveNode((r) => h(r)); const log = (x: string) => console.log("  " + x);
const o = { modelUrl: model.url, log, socket: () => new WebSocket(s.url.replace("http", "ws") + "/api", { origin: s.url }) as any };
setTimeout(() => { console.log("TIMEOUT"); process.exit(1); }, 100000).unref();
const st = await runChecks({ ...o, gatekeepers: mode === "stock" ? undefined : ["context", "scheduler"] }); await p.close(); p = await start(); if (st) await runChecks({ ...o, resume: st }); process.exit(0);
