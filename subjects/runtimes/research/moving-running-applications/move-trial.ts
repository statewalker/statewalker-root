// TRIAL: a running notes application moves tab -> live server (CellB or workerd) -> another tab.
import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { catalogWorkflows } from "@statewalker/core.host.workerd";
import { type Api, cellbProject, cellbServerScript, devLogin, freePort, launchChromium, servePage, viaFetch } from "@statewalker/devkit.app.node/hosts";
import { AddNote, ListNotes } from "@statewalker/fragment.notes/api";
import { ID as EXPORT, ExportSlowly, ListExports } from "@statewalker/fragment.notes-export/api";
import { Search } from "@statewalker/fragment.search/api";
import { ReadFile, WriteFile } from "@statewalker/system.files/api";
import { GetJob } from "@statewalker/system.jobs/api";
import { catalog } from "../catalog.ts";
import { app } from "./build.ts";

type Json = any;
type Files = [string, Uint8Array][];
const target = process.argv[2] ?? "cellb"; // cellb | workerd
const A = "alice/notes";
const log = (...a: unknown[]) => console.log(...a);
const t = async <T>(label: string, f: () => Promise<T>) => { const s = performance.now(); const r = await f(); log(`   ${label}: ${Math.round(performance.now() - s)} ms`); return r; };

// ids as workerd derives them
const idOf = (cls: string, name: string, prefix = "notes-") => {
  const key = createHash("sha256").update(`${prefix}${cls}`).digest();
  const h = (d: Buffer | string) => createHmac("sha256", key).update(d).digest().subarray(0, 16);
  const first = h(name);
  return Buffer.concat([first, h(first)]).toString("hex");
};
/** The files of one application: its runtime, its fragments' instances, its Workflows' instances. */
const pick = (files: Files) => {
  const want = new Set([`notes-AppRuntimeDO/${idOf("AppRuntimeDO", A)}`, ...[...catalog.fragments.keys()].map((f) => `notes-FragmentDO/${idOf("FragmentDO", `${A}/${f}`)}`)]);
  return files.filter(([p]) => [...want].some((w) => p.startsWith(w)) || (/(^workflows\/|miniflare-workflows)/.test(p) && !p.endsWith("metadata.sqlite")));
};
const alarmsOf = (files: Files, picked: Files) => {
  const out: { ns: string; actor_id: string; row: Json }[] = [];
  for (const [p, bytes] of files) if (p.endsWith("metadata.sqlite")) {
    const f = `/tmp/trial/meta-${Math.random()}.sqlite`; writeFileSync(f, bytes);
    const db = new DatabaseSync(f);
    try { for (const row of db.prepare("SELECT CAST(scheduled_time AS TEXT) st, actor_id, actor_name FROM _cf_ALARM").all() as Json[]) if (picked.some(([q]) => q.includes(row.actor_id))) out.push({ ns: dirname(p), actor_id: row.actor_id, row }); } catch (e) { log("   (no alarms in", p, String(e), ")"); }
    db.close(); rmSync(f);
  }
  return out;
};
const readDir = (dir: string, prefix = ""): Files => readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? readDir(dir, `${prefix}${e.name}/`) : /\.(sqlite|facets)$/.test(e.name) ? [[`${prefix}${e.name}`, new Uint8Array(readFileSync(join(dir, prefix, e.name)))] as [string, Uint8Array]] : []);

await app.buildWeb(); await app.buildWorkerd({ devLogin: true });
const pagePort = await freePort();
const page$ = await servePage(app, pagePort);
const browser = await launchChromium();
const openTab = async (cells?: Files) => {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { const W = Worker; (window as Json).Worker = class extends W { constructor(u: string, o: Json) { super(u, o); (window as Json).__w = this; } }; });
  page.on("pageerror", (e) => log("page error:", e.message));
  page.on("console", (m) => { if (m.type() === "error") log("console:", m.text().slice(0, 300)); });
  if (cells) {
    await page.goto(`http://127.0.0.1:${pagePort}/styles.css`);
    await page.evaluate(async (c) => { const d = await navigator.storage.getDirectory(); const w = await (await d.getFileHandle("move-in.json", { create: true })).createWritable(); await w.write(c); await w.close(); }, JSON.stringify(cells.map(([n, b]) => [n, Buffer.from(b).toString("base64")])));
  }
  await page.goto(`http://127.0.0.1:${pagePort}/?host=browser&debug=1&boot=none`);
  await page.evaluate(() => (window as Json).pm.booted);
  const api: Api = (...a) => page.evaluate((a) => (window as Json).pm.call(...a), a as Json);
  return { page, api };
};
const runner = (api: Api, rt = A) => (c: { id: string }, args: object = {}) => api("runtime", rt, "run", c.id, args) as Promise<Json>;
const jobOf = async (run: ReturnType<typeof runner>, id: string) => { const j = await run(GetJob, { job: id }); return { status: j.status, done: j.progress?.done, log: j.log.map((l: Json) => l.text) }; };

// --- 1. work in the tab
log("1. in the tab");
const one = await openTab();
await one.api("runtime", A, "create", { id: A, owner: "alice", application: "org.statewalker.app.notes" });
await one.api("runtime", A, "install", EXPORT);
let run = runner(one.api);
for (let i = 1; i <= 6; i++) await run(AddNote, { text: `note ${i} from the tab` });
await run(WriteFile, { uri: "resource://notes/trip.md", text: "# Trip\n\nThe zeppelin leaves at noon.\n" });
const found = async (r: typeof run, query: string) => { for (let i = 0; i < 60; i++) { const x = JSON.stringify(await r(Search, { query })); if (x.includes("trip.md")) return true; await new Promise((s) => setTimeout(s, 250)); } return false; };
log("   search in the tab finds trip.md:", await found(run, "zeppelin"));
const { job } = await run(ExportSlowly, { batch: 1, delay_ms: Number(process.env.DELAY ?? 3000) });
while (((await jobOf(run, job)).done ?? 0) < 2) await new Promise((r) => setTimeout(r, 100));
log("   job in the tab:", JSON.stringify(await jobOf(run, job)));
const out = await t("move out (stop, read, over the wire)", () => one.page.evaluate(async () => { const w = (window as Json).__w; return new Promise<Json>((r) => { w.addEventListener("message", async (e: Json) => { if (e.data.id === "m") r(JSON.parse(await new Response(e.data.body).text())); }); w.postMessage({ id: "m", path: "/__move/export", method: "POST" }); }); }));
const files: Files = out.files.map(([n, b]: [string, string]) => [n, new Uint8Array(Buffer.from(b, "base64"))]);
log(`   ${files.length} files, ${Math.round(files.reduce((n, [, b]) => n + b.length, 0) / 1024)} KB, read in ${Math.round(out.ms)} ms`);
await run(ListNotes).then(() => log("   !! the tab still answers"), (e) => log("   the tab refuses:", String(e.message).split("\n")[0].slice(0, 140)));
await one.page.close();
const mine = pick(files); const alarms = alarmsOf(files, mine);
// the devkit's workerd keeps the Workflows' instances under another unique key: other folder, other ids
if (target === "workerd") for (const a of alarms) if (a.ns.startsWith("notes-miniflare-")) {
  const ns = a.ns.slice(6); const id = idOf(ns, a.row.actor_name, "");
  for (const f of mine) if (f[0].includes(a.actor_id)) f[0] = `workflows/${ns}/${id}.sqlite`;
  a.ns = `workflows/${ns}`; a.actor_id = id; log("   workflow instance", a.row.actor_name, "renamed");
}
log(`   alice/notes: ${mine.length} files, ${Math.round(mine.reduce((n, [, b]) => n + b.length, 0) / 1024)} KB, alarms: ${JSON.stringify(alarms.map((a) => [a.ns, (Number(BigInt(a.row.st) / 1000000n) - Date.now())]))}`);

// --- 2. a server that already serves others, and is not restarted
log(`2. on ${target}, already running with bob's notes`);
const data = `/tmp/trial/${target}`; const wfDir = (p: string) => p; rmSync(data, { recursive: true, force: true }); mkdirSync(data, { recursive: true });
const port = await freePort();
let proc: ChildProcess;
if (target === "cellb") proc = spawn(process.execPath, [cellbServerScript(), cellbProject(app.root, "/tmp/trial/project", { DEBUG_API: "1" }, catalog), data, String(port)], { stdio: ["ignore", "inherit", "inherit"], detached: true });
else {
  const { workerdServer } = (await import("@statewalker/devkit.app.node/hosts")) as Json;
  const { authVars } = (await import("@statewalker/devkit.app.node/hosts")) as Json;
  const { command, args } = workerdServer(app, port, data, { DEBUG_API: "1", ...authVars() });
  proc = spawn(command, args, { stdio: ["ignore", "inherit", "inherit"], detached: true });
}
const fetcher = (req: Request) => fetch(req.url.replace("http://local", `http://127.0.0.1:${port}`), req);
for (let i = 0; i < 200; i++) { if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) break; await new Promise((r) => setTimeout(r, 100)); }
const sapi = viaFetch(fetcher, devLogin(fetcher));
await sapi("runtime", "bob/notes", "create", { id: "bob/notes", owner: "bob", application: "org.statewalker.app.notes" });
await runner(sapi, "bob/notes")(AddNote, { text: "bob's" });
log("   layout:", readdirSync(data).join(" "));
await t("move in (files and alarms, the server running)", async () => {
  for (const [p, b] of mine) { mkdirSync(dirname(join(data, p)), { recursive: true }); assert(!existsSync(join(data, p)), p); writeFileSync(join(data, p), b); }
  for (const a of alarms) { const db = new DatabaseSync(join(data, a.ns, "metadata.sqlite"));  db.exec(`CREATE TABLE IF NOT EXISTS _cf_ALARM (actor_id TEXT PRIMARY KEY, scheduled_time INTEGER, actor_name TEXT) WITHOUT ROWID`); db.prepare("INSERT OR REPLACE INTO _cf_ALARM (actor_id, scheduled_time, actor_name) VALUES (?, ?, ?)").run(a.actor_id, BigInt(a.row.st), a.row.actor_name); db.close(); }
});
run = runner(sapi);
const wait = Number(process.env.WAIT ?? 20000);
log(`   nobody calls it for ${wait} ms`); await new Promise((r) => setTimeout(r, wait));
await t("first call", async () => log("   notes:", (await run(ListNotes)).notes.length));
log("   job, read once:", JSON.stringify(await jobOf(run, job)));
for (let i = 0; i < 100 && (await jobOf(run, job)).status !== "complete"; i++) await new Promise((r) => setTimeout(r, 200));
log("   job:", JSON.stringify(await jobOf(run, job)));
log("   exports kept:", (await run(ListExports)).exports.map((e: Json) => e.notes.length));
log("   file:", JSON.stringify((await run(ReadFile, { uri: "resource://notes/trip.md" })).text), " search:", await found(run, "zeppelin"));
await run(AddNote, { text: "written on the server" });
log("   bob:", (await runner(sapi, "bob/notes")(ListNotes)).notes.length, "note");

// --- 3. back, into another browser
log("3. back into another browser");
await t("server stops", async () => { process.kill(-(proc.pid as number), "SIGTERM"); await new Promise((r) => proc.once("exit", r)); });
for (;;) { try { process.kill(-(proc.pid as number), 0); await new Promise((r) => setTimeout(r, 50)); } catch { break; } }
const wal = readdirSync(join(data, "notes-FragmentDO")).filter((f) => f.endsWith("-wal") && statSync(join(data, "notes-FragmentDO", f)).size);
log("   write-ahead logs left behind:", wal.length);
if (wal.length) for (const f of wal) { const db = new DatabaseSync(join(data, "notes-FragmentDO", f.slice(0, -4))); db.exec("PRAGMA wal_checkpoint(TRUNCATE)"); db.close(); }
for (const ns of ["notes-AppRuntimeDO"]) for (const f of readdirSync(join(data, ns)).filter((f) => f.endsWith("-wal"))) { const db = new DatabaseSync(join(data, ns, f.slice(0, -4))); db.exec("PRAGMA wal_checkpoint(TRUNCATE)"); db.close(); }
const back = pick(readDir(data));
if (target === "workerd") for (const a of alarms) for (const f of back) if (f[0].includes(a.actor_id)) f[0] = `notes-${a.ns.slice(10)}/${idOf(a.ns.slice(10), a.row.actor_name)}.sqlite`;
const two = await t("tab opens on the moved cells", () => openTab(back));
run = runner(two.api);
const notes = (await run(ListNotes)).notes.map((n: Json) => n.text);
log("   notes:", notes);
log("   job:", JSON.stringify(await jobOf(run, job)), " search:", await found(run, "zeppelin"));
await run(AddNote, { text: "again in a tab" });
log("   notes after one more:", (await run(ListNotes)).notes.length);
await browser.close(); page$.close(); process.exit(0);
