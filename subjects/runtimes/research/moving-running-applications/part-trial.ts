// TRIAL: one fragment of a running application lives on another host.
import { type ChildProcess, spawn } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { cellbProject, cellbServerScript, devLogin, freePort, viaFetch } from "@statewalker/devkit.app.node/hosts";
import { AddNote, ListNotes } from "@statewalker/fragment.notes/api";
import { Search } from "@statewalker/fragment.search/api";
import { WriteFile, ReadFile } from "@statewalker/system.files/api";
import { catalog } from "../catalog.ts";
import { app } from "./build.ts";
type Json = any; const A = "alice/notes"; const part = process.argv[2] ?? "org.statewalker.search"; const log = console.log;
await app.buildWorkerd({ devLogin: true });
const idOf = (cls: string, name: string) => { const key = createHash("sha256").update(`notes-${cls}`).digest(); const h = (d: Buffer | string) => createHmac("sha256", key).update(d).digest().subarray(0, 16); const f = h(name); return Buffer.concat([f, h(f)]).toString("hex"); };
const [pa, pb] = [await freePort(), await freePort()]; const at = (p: number) => `http://127.0.0.1:${p}`;
rmSync("/tmp/trial/part", { recursive: true, force: true });
const cross: string[] = [];
const host = async (n: string, port: number, places: object) => {
  const data = `/tmp/trial/part/${n}`; mkdirSync(data, { recursive: true });
  const p = spawn(process.execPath, [cellbServerScript(), cellbProject(app.root, `/tmp/trial/part/p-${n}`, { DEBUG_API: "1", PLACES: JSON.stringify(places) }, catalog), data, String(port)], { stdio: ["ignore", "pipe", "inherit"] });
  p.stdout.on("data", (d) => { for (const l of String(d).split("\n")) if (l.startsWith("CROSS")) cross.push(`${n}: ${l.slice(6)}`); });
  while (!(await fetch(at(port)).then(() => true, () => false))) await new Promise((r) => setTimeout(r, 50));
  return p;
};
const stop = (p: ChildProcess) => new Promise((r) => { p.once("exit", r); p.kill("SIGTERM"); });
const f = (port: number) => (req: Request) => fetch(req.url.replace("http://local", at(port)), req);
const client = () => { const api = viaFetch(f(pa), devLogin(f(pa))); return { api, run: (c: { id: string }, a: object = {}) => api("runtime", A, "run", c.id, a) as Promise<Json> }; };
const time = async (label: string, g: () => Promise<Json>) => { cross.length = 0; const s = performance.now(); const r = await g().catch((e) => `ERROR ${e.message}`); const ms = Math.round(performance.now() - s); await new Promise((r) => setTimeout(r, 400)); const n: Record<string, number> = {}; for (const c of cross) { const k = c.replace(/ \d+ms$/, ""); n[k] = (n[k] ?? 0) + 1; } log(`   ${label}: ${ms} ms, crossings ${JSON.stringify(n)}${typeof r === "string" ? ` ${r.slice(0, 160)}` : ""}`); return r; };
const work = async (run: ReturnType<typeof client>["run"], word: string) => {
  await time("write a file", () => run(WriteFile, { uri: `resource://notes/${word}.md`, text: `# ${word}\n\nabout ${word}\n` }));
  await time("read it", () => run(ReadFile, { uri: `resource://notes/${word}.md` }));
  await time("add a note", () => run(AddNote, { text: word }));
  await time("list notes", () => run(ListNotes));
  let hit = false; for (let i = 0; i < 40 && !hit; i++) { hit = JSON.stringify(await run(Search, { query: word }).catch((e: Error) => { return e.message; })).includes(`${word}.md`); if (!hit) await new Promise((r) => setTimeout(r, 250)); }
  log("   the search finds it:", hit); await time("search", () => run(Search, { query: word }));
};
log("all on host a"); let a = await host("a", pa, {}); let c = client();
await c.api("runtime", A, "create", { id: A, owner: "alice", application: "org.statewalker.app.notes" });
await work(c.run, "zeppelin"); await stop(a);
log(`${part} moves to host b`);
const file = `notes-FragmentDO/${idOf("FragmentDO", `${A}/${part}`)}.sqlite`;
mkdirSync("/tmp/trial/part/b/notes-FragmentDO", { recursive: true });
log("   its database exists:", existsSync(`/tmp/trial/part/a/${file}`)); renameSync(`/tmp/trial/part/a/${file}`, `/tmp/trial/part/b/${file}`);
const b = await host("b", pb, { [`runtime:${A}`]: at(pa) }); a = await host("a", pa, { [`fragment:${A}/${part}`]: at(pb) }); c = client();
await time("search what was indexed before the move", () => c.run(Search, { query: "zeppelin" }));
await work(c.run, "gondola");
log("   on a:", existsSync(`/tmp/trial/part/a/${file}`), " on b:", existsSync(`/tmp/trial/part/b/${file}`));
log("host b goes away"); await stop(b);
await time("add a note", () => c.run(AddNote, { text: "alone" })); await time("search", () => c.run(Search, { query: "gondola" })); await time("read a file", () => c.run(ReadFile, { uri: "resource://notes/gondola.md" }));
await stop(a); process.exit(0);
