# FSM process runs are fully persistent: idempotent states, form data, data-observing triggers and recorded jobs

**Status**: accepted, 2026-12-10. The human decided the model on
[statewalker-root#687](https://github.com/statewalker/statewalker-root/issues/687) and approved the
design below, from the prototypes compared in
[the design comment](https://github.com/statewalker/statewalker-root/issues/687#issuecomment-7587468653),
with its [18 decisions](https://github.com/statewalker/statewalker-root/issues/687#issuecomment-7587494338)
as recommended ([the approval](https://github.com/statewalker/statewalker-root/issues/687#issuecomment-7589592436)).

It amends the spec of the FSM process engine
([statewalker-root#650](https://github.com/statewalker/statewalker-root/issues/650)). It replaces the
"suspend and replay" option of
[statewalker/statewalker-fsm#107](https://github.com/statewalker/statewalker-fsm/issues/107).

## Context

The engine (`@statewalker/fsm-process.core`) ran process code as long-lived JavaScript:
- a trigger or handler awaited the engine (`await ctx.ask(...)`, `await child.finished`);
- generator triggers yielded proposals over time;
- handlers returned cleanup closures.

A run waiting on a person, an agent or a child therefore held live code in memory.

On the Durable Object runtime, process code runs in a Worker Loader isolate and reaches the engine
over RPC. While code waits, the run's object holds a call or a stub into that isolate, so it can
never hibernate, and it is billed for the whole wait.

Measured on #107:
- no continuation survives hibernation, eviction or a recycled isolate;
- the only model that works there is to persist, return, and run again from data.

The same holds in a browser tab that closes, and on a Node host that restarts.

## Decision

1. **States act on data only.**
   - A handler runs on entry, over the current data (variables, files, shared data, state data).
     It may run again at any time, so it must be idempotent: it "makes it so", setting values
     rather than incrementing them.
   - A handler never awaits a person, an agent or a child.
2. **Checkpoint at every leaf entry.**
   - After each leaf entry the run's context and data are stored, and the whole state stack may be
     dropped from memory.
   - The checkpoint is a log append plus the working `snapshot.json` and `run.json` of the run
     folder. The log stays the truth.
   - Git commits of the run repository happen for versioning only: on `logTimeout`, at the end,
     and where a committed file is referenced.
   - A run reloaded from any checkpoint continues identically.
3. **Asking a person is form data.**
   - A declared ask opens as a form in the state's data. It stays restorable, with its draft,
     until the person submits.
   - The submission is a data update that a trigger observes. `Proposal.assign` binds the answer
     to variables in the same commit as the transition.
   - Actions work the same way.
4. **Triggers are idempotent observers of declared data.**
   - An **observation trigger** (`observe({ watch }, view => event | undefined)`) is a pure,
     synchronous function of the data it declares. It is evaluated on entry and whenever a write
     affects what it watches.
   - A **subscription trigger** (`subscribe({ watch }, { init, on })`) keeps a stored cursor. On
     reload it compares the current data with its cursor, so a change made while the run was
     unloaded is seen.
   - Timers are observations of the clock. Their wake-up times are recomputed on each evaluation
     and never stored.
   - Data changed outside the engine reaches it through the engine's API, or a watcher where the
     runtime has one; reload evaluates every armed trigger.
5. **Exits are persistent.**
   - A state's activation records cleanups as data (`ctx.onExit(key, kind, params)`); a declared
     exit handler is also allowed.
   - A transition is stored before its first exit, and each exit step is checkpointed. A reload
     therefore finishes an interrupted exit, re-running only the unfinished steps.
   - Cancel and terminate unwind every active state, leaf first, including cancelled children.
6. **Effects that are not idempotent by nature are recorded jobs.** These are agent calls,
   sub-process spawns, notifications and HTTP calls.
   - `ctx.job(key, request)` returns the recorded status at once.
   - A job is identified by its key plus a digest of its input. Its `started` record is written
     ahead of the effect, and it is never repeated once its outcome is recorded.
   - A job interrupted by a crash follows its declared recovery: retry (if idempotent or
     deduplicated), probe, fail, or ask.
   - On the Durable Object runtime, jobs run outside the run's object, which records the outcome
     when it is delivered.
7. **A replay-everything conformance mode runs on every runtime.** After each checkpoint it drops
   memory, reloads, re-runs every handler and evaluates every trigger again. It fails any process
   code that is not idempotent.
8. **Debug sessions and alternatives keep their meaning.** Every step is a restore point. An
   alternative branches from any checkpoint and inherits the job records before its branch point;
   "recorded or live agents" becomes "copy or drop the later job records".

9. **Only `@statewalker/fsm-process.core` changes** (the human's condition).
   - Nothing under `packages/fsm/` (`@statewalker/fsm`) changes, in any pull request of this
     work, and a check in statewalker-fsm's CI fails a pull request that touches it.
   - A change any other package seems to need is raised as `Waiting on human:` first, not made.
     This covers fsm-validator, fsm-charts, fsm-viewer, fsm-process.view.react and the explorer app.

Each new or changed stored shape (transition, cleanups, trigger records, form drafts, job records,
checkpoint) has one owner module, per
[statewalker-root#686](https://github.com/statewalker/statewalker-root/issues/686).

## Consequences

- **A waiting run holds no code, continuation or call in memory** on any runtime. A Durable Object
  hibernates mid-wait, and Node and browser hosts can unload a waiting run.
- **The process-code API changes.**
  - `ask`, `action` and `spawn` stop returning promises.
  - `ctx.signal`, `Child.finished`, cleanup closures, generator triggers and `ctx.propose` from
    long-running code are removed.
  - Authors write about twice as many lines for code that asks a person, and must follow the
    idempotence rules. The replay mode enforces them.
- **Checkpoints are cheaper than today's commits on asks**, measured per step at 1000 steps:
  - Node: 1.8–3.9 ms, against 17–41 ms;
  - Durable Object SQLite: 1.4–1.9 ms.
- **Merged tickets #652 to #667 are amended:** engine, snapshots, spawn, hitl, agents, timers,
  history and the Worker Loader shim. The amendment is listed on #650.

## Alternatives considered

- **Suspend the waiting code and replay it** (#107, option a). It works on the Durable Object
  runtime, but it keeps continuation semantics elsewhere and re-runs code up to its ask
  implicitly. The human chose explicit persistence instead.
- **Parked continuations in the loaded isolate** (#107, option b). They cannot survive
  hibernation, and while they are held they pin the object.
- **Handlers that return a desired state for the engine to reconcile.** This needs a diff rule
  for each resource and a reconcile before every checkpoint. It re-created resources during an
  exit, and it ran handlers 11 times where handlers that make it so ran 3.
- **Automatic read tracking for triggers.** It needs an async view, costing one RPC round trip
  per read across the Worker Loader, and it is not portable.
- **A git commit at every leaf entry.** At 500 steps it costs 7–34 ms per step, and the bytes
  written per step grow quadratically while the reflog is kept.
