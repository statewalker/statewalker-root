// Turns camelAI's (prepared) self-host build into one wrangler project CellB loads: the variables of its workerd config,
// and a wrapper module that supplies the bindings CellB has no equivalent of. make-project.mjs <app> <capnp> <out> [overrides.json]
import { readdirSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
const [app, capnp, out, over] = process.argv.slice(2); const repo = "/home/user/qaml-ai/camelai";
const cap = readFileSync(capnp, "utf8"), i = cap.indexOf('(name = "camelai", worker'), main = cap.slice(i, cap.indexOf('globalOutbound = "internet"', i));
const vars = {}; for (const m of main.matchAll(/\(name = "([A-Z_0-9]+)", text = ("(?:[^"\\]|\\.)*")\)/g)) vars[m[1]] = JSON.parse(m[2]);
if (over && existsSync(over)) Object.assign(vars, JSON.parse(readFileSync(over, "utf8")));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
cpSync(app + "/server", out + "/server", { recursive: true }); cpSync(app + "/client", out + "/client", { recursive: true }); cpSync(repo + "/migrations", out + "/migrations", { recursive: true });
cpSync(repo + "/infra/selfhost/artifacts-binding.worker.js", out + "/artifacts-binding.js"); cpSync(repo + "/infra/selfhost/ai-binding.worker.js", out + "/ai-binding.js");
const w = JSON.parse(readFileSync(app + "/server/wrangler.json", "utf8"));
const names = [...new Set([...w.durable_objects.bindings.map((b) => b.class_name), ...w.workflows.map((x) => x.class_name)])];
const exp = readFileSync(app + "/server/index.js", "utf8").match(/export\s*\{([^}]*)\}\s*;?\s*(\/\/.*)?\s*$/)?.[1].split(",").map((s) => s.trim().split(/\s+as\s+/).at(-1)).filter((n) => n && n !== "default") ?? [];
const all = [...new Set([...names, ...exp])];
writeFileSync(out + "/worker.js", `import * as app from "./server/index.js";
import makeArtifacts from "./artifacts-binding.js"; import makeAi from "./ai-binding.js";
const seen = new WeakMap();
// Under workerd camelAI's config binds these two as wrapped modules.
const shims = (env) => { let e = seen.get(env); if (!e) { e = { ...env, ARTIFACTS: makeArtifacts({ baseUrl: env.LOCAL_ARTIFACTS_BASE_URL, secret: env.LOCAL_ARTIFACTS_SECRET, defaultBranch: "main" }), AI: makeAi({ provider: env.SELFHOST_AI_PROVIDER, apiKey: env.SELFHOST_AI_API_KEY, awsRegion: "us-east-1", baseUrl: env.SELFHOST_AI_BASE_URL, model: env.SELFHOST_AI_MODEL, authType: env.SELFHOST_AI_AUTH_TYPE, api: env.SELFHOST_AI_API, gatewayAccountId: "", gatewayName: "", gatewayBaseUrl: "" }) }; seen.set(env, e); } return e; };
const h = app.default;
// A ServiceWorker does not see the Origin header of the page's own requests, and camelAI refuses a write without one.
const withOrigin = (r) => { if (r.method !== "GET" && r.method !== "HEAD" && !r.headers.has("origin")) { const x = new Headers(r.headers); x.set("Origin", new URL(r.url).origin); Object.defineProperty(r, "headers", { value: x, configurable: true, enumerable: true }); } return r; };
// A tab has no command that applies D1 migrations, so the host page asks for them here.
const migrations = ${JSON.stringify(readdirSync(repo + "/migrations").sort().map((f) => [f, readFileSync(repo + "/migrations/" + f, "utf8")]))};
async function migrate(db) { await db.exec("CREATE TABLE IF NOT EXISTS lab_migrations (name TEXT PRIMARY KEY)"); let n = 0; for (const [name, sql] of migrations) { if (await db.prepare("SELECT 1 FROM lab_migrations WHERE name = ?").bind(name).first()) continue; for (const q of sql.replace(/^\\s*--.*$/gm, "").split(/;\\s*(?:\\n|$)/)) if (q.trim()) await db.prepare(q).run(); await db.prepare("INSERT INTO lab_migrations VALUES (?)").bind(name).run(); n++; } return Response.json({ applied: n }); }
export default { fetch: (r, env, ctx) => (r.method === "POST" && new URL(r.url).pathname === "/__lab/migrate" ? migrate(env.APP_DB) : h.fetch(${process.env.TAB ? 'withOrigin(r)' : 'r'}, shims(env), ctx)), scheduled: (c, env, ctx) => h.scheduled?.(c, shims(env), ctx), queue: (b, env, ctx) => h.queue?.(b, shims(env), ctx), email: (m, env, ctx) => h.email?.(m, shims(env), ctx) };
${all.map((n) => `export const ${n} = typeof app.${n} === "function" && app.${n}.prototype ? class ${n} extends app.${n} { constructor(ctx, env) { super(ctx, shims(env)); } } : app.${n};`).join("\n")}
`);
rmSync(out + "/client/.assetsignore", { force: true }); // CellB refuses it
const drop = ["configPath", "userConfigPath", "topLevelName", "definedEnvironments", "no_bundle", "rules", "dev", "images", "browser", "ai", "artifacts", "containers", "send_email", "analytics_engine_datasets", "exports", "observability"];
for (const k of drop) delete w[k];
w.main = "worker.js"; w.assets.directory = "client"; w.vars = vars; w.d1_databases[0].migrations_dir = "migrations";
for (const b of w.r2_buckets) delete b.remote;
w.services = w.services.filter((s) => s.binding === "WORKER_SELF_REFERENCE");
w.compatibility_flags = w.compatibility_flags.filter((f) => f !== "global_fetch_strictly_public"); // as camelAI's own workerd config does
writeFileSync(out + "/wrangler.json", JSON.stringify(w, null, 1), { mode: 0o600 }); console.log("exports", all.length, "vars", Object.keys(vars).length);
