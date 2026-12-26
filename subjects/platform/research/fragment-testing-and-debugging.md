# Testing and debugging a fragment on every host

**Asked in** [statewalker-root#971](https://github.com/statewalker/statewalker-root/issues/971), a
research ticket of the map [#959](https://github.com/statewalker/statewalker-root/issues/959)
(background: [fragment-marketplace-and-dx.md](fragment-marketplace-and-dx.md)): how should a
fragment author test and debug a fragment?

**Read at:** statewalker-platform `main` 797cc42 (2026-12-20). Tool facts checked on 2026-12-20
against vitest.dev, developers.cloudflare.com, npm and the `workerd` binary itself.

## Short answer

The in-process test application is good and should stay the default: a fragment is tested through
its commands and views, signed in through the edge, in under a second per test. The gaps are
around it. Build first:

1. **one shared Vitest preset**, so the 60 copied configs become one import;
2. **contract tests generated from `api.ts`**: every command's id, schema, access and exposure,
   checked the same way for every fragment;
3. **a workerd test project** on `@cloudflare/vitest-plugin`: it now supports Vitest 5, and a probe
   run here shows it hosts a supervisor Durable Object that loads a fragment through the Worker
   Loader and runs it as a facet;
4. **a documented inspector on every host**. workerd lists each dynamic worker as its own DevTools
   target. App bundles are built without source maps today.

Tracing (OpenTelemetry), browser-mode tests and a dev panel in the page come after these.

## 1. What exists today

- **Test application.** `testApplication([l10n, workbench, hello], { owner })`
  (`packages/core.host.node/src/testing.ts`, 78 lines) builds a one-off application of the given
  fragments on the in-process host (`localHost`, `debug: true`). It drives the fragment through
  the edge with a dev-login token: `run`, `runAs`, `call` (`describe`, `tools`, `share`…),
  `connect` (a view-hub connection) and `sleep` (every object sleeps and wakes from storage).
  `core.app-runtime/testing` adds `Subscriber` (wait for a view's model, write, act).
- **Hello's tests** (170 lines in three files): contract (id, prefixes, `expose`, by hand),
  app (commands, setting, sleep, view, agent tools, a stranger, the Workflow job), client
  (the surface description).
- **Coverage across fragments.** 37 of 62 fragment folders have tests; the other 25 are `.l10n`
  sidecars, which `tests/l10n-complete.test.ts` covers. 31 have a hand-written
  `contract.test.ts`, 24 use `testApplication` and 19 have a client test. 18 packages use
  `jsdom` with `@testing-library/react`.
- **Cross-host scenarios.** `runOnHost(app, host, scenario)`
  (`packages/devkit.app-shell.node/src/hosts/run.ts`, 731 lines) runs an application's scenario
  on `node`, `workerd` (generated `config.capnp`), `cloudflare` (`wrangler dev --local`), `cellb`
  (in-process), `bun` and `browser` (CellB in a Dedicated Worker of headless Chromium, driven
  with `playwright-core`). It inspects objects through `POST /debug/<kind>/<method>`
  (only when `DEBUG_API` is `"1"`). Only the in-process variant runs under Vitest
  (`apps/template/tests/scenario.test.ts`); the other hosts are scripts, not tests.
- **Configs.** There are 60 `vitest.config.ts` files, which come down to about four near-identical
  shapes (`environment: "node"`, `include: tests/**`, the `source` resolve condition).
  `core.host.workerd` aliases `cloudflare:workers` to a stand-in, so workerd code is only ever
  tested on Node. The catalog pins `vitest ^5.0.3`, `workerd 1.20261210.1`,
  `playwright-core 1.63.0` and `wrangler ^4.150`.
- **Debug aids.** The runtime keeps the last 500 entry-point decisions (`audit()`, an `AuditLine`
  holding user, operation, command, allow or deny, and reason). The scenario on Cloudflare passes
  `--inspector-port 0`. There is no command log, no adapter or RPC trace, no OpenTelemetry and no
  tail worker. Packages are built with `sourcemap: true` (tsdown), but the app bundles that
  `devkit.app-shell.node/src/build.ts` writes with Rolldown set no `sourcemap`, so the Worker, the
  page and the dynamic-worker modules have none.

**Gaps:** no workerd-native test, no browser-mode test of a client half or an A2UI view, contract
checks written by hand 31 times, cross-host scenarios outside the test runner, and no documented
way to set a breakpoint anywhere but Node.

## 2. A shared Vitest preset

**What it is:** `@statewalker/devkit.vitest` (or an export of `devkit.app-shell.node`) with
`fragmentConfig({ workerd?, browser? })`. It returns the node project (the `source` condition,
`tests/**`, test timeouts for `testApplication`), and optionally a workerd project and a browser
project as Vitest `projects`. Each fragment's config becomes
`export default fragmentConfig(import.meta.url)`.

**Cost:** about a day plus a codemod; `tests/architecture.test.ts` can require it. It is where the
projects below get switched on, and one install for outside authors
([#972](https://github.com/statewalker/statewalker-root/issues/972)).

## 3. Testing a fragment alone

Keep `testApplication` as the unit of a fragment test. It already tests "alone" in the right
sense: the fragment plus what it `requires`. Two additions:

- **`requires` resolved for you** from `fragment.requires` (today `l10n`, `workbench` are listed by
  hand), so a missing provider fails as a missing declaration.
- **Fakes as named adapters** (`testApplication(frags, { adapters: { …: fake } })`): under the
  adapters-only shape the adapter is the one place a fragment reaches state, so the one place to
  stub.

## 4. Tests inside workerd and CellB

**Tool facts.** The Workers Vitest integration is now `@cloudflare/vitest-plugin` (renamed from
`vitest-pool-workers` 2026-08-19), a `cloudflareTest({ wrangler: { configPath } })` Vite plugin
[cf-vp-rename][cf-vp-migrate]. 1.13.0 (2026-12-17) peers on `vitest ^4.1.0 || ^5.0.0` (npm); the
old pool's 0.23.0 stops at 4. Storage is isolated per file, not per test [cf-vitest4]. Limits: no
V8 coverage (Istanbul), fake timers fire no alarms (`runDurableObjectAlarm()`), no dynamic
`import()` in Durable Object handlers [cf-known].

**Can it host the platform's setup? Yes, in principle.** The plugin passes `worker_loaders` to
Miniflare, which starts workerd with `--experimental` (read in their sources). A probe (Vitest
5.1.2, plugin 1.13.0): a `Supervisor` Durable Object loaded a fragment through `env.LOADER.get()`,
ran its class as `ctx.facets.get("frag", …)`, then `facets.abort` and version 2 under a new loader
id; the fragment's storage kept counting (1, 2, 3); 720 ms. That is the shape of platform draft
PR #496.

Unproven: the platform's real Worker under the plugin. Its config is generated from the catalog
(`workerdConfig`), not a wrangler file; generating one, as `cellbProject` does, is the likely
bridge. The no-`import()` limit means fragments load through the Loader only.

**Build:** a `workerd` project in the preset running the same `testApplication` API against the
bundled Worker (`SELF.fetch` through the edge), so one test file runs on Node and in workerd.
Three to five days, mostly the generated config and Workflows under Miniflare.

**CellB** runs in Node: a `cellb` project calls `loadProject` in-process as `runOnHost` does;
cheap, but upgrades stay blocked by cellb.dev#500. **Cross-host scenarios** become opt-in Vitest
files per host (`SW_HOSTS=workerd,cellb pnpm test`), so CI runs a matrix of test results.

## 5. Browser mode for client halves and A2UI views

**Tool facts.** Vitest 5.1.2's browser mode uses `@vitest/browser-playwright`
(`browser: { enabled: true, provider: playwright(), instances: [{ browser: "chromium" }] }`),
runs headless in CI, renders React through `vitest-browser-react`, and has a Trace View with DOM
snapshots per test [vitest-browser]. `@vitest/browser-playwright` 5.1.2 peers on `vitest 5.1.2`
and `playwright *`.

**Fit:** jsdom suffices for today's client tests, not for the A2UI renderer on shadcn, dockview
tabs, focus or phone layout, which only the `browser` scenario and screenshots cover. A browser
project should render one view object (`webrun-views-react`, `ui.view.shadcn`) from a fixed A2UI
model and click and type with real events, no runtime behind it: a component test, not a
replacement for the scenario.

**Cost:** two to three days for the harness (a `renderView(model, actions)` helper) and the
Chromium download in CI. The platform already pins `playwright-core`, so it would also need the
`playwright` package.

## 6. Contract tests generated from declarations

Every `CommandToken` carries `id`, `access` (`read`, `write` or `admin`; `write` when absent),
`expose` (`agent`, `mcp`, `http`), `input` (a JSON Schema) and `http`.
`scripts/module-docs.ts` already reads all of them for the README. A generic
`describeFragmentContract(fragment, api)` can check, for each command:

- its id is `<fragment id>/<local>`, and `api.ID === fragment.id`;
- `input` is valid JSON Schema, and the runtime rejects a call that does not satisfy it;
- exposure: the command appears in `call("tools")`, the MCP list and `openapi.json` exactly when
  `expose` says so, with the same schema;
- access: a stranger is refused every command; a user shared with read rights can run `read`
  commands and is refused `write` and `admin`;
- every command, view and setting has its texts in the l10n sidecar (which
  `l10n-complete.test.ts` partly does already).

It replaces most of the 31 hand-written files, is the checker a manifest validator needs
([#963](https://github.com/statewalker/statewalker-root/issues/963)), and catches what outside
authors most likely ship wrong (exposure, access). Two to three days.

## 7. Debugging with an inspector

- **Node** (in-process host, CellB): `vitest --inspect-brk --no-file-parallelism` or VS Code's
  JavaScript Debug Terminal works today through the `source` condition; undocumented.
- **workerd**: `workerd serve … -i, --inspector-addr <addr>` ("Accept DevTools connections"),
  checked against the binary's help (2026-12-16). In the probe, `GET /json/list` on the inspector
  listed two targets: `main` and **`LOADER:frag-1`**. So each dynamic worker can be debugged on
  its own, under the id it was loaded with. `runOnHost`'s workerd branch passes no `-i` today.
  The same binary also has `--watch`, `--verbose`, `--async-trace <path>` (async activity as
  JSONL) and a `workerd test` command that runs exported `test()` handlers.
- **wrangler dev / Vite**: VS Code attaches on 9229; don't minify [cf-breakpoints]. Under the
  Vitest plugin, `vitest --inspect` opens Miniflare's `inspectorPort` (plugin source).
- **Source maps**: Cloudflare remaps deployed stack traces from uploaded maps (up to 15 MiB
  gzipped). It skips inline `data:` maps, and remapping runs after the invocation, so `error.stack`
  inside the Worker stays unmapped [cf-sourcemaps]. Locally, DevTools reads inline maps. So: turn on
  `sourcemap` in the Rolldown app builds (linked for the Worker, so they upload; inline for
  Loader modules, which have no known upload path), and let a fragment archive (#842/#965) carry
  its `.map` files.

**Cost:** small (an `--inspect` flag per host in `run.ts`, maps in `build.ts`, a guide page); the
cheapest high-value item.

## 8. Tracing a command's adapter, RPC and storage calls

**Tool facts.** Since 2026-08, `wrangler dev` and the Vite plugin record OpenTelemetry traces
locally, with no setup. They cover fetch, binding (including Durable Object) and handler spans,
plus custom spans. Traces are stored in a SQLite Durable Object and queried over
`POST /cdn-cgi/explorer/api/local/observability/query` or in the Local Explorer at
`/cdn-cgi/explorer` [cf-local-tracing]. In production, traces follow JavaScript RPC into Durable
Objects, with session and call spans [cf-rpc-spans]. Tracing is in beta: spans that do no I/O show
0 ms, and trace context does not propagate outside Cloudflare [cf-trace-limits]. Dynamic Workers
do not keep their own logs: the loader passes a Tail Worker in `tails`, which receives the
`console.log` output and the exceptions when the dynamic worker finishes [cf-dynw-obs].

**Fit:** none of it reaches Node, CellB or the browser, and none knows a command or an adapter.
The portable layer is a **platform trace**: the runtime wraps `run(command)`, each adapter call,
each RPC to a fragment cell and each storage operation in a span (command, fragment, adapter,
user, duration, outcome), kept in a ring buffer like `audit()`, exported over OTel where one
exists. On workerd they become custom spans under Cloudflare's binding spans; for dynamic
workers the supervisor's Tail Worker forwards logs into the same buffer.

**Cost:** about a week for the spans and the buffer; the OTel export comes later. Its first user
is the dev panel.

## 9. A dev panel in the page

Nothing exists. The runtime holds the data: the audit lines, the view hub's surfaces and their
models (what `Subscriber` reads), and the change channel prototyped in platform draft PR #497.
A `system.devtools` fragment, installed only with `debug` (as `DEBUG_API` gates the debug routes
today), could show:

the **command log** (the trace buffer: arguments, reply, time, denials), the **view objects** (each
surface's model, live), the **changes** (the change channel) and the **fragments** (versions,
facets, storage size).

A view like any other: every host, and agents read it through commands. **Cost:** about a week,
after the trace; last, since the inspector and the trace give most of the value.

## 10. Build first, ranked

| # | What | Why first | Cost |
|---|---|---|---|
| 1 | Inspector flags on every host in `run.ts`, source maps in `build.ts`, a debugging page | Unblocks debugging now; workerd already lists dynamic workers as targets | 1–2 days |
| 2 | Shared Vitest preset, with a codemod over the 60 configs | Where every later project switches on; one install for outside authors | 1–2 days |
| 3 | Generated contract tests from `api.ts` | Replaces 31 hand-written files; doubles as the manifest checker | 2–3 days |
| 4 | workerd project on `@cloudflare/vitest-plugin` (Vitest 5), the same `testApplication` API | The only way to test the facet and Loader path where it runs; probe passed | 3–5 days |
| 5 | Platform trace (command, adapter, RPC, storage spans), Tail Worker for dynamic workers | Explains failures on every host; feeds the panel | ~1 week |
| 6 | Cross-host scenarios as opt-in Vitest files; a CellB project | Failures become test results; CI matrix | 2 days |
| 7 | Browser-mode project for view components | Real events and layout for A2UI views on shadcn | 2–3 days |
| 8 | `system.devtools` dev panel | Comfort, built on 5 | ~1 week |

## Sources

- [cf-vp-rename] Workers Vitest integration renamed to `@cloudflare/vitest-plugin`: https://developers.cloudflare.com/changelog/post/2026-08-19-vitest-plugin/
- [cf-vp-migrate] Migrate to the Vitest plugin: https://developers.cloudflare.com/workers/testing/vitest-integration/migration-guides/migrate-to-vitest-plugin/
- [cf-vitest4] Migrate from Vitest 3 to Vitest 4: https://developers.cloudflare.com/workers/testing/vitest-integration/migration-guides/migrate-from-vitest-3-to-vitest-4/
- [cf-known] Vitest integration known issues: https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/
- npm registry: `@cloudflare/vitest-plugin` 1.13.0 (peer `vitest ^4.1.0 || ^5.0.0`, `miniflare 5.20261216.0`), `@cloudflare/vitest-pool-workers` 0.23.0, `@vitest/browser-playwright` 5.1.2, read with `npm view` on 2026-12-20: https://www.npmjs.com/package/@cloudflare/vitest-plugin
- [vitest-browser] Vitest browser mode: https://vitest.dev/guide/browser/
- workerd CLI (`serve -h`, `test -h`), binary `workerd 2026-12-16` from `@cloudflare/workerd-linux-64`; repository: https://github.com/cloudflare/workerd
- [cf-breakpoints] Breakpoints: https://developers.cloudflare.com/workers/observability/dev-tools/breakpoints/
- [cf-sourcemaps] Source maps and stack traces: https://developers.cloudflare.com/workers/observability/source-maps/
- [cf-local-tracing] Local tracing: https://blog.cloudflare.com/local-tracing/
- [cf-rpc-spans] RPC session spans: https://developers.cloudflare.com/changelog/post/2026-09-17-javascript-rpc-session-spans/
- [cf-trace-limits] Tracing known limitations: https://developers.cloudflare.com/workers/observability/traces/known-limitations
- [cf-dynw-obs] Dynamic Workers observability: https://developers.cloudflare.com/dynamic-workers/usage/observability
- Probe (not committed): `/tmp/test-research/probe` (`src/index.ts`, `test/facet.test.ts`, `vitest.config.ts`) and `/tmp/test-research/out/config.capnp` for the inspector-target check.
