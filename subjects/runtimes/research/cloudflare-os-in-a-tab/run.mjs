// node tab/run.mjs <app> [gatekeepers, comma-separated]: the checks in Chromium, a restart, then the frontend.
import { createServer, request } from "node:http"; import { existsSync, readFileSync, rmSync, statSync } from "node:fs"; import { chromium } from "playwright-core"; import { fakeModel } from "../src/fake-model.ts";
const [app = "app", gk = "", port = "9200"] = process.argv.slice(2); const model = await fakeModel(); const T = { html: "text/html", js: "text/javascript", json: "application/json", wasm: "application/wasm" };
const s = createServer((q, r) => { let p = new URL(q.url, "http://x").pathname;
  if (p.startsWith("/__cellb/model/")) { const u = new URL(model.url); const h = { ...q.headers }; delete h.host; return q.pipe(request({ host: u.hostname, port: u.port, path: p.slice(14), method: q.method, headers: h }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); })); }
  if (p === "/cellb-sw.js") p = "/__cellb/cellb-sw.js"; if (p === "/__cellb/") p = "/__cellb/index.html"; const f = "web" + p.replace(/^\/__cellb/, "");
  if (!p.startsWith("/__cellb/") || !existsSync(f) || !statSync(f).isFile()) { r.statusCode = 404; return r.end("404"); } r.setHeader("content-type", T[f.split(".").pop()] ?? "application/octet-stream"); r.setHeader("cache-control", "no-store"); r.end(readFileSync(f)); });
await new Promise((k) => s.listen(+port, "127.0.0.1", k));
const dir = `/tmp/lab-profile-${app}`; rmSync(dir, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(dir, { executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--no-proxy-server"], viewport: { width: 1280, height: 800 } }); console.log("chrome", ctx.browser()?.version());
const problems = new Map(); const watch = (pg) => { const add = (t) => problems.set(t, (problems.get(t) ?? 0) + 1); pg.on("console", (m) => { const t = m.text(); if (t.startsWith("LAB ")) console.log("  " + t.slice(4)); else if (["error", "warning"].includes(m.type()) || /unsupported/.test(t)) add(`${m.type()}: ${t.slice(0, 700)}`); }); pg.on("pageerror", (e) => add("pageerror: " + e.message)); };
const kill = setTimeout(async () => { console.log("TIMEOUT"); dump(); process.exit(1); }, 110000); const dump = () => { console.log("--- console problems"); for (const [t, n] of [...problems].slice(0, 25)) console.log(`${n}x ${t}`); };
const host = await ctx.newPage(); watch(host); const base = `http://localhost:${port}`;
try {
  await host.goto(`${base}/__cellb/?app=${app}${process.env.BUCKET ? "&bucket=1" : ""}`); console.log("up:", await host.evaluate(() => window.ready));
  const gatekeepers = gk ? gk.split(",") : undefined; const st = await host.evaluate((o) => window.check(o), { gatekeepers });
  await host.reload(); console.log("restarted:", await host.evaluate(() => window.ready)); if (st) await host.evaluate((o) => window.check(o), { resume: st });
  if (st) { const pg = await ctx.newPage(); watch(pg); await pg.goto(base + "/"); await pg.evaluate((t) => localStorage.setItem("authToken", t), st.token); await pg.goto(`${base}/`); await pg.waitForTimeout(4000); await pg.screenshot({ path: `web/${app}-home.png` }); console.log("home:", pg.url(), (await pg.innerText("body")).replace(/\s+/g, " ").slice(0, 300));
    await pg.goto(`${base}/workspace/${st.workspaceId}`); await pg.waitForTimeout(3000); console.log("deep link:", (await pg.innerText("body")).replace(/\s+/g, " ").slice(0, 200)); await pg.screenshot({ path: `web/${app}-ws.png` });
    // a chat turn typed in the real UI
    await pg.goto(base + "/"); await pg.waitForTimeout(2500); const box = pg.locator('[contenteditable=true], textarea').first(); await box.click(); await pg.keyboard.type('CALL executeCode {"code":"export default async function(){return \'ui \' + 6*7}"}'); await pg.keyboard.press("Enter"); await pg.waitForTimeout(5000);
    console.log("UI chat:", pg.url(), (await pg.innerText("body")).replace(/\s+/g, " ").match(/RESULT.{0,60}/)?.[0]); await pg.screenshot({ path: `web/${app}-chat.png` }); }
} catch (e) { console.log("ERROR", e.message.slice(0, 1500)); }
clearTimeout(kill); dump(); await ctx.close(); process.exit(0);
