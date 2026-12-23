// Creates camelAI's tenant on a CamelRun v2 and its events webhook; writes the three AGENT_RUNTIME_V2_* values to env.json.
import { readFileSync, writeFileSync } from "node:fs";
const [run = "http://127.0.0.1:8787", app = "http://127.0.0.1:3001"] = process.argv.slice(2);
const e = JSON.parse(readFileSync("env.json", "utf8"));
const j = async (p, b, h) => { const r = await fetch(run + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }); const t = await r.text(); if (!r.ok) throw new Error(p + " " + r.status + " " + t); return JSON.parse(t); };
const t = await j("/v2/tenants", { name: "camelai", initialCreditsUsd: 5 }, { "X-Admin-Key": e.camelrun.ADMIN_SECRET });
const w = await j("/v2/webhooks", { url: app + "/agent-runtime/events/v2", events: ["*", "usage.tool_recorded"] }, { Authorization: "Bearer " + t.apiKey });
e.v2 = { AGENT_RUNTIME_V2_TENANT: t.tenantId ?? t.id ?? t.tenant?.id, AGENT_RUNTIME_V2_API_TOKEN: t.apiKey, AGENT_RUNTIME_V2_EVENTS_WEBHOOK_SECRET: w.secret };
writeFileSync("env.json", JSON.stringify(e, null, 1), { mode: 0o600 }); console.log(Object.keys(t), Object.keys(w), Object.values(e.v2).map((v) => typeof v));
