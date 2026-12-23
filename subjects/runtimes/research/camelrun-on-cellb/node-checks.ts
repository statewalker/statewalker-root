import { runChecks } from "./checks.ts"; import { writeFileSync } from "node:fs";
const base = process.argv[2]; const r = await runChecks({ base, adminKey: process.env.ADMIN_SECRET!, f: fetch, llm: "http://127.0.0.1:9100/v1", log: console.log,
 upgrade: (p) => new Promise((ok, no) => { const w = new WebSocket(base.replace("http", "ws") + p); w.onmessage = (e) => { ok(e.data); w.close(); }; w.onopen = () => setTimeout(() => ok("(open, no frame)"), 1500); w.onerror = () => no(new Error("ws error")); }) });
writeFileSync(process.argv[3], JSON.stringify(r, null, 1)); process.exit(0);
