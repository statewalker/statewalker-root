// hist.mjs <base-or-"tab"> <thread-url-path> [profile]: opens an earlier thread after a restart
import { chromium } from "playwright"; const [b, path, prof] = process.argv.slice(2); const tab = b === "tab", O = tab ? "http://127.0.0.1:9200" : b;
const c = await chromium.launchPersistentContext(prof ?? "", { executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--no-proxy-server"], viewport: { width: 1280, height: 800 } });
if (tab) { const h = await c.newPage(); await h.goto(O + "/__cellb/"); await h.waitForFunction(() => document.body.dataset.ready, null, { timeout: 40000 }); console.log(await h.innerText("#s")); }
const p = await c.newPage(); await p.goto(O + path, { waitUntil: "domcontentloaded" }); const ok = await p.waitForFunction(() => /(Scripted reply to:|Tool said:)/.test(document.body.innerText), null, { timeout: 15000 }).then(() => true, () => false);
console.log(b, "history after restart:", ok, (await p.innerText("body")).match(/Scripted reply to:|Tool said:/g)?.length); await p.screenshot({ path: "hist-" + b.replace(/\W+/g, "_") + ".png" }); await c.close();
