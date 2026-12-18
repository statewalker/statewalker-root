# Flue's long-running sessions, and queues for durable job steps

Research for [statewalker-root#843](https://github.com/statewalker/statewalker-root/issues/843). Date: 2026-12-18. Follows
[durable-job-steps](durable-job-steps.md) (journal + replay engines), which is not repeated here.

## Question

How does the Flue framework keep long-running agent sessions going on Durable Objects? Which of
the claims in an AI-written (Gemini) summary of Flue are true? Could queues, Cloudflare Queues or
a queue inside the object, dispatch long-running jobs and split them into steps, the same way on
workerd/Cloudflare, Node and CellB (one alarm per object, `set` replaces the earlier one)?

## Short answer

- **Flue** is `withastro/flue`, an Apache-2.0 TypeScript agent framework from the Astro team
  [1][2]. It is young and moves fast: 0.x in May 2026, 2.0.0 on 2026-07-31, stable 2.3.1 on
  2026-11-18, and **3.0.0-beta.4** on 2026-12-11, with no data carried over from 2 to 3 [3].
- Gemini's summary describes **Flue 2** well: Agents SDK fibers, a 30 s self-renewing supervisor
  wake, detached attempt fibers, leases on Node, `step.do` in durable tools [4][5][6]. **Flue 3
  replaced that engine.** It now runs on **Pi Durable** (`@earendil-works/pi-durable`, MIT,
  experimental), hosted by the Agents SDK's `PiHarness` on one Lifecycle job [7][8][9].
- Both generations use one pattern: **durable admission into a per-object queue table, then one
  wake job on the single alarm that re-arms itself as a heartbeat while work is pending.** Work is
  re-run or settled as interrupted after a crash, with a restart limit (5) [7][9].
- **Cloudflare Queues** delivers at least once, unordered, in batches of up to 100, with up to 100
  retries and a dead-letter queue. A consumer invocation gets 15 min wall time and 30 s CPU
  (5 min max) [10][11][12]. The consumer is a Worker or an HTTP pull client, not a Durable Object
  [12]. Open-source workerd has only a producer binding that forwards to a service you write
  [13]. Miniflare's broker keeps messages in memory, for development [14]. Nothing runs in a
  browser.
- **The Agents SDK `queue()`** is an in-object queue: rows in `cf_agents_jobs`, run from the one
  alarm, one item at a time in push order, retried with backoff. Each item counts its attempts
  before it runs, so an item that keeps killing the isolate is dropped after `maxAttempts` (at
  least 3) [15][16]. This is option (a), already built.
- **Step size:** a DO alarm invocation may run **15 min wall time** and **30 s CPU by default**
  (5 min max). A request has no wall limit while the caller stays connected. A deploy stops
  in-flight work that touches storage at once [17][18][19]. Keep a step well under these limits,
  and make every step idempotent.
- **Recommendation: (a).** Drain an in-object queue table in bounded slices under the one alarm,
  with a supervision wake and attempt counters. Cloudflare Queues at most as an optional
  Cloudflare-only fan-out adapter later.

## Flue

- Repository `github.com/withastro/flue`, Apache-2.0, README: "The Agent Harness Framework" [1].
  Cloudflare's blog announced first-class support ("starting with Flue") [2]. Packages
  `@flue/runtime`, `@flue/cli`, `@flue/sdk`, `@flue/react`, `@flue/vite`, `pi-durable-steps`, all
  `3.0.0-beta.4` on `main` (commit `ef08216`, 2026-12-17) [1][3].
- Targets: Node (a long-lived process; an instance closes after 10 min idle) and Cloudflare (one
  generated SQLite-backed DO class per agent, one object per instance) [20][21].
- **Flue 3 (beta)**, from the durability guide [20]: every message is stored as a **submission**
  before any model work. Pi Durable runs the work as **tasks**, one per model request and one per
  tool call. After a crash, an interrupted model request is retried as a failed attempt. A
  finished tool call keeps its result. An interrupted ordinary tool call settles as an
  "interrupted" error the model reads. A `replay: 'safe'` tool reruns, reading the memos its
  earlier run saved (`pi-durable-steps` `createSteps(ctx).do(name, fn)`). A task cut off 5 times
  in a row ends. On Cloudflare, "while work is pending, the object keeps a wake scheduled".
  Arbitrary TypeScript is not checkpointed: the code that drives an agent should use Cloudflare
  Workflows, Inngest or plain re-runs.
- **The Agents SDK side** [9]: `PiHarness` is a Lifecycle capability. It "schedules one lifecycle
  job, driven by Pi's `wake()`. While Pi has work running, the job waits on it and refreshes
  itself as a heartbeat. While Pi's tasks sleep… the job is due when the first one wakes." If the
  object is evicted, "the job is still due, so its alarm restarts the object".
- **Flue 2** (tag `v2.3.1`), from `packages/runtime/src/cloudflare/agent-coordinator.ts` [4]:
  - The wake is `schedule(0 | 30 s, '__flueWakeAgentSubmissions')`.
  - Each supervisor pass is "bounded and storage-only" and arms its successor heartbeat before any
    failable work.
  - "Attempt fibers run detached: the SDK's runFiber keepAlive holds a ≤30s durable alarm chain
    for a fiber's whole lifetime, and fiber recovery re-enters through onFiberRecovered."
  - A pass fires the attempt's abort signal at its deadline and force-settles after a 60 s grace.
  - Leases are advisory on Cloudflare, because a DO is single-threaded, and real on Node.
- **What this means for us:** Flue 2's coordinator is the pattern we need, written out in full:
  - queue rows, then a heartbeat-first bounded supervisor pass;
  - detached attempts with deadlines;
  - leases only where two owners are possible.
  
  Flue 3 moved that loop into a library (Pi) plus one Lifecycle job.

## Gemini claims

| Claim | Verdict | Source |
| --- | --- | --- |
| Builds on the Agents SDK; one SQLite-backed DO class per agent | **Confirmed** (Flue 2 and 3) | [21] "Generated Durable Objects"; [21] "built on the Cloudflare Agents SDK" |
| Uses fibers: `runFiber()` / `stash()` / `onFiberRecovered()` | **Confirmed for Flue 2** (attempt fibers stash `{submissionId, attemptId}`). **Not in Flue 3**, which uses Pi Durable tasks and a Lifecycle job | [4] lines 956–957; [3] 3.0.0-beta.1; [9] |
| "Durable Streams" append-only ledger of prompts, turns, tool outputs and settlements | **Partly confirmed.** Flue 2 kept "one append-only canonical stream per agent instance" (history, tool outcomes, settlement, recovery). "Durable Streams" was the name of its client read protocol, not of the ledger. Flue 3 stores Pi's conversations, submissions and runs in `pi_` tables | [3] 1.0.0-beta.8 and 0.10.2; [6] `database.md`; [21] |
| Durable tool steps `do(name, fn)`: at-least-once execution, once-recorded results; subagents resume within parent budgets | **Confirmed for Flue 2** (`durable: true` tools, "exactly-once-recorded, at-least-once-executed"; a delegate runs "under the parent's retry budget and timeout"). Flue 3 has the same thing as `replay: 'safe'` + `pi-durable-steps` | [3] 2.0.0; [6] `durability.md` L102; [20] |
| Self-renewing wakes run bounded supervision passes (reconcile, deadlines, start queued work); attempts run detached from the wake | **Confirmed for Flue 2** (30 s heartbeat, heartbeat armed first, detached attempt fibers, added in 2.0.1). Flue 3 keeps "a wake scheduled" through the PiHarness job | [4] lines 61–74, 286–312; [3] 2.0.1; [20] |
| Flue owns `alarm()`, `fetch()`, `onRequest()`, `onFiberRecovered()`; one alarm at a time | **Confirmed for Flue 2** (the docs say "Do not override…"). Flue 3: the generated classes "can't be extended or wrapped". One `alarm()` at a time is a platform fact | [6] `cloudflare-target.md` L250; [21]; [17] |
| Worker Cron Triggers call `dispatch(Agent, {id, message})` to enqueue work | **Confirmed** (Flue has no scheduler of its own) | [6] `schedules.md`; [21] |
| Wake-on-start, lease reconciliation, periodic lease scans for stranded work | **Confirmed for Flue 2, split by target.** Wake-on-start is the Cloudflare mechanism. Lease scans are Node only; on Cloudflare leases are advisory | [6] `durability.md` L121–140; [4] L741 |
| Mid-response steering joins at the next turn boundary | **Confirmed** (Flue 2 "join"; Flue 3 `whenBusy: 'steer'`) | [3] 2.0.0; [20] |
| `@cloudflare/sandbox` / Containers keep filesystems outside the DO heap | **Confirmed** (Flue 3 attaches a container to the agent's DO) | [6] `sandboxes/cloudflare.mdx`; [21] "Cloudflare Sandbox" |
| Workflows recommended for heavyweight multi-step orchestration | **Confirmed** (for code *outside* the agent) | [20] "Code outside the agent"; [6] `workflows.md` |
| Size timeouts and retry budgets; raise `limits.cpu_ms` | **Confirmed** | [21]; [6] `cloudflare-target.md` L114 |

One correction to Gemini: Flue 2's docs say "`queue()` is not alarm-driven" [6], but the current
Agents SDK queue **is** alarm-driven, on the Lifecycle job queue [15].

## Queues

### Cloudflare Queues (the product)

- **Delivery:** at least once, possibly more than once. Use a unique id as the idempotency key
  [10]. Order is not guaranteed [12].
- **Batching:** batches of up to 100 messages (default 10), wait up to 60 s (default 5 s);
  `sendBatch` takes up to 100 messages or 256 KB; a message is up to 128 KB [11][22].
- **Retries:** explicit ack or retry per message. The default retries the whole batch. Up to 100
  retries (default 3). Delays up to 24 h. A dead-letter queue takes messages after `max_retries`;
  without one they are discarded. Retention up to 14 days [11][12][22].
- **Consumer limits:** 15 min wall time and 30 s CPU (5 min max) per invocation; 250 concurrent
  push consumers; 5,000 messages/s per queue [22].
- **Consumers:** "each queue can only have one active consumer", a push Worker or an HTTP pull
  client [12]. A Durable Object can produce. It cannot be the consumer: the consumer Worker has to
  forward each message to the object.
- **Self-hosting:** workerd's config has `queue @15 :ServiceDesignator`, "implemented by the named
  service": a producer binding that turns sends into HTTP requests to your own service. workerd
  has no broker [13]. Miniflare's `QueueBrokerObject` implements batching, retries and DLQ for
  `wrangler dev`, but keeps messages in an in-memory array [14]. So Queues are not durable outside
  Cloudflare, and they do not exist in a browser.

### In-object queues

- **Agents SDK `queue()` / `Queue` capability** [15][16]:
  - Each item is a row in `cf_agents_jobs` before `push()` resolves, atomic with your own SQL
    writes in the same synchronous block. `id` gives idempotent enqueue.
  - "Lifecycle owns the Durable Object's queue of durable work and its single physical alarm."
    Every queue change re-arms the alarm.
  - The alarm drives due jobs in order, one at a time. It arms a **deadman pre-alarm** before each
    job, and a fallback alarm at least 30 s out while jobs remain.
  - A job returns nothing (done), `{ rescheduleAt }` or `"yield"` (run again immediately). The
    `"yield"` result is the slice primitive.
  - Attempts are counted *before* the job runs. An isolate death counts as one. After
    `maxAttempts` (at least 3) the job fails with `JobAttemptsExhaustedError`.
  - Platform failures hold the queue for 30 s at a time, up to 15 min.
  - `singleflight` and hung timeouts exist. The docs advise bounded callbacks: "Detach unbounded
    work and return."
  - It is tied to `cloudflare:workers` (previous note).
- **The pattern for our library** (Flue 2 + Lifecycle, in our terms):
  - A `jobs`/`steps` table in the object's SQLite is the queue. A write-ahead row goes in before
    each step.
  - One wake time = min(next due step, heartbeat). This is the only `setAlarm` caller, so "set
    replaces" is harmless.
  - The alarm runs a supervisor pass: re-arm first, then reconcile stale attempts by attempt count
    or lease, enforce deadlines, and start or continue steps.
  - Each slice runs one step or a bounded batch, records its result, and returns `yield` (wake
    again now) or the next due time.
  - Leases matter only on Node with a shared store. In a DO and in CellB one owner is guaranteed.
    An attempt counter, incremented before the step runs, catches steps that crash the object.

## Limits (how big a step may be)

- **CPU:** 30 s of active CPU per DO invocation (HTTP request, WebSocket message or alarm),
  configurable up to 5 min with `limits.cpu_ms`. Each incoming request resets the budget. Using
  more than 30 s between requests raises the chance of eviction [17].
- **Wall time:** no hard limit for a request or RPC while the caller stays connected. An alarm
  handler gets at most **15 min** [17].
- **Alarms:** one per object. `setAlarm` replaces the earlier one. At-least-once delivery; retried
  up to 6 times with exponential backoff from 2 s; "only one instance of `alarm()` will ever run
  at a given time" [18].
- **Eviction:** hibernation after 10 s idle when the object qualifies; otherwise eviction after
  70–140 s idle. Pending I/O, `waitUntil` and timers hold an object up to 15 min [19].
  - On a deploy, in-flight requests that touch storage are stopped immediately. During a runtime
    update they get up to 30 s [19].
  - The Agents SDK's `keepAlive()` is a 30 s alarm heartbeat, "for work measured in minutes, not
    hours" [23].
- **Storage:** 8 MB per SQLite row or value [17]. Flue 3 refuses records over 8,323,072 bytes [3].
- **Consequence:** a step should finish in well under 15 min of wall time and 30 s of CPU, and be
  safe to run twice. A step longer than that waits on something outside the object, such as a
  container, an external job or a Workflow, and polls or is signalled.

## Recommendation

1. **(a)** Our job library drains a durable queue table inside the object, in bounded slices,
   under the one alarm. Each slice is a step.
2. A heartbeat-first supervision wake reconciles interrupted attempts and enforces deadlines.
3. Attempt counters are written before each step runs. Leases are used only where two processes
   can share a store (Node).
4. The design needs only SQLite/KV + one alarm, so it runs the same on workerd, Node and CellB.
   It is the design Flue 2, the Agents SDK Lifecycle and Pi all converged on.
5. **Not (b):** Cloudflare Queues cannot be consumed by a Durable Object, give no order, have no
   self-hosted broker (workerd only forwards, Miniflare keeps messages in memory), and do not
   exist in a browser.
6. **(c) later, if needed:** a Cloudflare-only adapter may use Queues for fan-out *between*
   objects (a producer enqueues, a consumer Worker calls the target object's `enqueue`). The step
   journal and retry logic stay in the object, so the three hosts behave the same.

## Sources

1. withastro/flue repository, README and LICENSE (Apache-2.0), commit ef08216 —
   https://github.com/withastro/flue
2. Cloudflare blog, "Bringing more agent harnesses and frameworks to Cloudflare, starting with
   Flue" — https://blog.cloudflare.com/agents-platform-flue-sdk
3. Flue CHANGELOG — https://github.com/withastro/flue/blob/main/CHANGELOG.md
4. Flue v2.3.1 coordinator —
   https://github.com/withastro/flue/blob/v2.3.1/packages/runtime/src/cloudflare/agent-coordinator.ts
5. Flue v2.3.1 generated class —
   https://github.com/withastro/flue/blob/v2.3.1/packages/runtime/src/cloudflare/flue-agent-class.ts
6. Flue v2.3.1 docs (`guide/durability.md`, `cloudflare-target.md`, `schedules.md`,
   `workflows.md`, `database.md`, `ecosystem/sandboxes/cloudflare.mdx`) —
   https://github.com/withastro/flue/tree/v2.3.1/apps/docs/src/content/docs
7. Pi Durable README (MIT, experimental) —
   https://github.com/earendil-works/pi/tree/main/packages/durable
8. Pi LICENSE — https://github.com/earendil-works/pi/blob/main/LICENSE
9. Agents SDK, Pi harness ("How recovery works") —
   https://github.com/cloudflare/agents/blob/main/docs/agents/harnesses/pi.md
10. Cloudflare Queues, delivery guarantees —
    https://developers.cloudflare.com/queues/reference/delivery-guarantees/
11. Cloudflare Queues, configure queues —
    https://developers.cloudflare.com/queues/configuration/configure-queues/
12. Cloudflare Queues, how Queues works —
    https://developers.cloudflare.com/queues/reference/how-queues-works/
13. workerd config schema (`queue @15`) —
    https://github.com/cloudflare/workerd/blob/main/src/workerd/server/workerd.capnp
14. Miniflare queue broker —
    https://github.com/cloudflare/workers-sdk/blob/main/packages/miniflare/src/workers/queues/broker.worker.ts
15. Agents SDK, Queue — https://github.com/cloudflare/agents/blob/main/docs/agents/queue.md
16. Agents SDK, Durable Object lifecycle ("The job queue") —
    https://github.com/cloudflare/agents/blob/main/docs/agents/lifecycle.md
17. Durable Objects limits — https://developers.cloudflare.com/durable-objects/platform/limits/
18. Durable Objects alarms — https://developers.cloudflare.com/durable-objects/api/alarms/
19. Durable Object lifecycle —
    https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/
20. Flue 3 durability guide —
    https://github.com/withastro/flue/blob/main/apps/docs/src/content/docs/guide/durability.md
21. Flue 3 Cloudflare target guide —
    https://github.com/withastro/flue/blob/main/apps/docs/src/content/docs/guide/cloudflare-target.md
22. Cloudflare Queues limits — https://developers.cloudflare.com/queues/platform/limits/
23. Agents SDK, long-running agents and durable execution —
    https://github.com/cloudflare/agents/blob/main/docs/agents/long-running-agents.md ,
    https://github.com/cloudflare/agents/blob/main/docs/agents/durable-execution.md
