# A2UI and MCP inside, A2A at the edge on demand, AG-UI not inside

**Status**: accepted, 2026-12-19. Decided by the human on
[statewalker-root#903](https://github.com/statewalker/statewalker-root/issues/903): "yes to all"
for the decision questions of the research note
[agent-and-ui-protocols](../research/agent-and-ui-protocols.md) (§7). Versions read: A2A 1.0.1,
AG-UI 1.0, A2UI 1.0, MCP 2026-07-28 (the note's Sources).

## Context

The human asked how A2A (agent to agent), AG-UI (agent to frontend), A2UI (declarative UI) and MCP
(tools) should be integrated with the platform, or not, and whether A2A can serve feature
discovery. The platform already speaks A2UI as its one wire to UI subscribers (ADR
[a2ui-profile-the-one-wire](../../../docs/adr/2026-12-08-a2ui-profile-the-one-wire.md)), exposes
commands over MCP and HTTP ([commands-exposures-and-agents](2026-11-21-commands-exposures-and-agents.md)),
runs jobs as Workflows ([jobs-as-workflows](2026-12-18-jobs-as-workflows.md)) and discovers through
`/runtimes/<user>/<name>/.well-known/openapi.json` and `/.well-known/host.json`
([runtime-urls-discovery-and-peers](2026-12-17-runtime-urls-discovery-and-peers.md)).

## Decision

1. **A2A inbound: yes, through an opt-in `system.a2a` fragment**, built when a promoted
   application needs outside agents to call it. First version: HTTP+JSON, blocking and polling, no
   push notifications. A2A tasks are jobs; the jobs index is the task store. Access is unchanged:
   the caller's Biscuit token, narrowed for an agent; the job runs as its starter.
2. **An A2A skill is a piece of work that runs as a job:** a process from the runtime's process
   library, and the assistant's open conversation. Not a command (commands stay MCP tools and HTTP
   operations), not a fragment, not an application (the application is the card).
3. **Agent Cards do not take over discovery.** `openapi.json` stays the one catalogue and
   `host.json` the per-host registry. A per-runtime Agent Card is derived from the registry per
   request and filtered by the token (a minimal public card; an extended card with the caller's
   skills), linked from `host.json`, served under the runtime's prefix and under
   `/peers/<peerId>/…` across HTTPeers. The origin's `/.well-known/agent-card.json` is not used.
   Its names come from the application's brand (ADR
   [rtl-and-white-labelling](2026-12-19-rtl-and-white-labelling.md), decisions 5 and 7);
   `host.json`'s `platform` stays.
4. **Waiting states.** `INPUT_REQUIRED` maps to an engine request or an `ask-user` addressed to the
   task's starter, carried as an A2UI data part (A2UI's A2A extension). `AUTH_REQUIRED` maps to a
   write waiting on the user's approval under the Ask policy, with a status message saying where to
   approve (the spec meant it for credentials the client supplies; this use is ours). `JobInfo`
   gains a "waits on a person" flag that any `JobSource` can set.
5. **A2A outbound: later, through a `fragment.a2a-client`**, when an application needs it. Remote
   agents become agent tools of the assistant and of FSM agent states; their tasks a `JobSource`;
   their credentials stay in the vault.
6. **AG-UI: not inside; the one wire stays.** Its two-way `STATE_SNAPSHOT`/`STATE_DELTA` state
   conflicts with view objects and their write policies. An AG-UI adapter over the assistant (runs,
   text, tool calls, interrupts, surfaces as read-only `a2ui-surface` activities, never AG-UI state)
   is built only when an external AG-UI frontend needs it.
7. **A2UI stays on 1.0**, current and stable. `@a2ui/web_core` moves from 0.15 to 0.18 by its own
   ticket. Surfaces sent outside the one wire use A2UI's A2A or MCP extension, without profile
   frames.
8. **Tokens for external agents and MCP clients** are decided by a separate grilling: the gateway
   as an OAuth 2.1 authorization server issuing agent-narrowed Biscuit tokens (with RFC 9728
   metadata), or pasted tokens for now. A2A and MCP take the same answer.
   Decided on statewalker-root#924, ADR [tokens-for-external-agents](2026-12-19-tokens-for-external-agents.md):
   the host as an OAuth 2.1 server, with a pasted token as its fallback.
9. **MCP moves to 2026-07-28** (`core.edge/src/mcp.ts`, today 2025-06-18): the stateless core,
   `server/discover`, and `ask-user` and Ask approvals as multi-round-trip input requests.

## Consequences

- Tickets now: the MCP move (9), the `JobInfo` flag (4), the `web_core` upgrade (7), and the
  token grilling (8). `system.a2a`, `fragment.a2a-client` and an AG-UI adapter are filed when an
  application needs them, not before.
- The decisions on #213 (ADR surface-data-and-editor-races) and #209 stand; nothing here reopens
  them.
