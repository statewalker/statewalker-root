# A2A, AG-UI, A2UI and MCP on the platform: UI, work between agents, and feature discovery

Research for [statewalker-root#903](https://github.com/statewalker/statewalker-root/issues/903),
2026-12-19. Statements marked **(inference)** are this note's own reasoning, not a source's claim.
The summary the human pasted ("complementary layers: MCP for tools, A2A for delegation, AG-UI for
the run's event stream, A2UI for the UI payloads") was checked against the specs, not used as a
source. The versions read are listed under [Sources](#sources).

## Question

How should the four protocols be integrated with the platform, or not, for UI and between
agents? And can A2A be used for feature discovery, and how?

- **A2A** (Agent2Agent): agent to agent. Discovery through an Agent Card, and delegation as
  stateful tasks.
- **AG-UI** (Agent–User Interaction): agent to frontend, as a typed event stream.
- **A2UI**: declarative UI payloads. The platform already uses it as its one wire.
- **MCP**: tools and data for an agent. The platform already serves commands over it.

## Short answer

- **The pasted summary holds, with one correction.** All four specs say they are complementary:
  - A2A's "A2A and MCP" page puts it as "MCP inside agents, A2A between agents".
  - AG-UI's "agentic protocols" page assigns MCP to tools, A2A to agents and AG-UI to users.
  - A2UI says it is transport-agnostic, and names AG-UI, A2A and MCP as transports.
  - **The correction:** A2UI's spec calls AG-UI "the standard transport binding", but neither
    project defines that binding. A2UI ships extension documents for A2A and for MCP only. The
    one A2UI-over-AG-UI carriage is code: CopilotKit's `@ag-ui/a2ui-middleware` 0.0.16, which
    puts each surface in an `ACTIVITY_SNAPSHOT` with `activityType: "a2ui-surface"`.
- **A2UI: keep it as adopted.** 1.0 is still the current and stable version, and the platform's
  pin is right. When a surface leaves the platform over A2A or MCP, it should use A2UI's own
  extension for that transport.
- **MCP: keep it, and move to the current revision.** The platform's `mcp.ts` speaks 2025-06-18.
  The current revision is 2026-07-28: a stateless core, `server/discover`, and multi-round-trip
  input requests (a good fit for "humans are tools"). Interoperating with standard MCP clients
  also needs OAuth protected-resource metadata, which a Biscuit bearer token does not give.
- **A2A: interoperate at the edge, through an adapter fragment, when a promoted application needs
  it.** Inbound, an app runtime can accept A2A tasks. The mapping onto jobs is close:
  - task to job;
  - `INPUT_REQUIRED` to an engine request addressed to the job's starter;
  - `CANCELED` to cooperative cancel;
  - `ListTasks` to the jobs index.

  Outbound, remote A2A agents become agent tools, and their tasks become a `JobSource`.
- **A2A for feature discovery: only as a derived projection, never as the catalogue.**
  - An Agent Card describes an agent so that another agent can choose to delegate to it: free-text
    skills, tags, examples and media types, with no input schemas.
  - The runtime's `.well-known/openapi.json` stays the one catalogue, as the ADRs decide. A
    per-runtime Agent Card would be generated from it, as MCP is.
  - **An A2A skill is a piece of work that runs as a task:** an FSM process of the runtime's
    library, or the assistant's open conversation. A command is not a skill; it stays an MCP tool.
  - A2A defines no registry API. The platform's `host.json` (`runtimes.reachable`) already acts as
    the registry for one host, and across HTTPeers peers the same documents are served under
    `/peers/<peerId>/…`.
- **AG-UI: do not adopt it inside the platform.**
  - Its shared state (whole snapshots plus JSON Patch, writable from both ends, with no field
    policies, versions or refusals) is a second UI wire that the one-wire ADR rejects.
  - Interoperate at the edge only if an external AG-UI frontend (a CopilotKit application) has to
    drive the assistant. Until then, ignore it.

## 1. A2A

### What the spec says (A2A 1.0.1)

- **Status.** A2A is a Linux Foundation project. Since 2026-08-27 it is a Growth Stage project of
  the Agentic AI Foundation, alongside MCP. Its license is Apache-2.0.
  - 1.0.0 was released on 2026-03-12 and 1.0.1 on 2026-05-26.
  - A 1.1 release candidate (tag `v1.1.0-rc`, 2026-10-29) adds bidirectional streaming
    (`SendLiveMessage`) and replaces `history` with `timeline`. It is not released.
- **Agent Card**, served at `https://{server_domain}/.well-known/agent-card.json`, a URI
  registered with IANA. Until 0.3.0 the path was `agent.json`, so the issue's path is out of date.
  - Required fields: `name`, `description`, `supportedInterfaces[]` (`url`, `protocolBinding`:
    `JSONRPC`, `GRPC` or `HTTP+JSON`, `protocolVersion`, optional `tenant`), `version`,
    `capabilities` (`streaming`, `pushNotifications`, `extensions[]`, `extendedAgentCard`),
    `defaultInputModes`, `defaultOutputModes` and `skills[]`.
  - Optional fields: `provider{organization, url}`, `documentationUrl`, `iconUrl`,
    `securitySchemes`, `securityRequirements[]`, and `signatures[]` (JWS over the card
    canonicalised by RFC 8785).
  - A **skill** has `id`, `name`, `description`, `tags` and optionally `examples`, `inputModes`,
    `outputModes` and `securityRequirements`. There is no input or output schema.
  - **Extended card.** With `capabilities.extendedAgentCard`, an authenticated
    `GetExtendedAgentCard` (REST: `GET /extendedAgentCard`) returns a fuller card. Clients should
    replace their cached public card with it.
- **Discovery.** The spec names three mechanisms: the well-known URI, curated registries, and
  direct configuration. It "does not prescribe a standard API for curated registries".
  - On one host, several agents are told apart by URL sub-paths, by credential, or by the `tenant`
    field ("Multi-tenancy" topic).
  - Each agent "SHOULD have its own Agent Card published at an appropriate location", but no
    standard sub-path for the card is defined. **(inference)** The well-known URI names one card
    per origin, so a host with many agents publishes the others through a registry or through
    direct configuration.
- **Tasks.** A task id is server-generated; a client cannot choose one. `contextId` groups tasks
  and messages.
  - States: `SUBMITTED` and `WORKING`; the interrupted states `INPUT_REQUIRED` and
    `AUTH_REQUIRED`; the terminal states `COMPLETED`, `FAILED`, `CANCELED` and `REJECTED`.
  - A `Part` is text, raw bytes, a URL, or JSON data, with a `mediaType`.
  - Results should be **artifacts**. They stream in chunks
    (`TaskArtifactUpdateEvent{append, lastChunk}`).
  - A client answers an `INPUT_REQUIRED` task by sending a new message with the same `taskId`.
- **Operations:** `SendMessage`, `SendStreamingMessage` (SSE), `GetTask`, `ListTasks`,
  `CancelTask`, `SubscribeToTask` (the current task comes first), the push-notification
  configurations, and `GetExtendedAgentCard`.
  - Bindings: JSON-RPC, gRPC, and HTTP+JSON (`POST /message:send`, `GET /tasks/{id}`,
    `POST /tasks/{id}:cancel`, …), the last with an `application/a2a+json` body.
  - A blocking `SendMessage` returns once the task is terminal or interrupted. Streaming is a
    capability, so an agent without it is valid.
- **Auth.** Schemes are declared OpenAPI-style: API key, HTTP (bearer, with a `bearerFormat`),
  OAuth 2 (authorization code with PKCE, client credentials, device code), OpenID Connect, and
  mTLS.
  - Credentials come out of band and go in headers. Identity "is handled at the protocol layer,
    not within A2A semantics".
  - `AUTH_REQUIRED` asks for more authorization mid-task. A client that is itself an agent may
    pass it up its own chain of tasks.
  - The core defines no on-behalf-of or token exchange. That is left to experimental extensions.
- **Extensions** are declared in `capabilities.extensions[]` (`uri`, `required`, `params`) and
  activated with the `A2A-Extensions` header (`X-A2A-Extensions` in 0.3). A2UI's A2A extension is
  one of them. AG-UI is not mentioned anywhere in the A2A repository.

### Mapping onto the platform

**Tasks onto jobs.** The platform's jobs (`core.kernel/src/jobs.ts`; ADR jobs-as-workflows) are
already close to A2A tasks:
- each job has a server-generated id and a starter;
- an agent's job runs as its user and carries the agent's mark;
- cancel is cooperative;
- there is a log with stamps for catching up;
- a job has a result;
- the index filters what each caller sees.

The FSM process fragment adds what A2A calls `INPUT_REQUIRED`: durable requests addressed to the
run's owner, answered by `answer` or `decline`.

| A2A | Platform |
|---|---|
| Task id (server-generated) | job id: a Workflow's UUID, or `<fragment>:<id>` for a `JobSource` such as an FSM run |
| `contextId` | the conversation the work belongs to: a chat session, or the run for a process **(inference)** |
| `SUBMITTED` / `WORKING` | `queued` / `running`. `waiting` on a sleep or an event is still `WORKING` |
| `INPUT_REQUIRED` | an open engine request of the run addressed to the starter (`openRequests`), or a pending `ask-user` |
| message with `taskId` while `INPUT_REQUIRED` | `org.statewalker.fsm-process/answer` or `decline` on that request: a `data` part naming the request key, or an A2UI `action` on the request's surface |
| `AUTH_REQUIRED` | a write or admin call waiting on the user's approval under the assistant's Allow/Ask/Block policy **(inference: approval is authorization by the user, not credentials)** |
| `COMPLETED` / `FAILED` / `CANCELED` | `complete` / `errored` / `cancelled`. While `cancelling`, the task stays `WORKING` |
| `REJECTED` | a start refused by the authorizer, or by input validation |
| artifacts | the job's `output`, and the run's files as `url` parts pointing at `<prefix>/content?uri=…` |
| `GetTask` / `ListTasks` / `CancelTask` | `Jobs.get` / `list` / `cancel`, under the same `seesJob` and `cancelsJob` rules |
| `SubscribeToTask`, streamed status | `Jobs.onChange`, with log lines from stamp `since` |
| push notifications | nothing yet. Leave them out |

**Gaps.**
- A job's status `waiting` does not say whether it waits on a person. An A2A adapter must ask the
  owning fragment (`openRequests`) to tell `INPUT_REQUIRED` from `WORKING`. **(inference)** Adding
  a `needsInput` field (or a status) to `JobInfo` would let any `JobSource` say it.
- Streaming needs an SSE response. HTTP-exposed commands and declared routes return one JSON
  value through `entry`, so a first adapter is blocking and polling only
  (`capabilities.streaming: false`). That is valid A2A.

**Access.**
- Every A2A request carries the caller's Biscuit token as a bearer token. The card declares it as
  `httpAuthSecurityScheme{scheme: "Bearer", bearerFormat: "Biscuit"}`.
- A remote agent acting for a user holds that user's token, attenuated for an agent (`asAgent`:
  `check if … exposed($c, "agent")`).
- The job then runs as its starter with the agent's mark, so "an agent gets no more than its
  user" holds unchanged.
- **(inference)** No new exposure is needed: an A2A caller is an agent, and the commands it ends
  up running are those already exposed to `agent`.
- What A2A cannot carry is how a remote agent obtains such a token. That is the gateway's
  issuance question, the same as for MCP clients (§4).

**Where it would sit.**
- **Inbound:** an opt-in fragment, `system.a2a`, alongside `system.peers`.
  - It serves A2A's HTTP+JSON binding through declared routes
    (`<prefix>/http/system.a2a/message:send`, …), so the core needs no new route.
  - It maps skills to process starts, or to an assistant turn.
  - It reads the jobs index.
- **Outbound:** a fragment (`fragment.a2a-client`) that:
  - keeps a list of remote Agent Card URLs, with their credentials in the vault, as model-proxy
    does;
  - exposes "send a task to agent X" as an agent tool to the assistant and to FSM agent states;
  - provides the remote tasks as a `JobSource`, so they appear in the Jobs views and can be
    cancelled from them.
- **Cost (inference):**
  - Inbound, without streaming: one fragment of a few hundred lines, plus conformance tests
    against `@a2a-js/sdk`'s client.
  - Streaming: SSE through the edge, a core change of its own.
  - Outbound: a second fragment of similar size.

**Recommendation: interoperate at the edge, through adapter fragments, built when a promoted
application needs to be called by, or to call, outside agents** (statewalker-root#193). Nothing
in the platform needs A2A internally: between its own agents, the assistant and FSM agent states
call commands and processes directly.

## 2. A2A for feature discovery

**What the platform has** (ADR runtime-urls-discovery-and-peers; `core.edge/src/edge.ts`,
`core.app-runtime/src/runtime-cell.ts` `openapi()` and `card()`):
- `/.well-known/host.json` describes the host: its bindings, its limits, and how to sign in. With
  a token, it also lists the app runtimes that token may reach, each as `{ id, title, app, links:
  { self, openapi, mcp } }`.
- `/runtimes/<user>/<name>/.well-known/openapi.json` describes one runtime, filtered to the
  caller:
  - its JSON API methods;
  - the content route;
  - MCP;
  - the HTTP-exposed commands with their schemas;
  - declared routes and forwarded fetches;
  - `x-statewalker.fragments` (id, version, title);
  - `x-statewalker.tools` (the MCP tools).
- Over HTTPeers, the same documents are served under `/peers/<peerId>/…`, filtered to what
  crosses peers and to the runtimes that admit that peer.

**What an Agent Card can and cannot say.**
- It can say: a name, a description, a provider, an icon, the interfaces, the auth schemes, and a
  list of skills, each with free text, tags and examples.
- It cannot say: input or output schemas, a fragment's version, commands, or views.
- So it cannot replace `openapi.json`: a client still needs the schemas to call anything but a
  free-text agent.
- Making it a second catalogue would break the ADR's "one catalogue; the others are derived,
  never stored".

**What a runtime's card would list (inference, a sketch):**

```json
{
  "name": "Notes of alice",
  "description": "<the application's description, from its brand>",
  "provider": { "organization": "<the operator, from the application's brand>", "url": "…" },
  "version": "<application version>",
  "supportedInterfaces": [{
    "url": "https://host/runtimes/alice/notes/http/system.a2a",
    "protocolBinding": "HTTP+JSON", "protocolVersion": "1.0"
  }],
  "capabilities": {
    "streaming": false, "pushNotifications": false, "extendedAgentCard": true,
    "extensions": [{ "uri": "https://a2ui.org/a2a-extension/a2ui/v1.0",
                     "params": { "supportedCatalogIds": ["https://statewalker.dev/a2ui/views/v1/catalog.json"] } }]
  },
  "securitySchemes": { "biscuit": { "httpAuthSecurityScheme": { "scheme": "Bearer", "bearerFormat": "Biscuit" } } },
  "securityRequirements": [{ "schemes": { "biscuit": { "list": [] } } }],
  "defaultInputModes": ["text/plain", "application/json"],
  "defaultOutputModes": ["text/plain", "application/json", "application/a2ui+json"],
  "skills": [
    { "id": "org.statewalker.fsm-process/expense", "name": "Expense approval",
      "description": "<the process's description>", "tags": ["process", "org.statewalker.fsm-process"],
      "inputModes": ["application/json"] },
    { "id": "org.statewalker.assistant/chat", "name": "Assistant",
      "description": "Talk to the runtime's assistant; it uses the tools its user allows.",
      "tags": ["assistant"], "inputModes": ["text/plain"] }
  ]
}
```

**Discovery questions.**
- **What a skill is.**
  - It is not a command. Commands have schemas and return at once; they are MCP tools and
    HTTP-exposed operations already.
  - It is not a fragment. A fragment is a unit of packaging, not something one delegates to.
  - It is not an application. An application is the runtime itself, so it is the card.
  - It is a piece of work that runs as a task: each process in the runtime's process library the
    caller may start, and the assistant's open conversation when the assistant is installed.
    Fragments contribute skills, as they contribute commands.
- **Where the card is served.**
  - Publicly: a minimal card at `<prefix>/http/system.a2a/agent-card.json`, through a declared
    route, with no core change.
  - Linked from the runtime's entry in `host.json` (`links.agentCard`), and optionally aliased at
    `<prefix>/.well-known/agent-card.json`; both are small core changes.
  - The skills a caller may start come from the authenticated extended card, filtered by the
    token, exactly as `openapi.json` is.
  - The origin's `/.well-known/agent-card.json` is not used. A host holds many users' runtimes,
    and the single per-origin card would have to name one of them. **(inference)** A host could
    later serve a card there for one public runtime chosen by its operator.
- **How it relates to the existing documents.**
  - `host.json` is the registry that A2A leaves unspecified. Its `reachable` list is "the agents
    this caller may reach", per token.
  - `openapi.json` is the catalogue the card is derived from.
  - Neither moves or changes meaning.
- **Peers.**
  - Across HTTPeers, the card is served at `/peers/<peerId>/runtimes/<user>/<name>/…`, under the
    peer grants already decided.
  - The card's `supportedInterfaces[].url` must be the address the caller reached it by (with or
    without `/peers/<peerId>`). So the card is generated per request, as `host.json` already is,
    and never cached across those two paths.
  - Mesh enumeration stays HTTPeers' own (the hub's `/.well-known/members`, advertised kinds). A2A
    adds nothing there.
- **Auth.**
  - The public card carries no skills that reveal data: only the name, the interfaces and the
    schemes.
  - The extended card needs a Biscuit bearer token, and lists only what that token may start.
  - Signing cards (JWS) can wait until cards are fetched across trust boundaries without TLS to
    the issuer. Peers already prove each other.

**Recommendation: A2A cards are not the discovery mechanism.** Generate one per runtime from the
registry, only once `system.a2a` serves tasks (a card without a task endpoint is useless to A2A
clients), and link it from `host.json`.

## 3. AG-UI

### What the spec says (AG-UI 1.0)

- **Status.** `@ag-ui/core` is at 1.0.5 (2026-11-17); 1.0.0 shipped on 2026-09-17. The spec is
  versioned in its repository (`docs/spec/1.0`, with a 1.1 draft). It is MIT-licensed and led by
  CopilotKit (its CODEOWNERS file); no foundation was found.
- **Events.** There are 31 event types in eight families:
  - runs (`RUN_STARTED`, `RUN_FINISHED` with an `outcome` of success, interrupt or cancelled, and
    `RUN_ERROR`) and steps;
  - text messages;
  - tool calls (`TOOL_CALL_*`, `TOOL_CALL_RESULT`);
  - reasoning;
  - state (`STATE_SNAPSHOT`, and `STATE_DELTA` as an RFC 6902 JSON Patch, plus
    `MESSAGES_SNAPSHOT`);
  - activity (`ACTIVITY_SNAPSHOT` and `ACTIVITY_DELTA`, with an open `activityType`);
  - sub-agents;
  - `RAW` and `CUSTOM`.
- **Input.** `RunAgentInput` is the only message from the application to the agent. It carries:
  - `threadId` and `runId`;
  - all `messages`;
  - frontend `tools`, which the application runs;
  - `context`;
  - `state`, the baseline for deltas;
  - `forwardedProps`;
  - `resume`.
- **Human in the loop.** A run that needs a person ends with `outcome: interrupt`, carrying
  `Interrupt`s (`id`, `reason`, `responseSchema`, `expiresAt`). The answers come in a new run's
  `resume[]`. There is no channel back from the application during a run.
- **Transport.** AG-UI is transport-agnostic. HTTP+SSE is required for HTTP implementations, and
  Protobuf framing is optional. There is no resumption: a retry is a new run. "AG-UI defines no
  credential."
- **State.** `State` can be any JSON value.
  - A snapshot replaces it; a delta patches it atomically.
  - State is "remote writes into application state" and must be validated.
  - There is no size limit, no chunking, and no binary channel. The only large-data advice is
    "deltas suit large objects where most properties are unchanged".
- **Generative UI.** "AG-UI is not a generative UI specification". It lists A2UI, Open-JSON-UI and
  MCP-UI as specifications it can carry. CopilotKit's middlewares carry A2UI and MCP Apps as
  `ACTIVITY_SNAPSHOT`s.

### Against the one-wire decision

The one-wire ADR (`docs/adr/2026-12-08-a2ui-profile-the-one-wire.md`) makes every UI subscriber
speak the A2UI profile to a view hub, with:
- identity through `hello`;
- writes as `setData` against field policies (draft, versioned, continuous);
- versions, and refusals returned to the writer alone;
- action outcomes returned to the runner alone;
- resuming after a reconnect.

AG-UI overlaps with this in two places and conflicts in one:
- **Overlap: the run's event stream.** The assistant's session events (text, tool calls,
  approvals) have the same shape as AG-UI's run, text and tool-call events. They are the
  assistant fragment's own events, not part of the one wire, so an AG-UI projection of them is
  possible.
- **Overlap: surfaces.** An A2UI surface can ride in an `ACTIVITY_SNAPSHOT`. But each snapshot
  replaces the surface whole, there is no write-back channel during a run, and actions come back
  only in the next run's input.
- **Conflict: shared state.** `STATE_SNAPSHOT` and `STATE_DELTA`, with the client's `state` sent
  back on each run, make a second shared data model:
  - it has no publisher authority;
  - it has no per-field policy or version;
  - it has no refusal;
  - it overwrites on both ends.

  The one-wire ADR and ui-objects-and-shared-views decided against exactly that.

**Should the chat and the assistant speak AG-UI to external frontends?**
- Only as an edge adapter, and only when such a frontend exists.
- **(inference)** It would map:
  - a turn to a run;
  - the assistant's events to `TEXT_MESSAGE_*` and `TOOL_CALL_*`;
  - an approval or an `ask-user` to an interrupt outcome, with a `responseSchema` taken from the
    question's schema;
  - an A2UI surface to an `ACTIVITY_SNAPSHOT` of type `a2ui-surface`, read-only, its actions
    coming back as `resume` payloads.
- It would never use AG-UI state.
- The platform's own page keeps the one wire.

**Recommendation: ignore AG-UI inside the platform. Interoperate at the edge (an `ag-ui` adapter
fragment over the assistant) only when a SandClaw application or a customer brings an AG-UI
frontend.**
- Cost of the adapter, when built (inference): a few hundred lines; SSE through the edge, as for
  A2A streaming; and AG-UI's conformance types from `@ag-ui/core`.

## 4. A2UI

- **Version.** 1.0 is "current" (`specification/versions.json`; marked current on 2026-11-05).
  - Its README says: "This version was previously known as version 0.10. This specification is
    stable. Breaking changes go into a future major version."
  - Nothing newer than 1.0 exists, only proposals.
  - The repository moved from `google/A2UI` to `a2ui-project/a2ui`.
  - The pin decided in ADR a2ui-client-spec-layer stands.
  - `@a2ui/web_core` is at 0.18.0 (2026-12-12). The platform's prototype used 0.15. Upgrading it
    is a ticket of its own, as that ADR says.
- **Transports.** "The A2UI protocol is designed to be transport-agnostic … it does not mandate a
  specific transport layer."
  - **Over A2A:**
    - the extension URI is `https://a2ui.org/a2a-extension/a2ui/v1.0`;
    - a `DataPart`'s `data` is an array of A2UI messages, with `metadata.mimeType:
      application/a2ui+json`;
    - the renderer sends `a2uiRendererCapabilities` (`supportedCatalogIds`, optional
      `inlineCatalogs`) on **every** message, scoped to that turn;
    - the agent may advertise its catalogs in its card;
    - with `sendDataModel`, the renderer attaches the whole data model to the metadata of each
      message (`a2uiRendererDataModel`).
  - **Over MCP** (added 2026-12-07):
    - the extension is `org.a2ui/ui`;
    - templates are `a2ui://` resources;
    - tool results carry `updateDataModel`;
    - a host that also supports MCP Apps renders one of the two and should prefer A2UI.
  - **Over AG-UI:** named "the standard transport binding", with no binding document (see the
    short answer).
- **Against the platform's profile.**
  - The profile's `hello.supportedCatalogIds` is what A2UI-over-A2A sends as
    `a2uiRendererCapabilities` on each message.
  - Its writes (`callAgentFunction setData`) and action outcomes (`agentFunctionResponse`) are
    standard 1.0 messages, so they can ride in A2A data parts unchanged.
  - What does not travel over A2A is the profile's live session: a persistent connection, a hub
    sequence, resuming known surfaces. An A2A task carries a surface per turn.
  - **(inference)** The natural use is the FSM engine's request forms. An `INPUT_REQUIRED` task
    carries the request's surface as an A2UI data part, and the remote agent or its user answers
    with an `action`. The request view's `fsm-request-…` surface is already an A2UI 1.0 surface.

**Recommendation: adopt (it is adopted). Stay on 1.0.** When surfaces leave the platform, use
A2UI's own A2A and MCP extensions rather than profile frames: no `hello` outside the one wire.

## 5. MCP

- **Version.** The current revision is **2026-07-28**; the platform's `core.edge/src/mcp.ts`
  answers `2025-06-18`. What changed in 2026-07-28:
  - **The core is stateless.** `initialize` and `Mcp-Session-Id` are removed; each request
    carries its protocol version and client capabilities in `_meta`.
  - `server/discover` is required.
  - The `Mcp-Method` and `Mcp-Name` headers are required.
  - Server-initiated elicitation and sampling are replaced by **multi-round-trip requests**: a
    result can be `resultType: "input_required"` with `inputRequests`, and the client retries with
    `inputResponses`.
  - Tasks are an extension (`io.modelcontextprotocol/tasks`).
  - Sampling, roots and logging are deprecated.
- **Fit.** The platform's `mcp.ts` is already stateless in practice: one JSON-RPC message per
  POST, no session. Moving to 2026-07-28 is mostly `server/discover`, the headers and
  `resultType`.
  - Multi-round-trip input requests are the MCP form of "humans are tools": `ask-user`, and
    approvals under Ask, could return `input_required` instead of blocking.
  - The tasks extension maps onto jobs as A2A tasks do.
- **Discovery and auth.**
  - MCP servers must publish RFC 9728 Protected Resource Metadata and take OAuth 2.1 tokens with
    RFC 8707 resource indicators.
  - The platform's MCP endpoint takes a Biscuit bearer token that the gateway mints. An external
    MCP client (a desktop assistant, an IDE) can use it only if someone pastes the token in.
  - **(inference)** Interoperating with standard MCP clients needs the gateway to act as an OAuth
    authorization server that issues Biscuit tokens, or a token exchange in front of it. That is
    the same issuance question as A2A's.
  - Server Cards (SEP-2127, `io.modelcontextprotocol/server-card`) would be one more derived
    document beside `openapi.json`.
- **MCP and A2A.** The MCP repository does not mention A2A. Its Agents interest group is weighing
  agent-as-tool patterns.
- **Branding.** `mcp.ts` hard-codes `serverInfo.name: "statewalker-platform-model"`; see #209
  below.

**Recommendation: adopt (it is adopted). Move `mcp.ts` to 2026-07-28 by a platform ticket, and
use multi-round-trip input requests for `ask-user`.** OAuth interoperability is a separate
decision (Q8).

## 6. Effects on the open grillings

### statewalker-root#213: large or streaming data on surfaces, and write-back conflicts

- **Write-back conflicts** are settled already. The one-wire ADR's field policies (draft,
  versioned, continuous), `/meta/version` as `base`, and refusals returned to the writer answer
  the second half of #213. None of the four protocols offers more: AG-UI's state is last-write on
  both ends.
- **Patching.**
  - A2UI 1.0's `updateDataModel` already replaces one JSON Pointer path, with upsert, and `null`
    deletes.
  - JSON Patch (AG-UI) adds what a path upsert lacks: inserting into or removing from an array at
    an index, and moving.
  - **(inference)** For a long list or a document, those array operations are the real gap. They
    could be a profile function, as `setData` is, rather than a switch to JSON Patch for the whole
    data model.
- **Large or streaming data.**
  - No protocol solves it for UI state.
  - AG-UI has no size limit or chunking, and points to content parts (inline, URL, or a file
    handle).
  - A2A streams artifacts in chunks (`append`, `lastChunk`) and passes files as `url` parts.
  - **(inference)** The shared lesson is to pass large data by reference: a surface holds a
    resource URI (`<prefix>/content?uri=…`, already served), and a catalog component fetches or
    streams it. Chunked appends belong to the transport at the A2A edge, not to the data model.
- **Suggestion for #213:** close the write-back half as decided by the one-wire ADR, and narrow
  the question to "array operations in the profile, and large values by reference".

### statewalker-root#209: RTL and white-labelling

- **Branded fields.** An Agent Card carries brand fields: `name`, `description`,
  `provider{organization, url}`, `iconUrl` and `documentationUrl`.
  - For a white-labelled application, these must come from the application's brand (the
    application is a feature plus brand and layout), never from the platform.
  - `provider` names the operator: SandClaw, or the white-label customer, not StateWalker.
- **The same rule for every document a runtime publishes.**
  - `mcp.ts`'s `serverInfo.name` (today hard-coded `statewalker-platform-model`).
  - An MCP Server Card.
  - `host.json`'s `"platform": "statewalker"`.
  - **(inference)** #209's list of what a brand may override should include the names these
    discovery documents carry.
- **Theming.** A2UI 1.0 removed `theme` and `primaryColor` from `createSurface`. Theming stays in
  the renderer (the platform's shadcn kit), which fits white-labelling: a brand restyles the
  renderer, and agents cannot.
- **RTL.** No effect. None of the protocols carries text direction. A2UI leaves layout to the
  renderer.

## 7. Decision questions

1. **Should an app runtime accept A2A tasks?**
   - Recommended: **yes, through an opt-in `system.a2a` fragment**, built when a promoted
     application needs outside agents to call it.
   - The first version is HTTP+JSON, blocking and polling, with no push notifications.
   - Tasks are jobs, and the jobs index is the task store.
2. **What is an A2A skill on the platform?**
   - Recommended: **a piece of work that runs as a job:** a process from the runtime's process
     library, and the assistant's open conversation.
   - Not a command (commands stay MCP tools and HTTP operations), not a fragment, and not an
     application (the application is the card).
3. **Should Agent Cards take over feature discovery?**
   - Recommended: **no.** `openapi.json` stays the one catalogue and `host.json` the per-host
     registry.
   - A per-runtime card is derived from the registry per request, filtered by the token (public
     card minimal, extended card with the caller's skills), and linked from `host.json`.
   - The origin's `/.well-known/agent-card.json` is not used.
4. **How do `INPUT_REQUIRED` and `AUTH_REQUIRED` map?**
   - Recommended: `INPUT_REQUIRED` for an engine request, or an `ask-user`, addressed to the
     task's starter, carried as an A2UI data part (A2UI's A2A extension).
   - `AUTH_REQUIRED` for a write waiting on the user's approval under the Ask policy, with a
     status message saying where to approve.
   - Add a "waits on a person" flag to `JobInfo`, so that any `JobSource` can say it.
5. **Should the platform call remote A2A agents?**
   - Recommended: **later, through a `fragment.a2a-client`.** Remote agents become agent tools of
     the assistant and of FSM agent states, their tasks a `JobSource`, and their credentials stay
     in the vault.
   - Built when an application needs it.
6. **Should the platform adopt AG-UI?**
   - Recommended: **not inside; the one wire stays.**
   - An AG-UI adapter over the assistant (runs, text, tool calls, interrupts, surfaces as
     read-only `a2ui-surface` activities, never AG-UI state) is built only when an external AG-UI
     frontend needs it.
7. **Which A2UI version?**
   - Recommended: **stay on 1.0**, which is current and stable.
   - Upgrade `@a2ui/web_core` (0.15 → 0.18) by its own ticket.
   - Surfaces sent outside the one wire use A2UI's A2A or MCP extension, without profile frames.
8. **How do external agents and MCP clients get a token?**
   - Recommended: **a separate grilling.** Either the gateway acts as an OAuth 2.1 authorization
     server that issues agent-narrowed Biscuit tokens (and the runtime publishes RFC 9728
     metadata), or the human keeps pasted tokens for now.
   - A2A and MCP need the same answer.
9. **Should `mcp.ts` move to MCP 2026-07-28?**
   - Recommended: **yes, by a platform ticket**, with `ask-user` and Ask approvals as
     multi-round-trip input requests.
10. **#213 and #209.**
    - Recommended: narrow #213 to array operations in the profile and large values by reference,
      its write-back half being decided.
    - Add to #209 that every discovery document (Agent Card, MCP `serverInfo`, `host.json`) takes
      its names from the application's brand.

No prototype was built. The one open question a prototype could settle, generating an Agent Card
from the command registry, is a straight projection of `openapi()` and `card()`: the sketch in §2
is that projection. The questions that remain are decisions, not unknowns.

## Sources

Specifications, read from clones of their repositories on 2026-12-19. The GitHub Releases API was
not reachable, so dates come from changelogs, tags and npm.

- **A2A** 1.0.1. Repository `github.com/a2aproject/A2A` at `bdd9c9e` (2026-12-15), plus the tag
  `v1.1.0-rc`. Read:
  - `docs/specification.md`, published as https://a2a-protocol.org/latest/specification/ (§4.4
    Agent Card, §3 operations, §7 auth, §8 discovery, §9–11 bindings, §14.3 IANA);
  - `specification/a2a.proto`, `CHANGELOG.md` and `docs/whats-new-v1.md`;
  - the topics pages: https://a2a-protocol.org/latest/topics/multi-tenancy/, `agent-discovery`,
    `extensions` and `extensions-list`, and
    https://a2a-protocol.org/latest/topics/a2a-and-mcp/;
  - the blog posts `announcing-1.0` (2026-03-12) and `a2a-joins-aaif` (2026-08-27).
- **AG-UI** 1.0 (`@ag-ui/core` 1.0.5, 2026-11-17). Repository
  `github.com/ag-ui-protocol/ag-ui` at `83c88697` (2026-12-18). Read:
  - `docs/spec/1.0/` (events, run input, the interrupt and resume pattern, transports, state),
    published at https://docs.ag-ui.com/;
  - https://docs.ag-ui.com/concepts/generative-ui-specs and
    https://docs.ag-ui.com/agentic-protocols;
  - `middlewares/a2ui-middleware/src/index.ts` (`activityType: "a2ui-surface"`), and
    `integrations/a2a` (`@ag-ui/a2a` 0.0.9, experimental).
- **A2UI** 1.0. Repository `github.com/a2ui-project/a2ui` (formerly `google/A2UI`) at `1ff5fdaf`
  (2026-12-18). Read:
  - `specification/versions.json`;
  - `specification/v1_0/README.md`, `docs/a2ui_protocol.md` ("Transport decoupling", the AG-UI
    binding, "Data model updates") and `docs/evolution_guide.md`;
  - `v1_0/extensions/a2a/docs/a2ui_extension_specification.md` and
    `v1_0/extensions/mcp/docs/a2ui_extension_specification.md`;
  - `v1_0/json/renderer_capabilities.json`.
  - Published at https://a2ui.org/specification/v1.0-a2ui/.
  - `@a2ui/web_core` 0.18.0 (tag, 2026-12-12).
- **MCP** 2026-07-28. Repository `github.com/modelcontextprotocol/modelcontextprotocol` at
  `4f01812` (2026-12-18). Read:
  - https://modelcontextprotocol.io/specification/2026-07-28/changelog;
  - `2026-07-28/basic/authorization`;
  - `docs/extensions/overview.mdx`;
  - SEP-1865 (MCP Apps) and SEP-2127 (Server Cards);
  - the interest group page `docs/community/interest-groups/agents.mdx`.

The platform:
- **statewalker-platform** at `154287e` (2026-12-19):
  - `packages/core.edge/src/edge.ts` (routes, `host.json`) and `packages/core.edge/src/mcp.ts`;
  - `packages/core.app-runtime/src/runtime-cell.ts` (`tools`, `openapi`, `card`);
  - `packages/core.kernel/src/jobs.ts`, `workflows.ts` and `fragment.ts` (`Fragment.steps`,
    `StepScope`);
  - `packages/core.access/src/tokens.ts` and `paths.ts` (Biscuit, agent narrowing);
  - the READMEs of `org.statewalker.assistant`, `org.statewalker.chat`,
    `org.statewalker.model-proxy` and `org.statewalker.fsm-process`.
- **webrun-views** at `0c2db2f` (2026-12-18): `packages/webrun-views/src/a2ui/profile.ts` and the
  package README.
- **httpeers** at `0a6e3ff` (2026-12-19): `README.md`, `docs/security-model.md` and the README of
  `packages/httpeers-hub`.
- **The ADRs:**
  - `docs/adr/2026-12-08-a2ui-profile-the-one-wire.md`;
  - `docs/adr/2026-12-08-ui-objects-and-shared-views.md`;
  - in `subjects/platform/adr/`: `2026-11-20-a2ui-client-spec-layer`,
    `2026-11-21-commands-exposures-and-agents`, `2026-12-11-app-runtimes-and-fragment-instances`,
    `2026-12-17-minimal-core` and `2026-12-17-runtime-urls-discovery-and-peers`.
- **Earlier research:**
  - [a2ui-for-hitl-input-requests](a2ui-for-hitl-input-requests.md);
  - [openapi-mcp-tool-mapping](openapi-mcp-tool-mapping.md);
  - the ai-harness notes [harness-session-apis](../../ai-harness/research/harness-session-apis.md)
    and [unified-harness-protocol](../../ai-harness/research/unified-harness-protocol.md).
