# Workflows engines: workerd's `workflows.js`, celld's engine in CellB, and the platform's hosts

Research for [statewalker-root#843](https://github.com/statewalker/statewalker-root/issues/843), 2026-12-18. Sources read: cloudflare/workerd `main` at
`12d79f4` (2026-12-16); statewalker/cellb.dev `HEAD` `a857c53` (2026-12-17, cellb 0.29.0);
statewalker/statewalker-platform `origin/main` `73dda6c` (2026-12-18). Nothing downloaded was executed.
Abbreviations: **W** = `cloudflare/workerd/src/workerd/server/workflows/workflows.js` (1,974 lines);
**C** = `cellb.dev/packages/cellb/vendor/celld/workflows.js` (1,610 lines, celld harness.js @ `8702f6d`).

## Question

The platform's long-running jobs are Cloudflare Workflows, provided by the host. What does
workerd's open-source engine implement, how does celld's engine (which CellB vendors) compare,
could CellB run workerd's engine instead, which platform hosts can give a fragment a Workflows
binding today, and can a running instance publish progress or logs?

## Short answer

- **workerd's engine is real and shipped in the platform's pinned workerd.** `/workerd/workflows.js` landed on 2026-11-13 (workerd `600ac3cc`, #8331). It is in both workerd binaries in the platform's lockfile (1.20261208.1 and 1.20261210.1, which is the catalog pin at `pnpm-workspace.yaml:144`). It is a bundled module behind `--experimental`. It has one `Engine` Durable Object per instance and a `WorkflowBinding` entrypoint. It covers more than celld: step rollbacks (saga), `terminate({rollback})`, `sensitive` output, ReadableStream step results, `subscribe()`, `createBatch`/`deleteBatch`, a test/introspection API, and a configurable step limit.
- **celld's engine is a separate implementation, not derived from workerd's (or vice versa).** It differs in structure, storage keys and error texts. Its comments call Cloudflare "upstream" and describe a different execution model: each alarm replays `run()` and a blocked step never settles. CellB vendors it unchanged. It refuses rollbacks, `sensitive`, stream results and `subscribe`. It differs from workerd on several observable points: status shape, error messages, a `"500 milliseconds"` duration it rejects, the default backoff, and how a delay function is applied.
- **CellB's conformance does not hold its workflows to workerd.** `golden-workerd-serve/workflow*.json` are recorded against real `workerd serve` 2026-11-29. Both scenarios are on the "differs" list, though: "cellb follows celld's workflow engine where workerd serve has its own" (`conformance/workerd-serve-differs.ts:18-19`). The recorded diffs are real behaviour differences.
- **CellB could plausibly host W unchanged.** Most host functions are present: sync `ctx.storage.kv`, `ctx.storage.sql`, alarms, `deleteAll`, `ctx.abort`, `waitUntil`, `getByName`, `RpcTarget`/`WorkerEntrypoint`, function stubs with `dup()`/dispose, and `Cloudflare.compatibilityFlags`. Missing: the `env` export of `cloudflare:workers`, and `ctx.props` on a Durable Object carrying a stub of the app's `WorkflowEntrypoint` class plus `workflowName`. Also missing: the wiring that workerd's `workflowsEngine` config and `cli/project.rs` do, meaning namespace `workflow:<name>`, `WORKFLOWS` JSON and storage. That makes it a port of the wiring, not of the engine. The cost is celld interop: W's storage format is not celld's.
- **No platform host gives a fragment a Workflows binding today.** `ServerContext` has no bindings or env (`core.kernel/src/fragment.ts:93-124`), and the `Fragment` manifest declares none (`:465-494`). The generated `config.capnp` has no `workflowsEngine` and no `--experimental` (`devkit.app-shell.node/src/hosts/run.ts:200-235`). The app `wrangler.jsonc` files have no `workflows`. Nothing in the platform mentions Workflows.
- **The Node local host is not CellB.** `core.host.node` is its own in-process host over `node:sqlite` stand-ins (`local-host.ts:1-13`). CellB on Node already runs the same apps through the devkit's `cellb` and `bun` hosts (`run.ts:14-17,412-420`).
- **Progress:** workerd has `instance.subscribe({cursor, filter})`, a durable, resumable feed of lifecycle and step events (`l:<id>` records). It carries step outputs, and a step that returned a ReadableStream is replayed from SQL `chunks` rows of 256 KiB. That is history at step granularity, not a live log: a stream is stored completely before its step completes. celld offers only `status()` (status, output, error).

## 1. workerd's engine (`/workerd/workflows.js`)

**Wiring.** A worker's `workflowsEngine` names an `actorClass` (the engine service's `Engine`) and one
entry per Workflow: `className`, `name`, `bindingService` (`workerd.capnp` `struct WorkflowsEngine`,
field `workflowsEngine @20`). The engine service is a Worker whose module is
`bundled = "/workerd/workflows.js"` ("Experimental", `workerd.capnp` ~l.898-907). It has a local-disk
`durableObjectStorage`, and for each Workflow a `durableObjectNamespace` named
`miniflare-workflows-<name>`. Its optional bindings are `WORKFLOWS` JSON (`steps` limit,
`retention`) and `TEST_CLOCK` (W:7-43). workerd puts the Workflow's identity in each engine actor's props:
`workflowClass` is a stub to the app's `WorkflowEntrypoint` loopback entrypoint, plus
`workflowClassName` and `workflowName` (`src/workerd/server/server/config.rs` ~l.1505-1518).
`workerd serve` writes all of this from a wrangler `workflows` entry: a service `<name>-workflows`,
and each `workflow` binding is `cloudflare-internal:workflows-api` over the entrypoint `WorkflowBinding`
with props `{workflow}` (`src/workerd/server/cli/project.rs:27-30,1305-1380`). Users write a
wrangler `workflows` entry, `binding`/`name`/`class_name`/`limits.steps`/`default_retention`, and
run `workerd serve --experimental` (`site/docs-site/content/docs/services/workflows.md`). Python
Workflows are also covered (`src/pyodide/.../workflows.py`).

**Step API** (`class Step`, W:325-343): `do(name, [config], callback, [rollback])`, `sleep(name,
duration)`, `sleepUntil(name, timestamp)`, `waitForEvent(name, {type, timeout='24 hours'})`. Config
(W:198-218): `retries {limit, delay (duration | function), backoff constant|linear|exponential}`,
`timeout`, `sensitive: 'output'`. The defaults are retries 5, 10 s, exponential, and timeout 10 minutes (W:63-66).
Backoff: linear `base*attempt`, exponential `base*2^(attempt-1)`. A delay function's return value is
used as is and must return within 5 s (W:961-993). `NonRetryableError` skips retries. Its message
is kept under `workflows_preserve_non_retryable_error_message`, otherwise it becomes
`WorkflowFatalError` (W:166-196). The step callback gets `{step:{name,count}, attempt, config}`. A rollback is
`{rollback(fn), rollbackConfig}`. Rollbacks run newest first, with their own retries, and log
`rollback_*` events (W:1138-1207). Durations accept `millisecond … year`, with month = 30 days and
year = 365 days (W:68-79, 228-235).

**Instance API** (`Engine`, W:1222-1620; binding W:1677-1962): `create(params, retention)`, `status()`
→ `{status, output ?? null, error}`, `pause`, `resume` (pending deadlines shift by the paused time), `terminate({rollback})`,
`restart({from:{name,count,type}})` (keeps history before `from`), `sendEvent({type,payload})`
(events are buffered until taken), `subscribe({cursor, filter})`, `destroy`. The binding adds `get`, `create`,
`createBatch` (≤100), `deleteInstance`, `deleteBatch` (≤100), and with `LOCAL_DEV` a testing API
(`unsafe*`: introspection, mocks, `waitForStatus`, `waitForStepResult`). The statuses are
queued, running, paused, waitingForPause, waiting, errored, terminated, complete, plus rollingBack (W:80-93).

**Execution and alarms** (W:29-43, 496-560, 1062-1074). Each instance is one DO named by its id. `run()`
runs in memory, over RPC to the user's class (`ctx.props.workflowClass.run(event, step)`, W:620).
A step that waits for 60 s or less (`REST_MS`) waits in memory. A longer sleep or event wait ends that
`run()` (`WorkflowAbortedError`), and the alarm re-runs it from the top at the deadline or when the event arrives.
Completed steps return their stored result. While user code runs, the alarm stays no further than
10 minutes ahead (`WATCH_MS`), so a crash is retried by then. A finished instance is deleted when its
retention ends (default 30 days, W:56).

**Storage per instance** (sync KV, V8-serialized): `meta`, `ord`, `logs`, `events` counters,
`s:<type>:<n>:<name>` step records, `e:<seq>` pending events, `l:<id>` history events, and `x:*`
test modifiers. A SQL table `chunks(key, attempt, i, chunk)` holds stream results (W:29-35, 646-660).

**Limits:** 10,000 steps (configurable, W:62, 762-767); step output over storage's cap gives
"Maximum allowed size is 1MiB" (W:874-880); ids ≤100 chars `[a-zA-Z0-9_][a-zA-Z0-9-_]*`; step
names ≤256 chars; batches ≤100; delay function 5 s.

**Differences from Cloudflare** (docs page above): `concurrency` and `jurisdiction` are ignored;
`schedules` and a cross-Worker `script_name` are refused; `locationHint` is ignored; there is no
REST API; `createBatch([...])` ignores retention.

## 2. celld's engine in CellB

**Wiring.** `scripts/vendor-celld.mjs` cuts the Workflows section from celld's `harness.js`, unchanged,
and wraps it as `workflowService(host)` (C:1-9). The host supplies `__cell` (the workflows map, env,
script, namespace), `__cf.exports`, `__sc_encode` (V8 serialize), `__als_get/set` (step frame),
`__alarm_set/delete`, `__registerWaitUntil` and `__ctxRun` (`src/bindings/celld-workflows.ts:1-60`).
`project/wrangler.ts:455-469,652` registers the cell class `__Workflow.<script>` under a hidden
namespace and binds `env[w.binding]`. Each instance is the cell `__Workflow.<script>` named
`<workflow>/<id>` (C:11-17, 1453-1454). It replicates like any cell, so an instance moves between
celld and CellB (`docs/services/workflows.md`; `e2e/p11f-celld-one-bucket.test.ts`).

**Execution.** Each alarm is one "drive": `run()` replays from the top in the same isolate
(`new cls(ctx, env).run`, C:1312). A blocked step returns a promise that never settles in that drive
(C:28-32, 463-527). Nothing waits in memory: every sleep, retry delay and event wait ends the drive
and arms an alarm. A `run()` that stays pending for 60 s on non-step work errors (C:51-57). One drive
runs at a time per cell (C:1093-1120).

**API:** `do` (config `retries`/`timeout`; the delay may be a function), `sleep`, `sleepUntil`,
`waitForEvent`. Instance methods: `status` → `{status, rollback: null, output?, error?}` (C:906-920),
`pause`, `resume`, `terminate`, `restart({from})`, `sendEvent`, `delete`. The binding has `create`, `createBatch` and
`deleteBatch` (≤100, C:1511-1575), and `get`. It refuses rollback handlers, `sensitive`,
`terminate({rollback})` and ReadableStream returns (C:332, 535-551, 1459-1466). There is no `subscribe`
and no testing API.

**Storage:** KV `__wf.meta`, `__wf.<generation>.step.<n>.<name>`, `__wf.<generation>.event.<seq9>`,
V8-serialized (C:362-366, 484).

**Limits:** 1 MiB for params, step return values and event payloads (C:21-22, 338-347); retry limit ≤10,000;
waits ≤365 days; event timeout ≥1 s; retention ≤30 days; step name ≤256; event type ≤100 (C:35-50).

**Side by side, observed differences:**

| | workerd W | celld C (CellB) |
|---|---|---|
| Origin | Cloudflare, Apache-2.0, in the workerd binary | denoland/celld harness.js, Apache-2.0, vendored |
| Where `run()` executes | over RPC from the engine DO to the app's entrypoint | same isolate, `new cls(ctx, env)` |
| Waits | ≤60 s in memory; longer ones end the run | every wait ends the drive (alarm) |
| Instance unit | DO `miniflare-workflows-<name>`, named by id | cell `__Workflow.<script>`, named `<wf>/<id>` |
| Step key | `s:<type>:<n>:<name>` (+ `ord`) | `__wf.<gen>.step.<n>.<name>` |
| Events | `e:<seq12>` | `__wf.<gen>.event.<seq9>` |
| History / subscribe | `l:<id>` log, `subscribe()` | none |
| Stream results | SQL `chunks` table | refused |
| Rollbacks, `sensitive` | yes | refused |
| Step limit | 10,000, configurable | none found |
| Durations | `millisecond`…`year`, space optional | `second`…`year`, space required (rejects `"500 milliseconds"`) |
| `retries` without `backoff` | exponential (merged defaults) | constant (C:634-637) |
| Delay function | its value is the delay | value × backoff factor (C:645-653) |
| `status()` | `{status, output: null, error}` | `{status, rollback: null, output?, error?}` |
| Missing instance | `instance.not_found` / `(instance.not_found) …` | `WORKFLOW_ERROR: instance does not exist` |
| Testing API | `unsafe*` with `LOCAL_DEV` | none |

**Are they related?** No shared code was found. W's comments point at Miniflare (status codes,
`miniflare-workflows-` class names) and at production's messages. C's comments point at "upstream"
docs and the pinned workers-sdk validator. These are two independent implementations of one public API.

**Could CellB vendor W instead?** W needs the following, with CellB's status for each:
- `cloudflare:workers` `DurableObject`, `RpcTarget`, `WorkerEntrypoint`: present (`project/cloudflare-workers.ts:5,17`).
- The `env` export: absent; a shim is needed.
- `ctx.storage.kv` sync with `list({prefix,start,limit})`: present (`core/storage.ts:39`, `object-host.ts:249`).
- `ctx.storage.sql`: present.
- `setAlarm`/`deleteAlarm`/`deleteAll`/`sync()`: present (`storage.ts:205-216`).
- `ctx.abort`: present (`object-host.ts:260`).
- `ctx.waitUntil`: present (`state.ts:42`).
- `ctx.id.name`: present.
- Namespace `getByName`: present (`namespace.ts:162`).
- RPC stubs for functions, with `dup()` and `Symbol.dispose`: present (`rpc-stub.ts:4-8`).
- `Cloudflare.compatibilityFlags`: present (`workerd-extensions.ts:10`).
- **`ctx.props` on a DO** carrying a `workflowClass` stub to the app's WorkflowEntrypoint, plus `workflowName`: `ctx.props` exists only for facets and `ctx.exports` (`state.ts:46-56`). Missing.
- **The wiring** that `cli/project.rs` and `config.rs` do: namespace `workflow:<name>`, `WORKFLOWS`, the binding entrypoint with props `{workflow}`, and `cloudflare-internal:workflows-api`'s `InstanceImpl` wrapper. Missing.

So adopting W means writing host wiring, not changing the engine. Costs: the celld ⇄ CellB instance
move would stop working (the formats differ), and the celld conformance goldens for workflows would
flip to workerd's.

**What CellB's conformance checks against workerd.** `conformance/record-workerd-serve.ts` runs the
same projects under real `workerd serve` 2026-11-29 and writes `golden-workerd-serve/`. For
`workflow` and `workflow-api`, CellB is excused (`workerd-serve-differs.ts:18-19`). Recorded differences:
- The status shape (`rollback: null` vs `output: null`).
- `retry` with `delay: "500 milliseconds"`: celld errors on the duration, workerd fails with "always fails".
- Not-found messages.
- The `workflow` example's status at the same moment: celld `complete`, workerd `waiting`.

CellB is checked only against celld's golden (`golden/workflow*.json`, celld 0.6.3).

## 3. The platform's hosts

- **workerd host** (`core.host.workerd` builds the Worker; `devkit.app-shell.node/src/hosts/run.ts:200-235`
  writes `config.capnp` and runs `workerd serve` without `--experimental`). The binary has the engine
  (both locked versions contain `export class Engine`, `WorkflowReplayEnd`, the `chunks` table and
  `Subscription`). Missing:
  - `--experimental`;
  - a `workflowsEngine`, an engine service with `bundled = "/workerd/workflows.js"`, its namespaces and storage, and a `workflow` binding in the generated config (or switching to `workerd serve` over a wrangler file with `workflows`);
  - an exported `WorkflowEntrypoint` class in the app Worker.
- **cloudflare host** (`wrangler dev`, Miniflare 5.20261208.1): Miniflare has its own Workflows engine
  (`miniflare/dist/src/workers/workflows/binding.worker.js`, 206 KB), not W. `cloudflareConfig`
  emits no `workflows`.
- **Node local host** (`core.host.node`): **not CellB.** It is its own in-process host: cells over
  `@statewalker/db-sqlite-do/fake` (node:sqlite), RUNTIME/FRAGMENT/PROFILE stand-in namespaces, and
  alarms on timers (`local-host.ts:1-13`). It has no Worker module, no wrangler config and no bindings, so
  Workflows would need an engine of its own. Distance to CellB: small. The devkit already runs the same
  apps on CellB in-process (`runCellb`, `run.ts:412-420`, `loadProject` over `wrangler.jsonc` whose
  `main` is `workerd/worker-node.js` = entry-workerd + Node backends, `apps/files/wrangler.jsonc`) and
  on Bun (`cellb-server.ts`). What `localHost` adds on top is test conveniences (`login`, `connect`
  over MessageChannel, `api`, `sleep`, `runAlarms`, `testApplication`).
- **browser host** (`core.host.browser/worker`): CellB 0.26.0 (which ships `celld-workflows`, verified
  in the npm tarball) runs the app's `worker.js` + `wrangler.json`. It would bind Workflows if
  `wrangler.json` had `workflows` and the Worker exported the class. Neither exists yet.
- **CellB-on-Node / Bun** (devkit): the same as the browser host.
- **Fragment side, on every host:** `ServerContext` exposes `kv`, `storage`, `alarm`, `files`, `emit`,
  `watch` and `access`, but no env and no bindings. A `Fragment` declares no bindings (compare wrangler's `workflows`).
  `FragmentDO` is one class for all fragments, built with `ctx.storage`, `RUNTIME` and alarm ports only
  (`core.host.workerd/src/worker.ts:85-96`). A fragment's server half is plain methods, not a module
  export, so it cannot be a `WorkflowEntrypoint` class without a new manifest field and build step.

## 4. Progress and logs

- **workerd:** `instance.subscribe({cursor, filter})` returns a `Subscription` whose `next()` yields
  durable history events: `workflow_*`, `step_started/completed/errored`, `attempt_*` with
  `retryDelayMs`, `sleep_*`, `wait_*` and `rollback_*`. Events have ids, so a client resumes from a cursor. The feed
  ends at a final event (W:1579-1610; `types/defines/workflows.d.ts:202-307`). `step_completed`
  carries the output (`[REDACTED]` when `sensitive`). For a ReadableStream result, the subscriber gets the stream,
  replayed from the SQL `chunks` rows (the "SQL for stream chunks", W:646-747). There is no API for
  progress within a step: a stream is read completely and stored before the step completes (W:662-711).
  Fine-grained progress therefore has to be many small steps, or a side channel such as a DO or a
  fragment `emit`. `status()` with `LOCAL_DEV` also returns `__LOCAL_DEV_STEP_OUTPUTS`.
- **celld:** only `status()` (status, output, error). There is no history or subscribe.

## Sources

- https://github.com/cloudflare/workerd/blob/main/src/workerd/server/workflows/workflows.js (+ `BUILD.bazel`); history: `600ac3cc` 2026-11-13, `1e52aefc` 2026-12-10
- workerd `src/workerd/server/workerd.capnp` (`WorkflowsEngine`, `bundled`), `src/workerd/server/server/config.rs`, `src/workerd/server/cli/project.rs`, `src/cloudflare/internal/workflows-api.ts`, `types/defines/workflows.d.ts`, `site/docs-site/content/docs/services/workflows.md`, `site/docs-site/content/examples/workflow/`, `src/workerd/server/tests/workflows/`
- cellb.dev: `packages/cellb/vendor/celld/workflows.js`, `src/bindings/celld-workflows.ts`, `src/project/wrangler.ts`, `src/project/cloudflare-workers.ts`, `src/core/{state,storage,object-host,rpc-stub,namespace,workerd-extensions}.ts`, `docs/services/workflows.md`, `conformance/{projects/workflow-api,golden,golden-workerd-serve,workerd-serve-differs.ts,record-workerd-serve.ts}`, `scripts/vendor-celld.mjs`
- statewalker-platform `origin/main`: `packages/core.kernel/src/fragment.ts`, `packages/core.host.{workerd,node,browser}`, `packages/devkit.app-shell.node/src/hosts/{run,cellb-server}.ts`, `apps/files/wrangler.jsonc`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`; local `node_modules` workerd binaries 1.20261208.1/1.20261210.1 (grepped for the bundled module), Miniflare 5.20261208.1 dist
- npm `@statewalker/cellb@0.26.0` tarball (contains `vendor/celld/workflows.js`)
