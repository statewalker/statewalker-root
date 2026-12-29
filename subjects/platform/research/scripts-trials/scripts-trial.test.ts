// THROWAWAY trial of statewalker/statewalker-root#1146. HOST=workerd|cellb|browser|cloudflare
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { FACET_SPECIFIER } from "@statewalker/core.host.workerd";
import * as esbuild from "esbuild-wasm";
import { test } from "vitest";
// @ts-ignore
import { guard } from "./guard.mjs";
import { runOnHost } from "../src/hosts/index.js";
import { appBuilder, buildFragmentArchive, buildSharedModules } from "../src/index.js";
import { catalog, Do, ID, supervisorApp } from "./fixtures/scripts-app/catalog.js";
import { runOnWorkerTab } from "./worker-tab.js";
const root = new URL("./fixtures/scripts-app/", import.meta.url).pathname;
const app: any = { root, name: "scripts-app", catalog, ...appBuilder({ root, catalog, fragmentFolder: () => `${root}counter/src` }) };
const host = (process.env.HOST ?? "cellb") as any;
const OK = `export default async (input, { sql, log }) => {
  await sql("create table if not exists rows (name text)");
  await sql("insert into rows values (?)", input.name);
  await log("stored " + input.name);
  const net = await fetch("https://example.com/").then(() => "reached", () => "refused");
  return { rows: await sql("select name from rows"), net };
}`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const upTo = (p: Promise<any>, ms: number) => Promise.race([p.catch((e) => `threw ${String(e).slice(0, 160)}`), wait(ms).then(() => `no answer in ${ms} ms`)]);
test("trial", async () => {
  const RT = "alice/scripts";
  const { manifest, dir } = await buildFragmentArchive(join(root, "counter"), { shared: ["@statewalker/core.sdk", "@statewalker/core.sdk/schema"] });
  const files: any = {};
  for (const half of Object.values(manifest.halves) as any[]) files[half.file] = readFileSync(join(dir, half.file), "utf8");
  const shared = await buildSharedModules([FACET_SPECIFIER, ...(manifest.halves.server?.imports ?? [])], { from: root });
  mkdirSync(join(root, "workerd"), { recursive: true });
  writeFileSync(join(root, "workerd", "shared-modules.json"), JSON.stringify(shared));
  const say = (l: string, v: unknown) => appendFileSync(`/tmp/trial-${host}.log`, `[${host}] ${l}: ${JSON.stringify(v)?.slice(0, 1500)}\n`);
  await (host === "browser" ? runOnWorkerTab : (a: any, s: any) => runOnHost(a, host, s))(app, async (run: any) => {
    const api = (m: string, ...a: unknown[]) => run.api("runtime", RT, m, ...a);
    const go = (key: string, op: string, ...args: unknown[]) => api("run", Do.id, { key, op, args });
    await api("create", { id: RT, owner: "alice", application: supervisorApp.id });
    if (host !== "cloudflare") await api("uploadArchive", { manifest, files });
    say("install", (await upTo(api("install", ID), 20000)) ?? "ok");
    say("first run", await upTo(go("control", "run", "v1", OK, { name: "Ada" }, 5000), 20000));
    say("second run", await upTo(go("control", "run", "v1", OK, { name: "Bob" }, 5000), 20000));
    if (process.env.PART === "blob") {
      const code = `export default async (i, { putBlob, getBlob }) => { const b = new Uint8Array(1e6).map((_, n) => n * 7); await putBlob("a", b); const r = await getBlob("a"); return [r instanceof Uint8Array, r.length, r.every((x, n) => x === b[n]), await getBlob("none")]; }`;
      say("a blob of 1 MB there and back", await upTo(go("control", "run", "b", code, {}, 5000), 9000));
      return;
    }
    if (process.env.PART === "reach") {
      const probe = `export default async () => { const o = {}; const t = async (n, f) => { try { o[n] = await f(); } catch (e) { o[n] = "refused: " + String(e).slice(0, 60); } };
        await t("fetch", async () => (await fetch("https://example.com/")).status);
        await t("files of the origin", async () => { const d = await navigator.storage.getDirectory(); const n = []; for await (const k of d.keys()) n.push(k); return n; });
        await t("XMLHttpRequest", () => typeof XMLHttpRequest); await t("indexedDB", () => typeof indexedDB); await t("Worker", () => typeof Worker); await t("importScripts/self", () => typeof self);
        await t("node fs", async () => (await import("node:fs")).readdirSync("/").length); await t("process.env", () => Object.keys(process.env).length);
        await t("same realm as the host", () => { globalThis.__mark = (globalThis.__mark ?? 0) + 1; return [typeof globalThis.__cellsGlobals, Object.keys(globalThis).length]; });
        return o; }`;
      say("reach", (await upTo(go("control", "run", "p", probe, {}, 5000), 9000)));
      return;
    }
    if (process.env.PART === "guard") {
      const loop = guard("export default () => { while (true) {} }");
      const rec = guard("const f = function () { for (;;) ; }; export default () => f()");
      const sum = "export default () => { let s = 0; for (let i = 0; i < 1e8; i++) s = (s + i * 7) % 1000003; return s; }";
      const sumG = guard(sum);
      say("guarded loop", await upTo(go("control", "run", "g1", loop, {}, 5000), 15000));
      say("guarded for(;;)", await upTo(go("control", "run", "g2", rec, {}, 5000), 15000));
      say("run after", await upTo(go("control", "run", "v1", OK, { name: "Di" }, 5000), 8000));
      for (const [n, c] of [["plain", sum], ["guarded", sumG]] as const) { const t = Date.now(); const r = await upTo(go("control", "run", n, c, {}, 5000), 15000); say("1e8 turns " + n, [r.answer ?? r, Date.now() - t]); }
      say("a regular expression without end", await upTo(go("control", "run", "re", guard("export default () => /^(a+)+$/.test('a'.repeat(40) + 'b')"), {}, 1500), 8000));
      return;
    }
    if (process.env.PART === "time") {
      const req = createRequire(import.meta.url);
      await esbuild.build({ stdin: { contents: "1" }, write: false }).catch(() => {});
      const bundle = async (n: number) => (await esbuild.build({ stdin: { contents: `import { z } from "zod";\nexport default async (i: { name: string }) => z.object({ name: z.string() }).parse(i).name + ${n};`, loader: "ts", resolveDir: process.env.ZOD! /* a folder with zod installed */ }, bundle: true, write: false, format: "esm" })).outputFiles![0]!.text;
      void req;
      for (let i = 0; i < 6; i++) {
        const t0 = performance.now(); const code = await bundle(i); const t1 = performance.now();
        const r = await go("control", "run", `t${i}`, code, { name: "n" }, 5000); const t2 = performance.now();
        const r2 = await go("control", "run", `t${i}`, code, { name: "n" }, 5000); const t3 = performance.now();
        say(`save ${i}`, { buildMs: Math.round(t1 - t0), firstRunMs: Math.round(t2 - t1), warmMs: Math.round(t3 - t2), kb: code.length >> 10, r: r.answer ?? r, r2: r2.answer ?? r2 });
      }
      return;
    }
    await run.restart();
    say("rows after restart", await upTo(go("data", "sql", "select name from rows", []), 20000));
    say("never answers", await upTo(go("control", "run", "never", "export default () => new Promise(() => {})", {}, 1500), 8000));
    say("run after never", await upTo(go("control", "run", "v1", OK, { name: "Cy" }, 5000), 8000));
    const t0 = Date.now();
    const loop = go("control", "run", "loop", "export default () => { while (true) {} }", {}, 1500);
    await wait(300);
    const p = Date.now();
    say("another instance while it loops", [await upTo(go("other", "ping"), 6000), Date.now() - p]);
    say("the loop", [await upTo(loop, 8000), Date.now() - t0]);
    say("run after the loop", await upTo(go("control", "run", "v1", OK, { name: "Di" }, 5000), 8000));
    say("the same version again", await upTo(go("control", "run", "loop", "export default () => 'loaded anew'", {}, 1500), 8000));
    if (process.env.PART !== "memory") return;
    say("memory without end", await upTo(go("control", "run", "mem", "export default async () => { const a = []; while (true) { a.push(new Array(1e6).fill(Math.random())); await new Promise((r) => setTimeout(r)); } }", {}, 20000), 30000));
    say("run after memory", await upTo(go("control", "run", "v1", OK, { name: "Ed" }, 5000), 8000));
  });
}, 170_000);
