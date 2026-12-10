# How do LangGraph and DeepAgents generate, checkpoint and validate workflows?

Research for the FSM process engine (spec `statewalker/statewalker-root#650`; time travel and
"Restart from here" in `statewalker/statewalker-root#662`), asked in a session on 2026-12-10.
Sources are the installed packages, read as source on that date: PyPI `deepagents` 0.7.48,
`langgraph` 1.3.1, `langgraph-checkpoint` 4.3.2, `langchain-core` 1.9.3,
`langgraph-checkpoint-sqlite` 3.1.3, `langgraph-checkpoint-postgres` 3.2.1; npm `deepagents`
1.17.2, `@langchain/langgraph` 1.7.8, `@langchain/langgraph-checkpoint` 1.2.3. Source paths are
given relative to the package root (`site-packages/` or `package/dist/`). Every behavioural claim
marked **(run)** was checked with a script in
[`langgraph-workflows-checkpoints-validation/`](langgraph-workflows-checkpoints-validation/README.md),
which runs offline with a scripted fake chat model. Statements marked **(inference)** are this
note's own reasoning, not a source's claim.

## Question

The FSM process engine runs hierarchical state machines, commits every step, restores any step and
branches alternatives ([durable-workflow-engines](durable-workflow-engines.md),
[fsm-process-prototypes-inventory](fsm-process-prototypes-inventory.md) §7). LangGraph (and
DeepAgents, the agent harness built on it) is the most widely used agent-workflow engine with
checkpoints and time travel. Three questions:

1. How are workflows (graphs) generated, for example from data an agent writes, and run by one
   generic engine?
2. How does a run save and restore its data, files included, at each checkpoint, and how do replay
   and forking work?
3. What does the engine check about a graph before it runs, and what must a generic engine add to
   validate a generated graph formally?

## Short answer

- **A graph is built by code, not loaded from data.** `StateGraph` is a builder (`add_node`,
  `add_edge`, `add_conditional_edges`), and `compile()` turns it into a `Pregel` runnable. There is
  no graph file format to load: a generic engine is an interpreter you write, which maps a spec
  (JSON) onto builder calls with a registry of node implementations. The compiled graph exports its
  shape (`get_graph().to_json()`, Mermaid), but not its guards or node code. DeepAgents adds
  declarative layers *above* the graph (subagent specs as dicts, `HarnessProfileConfig.from_dict`,
  skills and `AGENTS.md` files), never a declarative graph.
- **Checkpoints are per super-step snapshots of channel values, keyed by thread.** Each one has an
  id, a parent and channel versions, plus the pending writes of tasks that finished in a step that
  failed. `get_state_history` lists them. `invoke(None, cfg_with_checkpoint_id)` replays from
  one. `update_state(cfg, values, as_node=…)` writes a child checkpoint, which is a fork; all
  branches stay in one thread. `DeltaChannel` (beta) stores writes instead of full values and
  snapshots every N updates; DeepAgents uses it for `messages` and `files`.
- **Files are versioned only if they live in graph state.** DeepAgents' default `StateBackend`
  keeps files in the `files` channel, so a rewind restores them **(run)**. `FilesystemBackend`,
  sandboxes and `StoreBackend` do not rewind, so a replay meets the later files and its edits fail
  **(run)**. A content-addressed manifest in state (path → hash, blobs immutable) gives versioned
  external files at a few bytes per change **(run)**.
- **Validation before a run is shallow.** `compile()` checks that edge endpoints exist (declared
  `Command` destinations included), that START has an edge and that interrupt nodes exist. It does
  not check reachability, a path to END, termination, the keys a guard reads, or undeclared
  `Command(goto=…)` targets. An undeclared `goto` to an unknown node is dropped with only a log
  warning, and the run ends quietly **(run)**. Termination is enforced only
  at run time, by `recursion_limit`. A generic engine must validate the spec itself; the static
  checks fit in about 50 lines **(run)**.

## 1. Generating graphs and running them on a generic engine

**Builder API.** `StateGraph(State)` takes a typed state schema whose fields are *channels*: last
value by default, or reducers via `Annotated[T, reducer]` (`langgraph/graph/state.py`).
`add_node(name, fn, destinations=…)`, `add_edge(a, b)`,
`add_conditional_edges(src, path_fn, path_map)` and `add_sequence` build it; `compile(checkpointer,
store, interrupt_before, interrupt_after)` validates it (§5) and returns a `CompiledStateGraph`, a
`Pregel` runnable (`state.py:1181`). Pregel runs in **super-steps**: every node triggered by the
channels written in the previous step runs, in parallel, then their writes apply through the
reducers, and a checkpoint is taken.

**Routing at run time.** A node can return `Command(goto=…, update=…)` instead of a state update,
and a conditional edge can return `Send(node, payload)` values to fan out one task per payload
(map-reduce) (`langgraph/types.py:811`, `:906`). Neither has to be declared in the graph's edges;
`destinations=` on `add_node` (or a `Command[Literal[...]]` return annotation) does not constrain
execution, but `compile()` checks that its targets exist (`state.py:855–865`, `:1166`) **(run)**.

**Functional API.** `@entrypoint` and `@task` (`langgraph/func/__init__.py`) write a workflow as
plain code with the same checkpointer. Task results are journalled, so resume skips finished tasks.
This is the code-replay family of [durable-workflow-engines](durable-workflow-engines.md); there is
no graph to inspect or validate.

**No loadable format.** Neither package reads a graph definition from data. The compiled graph exports its shape: `get_graph()` (`pregel/main.py:924`) returns a
`langchain_core.runnables.graph.Graph` with `to_json()` (`nodes`, `edges`) and `draw_mermaid()`
(`langchain_core/runnables/graph.py:269`, `:580`) **(run)**. The export loses guards, node code and
state schemas: conditional edges become dotted edges.

**A generic engine is an interpreter.** `spec_engine.py` builds a `StateGraph` from JSON: nodes
name an implementation in a registry (`{"impl": "inc"}`), edges are plain (`"to"`) or guarded
(`"when": [[expr, target]], "else": target`, turned into `add_conditional_edges` with an explicit
`path_map`) **(run)**. An agent can write such a spec; the interpreter, the registry and the guard
language are the engine's. The script evaluates guards with Python `eval` for brevity; a real
engine needs a sandboxed expression language (the spec already uses a CEL subset for watches,
`statewalker/statewalker-root#662`) **(inference)**.

**DeepAgents' declarative layers.** `create_deep_agent(model, tools, system_prompt, subagents,
backend, interrupt_on, checkpointer, store, …)` (`deepagents/graph.py`) assembles middleware and
calls LangChain's `create_agent`, which builds a fixed model ↔ tools loop graph (with middleware
hooks as extra nodes, visible in §2's history). What varies is data around that loop:

- `SubAgent` is a `TypedDict` (`name`, `description`, `system_prompt`, `tools`, `model`,
  `middleware`, `interrupt_on`, `skills`, `permissions`, experimental `mode="fork"`)
  (`deepagents/middleware/subagents.py:121`); the main agent calls one through the `task` tool. A
  `CompiledSubAgent` wraps any runnable, a hand-built graph included.
- `HarnessProfileConfig.to_dict` / `from_dict` serialize a harness profile
  (`deepagents/profiles/harness/harness_profiles.py:338`, `:374`).
- Skills (`SKILL.md` with front matter) and memory (`AGENTS.md`) are loaded from backend paths
  (`deepagents/middleware/skills.py`, `memory.py`).

So DeepAgents "generates workflows" in the agent's head (todo list, subagent calls), not as a graph
**(inference)**.

## 2. Running, checkpointing and time travel

**Checkpoint.** `Checkpoint` (`langgraph/checkpoint/base/__init__.py:93`) holds `id` (unique,
monotonic), `ts`, `channel_values`, `channel_versions`, `versions_seen` (per node: the channel
versions it has seen, which decides what runs next) and `updated_channels`. A `CheckpointTuple`
adds `metadata` (`source`: `input`/`loop`/`update`/`fork`, `step`, run ids), `parent_config` and
`pending_writes`. A thread is identified by `thread_id`; subgraph checkpoints have their own
`checkpoint_ns`.

**Saver contract.** `BaseCheckpointSaver` (`base/__init__.py:199`): `get_tuple`, `list`, `put`,
`put_writes`, `delete_thread`, plus `delete_for_runs`, `copy_thread`, `prune` and
`get_delta_channel_history`. Not every saver implements them: `InMemorySaver` raises
`NotImplementedError` for `copy_thread`, `prune` and `delete_for_runs` **(run)**; the Postgres saver
implements `prune`; neither the SQLite nor the Postgres saver implements `copy_thread`. Values are
serialized by `JsonPlusSerializer` (msgpack), optionally wrapped in `EncryptedSerializer`
(`checkpoint/serde/encrypted.py`). `InMemorySaver` stores each channel's value once per
`(thread, ns, channel, version)` (`checkpoint/memory/__init__.py:456`), so an unchanged channel
costs nothing in the next checkpoint.

**Durability.** `durability` is `sync` (persist before the next step), `async` (persist while the
next step runs; the default) or `exit` (persist only when the run ends)
(`langgraph/types.py:100`, `pregel/main.py:2716`).

**DeltaChannel (beta).** A reducer channel whose checkpoint blob is a sentinel: the value is rebuilt
by replaying ancestor writes from the nearest `_DeltaSnapshot`, written every `snapshot_frequency`
updates or after 5000 super-steps. Its reducer must be batching-invariant:
`r(r(s, xs), ys) == r(s, xs + ys)` (`langgraph/channels/delta.py`). DeepAgents declares both
`messages` and `files` as `DeltaChannel(…, snapshot_frequency=50)`, "to reduce checkpoint growth
from O(N²) to O(N)" (`deepagents/graph.py:78–80`, `deepagents/middleware/filesystem.py:1414`).
Savers that copy or prune must keep the parent chain back to a snapshot
(`base/__init__.py:374`, `:398`).

**Time travel (run, `time_travel.py`).** A three-turn DeepAgents run on `InMemorySaver` produces 9
checkpoints, steps −1…7. The middleware hooks appear as nodes
(`PatchToolCallsMiddleware.before_agent`, `_ParentNotifierMiddleware.after_agent`).

- *Read:* `get_state(cfg)` gives the latest `StateSnapshot` (`values`, `next`, `config`,
  `metadata`, `parent_config`, `tasks`); `get_state_history(cfg, filter=, before=, limit=)` lists
  every checkpoint, newest first (`pregel/main.py:1480`, `:1530`).
- *Replay:* `invoke(None, snapshot.config)` re-executes every node after that checkpoint. The
  model and the tools run again; nothing is read back from the old branch.
- *Fork in place:* `update_state(snapshot.config, values, as_node=…)` writes a new checkpoint
  whose parent is the given one, applying `values` through the reducers as if `as_node` had
  written them (`pregel/main.py:2637`; `bulk_update_state` applies several super-steps at once,
  `:1635`). Replacing a message means sending one with the same `id`, since `messages` appends.
  After the fork, `invoke(None, fork_cfg)` runs the new branch: changing the prompt to "rust" gave
  `plan in rust` and `code in rust`. Both branches stay in thread `t1` (22 checkpoints), and the
  thread's head is the newest one.
- *Fork into a new thread:* `update_state` on an empty thread with the old snapshot's `values` and
  `as_node="tools"` seeds a thread whose `next` is `('model',)`. It carries values, not history.

**Pausing.** `interrupt(value)` inside a node, or `interrupt_before` / `interrupt_after` at
compile time, stop the run at a checkpoint; `Command(resume=…)` continues it
(`langgraph/types.py:976`). DeepAgents' `interrupt_on={tool: True | InterruptOnConfig}` builds
human-in-the-loop on that and requires a checkpointer.

**Subagents.** A `task` call runs a subagent inside the parent's `tools` node; the parent's history
sees the whole subagent run as one step. The subagent is streamed with `checkpoints` mode so that
its own checkpoints are found under their namespace (`subagents.py:701–712`), readable with
`get_state(cfg, subgraphs=True)`. This note did not test forking inside a subagent.

## 3. Files on checkpoints

DeepAgents routes every file tool (`ls`, `read_file`, `write_file`, `edit_file`, `glob`, `grep`,
and `execute` on sandboxes) through a `BackendProtocol` (`deepagents/backends/protocol.py:404`;
`SandboxBackendProtocol` adds `execute`, `:915`). A file in state is `FileData` (`content`, as utf-8
text or base64; `encoding`; timestamps) (`protocol.py:187`). Backends:

| Backend | Where files live | Restored by a rewind |
|---|---|---|
| `StateBackend` (default) | `files` channel of the thread's state | yes |
| `StoreBackend(namespace=…)` | LangGraph `BaseStore`, shared across threads | no |
| `FilesystemBackend(root_dir, virtual_mode)` | local disk | no |
| `LocalShellBackend`, `LangSmithSandbox`, other sandboxes | a machine | no |
| `CompositeBackend(default, routes={prefix: backend})` | per path prefix | only the state routes |

**Run (`files_on_checkpoints.py`).** A scripted agent writes `/a.txt` and `/memories/m.txt` as
`v1`, then edits both to `v2`. Then the run is rewound to the checkpoint after the writes and
replayed:

- `StateBackend`: the rewound state holds `v1` and both replayed edits succeed.
- `FilesystemBackend`: state holds no files and the disk still says `v2`; both replayed edits fail
  with `String not found in file: 'v1'`.
- `CompositeBackend` (state default, `/memories/` → `StoreBackend`): `/a.txt` rewinds and its edit
  succeeds; the store keeps `v2` and its edit fails.

**Run (`cas_and_crash.py`, part A).** Disk files can be versioned with the checkpoints by keeping
only a manifest in state. Each node writes its file to an immutable blob store keyed by SHA-256
and returns `{"manifest": {path: sha}}`, merged by a dict reducer. Any checkpoint's manifest then
rebuilds the workspace: step 1 gives `draft 1`, step 2 gives `final`. This is git's object model,
with the checkpoint as the commit **(inference)**.

**Trade-offs (inference).** State files are simple and exact, but every file's content is in the
checkpoint store; `DeltaChannel` stores only the writes, yet a large file rewritten often still
grows the history. Text only, unless base64. A manifest keeps checkpoints small and supports any
size, but blobs need their own garbage collection, safe only once no checkpoint on any branch
refers to them. A sandbox's processes, network calls and installed packages are not files and
rewind with neither approach.

## 4. Durable execution: crash and resume

**Run (`cas_and_crash.py`, part B).** Two parallel nodes run in one super-step; one raises. The
saver keeps the finished node's write and the error as `pending_writes` of the last checkpoint.
`invoke(None, cfg)` with the fault removed reruns only the failed node: `ok` ran once, `flaky`
twice. A node therefore runs *at least once* per super-step that succeeds; side effects need to be
idempotent, or wrapped as `@task`s whose results are journalled. Retries per node come from
`RetryPolicy`, and `CachePolicy` caches node results (`langgraph/types.py:497`, `:600`).

## 5. Validating graphs before execution

**What LangGraph checks.** `StateGraph.validate` (`langgraph/graph/state.py:1133`), called by
`compile()`:

- every edge source is a node or START, and START has an edge;
- every edge target, every `path_map` value of a conditional edge, and every declared `Command`
  destination (`destinations=` or a `Command[Literal[...]]` annotation) is a node or END;
- every `interrupt_before` / `interrupt_after` node exists.

A conditional edge without a `path_map` is assumed to reach every node. The lower `Pregel` layer
checks reserved names and channel subscriptions (`langgraph/pregel/_validate.py`). Nothing else is
checked statically.

**What it lets through (run, `spec_engine.py`).**

| Defect | `compile()` | Run |
|---|---|---|
| Edge to an unknown node | `ValueError` | — |
| No edge from START | `ValueError` | — |
| Node unreachable from START | passes | ignores the node |
| Dead end (node with no outgoing edge) | passes | stops there quietly, no error |
| Cycle with no exit | passes | `GraphRecursionError` at `recursion_limit` |
| Undeclared `Command(goto="nowhere")` | passes | dropped with a log warning (`pregel/_algo.py:311`); run ends normally |
| Guard reads a key the state lacks | passes | `NameError` when the guard runs |

**What a generic engine adds (run, `validate_spec.py`).** On the spec, before building:

1. *Schema:* implementations exist in the registry; declared `goto` targets exist.
2. *Reachability:* every node reachable from START (forward search).
3. *Liveness:* every reachable node can reach END (backward search from END). This catches dead
   ends and closed cycles; a node with no outgoing edge is reported separately, since LangGraph
   would end the run there quietly.
4. *Data:* every key a guard reads is a declared state channel (parse the expression and collect
   its names).

All five defect cases are reported and the valid spec passes. This needs `Command` destinations to
be declared in the spec, so that dynamic routing becomes a checked edge; passing them on as
`destinations=` also lets `compile()` check them. Neither LangGraph nor this validator stops a node
at run time from routing outside its declared destinations: the interpreter has to wrap node
results and check each `goto` itself **(inference)**.

**Beyond graph checks (inference).** The checks above are structural: they prove a path to END
exists, not that a run takes it, because guards depend on data. Stronger guarantees come from:

- a typed state with a schema per channel, plus per node the channels it reads and writes, so
  that a node's input is known to be written before it runs (dataflow analysis over the graph);
- guards in a decidable language (the CEL subset), so a checker can test whether a node's guards
  cover every case (an `else`) and whether they overlap;
- model checking a finite abstraction: map the spec to states and transitions, abstract the
  guarded data to a few values, and search the state space for deadlocks and unbounded loops
  (TLA+, Promela, or an explicit search in the engine). This is only worth it for definitions run
  many times;
- bounded loops: a declared maximum per cycle in the spec, checked at run time like
  `recursion_limit` but per loop.

For hierarchical state machines, the same checks apply per composite state: each sub-machine
needs an entry, a reachable final state and declared transition targets
([fsm-process-prototypes-inventory](fsm-process-prototypes-inventory.md)).

## 6. The JS packages

`@langchain/langgraph` 1.7.8 has the same surface: `getStateHistory`, `updateState`,
`bulkUpdateState`, `durability` and `DeltaChannel` in its typings, and the same "Found edge ending
at unknown node" check in `graph/graph.js`. `@langchain/langgraph-checkpoint` 1.2.3 declares
`deleteThread` and `getDeltaChannelHistory` but no `copyThread` or `prune`. `deepagents` 1.17.2
exports `StateBackend`, `StoreBackend`, `FilesystemBackend` and `CompositeBackend`, takes
`checkpointer?: BaseCheckpointSaver | boolean`, and ships a `browser` entry
(`dist/browser.d.ts`). The JS behaviour was read from type declarations only, not run.

## 7. What this means for the FSM process engine (inference)

- LangGraph's model (checkpoint per super-step with a parent link, replay by re-executing from a
  checkpoint, fork by writing a child checkpoint) matches the engine's commit per step, restore and
  alternatives. A checkpoint is a commit, a fork is a branch. The engine already keeps branches
  apart as separate branches of the run repository (`statewalker/statewalker-root#662`); LangGraph
  keeps them in one thread, and the thread's head is just the newest checkpoint.
- LangGraph's lesson on files is the engine's own: files restore with a step only if the step's
  snapshot names them. A commit per step does this for files in the run's working tree; files a
  step writes elsewhere (a sandbox, a shared store) need to be pulled into the commit or into a
  manifest, otherwise "Restart from here" meets the future's files, as `FilesystemBackend` does.
- LangGraph gives little to copy for validation: its checks are the minimum. A definition an agent
  writes needs the engine's own validator on the spec (registry, reachability, liveness, guard
  keys, declared dynamic targets), run before a run starts and when a definition is migrated.
- The engine could host a DeepAgents-style agent as a state's activity without adopting LangGraph:
  the useful parts are the backend contract (route file tools by path to state, store or sandbox)
  and the subagent spec as data.

## Answer

LangGraph builds a graph in code (`StateGraph` → `compile()` → `Pregel`); there is no graph file
format, so a generic engine is an interpreter from a spec to builder calls with a registry of node
implementations, and DeepAgents' declarative parts (subagent dicts, harness profiles, skills) sit
above a fixed agent loop. A checkpointer stores a snapshot per super-step with a parent link, so
`get_state_history`, replay from a checkpoint (`invoke(None, cfg)`) and fork (`update_state` then
`invoke`) work on any thread, and pending writes let a failed step resume without rerunning its
finished tasks. Files rewind only when they are in state: DeepAgents' `StateBackend` restores them,
but disk, sandboxes and the store do not, and a replay then fails on the later files. A
content-addressed manifest in state versions external files cheaply. `compile()` checks only edge
endpoints (declared `Command` destinations included), the entry and interrupt nodes; unreachable nodes, dead ends, endless cycles, undeclared
`goto` targets and guard keys pass, so a generic engine must validate the spec itself:
reachability, liveness, registry and data checks are cheap and catch all of those, and model
checking a finite abstraction is the next step for definitions that run often.

## Sources

- PyPI `deepagents` 0.7.48: `deepagents/graph.py` (`create_deep_agent`, `messages` DeltaChannel,
  lines 78–80), `deepagents/middleware/subagents.py` (`SubAgent`, line 121; subagent checkpoint
  namespaces, lines 701–712), `deepagents/middleware/filesystem.py` (`files` DeltaChannel, line
  1414), `deepagents/backends/{protocol,state,store,filesystem,composite,local_shell}.py`,
  `deepagents/profiles/harness/harness_profiles.py`.
- PyPI `langgraph` 1.3.1: `langgraph/graph/state.py` (`validate`, line 1133; `compile`, line 1181),
  `langgraph/pregel/main.py` (`get_graph`, `get_state`, `get_state_history`, `bulk_update_state`,
  `update_state`, durability default), `langgraph/pregel/_validate.py`, `langgraph/pregel/_algo.py`
  (line 311), `langgraph/types.py` (`Durability`, `Send`, `Command`, `interrupt`, `RetryPolicy`,
  `CachePolicy`), `langgraph/channels/delta.py`, `langgraph/func/__init__.py`.
- PyPI `langgraph-checkpoint` 4.3.2: `langgraph/checkpoint/base/__init__.py` (`Checkpoint`,
  `BaseCheckpointSaver`, `copy_thread`, `prune`), `langgraph/checkpoint/memory/__init__.py`,
  `langgraph/checkpoint/serde/encrypted.py`.
- PyPI `langgraph-checkpoint-sqlite` 3.1.3 and `langgraph-checkpoint-postgres` 3.2.1 (which
  methods they implement).
- PyPI `langchain-core` 1.9.3: `langchain_core/runnables/graph.py` (`to_json`, `draw_mermaid`).
- npm `deepagents` 1.17.2, `@langchain/langgraph` 1.7.8, `@langchain/langgraph-checkpoint` 1.2.3:
  type declarations under `package/dist/`, and `dist/graph/graph.js`.
- Scripts and their output: [`langgraph-workflows-checkpoints-validation/`](langgraph-workflows-checkpoints-validation/README.md).
