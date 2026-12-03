# Which runtime capabilities does the fragment platform use, and which runtimes lack them?

Research for [statewalker-root#279](https://github.com/statewalker/statewalker-root/issues/279),
2026-12-03. It is the inventory behind the ADR
[runtime-portability](../adr/2026-12-03-runtime-portability.md).

## Sources

- **statewalker-platform** at `8ece8d3` (`main`, 2026-12-03), plus the branch of
  statewalker/statewalker-platform#107. Read: every `wrangler.jsonc`, every server half
  (`server/index.js`), `kernel.core`, `fragment-build.*`, `host-cloudflare.core` (its README), and
  the launch configurations of `apps/notes` (`scripts/launch.mjs`, `src/fragment-servers.ts`).
- **Orange**: this repository's note [orange](../../runtimes/research/orange.md)
  (statewalker-root#277).
- **cellb.dev** at `b595990` (2026-12-03): `packages/cellb/docs/gaps.md`,
  `docs/celld-compatibility.md` (celld 0.6.3, the version cellb pins), and `README.md`.
- **The CI runtime matrix** of statewalker/statewalker-platform#107 at `bc94782`: what actually ran
  on each runtime.

Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Answer

Today, the platform's server halves use only a small common subset:

- a `fetch` handler;
- one SQLite-backed Durable Object per fragment, at `idFromName(<fragment id>)`, reached with
  `getByName`;
- text `vars`;
- WebCrypto.

Every runtime runs all of these. No platform package or core fragment uses DO alarms, WebSockets,
RPC, service bindings, Worker Loader, containers, Workers AI, KV, R2, D1 or Queues.

The differences between runtimes are in the **hosts**, the layer around the server halves:
routing, disabling, data removal, secrets, Move and host bindings. Each host does this its own
way, behind a port (the host seam, the placement routes, `PlatformInfo.bindings`). The gaps are
features some hosts do not have yet, not runtime incompatibilities.

## 1. What each server half uses

| Server half | Where | Uses |
|---|---|---|
| `system.tasks` (core fragment) | `fragments/system.tasks/server/index.js`, `src/store.ts` | DO `TasksFragment`, `ctx.storage.sql` (the queue and the job log), `idFromName("system.tasks")`, `getByName`, `fetch`, `vars.LAUNCH_SECRET`; leases timed with `Date.now()` on each request (no alarm) |
| `org.statewalker.notes` (demo) | `apps/notes/fragments/notes/server/index.js` | DO `NotesFragment`, `ctx.storage.sql`, `getByName`, `fetch`, `vars.LAUNCH_SECRET` |
| `org.statewalker.notes-export` (demo) | `apps/notes/fragments/notes-export/server/index.js` | DO `ExportsFragment`, `ctx.storage.sql`, `getByName`, `fetch`, `vars.LAUNCH_SECRET`, `vars.EXPORT_SIGNING_KEY` (a fragment secret), `crypto.subtle` (HMAC-SHA-256) |
| `org.statewalker.jobs-demo` (demo) | `apps/notes/fragments/jobs-demo` | no server half; requires the host binding `host-jobs` |

The other core fragments (`system.a2ui`, `system.appearance`, `system.commands`,
`system.fragments`, `system.host`, `system.l10n`, `system.profile`, `system.security`,
`system.settings`, `system.workbench`) and the packages in `packages/` and `packages-react/` have
no server half, so no Worker of theirs uses a runtime capability. Most run in the page. Three are
hosts' adapters, which run beside a runtime rather than in it:
- `host-cloudflare.core` deploys server halves through the Cloudflare API;
- `host-jobs.node` runs OS processes for the `host-jobs` binding on a Node host;
- `fragment-build.node` packs archives on Node.

What reads the server halves' manifests:
- `kernel.core` reads `wrangler.jsonc` `name` (it must be the fragment id with dots as dashes) and
  `migrations` (`src/ids.ts`, `src/migrations.ts`);
- `fragment-build.*` writes and packs `wrangler.jsonc`;
- no package reads other bindings.

## 2. Capabilities by runtime

"yes": the runtime offers it. "no": it does not. **Used** marks what the platform uses today.
Orange has no column: it is not tested yet. Its research
([orange](../../runtimes/research/orange.md), statewalker-root#277) finds that it runs Workers
projects unchanged on Node 22+, with partial Durable Objects (WebSocket hibernation emulated, idle
instances dropped after 10 s) and no containers (Sandbox images only). Running the platform on it
is statewalker/cellb.dev#330.

| Capability | Used | Cloudflare | workerd / `wrangler dev` | celld 0.6.3 | CellB, Node | CellB, browser |
|---|---|---|---|---|---|---|
| `fetch` handler, text `vars`, WebCrypto | **yes** | yes | yes | yes | yes | yes |
| DO with SQLite storage, `idFromName` / `getByName` | **yes** | yes | yes | yes | yes, same storage format as celld | yes, SQLite WASM on OPFS |
| DO alarms | no | yes | yes | yes | yes | yes |
| WebSockets, hibernation | no | yes | yes | fails workerd's hibernation test | yes | yes, over MessagePorts |
| JS RPC on DO stubs | no | yes | yes | yes; stubs do not cross isolates | yes; stubs refused between nodes | yes; stubs refused between nodes |
| Service bindings to other scripts | no | yes | yes (`wrangler dev -c a -c b`) | within one application only (inference) | only inside a fragment host | only inside a fragment host |
| `durable_objects.bindings[].script_name` | no | yes | yes | not documented | no (reported unsupported) | no |
| `migrations.renamed_classes` | no | yes | yes | yes | no (reported unsupported) | no |
| Worker Loader (dynamic Workers) | no | yes | yes | yes (no bindings in a loaded Worker) | yes, a worker thread each | yes, a Dedicated Worker each |
| Containers | no | yes | yes (Docker) | experimental (Docker or Podman) | experimental (Wasmer or Lifo) | experimental, in workers |
| Workers AI (`ai`) | no | yes | yes (remote) | no binding | an OpenAI-compatible endpoint | the same |
| KV, R2, D1, Queues, Workflows, cron | no | yes | yes | yes | yes | yes |

The CellB and celld rows come from cellb's `docs/celld-compatibility.md` (features at a glance) and
`docs/gaps.md`. The Cloudflare and workerd rows are Cloudflare's documented features. The service
binding row is from [fragment-do-rpc](fragment-do-rpc.md) §2.

## 3. What each host adds, and which hosts lack it

The host is the layer the launch configurations of `apps/notes` (`scripts/launch.mjs`) provide
around the runtime. Cloudflare's host is `packages/host-cloudflare.core`
([statewalker-root#266](https://github.com/statewalker/statewalker-root/issues/266),
statewalker/statewalker-platform#106). It deploys each server half as a Worker through the
Cloudflare API. Its tests run against an in-memory API, and nothing is deployed in CI.

| Host feature | Port | browser | node | wrangler | celld | Cloudflare (`host-cloudflare.core`) |
|---|---|---|---|---|---|---|
| `/fragments/{id}/…` to the fragment's DO | host seam (#259) | ServiceWorker and shard pool | `createFragmentHost` | app server → one `wrangler dev` per fragment | app server → one `celld dev` per fragment | one Worker per fragment, on workers.dev |
| `/peers/{self}/fragments/…` | host seam | yes | yes | yes | yes | no (workers.dev routes only) |
| Disable a server half (503, DO not woken) | host lifecycle | pool follows the kernel | `FragmentHost.disable` | the launch answers 503 (statewalker-platform#107) | the same (statewalker-platform#107) | `disable`: the workers.dev route off |
| Remove with data | host lifecycle | the pool's storage | `FragmentHost.remove({ withData })` | delete the persisted state | delete the project folder | `remove({ withData: true })`: `DELETE ?force=true` |
| Fragment secrets as `vars` | `system.profile`'s `secrets` point | yes (#265) | no: statewalker/statewalker-platform#103 | no | no | yes: `secret_text` bindings on each deploy |
| Move with data (export, hand-over, import) | placement routes (#263) | no | yes (CellB's hand-over) | no | no | no |
| `host-jobs` binding (OS processes) | `PlatformInfo.bindings` | refused (by design) | yes (`host-jobs.node`) | refused (by design) | refused (by design) | refused (by design) |

## 4. The test matrix

statewalker/statewalker-platform#107 runs `apps/notes`' server-half tests
(`tests/fragments.e2e.test.ts`, `tests/tasks.e2e.test.ts`, `tests/remove-data.e2e.test.ts`) once per
runtime, as the CI jobs `runtime (browser)`, `runtime (node)`, `runtime (wrangler)` and
`runtime (celld)`. The client-only tests (the shell, the chrome, settings, l10n, the vault) start
no server half, so they do not depend on the runtime. They stay in the `ci` job.

Results on `bc94782` (CI run of 2026-12-03, Node 24, Chromium for playwright 1.63, celld 0.6.3,
wrangler 4.x):

| Runtime (CI job) | Passed | Skipped (not applicable) | Failed |
|---|---|---|---|
| `runtime (browser)`: CellB in the browser | 12 | 7 | 0 |
| `runtime (node)`: CellB on Node | 16 | 5 | 0 |
| `runtime (wrangler)`: workerd | 17 | 4 | 0 |
| `runtime (celld)`: celld 0.6.3 | 16 | 5 | 0 |

No test is marked as an expected failure. The same three server halves (`system.tasks`, notes,
notes-export) run unchanged on all four runtimes: the same `wrangler.jsonc`, the same sources.
- **celld** needed two things from the launch, and nothing from the fragments. wrangler bundles the
  Worker (`deploy --dry-run`). celld is pointed at esbuild (`CELLD_ESBUILD`), which it does not
  ship.
- **wrangler and celld** gained a launch-level `setEnabled`, so the two "disabled server half"
  tests run there. Before, they skipped wrangler.

Tests that a runtime skips as not applicable:
- browser-only: the shard pool's upgrade and failed-load handling, and the pool's restart;
- server-only: chunked bodies, simple POSTs refused (415), and a restart of the host process;
- wrangler and celld only: a Worker's own port answers only the launch server.

## 5. Gaps

No runtime incompatibility was found in what the platform uses. The gaps are host features, each
filed in the project it concerns:

| Gap | Issue |
|---|---|
| Fragment secrets on the CellB Node host | statewalker/statewalker-platform#103 |
| Fragment secrets on the wrangler and celld hosts | statewalker/statewalker-platform#111 |
| Move only between node hosts | statewalker/statewalker-platform#112 |
| Cloudflare itself in the CI matrix (real deploys) | statewalker/statewalker-platform#113 |
| Containers on runtimes without them | statewalker/cellb.dev#233 (container pools as a service for wrangler, celld, cellb and Orange) |

These are outside what the platform uses, so nothing is filed for them now: Worker Loader is
available on every runtime but unused, and Flue's needs depend on the harness. Each would be
filed once a platform package needs it. A capability enters the platform only through a port
(ADR, decision 3).

## 6. Follow-ups (out of scope here)

- **Orange** in the matrix: statewalker/cellb.dev#330 runs the platform on it first.
- **Publishing the results** on the comparison site, [statewalker-root#278](https://github.com/statewalker/statewalker-root/issues/278).
- **Cloudflare itself** in the matrix: real deploys, statewalker/statewalker-platform#113.
- **The AI harness (Flue on DO) and containers.** The platform does not depend on them yet. When it
  does, they go through a host binding (ADR, decision 3). Their runtime gaps belong to the harness
  plan ([statewalker-root#70](https://github.com/statewalker/statewalker-root/issues/70)) and to
  cellb.dev's container pools.
