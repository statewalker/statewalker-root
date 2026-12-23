// Compares each declaration with the application's real wrangler files and with what CellB says it
// supports. It starts nothing.
//
//   node --experimental-strip-types check.ts <cellb.dev> <cloudflare-os> <camelAI> <camelRun>
//
// The arguments are checkouts of the four repositories.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { ExternalApplication } from "./application.ts";
import { camelai, camelrun, cloudflareOs, emdash } from "./declarations.ts";

type Entry = Record<string, unknown>;
const [cellb, cfos, camel, run] = process.argv.slice(2) as [string, string, string, string];
if (!run) throw new Error("usage: check.ts <cellb.dev> <cloudflare-os> <camelAI> <camelRun>");

// CellB's sources import each other as `.js`.
registerHooks({
  resolve(specifier, context, next) {
    const ours = specifier.startsWith(".") && context.parentURL?.includes("/packages/cellb/src/");
    return next(ours ? specifier.replace(/\.js$/, ".ts") : specifier, context);
  },
});
const { bindingSupport, BINDING_KINDS, KNOWN_COMPATIBILITY_FLAGS } = await import(
  pathToFileURL(join(cellb, "packages/cellb/src/project/host-support.ts")).href
);

/** JSON with comments and trailing commas; strings are kept as they are. */
function parseJsonc(text: string): Record<string, unknown> {
  const kept = text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, s) => s ?? "");
  return JSON.parse(kept.replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, s) => s ?? ""));
}

const NOT_BINDINGS = new Set(
  "$schema name main compatibility_date compatibility_flags rules observability keep_names minify upload_source_maps build alias routes workers_dev migrations env account_id vars triggers".split(
    " ",
  ),
);

/** The bindings of a configuration: `[kind, name, entry]`. */
function bindingsOf(config: Record<string, unknown>): [string, string, Entry][] {
  const out: [string, string, Entry][] = [];
  for (const [kind, value] of Object.entries(config)) {
    if (NOT_BINDINGS.has(kind)) continue;
    const v = value as Entry;
    const list = (Array.isArray(v) ? v : (v.bindings ?? v.producers ?? [v])) as Entry[];
    for (const b of list) out.push([kind, String(b.binding ?? b.name ?? b.class_name), b]);
  }
  return out;
}

function check(app: ExternalApplication, root: string, host: Record<string, unknown>) {
  const support = bindingSupport(host);
  const lost: string[] = [];
  const blocked: string[] = [];
  const mistakes: string[] = [];
  const scripts = new Map<string, string>();
  const configs = Object.entries(app.workers).map(([name, worker]) => {
    const config = parseJsonc(readFileSync(join(root, worker.config), "utf8"));
    scripts.set(String(config.name), name);
    return { name, worker, config };
  });
  let bindings = 0;
  for (const { name, worker, config } of configs) {
    const found = bindingsOf(config);
    bindings += found.length;
    const names = new Set(found.map(([, n]) => n));
    const missing = (binding: string, reason: string) => {
      const without = worker.optional?.[binding];
      if (without) lost.push(without);
      else blocked.push(`${name}.${binding}: ${reason}`);
    };
    // A container is bound through its Durable Object class.
    const objectOf = (cls: unknown) =>
      found.find(([kind, , b]) => kind === "durable_objects" && b.class_name === cls)?.[1];
    for (const [kind, binding, b] of found) {
      if (worker.bind?.[binding]) continue; // checked below
      if (kind === "services") {
        if (!scripts.has(String(b.service))) missing(binding, `no Worker "${b.service}" declared`);
      } else if (kind === "containers") {
        if (!support.containers.supported)
          missing(objectOf(b.class_name) ?? binding, support.containers.requires);
      } else if (!BINDING_KINDS.includes(kind)) {
        if (!(Array.isArray(config[kind]) && !(config[kind] as []).length))
          missing(binding, `${kind} is unknown to CellB`);
      } else if (!support[kind].supported) missing(binding, `${kind}: ${support[kind].requires}`);
      if (b.script_name) missing(binding, `Durable Object of another Worker ("${b.script_name}")`);
    }
    for (const flag of (config.compatibility_flags ?? []) as string[])
      if (!KNOWN_COMPATIBILITY_FLAGS.includes(flag))
        mistakes.push(`note: ${name}: flag ${flag} unknown to CellB`);
    for (const [binding, target] of Object.entries(worker.bind ?? {}))
      if ("module" in target) {
        if (!existsSync(join(root, target.module)))
          mistakes.push(`${name}.${binding}: no file ${target.module}`);
      } else if (!app.workers[target.worker])
        mistakes.push(`${name}.${binding}: no Worker ${target.worker}`);
      else if (target.stubs && target.worker !== name)
        // Seen by running it (#1051); CellB's support table does not say it.
        missing(binding, "stubs between separate Workers (statewalker/cellb.dev#651)");
    for (const binding of Object.keys(worker.optional ?? {}))
      if (!names.has(binding) && !worker.bind?.[binding])
        mistakes.push(`${name}: optional ${binding} is not in its configuration`);
    // Every value must be a var of the configuration or a name the sources read.
    for (const [key, value] of Object.entries(worker.values ?? {})) {
      const service = typeof value === "object" && "service" in value ? value.service : undefined;
      if (service && !app.services?.[service]) mistakes.push(`${name}.${key}: no service ${service}`);
      if (key in ((config.vars ?? {}) as object)) continue;
      try {
        execFileSync("git", ["-C", root, "grep", "-qw", key]);
      } catch {
        mistakes.push(`${name}: nothing in the repository reads ${key}`);
      }
    }
  }
  if (!app.workers[app.ingress]) mistakes.push(`ingress ${app.ingress} is not a Worker`);
  return { workers: configs.length, bindings, lost: [...new Set(lost)], blocked, mistakes };
}

const hosts: Record<string, Record<string, unknown>> = {
  "CellB in Node (model and browser given)": { services: 1, loadModules: 1, ai: 1, browser: 1 },
  "CellB in a tab (model given)": { services: 1, loadModules: 1, ai: 1 },
};
const apps: [string, ExternalApplication, string][] = [
  ["EmDash", emdash, cellb],
  ["CamelRun", camelrun, run],
  ["Cloudflare OS", cloudflareOs, cfos],
  ["camelAI", camelai, camel],
];
for (const [title, app, root] of apps)
  for (const [host, has] of Object.entries(hosts)) {
    const r = check(app, root, has);
    console.log(`\n${title}, ${host}: ${r.workers} Worker(s), ${r.bindings} bindings`);
    console.log(`  ${r.blocked.length ? "CANNOT START" : "can start"}`);
    for (const b of r.blocked) console.log(`    needs ${b}`);
    if (r.lost.length) console.log(`  without: ${r.lost.join("; ")}`);
    for (const m of r.mistakes) console.log(`  ! ${m}`);
  }
