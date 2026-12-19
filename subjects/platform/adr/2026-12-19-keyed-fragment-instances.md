# Keyed fragment instances: a fragment's own Durable Objects beyond its instance

**Status**: accepted, 2026-12-19. Decided by the human on
[statewalker-root#793](https://github.com/statewalker/statewalker-root/issues/793) (Q1–Q4, in the
project thread of 2026-12-19, recorded in the ticket's comment). It amends
[app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md) point 2
and lifts the deferral of [fsm-process-engine-as-fragment](2026-12-15-fsm-process-engine-as-fragment.md)
point 2.

## Context

A fragment has exactly one Durable Object per app runtime, its instance `<app runtime>/<fragment
id>`, in the host's one `FRAGMENT` namespace. Everything the fragment stores for that runtime lives
there, and every call to it is serialised there. The FSM fragment therefore hosts a whole engine
and all of a runtime's runs in one object: one busy or large run slows every other, and the
object's storage holds them all.

statewalker-fsm already showed the alternative on workerd (#770, prototype W2 of #768): one object
per run (`RunObject`) plus a run directory, with an engine API spanning objects
(`federatedEngineApi`) and Restart from here across objects. What was missing is a platform way for
a fragment to own objects beyond its instance.

## Decision

1. **Keyed instances of the fragment's own class** (Q1). A fragment may reach further instances of
   itself, named `<app runtime>/<fragment id>:<key>`, in the same `FRAGMENT` namespace as its main
   instance. A keyed instance is a fragment instance like the main one: the same server methods,
   its own storage, its own alarm, the same envelope. The server methods see their key as
   `ctx.key` (undefined in the main instance). No fragment declares a Durable Object class, and no
   host's configuration changes: every host already serves `FRAGMENT` by name.
   - A key is a non-empty string of at most 128 characters without `/`, chosen by the fragment (a
     run id, a document id). The colon keeps a name unambiguous: a fragment id holds neither `/`
     nor `:`, so the last segment of a name always says the fragment and the key, whatever the app
     runtime's name (core.kernel `instanceName`, `instanceOf`).
   - **Workflows and jobs** (`ctx.workflows`, `ctx.jobs`) stay the main instance's: their runs call
     the main instance back, and the job index names a fragment, not a key.
2. **Who reaches them** (Q2): the fragment's runtime half (`instance(key).server.<method>`, beside
   `server.<method>` for the main instance) and the fragment's own instances (`ctx.instances.get(key)`
   in a server method, the main one included). Every call carries the caller's envelope, as calls
   to the main instance do. Never the edge or a URL, never another fragment, not even along
   `requires`.
3. **The platform keeps a key registry** (Q3) in the main instance: a key is recorded on its first
   call, and dropped by `ctx.instances.delete(key)`, which purges that instance's storage.
   - **Removal**: when an app runtime's removal window closes, or a fragment leaves it, the purge
     reaches every registered key before the main instance.
   - **Export, import and move** walk the registry: each keyed instance's data travels with the main
     instance's, under its key.
   - **Upgrade**: a keyed instance runs the fragment's current code and migrates its own storage on
     wake, like the main instance.
   - **Alarms**: a keyed instance's alarm runs the server method `alarm` with its `ctx.key`.
4. **The FSM fragment moves its runs now** (Q4), after the platform piece: one keyed instance per
   run (key = the run id), the run directory and the library in the main instance, built on
   statewalker-fsm's federated engine API and Restart from here across objects (#770).

## Considered options

- **A fragment declares its own Durable Object classes** (`bindings.objects: [{name, class}]`,
  shaped like `bindings.workflows`). Rejected for now: each host would generate a namespace per
  class (workerd's config, CellB's and Cloudflare's wrangler configuration), and a run needs nothing
  a fragment instance lacks. It stays open for a fragment that needs its own `fetch` or WebSocket
  handling.
- **Only the main instance reaches keyed instances.** Rejected: every per-run call would take a hop
  through the main instance, which is the bottleneck this removes; access is checked in the runtime
  half anyway.
- **Keyed instances along `requires`.** Rejected: keys would become part of a fragment's public
  contract.
- **The fragment tracks its own keys.** Rejected: a missed key leaves storage that no removal
  reaches.
- **Hold until a tenant needs the scale** (the ticket's earlier recommendation). Rejected by the
  human: the engine side is already built and tested (#770).
- **A run as a Workflow instance.** Rejected: the FSM engine stays independent of the Workflows
  engine ([jobs-as-workflows](2026-12-18-jobs-as-workflows.md) decision 6), and a Workflow instance
  answers no server methods.

## Consequences

- [#954](https://github.com/statewalker/statewalker-root/issues/954) builds the platform piece in statewalker-platform: `ctx.key`, `ctx.instances`,
  `instance(key)` in the runtime half, the registry, purge, export and import, and alarms for
  keyed instances, tested on workerd and on CellB (the Node test host).
- #793 then moves the FSM fragment's runs, its acceptance criteria unchanged: #785's tests pass with
  runs in their own instances, and Restart from here works across them.
- The Jobs views and access rules are unchanged: a run's job is still `org.statewalker.fsm-process:<run>`.
