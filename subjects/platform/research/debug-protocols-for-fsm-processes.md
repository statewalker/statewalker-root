# Does the Debug Adapter Protocol fit debugging hierarchical processes?

Research for `statewalker/statewalker-root#590` (Wayfinder map `#586`, "FSM process engine:
execution, debugging and HITL on statewalker-fsm"). Sources read on 2026-12-06. Statements marked
**(inference)** are this note's own reasoning, not a source's claim.

How the sources were read: the DAP specification as its machine-readable form,
`debugAdapterProtocol.json`, with `overview.md` and `changelog.md` (latest entry 1.71.x), from
`raw.githubusercontent.com/microsoft/debug-adapter-protocol/main/` (the site
`microsoft.github.io/debug-adapter-protocol` serves the same files but was not reachable from the
session). The VS Code debug API from `@types/vscode` 1.146.0. Stately's inspector from the npm
package `@statelyai/inspect` 0.7.2 (`dist/index.mjs`, `dist/index.d.mts`). Redux DevTools from
`@redux-devtools/extension` 4.0.1 (`src/index.ts`) and the `reduxjs/redux-devtools` repository at
`main` (`extension/docs/API/Methods.md`, `extension/src/pageScript/index.ts`,
`packages/redux-devtools-instrument/src/instrument.ts`). Temporal from `temporalio/api` at `master`
(`workflowservice/v1/service.proto`, `request_response.proto`, `history/v1/message.proto`,
`enums/v1/event_type.proto`), cross-checked against `@temporalio/proto` 1.27.0. The prototypes
from `statewalker/statewalker-fsm` branch `protos` at `057ef4d` (2026-12-06), folder
`protos/process-debugger-ui/`.

## Question

Can the Debug Adapter Protocol carry a debugger for FSM processes (hierarchical state machines on
`@statewalker/fsm`) with nested states and child processes? How do threads, stack frames,
breakpoints (source, function, data, exception), variables, stepping, time travel and custom
messages map onto active states, events, transitions, state data and spawned child processes?
And what do Stately's inspector protocol, Temporal's event history API and the Redux DevTools
extension protocol expose, and what does each lack against the six debugger prototypes A–F?

## Short answer

- **DAP carries the "standard debugger" half well.** Active path → stack frames, process data →
  scopes/variables, watches and console → `evaluate`, state and event breakpoints → function
  breakpoints with conditions and hit counts, "break when a data key changes" → data breakpoints,
  "pause on gate failures" → exception filters, step = one event via `next`/`stepIn`/`stepOut`,
  and `stepBack`/`reverseContinue` behind `supportsStepBack`. Variants A and B fit almost entirely.
- **It has no model of a run's history, of time, or of a process tree.** Threads are a flat list,
  there is no "jump to step N", no timeline, no visits or durations, no definition graph. C, D, E
  and the flame chart of F need custom requests and events, which only a client written for them
  (or a VS Code extension webview) understands.
- **Child processes fit in two ways, both partial:** one thread per process instance (flat, names
  carry the hierarchy) or one child debug session per instance through `startDebugging` (shown as
  a tree in VS Code, but each is a full session with its own adapter connection).
- **Stately, Temporal and Redux DevTools each cover one variant's data, not the debugger.**
  Stately's inspector is a one-way stream of actor, event and snapshot records with parent links
  (enough for D's and F's tree, no control at all). Temporal's history is an append-only event log
  per execution with child links, pause, reset and signal (E's lanes, coarse control, no
  breakpoints or stepping). Redux DevTools' lifted state is a list of actions and computed states
  with jump, skip, reorder, import and export (C's time travel, flat, no hierarchy, and skip relies
  on a pure reducer).
- **Recommendation (inference):** define our own debug session protocol (the prototypes' session
  operations), and offer DAP as an adapter over it for IDE users, not as the protocol itself.

## 1. What the prototypes need of a debug session

Variants A–E share one session (`src/debugger/session.ts`); F has its own
(`src/multi/session.ts`) over a multi-process run (`src/multi/model.ts`). Read together, a debugger
of hierarchical processes needs:

| Group | Operations in the prototypes |
|---|---|
| Position | `cursor` over recorded steps; `jumpTo(i)`, `restart`, `following` the live edge |
| Run control | `continue`, `pause`, `stepInto`/`stepOver`/`stepOut` (a step is one event; over skips a sub-process; out leaves the parent state), `stepBack`, `reverseContinue` (to the previous breakpoint hit) |
| Live engine | `LiveDriver`: `pause`, `resume`, `stepOne`, held events, forcing an event the focused process can take |
| Stack | `stackAt`: the active path innermost first, each frame with the step that entered it; per-item instances as `Key#item` |
| Breakpoints | kinds `state` (entry), `event`, and in F `spawn` (a child definition); per process definition; optional condition over the process data; enable/disable |
| Data | watches and console as expressions over the focused process's data; per-step `changes` |
| Processes | `Instance`: id, definition, item, parent, spawning state, spawn and end step; tree order; "focused" instance; a combined view of every instance of one child definition |
| History | `steps[]` with time, instance, event, actor, from/to path, entered/exited, spawned; a snapshot (paths and data of every instance) after each step; duration |
| Definition | the process tree (states, transitions, events a state can fire, goals, trigger and condition per event) for charts |
| Would change the run | send an event, move the token, replay without a step (stubs in the replay prototypes) |

## 2. The Debug Adapter Protocol

### Model

A session talks to one debuggee. After `launch`/`attach` the client asks `threads`; on every
`stopped` event it asks `threads` again, then `stackTrace` for the stopped thread, then `scopes`
and `variables` for a frame ([overview.md](https://github.com/microsoft/debug-adapter-protocol/blob/main/overview.md),
"Stopping and accessing debuggee state", "Supporting threads"). "Even if a debug adapter does not
support multiple threads, it must implement the threads request and return a single (dummy)
thread." `thread` events (`started`/`exited`) let the client refresh the list while running.

`Thread` has only `id` and `name`; no parent, no grouping
([debugAdapterProtocol.json](https://github.com/microsoft/debug-adapter-protocol/blob/main/debugAdapterProtocol.json),
`Thread`). `StackFrame` has `id`, `name`, `source`, `line`/`column` (0 and ignored when there is
no source), `canRestart` and `presentationHint` (`normal`, `label`, `subtle`). `Source` may carry
a `sourceReference`, whose content the client fetches with the `source` request, so a source need
not be a file.

### Breakpoints

- **Source breakpoints** (`setBreakpoints`): a line in a source, with `condition`, `hitCondition`,
  `logMessage` (log points) and a `mode` from the adapter's `breakpointModes`.
- **Function breakpoints** (`setFunctionBreakpoints`, `supportsFunctionBreakpoints`): a `name`
  with `condition` and `hitCondition`; the name is free text the adapter interprets.
- **Data breakpoints** (`dataBreakpointInfo` then `setDataBreakpoints`, `supportsDataBreakpoints`):
  the client asks about a variable (by `variablesReference` + `name`) or an expression (with
  `frameId`), gets a `dataId` and the access types (`read`, `write`, `readWrite`), and sets the
  breakpoint with a condition and hit condition.
- **Exception breakpoints** (`setExceptionBreakpoints`): the adapter declares
  `exceptionBreakpointFilters` (`filter`, `label`, `description`, `default`,
  `supportsCondition`); the client turns them on, with conditions when supported.
- `stopped` carries `reason` (suggested values `step`, `breakpoint`, `exception`, `pause`,
  `entry`, `goto`, `function breakpoint`, `data breakpoint`, `instruction breakpoint`; the enum is
  open, `_enum`), a `description` shown as is, `hitBreakpointIds`, and `allThreadsStopped`.

### Stepping and time travel

- `next`, `stepIn`, `stepOut` and `stepBack` take a `threadId`, an optional `singleThread` (with
  `supportsSingleThreadExecutionRequests`) and a `granularity` from a fixed enum, `statement`,
  `line`, `instruction`; "the meaning of a statement is determined by the adapter".
- `stepInTargets` (`supportsStepInTargetsRequest`) lists named targets for a frame, which `stepIn`
  can take as `targetId`.
- `stepBack` and `reverseContinue` exist behind one capability: "`supportsStepBack`: The debug
  adapter supports stepping back via the `stepBack` and `reverseContinue` requests."
  `reverseContinue` "resumes backward execution of all threads".
- `restartFrame` (`supportsRestartFrame`, per frame `canRestart`) restarts a frame; `goto` with
  `gotoTargets` (`supportsGotoTargetsRequest`) "sets the location where the debuggee will
  continue to run … The code between the current location and the goto target is not executed but
  skipped." Goto targets are asked for a `source` and `line`.
- There is no request to move to an arbitrary point of the recorded history.

### Data and expressions

`scopes` per frame (hints `arguments`, `locals`, `registers`, `returnValue`), `variables` with
paging, `setVariable` and `setExpression`, and `evaluate` with a `context` (watch, repl, hover,
clipboard).

### Several debuggees

- `startDebugging` is a reverse request from the adapter to the client to "start a new debug
  session of the same type as the caller … If the client supports hierarchical debug sessions, the
  newly created session can be treated as a child of the caller session." Its arguments are a
  `configuration` (the `launch`/`attach` arguments) and `request` (`launch` or `attach`); the
  client must announce `supportsStartDebuggingRequest` in `initialize`.
- VS Code shows such sessions as a tree: `DebugSession.parentSession`, and `DebugSessionOptions`
  `parentSession`, `lifecycleManagedByParent`, `compact` (a child "compacted" into its parent in
  the call stack view) (`@types/vscode` 1.146.0, `index.d.ts`).
- `process` events report that the adapter "has begun debugging a new process"; they describe an
  OS process, one per session.

### Extension

A request's `command` and an event's `event` are plain strings in the base protocol
(`Request.command`, `Event.event`), so an adapter can answer commands outside the spec and send
events outside it. VS Code exposes them as `DebugSession.customRequest(command, args)` and
`debug.onDidReceiveDebugSessionCustomEvent`; a generic DAP client ignores them. `invalidated` asks
the client to refetch what it shows.

### Mapping debugger operations to DAP

| Debugger operation | DAP | Fit |
|---|---|---|
| Process instance | a `Thread` (one per instance), or a child session per instance via `startDebugging` | partial: threads are flat; child sessions are heavy **(inference)** |
| Active path of an instance | `stackTrace`: one `StackFrame` per active state, innermost first | good |
| Frame "entered at step n", `Key#item` | frame `name`; `presentationHint: label` for separators | good |
| Show the state in the definition | frame `source` with a `sourceReference` whose content is the definition rendered as text, `line` the state's line | good for A, which already shows the definition as source |
| State data, parent's data | `scopes` (this state's process data, the parent process's) and `variables` | good |
| Watch, console | `evaluate` with `context` `watch` / `repl` | good |
| Edit state data | `setVariable`, `setExpression` | good (not in the prototypes) |
| Breakpoint on state entry | function breakpoint named after the state key (e.g. `state:ExtractSection`), or a source breakpoint on its line | good; condition and hit count included |
| Breakpoint on an event | function breakpoint (`event:sectionWritten`) | works; the UI shows it as a function name **(inference)** |
| Breakpoint on a spawn (F) | function breakpoint (`spawn:ResolveGap`) | works, same caveat |
| Break when a data key changes | data breakpoint, `accessType: write` | good (not in the prototypes) |
| "Pause on gate failures", action errors | exception breakpoint filters | good |
| Breakpoint per process definition (F) | none; encode it in the name | partial |
| Step into / over / out (one event) | `stepIn` / `next` / `stepOut`, adapter-defined granularity | good; `granularity` values do not describe events |
| Step the focused process only (F's over) | `next` with `threadId`, `singleThread` | good |
| Step into a chosen event | `stepInTargets` listing the events the state can take | possible **(inference)** |
| Step back, back to the previous hit | `stepBack`, `reverseContinue` | good |
| Jump to step n, scrub a slider | none (`goto` skips code, it does not travel) | custom request |
| Restart a state | `restartFrame` | possible |
| Move the token to a state (D) | `goto` with `gotoTargets` over the definition source | possible, needs the source form **(inference)** |
| Send or force an event, held events (F, HITL) | none | custom request; or a REPL command through `evaluate` **(inference)** |
| Replay without a step (C) | none | custom request |
| List of all events, diff per event (C) | none | custom request/event |
| Timeline, lanes, durations, visits (E, F) | none | custom |
| Process tree, spawning state, "spawned processes" (F) | thread names, or session tree | partial |
| Definition graph for a chart (B, D, F) | none (only as `source` text) | custom |
| New step on a live run | `stopped`/`continued`, `thread` events, `invalidated` | good for stop/run; no "step appended" event |

## 3. Stately inspector (`@statelyai/inspect` 0.7.2)

- **What it sends.** Three record types, each with `sessionId`, `rootId`, `createdAt`, `id`,
  `_version`: `@xstate.actor` (an actor was created: `name`, `parentId`, `definition` as the
  machine config serialized to JSON, `snapshot`), `@xstate.event` (an event sent to an actor, with
  `sourceId`), and `@xstate.snapshot` (the actor's snapshot after an event: `status`, `value`,
  `context`, `output`, and the `event`) (`dist/index.d.mts`, `StatelyInspectionEvent`).
  `convertXStateEvent` forwards only these three; every other `@xstate.*` inspection event
  (XState's microsteps and actions) is dropped (`dist/index.mjs`).
- **Transport.** Adapters: `postMessage` to a window or iframe (`createBrowserInspector`), a
  WebSocket (`createWebSocketInspector`), Stately's hosted "sky" inspector; up to 200 events are
  held until the receiver connects (`maxDeferredEvents`); contexts and events can be sanitized.
- **Control.** None. The only message the browser adapter reads back is `@statelyai.connected`
  (it then flushes the deferred events); the receiver side is a `Subscribable` of records.
- **Against the prototypes.** It gives D's and F's raw material: the definition (for the chart),
  the actor tree (`parentId`), each event with its source actor, and a snapshot per event (so
  history can be rebuilt by the receiver). It lacks every run-control operation (pause, step,
  breakpoints, step back, send an event, move a token), conditions, watches, the stack as frames
  with entry steps, entered/exited states per step (only the resulting `value`), timing beyond
  `createdAt`, and the spawning state of a child (only its parent actor) **(inference)**.

## 4. Temporal event history API (`temporalio/api`)

- **History.** `GetWorkflowExecutionHistory` returns the execution's `HistoryEvent`s (each with
  `event_id`, "monotonically increasing event number, starts at 1", `event_time`, `event_type` and
  typed attributes), paged, with `wait_new_event` to long-poll for the next event and a filter
  type; `GetWorkflowExecutionHistoryReverse` reads it backwards. There are about seventy event
  types (`enums/v1/event_type.proto`).
- **Children.** A parent's history has `START_CHILD_WORKFLOW_EXECUTION_INITIATED`,
  `CHILD_WORKFLOW_EXECUTION_STARTED` (with the child's `workflow_execution` and
  `initiated_event_id`) and the child's completion, failure, cancel, timeout or termination; the
  child's own steps are in its own history (`history/v1/message.proto`).
- **Control.** `SignalWorkflowExecution` (an external event, recorded as
  `WORKFLOW_EXECUTION_SIGNALED`), `UpdateWorkflowExecution`, `QueryWorkflow` (read state through
  the workflow's query handlers), `DescribeWorkflowExecution`, `ResetWorkflowExecution` (to a
  workflow-task event: "It will immediately terminate the current execution instance" and starts a
  new run, reapplying signals by default), `PauseActivity`/`UnpauseActivity`/`ResetActivity`, and,
  experimental, `PauseWorkflowExecution` ("No new workflow tasks or activity tasks are
  dispatched … Queries & Updates on a paused workflow will be rejected"), recorded as
  `WORKFLOW_EXECUTION_PAUSED`/`UNPAUSED` (`workflowservice/v1/service.proto`).
- **Against the prototypes.** It fits E (lanes over an event log with times, children as linked
  executions) and the logging side of F (an append-only log, long-poll for new events, a reset as
  a reproducible re-run). It lacks the state machine itself: no active states or nested path (the
  history records commands and their results, not states), no definition, no breakpoints or
  stepping (pause is whole-workflow and coarse), no time travel inside a run (reset forks a new
  run), no data snapshot per event (query reads the present only), and the child tree must be
  assembled from links across histories **(inference)**.

## 5. Redux DevTools extension protocol

- **App to monitor.** `connect()` returns `init(state)`, `send(action, state)` (or `send(null,
  liftedState)`), `error(message)`, `subscribe(listener)`, `unsubscribe()`; instances are told
  apart by `instanceId` and `name` ([Methods.md](https://github.com/reduxjs/redux-devtools/blob/main/extension/docs/API/Methods.md)).
- **Monitor to app.** Messages `DISPATCH` (a monitor action), `ACTION` (dispatch a custom action),
  `IMPORT`, `EXPORT`, `UPDATE`, `START`, `STOP` (`pageScript/index.ts`). Monitor actions are
  `JUMP_TO_STATE`, `JUMP_TO_ACTION`, `TOGGLE_ACTION` (skip), `REORDER_ACTION`, `IMPORT_STATE`,
  `LOCK_CHANGES`, `PAUSE_RECORDING`, `COMMIT`, `ROLLBACK`, `RESET`, `SWEEP`,
  `SET_ACTIONS_ACTIVE` (`redux-devtools-instrument`, `ActionTypes`), each gated by a `features`
  flag (`pause`, `lock`, `persist`, `export`, `import`, `jump`, `skip`, `reorder`, `dispatch`,
  `test`) and `trace` for call stacks (`@redux-devtools/extension`, `EnhancerOptions`).
- **Lifted state.** `actionsById`, `stagedActionIds`, `skippedActionIds`, `committedState`,
  `currentStateIndex`, `computedStates` (state and error per action), `isLocked`, `isPaused`.
  "Being skipped means it is a no-op during the computation": skip and reorder recompute every
  later state through the reducer.
- **Against the prototypes.** It is C's model exactly: a list of events, a state per event, a
  diff between them, jump, skip with replay, dispatch, import and export of a run. It lacks a
  hierarchy (one store, one flat state; several stores are separate instances), active states and
  a stack, breakpoints, stepping into or over a sub-process, children, timing lanes and a
  definition graph. Skip and reorder assume a pure reducer; a process whose steps call tools,
  agents or users cannot recompute later states without re-running those effects **(inference)**.

## 6. Summary against the six variants

| Variant | DAP | Stately inspect | Temporal history | Redux DevTools |
|---|---|---|---|---|
| A, VS Code | fits: stack, scopes, watch, breakpoints, steps, console | data only | no | no |
| B, DevTools Sources | fits, plus a custom request for the chart | definition and value per actor | no | no |
| C, time travel | step back only; list, diff, jump, skip are custom | snapshots per event, no control | log, no per-event state | fits (flat) |
| D, diagram token | stop/step; definition, visits, move token custom | fits for display, no control | no | no |
| E, history lanes | custom | events with `createdAt` | fits (per execution) | timestamps only |
| F, flame chart of children | threads or child sessions; tracks, spawn tree, held events custom | actor tree with parents | children as linked histories | no |

## Answer

DAP can carry the debugger's control and inspection core for FSM processes: active states become
stack frames, state data becomes scopes and variables, state, event and spawn breakpoints become
function breakpoints with conditions and hit counts (data breakpoints and exception filters add
"data changed" and "gate failed"), a step is one event, and `supportsStepBack` gives step back and
reverse continue. Child processes can appear as threads (flat) or as child sessions through
`startDebugging` (a tree in VS Code). What DAP lacks is everything that treats a run as data:
the event list, jump to any step, replay, timelines, visits, the definition graph and the process
tree; those need custom requests and events that only our own UI would read. Stately's inspector
supplies the stream for D and F but no control, Temporal's history API supplies E's log and
coarse pause/reset/signal but no states or stepping, and Redux DevTools supplies C's time travel
but no hierarchy and depends on a pure reducer. **(inference)** Design our own session protocol
from the prototypes' operations (history, snapshots, instances, definitions, breakpoints, run
control, held and forced events), and expose a DAP adapter over it so IDEs get A and B for free.

## Sources

- DAP: https://raw.githubusercontent.com/microsoft/debug-adapter-protocol/main/debugAdapterProtocol.json
  (the spec, `definitions`: `Capabilities`, `Thread`, `StackFrame`, `Source`, `Scope`,
  `Variable`, `SourceBreakpoint`, `FunctionBreakpoint`, `DataBreakpoint`,
  `ExceptionBreakpointsFilter`, `StoppedEvent`, `ThreadEvent`, `ProcessEvent`, `StepBackRequest`,
  `ReverseContinueRequest`, `RestartFrameRequest`, `GotoRequest`, `StepInTargetsRequest`,
  `SteppingGranularity`, `StartDebuggingRequest`, `InvalidatedEvent`, `Request`, `Event`),
  `overview.md`, `changelog.md` (same base); published at
  https://microsoft.github.io/debug-adapter-protocol/specification
- VS Code debug API: `@types/vscode` 1.146.0, `index.d.ts` (`DebugSession.parentSession`,
  `customRequest`, `DebugSessionOptions`, `debug.onDidReceiveDebugSessionCustomEvent`)
- Stately: `@statelyai/inspect` 0.7.2 on npm (`dist/index.d.mts`, `dist/index.mjs`),
  https://github.com/statelyai/inspect
- Temporal: https://github.com/temporalio/api at `master`:
  `temporal/api/workflowservice/v1/service.proto`, `request_response.proto`,
  `temporal/api/history/v1/message.proto`, `temporal/api/enums/v1/event_type.proto`;
  `@temporalio/proto` 1.27.0
- Redux DevTools: `@redux-devtools/extension` 4.0.1 (`src/index.ts`);
  https://github.com/reduxjs/redux-devtools at `main`: `extension/docs/API/Methods.md`,
  `extension/src/pageScript/index.ts`, `packages/redux-devtools-instrument/src/instrument.ts`
- Prototypes: `statewalker/statewalker-fsm` branch `protos` at `057ef4d`,
  `protos/process-debugger-ui/README.md`, `src/debugger/session.ts`, `src/multi/session.ts`,
  `src/multi/model.ts`, `src/process/model.ts`
