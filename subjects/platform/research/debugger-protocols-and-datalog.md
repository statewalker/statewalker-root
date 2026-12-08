# Should the process engine adopt a standard debugger protocol, and can Datalog serve it?

Research for [What is the debug protocol?](https://github.com/statewalker/statewalker-root/issues/595)
(Wayfinder map [#586](https://github.com/statewalker/statewalker-root/issues/586)). It extends
[debug-protocols-for-fsm-processes](debug-protocols-for-fsm-processes.md) (#590), which maps DAP
request by request and covers Stately inspect, Temporal's history API and Redux DevTools; none of
that is repeated here. Sources read on 2026-12-08. Statements marked **(inference)** are this
note's own reasoning, not a source's claim.

How the sources were read: specifications and docs from their source repositories on
`raw.githubusercontent.com` (the session could not reach `chromedevtools.github.io`,
`sourceware.org`, `w3.org`, `developers.cloudflare.com` or `docs.oracle.com`): CDP's
`json/js_protocol.json` and README in `ChromeDevTools/devtools-protocol`, and the viewer's
`src/index.html` (the text of the published page) in `ChromeDevTools/debugger-protocol-viewer`;
DAP's `overview.md`, `changelog.md`, `debugAdapterProtocol.json` and `_implementors/tools.md`;
LSP 3.17/3.18 and LSIF 0.6.0 from `microsoft/language-server-protocol` (`gh-pages`); the VS Code
API from `@types/vscode` 1.146.0; Node's `inspector` page and debugging guide on `nodejs.org`;
`jdwp.spec` from `openjdk/jdk`; DBGp from `xdebug/xdebug.org`; Firefox's
`devtools/docs/contributor/backend/protocol.md` and `remote/doc/index.md` from
`mozilla-firefox/firefox`; WebDriver BiDi's `index.bs` from `w3c/webdriver-bidi`; Cloudflare's
DevTools pages from `cloudflare/cloudflare-docs`; Temporal's `vscode-debugger-extension` README;
WF's `debugging-workflows.md` from `dotnet/docs` and `StateManager.cs` from a mirror of the .NET
reference source; `TestStateCommand.d.ts` from `@aws-sdk/client-sfn`; CEL's `langdef.md`; WinDbg's
TTD object-model pages from `MicrosoftDocs/windows-driver-docs`; npm metadata and tarballs of the
JS Datalog and CEL engines. GDB, Expositor, PQL, Pernosco and OCEL were read only through search
results and are marked as such.

## Question

The human proposes that the engine core exposes only (a) a standard, accepted debugger protocol
and (b) observable objects giving access to data, files and process state, with the UI built on
top and mapped to A2UI only for debugger views. Is there an accepted debugger protocol worth
adopting, and which? How do DAP and LSP relate? Could Datalog serve breakpoint conditions, history
queries, or a query language for debuggers and agents?

## Short answer

- **Two protocols are accepted in practice: DAP for IDEs and CDP for JavaScript runtimes.** DAP is
  the one with many clients (VS Code, Visual Studio, JetBrains through LSP4IJ, Neovim, Emacs, Zed,
  Eclipse, Theia, Kate). CDP is Chrome's own protocol: Google states it "is not a public or
  supported API" and "does not guarantee backwards compatibility". GDB/MI, JDWP and DBGp are each
  tied to one family of runtimes. Firefox's protocol is Firefox's; WebDriver BiDi is automation,
  with no debugger module.
- **No workflow or state-machine engine has a debug protocol, let alone a standard one.** Each
  either borrows the host language's debugger (Windows Workflow Foundation, Temporal's VS Code
  extension), offers a test or simulation API (Step Functions' `TestState`, bpmn-js token
  simulation), or streams events without control (Stately inspect).
- **DAP and LSP are siblings from Microsoft, not one protocol.** They share the
  `Content-Length` framing and the capability-flag style; LSP's content is JSON-RPC 2.0, DAP's is
  not (`seq`/`type`/`command`). LSP 3.17's `textDocument/inlineValue` is the one place they meet.
  LSP fits editing process definitions with diagnostics; it has nothing for runs.
- **Recommendation (inference):** do not make CDP or DAP the core's protocol. Keep the decided
  split: the core exposes observable objects (runs, instances, snapshots, history) and gate
  controls; the debug module's protocol is our own, but **named and shaped after DAP** wherever DAP
  has a concept (threads, frames, scopes, breakpoint `condition`/`hitCondition`/`logMessage`,
  `stopped` reasons, `stepBack`), with history, timeline, process tree, held events and input
  requests as our own operations. A separate, thin DAP adapter then serves IDEs, carrying our
  extras as DAP custom requests that only our own IDE extension reads.
- **Datalog fits history queries, not breakpoint conditions.** Conditions and watches want a
  small, terminating expression language (CEL is the model); queries over the run history ("which
  instances were alive at stamp s") are where Datalog's joins and recursion pay off, as WinDbg's
  TTD queries, PQL and Expositor show for programs. The ecosystem already ships a pure-TypeScript,
  Worker-ready Datalog engine with run limits, `@statewalker/webrun-biscuit`.

## 1. Constraints from earlier decisions

- [Where are the module boundaries?](https://github.com/statewalker/statewalker-root/issues/592):
  the core offers only gate controls and the event bus; the debug module keeps breakpoints, watches
  and selection (quoted in #595's body).
- [What is the client protocol?](https://github.com/statewalker/statewalker-root/issues/602) and
  [a2ui-profile-the-one-wire](../../../docs/adr/2026-12-08-a2ui-profile-the-one-wire.md): "The FSM
  engine's client protocol is this profile; its debug protocol extends it", asked for in `hello`.
- [ui-objects-and-shared-views](../../../docs/adr/2026-12-08-ui-objects-and-shared-views.md): view
  objects are published, reactive and serializable; the publisher is the authority.
- The core runs in browsers, Node and Workers: no Node-only APIs.

The human's proposal moves A2UI from "the debug protocol's wire" to "the debugger views' wire";
§4 weighs that.

## 2. The accepted debugger protocols

### 2.1 Chrome DevTools Protocol (CDP)

- **Model.** "Instrumentation is divided into domains (DOM, Debugger, Network, etc.). Each domain
  defines supported commands and generated events" (protocol viewer, `src/index.html`). The
  JavaScript domains, which V8 implements, are `Debugger`, `Runtime`, `Profiler`, `HeapProfiler`
  (plus deprecated `Console` and `Schema`) in `js_protocol.json`, version 1.3.
  - `Debugger`: `setBreakpointByUrl` (url or regex, line, column, `condition`), `setBreakpoint`,
    `setPauseOnExceptions`, `setInstrumentationBreakpoint`, `pause`, `resume`, `stepInto`,
    `stepOver`, `stepOut`, `continueToLocation`, `restartFrame`, `evaluateOnCallFrame`,
    `setVariableValue`, `setReturnValue`; events `scriptParsed`, `paused`, `resumed`,
    `breakpointResolved`. `paused` carries `callFrames` (each with `functionName`, a `Location` of
    `scriptId`/`lineNumber`/`columnNumber`, a `scopeChain`, `this`), a `reason` from a closed enum
    (`exception`, `step`, `XHR`, `DOM`, `OOM`, `promiseRejection`, `other`, …) and `data`.
  - `Runtime`: `evaluate`, `callFunctionOn`, `getProperties`, `awaitPromise`, remote object
    handles and object groups; events `executionContextCreated`/`Destroyed`, `consoleAPICalled`,
    `exceptionThrown`, `bindingCalled`.
  - Targets (pages, workers) come from the browser's `Target` domain and the HTTP endpoints
    `/json/version`, `/json/list` (viewer). There are no threads in `Debugger`: one session per
    target.
  - **No time travel**: no step back or reverse continue in `Debugger` (`js_protocol.json`).
- **Transport and format.** JSON messages over a WebSocket, `{ id, method, params }` and events
  `{ method, params }`; Chrome serves the schema of its build at `/json/protocol` (viewer).
- **Versions and support.** Three published targets: tip-of-tree ("changes frequently, and can
  break at any time. Backwards compatibility is not guaranteed"), the v8-inspector protocol for
  Node, and "stable 1.3", "a historical snapshot tagged at Chrome 64". "CDP is not a public or
  supported API for Chrome … Direct use of CDP by third-party applications is unsupported" (viewer).
  Items carry `experimental`/`deprecated` flags (ten experimental commands in `Debugger` today).
- **Node and V8.** "Node.js inspector supports all the Chrome DevTools Protocol domains declared by
  V8"; `node --inspect` listens on `127.0.0.1:9229`, a client connects to
  `ws://127.0.0.1:9229/<uuid>` found through `/json/list`; in process, `inspector.Session.post
  ('Runtime.evaluate', …)` talks to the same back-end ([inspector](https://nodejs.org/api/inspector.html),
  [debugging guide](https://nodejs.org/en/learn/getting-started/debugging)). Cloudflare Workers
  expose the same DevTools locally through `wrangler dev`, Vite, the dashboard and the playground
  ([dev-tools/index.mdx](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/workers/observability/dev-tools/index.mdx)).
- **Who consumes it.** Chrome DevTools, Puppeteer, Lighthouse, ChromeDriver; VS Code's `js-debug`
  is "a DAP-based JavaScript debugger" that drives Node, Chrome, Edge and Workers over CDP and
  answers the IDE in DAP ([vscode-js-debug](https://github.com/microsoft/vscode-js-debug)); the
  Workers docs attach VS Code to port 9229 through it
  ([breakpoints.mdx](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/workers/observability/dev-tools/breakpoints.mdx)).
- **Fit (inference).** CDP's debugger is V8's: frames are JavaScript functions at script
  locations, values are V8 remote objects. Our engine's own code is already debuggable this way on
  every runtime that has an inspector, at the JavaScript level. To show *processes* in DevTools we
  would have to impersonate scripts, call frames and remote objects, against a protocol its owner
  calls unsupported and unstable, with no history or time travel and no threads.

### 2.2 Debug Adapter Protocol (DAP): what #590 lacks

- **No version number, only capabilities.** "The protocol is still at its first version because it
  was an explicit design goal to support new feature in a completely backward compatible way …
  every new feature gets a corresponding flag … The absence of the flag always means that the
  feature is not supported" ([overview.md](https://github.com/microsoft/debug-adapter-protocol/blob/main/overview.md),
  "Initialization"). The client sends its own flags and identity in `initialize` (`clientID`,
  `clientName`, `adapterID`, `locale`, `linesStartAt1`, `pathFormat`, `supportsStartDebuggingRequest`,
  `supportsInvalidatedEvent`, …); the adapter answers with `Capabilities`. The changelog numbers
  spec revisions (1.71.x is the latest: integer ranges, `outputPresentation`) but nothing on the
  wire carries them ([changelog.md](https://github.com/microsoft/debug-adapter-protocol/blob/main/changelog.md)).
- **Base protocol.** A header with `Content-Length`, then JSON with `seq`, `type`
  (`request`/`response`/`event`), `command` and `arguments` (overview.md, "Base protocol"). It is
  not JSON-RPC. "The most important data type used in the protocol are strings, because that's
  what the end user will see in the UI": DAP is a UI-level protocol, by design.
- **Hosting.** The tool starts the adapter as a process over stdin/stdout, or connects to a running
  one on a port (overview.md, "Debug Session Start"). VS Code also takes an adapter as a server, a
  named pipe, or `DebugAdapterInlineImplementation`, an adapter object running inside the extension
  ("Handle a Debug Adapter Protocol message") (`@types/vscode` 1.146.0), which also works in VS Code
  for the web **(inference from the API's shape: it needs no process)**.
- **Extension.** `Request.command` is a free string, so custom requests and events ride the same
  connection (`debugAdapterProtocol.json`); VS Code exposes them as `DebugSession.customRequest`
  and `debug.onDidReceiveDebugSessionCustomEvent`. A generic client ignores them; an IDE extension
  can render them in a webview, as Temporal's does (§2.7).
- **Clients.** The registry lists VS Code, Visual Studio (and for Mac), Eclipse (LSP4E), Emacs
  (`dap-mode`, `dape`), Vim and Neovim (`vimspector`, `nvim-dap`), Theia, OpenSumi, Cloud Studio,
  IntelliJ through Red Hat's LSP4IJ plugin, Zed and Kate ([tools.md](https://github.com/microsoft/debug-adapter-protocol/blob/gh-pages/_implementors/tools.md)).
  JetBrains IDEs reach DAP only through that plugin. Chrome DevTools does not speak DAP.
- **Fit.** As #590 found: good for stack, scopes, breakpoints, stepping and step back; no model of
  a run's history, a timeline or a process tree.

### 2.3 GDB/MI and the GDB remote serial protocol (briefly; not read directly)

GDB/MI is GDB's line-based, machine-oriented text interface for front ends: commands such as
`-break-insert`, `-exec-continue`, and asynchronous `*stopped` records; inferiors appear as thread
groups. The remote serial protocol (`$packet#checksum`) connects GDB to a stub on a target; it has
`bs`/`bc` packets for backward step and continue, and MI reports a target's `reverse` feature
([GDB Remote Protocol, Overview](https://www.gnu.org/software/emacs/manual/html_node/gdb/Overview.html);
[Packets](https://www.ece.villanova.edu/VECR/doc/gdb/Packets.html); a 2023 thread notes gdbserver
never implemented `bc`/`bs` ([gdb list](https://inbox.sourceware.org/gdb/0b610c90-0610-9f2b-5b31-470884f56a04@arm.com/))).
These pages were reached through search results only. Fit **(inference)**: native-code centric
(registers, memory, addresses), reached by IDEs through adapters.

### 2.4 JDWP / JDI (briefly)

JDWP is the JVM's binary wire protocol, organised as numbered command sets (`VirtualMachine`,
`ThreadReference`, `ThreadGroupReference`, `StackFrame`, `EventRequest`, `Event`, …) with
capabilities such as `canPopFrames` and `canForceEarlyReturn`
([jdwp.spec](https://github.com/openjdk/jdk/blob/master/src/java.se/share/data/jdwp/jdwp.spec)).
Events are requested by kind (`BREAKPOINT`, `SINGLE_STEP`, `METHOD_ENTRY`, `FIELD_MODIFICATION`,
`THREAD_START`, …) narrowed by modifiers (`Count`, `ThreadOnly`, `ClassMatch`, `LocationOnly`,
`FieldOnly`, `Step`, `InstanceOnly`, …). The `Conditional` modifier's `exprID` is marked "For the
future": conditions are evaluated by the debugger (JDI, the Java API over JDWP), not the VM.
Threads nest in thread groups, the one standard protocol here with a hierarchy of execution units.
No time travel. Fit **(inference)**: JVM-only; its event-request-with-modifiers model is a good
pattern for our breakpoint kinds (state entry, event, spawn, data change).

### 2.5 DBGp (briefly)

DBGp 1.0 (draft 22, ActiveState and Xdebug) connects an IDE to a dynamic-language engine (PHP via
Xdebug, historically Python, Perl, Tcl): the engine connects out (standard port 9000) and sends an
XML `init` packet; the IDE sends command lines (`breakpoint_set -i <id> -t <type> -- base64(expr)`)
and gets XML back ("to avoid the requirement that a debugger engine has an XML parser"). Six
breakpoint types (line, call, return, exception, conditional, watch), `stack_get`, `context_get`,
`property_get/set`, `eval`, continuation commands `run`/`step_into`/`step_over`/`step_out`, feature
negotiation (`feature_get`/`feature_set`). "The debugger protocol is designed to use a separate
socket connection for each process or thread", and `init` carries `parent`, "the appid of the
application that spawned the process" ([dbgp.html](https://github.com/xdebug/xdebug.org/blob/master/html/docs/include/features/dbgp.html)).
Fit **(inference)**: one connection per child with a parent link is the same answer as DAP's
`startDebugging`; no history.

### 2.6 Firefox Remote Debugging Protocol and WebDriver BiDi

- Firefox's protocol is actor-based: JSON packets `{ "to": actor, "type": … }` and
  `{ "from": actor, … }` over a byte stream; every actor (tab, thread, frame, breakpoint) lives in a
  tree under `root`, and closing an actor closes its descendants; thread-like actors move between
  states with notifications. It "ought to be sufficiently general to be extended for use with other
  sorts of clients … and servers" ([protocol.md](https://github.com/mozilla-firefox/firefox/blob/main/devtools/docs/contributor/backend/protocol.md)).
  Only Firefox DevTools speaks it.
- Firefox's remote-protocol docs now list Marionette and WebDriver BiDi only
  ([remote/doc/index.md](https://github.com/mozilla-firefox/firefox/blob/main/remote/doc/index.md)).
  WebDriver BiDi "defines a protocol for introspection and remote control of user agents" with
  modules `session`, `browser`, `browsingContext`, `emulation`, `network`, `script`, `storage`,
  `log`, `input`, `webExtension`: no breakpoints or stepping
  ([index.bs](https://github.com/w3c/webdriver-bidi/blob/main/index.bs)). It is the W3C standard for
  browser automation, not for debugging.
- Fit **(inference)**: the actor tree (lifetimes nested like our instances, every artifact
  addressable) is the closest wire model to ours, but there is no client to gain.

### 2.7 Workflow, state-machine and business-process engines

| Engine | What it offers a debugger | Source |
|---|---|---|
| Windows Workflow Foundation | Breakpoints on activities in the designer, in XAML, in code, through Visual Studio's own debugger, attach and remote included; the "workflow debugger service" is public for re-hosted designers. `System.Activities.Debugger.StateManager` defines a "state" per source location, "bakes" generated "islands" of code, and calls `EnterState`/`LeaveState` so the CLR debugger shows workflow states as stack frames | [debugging-workflows.md](https://github.com/dotnet/docs/blob/main/docs/framework/windows-workflow-foundation/debugging-workflows.md), [StateManager.cs (mirror)](https://github.com/nlh774/DotNetReferenceSource/blob/master/ndp/cdf/src/NetFx40/System.Activities/System/Activities/Debugger/StateManager.cs) |
| Temporal | A VS Code extension replays a workflow by id or from a history file in a replay worker: "Set breakpoints in code or on history events", with a history panel beside the JavaScript debugger | [vscode-debugger-extension](https://github.com/temporalio/vscode-debugger-extension) |
| AWS Step Functions | `TestState` runs one state in isolation with `inspectionLevel` `INFO`/`DEBUG`/`TRACE`, optional mocks, up to five minutes; no breakpoints or stepping | `@aws-sdk/client-sfn`, `TestStateCommand.d.ts` |
| BPMN (bpmn-io, Camunda) | bpmn-js Token Simulation: "a BPMN 2.0 specification compliant token simulator" over the diagram, no engine attached | [bpmn-js-token-simulation](https://github.com/bpmn-io/bpmn-js-token-simulation) |
| XState / Stately | `@statelyai/inspect`: one-way stream, no control (#590 §3) | #590 |

No engine publishes a debug wire protocol of its own, and BPMN, SCXML and the Amazon States
Language define none. **There is no accepted standard for debugging workflows or state machines
(inference from the absence across these sources).** The two patterns that exist are: map process
states onto the host language's debugger (WF's islands; Temporal's replay under the JS debugger),
and keep the run's history in a panel of one's own beside it (Temporal).

### 2.8 Summary

| Protocol | Units of execution | Time travel | Format | Extensible | Clients | Fit for hierarchical, durable runs |
|---|---|---|---|---|---|---|
| CDP | target per session, no threads | none | JSON-RPC-like over WebSocket | no (vendor-owned, unstable) | Chrome DevTools, Puppeteer, js-debug | poor |
| DAP | flat threads; child sessions | `stepBack`, `reverseContinue` | `Content-Length` + JSON | custom commands, capabilities | most IDEs | core fits; history custom |
| GDB/MI + RSP | thread groups, threads | `bs`/`bc`, MI `--reverse` | text / packets | MI commands | GDB front ends | poor |
| JDWP | thread groups (tree) | none (pop frames) | binary command sets | no | JDI tools | patterns only |
| DBGp | one socket per process, `parent` | none | command lines out, XML back | features | PHP IDEs | patterns only |
| Firefox RDP | actor tree | none | JSON packets | actors | Firefox DevTools | model only |
| WebDriver BiDi | browsing contexts | none | JSON over WebSocket | modules | automation | not a debugger |

## 3. LSP and DAP

- **Common origin.** DAP's overview cites LSP as the same idea "introduced in 2016 … which
  standardized an abstract protocol between an editor or IDE and a server providing 'language
  smartness'"; both come from the VS Code team and both repositories are Microsoft's.
- **Shared base, different content.** Both frame messages with a `Content-Length` header and an
  ASCII header part. LSP's content "uses JSON-RPC" and "always uses '2.0' as the `jsonrpc`
  version" ([LSP 3.17](https://github.com/microsoft/language-server-protocol/blob/gh-pages/_specifications/lsp/3.17/specification.md),
  "Base Protocol"); DAP's content is its own `seq`/`type`/`command` JSON. Both negotiate features by
  capability flags; LSP also numbers versions (3.17, now 3.18).
- **Hosting.** An editor runs one language server per language and one debug adapter per session;
  VS Code hosts both from extensions **(inference from the two APIs)**.
- **Where they meet.** LSP 3.17's `textDocument/inlineValue` asks the language server which values
  to show at the end of lines; its context carries "the stack frame (as a DAP Id) where the
  execution has stopped" (`frameId`) and `stoppedLocation`
  ([inlineValue.md](https://github.com/microsoft/language-server-protocol/blob/gh-pages/_specifications/lsp/3.17/language/inlineValue.md)).
- **For us (inference).** If process definitions are edited as text (a chart file, prompts), an
  LSP server gives diagnostics (unknown events, unreachable states, a manifest's schema), go to
  definition across a process library, completion of event names, and inline values of state data
  while stopped. That is a separate, later question from the debug protocol, and it would make a
  DAP adapter's `Source`/`line` mapping (the definition as source, #590 §2) line up with the file
  the person edits.
- **LSIF.** A format "for language servers or other programming tools to dump their knowledge about
  a workspace" to answer LSP requests without running the server
  ([LSIF 0.6.0](https://github.com/microsoft/language-server-protocol/blob/gh-pages/_specifications/lsif/0.6.0/specification.md)).
  It is not about runs; it is relevant only as precedent for a queryable dump (§5).

## 4. Should we adopt one?

| Option | Clients gained | Still custom | Portability of the core | With observable objects and A2UI |
|---|---|---|---|---|
| **A. DAP as the core's protocol** | every DAP IDE | history, timeline, jump to step, process tree, held and forced events, input requests, definition graph: all custom requests that only our client reads | DAP messages are plain JSON, portable; but `Content-Length` framing, stdin/port hosting and a single session per debuggee are the IDE's world | a second wire beside the A2UI profile; strings for the UI, not data; multiple subscribers (DAP has one client per session) must be added |
| **B. CDP as the core's protocol** | Chrome DevTools (as a JS debugger) | everything about processes, and faking V8's scripts and remote objects | portable JSON over WebSocket, but owned by Chrome and unstable | the same objection, worse fit |
| **C. Our own protocol + a DAP adapter** (#590) | every DAP IDE, through the adapter | the extras, as DAP custom requests for our own IDE extension | the core stays free of IDE hosting | one wire: the debug module publishes observable objects; the adapter and the A2UI debugger views both consume them |
| **D. DAP + our custom requests, natively** | as A | as A, but on DAP's wire | as A | as A |

Observations **(inference)**:

- A and D differ only in naming. Either makes DAP's limits the engine's: one client per session,
  strings instead of data, a stop-centric model where the run history is the primary thing. Our
  views, agents and several people at once need the data, live, shared; that is what the published
  objects and the A2UI profile give.
- B gains a client that would show processes as fake JavaScript. CDP stays useful as it is: for
  debugging the engine's own code, on Node and in Workers.
- C keeps one model and two consumers. The cost of the adapter is low *if our operations already
  carry DAP's names and fields*: threads ≈ instances, frames ≈ the active path, scopes ≈ state data,
  breakpoints with `condition`/`hitCondition`/`logMessage` and `hitBreakpointIds`, `stopped`
  reasons, `stepIn`/`next`/`stepOut`/`stepBack`/`reverseContinue`. This is the useful part of D.
- **The human's split, read against #592.** "A standard protocol plus observable objects" maps
  onto: the core exposes observable objects (runs, instances, snapshots, history, files) and gate
  controls; the *debug module* exposes the debugger operations, DAP-shaped; adapters map them to
  DAP for IDEs and to A2UI surfaces for our own debugger views. The standard protocol lives at the
  edge, as an adapter, which is what DAP itself expects ("an intermediary component takes over the
  role of adapting an existing debugger or runtime API", overview.md).
- **Coexistence with the A2UI profile.** Today the ADR says the debug protocol *extends* the A2UI
  profile (asked for in `hello`). The proposal keeps A2UI for visualization only. Both can hold:
  the debugger's state (breakpoints, selection, cursor, the history page shown) is a set of
  published view objects; an A2UI client sees them as surfaces and writes through `setData` and
  actions, as for any view; the DAP adapter reads the same objects through the hub's API, not
  through A2UI. What has to be decided is whether a non-renderer client (the DAP adapter, an agent)
  may read the objects directly, which the one-wire ADR excluded. **This is the decision #595
  needs from the human.**
- **Hosting the adapter.** Node process over stdio for Neovim, Emacs, Zed and IntelliJ; inside a
  VS Code extension as `DebugAdapterInlineImplementation`, connecting to the engine over the
  platform's own transport (WebSocket or MessagePort). Nothing of it enters the core.

## 5. Datalog

### 5.1 Prior art

- **Relational queries over recorded executions.** WinDbg's Time Travel Debugging exposes a trace
  as data-model objects queried with LINQ: `dx @$cursession.TTD.Calls("kernelbase!GetLastError")
  .OrderBy(c => c.TimeStart)`, `TTD.Memory(start, end, "rwec")`; each result carries `TimeStart`
  and `TimeEnd` positions one can travel to
  ([object model](https://github.com/MicrosoftDocs/windows-driver-docs/blob/staging/windows-driver-docs-pr/debuggercmds/time-travel-debugging-object-model.md),
  [calls objects](https://github.com/MicrosoftDocs/windows-driver-docs/blob/staging/windows-driver-docs-pr/debuggercmds/time-travel-debugging-calls-objects.md)).
  This is the closest shipped precedent for "find steps where X, then jump there".
- **Pernosco** (search results only): an "omniscient database" of an rr recording, queried for
  executions of functions or lines "with conditions and printed expressions … by consulting the
  database instead of having to reexecute the program"
  ([O'Callahan, 2019](https://robert.ocallahan.org/2019/11/omniscient-printf-debugging-in-pernosco.html)).
- **Expositor** (ICSE 2013, search results only): scriptable time-travel debugging over GDB and
  UndoDB where "the execution trace, which is a time-indexed sequence of program state snapshots"
  is a first-class, lazily filled value
  ([paper](https://www.cs.umd.edu/~mwh/papers/icse13main-p326-p-15890-preprint.pdf)).
- **PQL** (OOPSLA 2005, search results only): queries over sequences of events on related objects,
  "systematically translated into Datalog" and evaluated by bddbddb, matched at run time by
  instrumentation ([paper](https://www.doc.ic.ac.uk/~livshits/papers/pdf/oopsla05.pdf)).
- **Datalog for program analysis.** CodeQL's QL: "the semantics of QL are based on Datalog … QL
  inherits recursive predicates from Datalog, and adds support for aggregates"
  ([about-the-ql-language.rst](https://github.com/github/codeql/blob/main/docs/codeql/ql-language-reference/about-the-ql-language.rst)).
- **Process mining.** Event logs are relational: OCEL 2.0 offers SQLite, XML and JSON formats, the
  SQLite one for "efficient SQL querying" of events, objects and their relations
  ([OCEL 2.0, arXiv:2403.01975](https://arxiv.org/abs/2403.01975), search results only). A run
  history with instances as objects fits that shape **(inference)**.

### 5.2 Embeddable engines (JS/TS)

| Engine | Form | Size | Maintained | Notes |
|---|---|---|---|---|
| `@statewalker/webrun-biscuit` 0.3.1 | pure TS, no Node built-ins, deps `@noble/*` | 28 KB gzip (whole package, measured) | ours, 2026-12 | Biscuit's Datalog with expressions, an "origin-tracked fixpoint engine, expression VM", run limits `maxFacts`/`maxIterations`/`maxTimeMs`; "runs in Node, browsers, Workers and Durable Objects" (README). Shaped for authorization (origins, trust scopes) |
| `datascript` 1.8.1 | ClojureScript compiled to JS | 467 KB, 101 KB gzip (measured) | releases Aug 2026, Oct 2025 | in-memory triple store, Datomic-style queries, "meant to run inside the browser"; no `eval`/`new Function` in the bundle (measured); history must be modeled as facts |
| `@dxos/datalog` 0.17.0 | TS, one dep | 305 KB unpacked | Nov 2026 | "incremental stratified semi-naive evaluation with provenance"; license FSL-1.1-Apache-2.0, not open source until it converts |
| `@suss/datalog` 0.41.0 | TS, no deps | 225 KB unpacked | Nov 2026 | semi-naive with stratified negation; young |
| `datahike` 0.8 | ClojureScript | 10.7 MB unpacked | Dec 2026 | durable, EPL-1.0 |
| `cozo-lib-wasm` 0.7.6 | Rust → WASM | 12.3 MB unpacked | last release Dec 2023 | has time travel; stale |
| Nemo | Rust, browser WASM build | — | active (TU Dresden) | analytic rule engine; no npm package for embedding found |
| Datalevin | JVM | — | — | not usable in browsers or Workers |

Whether each runs on workerd was not tested here **(inference: the pure-JS ones need nothing
workerd lacks; WASM ones add size and instantiation)**.

### 5.3 Datalog versus a small expression language

- **CEL** is "memory-safe, side-effect-free, terminating, strongly-typed, dynamically-typed,
  gradually-typed" and "evaluates in linear time, is mutation free, and not Turing-complete"
  ([langdef.md](https://github.com/google/cel-spec/blob/master/doc/langdef.md),
  [README](https://github.com/google/cel-spec/blob/master/README.md)). JS implementations:
  `@marcbachmann/cel-js` 8.0.0 (no deps, 227 KB unpacked), `@bufbuild/cel` 0.6.2 (with an RE2
  engine), `cel-js` 0.8.2.
- A breakpoint condition or watch is one predicate over one step's data (the instance's variables,
  the event, the state path), evaluated at every candidate step, ideally in the gate's hot path.
  That wants a terminating expression with a fixed cost: CEL's shape. JDWP and DAP both leave the
  condition a string the debugger interprets **(inference)**.
- History questions join across steps and instances and recurse over the instance tree: "steps
  where state X was entered while `y > 3`", "instances alive at stamp s", "every descendant of
  instance i that touched file f". In Datalog, over facts the engine already logs:

  ```
  entered(Step, Inst, State).   value(Step, Inst, Key, V).   stamp(Step, S).
  spawned(Step, Parent, Child). ended(Step, Inst).
  hit(Step) :- entered(Step, I, "X"), value(Step, I, "y", V), V > 3.
  alive(I, S) :- spawned(P, _, I), stamp(P, S0), S0 <= S, !ended_by(I, S).
  descendant(A, B) :- spawned(_, A, B).
  descendant(A, C) :- descendant(A, B), spawned(_, B, C).
  ```

  (sketch; `ended_by` is a helper rule.) SQL could say the same with recursive CTEs, but not
  portably in browsers and Workers without SQLite **(inference)**.

### 5.4 The three uses

- **(a) Conditions and watches:** an expression language (CEL or a CEL subset), not Datalog. A
  later "history-aware" condition ("entered X twice since Y") can be a Datalog rule evaluated
  incrementally as steps are appended, which Biscuit's or DXOS's engines support **(inference)**.
- **(b) Queries over the run history:** Datalog fits well, with the facts derived from the log
  chunks (one fact table per entry kind) and results carrying stamps the debugger can jump to,
  as TTD's positions do.
- **(c) A query language for debuggers and agents:** yes, read-only, bounded by run limits (as
  Biscuit's engine already enforces), offered as a debug-module operation and an agent tool.
  Agents write Datalog less reliably than SQL **(inference)**; a fixed set of named queries over
  the same rules (instances alive at s, visits of a state, last write of a key) should come first.

## 6. Recommendation (inference)

1. **Adopt no protocol as the core's.** CDP is unsupported for third parties and models
   JavaScript; DAP models one stopped debuggee for one IDE and has no history. Neither carries the
   run history, the instance tree or the people answering.
2. **Shape the debug module's operations after DAP**: reuse its names and fields for threads
   (instances), stack (active path), scopes (state data), breakpoints (`condition`,
   `hitCondition`, `logMessage`, kinds as JDWP-style event requests: state entry, event, spawn,
   data change, gate failure), `stopped` reasons and stepping including `stepBack`. Add our own
   operations for history (page, jump to stamp, timeline), the instance tree, held and forced
   events, input requests, alternatives and queries.
3. **Ship a DAP adapter as its own package** (stdio for Neovim, Emacs, Zed, IntelliJ through LSP4IJ;
   inline in a VS Code extension), with our extras as custom requests rendered by that extension's
   panel, Temporal's pattern. Nothing of it in the core.
4. **Settle with the human** whether the debug module's objects reach non-renderer consumers (the
   DAP adapter, agents) directly or only through the A2UI profile.
5. **Conditions in CEL** (or a subset); **history queries in Datalog**, starting from named
   queries; evaluate Datalog with an engine extracted from `@statewalker/webrun-biscuit`'s, or
   DataScript if a triple store is wanted.
6. **LSP later**, for editing process definitions, separate from the debug protocol.

## What this changes in the earlier note

- #590 recommended "our own protocol plus a DAP adapter"; this note keeps it and adds that our
  operations should **reuse DAP's vocabulary**, so the adapter is thin, and that the extras ride as
  DAP custom requests to our own IDE extension.
- #590 treated DAP as the only accepted option; CDP is now ruled out on its owner's own terms, and
  no workflow standard exists to take instead.
- #590 counted IDE clients loosely; the registry adds JetBrains (through LSP4IJ), Zed, Kate and
  Theia, and shows DAP has no version handshake, only capabilities.
- New: breakpoint kinds follow JDWP's event-request-with-modifiers pattern; conditions are an
  expression language; history queries are Datalog.

## Sources

Linked inline where used. Not linked above: CDP's
[js_protocol.json](https://github.com/ChromeDevTools/devtools-protocol/blob/master/json/js_protocol.json)
and [viewer](https://github.com/ChromeDevTools/debugger-protocol-viewer) (published at
https://chromedevtools.github.io/devtools-protocol/);
[debugAdapterProtocol.json](https://github.com/microsoft/debug-adapter-protocol/blob/main/debugAdapterProtocol.json);
`@types/vscode` 1.146.0 (`index.d.ts`); LSP
[3.18](https://github.com/microsoft/language-server-protocol/blob/gh-pages/_specifications/lsp/3.18/specification.md);
GDB/MI's canonical page https://sourceware.org/gdb/current/onlinedocs/gdb.html/GDB_002fMI.html (not
reachable from the session); `@aws-sdk/client-sfn` (`dist-types/commands/TestStateCommand.d.ts`);
npm metadata and tarballs on 2026-12-08 of `@statewalker/webrun-biscuit` 0.3.1 (README,
`src/datalog.ts`), [datascript](https://github.com/tonsky/datascript) 1.8.1 (README, CHANGELOG),
`@dxos/datalog` 0.17.0, `@suss/datalog` 0.41.0, `datahike` 0.8.2024,
[cozo-lib-wasm](https://github.com/cozodb/cozo) 0.7.6, [Nemo](https://github.com/knowsys/nemo),
`@marcbachmann/cel-js` 8.0.0, `@bufbuild/cel` 0.6.2, `cel-js` 0.8.2.
