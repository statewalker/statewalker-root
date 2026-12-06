# What does A2UI 1.0 cover for HITL input requests?

Research for `statewalker/statewalker-root#591`. Sources read on 2026-12-06. Statements marked
**(inference)** are this note's own reasoning, not a source's claim. A2UI was read from a clone of
`https://github.com/google/A2UI` at commit `aaf3b14` (2026-12-04); its own links now point to
`github.com/a2ui-project/a2ui`, and the GitHub API was not reachable from the session, so release
pages were not read. Paths below are relative to that clone. The npm dates come from
`npm view @a2ui/web_core time`. The prototypes were read from `statewalker/statewalker-fsm` at
`origin/protos` commit `057ef4d` (2026-12-06) with `git show`, without changing the checkout.

## Question

The map "FSM process engine: execution, debugging and HITL on statewalker-fsm"
(`statewalker/statewalker-root#586`) needs to know what A2UI offers when a process stops for a
human: forms, questions, approvals, a choice plus free text, file uploads, validation, and
returning the answer as an event. How does that compare with the platform ADR
[`2026-11-20-a2ui-client-spec-layer.md`](../adr/2026-11-20-a2ui-client-spec-layer.md), with how
`protos/process-explorer-a2ui` streams its stops today, and with the `InputRequest` of
`protos/process-with-history`? What would an engine-level input request still need?

## 1. Which A2UI version is current

- **v1.0 exists and is the current version.** `specification/versions.json`, which calls itself
  the "single source of truth for A2UI protocol version status", lists `v1.0` as `current`,
  `v0.9.1` and `v0.9` as `previous`, `v0.8` as `deprecated`. The commit that marked v1.0 current
  is `dee81679` (2026-11-05, "docs: mark v1.0 as the current protocol version (#3999)").
- The spec itself (`specification/v1_0/docs/a2ui_protocol.md`) is headed "A2UI Protocol v1.0,
  Status: Current, Created: Nov 20, 2025, Last Updated: Jun 8, 2026": the text had been drafted
  long before it was declared current. The ADR's "A2UI 1.0 shipped on 2026-11-11" does not match
  any date found here; the closest are the version flip on 2026-11-05 and `@a2ui/web_core` 0.16.0
  on 2026-11-23 (**(inference)**: the ADR date is probably a release-note or npm date not
  re-read here; it does not change anything below).
- The renderer core the ADR builds on is `@a2ui/web_core`, now at **0.17.0** (2026-12-01); its
  version numbers are independent of the protocol version.
- What was read: the v1.0 protocol spec, the v1.0 A2A extension
  (`specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`), the v1 basic
  catalog (`catalogs/basic/v1/catalog.json`), the docs site's roadmap
  (`docs/site/src/content/docs/roadmap.mdx`), the proposal
  `specification/proposals/user_initiated_functions.md`, and the v0.9 spec for the comparison
  with the prototype.

## 2. What A2UI 1.0 offers for a stop

### Messages and the return path

- Agent → renderer: `createSurface`, `updateComponents`, `updateDataModel`, `deleteSurface`, plus
  v1.0's new `callRendererFunction` and `agentFunctionResponse` (spec, "Envelope message
  structure"). `createSurface` may now carry the initial `components` and `dataModel`, so one
  message builds a whole form ("Single-Message UI Instantiation", "Changes from previous versions").
- Renderer → agent: `action`, `callAgentFunction`, `rendererFunctionResponse`, `error` (spec,
  "Renderer-to-agent event messages").
- **The answer comes back as `action`**: `name`, `surfaceId`, `sourceComponentId`, `timestamp`,
  optional `userMessage` (a human-readable line the renderer resolves, e.g. "Submitted order
  #123"), `context` (the action's parameters with every binding resolved) and optional
  `metadata.extensions` (spec, "`action`"). An agent action is declared on a component as
  `action: { event: { name, userMessage?, context? } }` ("Agent actions").
- **Form state stays local until an action.** Input components are two-way bound to the surface's
  data model; typing "does **not** automatically trigger network requests"; the state goes to the
  agent only with a user action, through `context` paths ("Two-way binding & input components",
  "Example: form submission pattern"). With `createSurface.sendDataModel: true` the renderer
  attaches the surface's whole data model to the transport metadata of every message it sends, and
  only to the agent that created the surface ("Renderer to agent updates").
- The protocol is transport-agnostic; the transport must deliver in order, frame messages and
  carry metadata; the return channel is "optional" in general but required for interactive apps
  ("The transport contract"). "End of agent turn is signaled by transport layer" (spec,
  introduction). Bindings: AG-UI, A2A, MCP, plus SSE/JSON-RPC, WebSockets, REST.
- Over A2A, A2UI messages travel as `DataPart`s with `mimeType: application/a2ui+json`, an action
  going back the same way; renderer capabilities ride on each message and are scoped to that turn
  (A2A extension, "Data encoding", "Capability scoping").

### Inputs in the basic catalog

The v1 basic catalog has 18 components (`catalogs/basic/v1/catalog.json`; spec, "Basic Component
Catalog"). The input ones:

| Need | Basic catalog |
| :--- | :--- |
| Free text | `TextField` with `variant` `shortText` / `longText` / `number` / `obscured`, `label`, `placeholder`, `value` |
| Yes/no | `CheckBox` (`label`, boolean `value`) |
| One or several choices | `ChoicePicker`: `variant` `mutuallyExclusive` / `multipleSelection`, `options: [{label, value}]`, `value` a string list, `displayStyle` `checkbox` / `chips`, `filterable` |
| Numbers, dates | `Slider` (`min`, `max`, `steps`), `DateTimeInput` (`enableDate`, `enableTime`, `min`, `max`) |
| Approve / revise | no component: two `Button`s with different `action.event.name`s, optionally a `TextField` for the feedback |
| Dialog | `Modal` (`trigger`, `content`) |
| **File upload** | **none.** The only "upload"/"attachFile" strings in the catalog are icon names. |

- "Choice plus free text" (pick an option or write your own) has no single component: it is a
  `ChoicePicker` beside a `TextField`, with whatever rule the author encodes in checks
  **(inference)**.
- Custom components are allowed through catalogs (spec, "The component catalog"); the ADR's
  `defineComponent` catalog is how statewalker would add an upload or a question component.

### Validation

- Inputs (and `Button`) carry `@checks`, a list of `CheckRule { condition, message }`; a
  condition is a binding or a `FunctionCall` returning a boolean or a `ValidationResult
  { valid, code?, message?, severity: error|warning|info }` ("Component Validation & Check
  Rules").
- Basic functions: `required`, `regex` (an A2UI regex dialect with a safety check), `length`,
  `numeric`, `email`, combined with `and` / `or` / `not` ("Functions").
- **A button whose check fails is disabled**, which is the usual "cannot submit until valid"
  ("Example: button validation").
- **Server-side checks while the user fills the form**: a check may call a function the renderer
  does not implement; the renderer then sends `callAgentFunction` and waits for
  `agentFunctionResponse`, showing a pending state; a failed or timed-out call makes the check
  `valid: false` ("`callAgentFunction`", "Asynchronous Evaluation & Pending States",
  "Failure Propagation & Recovery Rules"). Reactive calls may be shared and cached; action calls
  are sent every time. No timeout value is defined.
- **No server-side refusal of a submitted answer is defined.** After an `action`, the agent can
  only send new UI (`updateComponents` / `updateDataModel`) showing the error; there is no reply
  correlated to the action (**(inference)** from the message lists above; the prototype's README
  says the same of its trimmed copy: "no replies").

### What A2UI does not have

From the v1.0 spec, catalog, A2A extension and roadmap:

- no notion of a pending request, a run, a deadline, a timeout or an expiry (the only "expired" in
  the spec is the example error code `EXPIRED_CARD`); the only timeout mentioned is that of a
  routed function call, with no value;
- no identity of who answered and no permission model for answering; `action.metadata.extensions`
  is offered for "client-side action attestations, audit signatures, or authorization tokens"
  ("Extensions", "Wire Containers"), but nothing defines them;
- no file or binary transfer;
- no partial-answer or draft message: partial state exists only as the local data model, sent with
  the next action or `sendDataModel`;
- **no reattach**: `surfaceId` "must be globally unique for the renderer's lifetime", re-creating
  an existing id is `INTEGRITY_ERROR` ("`createSurface`"), and there is no renderer message asking
  for a surface's current state. A new page is a new renderer; the agent must send the surface
  again, whole (**(inference)**: `createSurface` with `components` and `dataModel` makes that one
  message);
- no "human in the loop", "approval" or "input-required" concept anywhere in the spec or docs
  (searched). HITL is left to the transport or the agent framework.

## 3. The ADR against 1.0

The ADR ([`2026-11-20-a2ui-client-spec-layer.md`](../adr/2026-11-20-a2ui-client-spec-layer.md))
pins 1.0 and decides, among others:

- **Events are a client-side extension** routed by component type, and **editable state is
  two-way bound**, "a view writes back to its bound data path, and events carry intent"
  (Decision 4). 1.0 already gives two-way binding to its input components and `action.event` for
  intent; the ADR's component events (`defineComponent({ events })`) are the extension for
  catalog components 1.0 does not describe.
- User actions become platform commands or calls to the server half; agent-originated actions
  pass Allow/Ask/Block (Decision 4). A2UI itself has no such gate.
- Its open points: patching large documents, and conflicts between an agent's update and a
  pending write-back (Consequences). Both apply to a form a person is half-way through when the
  process updates it **(inference)**.
- The ADR does not mention files, deadlines, who answers, or reattaching a view; those are not
  decided anywhere yet.

## 4. How `protos/process-explorer-a2ui` streams its stops

- Its protocol is "v0.9's shape, trimmed" (`src/a2ui/protocol.ts`): `createSurface` (with a
  `slot` extension and `title`), `updateComponents`, `updateDataModel`, `deleteSurface` one way,
  `action { surfaceId, name, sourceComponentId?, context }` the other. Bindings are `{ path }`
  (v0.9) rather than 1.0's `{ "@path" }`; actions are flat `{ name, context }` rather than
  `action.event`; there is no `version`, `timestamp`, `@checks` or `sendDataModel`.
- A **user stop** is a state with `actor: "user"` and a `WidgetDef` with `stop: true`
  (`src/core/engine/types.ts`); the workspace view puts stops first in their region and marks
  them (`src/core/debugger/views.ts`, `workspaceView`, `USER_BADGE`: "Waits for the user: a
  form, a review or a confirmation").
- A widget returns an A2UI tree built with `src/a2ui/ui.ts` (its own catalog: `TextField`,
  `Checkbox`, `Select`, `ToggleGroup`, `Button`, `Document` with an `edit` action, …). Every
  control's action is `intent(name, ...args)`; `bindMount` adds the mount id, and the backend
  appends the control's value and calls the package's intent
  (`src/core/debugger/explorer-backend.ts`, `intent`).
- **The answer is not one message.** A stop is a set of small intents on the world (e.g.
  `answer(id, value)`, `acceptSuggestion(id)`, `toggleSource`, `editReport`) and one deciding
  intent (`settleRequirements`, `approveTemplate`, `approveReport`, …) that returns `{ facts }`;
  the trigger maps it to an event (`src-processes/product-report/handlers/intents.ts`,
  `handlers/triggers.ts`, `onIntent`). So partial answers already exist as edits of the world.
- **Validation is server-side, after the click:** an intent returns `{ error }` ("Still open:
  …") and the backend shows it as a flash; the event is not posted
  (`intents.ts`, `settleRequirements`; `explorer-backend.ts`; `engine/layers.ts`,
  `performIntent`).
- **The autopilot answers through the same intents** (`handlers/autopilot.ts`), and signals carry
  `by` (the layer that sent them), so the run log knows who decided.
- Typing stays local for fields bound to `{ path }`; a field with a literal value sends its action
  on blur or Enter (README, "Typing stays local"): an `onBlur`-style action 1.0's basic catalog
  does not have.
- **No reattach:** one `ExplorerBackend` per socket, disposed when it closes; "a reload is a new
  session" and "the session is gone either way: a reload starts the process again" (README,
  "A session per socket", "What will surprise you").

## 5. How `protos/process-with-history` models input requests

- `contract/context.ts`: `ctx.ask(request: InputRequest): Promise<InputResponse | undefined>`.
  `InputRequest = { kind, prompt, payload, files?, role? }`, with three "generic kinds every
  provider knows": `questions` (`payload.questions: [{ id, question, options? }]`), `approval`
  (`payload.summary`), `files` (`payload: { targetDir, pattern }`). `InputResponse` is an open
  record plus `respondent?`: `{ answers: {id: answer} }`, `{ decision: "approve"|"revise",
  feedback? }`, `{ files: {name: content} } | { copyFrom }`. `role` tells an agent answering in a
  person's place whom it stands in for.
- Answerers are `InputProvider { name, accepts(request), provide(request) }`
  (`engine/types.ts`); the engine asks the latest-registered provider that accepts the request
  and emits `input:request` / `input:response` (`engine/runtime.ts`, `ask`). Providers
  (`engine/inputs/providers.ts`): `TerminalInputProvider` (readline), `AgentInputProvider` (one
  agent CLI call, a JSON reply format per kind), `ScriptedInputProvider` (answers keyed by
  `state:kind`, `state` or `kind`; lists step through answers), and `UNATTENDED` defaults (first
  option, approve, no files). The CLI routes kinds to providers, e.g.
  `--input questions=agent,approval=terminal` (README).
- Request and response are written as `input-request.json` / `input-response.json` in the step's
  record directory (`runtime.ts`), so the history holds them.
- Undefined is "no answer": the handler decides what that means (`template-build`'s
  `handlers/inputs/requests.ts`). Partial answers are handled by the process, which merges new
  answers into earlier ones and asks only the open questions.
- `ask` is an in-process `await`; dumps are written at the end of a step, and a resume re-enters a
  leaf (`ResumePoint` `enter`) or replays its event (`after`) (`contract/context.ts`).
  **(inference)**: a run waiting in `ask` is not a dumped state of its own; a crash or a closed
  terminal while waiting loses the wait, and a resume asks again.

## 6. Gaps an engine-level input request needs filled

Each gap names what A2UI 1.0 gives (if anything) and what the engine must define. All of this
section is **(inference)** from §2–§5.

1. **Request types.** process-with-history's `questions` / `approval` / `files` are the right
   seed; the explorer's stops show a fourth, **edit a document or structure in place** (template,
   TOC, report). Add a single **choice with "other: free text"** and per-question types (text,
   number, date, one-of, many-of). A2UI's basic catalog covers rendering for all but files and
   in-place editing; the engine should own a typed request schema (the ADR's Zod) and generate the
   A2UI surface from it, so a terminal, an agent and a script answer the same schema without UI.
2. **Validation.** Two layers are needed: declarative checks the renderer runs (A2UI `@checks`,
   generated from the schema) and an authoritative check by the engine on submit, whose refusal
   must reach the person. A2UI has no reply to an `action`; the engine must define a refusal
   (re-send the surface with errors in its data model, or a `ValidationResult` per field).
   Agent and scripted answers need the same check (today `AgentInputProvider` trusts the JSON).
3. **Partial answers.** Decide whether a stop is one submit (process-with-history) or a stream of
   edits plus a decision (explorer intents). For a durable run, drafts should be saved on the
   engine side (`sendDataModel`, or explicit `saveDraft` actions), so a closed page loses
   nothing; this also meets the ADR's open conflict between an agent's update and a pending
   write-back.
4. **Who may answer.** A request needs an addressee (a person, a role, "any agent standing in for
   role X"), the answer a verified respondent (today a free `respondent` string or `by` layer).
   A2UI has only `action.metadata.extensions` as a place for attestations; the engine (platform
   auth, Allow/Ask/Block) must decide and record who answered, and whether an agent may answer
   in a person's place.
5. **Timeouts and defaults.** Neither A2UI nor either prototype has a deadline. Needed: a
   deadline per request, what happens at it (default answer like `UNATTENDED`, escalate to
   another answerer, fail the state), cancellation when the state exits (process-with-history's
   `ctx.signal` already aborts on exit) and a withdrawn surface (`deleteSurface`).
6. **Attachments.** No upload in A2UI. Needed: a catalog component for files (ADR
   `defineComponent`), and a transfer path outside the A2UI stream (upload to the workspace or a
   blob store, the action carrying references), with limits on names, types and size.
   process-with-history's `files` returns content inline or a host directory (`copyFrom`), which
   only works locally.
7. **Reattaching a view to a waiting run.** The request must be **engine state**, persisted with
   the run (an open request in the dump, with id, schema, draft and deadline), not a pending
   promise or a socket's session. Any view (new page, another device, another person) then
   lists open requests and gets the surface rebuilt from that state in one `createSurface` with
   `components` and `dataModel`, under a fresh `surfaceId` per renderer lifetime. Answers carry
   the request id, and a second answer to a closed request is refused.
8. **Correlation and history.** Every answer must name the request it answers (A2UI's
   `surfaceId` plus action `name` is not enough once a request is re-surfaced), and request,
   drafts, refusals and the final answer should be recorded in the run history, as
   process-with-history does with `input-request.json` / `input-response.json`.
9. **Protocol level.** The explorer prototype speaks trimmed v0.9; moving it to 1.0 means
   `@path`, `action.event`, `version`, `@checks`, and the ADR's upgrade shim for 0.9.1 input.

## Answer

A2UI 1.0 is real and current (marked so on 2026-11-05; read at commit `aaf3b14`,
`@a2ui/web_core` 0.17.0). It covers the **rendering and submit half** of a stop: forms from text
fields, checkboxes, single and multiple choice, sliders and dates; approve/revise as buttons;
local two-way binding; declarative checks that disable a submit button; agent-side checks through
`callAgentFunction`; and the answer returned as an `action` with resolved `context`, optionally
with the whole data model. It has **no file upload, no request identity, no reply or refusal for
a submitted action, no answerer identity or permissions, no deadlines, no drafts beyond the local
model, and no way to reattach a view** (a surface lives for one renderer's lifetime). Those belong
to an engine-level input request: a typed, persisted request (kind, schema, addressee, deadline,
draft, attachments by reference) that terminal, agent, scripted and A2UI answerers all answer,
with the engine validating the answer and rebuilding the surface for any view that attaches to
the waiting run **(inference)**.
