# What do the five prototypes share, and where do the three engines diverge?

Research for `statewalker/statewalker-root#588` (Wayfinder map `statewalker/statewalker-root#586`,
"FSM process engine: execution, debugging and HITL on statewalker-fsm"). Sources read on
2026-12-06 from `statewalker/statewalker-fsm`, branch `protos`, at commit
`057ef4d2db9b50510b6ef9362fa86632f021b2de` (a detached worktree of `origin/protos`; nothing was
run). Paths are given as `protos/<path>:<line>` at that commit. Statements marked **(inference)**
are this note's own reasoning, not the code's or its READMEs' claim.

## Question

Inventory `protos/` on the `protos` branch: the three engines (`process-with-history/engine`,
`process-explorer/src/engine`, `process-explorer-a2ui/src/core/engine`), their contracts, handler
layers, event gates, sub-processes and workers, history (git dumps against the JSONL execution log
and its replay layer), input requests, the agent layer, A2UI streaming, and what the debugger
(`process-debugger-ui`) and layout (`process-ui-layouts`) UIs read. For each concept: which engines
have it, how they differ, which version is ahead, and which Node-only APIs it uses. Then map the
parts onto candidate modules (process format, execution core, history and replay, debugging, HITL,
agent adapters, views) and list the entanglements to cut.

## 1. The five prototypes and how they depend on each other

| Prototype | Language | What it is | Engine it runs |
|---|---|---|---|
| `process-with-history` | TS, Node ≥ 22.18, no bundler | engine + two sample processes (`metrics-analysis`, `template-build`), agents through a CLI, a git commit per step, restore, alternatives, migrations (`protos/process-with-history/README.md:1-59`) | its own (**engine A**) |
| `process-explorer` | JS, one HTML page | explicit FSM stages with handler layers (actions, triggers, UI, autopilot, viz), a chart and a removable debugger, one product-report package (`protos/process-explorer/README.md:1-31`) | its own (**engine B**) |
| `process-explorer-a2ui` | TS | the explorer rebuilt as a backend that only streams A2UI messages, and a React/shadcn view; browser-only or browser-server (`protos/process-explorer-a2ui/README.md:1-66`) | its own (**engine C**) |
| `process-ui-layouts` | TS/React | four arrangements (chat, document, process, graph) of one live run | engine B, by relative import (`protos/process-ui-layouts/src/process/store.ts:10-12`) |
| `process-debugger-ui` | TS/React | six debugger UIs (A–F) over recorded runs; F executes and records real runs | engine C, by relative import (`protos/process-debugger-ui/src/live/execution.ts:12-27`) |

The root README states the two sibling imports and that moving a prototype breaks them
(`protos/README.md:8-21`, `:61-62`). All of them depend on `@statewalker/fsm` through the
workspace; A also on `fsm-validator` and `fsm-charts`, B and C on `fsm-charts/layout`, C on
`@statewalker/webrun-streams-ws` (`protos/process-with-history/engine/types.ts:3`,
`protos/process-explorer/src/explorer/chart.js:2`,
`protos/process-explorer-a2ui/src/a2ui/ws-port.ts:6`).

**There are two engine lineages, not three.** Engine C is a typed port of engine B: the header
comments, `configAt`, `resolveChain`, `ProcessEngine`, `Run`, the layer factories and `loadProcess`
match line for line (`protos/process-explorer/src/engine/runtime.js:1-233` against
`protos/process-explorer-a2ui/src/core/engine/runtime.ts:1-314`;
`protos/process-explorer/src/engine/layers.js` against
`protos/process-explorer-a2ui/src/core/engine/layers.ts`). Engine A shares no code with them.

## 2. Contracts

| | Engine A | Engines B / C |
|---|---|---|
| Contract file | `contract/context.ts`, **types only**, the one thing a process may import (`protos/process-with-history/contract/context.ts:1-3`) | B: the package object's shape in a comment (`protos/process-explorer/src/engine/load.js:13-17`); C: `ProcessPackage` in `types.ts` (`protos/process-explorer-a2ui/src/core/engine/types.ts:86-121`) |
| A process is | a folder: `process.fsm.json`, `triggers/`, `handlers/<layer>/`, `prompts/`, `scripted/`, `lib/`, `migrations/`, loaded by convention and dynamic `import()` (`protos/process-with-history/engine/loader.ts:1-9`, `:57-109`) | an object: `levels` (`{root, processes}` per model level), `newWorld()`, `createServices()`, `handlers: {actions, triggers, intents, autopilot, ui, layouts?}`, `endedWidgets?`, `describeWorld?` (`types.ts:36-42`, `:86-121`) |
| A handler gets | `ProcessContext`: `state` (its declared I/O and events), `event`, `attempt`, `visits`, `previousReason`, `vars`, `files`, `changes`, `result`, `record`, `ask`, `log`, `signal` (`context.ts:71-96`) | `Scope`: `run`, `explorer`, `entry`, `key`, `path`, `config`, `isLeaf`, `world`, `item`, `abortSignal`, `emit`, `signal`, `onSignal`, `output`, `changed`, `await`, `spawn` (`protos/process-explorer-a2ui/src/core/engine/runtime.ts:544-617`) |
| Run state | workspace files plus `vars` (`.process/vars.json`) (`protos/process-with-history/engine/workspace.ts:73-79`) | one mutable `world` object per engine, shared by every run (`runtime.ts:210`, `:361-363`) |
| State config fields | fsm-validator's config plus `trigger`, `inputs`, `outputs`, `agent`, `description`, `outcome`, and `events` as name → sentence (`protos/process-with-history/engine/types.ts:19-26`, `context.ts:12-24`) | `label`, `summary`, `goal`, `outcome`, `actor` (`"user"` marks a stop), `process` (sub-process key(s)), and `events` as name → `{source, trigger, condition, label}` (`types.ts:12-33`) |

The two `events` shapes are incompatible (a string against an object), and the debugger has a
third shape, `ProcessNode` with `children`, `spawns`, `perItem`, filled from C's configs by a
converter (`protos/process-debugger-ui/src/process/model.ts:8-23`,
`protos/process-debugger-ui/src/multi/hfsm.ts:1-40`).

Engine A checks the folder against the chart: fsm-validator's rules plus P1–P6 (every leaf has a
trigger, triggers yield only declared events by a static scan, handler and prompt names match
states, a worked state declares an output, paths stay in the workspace, process code imports
nothing from the engine) (`protos/process-with-history/engine/validate.ts:4-10`). C enforces one
dependency rule by test: nothing in `src/` imports `src-processes/`
(`protos/process-explorer-a2ui/test/boundary.test.ts`). B has no check.

**Ahead:** A, for a written, types-only contract and validation; C, for a contract that covers UI
and sub-processes. Neither has both **(inference)**.

## 3. How each engine drives `@statewalker/fsm`

- **A** calls `startProcess(context, config, factory, initialEvent)`. For each state the factory
  returns two stage handlers: one whose result is the exit cleanup, and one async generator that
  runs the state and yields the events to dispatch. A composite's generator yields nothing and
  holds its children until it is left (`protos/process-with-history/engine/runtime.ts:241-250`,
  `:258-315`, `:373-384`).
- **B / C** create `new FsmProcess(config)` per run, hook `onStateCreate` → `onEnter`/`onExit`,
  and call `fsm.dispatch(event)` when a proposal is committed
  (`protos/process-explorer/src/engine/runtime.js:270-281`, `:537-552`;
  `protos/process-explorer-a2ui/src/core/engine/runtime.ts:373-410`, `:673-690`).

So A lets the FSM pull events out of the state's generator, while B/C push events in from outside.
That is the root of every later difference: A can only run forward, B/C can hold an event before
it reaches the FSM **(inference)**.

## 4. Handler layers

| | Engine A | Engines B / C |
|---|---|---|
| Shape | `Layer = {name, handlers?: {[stateKey or "*"]: StateHandler}, setup?(runtime)}` (`protos/process-with-history/engine/types.ts:37-41`) | `Layer = {id, label, description, enabled, handlersFor(scope) → handler[]}` (`protos/process-explorer-a2ui/src/core/engine/runtime.ts:155-161`) |
| Order | observers (`beforeLayers`), the process's `handlers/<layer>/` in folder order, then agent or scripted layer, input providers, extras, git-dump last (`runtime.ts:136-140`, `protos/process-with-history/engine/index.ts:50-62`) | the order of the layer list: viz, actions, triggers, ui, autopilot (`protos/process-explorer-a2ui/src/core/engine/load.ts:33-44`) |
| Handler result | nothing, or an exit function (`context.ts:102-104`) | nothing, a cleanup, a promise of either, or an async iterator of `{event, facts}` (`runtime.ts:493-527`) |
| Runs | once on entry, sequentially, a throw fails the state (`runtime.ts:358-371`, `:439-444`) | on entry for each enabled layer; layers switch on or off mid-run and attach to or detach from every state on the stack (`runtime.ts:470-474`, `:476-491`) |
| Engine hooks | `setup` subscribes to a bus: `process:start`, `state:enter`, `state:exit`, `stage:end`, `input:request`, `input:response`, `transition`, `step:end`, `log`, `process:end`; may register input providers or replace triggers (`types.ts:72-127`) | none: observers read the engine through `onChange` (a microtask-batched notification) and its public fields (`runtime.ts:301-313`) |

Layer kinds that exist:

- A: process handler layers, agent layer, scripted stand-ins, console logger, JSONL journal, live
  chart, git-dump, input providers (`protos/process-with-history/engine/layers/index.ts:13-97`).
- B/C: actions (post signal `done`), triggers (signals → events), ui (mount widgets), autopilot (a
  scripted user acting through intents), viz (active states and trail); C adds the replay layer
  (`protos/process-explorer-a2ui/src/core/engine/layers.ts:30-183`,
  `protos/process-explorer-a2ui/src/core/recording/recorder.ts:337-379`).

Both keep handlers out of the process code they serve: A by folder convention, B/C by maps keyed
by state in the package. Both give every state an abort signal fired on exit
(`context.ts:94-95`; `runtime.ts:559`).

## 5. Triggers and event gates

"Gate" means two different things here.

**A's gate is validation.** A leaf runs: required inputs checked, declared outputs snapshotted
(hash + mtime, variable values), handlers run, outputs diffed into `ctx.changes`, then the trigger
(an async generator over the context) yields events. An undeclared event, a throw, or a trigger
that ends without yielding becomes the failure event with a reason; a failure while handling a
failure stops the run (`protos/process-with-history/engine/runtime.ts:402-505`,
`protos/process-with-history/engine/observe.ts:12-66`). The trigger decides from files, vars,
`changes` and `result`, never from what an agent claims (`README.md:143-148`). Each event is
recorded in `event.json`, and `step:end` fires before the event is dispatched.

**B/C's gate is execution control.** Actions post signals, triggers map a signal to
`{event, facts}`, and `scope.emit` calls `propose`: the event is resolved against the chart
(state, event) → (\*, event) → (state, \*) → (\*, \*), bubbling up through final states; an event
no transition takes is logged as `ignored`; a run in debug mode holds the proposal in `pending`,
otherwise it is committed (`protos/process-explorer-a2ui/src/core/engine/runtime.ts:121-153`,
`:624-641`). `pause`, `resume`, `step`, `force` and breakpoints all act at this point
(`:287-299`, `:643-671`). Facts travel with each event for the debugger.

C is ahead of B on one point: entering the first state is itself a proposal (`Start`), held when
the run starts paused, so a loaded process has run nothing
(`protos/process-explorer-a2ui/src/core/engine/runtime.ts:383-410`); B dispatches `""` at once
(`protos/process-explorer/src/engine/runtime.js:280`).

A has no pause, no hold and no forced events. B/C have no declared-event check (a trigger may
propose any event the chart takes), no input/output checks and no failure routing
**(inference, from the code read)**.

## 6. Sub-processes and workers

Only B and C have them. A state's config names a sub-process (`process`), and its action calls
`scope.spawn(processKey, items, labelOf)`: one child `Run` (its own `FsmProcess`) per item, in
parallel, stopped when the parent state exits, awaited by the parent
(`protos/process-explorer-a2ui/src/core/engine/runtime.ts:594-615`;
`protos/process-explorer-a2ui/src-processes/product-report/handlers/actions.ts:427`, `:516`,
`:609`). Children inherit the engine's pause and its breakpoints, which are state paths of one
config and so hit every worker of that type (`runtime.ts:202-207`, `:449-453`).

A runs one FSM per run; parallel tabs are listed as a follow-up
(`protos/process-with-history/docs/plan.md:89-96`). **C is ahead** (typed `process?: string |
string[]`, `types.ts:27-29`).

## 7. History: git dumps against the execution log

Two designs that answer different questions.

**A: a git commit per step, resumable from any step.** The `gitDumpLayer` commits at start, at
every `step:end` and at the end, each commit holding the step's data, `.process/state.json`
(`ProcessDump`: definition reference, step, resume point, entered events, counters, vars), the
stage record, the journal, the log and the chart, with trailers naming step, state, event and
definition (`protos/process-with-history/engine/layers/git-dump.ts:39-110`,
`protos/process-with-history/contract/context.ts:122-157`,
`protos/process-with-history/docs/dumps.md`). `resumeProcess` checks out a step on a new branch,
commits edited inputs as an `edit` commit, migrates the dump when the definition changed
(versioned `migrations/*.ts`, an automatic remap, or an agent-written migration), and runs on
(`protos/process-with-history/engine/resume.ts:39-114`,
`protos/process-with-history/engine/migrate.ts:1-14`). Resume enters the chart along the dumped
stack through an extra `$resume` initial transition in each composite, and the leaf re-yields its
dumped event without running (`protos/process-with-history/engine/runtime.ts:55-72`, `:386-400`).
A separate JSONL journal (`journalLayer`) writes every bus event but is not read back
(`protos/process-with-history/engine/layers/index.ts:72-97`).

**C: a JSONL execution log, replayable from the start.** The `Recorder` writes `run`, `instance`
(id `Key` or `Key#item`, its initial data), `step` (instance, event, `by`, facts, path before and
after, top-level data keys changed), `action` (an intent with its arguments, or a forced event,
keyed by instance, path and visit), `layer` and `end` lines
(`protos/process-explorer-a2ui/src/core/recording/log.ts:9-79`). A log rebuilds a run without the
engine (the debugger's `RunBuilder`, `protos/process-debugger-ui/src/live/log.ts`), and
`createReplayLayer` re-executes it from the start by performing the logged actions in the same
states and visits; `compareLogs` reports the first divergence per instance
(`recorder.ts:337-379`, `log.ts:89-108`).

| | A (git dumps) | C (execution log) |
|---|---|---|
| Unit | a leaf step of one FSM | a committed event of any run, workers included |
| Restart point | any step, on a branch, with edited inputs or a changed definition | the start only |
| Data captured | every workspace file, by commit | top-level keys of `world` (root) or `item` (worker), as JSON |
| User decisions | input request and response files per stage | `action` lines, replayable |
| Definition identity | content hash, git commit/tree, embedded copy when needed (`protos/process-with-history/engine/definition.ts:29-97`) | package key and level id only |
| Migration | yes | no |

**Neither is ahead overall:** A is ahead on persistence, resume and migration; C on multi-instance
recording and deterministic replay of human decisions **(inference)**. B has neither.

## 8. Input requests (HITL)

- **A: a request routed to a provider.** A handler calls `ctx.ask({kind, prompt, payload, files?,
  role?})` with kinds `questions`, `approval`, `files`; the engine asks the last-registered
  provider that accepts it, emits `input:request`/`input:response`, and records both in the stage
  folder (`protos/process-with-history/contract/context.ts:55-68`,
  `protos/process-with-history/engine/runtime.ts:202-210`, `:347-352`). Providers: scripted (by
  `state:kind`, state or kind), terminal (`node:readline`), and an agent answering in a person's
  place (`protos/process-with-history/engine/inputs/providers.ts:15-137`). The handler awaits the
  answer, so the state blocks inside its handler.
- **B/C: a user stop is a state.** A state with `actor: "user"` shows widgets flagged `stop`; a
  control calls an intent (a function of the world), which posts signal `intent`, which the
  state's trigger maps to an event (`protos/process-explorer-a2ui/src-processes/product-report/models.ts:303`,
  `.../ui/widgets.ts:73-75`, `.../handlers/triggers.ts:17-19`,
  `protos/process-explorer-a2ui/src/core/engine/layers.ts:15-27`). The autopilot and the replay
  layer act through the same intents, so a headless run "presses the same buttons a person would"
  (`protos/process-explorer/README.md:80`). The debugger may also force the event.
  `process-ui-layouts` adds a chat that sends text to a `steer` intent; there is no LLM
  (`protos/process-ui-layouts/README.md:36-40`, `protos/process-ui-layouts/src/process/store.ts:182-198`).

A's request is data a provider can answer anywhere (terminal, agent, script); B/C's stop is a UI
widget plus intents plus a trigger, with no request object. A unified HITL module would need A's
request (kind, payload, role, files) and B/C's non-blocking stop (the run waits in a state, any
channel may answer, the answer is logged and replayable) **(inference)**.

## 9. The agent layer

Only A has one. Every state with `prompts/<State>.md` gets a handler that builds a stage prompt
from the state's description, outcome, declared inputs (with whether each exists), outputs, the
previous rejection reason and the prompt file; calls an `AgentCli` in the workspace; records prompt
and reply; keeps only declared output variables; sets `ctx.result`
(`protos/process-with-history/engine/agents/agent-layer.ts:22-61`). `AgentCli.invoke` has two
implementations: `ClaudeCli` (`claude -p --output-format json`) and `CommandCli` (any command line,
prompt on stdin or in `{promptFile}`), both through `child_process.spawn`
(`protos/process-with-history/engine/agents/cli.ts:19-22`, `:34-96`, `:103-134`, `:138-169`). With
`agent: "scripted"`, `scripted/` replaces it for offline tests (`index.ts:46-49`).

In B/C, "agent" is only an `actor` value and an event `source` in the models; the work is done by
fake services (`protos/process-explorer-a2ui/src-processes/product-report/models.ts:168`,
`.../services/fake-services.ts`).

## 10. A2UI streaming

Only C, and the debugger reuses it. The backend authors whole component trees and a
`SurfaceWriter` sends only the components whose JSON changed; the view applies them in a
`SurfaceStore` and renders a shadcn catalog. Messages are A2UI v0.9's shape, trimmed:
`createSurface` (plus a `slot` extension), `updateComponents`, `updateDataModel`,
`deleteSurface` one way, `action` the other, with no RPC
(`protos/process-explorer-a2ui/src/a2ui/protocol.ts:1-44`,
`protos/process-explorer-a2ui/src/a2ui/surface-writer.ts`). The transport is a
`MessagePortLike`: a `MessageChannel` in one page, or a WebSocket through `webrun-streams-ws` and
`jsonPort` (`protos/process-explorer-a2ui/src/a2ui/port.ts:8-55`,
`protos/process-explorer-a2ui/src/a2ui/ws-port.ts`). The debugger UI itself is a surface author:
`views.ts` turns engine state into the toolbar, debugger, chart, inspector and workspace trees,
and `ExplorerBackend` handles `dbg.*` and `intent` actions
(`protos/process-explorer-a2ui/src/core/debugger/explorer-backend.ts:47-367`,
`protos/process-explorer-a2ui/src/core/debugger/views.ts:167`, `:227`, `:828`, `:869`, `:1042`).
Process widgets are A2UI trees from `ui.ts` builders, with no React
(`protos/process-explorer-a2ui/src/core/engine/types.ts:60-68`).

B's widgets render HTML strings with `[data-host]` placeholders for React hosts
(`protos/process-explorer/README.md:88-91`); A has only a self-refreshing `chart.html`
(`protos/process-with-history/engine/layers/chart.ts`). **C is ahead.**

## 11. What the two UI prototypes read

**`process-debugger-ui`** (`protos/process-debugger-ui/README.md`):

- Variants A–E read one synthetic recorded run of its own `ProcessNode` model
  (`protos/process-debugger-ui/src/process/product-report.ts:368`); a step is one event, and
  stepping back is free because it replays, not drives (`README.md:28-37`). Breakpoints on state
  entry or event, with a JavaScript condition over the data evaluated with `new Function`
  (`protos/process-debugger-ui/src/debugger/session.ts:16-72`).
- Variant F reads multi-instance runs (`Run` with `instances`, merged `steps`, per-step
  `snapshots`) from three sources: scripted runs (`src/multi/product-report-runs.ts`), C's package
  levels as definitions without steps (`src/live/catalog.ts:6-12`, `src/multi/hfsm.ts`), and live
  executions of C's engine with C's layers, `Recorder` and replay layer, grown through C's log
  lines (`src/live/execution.ts:64-121`). It holds C's engine in debug mode and steps it
  (`execution.ts:163-189`). Logs live in `runs/*.jsonl` through the dev server's `GET`/`PUT /runs`
  (`src/live/store.ts`).
- The process UI window renders C's `workspaceView` through C's `SurfaceWriter` over a
  `BroadcastChannel` (`src/live/process-ui.ts:7-29`, `src/live/process-ui-window.ts`).

**`process-ui-layouts`** reads engine B and B's product-report package directly: `loadProcess`,
`configAt`, `stateLabelOf`, the UI layer's `mounted` list, `world`, intents
(`protos/process-ui-layouts/src/process/store.ts:10-12`, `:81`, `:93-99`), B's `chart.js` and
`panels.js` HTML (`protos/process-ui-layouts/src/widgets/process.tsx:9-10`) and B's
`portable-text.js` (`src/widgets/report.tsx:24`). It renders with React and assistant-ui, not A2UI.

So the layouts sit on the older lineage while the debugger sits on the newer one **(inference)**.

## 12. Node-only APIs, by part

| Part | Node-only APIs |
|---|---|
| A: workspace (files, globs, hashes, vars) | `node:fs`, `node:path`, `node:crypto` (`protos/process-with-history/engine/workspace.ts:4-6`) |
| A: loader | `node:fs`, `node:path`, `node:url` + `import()` of `.ts` files by path (`loader.ts:11-13`, `:45`) |
| A: git store, definition reference | `child_process.execFileSync("git")`, `process.env` (`git.ts:5`, `:35-48`; `definition.ts:5-8`, `:46`) |
| A: migrations | `node:fs`, `node:os` `tmpdir`, `node:crypto`, `import()` of a temp copy (`migrate.ts:16-20`) |
| A: agent CLIs | `child_process.spawn`, `node:fs` (`agents/cli.ts:4-6`) |
| A: terminal provider | `node:readline/promises`, `process.stdin`/`stdout` (`inputs/providers.ts:4`, `:60`) |
| A: journal layer, CLI | `appendFileSync`; `node:util` `parseArgs`, `process.argv`/`exitCode` (`layers/index.ts:3-4`, `cli.ts:4-6`) |
| A: process code itself | the processes' input handlers use `node:fs` (`processes/*/handlers/inputs/requests.ts:5-6`), which P6 allows |
| A: runtime, observe, agent layer, contract | none |
| B, C: engine, layers, recorder, views, A2UI | none (`AbortController`, `queueMicrotask`, `setTimeout`, `Date.now`) |
| C: server | `node:http`, `ws` (`protos/process-explorer-a2ui/src/server/explorer-server.ts:4-6`) |
| Build and dev scripts (all) | `node:fs`, `node:http`, `child_process` (tooling only) |

## 13. Candidate modules

| Module | From | Keep | Change |
|---|---|---|---|
| **Process format** | A's `ProcessStateConfig` + C's `StateConfig` | one chart schema with `inputs`/`outputs`, `trigger`, `agent`, `actor`, `process`, labels; fsm-validator plus P1–P6 | settle the `events` shape (sentence vs `{source, trigger, condition, label}`); drop the debugger's `ProcessNode` copy |
| **Execution core** | C's `ProcessEngine`/`Run` | runs per `FsmProcess`, layers activated per entry, signals, propose/commit gate, `spawn` | add A's leaf protocol (input check, output snapshot/diff, declared-event check, failure routing, `step:end`) as core or as a layer; give handlers a `Files` port instead of `world`/Node `fs`; add A's typed event bus |
| **History and replay** | A's dump/resume/migrate + C's log/recorder/replay | `ProcessDump`, `ResumePoint`, `$resume` entry, migrations; JSONL lines, replay by visit, `compareLogs` | one step record feeding both; storage behind a port (git via `execFileSync` is one adapter); extend dumps to worker runs |
| **Debugging** | B/C's engine control + `process-debugger-ui` session and F's run model | pause/resume/step/force/breakpoints at the gate; replay-based stepping over logs | move breakpoints, `selectedRunId`, `lastBreak` out of `ProcessEngine` into a debugger controller |
| **HITL** | A's `InputRequest`/`InputProvider` + C's stops, intents, autopilot | request kinds, roles, providers (terminal, agent, scripted); intents as the one way any actor acts | a stop that waits in a state, answered by UI, terminal, agent, autopilot or replay, logged as an `action` line **(inference)** |
| **Agent adapters** | A's agent layer and `AgentCli` | prompt builder (portable), `AgentCli` interface | Claude/command CLIs as Node adapters; agent-as-human through the same interface |
| **Views** | C's `a2ui/`, `views.ts`, charts; the debugger's variants; the layouts | A2UI protocol, writer/store, catalog renderer, MessagePort transport | port the layouts from B to C; choose one chart layout among A's fsm-charts HTML, B/C's `buildFlatCharts` SVG and the debugger's own `chart/layout.ts` |

## 14. Entanglements to cut

1. **Sibling imports by relative path.** The layouts import B's engine, package, `chart.js`,
   `panels.js` and `portable-text.js`; the debugger imports C's engine, layers, recorder, log,
   A2UI and `src-processes/packages.ts` (`protos/README.md:61-62`). These must become package
   imports, and the layouts must move off B.
2. **Two copies of the product-report package.** B's JS (`process-explorer/src/product-report/`)
   and C's TS (`process-explorer-a2ui/src-processes/product-report/`) diverged: C's widgets are
   A2UI trees with layouts and regions, B's are HTML strings.
3. **Debugger state inside the engine.** `ProcessEngine` holds breakpoints, the selected run, the
   last hit and `paused`; `Run` holds `outputs` chips and `viz` for the chart
   (`protos/process-explorer-a2ui/src/core/engine/runtime.ts:198-212`, `:328-335`).
4. **Handlers reach the whole engine.** `Scope` exposes `run` and `explorer`, and actions call
   `s.run.note(...)` (`runtime.ts:548-550`, `layers.ts:44`).
5. **The recorder patches the engine.** It replaces `engine.createRun`, `run.commit` and `run.note`
   at runtime, and derives worker ids by splitting the run label on `" · "`
   (`protos/process-explorer-a2ui/src/core/recording/recorder.ts:157-161`, `:241`, `:260-285`).
   The engine needs hooks for run creation, commit and intent.
6. **One shared mutable `world`.** Every run and every intent mutates the engine's `world`; the
   log can only diff its top-level keys (`recorder.ts:290-293`, `:304-329`).
7. **Fake latency through the services port.** `pace` reaches actions through
   `createServices({delay})` and autopilot delays (`load.ts:19-35`).
8. **Labels and humanizing in the runtime** (`runtime.ts:32-69`): presentation in the core.
9. **Engine A's I/O is hard-wired to Node**: `Workspace` (fs), `GitStore` (`execFileSync`), the
   loader (`import()` by path), migrations (tmpdir), `console.error` in `emit`
   (`protos/process-with-history/engine/runtime.ts:197`). The runtime itself is portable once
   `Files` is a port.
10. **Debugger views know engine internals.** `views.ts` and F's `Execution` read `Run.pending`,
    `stack`, `children`, `stepping` directly
    (`protos/process-debugger-ui/src/live/execution.ts:172-222`).

## Answer

All five prototypes share `@statewalker/fsm` HFSM charts with `[from, event, to]` transitions,
per-state handlers grouped in layers that start on entry and stop on exit (abort signal and exit
functions), and triggers that turn observations into events with a reason or facts. Behind them
are two engine lineages, not three: engine A (`process-with-history`) pulls events out of a
generator per state and wraps each leaf in a checked protocol over workspace files, with git dumps,
resume, migrations, input providers and an agent CLI layer, but no sub-processes and no pause.
Engines B and C push events into one `FsmProcess` per run through a gate that can hold, step,
force and break, with live-switchable layers, signals, intents, autopilot and parallel workers.
C is B ported to TypeScript and moved ahead, with a held start, an execution log and replay, and
A2UI streaming. The debugger builds on C; the layouts still build on B. A leads on contract,
validation, persistence and agents; C leads on execution control, workers, recording and views.
The engines' cores need no Node API; A's workspace, git, loader, migration, CLI agent and terminal
adapters do. The parts map onto seven modules (§13). The work to cut is: sibling relative
imports, the duplicated product-report package, debugger state and labels inside the engine,
handlers that reach the whole engine, the recorder's monkey-patching, the shared mutable `world`,
and A's hard-wired Node I/O.
