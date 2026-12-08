# Two layers: the engine API, and the A2UI profile as its UI projection

**Status**: accepted, 2026-12-08. Decided with the human in
[What is the debug protocol?](https://github.com/statewalker/statewalker-root/issues/595), on the map
[FSM process engine: execution, debugging and HITL on statewalker-fsm](https://github.com/statewalker/statewalker-root/issues/586).
Amends the scope of [a2ui-profile-the-one-wire](2026-12-08-a2ui-profile-the-one-wire.md): the A2UI
profile is the one wire to *UI* subscribers, not to every consumer.

## Context

[a2ui-profile-the-one-wire](2026-12-08-a2ui-profile-the-one-wire.md) made the A2UI profile the only
wire for every subscriber, agents and CLIs included. Debugging showed the limit: a DAP adapter for
IDEs, a debugging agent's tools or an operations script inspect and control the engine (runs,
instances, history, breakpoints, stepping); reading that back out of UI surfaces is backwards. The
research note [debugger-protocols-and-datalog](../../subjects/platform/research/debugger-protocols-and-datalog.md)
found no accepted debugger protocol fit to be the core's: CDP is unsupported for third parties and
has no threads or time travel; DAP is the editors' standard but has no history, timeline, process
tree or human input; no workflow or state-machine engine has a debug protocol.

## Decision

1. **The engine API.** The engine exposes observable engine objects (runs, instances, state data,
   history, files, and the debug module's objects) with their operations, in process and over a
   plain JSON-RPC-style connection (webrun-rpc over a MessagePort or a Duplex).
2. **The A2UI projection.** The A2UI profile of `@statewalker/shared-views` sits above the engine
   API and is the only wire to UI subscribers (renderers, a CLI's screens, the debugger's views).
3. **Who uses which.** Programs that inspect or control the engine use the engine API: the DAP
   adapter, a debugging agent's tools, operations scripts. Whoever *answers* an input request, a
   person or an agent, answers through A2UI, so an agent answers exactly as a person would.
4. **No adopted debugger protocol in the core.** The debug module's operations are our own, named
   after DAP wherever DAP has the concept (threads for instances, `condition`/`hitCondition`/
   `logMessage`, `stopped` reasons, `stepBack`, `reverseContinue`); breakpoint kinds follow JDWP's
   event requests narrowed by filters. History, timeline, the run tree, held and forced events,
   input requests and queries are ours. CDP is not used; a process's handler code stays debuggable
   with its runtime's own inspector.
5. **A thin DAP adapter** over the engine API serves IDEs, separate from the core, after the first
   release: over stdio, or inside a VS Code extension whose panel reads our extras as DAP custom
   requests.
6. **Conditions and watches** are a subset of CEL (paths, comparisons, `&&`, `||`, `!`, literals,
   `in`, `size()`): specified, side-effect free, always terminating, able to grow.
7. **Queries over the run history** are Datalog over the history as facts, read-only and bounded
   by run limits, offered to debuggers and agents: a fixed set of named queries first, free-form
   Datalog later, on an engine extracted from `@statewalker/webrun-biscuit`'s.

## Considered options

- **DAP as the core's protocol**: every IDE for free, but history, timeline, the process tree and
  HITL become custom requests only our client reads, and its stack-frame model leaks into the core.
- **CDP**: not a supported third-party API, no threads, no time travel.
- **A2UI as the only wire**: the DAP adapter and agents' tools would read surfaces.
- **Datalog for conditions too**: heavier than conditions need; CEL fits per-step checks, Datalog
  fits questions across the whole history.

## Consequences

- The FSM engine's "client protocol" is two things: the engine API, and the A2UI profile above it.
- The platform may expose its own engine API beside its A2UI surfaces on the same rule.
- Editing process definitions through LSP (diagnostics, completion, inline values) is a separate
  question, for authoring tools.
