# Durable, resumable job steps on workerd, Node and the browser

Research for [statewalker-root#843](https://github.com/statewalker/statewalker-root/issues/843). Date: 2026-12-18.

## Question

Jobs on the fragment platform must keep their logs, and must run idempotently and resumably: split
into steps, so a job restarts from its last successful step after a failure or a host restart. Can
Cloudflare Workflows do this, how is it built, and what else gives persistent steps in the
Cloudflare/workerd world? Which options run the same on our three hosts (workerd, Node, a browser
tab via CellB) with only a SQLite/KV store and one alarm per object?

## Short answer

- Every engine found uses the same model: a **journal of step results keyed by step name**, and
  **replay of the job function from the top**. A finished step returns its stored result. Code
  outside steps must be deterministic. Effects inside steps run at least once, so they need
  idempotency keys.
- **Cloudflare Workflows** is built exactly on our primitives: one SQLite-backed Durable Object
  (the "Engine") per instance, with alarms for sleeps and retries [3][5].
- **workerd now ships an open-source Workflows engine** (`src/workerd/server/workflows/workflows.js`,
  Apache-2.0, experimental, `--experimental`). It is one Durable Object per instance, step records
  in the object's KV (`s:<type>:<n>:<name>`), and **one alarm set for the earliest wait** [6][7].
  This is the closest reference design to what we need, and a candidate to port to CellB.
- The **Agents SDK** has its own in-object engine, **Tasks** (`step.do`, `step.sleep`, journal in
  `cf_agents_task_runs`/`cf_agents_task_steps`, one shared alarm owned by a Lifecycle job queue),
  plus fibers (checkpoint + recovery hook), `schedule()` and `queue()` [10][11][12][13]. MIT, but
  tied to the Agent class, `cloudflare:workers` and `node:async_hooks`.
- **Restate, Inngest, Upstash Workflow** run step code on Workers, but the journal lives in their
  own server or SaaS [14][16][19]. **Temporal** workers need real Node.js [18]. **Trigger.dev**
  runs tasks in its own containers [21]. **DBOS** is an in-process library but needs Postgres [22].
- Only three designs run on "SQLite/KV + one alarm" alone: our FSM engine (already does), the
  workerd Workflows engine (portable in principle), and Agents Tasks (portable with more work).
  None of the external engines can run inside a browser tab.
- Our FSM engine already has the stronger half: write-ahead job records, idempotent `job(key)`,
  and recovery policies `retry`/`probe`/`fail`/`ask`. It uses **checkpoint at every leaf state**,
  not replay. A Workflows-style step API could be one more process kind on top of the same job
  table and alarm clock.

## 1. Cloudflare Workflows

**Programming model.** A Workflow class extends `WorkflowEntrypoint` and implements
`run(event, step)` [1]. Steps:

- `step.do(name, config?, callback)` runs a step. Config has `retries: { limit, delay, backoff }`
  and `timeout`. The result must be serializable, up to 1 MiB, or a `ReadableStream` [1].
  Rollback handlers can be registered per step [1].
- `step.sleep(name, duration)` and `step.sleepUntil(name, timestamp)`. They do not count toward the
  step limit [1].
- `step.waitForEvent(name, { type, timeout })`, default timeout 24 h; events come through
  `instance.sendEvent({ type, payload })` [1].

**Memoization and determinism.** Step names are cache keys, so they must be deterministic. State
must be built only from step results. Side effects, randomness and time go inside steps. Code
outside steps may run more than once. Steps must be awaited. Control flow may depend only on the
event and earlier step outputs. Non-idempotent effects must check whether they already happened [2].
The engine is "a game loop": a step that has run returns its memoized result [3]. In the local
engine the cache key is `hash(name)-<count>`, the count being the n-th call of that name [4].

**Limits (free / paid)** [8]: steps 1,024 / 10,000 (up to 25,000); step result 1 MiB; state per
instance 100 MB / 1 GB; CPU per step 10 ms / 30 s (up to 5 min); wall clock per step unlimited;
sleep up to 365 days; 100 / 50,000 concurrent instances; retention 3 / 7 days (up to 30). Step
timeouts should stay at or under 30 minutes; use `waitForEvent` for longer waits [2].

**Lifecycle API** [1]: binding `create({ id, params, retention })`, `createBatch` (up to 100),
`get(id)`. Instance: `pause()`, `resume()`, `terminate({ rollback })`, `restart({ from })` (from
the start or a named step), `status()`, `sendEvent()`. Status values: `queued`, `running`, `paused`,
`errored`, `terminated`, `complete`, `waiting`, `waitingForPause`, `unknown`.

**Implementation.** "Every workflow instance is an Engine behind the scenes, and every Engine is an
SQLite-backed Durable Object" [3]. An Account Durable Object tracked instances in V1 [3]. Sleeps and
retry delays use `scheduler.wait()` and Durable Object alarms. After an eviction, pending steps
"get rerun on the next lifetime of the Engine (with its cache from the previous lifetime
hydrated)", woken by an alarm set for the next transition [3]. Workflows V2 (April 2026) split the
control plane (SousChef per workflow, Gatekeeper for concurrency slots) and made the Engine the
source of truth for an instance [5]. The production engine is closed source.

**Open source and local runs.**
- `wrangler dev` runs an "emulated version of Workflows", with a local explorer [9]. The emulator is
  `@cloudflare/workflows-shared` (MIT OR Apache-2.0): an `Engine extends DurableObject` with SQLite
  tables `priority_queue` and `states` [4]. Its `handleNextAlarm()` is a TODO stub, so it does not
  wake itself from an alarm after an eviction [4].
- **workerd itself** now has a self-hosted engine, `workflows.js` (Apache-2.0, commit of
  2026-12-16, experimental) [6][7]. Design: one Durable Object per instance, named by its id. Its
  KV holds `meta`, one record per step reached (`s:<type>:<n>:<name>`), pending events (`e:<seq>`)
  and the log for `subscribe()` (`l:<id>`). SQL is used only for stream chunks. `run()` runs once in
  memory; a wait shorter than 60 s waits in memory; a longer one ends `run()` and the alarm runs it
  again from the start at the deadline. While user code runs, the alarm is set at most 10 min ahead,
  so a crash re-runs it by then. Finished instances are kept 30 days. No REST API; no `concurrency`
  or `jurisdiction` [6][7].

**Pricing** [23]: requests (instance starts), CPU time (not waiting or sleeping), storage in
GB-months, and steps executed (retries and rollbacks not counted). Paid: 10 M requests, 30 M CPU-ms,
1 GB-month and 500,000 steps per month included. Step and storage billing starts 2026-08-10.

## 2. Cloudflare Agents SDK (`agents`, MIT, v0.37.1)

- `schedule(when, method, payload)`: delay in seconds, a `Date`, or a cron string; stored in
  SQLite and run from the Lifecycle's job queue, so it survives eviction. Also `scheduleEvery`,
  `listSchedules`, `cancelSchedule` [10].
- `queue(method, payload)`: FIFO, sequential, table `cf_agents_queues`, retries with exponential
  backoff (default 3 attempts) [11].
- **Lifecycle job queue**: one timestamp-ordered table of every pending job of the object; the
  alarm loop runs due jobs and "derives the physical alarm from queue state". "Lifecycle owns the
  physical Durable Object alarm" [12]. This is the one-alarm multiplexing we need.
- **Fibers**: `runFiber`/`startFiber` register work in SQLite before it runs; `ctx.stash(data)`
  replaces a checkpoint synchronously; after eviction `onFiberRecovered` gets the last stash, since
  the closure cannot be replayed. `startFiber` takes an `idempotencyKey` [13].
- **Tasks** (experimental): "Durable replayable execution for Lifecycle Objects". Tables
  `cf_agents_task_runs` and `cf_agents_task_steps`; generation-fenced claiming; "Interrupted work
  replays: completed steps return journaled results" [12]. API: `step.do`, `step.sleep`,
  `step.sleepUntil`, `step.status`, `step.interrupted` (the step a crash left mid-run),
  `step.idempotencyKey(name)` [12][15]. "An interrupted `generate` step runs again from the
  start" [15]. Fibers are one-step Tasks [12].
- **Workflows integration**: `AgentWorkflow` and `runWorkflow()` start a real Cloudflare Workflow
  and track it in `cf_agents_workflows`; callbacks `onWorkflowProgress/Complete/Error`;
  `waitForApproval` [24].

## 3. Other durable-execution engines

- **Restate.** Handlers run on Workers as a `fetch` endpoint (`createEndpointHandler`), registered
  with a Restate server (Cloud, BYOC, or OSS) [14]. Restate records each operation and its result,
  replays the journal and skips completed steps; `run()` wraps non-deterministic work; idempotency
  keys deduplicate requests [16][17]. Server: one Rust binary, BSL 1.1; TS SDK MIT [16][25].
- **Inngest.** `serve()` from `inngest/cloudflare` is the Worker's `fetch`; needs `nodejs_compat`
  for `AsyncLocalStorage` [19]. The handler is replayed from the top with saved step results; step
  IDs are hashed into state keys; steps must be idempotent. TS SDK v4 checkpoints steps back to back
  in one request [20]. Server self-hostable as one binary (SQLite default, Redis, optional Postgres),
  SSPL with Apache-2.0 future license; SDK Apache-2.0 [26][25].
- **Temporal.** The client "is believed to work" on Cloudflare Workers, unsupported; Workers
  (the executors) need authentic Node.js and a native Rust core [18]. Needs a Temporal server.
- **Upstash Workflow.** Each step is its own HTTP call to the app, driven by QStash; results are
  stored by Upstash; Cloudflare Workers supported [19b][19c]. A local QStash dev server exists;
  production is the Upstash service [27]. SDK MIT [25].
- **Trigger.dev.** Tasks deploy as Docker images to Trigger.dev (cloud or self-hosted); long waits
  use CRIU checkpoints of the whole process [21]. Not a Workers runtime. Apache-2.0 [25].
- **DBOS (TS).** A library in the app's process; checkpoints workflow inputs and step outputs to
  Postgres; recovery re-runs pending workflows, completed steps return saved outputs; workflows
  must call the same steps in the same order; steps should be idempotent [22]. Postgres only [28].
  MIT [25].
- **DO-native libraries.** Besides Cloudflare's own two (workerd `workflows.js`, Agents Tasks),
  little exists with real usage. `avenceslau/durability` (ISC, ~60 stars, personal account of a
  Workflows engineer) offers durable operations, alarms and logs for SQLite Durable Objects; a PR
  adds a DO-local workflow SDK [29][30]. `vercel/workflow` (Apache-2.0, ~2.6k stars) has pluggable
  "Worlds" (local, Postgres, custom) but no documented Workers support [31].

## 4. The common pattern

- **Journal + replay.** Store `(step key → result)`; on resume re-run the function from the top;
  each finished step returns its record. Used by Workflows [3][6], Agents Tasks [12], Restate [16],
  Inngest [20], Upstash [19c], DBOS [22], Temporal.
- **Step keys.** Name plus an occurrence counter (`hash(name)-n` [4], `s:<type>:<n>:<name>` [6]),
  or a hashed id plus index [20]. So names must be stable and the order deterministic.
- **Determinism.** Code outside steps may run many times; it must branch only on inputs and step
  results. Random values, time and I/O go inside steps [2][22].
- **Side effects.** A step can succeed and crash before its result is stored, so it runs at least
  once. Every engine asks for idempotent steps [2][20][22]; some give a stable key per step
  (`step.idempotencyKey(name)` [12], Restate idempotency keys [16]). Agents Tasks adds
  `step.interrupted` so the code can check for evidence before redoing an irreversible step [12].
- **Checkpoint versus replay.** Checkpointing stores the state itself (Agents fibers' `stash` [13],
  Trigger.dev's CRIU image [21], our FSM snapshots). It needs no determinism, but the state must be
  serializable and a closure cannot resume. Replay stores only step results; it needs determinism
  and re-runs cheap code, but the program text is the state machine.
- **Time.** All in-object engines put sleeps, retry delays and timeouts in one ordered queue and
  arm the single alarm for the earliest entry [3][6][12].

## 5. What runs on workerd, Node and a browser tab with SQLite/KV + one alarm

- **Our FSM engine**: yes, today (EngineObject, `alarmClock`, `filesRunStore` over SQLite files).
- **workerd `workflows.js`**: needs only per-object KV, SQL for stream chunks, one alarm,
  `waitUntil`, `RpcTarget`/`WorkerEntrypoint`. Portable in principle to Node and CellB; not tested
  outside workerd; experimental; wiring between engine and user Worker is workerd config [6][7].
- **Agents Tasks / Lifecycle**: needs DO SQLite and one alarm, but imports `cloudflare:workers`
  and `node:async_hooks` (`AsyncLocalStorage`, absent in browsers) and is coupled to the Agent
  class [12]. Portable only with real work.
- **`@cloudflare/workflows-shared`**: dev emulator; alarm wake-up not implemented [4].
- **Need an external service**: Cloudflare Workflows (the platform), Restate (server), Inngest
  (server), Upstash (QStash), Temporal (server, Node worker), Trigger.dev (its platform), DBOS
  (Postgres).

### How our FSM engine compares (local reading)

Sources: `fragments/org.statewalker.fsm-process/src/engine.ts` and `@statewalker/fsm.process`
(`src/core/jobs.ts`, `core/job-records.ts`, `durable-object/clock.ts`, `durable-object/job-runner.ts`,
`history/checkpoint.ts`).

- A run is a hierarchical FSM. **At every leaf entry** the history appends to a log, then writes
  each changed instance's `snapshot.json`, then `run.json`. The log stays the truth. A run resumes
  from its last checkpoint; no code is replayed, so process code need not be deterministic.
- Effects are **jobs**: `job(key, request)` is idempotent. Identity is `sha256` of the canonical
  kind and input; the same key with new input supersedes the old generation and aborts it.
- **Write-ahead**: a `started` record is stored before the effect; `started(handle)` turns it
  `running` with a child's id; then `done`/`failed`. One file per key:
  `/runs/<run>/instances/<instance>/jobs/<key>.json`. Each attempt is recorded.
- **Recovery** of a record found `started`: `retry` (default when `idempotent` or `dedupe`),
  `probe` (executor reports whether the effect happened), `fail` (default otherwise), `ask`
  (blocked until a person chooses). Workflows only has "retry the step"; ours is richer.
- `dedupeKey` is stable across retries, like `step.idempotencyKey`. `applied` marks an outcome
  applied once, so a reload records nothing new.
- On workerd, long jobs are handed (`DEFERRED`) to a `JobRunner` object that runs them from its own
  alarm and posts the outcome back; the run object can hibernate meanwhile.
- `alarmClock` puts the engine's next timer and a "wake soon" slice onto the object's single alarm,
  the same multiplexing Workflows and Agents use. `durableObjectRunLock` keeps one engine per object.
- Gap versus Workflows: no linear "step list" API. A Workflows-style `step.do` could be a process
  kind whose steps are jobs keyed by `name#n`, reusing the job table, policies, alarm clock and
  history (which already holds the logs).

## Comparison

| Engine | Model | workerd self-hosted / Node / browser | External service needed | License |
|---|---|---|---|---|
| Cloudflare Workflows (prod) | Journal + replay, Engine DO per instance | No / No / No | Cloudflare platform | Proprietary |
| workerd `workflows.js` | Journal + replay, DO KV + one alarm | Yes (experimental) / port needed / port needed | None | Apache-2.0 |
| `@cloudflare/workflows-shared` | Journal + replay (dev emulator) | Via miniflare only / No / No | None (dev only) | MIT or Apache-2.0 |
| Agents SDK Tasks + fibers | Journal + replay; fibers: checkpoint | Yes (in an Agent) / port needed / hard (AsyncLocalStorage) | None | MIT |
| Restate | Journal + replay in server | Handlers yes / yes / no | Restate server | BSL 1.1 server, MIT SDK |
| Inngest | Replay, results held by server | Handlers yes / yes / no | Inngest server | SSPL server, Apache-2.0 SDK |
| Temporal | Event history + deterministic replay | No (client only) / yes / no | Temporal server | MIT SDK |
| Upstash Workflow | Step per HTTP call, replay | Handlers yes / yes / no | QStash (Upstash) | MIT SDK |
| Trigger.dev | Container tasks, CRIU checkpoint | No / own containers / no | Trigger.dev platform | Apache-2.0 |
| DBOS TS | In-process journal + replay | No / yes / no | Postgres | MIT |
| statewalker fsm.process | FSM checkpoint per leaf + write-ahead jobs | Yes / yes / yes (CellB) | None | MIT |

## Sources

1. https://developers.cloudflare.com/workflows/build/workers-api/
2. https://developers.cloudflare.com/workflows/build/rules-of-workflows/
3. https://blog.cloudflare.com/building-workflows-durable-execution-on-workers/
4. https://github.com/cloudflare/workers-sdk/tree/main/packages/workflows-shared (`src/engine.ts`, `src/context.ts`, `src/lib/timePriorityQueue.ts`)
5. https://blog.cloudflare.com/workflows-v2
6. https://github.com/cloudflare/workerd/blob/main/src/workerd/server/workflows/workflows.js
7. https://github.com/cloudflare/workerd/blob/main/site/docs-site/content/docs/services/workflows.md
8. https://developers.cloudflare.com/workflows/reference/limits/
9. https://developers.cloudflare.com/workflows/build/local-development/
10. https://developers.cloudflare.com/agents/api-reference/schedule-tasks/
11. https://developers.cloudflare.com/agents/api-reference/queue-tasks/
12. https://github.com/cloudflare/agents/tree/main/packages/agents/src (`tasks/tasks.ts`, `tasks/types.ts`, `lifecycle/job-queue.ts`, `lifecycle/UPSTREAM.md`, `fiber-runs.ts`)
13. https://developers.cloudflare.com/agents/api-reference/durable-execution/
14. https://docs.restate.dev/services/deploy/cloudflare-workers
15. https://developers.cloudflare.com/agents/harnesses/build-your-own/
16. https://docs.restate.dev/concepts/durable_execution
17. https://docs.restate.dev/foundations/actions
18. https://github.com/temporalio/sdk-typescript/blob/main/README.md
19. https://www.inngest.com/docs/learn/serving-inngest-functions
19b. https://upstash.com/docs/workflow/getstarted
19c. https://upstash.com/docs/workflow/basics/how
20. https://www.inngest.com/docs/learn/how-functions-are-executed
21. https://trigger.dev/docs/how-it-works
22. https://docs.dbos.dev/architecture
23. https://developers.cloudflare.com/workflows/reference/pricing/
24. https://developers.cloudflare.com/agents/api-reference/run-workflows/
25. License files: https://github.com/restatedev/restate, https://github.com/restatedev/sdk-typescript, https://github.com/inngest/inngest, https://github.com/inngest/inngest-js (packages/inngest), https://github.com/triggerdotdev/trigger.dev, https://github.com/upstash/workflow-js, https://github.com/dbos-inc/dbos-transact-ts, https://github.com/temporalio/sdk-typescript
26. https://www.inngest.com/docs/self-hosting
27. https://upstash.com/docs/workflow/howto/local-development
28. https://docs.dbos.dev/typescript/reference/configuration
29. https://github.com/avenceslau/durability
30. https://github.com/avenceslau/durability/pull/26
31. https://github.com/vercel/workflow
