# The platform's AI runs on statewalker-ai, hosted in the platform's own deployment

**Status**: accepted, 2026-12-19; amended 2026-12-31 by
[agents-changes-to-review](2026-12-31-agents-changes-to-review.md) (decisions 5 and 7: a fourth
choice, Review; the agent's changes wait in one list). It amends
[kernel-and-core-fragments](2026-11-20-kernel-and-core-fragments.md) (`system.agents` hosts the
harness in process, not over its session API) and
[commands-exposures-and-agents](2026-11-21-commands-exposures-and-agents.md) (the platform's policy,
not the harness's `tools.use` permissions or modes, gates tool calls; harness modes are presets of
it). Decided by the human (Mikhail) on the map
[statewalker-root#926](https://github.com/statewalker/statewalker-root/issues/926): the direction
in the project thread ("all AI / LLM infrastructure, fragments and applications should migrate to
use statewalker-ai / Flue"), then the decision tickets
[#929](https://github.com/statewalker/statewalker-root/issues/929) (where the harness runs) and
[#930](https://github.com/statewalker/statewalker-root/issues/930) (whose rules govern tool calls).
Facts from the research notes [statewalker-ai-embedding](../research/statewalker-ai-embedding.md)
and [platform-ai-inventory](../research/platform-ai-inventory.md). Fills in `system.agents` of
[kernel-and-core-fragments](2026-11-20-kernel-and-core-fragments.md), which planned it over "the
harness session API".

## Context

The platform grew its own AI: `org.statewalker.model-proxy` (one step at an endpoint in the
platform's step format), a one-step loop with a fake model in `org.statewalker.assistant`, and
callers of `ModelProxy.step` in the chat, the wiki's ask and fsm-process. The draft
statewalker-platform#477 added real providers, a tool loop and `AGENTS.md`, all of which
statewalker-ai already has: pi's connectors behind its model gateway, Flue's loop, which reads
`AGENTS.md`, sessions, approvals, limits and executors. statewalker-ai, though, is a deployment
of its own (a Worker and six Durable Object classes in `ai-host-do`): it keeps its own identity,
file store, secrets, model catalog and access rules, its tools come only from plugins, and it needs
`cloudflare:workers`.

## Decision

1. **One AI stack: statewalker-ai.** Flue runs the agent loop, pi's connectors reach the models
   (through the harness's model gateway), and `ai-sessions` keeps sessions, turns and items. The
   platform keeps no model client, loop or session store of its own. The platform's AI fragments
   and applications move onto it; `org.statewalker.model-proxy` and the assistant's loop retire.
2. **Hosted inside the platform's deployment** (#929, 1). The platform's Worker hosts the
   harness's Durable Objects next to its own, on each host, through the core fragment
   `system.agents`. There is no separate harness deployment and no network hop between the two.
3. **Every host but plain Node** (#929, 2): workerd, Cloudflare and CellB (Node, Bun, page). On
   the plain Node host `system.agents` reports agents unavailable; tests that need agents run on
   CellB on Node.
4. **The platform's members, files and keys** (#929, 3), through seams statewalker-ai adds for an
   embedding host. A harness workspace is an app runtime; its users are the runtime's members,
   identified by the runtime's tokens; its files are the runtime's, under the agents' path rules;
   model keys come from the owner's vault, as the model proxy's do today. How the owner's model
   settings map onto the harness's model catalog is left to the spec
   [statewalker-root#934](https://github.com/statewalker/statewalker-root/issues/934).
5. **The platform's rules decide tool calls** (#930, 1), through a gate the host supplies: the
   owner's Allow/Ask/Block policy per access level, path rules for agents and run hooks such as
   git's checkpoint. The harness's modes become presets of that policy, not a second rule set.
6. **The platform's commands are in-process host tools** (#930, 2): the commands exposed to agents
   are handed to Flue as host tools (a public form of `ai-flue`'s `HostTool`), run as the turn's
   member narrowed for the agent. No MCP or REST hop inside one deployment.
7. **Approvals wait durably** (#930, 3): a call that needs approval ends the turn as `waiting`; the
   member answers in the platform's dialog (or in band over MCP); the stored call runs on resume,
   so the wait survives the Durable Object sleeping.

## Consequences

- statewalker-ai, the lower layer, comes first: an embedding-host contract (identity, files,
  secrets and models, host tools, tool gate, run hooks) and a published scripted model for tests,
  released before the platform moves. CI there adds Bun.
- The platform's `system.agents` binds the harness's classes in each application's Worker and
  implements the host contract from the runtime; the assistant and chat become clients of its
  sessions; the wiki's ask, the planner and fsm-process reach models through it.
- The platform's own AI code retires once its consumers have moved: `org.statewalker.model-proxy`,
  the assistant's loop, fake model and session store, and the PR statewalker-platform#477
  (closed, its tests kept as parity checks).
- The platform pins what the harness pins (Flue exactly, pi `~1.4`), moving when it moves.
- The build is the spec [statewalker-root#934](https://github.com/statewalker/statewalker-root/issues/934), the destination of the map #926.
