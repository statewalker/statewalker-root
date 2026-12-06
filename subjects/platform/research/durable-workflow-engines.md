# How do durable workflow engines handle execution history, replay, versioning, timers and cancellation?

Research for `statewalker/statewalker-root#589` (Wayfinder map `statewalker/statewalker-root#586`,
"FSM process engine: execution, debugging and HITL on statewalker-fsm"). Sources read on
2026-12-06. Statements marked **(inference)** are this note's own reasoning, not a source's claim.
The documentation sites (`developers.cloudflare.com`, `docs.temporal.io`, `docs.restate.dev`) and
the GitHub API were not reachable from the session, so every source was read as a raw file from its
GitHub repository at the default branch on the read date (no commit hashes): the documentation
repositories behind those sites, the Temporal API protos, the AWS SDK's Step Functions API model,
and the source of XState and of Cloudflare's local Workflows engine. Two caveats on currency: the
`awsdocs/aws-step-functions-developer-guide` repository is an archived snapshot (it predates
Distributed Map), so Step Functions facts that it lacks come from the current API model in
`boto/botocore`; and `restatedev/documentation` may lag the live Restate docs.

## Question

We are planning an FSM process engine on hierarchical state machines (`@statewalker/fsm`). Its
prototypes commit every step of a run to git (a `.process/state.json` dump plus the step's data,
with trailers), restore any step, run alternatives on new branches, and migrate a run to a changed
definition through migration scripts; another prototype keeps a JSONL execution log and replays its
decisions ([fsm-process-prototypes-inventory](fsm-process-prototypes-inventory.md) §7). The engine
must run on the browser, CellB, CellD and workerd/Cloudflare.

For Temporal, Restate, AWS Step Functions, Camunda 8/Zeebe, XState/Stately, Inngest and Cloudflare
Workflows: how does each record a run's history, replay or restore it, treat a changed definition
for running instances, implement durable timers and cancellation (of a run and of a child), and
model child workflows at scale? What fits a hierarchical-state-machine engine whose every step may
be a git commit, and what does each approach cost on our four runtimes?

## Short answer

- **Two families.** *Code-replay* engines (Temporal, Restate, Inngest, Cloudflare Workflows) record
  a journal of the results of side-effecting calls and rebuild a run by re-executing the workflow
  function against it; the definition is code, so any change to running instances is a
  determinism problem. *Interpreted-definition* engines (Step Functions, Zeebe, XState) record
  state transitions of a definition that is data; the current state is a snapshot (the active
  states/tokens plus variables), and a changed definition is a version question, not a
  determinism question.
- **An HSM engine with a commit per step is the second family**, with a snapshot on every event:
  closer to Zeebe (event log + state, explicit migration plans) and XState (persisted snapshot,
  deep restore of children) than to Temporal. Restore-any-step and alternatives-on-a-branch are
  what Temporal *reset* and Cloudflare *restart from a step* do, but cheaper, since the snapshot is
  there and no replay is needed **(inference)**.
- **Every durable engine pins a run to the definition it started with** (Step Functions versions
  and "running executions continue to use the previous definition"; Zeebe process versions; Restate
  immutable deployments; Temporal Worker Versioning "pinned"), and offers one escape hatch:
  Zeebe's **migration plan** (element-id mapping with hard limits) is the closest to our migration
  scripts; Temporal patches and Inngest/Cloudflare step-name memoisation are code-level tricks that
  do not transfer.
- **Durable timers are always an absolute deadline in storage plus a scheduler outside the
  workflow code** (Temporal `TIMER_STARTED`/`TIMER_FIRED` events, Cloudflare's per-instance DO with
  a priority queue on the alarm, Zeebe timer events, Restate's stored timers). XState is the
  exception: its delayed events are in-memory `setTimeout`s, absent from `getPersistedSnapshot`,
  and re-armed with the full original delay. Our engine must store the deadline in the step commit
  and arm a DO alarm (one alarm per DO, so a queue).
- **Cancellation is graceful by default and recursive in the good designs.** Restate cancels the
  leaves of the call tree first, then throws in the handler so compensation runs; Temporal records
  a cancel request the code handles, and a per-child Parent Close Policy decides what children get;
  a separate hard *kill/terminate* skips compensation everywhere. In an HSM, cancel = exit the
  enclosing state, so exit actions are the compensation and children die with their parent state
  (XState's semantics) **(inference)**.
- **Children at scale get their own run and their own history**; the parent records only start
  and outcome (Temporal: own history, "a single Parent should not spawn more than 1,000" children;
  Step Functions: Map Run of child executions; Zeebe: a call activity creates a separate instance;
  Cloudflare and Inngest: an independent instance). For git: one ref (branch) per child run, the
  parent's commit recording the child id and result **(inference)**.

## 1. Temporal

**History.** A run's Event History is "a complete and durable log of everything that has happened
in the lifecycle of a Workflow Execution". Workflow code does not act directly: each Workflow Task
ends with *Commands* (schedule activity, start timer, start child…) that the service maps to
Events ([event-history.mdx]). The event types are a closed protobuf enum of 72 values
(`EVENT_TYPE_TIMER_STARTED = 17`, `TIMER_FIRED = 18`, `WORKFLOW_EXECUTION_CANCEL_REQUESTED = 20`,
`MARKER_RECORDED = 25`, `START_CHILD_WORKFLOW_EXECUTION_INITIATED = 29`, …) ([event_type.proto]).
A history is capped at **51,200 events or 50 MB** (warning at 10,240 / 10 MB), and pending
activities, children, signals and cancel requests at 2,000 each by default ([limits.mdx]).

**Replay and restore.** After a crash the Worker re-runs the workflow code against the history;
emitted Commands are compared with recorded Events and a mismatch is a *non-deterministic error*.
Adding, removing or reordering timers, activities, child starts, cancellations and the end of the
run must go through versioning ([workflow-definition.mdx]). **Reset** "terminates the current
Workflow Execution and starts a new Workflow Execution from a point you specify in its Event
History": the prefix is copied, the run resumes "with the current code", later progress is
discarded and the reason is recorded ([typescript cancellation.mdx], §Reset).
**Continue-As-New** checkpoints state into a fresh run (same Workflow Id, new Run Id, new history),
both to bound history and to move long runs onto new code ([continue-as-new.mdx]).

**Changed definitions.** Two mechanisms. *Patching*: `patched(id)` writes a marker into the
history on first execution and branches like a feature flag; on replay without the marker it
returns `false` for the rest of the run ([patching.mdx]). *Worker Versioning* (now "the default
recommendation"): each Workflow Type is **Pinned** ("guaranteed to complete on a single Worker
Deployment Version") or **Auto-Upgrade** (moves to the new target version) ([worker-versioning]).

**Timers.** Persisted; "a single Worker can await millions of Timers concurrently"; durations from
one second to years, not sub-second accurate ([timers-delays.mdx]).

**Cancellation.** Cancel is a request recorded as an event that workflow code observes (cancellation
scopes; activities need heartbeats to be cancellable); terminate is forced. A child is cancelled
when its scope is cancelled ([typescript child-workflows.mdx]); when a parent closes, each child's
**Parent Close Policy** applies: Abandon, Request Cancel, or Terminate (default)
([parent-close-policy.mdx]).

**Children at scale.** A child has its own history, so children partition big workloads (1,000
children × 1,000 activities), but "a single Parent should not spawn more than 1,000 Child Workflow
Executions"; children do not carry over a parent's Continue-As-New ([child-workflows.mdx]).

## 2. Restate

**History.** Each invocation has a **journal**: "Every state transition is logged in the
_Invocation journal_", which is also how an invocation suspends and resumes ([service protocol]).
Server side, every event is appended to **Bifrost**, a replicated log (Delos-style virtual
consensus, Flexible Paxos), before it is acted on; partition processors derive "the state of the
world" (invocations, each invocation's journal, durable promises, K/V state) into RocksDB,
snapshotted to object storage ([architecture.mdx]).

**Replay.** The runtime streams the journal entries to the SDK, which is *replaying* until it
reaches the end, then *processing*; in replay the SDK may not create entries, and each new entry
is committed by the runtime before its action ([service protocol], "Replaying and Processing").

**Changed definitions.** Deployments are immutable: a new version is a new deployment; "new
invocations are always routed to the latest service revision, while old invocations will continue
to use the previous deployment", which must stay reachable until they drain. Virtual Object state
is shared across revisions and must evolve compatibly. Fixing stuck in-flight invocations means
updating the code behind the *same* deployment, in place ([versioning.mdx]).

**Timers.** Durable sleep and delayed calls; "Restate stores and keeps track of the timers and
triggers them on time"; no built-in cron ([durable-timers.mdx]).

**Cancellation.** Cancel is recursive: Restate "tries to cancel the leaves of the current
invocation" (sleeps, awakeables, calls to other services), then throws a terminal error in the
handler where it stands so compensation runs, and the result propagates to the caller. **Kill**
stops the whole call tree without compensation; one-way and delayed calls are detached from the
tree and survive ([operate invocation.mdx]). A Workflow is a special Virtual Object with one `run`
handler, durable promises for signals, and state isolated to the execution ([ts workflows.mdx]).

## 3. AWS Step Functions

**History.** Standard executions keep an event history (`ExecutionStarted`, `TaskStateEntered`,
`WaitStateEntered`, `MapRunStarted`, `ExecutionRedriven`, …) readable with `GetExecutionHistory`
([botocore model], `HistoryEventType`), capped at **25,000 events** ("the execution will fail"),
retained 90 days; Express workflows keep none except in CloudWatch Logs, run at most 5 minutes and
are at-least-once (async) or at-most-once (sync) ([limits-overview.md], [standard-vs-express.md]).

**Restore.** No replay: the interpreter holds the state. `RedriveExecution` "continues the failed
execution from the unsuccessful step and uses the same input", keeping the results and history of
successful steps, with "the same state machine definition and execution ARN"; within Inline Map or
Parallel only the failed iterations/branches rerun, and a failed Distributed Map is redriven
through its parent ([botocore model], `RedriveExecution`).

**Changed definitions.** `UpdateStateMachine`: "Running executions will continue to use the
previous definition". `PublishStateMachineVersion` makes immutable versions (up to 1,000) and
aliases route `StartExecution` to them ([botocore model]). No migration of a running execution.

**Timers and cancellation.** A `Wait` state takes `Seconds`, `Timestamp` (RFC 3339) or a path to
either ([wait-state.md]); executions and idle time run up to one year. `StopExecution` stops a run
([botocore model]).

**Children.** A `Task` state calls `states:startExecution` to run another state machine
([nested-workflows.md]); a Distributed Map state starts a **Map Run** of child executions whose
`maxConcurrency` is "the maximum number of child workflow executions configured to run in parallel"
([botocore model], `DescribeMapRunOutput`).

## 4. Camunda 8 / Zeebe

**History.** Zeebe is a set of **stream processors** over partitioned record streams. Entities
(process instances, jobs) are state machines; a *command* is appended, checked against the
entity's state, applied, and an *event* reporting the new state is appended. "Record export solves
the history problem and the stream provides the kind of exhaustive audit log a workflow engine
needs" ([internal-processing.md]); exporters stream the records to Elasticsearch or other stores
([architecture.md]).

**Restore and repair.** No user-level replay. **Process instance modification** repairs a running
instance by terminating and activating element instances ("move the token") ([modification.md]).

**Changed definitions.** An instance is created at a version (`-1` = latest) and keeps it
([gateway-service.md], `CreateProcessInstanceRequest.version`). **Process instance migration**
moves a running instance to another definition through a *migration plan* of mapping instructions
from source element ids to target element ids; inactive parts change freely, active elements are
remapped. The command is rejected when the plan cannot apply: the number of active elements cannot
change, an element cannot map to another element type, a subprocess cannot change scope, catch
events have mapping rules, and so on ([migration.md], "Limitations").

**Timers.** BPMN timer events (date, duration, cycle): start, intermediate catch, interrupting
boundary (terminates the activity: timeouts) and non-interrupting boundary (notifications)
([timer-events.md]).

**Cancellation and children.** `CancelProcessInstance` cancels a run ([gateway-service.md]). A
**call activity** creates a separate process instance; `bindingType` picks the callee's version
(`latest`, `deployment`, `versionTag`); an interrupting boundary event on it terminates the call
activity *and* the created instance; variables propagate in and out by flags and mappings
([call-activities.md]).

## 5. XState / Stately

**History and persistence.** There is no built-in history: `actor.getPersistedSnapshot()` returns
the internal state, and `createActor(logic, { snapshot })` restores it. Persistence is **deep**:
invoked and spawned children are persisted and restored recursively; on restore "actions … will
_not_ be re-executed … However, invocations will be restarted" ([persistence.mdx]). In source,
the persisted snapshot is the snapshot's JSON fields with `context`, `children` (each child's
persisted snapshot, `src`, `systemId`) and `historyValue`; inline (unregistered) child logic
cannot be persisted ([State.ts], `getPersistedSnapshot`).

**Replay.** The docs offer **event sourcing** instead: record events through the Inspect API
(`@xstate.event`, `@xstate.snapshot`, `@xstate.microstep`, `@xstate.actor`) and replay them into a
fresh actor; it is "less prone to incompatible state" ([persistence.mdx], [inspection.mdx]).

**Changed definitions.** None: the caveats name "incompatible state" when the logic changes, and
`machine.resolveState({ value, context })` rebuilds a snapshot from a state value only
([persistence.mdx]).

**Timers.** Delayed transitions are "canceled when the state is exited" ([delayed-transitions.mdx]).
In source the system scheduler keeps `_scheduledEvents` (`source`, `target`, `event`, `delay`,
`startedAt`) beside a `clock.setTimeout`; `system.start()` re-schedules each with its original
`delay`, read from a `scheduler` key of the snapshot option, which `getPersistedSnapshot` does not
write ([system.ts], [State.ts]). So delayed events are **not durable** out of the box, and a
restored timer restarts its whole delay.

**Cancellation and children.** Stopping an actor cancels its scheduled events
(`scheduler.cancelAll(this)` in [createActor.ts]); invoked actors live and die with their state
([invoke.mdx]).

## 6. Inngest

**History.** Each step runs as "a separate HTTP request"; its result is returned to Inngest and
kept in a "managed function state store", keyed by a **hash of the step id plus a counter** (for
loops) ([how-functions-are-executed.mdx], [inngest versioning.mdx]).

**Replay.** The function is called again with the event and all prior step results, and memoised
steps return without running; the SDK interrupts the function after each new step
([how-functions-are-executed.mdx]).

**Changed definitions.** No version markers: new code applies to in-flight runs. "Completed steps
are never re-executed, even across deployments"; new steps run when discovered; a changed order
logs a warning; changing a step id forces re-execution ([inngest versioning.mdx]).

**Timers and cancellation.** `step.sleep`, `step.sleepUntil`, `step.waitForEvent` (with timeout and
correlation) ([step-sleep.mdx], [step-wait-for-event.mdx]). `cancelOn` lists events that cancel a
run (a listener is created per run), and a REST bulk-cancel takes app, function, a time range and
an expression ([cancel-on-events.mdx], [cancel-running-functions.mdx]).

**Children.** `step.invoke()` starts the callee as "a brand new run" with its own retries; default
timeout one year, and "the invoked function will continue to run even if this step times out"
([step-invoke.mdx]).

## 7. Cloudflare Workflows

**History.** A run is `run(event, step)`; `step.do(name, fn)` persists its return value (at most
1 MiB, streamed outputs aside; up to 1 GB per instance on paid plans), and "step names act as the
'cache key'" ([rules-of-workflows.mdx], [cf limits.mdx]). Cloudflare's local engine (Wrangler's
emulation, [local-development.mdx]) shows the shape: one **Durable Object per instance**
(`class Engine extends DurableObject`) with SQLite tables `states` (an event log: timestamp, group
key, target, metadata, event type) and `priority_queue`, step results in DO storage under
`${hash(name)}-${count}`, and an instance row carrying a `version_id` ([engine.ts], [context.ts]).

**Replay and restore.** The engine hibernates and "lose[s] all in-memory state"; on wake `run()`
runs again and completed steps return their cached results, so state outside steps is lost and
non-deterministic code outside steps misbehaves ([rules-of-workflows.mdx], [sleeping-and-retrying.mdx]).
`instance.restart({ from: { name, count, type } })` reuses the cached results of every earlier step
and re-runs the target and what follows; plus `pause`, `resume`, `terminate`, `delete`, `status`,
`subscribe` ([workers-api.mdx]).

**Changed definitions.** The pages read document no versioning of in-flight instances. Since steps
are cached by name and `run()` re-executes on each wake, a redeployed `run()` presumably resumes
in-flight instances with the new code, Inngest-style **(inference)**.

**Timers.** `step.sleep` / `step.sleepUntil` up to 365 days, not counted as steps; `waitForEvent`
with a timeout from 1 s to 365 days (default 24 h), fed by `instance.sendEvent`
([cf limits.mdx], [workers-api.mdx], [events-and-parameters.mdx]). Locally the engine drives sleeps
and retries from its priority queue on the DO alarm (`priorityQueue.handleNextAlarm()`, [engine.ts]).

**Cancellation and children.** `terminate({ rollback: true })` runs the registered rollback
handlers of completed steps first ([workers-api.mdx]). A child is started with
`env.CHILD.create()` inside a `step.do`; the parent does not wait, and "once the child instance is
successfully created, it runs independently from the parent" ([trigger-workflows.mdx]). Defaults:
10,000 steps per instance (up to 25,000), 50,000 concurrent instances per account, 300 creations
per second ([cf limits.mdx]).

## 8. Comparison

| Engine | History record | Restore / replay | Changed definition, running runs | Durable timers | Cancel run / child | Children at scale |
|---|---|---|---|---|---|---|
| Temporal | Event History of command results, 51,200 events / 50 MB | re-run code against history; reset = new run from an event, prefix copied | pinned or auto-upgrade per type; `patched()` markers | `TIMER_STARTED`/`FIRED` events, server-side | cancel request (graceful) vs terminate; Parent Close Policy per child | own history each; ≤ 1,000 per parent advised |
| Restate | per-invocation journal on a replicated log + RocksDB state | journal streamed to SDK, replay then process | immutable deployments; in-flight stay on old one | stored by server | recursive, leaves first, compensation; kill skips it | each call an invocation with its own journal |
| Step Functions | event list, 25,000 events, 90 days | interpreter state; redrive from failed step, same definition | runs keep their definition; versions + aliases | `Wait` state, up to 1 year | `StopExecution` | nested `startExecution`; Map Run of child executions |
| Zeebe | command/event records per partition, exported | state from the stream; modification moves tokens | instance keeps its version; **migration plan** by element id, strict limits | BPMN timer events | cancel instance; interrupting boundary kills called instance | call activity = separate instance, version binding |
| XState | none (Inspect API events if you keep them) | `getPersistedSnapshot` deep restore; or event sourcing | none ("incompatible state") | in-memory `setTimeout`, re-armed with full delay | leaving a state stops its timers and invoked actors | actor tree in one process |
| Inngest | step results keyed by hash(id)+counter | re-call function with memoised results | new code applies; memoised by step id | `sleep`, `sleepUntil`, `waitForEvent` | `cancelOn` events, bulk API | `step.invoke` = new run; survives its timeout |
| Cloudflare Workflows | step results by hash(name)+count in a DO's SQLite | `run()` re-executed on wake; restart from a named step | undocumented (inference: new code) | `sleep`/`sleepUntil`/`waitForEvent`, 365 days, DO alarm | `terminate({ rollback })` | `create()` from a step; independent |

## 9. What fits an HSM engine with a commit per step **(inference)**

- **Keep the snapshot, log the event.** Each commit holding the active state path, context and
  pending items *and* the event that caused the step is Zeebe's command→event pair with a snapshot
  at every record. It makes restore O(1) (checkout) instead of Temporal's O(history) replay, and
  needs no determinism of handler code: only handler *results* must be in the commit (the
  Inngest/Cloudflare lesson: everything outside a recorded step is lost on restore). The JSONL
  log of engine C is then derivable from `git log` trailers, not a second store.
- **Branching alternatives = Temporal reset / Cloudflare restart-from-step**, done as a new branch
  from the step commit; record the reason (Temporal records it in the new history) as a trailer.
- **Pin runs to a definition id** (the definition's commit or content hash) in every step commit,
  as Step Functions, Zeebe and Restate do. Migration stays explicit, and Zeebe's plan is the model
  for the scripts: a map from old state ids to new ones, validated before the move, refused when
  the active configuration cannot map (count of active regions, scope changes, type changes), with
  the migration itself a commit. Temporal patches and step-name memoisation do not fit: they
  assume the definition is code re-executed from the start.
- **Timers are data, not callbacks.** Store an absolute `fireAt` per pending timer in the step
  commit, as `TIMER_STARTED` does, and let the host arm one alarm for the earliest deadline
  (Cloudflare's engine keeps a priority queue behind the single DO alarm). Firing a timer is an
  ordinary event and an ordinary commit. Do not copy XState's scheduler: it loses timers on
  persist and restarts them whole.
- **Cancellation is state exit.** In an HSM, cancelling a run or a sub-process is leaving the
  enclosing state: exit actions are the compensation (Restate's graceful cancel), entered
  children and timers are torn down (XState), and a separate *kill* records the end without
  running exits (Restate kill, Temporal terminate). A per-child policy like Temporal's Parent Close
  Policy (terminate / cancel / abandon) covers detached children.
- **Children get their own run and ref.** Every engine that scales gives a child its own history;
  the parent records start and outcome only. Per child a branch (or a ref namespace) keeps the
  parent's history short; fan-outs of thousands are where Temporal's 1,000-children advice and
  Step Functions' Map Run apply, and where one git ref per child stops being cheap.
- **Bound history.** All three hosted engines cap history (51,200 events, 25,000 events, 10,000 to
  25,000 steps) and offer a "continue as new" style cut. A git history does not hit a hard cap,
  but checkout and `log` cost grow; squashing finished runs or starting a new run branch from a
  snapshot is the equivalent.

## 10. Cost on our runtimes **(inference)**

From [runtime-capabilities](runtime-capabilities.md) §2, all of Cloudflare, workerd, celld and
CellB (Node and browser) offer DO SQLite storage, DO alarms and a Workflows binding.

- **Browser (CellB in a page).** Durable state works (SQLite WASM on OPFS; git through webrun-vcs),
  but nothing runs while no tab is open: timers fire late, at the next load, which must scan
  pending `fireAt`s. Commit-per-step costs a git object write per step in OPFS, fine for HITL-paced
  runs, heavy for tight loops. A replay-from-start design would cost the most here (re-executing
  handlers on every load).
- **CellB on Node / CellD.** A run per DO maps well: the DO holds the run's SQLite state and one
  alarm drives its timer queue; git commits can be written to the run's storage or a repository
  service. celld refuses stubs across isolates and CellB between nodes
  ([fragment-do-rpc](fragment-do-rpc.md)), so parent/child signalling should be by id and
  message, not by passed stubs, which also matches the engines above (children addressed by id).
- **workerd / Cloudflare.** Same DO-per-run shape; CPU and memory limits favour short steps and
  snapshot restore over replay. Cloudflare Workflows could host the run loop (one `step.do` per
  transition, `sleepUntil` per timer), but it caches by step name, keeps up to 25,000 steps and
  documents no definition pinning or migration, so the engine would carry its own versioning on
  top, and the binding's semantics on CellB/celld are emulations. A plain DO with alarms is the
  smaller common denominator across the four runtimes.

## Answer

Durable engines split into code-replay (Temporal, Restate, Inngest, Cloudflare Workflows: a
journal of step results, determinism-bound versioning) and interpreted-definition (Step Functions,
Zeebe, XState: state snapshots and events, runs pinned to a version). A hierarchical-state-machine
engine with a git commit per step belongs to the second family: commit snapshot plus causing event
(Zeebe's model), restore by checkout, alternatives as branches (Temporal reset), runs pinned to a
definition hash with explicit Zeebe-style id-mapping migrations, timers stored as absolute
deadlines driven by one DO alarm (never XState's in-memory scheduler), cancellation as state exit
with a separate kill, and each child as its own run and branch. A DO per run with SQLite and an
alarm is available on all four runtimes; the browser alone cannot fire timers while closed.

## Sources

- Temporal docs (`raw.githubusercontent.com/temporalio/documentation/main/docs/`):
  [event-history.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/event-history/event-history.mdx),
  [limits.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-execution/limits.mdx),
  [workflow-definition.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-definition.mdx),
  [patching.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/patching.mdx),
  [continue-as-new.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-execution/continue-as-new.mdx),
  [timers-delays.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-execution/timers-delays.mdx),
  [child-workflows.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/child-workflows/child-workflows.mdx),
  [parent-close-policy.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/child-workflows/parent-close-policy.mdx),
  [worker-versioning](https://raw.githubusercontent.com/temporalio/documentation/main/docs/production-deployment/worker-deployments/worker-versioning/index.mdx),
  [typescript cancellation.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/develop/typescript/workflows/cancellation.mdx),
  [typescript child-workflows.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/develop/typescript/workflows/child-workflows.mdx),
  [typescript versioning.mdx](https://raw.githubusercontent.com/temporalio/documentation/main/docs/develop/typescript/workflows/versioning.mdx);
  API: [event_type.proto](https://raw.githubusercontent.com/temporalio/api/master/temporal/api/enums/v1/event_type.proto)
- Restate: [service protocol](https://raw.githubusercontent.com/restatedev/service-protocol/main/service-invocation-protocol.md);
  docs (`raw.githubusercontent.com/restatedev/documentation/main/docs/`):
  [architecture.mdx](https://raw.githubusercontent.com/restatedev/documentation/main/docs/references/architecture.mdx),
  [versioning.mdx](https://raw.githubusercontent.com/restatedev/documentation/main/docs/operate/versioning.mdx),
  [operate invocation.mdx](https://raw.githubusercontent.com/restatedev/documentation/main/docs/operate/invocation.mdx),
  [concepts invocations.mdx](https://raw.githubusercontent.com/restatedev/documentation/main/docs/concepts/invocations.mdx),
  [durable-timers.mdx](https://raw.githubusercontent.com/restatedev/documentation/main/docs/develop/ts/durable-timers.mdx),
  [ts workflows.mdx](https://raw.githubusercontent.com/restatedev/documentation/main/docs/develop/ts/workflows.mdx),
  [sagas.mdx](https://raw.githubusercontent.com/restatedev/documentation/main/docs/guides/sagas.mdx)
- AWS Step Functions: [botocore model](https://raw.githubusercontent.com/boto/botocore/develop/botocore/data/stepfunctions/2016-11-23/service-2.json)
  (`GetExecutionHistory`, `RedriveExecution`, `UpdateStateMachine`, `PublishStateMachineVersion`,
  `StartExecution`, `StopExecution`, `HistoryEventType`, `DescribeMapRunOutput`); archived guide
  (`raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/`):
  [limits-overview.md](https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/limits-overview.md),
  [standard-vs-express.md](https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/concepts-standard-vs-express.md),
  [wait-state.md](https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/amazon-states-language-wait-state.md),
  [nested-workflows.md](https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/concepts-nested-workflows.md)
- Camunda 8 (`raw.githubusercontent.com/camunda/camunda-docs/main/docs/`):
  [internal-processing.md](https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/zeebe/technical-concepts/internal-processing.md),
  [architecture.md](https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/zeebe/technical-concepts/architecture.md),
  [migration.md](https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/concepts/process-instance-migration.md),
  [modification.md](https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/concepts/process-instance-modification.md),
  [timer-events.md](https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/modeler/bpmn/timer-events/timer-events.md),
  [call-activities.md](https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/modeler/bpmn/call-activities/call-activities.md),
  [gateway-service.md](https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/apis-tools/zeebe-api/gateway-service.md)
- XState: docs (`raw.githubusercontent.com/statelyai/docs/main/content/docs/`):
  [persistence.mdx](https://raw.githubusercontent.com/statelyai/docs/main/content/docs/persistence.mdx),
  [inspection.mdx](https://raw.githubusercontent.com/statelyai/docs/main/content/docs/inspection.mdx),
  [delayed-transitions.mdx](https://raw.githubusercontent.com/statelyai/docs/main/content/docs/delayed-transitions.mdx),
  [invoke.mdx](https://raw.githubusercontent.com/statelyai/docs/main/content/docs/invoke.mdx);
  source (`raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/`):
  [system.ts](https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/system.ts),
  [State.ts](https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/State.ts),
  [createActor.ts](https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/createActor.ts)
- Inngest (`raw.githubusercontent.com/inngest/website/main/pages/docs/`):
  [how-functions-are-executed.mdx](https://raw.githubusercontent.com/inngest/website/main/pages/docs/learn/how-functions-are-executed.mdx),
  [versioning.mdx](https://raw.githubusercontent.com/inngest/website/main/pages/docs/learn/versioning.mdx),
  [step-sleep.mdx](https://raw.githubusercontent.com/inngest/website/main/pages/docs/reference/typescript/v4/functions/step-sleep.mdx),
  [step-wait-for-event.mdx](https://raw.githubusercontent.com/inngest/website/main/pages/docs/reference/typescript/v4/functions/step-wait-for-event.mdx),
  [step-invoke.mdx](https://raw.githubusercontent.com/inngest/website/main/pages/docs/reference/typescript/v4/functions/step-invoke.mdx),
  [cancel-on-events.mdx](https://raw.githubusercontent.com/inngest/website/main/pages/docs/features/inngest-functions/cancellation/cancel-on-events.mdx),
  [cancel-running-functions.mdx](https://raw.githubusercontent.com/inngest/website/main/pages/docs/guides/cancel-running-functions.mdx)
- Cloudflare Workflows docs (`raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/`):
  [rules-of-workflows.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/rules-of-workflows.mdx),
  [workers-api.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/workers-api.mdx),
  [sleeping-and-retrying.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/sleeping-and-retrying.mdx),
  [events-and-parameters.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/events-and-parameters.mdx),
  [trigger-workflows.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/trigger-workflows.mdx),
  [local-development.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/local-development.mdx),
  [limits.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/reference/limits.mdx);
  local engine source (`raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/workflows-shared/src/`):
  [engine.ts](https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/workflows-shared/src/engine.ts),
  [context.ts](https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/workflows-shared/src/context.ts),
  [binding.ts](https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/workflows-shared/src/binding.ts)
- Related notes: [fsm-process-prototypes-inventory](fsm-process-prototypes-inventory.md),
  [runtime-capabilities](runtime-capabilities.md), [fragment-do-rpc](fragment-do-rpc.md)

[event-history.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/event-history/event-history.mdx
[event_type.proto]: https://raw.githubusercontent.com/temporalio/api/master/temporal/api/enums/v1/event_type.proto
[limits.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-execution/limits.mdx
[workflow-definition.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-definition.mdx
[typescript cancellation.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/develop/typescript/workflows/cancellation.mdx
[continue-as-new.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-execution/continue-as-new.mdx
[patching.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/patching.mdx
[worker-versioning]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/production-deployment/worker-deployments/worker-versioning/index.mdx
[timers-delays.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/workflow/workflow-execution/timers-delays.mdx
[typescript child-workflows.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/develop/typescript/workflows/child-workflows.mdx
[parent-close-policy.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/child-workflows/parent-close-policy.mdx
[child-workflows.mdx]: https://raw.githubusercontent.com/temporalio/documentation/main/docs/encyclopedia/child-workflows/child-workflows.mdx
[service protocol]: https://raw.githubusercontent.com/restatedev/service-protocol/main/service-invocation-protocol.md
[architecture.mdx]: https://raw.githubusercontent.com/restatedev/documentation/main/docs/references/architecture.mdx
[versioning.mdx]: https://raw.githubusercontent.com/restatedev/documentation/main/docs/operate/versioning.mdx
[durable-timers.mdx]: https://raw.githubusercontent.com/restatedev/documentation/main/docs/develop/ts/durable-timers.mdx
[operate invocation.mdx]: https://raw.githubusercontent.com/restatedev/documentation/main/docs/operate/invocation.mdx
[ts workflows.mdx]: https://raw.githubusercontent.com/restatedev/documentation/main/docs/develop/ts/workflows.mdx
[botocore model]: https://raw.githubusercontent.com/boto/botocore/develop/botocore/data/stepfunctions/2016-11-23/service-2.json
[limits-overview.md]: https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/limits-overview.md
[standard-vs-express.md]: https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/concepts-standard-vs-express.md
[wait-state.md]: https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/amazon-states-language-wait-state.md
[nested-workflows.md]: https://raw.githubusercontent.com/awsdocs/aws-step-functions-developer-guide/master/doc_source/concepts-nested-workflows.md
[internal-processing.md]: https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/zeebe/technical-concepts/internal-processing.md
[architecture.md]: https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/zeebe/technical-concepts/architecture.md
[modification.md]: https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/concepts/process-instance-modification.md
[gateway-service.md]: https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/apis-tools/zeebe-api/gateway-service.md
[migration.md]: https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/concepts/process-instance-migration.md
[timer-events.md]: https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/modeler/bpmn/timer-events/timer-events.md
[call-activities.md]: https://raw.githubusercontent.com/camunda/camunda-docs/main/docs/components/modeler/bpmn/call-activities/call-activities.md
[persistence.mdx]: https://raw.githubusercontent.com/statelyai/docs/main/content/docs/persistence.mdx
[State.ts]: https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/State.ts
[inspection.mdx]: https://raw.githubusercontent.com/statelyai/docs/main/content/docs/inspection.mdx
[delayed-transitions.mdx]: https://raw.githubusercontent.com/statelyai/docs/main/content/docs/delayed-transitions.mdx
[system.ts]: https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/system.ts
[createActor.ts]: https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/createActor.ts
[invoke.mdx]: https://raw.githubusercontent.com/statelyai/docs/main/content/docs/invoke.mdx
[how-functions-are-executed.mdx]: https://raw.githubusercontent.com/inngest/website/main/pages/docs/learn/how-functions-are-executed.mdx
[step-sleep.mdx]: https://raw.githubusercontent.com/inngest/website/main/pages/docs/reference/typescript/v4/functions/step-sleep.mdx
[step-wait-for-event.mdx]: https://raw.githubusercontent.com/inngest/website/main/pages/docs/reference/typescript/v4/functions/step-wait-for-event.mdx
[cancel-on-events.mdx]: https://raw.githubusercontent.com/inngest/website/main/pages/docs/features/inngest-functions/cancellation/cancel-on-events.mdx
[cancel-running-functions.mdx]: https://raw.githubusercontent.com/inngest/website/main/pages/docs/guides/cancel-running-functions.mdx
[step-invoke.mdx]: https://raw.githubusercontent.com/inngest/website/main/pages/docs/reference/typescript/v4/functions/step-invoke.mdx
[rules-of-workflows.mdx]: https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/rules-of-workflows.mdx
[local-development.mdx]: https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/local-development.mdx
[engine.ts]: https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/workflows-shared/src/engine.ts
[context.ts]: https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/workflows-shared/src/context.ts
[sleeping-and-retrying.mdx]: https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/sleeping-and-retrying.mdx
[workers-api.mdx]: https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/workers-api.mdx
[events-and-parameters.mdx]: https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/events-and-parameters.mdx
[trigger-workflows.mdx]: https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/build/trigger-workflows.mdx
[cf limits.mdx]: https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/workflows/reference/limits.mdx
[inngest versioning.mdx]: https://raw.githubusercontent.com/inngest/website/main/pages/docs/learn/versioning.mdx
