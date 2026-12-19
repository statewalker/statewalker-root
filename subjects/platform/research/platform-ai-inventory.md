# The platform's AI pieces, and what in statewalker-ai covers each

Research for `statewalker/statewalker-root#928`, part of the map #926 (move every AI and LLM
piece of the platform onto statewalker-ai). Read on 2026-12-19. Sources, read at these commits:

- **statewalker-platform `5fc669cc`** (`origin/main`), written `P:` below. The draft
  statewalker-platform#477 is the branch `claude/project-thread-u8ygat` at **`62a063cc`**, written
  `PR:`.
- **statewalker-ai `fdb07de`** (2026-12-17), written `AI:` below (all paths under `packages/`
  unless they start with `README`).

Every claim names its file. This note lists facts; it does not decide where the harness runs
(#929) or whose access rules win (#930).

## 1. What the platform's AI does today

Eleven modules use the AI contracts: the fragments `org.statewalker.model-proxy`, `.assistant`,
`.chat`, `.wiki`, `.planner`, `.fsm-process`, `.git`, `.todos` and the apps `assistant`, `chat`,
`code-studio` (found by `git grep` for `fragment.model-proxy` and `fragment.assistant/api` in
`src` files). The runtime's MCP edge is the twelfth: it calls the assistant's `AgentGate`.

**The one seam to a model is `ModelProxy.step(Step) → StepAnswer`**
(`P:fragments/org.statewalker.model-proxy/src/api.ts`). A step is `{ messages: [{ role:
system|user|agent|tool, text }], tools }`; the answer is `{ text?, toolCalls? }`. On main it is one
`POST <endpoint>` in the platform's own step format with `Bearer <key>`; no real provider's API
is spoken (`P:…/model-proxy/README.md`, last bullet of Provides; `P:…/model-proxy/src/proxy.ts`).
Four consumers call it: the assistant's session, the wiki's ask, fsm-process's `model` adapter,
and (through `RunTurn`) the chat.

**What #477 adds** (`git diff origin/main...62a063cc`, 17 files, +1059/−109):
- `PR:fragments/org.statewalker.model-proxy/src/providers.ts`: three provider kinds, `step`,
  `anthropic` (Messages through `@anthropic-ai/sdk`, default model `claude-opus-5-5`) and
  `openai` (chat completions, model required); two new owner-only settings, `provider` and
  `model`; the transcript rebuilt from plain-text events, with a new message role `result`, and
  provider-safe tool names mapped back.
- `PR:fragments/org.statewalker.assistant/src/session.ts`: a turn becomes a loop (each step's tool
  calls run under the policy, their results go back, at most `MAX_STEPS` = 10 steps); the
  `AGENTS.md` at the root of each project the agent may read (at most 8 projects, 32,000
  characters each) goes to the provider as a system message, read as the agent so path rules hold
  (`PR:fragments/org.statewalker.assistant/README.md`).
- Tests: `PR:…/model-proxy/tests/providers.test.ts` (5 tests),
  `PR:…/assistant/tests/agents-md.test.ts` (2 tests), and new cases in
  `apps/assistant/tests/model-proxy.test.ts` and `apps/chat/tests/chat-app.test.ts`.

## 2. The table

"Contract" names the commands (C), adapters (A) and settings (S) from each README's generated
Provides block. "Covers" names the statewalker-ai piece; **gap** means nothing there does it.

| Platform piece | Its contract | Tests that pin it | statewalker-ai piece that covers it |
|---|---|---|---|
| model-proxy: the step to a provider | A `ModelProxy` (`ready`, `step`); step format; key redacted from answers and errors; no redirect; one request per step (`P:…/model-proxy/src/api.ts`, `proxy.ts`) | `P:…/model-proxy/tests/app.test.ts`, `contract.test.ts`; `P:apps/assistant/tests/model-proxy.test.ts` (8 tests) | `ModelGateway.request` (`AI:ai-environment/src/model-gateway.ts`): picks the model within the user's rights, puts the key in at the last moment, redacts, falls back to the next model on overload or rate limits, meters each request. Its step shape is different (pi messages, not `Step`). |
| model-proxy, #477: real providers | S `provider` (`step`/`anthropic`/`openai`), `endpoint`, `model` (`PR:…/providers.ts`) | `PR:…/model-proxy/tests/providers.test.ts` | Gateway APIs `anthropic-messages`, `openai-completions`, `openai-responses`, `local`, through pi (`@earendil-works/pi-ai`) (`AI:ai-environment/src/models.ts` `MODEL_APIS`; imports at the top of `model-gateway.ts`). The platform's own `step` format: **gap** (no such API). |
| model-proxy: the key | C `set-key`, `clear-key` (never exposed); key in the user's vault at `org.statewalker.model-proxy/api-key` (`P:…/model-proxy/README.md`) | `P:…/model-proxy/tests/app.test.ts` ("no stored byte holds the key") | Secrets at four levels (deployment, workspace, project, user), each bound to the plugins and hosts it may go to, encrypted in the Workspace DO's SQLite, write-only (`AI:ai-environment/src/secrets.ts` header). A browser deployment keeps only users' own secrets (`AI:ai-host-do/src/browser.ts`). Not the platform's vault. |
| model-proxy: where the key goes is the owner's | S read from the owner's profile only; workspace-scope values ignored ("gate of #302") | `P:apps/assistant/tests/model-proxy.test.ts` "an editor cannot send the owner's key elsewhere"; `PR:…/providers.test.ts` last test | Four-level model catalog, folded broadest first, with `allow` lists and per-user `models.use:` rights; a user's own provider is checked against allowed hosts (`AI:ai-environment/src/models.ts`, `checkUserProvider`). Same aim, different rule (#930). |
| assistant: a session per member | C `send`, `history`, `clear`, `show` (not exposed to agents); server half keeps each member's last 200 events across sleep (`P:…/assistant/README.md`) | `P:…/assistant/tests/app.test.ts` "each member has their own session…"; `P:apps/assistant/tests/assistant.test.ts` (#324, #328 tests) | `ai-sessions`: a User DO per user per deployment, agent sessions with queued turns (`next`, `steer`, `interrupt`), items, a durable numbered event log, summaries and compaction (`AI:ai-sessions/src/user-sessions.ts`, `agent-session.ts`; `AI:ai-sessions/tests/compaction.test.ts`). Keyed by the harness's user and workspace, not by a member of an app runtime: **gap** for that mapping. |
| assistant: the turn and its loop (#477) | A turn is one `Send`/`RunTurn` call that answers the events it added; loop of at most 10 steps (`PR:…/assistant/src/session.ts`) | `PR:apps/assistant/tests/model-proxy.test.ts` (steps again after tool calls; stops after the last step) | `ai-flue`: Flue runs pi's loop for each turn; the harness keeps the turns, its own context (summaries and items), and Flue's compaction is off (`AI:ai-flue/src/runtime.ts` header). Turns are accepted at once and read from the log, not answered by the call (`AI:ai-sessions/src/agent-session.ts`). |
| assistant, #477: `AGENTS.md` | Each readable project's `AGENTS.md` as a system message, read as the agent | `PR:…/assistant/tests/agents-md.test.ts` | Flue reads the project's `AGENTS.md` and skills through the gated file view (`AI:ai-flue/src/runtime.ts` header); a file the ignore rules hide is not read (`AI:ai-conformance/tests/flue-runtime.test.ts`, `/fl-gamma/.system/ignore`). |
| assistant: the fake model | `tools`, `call <command> [<json>]`, help; used whenever the proxy is not `ready()`; types its answer out a word at a time when streamed (`P:…/assistant/src/session.ts` header, README) | `P:…/assistant/tests/app.test.ts`, `P:apps/assistant/tests/assistant.test.ts` (all run on it) | The scripted model (`AI:ai-conformance/src/model.ts`): an OpenAI-compatible HTTP server on `node:http` (`CALL`, `FAIL`, `HOLD`, `BIG`), in the **private** `ai-conformance` package. The gateway's `streamOf` is a test seam (`model-gateway.ts`). An in-process model that works with no key, on every host, for a demo: **gap**. |
| assistant: Allow/Ask/Block policy | S `policy-read` allow, `policy-write` ask, `policy-admin` block; the owner's, the runtime's only stricter; Ask shows the workbench dialog to the turn's user alone, denied with no page (`P:…/assistant/README.md`) | `P:…/assistant/tests/app.test.ts` (reads run, writes ask, block never asks); `P:apps/assistant/tests/model-proxy.test.ts` "an editor cannot loosen the owner's agent policy" | Modes (`default`, `acceptEdits`, `plan`, `auto`, `bypassPermissions`, `dontAsk`) of allow/ask/deny rules; a tool call is decided by its action (`read`/`write`/`admin`), the same three levels as a command's access; deny beats ask beats allow (`AI:ai-access/src/modes.ts`, `toolRequest`). Rule layers: deployment, project, user, session, mode. |
| assistant: approvals | Ask is a dialog during the call; the call waits | same; `P:…/assistant/tests/mcp.test.ts` (approval as an input request) | Ask ends the turn `waiting`; the exact call is stored in an approval item keyed by the action; the user's answer queues a turn that runs it again at the gate (`AI:ai-sessions/src/agent-session.ts`; `AI:ai-access/src/approvals.ts`; `AI:ai-sessions/tests/approvals.test.ts`). In streams, a `tool-approval-request` part (`AI:ai-sessions/src/ui-stream.ts`). |
| assistant: tools = commands exposed to `agent` | `toolsOf(scope)`: every registry command with `expose` including `agent`; arguments checked against its schema; each call `asAgent(caller, "assistant")` through the runtime entry's checks (level, URIs readable, reply filtered) (`P:…/assistant/src/session.ts`, README "Agent runs") | `P:…/assistant/tests/agent-runs.test.ts` (5 tests); `app.test.ts` first test | Tools are restricted-profile OpenAPI documents, from the harness, a plugin's `tools/openapi.*`, REST imports, or remote MCP servers (`AI:ai-definitions/src/tools.ts`, `mcp.ts`); offered as Flue `HostTool`s (`AI:ai-flue/src/runtime.ts`, `AI:ai-host-do/src/session-tools.ts`). The platform's commands as tools: **gap** unless they arrive as an MCP server or a plugin's OpenAPI (see §3). |
| assistant: `AskUser` | C `ask-user` (read, exposed to agent and mcp): a form; the member's own; elicitation over MCP | `P:…/assistant/tests/app.test.ts`, `mcp.test.ts` | No harness tool asks the user a form question; its MCP client answers `input_required` with `ENOSYS: … the harness does not provide` (`AI:ai-definitions/src/mcp.ts`). **Gap**. |
| assistant: `GetContext` / `AgentContext` | C `get-context`; A `org.statewalker.assistant/context`, provided by todos (`P:fragments/org.statewalker.todos/src/index.ts`) | `P:…/assistant/tests/app.test.ts` "get-context"; `P:apps/assistant/tests/assistant.test.ts` (A7) | **Gap** (no notion of open views). |
| assistant: `AgentPlugin` | A `org.statewalker.assistant/plugin`: `{ name, instructions, skills?, agents? }`, joins every session while installed (`P:…/assistant/src/api.ts`) | `P:fragments/org.statewalker.planner/tests/app.test.ts`, `contract.test.ts`; wiki `contract.test.ts` | Agent Plugins 1.0 and Claude Code plugins: `plugin.json`, `skills/<skill>/SKILL.md`, `agents/<name>.md` with front matter, `mcp.json` (`AI:ai-definitions/src/loader.ts`, `agents.ts`). Files, not an adapter a fragment provides at run time: the bridge is a **gap**. |
| assistant: `AgentRunHooks` | A `org.statewalker.assistant/run-hook`: `before({ text, user })` before a turn's first tool call; a throw stops the calls | `P:…/assistant/tests/agent-runs.test.ts` (3 tests) | No hook before a run. The harness's own undo is file pre-images: the state before a turn first wrote a file, for a rewind (`AI:ai-environment/src/pre-images.ts`). **Gap** for the hook. |
| git: checkpoint before agent runs | Provides `AgentRunHooks` (`P:fragments/org.statewalker.git/src/checkpoints.ts:214`); C `checkpoints`, `checkpoint`, `checkpoint-restore`; S `org.statewalker.git/checkpoints` | `P:…/git/tests/checkpoints.test.ts` ("is preceded by a checkpoint; restoring it undoes what the agent wrote"); `P:apps/code-studio/tests/code-studio.test.ts` | Pre-images and rewind cover "undo what the agent wrote" per turn and per file; a whole-project commit before a run is not there. Depends on the `AgentRunHooks` gap. |
| assistant: `TurnStreams` | A `org.statewalker.assistant/turn-streams`; `stream` key on `Send`/`RunTurn`; `busy`, `current`, written at most every 100 ms; only the member's own listeners (`P:…/assistant/src/api.ts`) | `P:…/assistant/tests/turn-streams.test.ts` (2 tests); `app.test.ts` "streams a turn (#908)"; chat `app.test.ts` | Event log read as SSE (`AI:ai-sessions/src/sse.ts`) or as the AI SDK UI message stream (`ui-stream.ts`), each read re-checking the caller's token; the log holds whole items, no token deltas (`ui-stream.ts`). |
| assistant: the Chat view | View type `org.statewalker.assistant/chat`, `chatView(user)`, an A2UI view object | `P:…/assistant/tests/app.test.ts`, `client.test.ts` | **Gap**: no A2UI view. The harness's own UI is the private `apps/workbench` terminal (`AI:README.md`, Layout). |
| runtime: `AgentGate` for MCP | A `runtime/agent-gate` `pass(scope, command, args)` (`P:packages/core.kernel/src/runtime-api.ts`), called for every MCP `tools/call` (`P:packages/core.app-runtime/src/runtime-cell.ts`, `P:packages/core.edge/src/mcp.ts`); the assistant provides it with the policy | `P:packages/core.edge/tests/mcp.test.ts` (6 tests); `P:…/assistant/tests/mcp.test.ts` (3 tests) | The harness gates *its own* MCP endpoint (the session's tool set, `AI:ai-host-do/src/session-tools.ts`), not a platform runtime's. Who gates the platform's MCP server after the assistant goes: **gap**, and #930's question. |
| chat: many sessions per member | C `new`, `list`, `send`, `history`, `rename`, `delete`, `open`, `sessions`; requires `org.statewalker.assistant/turn`; last 500 events each; views `sessions`, `session`, React client (`ChatSession`, `ChatSessions`) (`P:fragments/org.statewalker.chat/README.md`) | `P:…/chat/tests/app.test.ts` (7), `client.test.tsx` (8), `contract.test.ts` (4); `P:apps/chat/tests/chat.test.ts` (6) | Many agent sessions per user, with a session index (`AI:ai-sessions/src/user-sessions.ts`); an agent tool `session_search` over the user's own sessions (`AI:ai-sessions/src/search.ts`). Views: **gap** (as the Chat view). |
| wiki: `ask` | C `ask` (read, agent and mcp): retrieve, then **one** step with sources as system message; without a provider, an extractive answer; unresolved citations dropped (`P:fragments/org.statewalker.wiki/src/ask.ts`, README) | `P:…/wiki/tests/ask.test.ts` (4), `app.test.ts`; `P:apps/chat/tests/wiki-ask.test.ts` (4) | A single model call fits `ModelGateway.request` (or Flue's `ModelPort.request`, `AI:ai-flue/src/runtime.ts`); there is no session-less "one completion" API in the published session API (`AI:ai-sessions/src/api.ts`). The extractive fallback stays the wiki's. |
| wiki: its agent plugin | `AgentPlugin`: search the wikis before files, cite | `P:…/wiki/tests/contract.test.ts` | As `AgentPlugin` above: a plugin's instructions or skill. |
| planner | Only an `AgentPlugin` (`planner`, skill `day-plan`, agent `organizer`); no commands (`P:fragments/org.statewalker.planner/README.md`) | `P:…/planner/tests/app.test.ts` (2), `contract.test.ts` (1) | An Agent Plugin folder with `skills/day-plan/SKILL.md` and `agents/organizer.md` (`AI:ai-definitions/src/loader.ts`, `agents.ts`). Joining "while a fragment is installed" is the gap above. |
| fsm-process: agent states | S `org.statewalker.fsm-process/agents` (`scripted` default, `model`); adapters `scripted`, `recorded`, `model`; loop in the instance, ≤24 steps a call, 2 min a step; tools `ask`, `read_data`, `Read`, `Write`, `finish`; resumes from the transcript after an `ask`; runtime half steps `ModelProxy` only while the run's owner may write the run (`P:…/fsm-process/src/agents.ts`, `model.ts`) | `P:…/fsm-process/tests/agents.test.ts` (5); `node tests/agents/run.ts <host>` on node, workerd, browser (README) | The loop could be Flue's, the step the gateway's. Its own loop shape (engine tools, `finish` with declared outputs, resume across instance sleeps, a scripted adapter as default) has no harness twin: **gap**, apart from the model call. |
| apps/assistant | Fragments `l10n, workbench, todos, tally, assistant, model-proxy, planner` (`P:apps/assistant/application.ts`) | `P:apps/assistant/tests/assistant.test.ts` (17), `model-proxy.test.ts` (8), `build.test.ts` | Follows its fragments. |
| apps/chat | Files app's fragments plus `chat`, `wiki`, `search`, `assistant`, `model-proxy` (`P:apps/chat/application.ts`) | `P:apps/chat/tests/chat-app.test.ts` (2), `chat.test.ts` (6), `wiki-ask.test.ts` (4), `wiki.test.ts`, `build.test.ts` | Follows its fragments. |
| apps/code-studio | Builders, git, chat, assistant, model-proxy, peers… (`P:apps/code-studio/application.ts`) | `P:apps/code-studio/tests/code-studio.test.ts` ("an agent's edit after a checkpoint", on the Node host) | Follows its fragments; needs the `AgentRunHooks` gap filled or replaced by pre-images. |

## 3. Facts the decision tickets need

- **Where Flue runs.** `ai-flue` is "a hand-written entry over `@flue/runtime/internal` and
  `@flue/runtime/cloudflare/internal`", target `cloudflare`, one Flue session per agent-session
  Durable Object over the DO's SQLite, woken by its alarm; Flue's version is pinned exactly
  because these APIs are internal (`AI:ai-flue/src/runtime.ts` lines 1–15, 36, 904–917;
  `AI:ai-host-do/src/agent-session-do.ts`). The harness's deployments are CellB (Node, Chromium),
  CellD and workerd (`AI:README.md`, `ai-conformance` line). The platform's hosts are Node,
  workerd, CellB (Node, Bun, browser) and Cloudflare (#926 notes).
- **Identity.** Harness calls carry the harness's access token, checked by the caller's User DO;
  the agent session holds an attenuated capability, never the token or a key
  (`AI:ai-sessions/src/api.ts`, `user-sessions.ts`, `agent-session-do.ts`). The platform's calls
  carry the caller's token narrowed by `asAgent(caller, "assistant")` (core.access), checked by
  the runtime entry (`P:…/assistant/README.md`, "Agent runs").
- **Files.** Both sides sit on `webrun-files`: the harness through its gated file view with
  ignore rules and approvals (`AI:ai-environment/src/gated-files.ts`, `ignore-rules.ts`;
  `ai-flue` depends on `@statewalker/webrun-files`), the platform through `system.files` and path
  rules for agents (`P:…/git/README.md`: `.git` and `.statewalker-checkpoints` hidden for agents).
- **MCP both ways, same revision.** The platform's edge serves MCP `2026-07-28`, stateless
  (`P:packages/core.edge/src/mcp.ts`); the harness's client speaks the same revision
  (`AI:ai-definitions/src/mcp.ts`, `MCP_REVISION = "2026-07-28"`), reads only Streamable HTTP, and
  trusts no `readOnlyHint`: a tool's action comes from the plugin's `x-dev.cellb.harness` map.
  So the platform's commands can reach the harness as a remote MCP server, but `ask-user` and an
  approval under Ask come back `input_required`, which the harness refuses (`ENOSYS`).
- **Approval timing.** The platform asks during the call (a dialog; the call waits); the harness
  ends the turn and continues in a later one (§2 approvals row).
- **Session storage.** Platform sessions live in fragment instances: 200 events (assistant), 500
  per chat; no summaries. Harness sessions: a durable log with summaries and compaction.
- **Streaming granularity.** Platform: the agent's text grows (word by word on the fake model);
  harness log: whole items, no token deltas (`AI:ai-sessions/src/ui-stream.ts`).
- **Publication.** `ai-access` 0.3.0, `ai-environment` 0.4.0, `ai-sessions` 0.4.0, `ai-flue`
  0.4.0, `ai-definitions` 0.4.0, `ai-memory` 0.3.0, `ai-host-do` 0.5.0 (their `package.json`);
  `ai-conformance`, which holds the scripted model, is private.

## 4. Gaps: what the harness lacks that the platform's pieces do

1. **A fake model in process**: answers with no key and no network, on every host, enough to list
   and call tools; the platform's demos and most of its tests run on it. The harness's scripted
   model is a Node HTTP server in a private package.
2. **Sessions per member of an app runtime**: the harness keys sessions by its user and
   workspace; the platform by the runtime's member and a fragment instance, with approvals and
   questions reaching that member's page alone (#328 tests).
3. **A2UI views**: the Chat view, the chat's Sessions and Session views, `TurnStreams` with its
   100 ms throttle. The harness offers SSE and the AI SDK UI stream, no view objects.
4. **The platform's commands as tools**: with their access levels, schemas, `asAgent` narrowing,
   URI checks and reply filtering. Reachable only through the MCP edge or an OpenAPI plugin.
5. **Questions in band**: `ask-user`, and approvals over MCP input requests (`input_required`).
6. **Owner-only settings and the vault**: the endpoint, provider and model read from the owner's
   profile only; the key in the user's vault, unsealed by their page. The harness has its own
   four-level secrets and catalog.
7. **`AgentContext` / `get-context`**: what the open views show.
8. **`AgentPlugin` as a run-time adapter**: a fragment joining every session while installed.
9. **`AgentRunHooks`**: a hook before a turn's first tool call (git's whole-project checkpoint).
10. **A session-less single completion** for the wiki's ask (the gateway does it, but no
    published session-API method exposes it).
11. **fsm-process's agent adapter**: engine tools, `finish` with declared outputs, resume from
    the transcript across instance sleeps, scripted and recorded adapters.
12. **The platform's `AgentGate`** over its own MCP server, once the assistant is not the one
    providing it.
13. **The platform's own `step` wire format**: no gateway API speaks it.

The harness has what the platform lacks: model fallback and metering, compaction and summaries,
modes beyond three levels (`plan`, `auto` with a risk classifier), file pre-images and rewind,
memory (`ai-memory`), sub-agents, plugin loading from files, and `openai-responses` and `local`
providers.

## 5. What would retire

- **`org.statewalker.model-proxy`** whole, including all of #477's `providers.ts`: the gateway
  speaks the same three provider families through pi. Its owner-only rule (gap 6) must land
  somewhere first.
- **The assistant's loop and `AGENTS.md` reading** (#477's `session.ts` changes) and the `Step`
  transcript building: Flue does both.
- **The assistant's session store** (200 events) and the chat's event store (500), if sessions
  move to `ai-sessions` (gap 2 first).
- **The planner's `AgentPlugin`**, if plugins become plugin folders (gap 8).
- **Stays as platform code**, by these facts: the fake model unless the harness gets one (gap 1);
  the Chat and chat views (gap 3); `AgentGate` on the MCP edge (gap 12); git's checkpoints
  (gap 9, or replaced by pre-images); the wiki's retrieval, extractive fallback and citation check
  (only its one model step moves); fsm-process's engine-side adapter (only its model step moves,
  gap 11).
