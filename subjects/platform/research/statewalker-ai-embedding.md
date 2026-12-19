# What statewalker-ai offers an embedding application

Research for [statewalker-root#927](https://github.com/statewalker/statewalker-root/issues/927), on
the map [statewalker-root#926](https://github.com/statewalker/statewalker-root/issues/926),
2026-12-19. Statements marked **(inference)** are this note's own reasoning, not a source's claim.

**Citations.** `ai@fdb07de:<path>` is [statewalker-ai](https://github.com/statewalker/statewalker-ai)
at `fdb07de1e95da74db3ebda0ea7ffda6beb6150bc` (2026-12-17); a bare path or file name (`worker.ts`,
`env.ts`, `rest.ts`) is in the same repository, in the package last named. `platform@62a063c` is
statewalker-platform at `62a063cc2a1d669a00a4bdc7ad37dc86e0da7879`. "npm" is `npm view` on 2026-12-19.

## Question

For each way into statewalker-ai as published (session API, `ai-host-do`'s DOs and Worker, the
OpenAI projection, UHP, the packages as libraries): what must the embedding application provide, how
are tools added, how do approvals and modes reach a client, and on which hosts does it run?

## Short answer

- **One deployment, many doors.** The session API (REST, SSE, RPC), the OpenAI projection and UHP are
  all routes of one Worker with six Durable Object classes, `@statewalker/ai-host-do`; every package
  README says clients reach the harness "through the session API of a running deployment, not
  through these packages".
- **The embedder provides identity, project membership and configuration vars.** The harness signs
  its own tokens but has no production login, and only test-only routes write members. Files,
  secrets, the four-level model catalog, limits, modes, approvals and tools are the harness's own:
  configured, not plugged in.
- **Tools come only from plugins** (native scripts, REST imports, remote MCP over public HTTPS); no
  code hook adds a host tool to a deployment. Approvals surface in each door's shape.
- **Hosts:** wherever `cloudflare:workers` exists (workerd, Cloudflare, CellD, CellB on Node and in
  a page); CI proves CellB Node, CellB in Chromium, CellD and local workerd, not Bun or a real
  Cloudflare account. Plain Node without CellB cannot load `ai-flue`.
- **Published:** ten packages at the repository's versions; Flue pinned at 2.3.0 exactly, pi at
  `~1.4` (npm latest: Flue 2.3.1, pi-ai 1.10.0).

## Findings

### What is published

| Package | npm `latest` | Repository | What an embedder uses it for |
|---|---|---|---|
| `@statewalker/ai-access` | 0.3.0 | 0.3.0 | tokens, roles, permissions, modes, approvals, classifier |
| `@statewalker/ai-environment` | 0.4.0 | 0.4.0 | files gate, model gateway, secrets, limits, egress, executors; subpaths `./local-models`, `./webllm`, `./code-engines`, `./pyodide`, `./wasmer` |
| `@statewalker/ai-definitions` | 0.4.0 | 0.4.0 | plugin loader (five layouts), catalog, tool definitions, MCP gateway pieces |
| `@statewalker/ai-sessions` | 0.4.0 | 0.4.0 | turns, items, event log, session API and its REST/SSE/RPC transports, AI SDK stream |
| `@statewalker/ai-memory` | 0.3.0 | 0.3.0 | memory service and tool |
| `@statewalker/ai-flue` | 0.4.0 | 0.4.0 | Flue on the environment |
| `@statewalker/ai-host-do` | 0.5.0 | 0.5.0 | the DO classes and the Worker; `./browser` |
| `@statewalker/ai-openai-compat` | 0.4.0 | 0.4.0 | OpenAI projection, `openAiFetch` |
| `@statewalker/ai-uhp` | 0.4.0 | 0.4.0 | UHP server projection, `uhpFetch` |
| `@statewalker/ai-uhp-client` | 0.4.0 | 0.4.0 | remote agent sessions (an external harness behind UHP) |

Sources: npm `version`, `dist-tags.latest` (all modified 2026-12-17); `packages/*/package.json` at
`ai@fdb07de`. Private: `ai-conformance` (npm 404) and `apps/workbench` (`"private": true`).

**Pins** (`ai@fdb07de:pnpm-workspace.yaml`, catalog and overrides): `@flue/runtime: 2.3.0`, "Exact:
the harness hosts Flue through its internal runtime APIs (statewalker/statewalker-root#128)";
`@earendil-works/pi-ai` and `pi-agent-core` `~1.4.0`, "pi-ai 1.5.0 dropped the `Type` export that
@flue/runtime 2.3 imports", also a workspace override; published `ai-flue` 0.4.0 carries the same
ranges (npm). A nightly job tries Flue's latest; upgrades land as pull requests
(`packages/ai-conformance/src/nightly/flue-latest.ts`). An app also using pi must stay within `~1.4`
or carry two copies **(inference)**.

### Way in 1: the session API (REST, SSE, RPC)

**What it is.** `createSessionApi(token, ports)` in `ai-sessions`, served by the Worker as REST
under `/v1/...`, SSE event streams, and RPC on a WebSocket at `/v1/rpc` (msgpack frames, the token in
the first call) (`worker.ts` header and `sessionApi`; `ai@fdb07de:packages/ai-sessions/src/rest.ts`;
`.../src/rpc.ts` `serveSessionRpc`, `sessionRpcClient`). Routes cover sessions, messages (202 with
`turn_id`, `stream_url`, `offset`), SSE events (from `since` or `Last-Event-ID`), items, turns,
rewind, branches, fork, models, agents, approvals, secrets, mode, limits, usage, memory, tasks,
triggers, the user's file view and project databases (`rest.ts` lines 79–190). An SSE reader
leaving cancels nothing; streams end with a terminal event (`ai@fdb07de:packages/ai-sessions/src/sse.ts`).

**AI SDK stream.** `POST /v1/sessions/{id}/chat` serves the AI SDK UI message stream
(`x-vercel-ai-ui-message-stream: v1`), and `sessionChatTransport` gives the same as a `useChat`
transport over the API's methods, in process or over RPC (`ai@fdb07de:packages/ai-sessions/src/ui-stream.ts`).

**What the caller provides.** A bearer access token for a workspace the deployment serves
(`WORKSPACES`), checked at the User DO on every call (`env.ts` `verifyToken`; `worker.ts`). Starting a
session takes `project`, optional `agent` (`<plugin>/<agent>`), `unattended`, `model`, `limits`,
`metadata`; a message takes `content`, `delivery`, `model`, `after_turn`, `void_approvals`
(`ai@fdb07de:packages/ai-sessions/src/api.ts` `StartSessionRequest`, `SendMessageRequest`). Neither
carries tool definitions: a session's tools come from its agent's definition (below). Any client that
reaches the Worker over HTTP can use it: the workbench page "imports nothing of the harness"
(`ai@fdb07de:apps/workbench/README.md`).

### Way in 2: the Durable Object classes and the Worker of `ai-host-do`

**What it is.** A Worker project re-exports the six classes and `worker`, binds them in its
`wrangler.jsonc` as `ISSUER`, `WORKSPACE`, `USER`, `PROFILES`, `AGENT`, `DATABASE`, with SQLite
migrations, and a `worker_loaders` binding `LOADER` for native tool scripts
(`ai@fdb07de:packages/ai-host-do/README.md`; `.../wrangler.jsonc`). The binding names are fixed by
`Env` (`.../src/env.ts`). Today's platform apps bind other names (`RUNTIME`, `FRAGMENT`, `PROFILE` in
`platform@62a063c:apps/files/wrangler.jsonc`), so the two sets can sit in one Worker without a clash
**(inference)**; the harness's `fetch` handler would need to be mounted under a prefix or a host,
since its routes start at `/v1`, `/uhp` and `/admin` (`worker.ts`).

**What the embedding app provides** (all from `Env` in `env.ts` and the comments in `wrangler.jsonc`):

- **Identity and tokens.** The Issuer DO holds the signing key (made on first use and kept in its
  storage) and signs tokens; `TOKEN_TTL_MS` sets their life (1 h). Its `issue(user, workspace)`
  method signs for "a person an identity provider has already identified"; the only HTTP door to it
  is `POST /v1/login` behind `DEV_LOGIN` (test-only). Service accounts get tokens from an API key
  (`POST /v1/token`); any token renews at `POST /v1/token/renew`
  (`ai@fdb07de:packages/ai-host-do/src/issuer-do.ts`; `worker.ts` `tokenRoutes`, `devRoutes`). So an
  embedding Worker that has its own login would call the Issuer DO's `issue` over DO RPC
  **(inference: `issue` is a public method of the class; no route or doc shows that call)**.
- **Projects and membership.** A project is a first-level folder of the workspace's store; members
  and roles come from the role sources in `ROLE_SOURCES`: `file` (`<project>/.system/access`,
  custom roles in `.system/roles`) and/or `sql` (the Workspace DO's tables)
  (`workspace-do.ts` lines ~403–413; `ai@fdb07de:packages/ai-access/src/sql-roles.ts`). The system
  folder is hidden from every file-view holder, agent or user (`ai@fdb07de:docs/security.md`), and
  the session API has no project or membership route (`rest.ts`); the SQL source is written only by
  the test-only `/admin/access`. The embedder must write the access file into the store itself, or
  call the DO's methods **(inference)**.
- **Files.** `WORKSPACE_BACKEND`: `sql` (default, the Workspace DO's SQLite), `memory`, `local`
  (`WORKSPACE_ROOT`, CellB Node only) or `s3` (bucket, endpoint, region, prefix; keys as secrets)
  (`ai@fdb07de:packages/ai-host-do/src/workspace-store.ts`). There is no option to hand in the
  embedder's own `FilesApi`; sharing files with an app means sharing an S3 bucket or a local folder,
  or copying through `/v1/files` **(inference from the four options)**. Profiles have their own
  store (`PROFILES_BACKEND`).
- **Secrets and keys.** `SECRETS_KEY` seals workspace, project and user secrets in the Workspace
  DO; `DEPLOYMENT_SECRETS` names runtime variables bound to plugins and hosts (`{"ANTHROPIC_KEY":
  {"plugins": ["model-gateway"], "hosts": ["api.anthropic.com"]}}`); users set theirs at
  `/v1/secrets`. A browser deployment (`HOSTING=browser`, `@statewalker/ai-host-do/browser`) drops
  all deployment-held keys and seals users' secrets with a key the page makes (`src/browser.ts`).
- **Model catalog.** `MODELS` (`{providers, models, allow?, default?}`; `api` one of
  `openai-completions`, `openai-responses`, `anthropic-messages`, `local`), then workspace
  `/.system/models`, project `.system/models` and user `PUT /v1/me/models`, folded broadest first
  and used within `models.use:` rights; "Without any configured model no session starts"
  (`wrangler.jsonc`; `packages/ai-environment/src/models.ts`). The Workspace DO's model gateway makes
  every call and holds the key (`agent-session-do.ts` header).
- **Limits.** `LIMITS` (deployment ceilings and defaults) plus workspace, project, user and session
  levels; API requests rate-limited per user and workspace (60 and 600 a minute; `429`); a
  provider's `rate` shared per workspace (README "Limits", "Rate limits"); `OPERATOR_KEY` for usage export.
- **Agents and policy vars:** `CATALOG`, `DEFAULT_AGENT`, `APPROVED_BUNDLES`, `PERMISSION_RULES`,
  `MODES`, `AUTO_MODE`, `APPROVAL_TTL_MS`, `COMPACTION`, `MEMORY_CAPS`, `UHP_SERVERS`, `EXECUTORS`,
  `EGRESS_ALLOW`, `TELEMETRY` and more (`env.ts`).

### Way in 3: the OpenAI projection

Each agent has a base URL `/v1/projects/<project>/agents/<agent>/` serving `responses`,
`conversations`, `chat/completions` and `models`; `<agent>` may be `default`
(`ai@fdb07de:packages/ai-openai-compat/src/routes.ts` header). A Conversation is an agent session, a
Response a turn; `previous_response_id` chains on a turn; approvals appear as `mcp_approval_request`
items and are answered by `mcp_approval_response` items in the next Response
(`.../src/responses.ts` header). The caller's bearer token is a harness access token, so every call
is the caller's own; `openAiFetch` runs the router in process as an OpenAI client's `fetch`
(`routes.ts` header). A Response shows `tools: []` (`responses.ts` line 195): client tool
definitions are not taken **(inference: nothing else reads `tools`)**. No requirement beyond way 2;
tested with the OpenAI SDK 7.19.0 (`pnpm-workspace.yaml`).

### Way in 4: UHP

**Server side** (`ai-uhp`): UHP class Core plus `input_requests`, pinned to UHP `2026-10-19` at
HarnessRouter commit `300dc9da…`, served under `/uhp`; every answer carries `UHP-Version` and another
version is refused; `uhpFetch` runs it in process (`ai@fdb07de:packages/ai-uhp/src/routes.ts`). A
pending approval is the turn's last item, an `input_request`, and the response ends `incomplete`
with reason `input_required` (`ai@fdb07de:packages/ai-uhp/src/responses.ts` header). Same token and
same requirements as way 2.

**Client side** (`ai-uhp-client`): a session whose core is an external harness behind a UHP server
(`UHP_SERVERS` or a workspace's `/.system/uhp-servers`) works on copies of readable files; its
artifacts return as one change set under the mode; it needs `agents.use:remote:<server>/<harness>`,
held by no built-in role (`packages/ai-uhp-client/src/remote-core.ts` header; `docs/security.md`).

### Way in 5: the packages as libraries in another runtime

- **`ai-flue`** is not runtime-neutral. It imports `@flue/runtime/cloudflare/internal`, and in Flue
  2.3.0 that entry reaches the one module that value-imports `cloudflare:workers`, "which only
  evaluate[s] inside workerd" (`@flue/runtime@2.3.0` `dist/tracing-*.mjs`, its own comment; `ai-flue`
  README: "importing it pulls `cloudflare:workers`"). `FlueSession` needs a DO-shaped host:
  `storage.sql`, `transactionSync`, `getAlarm`/`setAlarm`, `waitUntil`; the host must call it from
  its alarm (`ai@fdb07de:packages/ai-flue/src/runtime.ts`, `FlueHostState`, `FlueSession`). A turn
  takes a gated `FilesApi`, a `ModelPort`, `HostTool[]`, an optional `CodePort` (executors, egress
  `fetch`), `admitTool`, `allowTools`, steering and an abort signal (`FlueTurn`). This is the only
  place a host hands the loop tools in code.
- **`ai-sessions`**: `AgentSessionCore` needs a `SqlLike`, `runTurn`, `runAction`,
  `recordApprovals`, `wake` (an alarm) and more ports; `UserSessions` and `createSessionApi` need the
  user and agent ports the DOs implement (`ai@fdb07de:packages/ai-sessions/src/agent-session.ts`
  line ~441; `worker.ts` `sessionApi`). It does not import `cloudflare:workers` (grep of
  `packages/*/src` at `ai@fdb07de`: only `ai-host-do` files do).
- **`ai-environment`, `ai-access`, `ai-definitions`, `ai-memory`** have no `cloudflare:workers`
  import (same grep) and take `FilesApi` / `SqlLike` arguments, so they load on plain Node, Bun or a
  page **(inference from their imports; no suite runs them outside a deployment)**.
- Using the parts directly means re-assembling what the DOs do (gate, gateway, approvals, limit
  ledgers) without the suite, which tests only "against a live deployment through the session API"
  (README "Tests first, at one seam") **(inference)**.

### How tools are added

- **Plugins only.** Sources come from the deployment's `CATALOG`, a workspace's `/.system/plugins/`
  and a project's `<project>/.system/plugins/` (`wrangler.jsonc`). The loader reads Agent Plugins
  1.0/1.1, Claude Code, Gemini CLI, OpenCode and pi package layouts and lists what it cannot run
  (`ai@fdb07de:packages/ai-definitions/README.md`).
- **Tool definitions** are one OpenAPI 3.1 operation each, with sources `harness`, `native`, `rest`,
  `mcp` (`ai@fdb07de:packages/ai-definitions/src/tools.ts` header). Native tools are scripts bundled
  and run in a Worker Loader isolate (needs `LOADER`; deployment-catalog bundles need
  `APPROVED_BUNDLES`); REST tools are imported OpenAPI specs whose keys come from bound secrets
  (`env.ts`; `tools.ts`).
- **Remote MCP servers** from a plugin's `mcp.json`: Streamable HTTP only (stdio and HTTP+SSE answer
  ENOSYS), stateless revision 2026-07-28; credentials only as secret references; `readOnlyHint`
  ignored, a tool is a write unless the plugin says read (`ai@fdb07de:packages/ai-definitions/src/mcp.ts`
  header). REST tools and MCP servers obey the egress address rule: HTTPS on the default port,
  internal and metadata addresses refused (README "egress gateway"); only test-only
  `EGRESS_INTERNAL_HOSTS` relaxes it (`env.ts`). The platform's MCP speaks the same revision
  (`platform@62a063c:packages/core.edge/tests/mcp.test.ts` line 16), but a platform MCP endpoint on
  the same machine or a private address would be refused **(inference from the rule)**.
- **The harness's own tools** (files, `bash` on executors, memory, tasks, databases, session search,
  sub-agents) are built in `ai-host-do/src/` (`*-tool.ts`, `session-tools.ts`, `sub-agents.ts`).
  Each session serves its tool set over MCP at `POST /v1/sessions/{id}/mcp` (`api.ts` `mcp`).

### How approvals and modes reach a client

- **Rules are the harness's.** A mode is a named set of allow/ask/deny rules; rules come from the
  deployment (`PERMISSION_RULES`), the project (`.system/permission-rules`), the user (profile), the
  agent session and the mode; deny beats ask beats allow, and a mode only narrows what the
  capability and the member's roles allow (`ai@fdb07de:packages/ai-access/src/modes.ts` header;
  `wrangler.jsonc`). Built-in modes: `default`, `acceptEdits`, `plan`, `auto`, `bypassPermissions`,
  `dontAsk`; a deployment adds its own in `MODES`. Permissions are `<area>.<action>[:<target>]`
  decided by Biscuit Datalog (`permissions.ts` header); roles are re-read at every action
  (`docs/security.md`).
- **On the wire.** An "ask" ends the turn waiting on an approval (`{id, session, project, action,
  permission, reason, input?}`, `ai@fdb07de:packages/ai-access/src/approvals.ts`); it expires after
  `APPROVAL_TTL_MS` (24 h). Clients list and answer them at `GET /v1/approvals` and
  `POST /v1/approvals/{id}` (`rest.ts`), and see them in the event log, as `tool-approval-request`
  plus `data-approval` in the AI SDK stream (`ui-stream.ts` header), as `mcp_approval_request` in the
  OpenAI projection and `input_request` in UHP. The answer is a new turn. A user's mode is set with
  `PUT /v1/me/mode`. An `unattended` session turns every ask into a deny (`api.ts`).

### Hosts

- **Proven by CI** on every pull request: CellB on Node (in process), CellB in Chromium, CellD, and
  workerd via `wrangler dev` 4.158.0 (README "How to run it"; `docs/security.md` header). Some
  features are per runtime: the `local` files backend on CellB Node only; deployment-held secrets
  everywhere but the browser; Python (Pyodide) and POSIX (Wasmer) executors on CellB Node and in a
  browser only, ENOSYS elsewhere; local models in the browser only
  (`ai@fdb07de:packages/ai-conformance/src/deployment.ts` `CAN`, `LOCAL_MODELS`).
- **In a page:** the workbench bundles `ai-host-do` with `cellb build` and loads it with
  `@statewalker/cellb/browser` in a Dedicated Worker (cells in OPFS), a browser deployment with
  `DEV_LOGIN` on (`apps/workbench/scripts/build-harness.mjs`, `src/harness-worker.ts`).
- **Not proven:** Bun (CellB's own README names "CellB (Node, Bun, browser)" at 0.29.0, npm), and a
  real Cloudflare account (the suite uses local workerd). Plain Node without CellB: no, because of
  `cloudflare:workers`.
- **CellB version:** the suite runs on `@statewalker/cellb` 0.8.8 (catalog); npm's latest is 0.29.0
  **(so a platform on a newer CellB is untested: inference)**. Today's platform depends on no
  `@statewalker/ai-*` package (its `package.json` files at `platform@62a063c`).

## What this means for the platform

Facts the decision tickets wait on, without deciding them.

**"Where the harness runs for a platform application" (#929):**

1. The harness is a deployment of its own (a Worker and six DO classes): either a separate
   deployment the platform calls, or its classes bound in the app's Worker (no binding-name clash
   today; its routes would need a prefix or a host).
2. It needs `cloudflare:workers`; CI proves CellB Node, CellB in a page, CellD and local workerd.
   Bun and real Cloudflare are unproven; plain Node is out.
3. Its files live in its own store (`sql`, `memory`, `local`, `s3`); sharing project files with the
   platform means a shared backend or copying.
4. It has no production login: the platform would call the Issuer DO for its users, or bring an
   identity provider the harness trusts. A page deployment holds only users' own keys.
5. Using `ai-flue`/`ai-sessions` in the platform's own DOs is possible in code, outside what the
   harness documents or tests. Versions: Flue 2.3.0 exact, pi `~1.4`, CellB 0.8.8 in its tests.

**"Whose rules govern an agent's tool calls" (#930):**

1. The harness decides every tool call: capability, the member's roles (re-read at every action),
   rules from five layers and the mode; approvals live in its Workspace DO.
2. Members and roles come from its own role sources, written today only by test-only routes; no hook
   asks the platform's access model.
3. Platform commands reach an agent only as plugin tools: remote MCP (same 2026-07-28 revision, but
   public HTTPS only), REST imports or native scripts, gated by the harness's rules; the platform's
   own gate would see the harness's credential, not the person's **(inference)**. An MCP tool is a
   write unless the plugin says read.
4. Approvals surface in four shapes (session API, AI SDK stream, OpenAI, UHP); the user's mode is
   the harness's (`PUT /v1/me/mode`).

## Open questions

- Is calling the Issuer DO's `issue` from an embedding Worker supported, or will an identity-provider
  integration come? When do the owner tools that replace `setAccess` land? Bun and real Cloudflare
  are not in CI.

## Sources

Cited inline: statewalker-ai at `fdb07de` (README, GLOSSARY, `docs/security.md`,
`pnpm-workspace.yaml`, the packages' READMEs and sources, `apps/workbench`); npm on 2026-12-19
(the ten packages, `@flue/runtime` 2.3.0 tarball and latest, `@earendil-works/pi-ai`,
`@statewalker/cellb` 0.8.8 and 0.29.0); statewalker-platform at `62a063c`; root
[ADR harness-in-statewalker-ai](../../ai-harness/adr/2026-11-16-harness-in-statewalker-ai.md),
[harness-session-apis](../../ai-harness/research/harness-session-apis.md) (the session API's shape and
the approval pattern it chose), [ai-harness README](../../ai-harness/README.md).
