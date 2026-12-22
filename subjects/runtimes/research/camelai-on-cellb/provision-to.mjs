// provision-to.mjs <camelrun> <app-url> <out.json>: a tenant and webhook for one more camelAI, as variables overriding the workerd config's
import { readFileSync, writeFileSync } from "node:fs"; const [run, app, out] = process.argv.slice(2);
const A = JSON.parse(readFileSync("env.json", "utf8")).camelrun.ADMIN_SECRET;
const j = async (p, b, h) => { const r = await fetch(run + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }); const t = await r.text(); if (!r.ok) throw new Error(p + " " + r.status + " " + t); return JSON.parse(t); };
const t = await j("/v2/tenants", { name: "camelai " + app, initialCreditsUsd: 5 }, { "X-Admin-Key": A });
const w = await j("/v2/webhooks", { url: app + "/agent-runtime/events/v2", events: ["*", "usage.tool_recorded"] }, { Authorization: "Bearer " + t.apiKey });
writeFileSync(out, JSON.stringify({ WORKER_BASE_URL: app, AGENT_RUNTIME_V2_TENANT: t.tenantId, AGENT_RUNTIME_V2_API_TOKEN: t.apiKey, AGENT_RUNTIME_V2_EVENTS_WEBHOOK_SECRET: w.secret }), { mode: 0o600 });
