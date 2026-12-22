// The host tab: camelAI (the origin's root) and CamelRun (/__cellb/projects/camelrun/), each in its own Dedicated Worker.
import { joinProjectShards } from "@statewalker/cellb/tabs";
const O = location.origin, RUN = O + "/__cellb/projects/camelrun"; const st = document.getElementById("s")!; const T0 = performance.now();
const say = (t: string) => { st.textContent += `\n${Math.round(performance.now() - T0)} ms ${t}`; console.log("HOST", t); };
const sw = async () => { await navigator.serviceWorker.register("/sw.js", { type: "module", scope: "/" }); const r = await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((k) => navigator.serviceWorker.addEventListener("controllerchange", k, { once: true })); return r.active!; };
async function join(name: string, vars: Record<string, string>) {
  const b = `/__cellb/app/${name}/`, g = async (p: string) => { const r = await fetch(b + p); if (!r.ok) throw new Error(p + " " + r.status); return r; };
  const config = await (await g("wrangler.json")).json(), man = await (await g("cellb.json")).json(); config.vars = { ...config.vars, ...vars };
  const bundle = await (await g(man.main ?? "worker.js")).text(); const assetFiles = new Map<string, Uint8Array>();
  await Promise.all((man.assets ?? []).map(async (p: string) => assetFiles.set(p, new Uint8Array(await (await g("assets" + p)).arrayBuffer()))));
  const t = await joinProjectShards({ name, shards: 1, spawn: () => new Worker("/__cellb/shard.js", { type: "module", name }), config, code: { bundle }, assetFiles, d1Migrations: man.d1Migrations, serviceWorker: sw } as any); say(`${name}: ${(bundle.length / 1e6).toFixed(1)} MB, ${assetFiles.size} assets`); return t; }
const up = async (u: string) => { for (let i = 0; i < 200; i++) { const r = await fetch(u).catch(() => undefined); if (r?.ok) return; await new Promise((k) => setTimeout(k, 150)); } throw new Error("not up: " + u); };
(async () => {
  await sw(); const sec = await (await fetch("/__cellb/admin.json")).json();
  await join("camelrun", { TOOL_IDENTITY_ISSUER: RUN + "/v2" }); await up(RUN + "/healthz"); say("CamelRun answers");
  let v = JSON.parse(localStorage.getItem("v2") ?? "null");
  if (!v) { const j = async (p: string, b: any, h: any) => { const r = await fetch(RUN + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }); const t = await r.text(); if (!r.ok) throw new Error(p + " " + r.status + " " + t); return JSON.parse(t); };
    const t = await j("/v2/tenants", { name: "tab", initialCreditsUsd: 5 }, { "X-Admin-Key": sec.admin }), w = await j("/v2/webhooks", { url: O + "/agent-runtime/events/v2", events: ["*", "usage.tool_recorded"] }, { Authorization: "Bearer " + t.apiKey });
    v = { AGENT_RUNTIME_V2_TENANT: t.tenantId, AGENT_RUNTIME_V2_API_TOKEN: t.apiKey, AGENT_RUNTIME_V2_EVENTS_WEBHOOK_SECRET: w.secret }; localStorage.setItem("v2", JSON.stringify(v)); say("tenant made"); }
  await join("camelai", { ...v, WORKER_BASE_URL: O, LOCAL_ARTIFACTS_BASE_URL: O + "/__ext/artifacts" }); await up("/api/selfhost/health"); say("camelAI answers"); say("D1 " + (await (await fetch("/__lab/migrate", { method: "POST" })).text())); document.body.dataset.ready = "1";
})().catch((e) => { say("FAILED " + (e?.stack ?? e)); document.body.dataset.ready = "0"; });
