// Drives camelAI's own UI in Chrome: node ui.mjs <base> <shot-prefix> [message...]
import { chromium } from "playwright";
const [base, pre, ...msgs] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--no-proxy-server"] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = [];
p.on("pageerror", (e) => errs.push("pageerror " + e.message)); p.on("response", (r) => { if (r.status() >= 400) errs.push(r.status() + " " + r.request().method() + " " + new URL(r.url()).pathname); });
const t = Date.now(); await p.goto(base + "/chat", { waitUntil: "domcontentloaded" });
await p.waitForFunction(() => !document.querySelector("[data-app-loading-overlay]"), null, { timeout: 20000 }); console.log("hydrated", Date.now() - t, "ms");
await p.screenshot({ path: pre + "-home.png" });
for (const [i, m] of msgs.entries()) {
  const ta = p.locator("textarea").first(); await ta.fill(m); await ta.press("Enter"); const s = Date.now();
  const want = m.includes("[[") ? "Tool said:" : "Scripted reply to:"; const n = i + 1;
  try { await p.waitForFunction(([w, k]) => (document.body.innerText.match(/Tool said:|Scripted reply to:/g) ?? []).length >= k && document.body.innerText.includes(w), [want, n], { timeout: 25000 }); console.log("reply", i, Date.now() - s, "ms"); }
  catch { console.log("NO REPLY to", m.slice(0, 60)); }
  await p.waitForTimeout(700); await p.screenshot({ path: `${pre}-chat${i}.png` });
}
console.log(p.url()); console.log((await p.innerText("body")).replace(/\s+/g, " ").slice(-900)); console.log("problems:", [...new Set(errs)].slice(0, 15)); await b.close();
