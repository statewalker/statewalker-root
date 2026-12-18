# Jobs are Cloudflare Workflows, run by workerd's engine on every host we run

**Status**: accepted, 2026-12-18. Decided with the human on
[statewalker-root#843](https://github.com/statewalker/statewalker-root/issues/843) (Q1–Q18, recorded
in its comments). It supersedes the queue design of
[commands-tasks-and-jobs](2026-11-23-commands-tasks-and-jobs.md), whose `system.tasks` and
`host-jobs.node` were deleted on 2026-12-17
([projects-natures-builders-and-history](2026-12-17-projects-natures-builders-and-history.md), the
cleanup #760). Research: [durable-job-steps](../research/durable-job-steps.md),
[flue-and-queues](../research/flue-and-queues.md),
[workflow-engines-workerd-and-celld](../research/workflow-engines-workerd-and-celld.md).

## Context

The applications need long work that outlives the page: an export with progress and cancel, the
builders, the wiki's re-index. Since the cleanup, commands run and answer, and nothing else
exists: builds run in their fragment instance, keep their progress in memory and vanish when the
host restarts.

On Cloudflare, nothing keeps a Durable Object alive. One invocation gets 30 s of CPU by default
(5 min at most), an alarm handler 15 min of wall time, and a deploy cuts in-flight work. So long
work must be split into steps whose results are stored, and resumed from the last stored step.

Every durable-execution engine we read uses the same model (a journal of step results plus
replay). Cloudflare Workflows is that model on Durable Objects and alarms, and workerd now ships an
open-source engine for it (`src/workerd/server/workflows/workflows.js`, Apache-2.0, behind
`--experimental`), already inside the workerd version the platform pins. CellB runs a different,
independent engine (CellD's, vendored), and its conformance suite excuses workflows from matching
workerd. Engines that need their own service (Restate, Inngest, Temporal, Upstash, Trigger.dev,
DBOS) cannot run in a browser tab; Cloudflare Queues cannot be consumed by a Durable Object.

## Decision

1. **A job is a Workflow instance started through the platform.** Job code is a
   `WorkflowEntrypoint` written against Cloudflare's API: `run(event, step)` with `step.do(name,
   {retries, timeout}, fn)`, `step.sleep`, `step.sleepUntil` and `step.waitForEvent`; the instance
   API is `create`, `get`, `status`, `pause`, `resume`, `terminate`, `restart` and `sendEvent`. A
   command starts a job and answers with its id at once. Nothing in a job's code is
   platform-specific, so a job could run on Cloudflare's own Workflows.
2. **One engine on every host we run: workerd's `workflows.js`.** On Cloudflare itself, the same
   job code runs on Cloudflare's own Workflows (a closed engine); the Cloudflare host only declares
   the binding.
   - workerd runs it natively; the platform's workerd host configures the engine
     (`--experimental`, the engine service, its namespaces and storage).
   - CellB vendors the same file unchanged, in place of CellD's engine, and adds what it lacks to
     host it (`env` of `cloudflare:workers`, `ctx.props` on a Durable Object, the engine's setup).
     Its conformance suite holds workflows to real `workerd serve`. Instances can no longer move
     between CellD and CellB; CellD has left the target runtimes.
   - The Node test host (`localHost`) becomes CellB in-process, with its test helpers kept as a
     layer on top. Alarms then persist on Node too.
3. **Long work is split into steps by the job itself**: one build task, or one batch of rows, per
   `step.do`. A step that runs past its timeout fails and is retried under its own policy. Later, a
   step may hand work to an outside runner (a Node process, a container) and wait for it with
   `step.waitForEvent`; the engine needs nothing new for that.
4. **A fragment declares its workflows** in its manifest's host bindings,
   `bindings.workflows: [{name, class}]`, each class exported from its server module. Each host
   generates the binding (workerd config, CellB's and Cloudflare's wrangler configuration). The
   server half reaches it as `ctx.workflows.<name>`. Instance ids are scoped to the app runtime and
   the fragment, so no fragment reaches another runtime's or fragment's instances. The same field
   carries other host bindings (`bindings.loader`, statewalker/statewalker-platform#413).
5. **The platform's layer over the binding**, on a separate object so the compatible part stays
   clean:
   - **Job index**: starting an instance through the platform records it in the app runtime (id →
     fragment, starter, agent mark, title, status) for listing and for routing a cancel. The job's
     own state stays in the engine's instance and the fragment instance.
   - **Who**: the starter sees and cancels their jobs; admins see and cancel all. An agent's job
     runs as its user, is marked with the agent, and the agent cancels only its own. Logs and
     results are read through the reader's access, like any other read.
   - **Progress and log within a step**: a step gets a platform `job` object with
     `job.progress({done, total})` and `job.log(text)`, stored in the fragment instance keyed by
     the workflow instance id. Step events come from the engine's `subscribe()` (or `status()` where
     it is missing).
   - **Views**: a per-member Jobs list and a job view (progress, the log from its last stamp, the
     result, Cancel); a page that reloads catches up from the log. When a job ends, its starter is
     notified through per-member workbench notifications.
   - **Cancel**: recorded at once. A waiting job ends cancelled; a running step gets its abort
     signal, no new step starts, and the job ends cancelled when that step returns.
6. **The FSM process engine stays independent and is compatible with this API**: an FSM run can be
   driven through the same instance API (an input request maps to `sendEvent`), and a state's
   handler gets the same `step` API, implemented on the engine's own records (write-ahead jobs,
   checkpoints) with its own recovery policies (`retry`, `probe`, `fail`, `ask`). The Jobs views
   and the access rules treat FSM runs and Workflow instances alike.
7. **Not in this design**: repeating jobs (cron-like), OS processes on Node (the deleted
   `host-jobs.node`), and a task queue with subjects and fan-out. Each can come later on top of
   this one, as its own decision.

## Considered options

- **Our own small step library** (journal plus replay in the instance's SQLite, an API shaped like
  Workflows). Rejected by the human for one shared engine: CellB's goal is full compatibility with
  workerd, so it should run workerd's implementation.
- **Jobs as FSM process runs.** Rejected: a run is heavier than a progress bar and a log, and the
  FSM fragment sits above the core. The FSM engine offers the same API instead (decision 6).
- **Keep CellD's engine in CellB.** Rejected: it differs from workerd in behaviour (default backoff,
  delay functions, durations, status shape, errors) and lacks `subscribe`, rollbacks, `sensitive`
  outputs and stream results.
- **The Agents SDK's Tasks, Flue's or Pi Durable's engines.** Rejected: tied to the Agent class or to
  an agent stack, and to `node:async_hooks`, which a browser lacks. They confirmed the pattern: an
  in-object queue, one wake that owns the alarm, attempts counted before each step.
- **Cloudflare Queues** to dispatch work. Rejected: no Durable Object consumer, no order, no durable
  self-hosted broker, nothing in a browser.
- **External engines** (Restate, Inngest, Temporal, Upstash, Trigger.dev, DBOS). Rejected: each
  needs a service of its own.
- **A hard stop on cancel.** Rejected: impossible inside a Durable Object.

## Consequences

- The spec built from #843 orders the work bottom-up: cellb.dev (the engine switch and its
  conformance), statewalker-platform (the workerd host's engine, CellB as the Node test host, the
  bindings field and `ctx.workflows`, the job layer), the ports (the notes export, the builders on
  steps, the wiki's re-index statewalker/statewalker-platform#323), and statewalker-fsm (the
  compatible API).
- `GLOSSARY.md` defines job, workflow and workflow step anew; the queue terms (task, subscription,
  lease, processor) stay for `@statewalker/shared-tasks` and any queue built on it.
- Per-member workbench notifications arrive first with statewalker/statewalker-platform#415.
