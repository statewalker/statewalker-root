// Copies camelAI's build and points its hard-coded hosted CamelRun URL at a local one.
import { cpSync, rmSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const [src, out, runUrl = "http://127.0.0.1:8787/v2"] = process.argv.slice(2);
rmSync(out, { recursive: true, force: true }); cpSync(src, out, { recursive: true });
let n = 0; for (const f of readdirSync(out + "/server/assets")) { if (!f.endsWith(".js")) continue; const p = `${out}/server/assets/${f}`, s = readFileSync(p, "utf8"); if (s.includes("https://run.camelai.com/v2")) { writeFileSync(p, s.replaceAll("https://run.camelai.com/v2", runUrl)); n++; } }
if (n !== 1) throw new Error("expected one file with the CamelRun URL, got " + n);
