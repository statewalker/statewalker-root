# Runtime URLs, discovery and peer exposure under an app runtime

**Status**: accepted, 2026-12-17. Decided by the human on
[statewalker-root#834](https://github.com/statewalker/statewalker-root/issues/834) ("yes to #834
suggestions"). It closes the question that
[app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md) point 7 left
open, and amends [commands-exposures-and-agents](2026-11-21-commands-exposures-and-agents.md) point 5
and [route-table-and-discovery](2026-11-21-route-table-and-discovery.md) point 3. Found by #831
(notes: N2 HTTP commands, N9 `.well-known` discovery).

## Context

On statewalker-platform `main` (`packages/core.edge`, `packages/core.edge-peers`) an app runtime is
reached through several unrelated routes: `POST /api/runtime/<method>` with the runtime's name in the
body, `GET|PUT /api/runtime/content?name=…`, `POST /api/runtime/attach`, `/ws/{runtime,events,storage}/<name>`,
`POST /mcp/<user>/<name>`, and `/peers/<peerId>/<path>` across HTTPeers. The forwarded fetch to
server halves at `/runtimes/<user>/<name>/fragments/<id>/<path>` is decided (#813) but not built.
Commands may declare `expose: ["http"]`, but nothing serves it, and there is no `.well-known`
discovery. The earlier ADRs put both under `/fragments/{id}/`, a route the app-runtime ADR withdrew.

## Decision

1. **One prefix per app runtime.** Everything an app runtime offers lives under
   `/runtimes/<user>/<name>/`:

   | Path under the prefix | What |
   |---|---|
   | `api/<method>` | the JSON API (was `/api/runtime/<method>` with the name in the body) |
   | `content?uri=…` | a resource's bytes (`GET`, `PUT`) |
   | `attach` | a client's attach |
   | `ws/runtime`, `ws/events`, `ws/storage` | the WebSockets |
   | `mcp` | the runtime's `mcp`-exposed commands as one MCP server (was `/mcp/<user>/<name>`) |
   | `commands/<command id>` | HTTP-exposed commands (point 2) |
   | `http/<fragment id>/<path>` | HTTP-exposed commands that declare their own route (point 2) |
   | `fragments/<fragment id>/<path>` | the forwarded fetch to a server half (as decided in #813) |
   | `.well-known/openapi.json` | discovery for this runtime (point 3) |

   The old routes stay as aliases for one release, then go. Tokens, the authorizer and path rules
   are checked once, at the prefix, the same way on every host.
2. **HTTP-exposed commands.** A command with `expose: ["http"]` is served by default at
   `POST /runtimes/<user>/<name>/commands/<command id>`: the JSON body is its input, validated by its
   input schema, and the reply is its result. A command may declare its own route,
   `http: { method, path }`, served at `/runtimes/<user>/<name>/http/<fragment id>/<path>` and
   described in OpenAPI with that method. Either way it is the same command run through the same
   path as the JSON API: its `access`, the authorizer and the caller's path rules apply unchanged.
3. **Discovery at two levels**, both filtered to what the caller may see:
   - per app runtime, `/runtimes/<user>/<name>/.well-known/openapi.json`, generated from the
     registry: the HTTP-exposed commands, the MCP tools, and the fragment index (id, version,
     title) of the installed fragments;
   - per host, `/.well-known/host.json`: the host (runtime, version, bindings, limits) and the app
     runtimes the caller's token may reach, as `{ id, title, app, links }`; never the others.

   The former `/fragments/{id}/.well-known/openapi.json` and `/fragments/.well-known/index.json`
   are folded into these two documents.
4. **Peers.** An app runtime is exposed across HTTPeers as a whole, at
   `/peers/<peerId>/runtimes/<user>/<name>/…`, with the HTTP routes of point 1 (the WebSockets do not
   cross peers, as today: only HTTP data crosses), under the peer
   grants already decided (the owner's token narrowed with `check if peer("…")`, revocation ids in
   the runtime's configuration). Exposure is opt-in: `core.edge-peers` becomes the library of a
   `system.peers` fragment, and installing it is what makes a runtime reachable by peers. This
   ends `core.edge-peers`' interim exception in [minimal-core](2026-12-17-minimal-core.md).

## Considered options

- **HTTP commands beside MCP, at `/http/<user>/<name>/…`.** Rejected: a second naming of the runtime
  next to `/runtimes/…`; one prefix gives one place for tokens and access and one rule for peers.
- **Always `POST` at the command id, no declared routes.** Kept as the default; declared routes are
  allowed for APIs that need a REST shape.
- **Discovery per host only.** Rejected: what a caller may see depends on the runtime's access list
  and path rules, which only the runtime knows.
- **Per-fragment peer exposure** (the earlier ADRs). Rejected with the app-runtime ADR: fragment
  instances are not routable from outside.

## Consequences

- `core.edge` routes by the prefix; the hosts (Node, workerd, CellB, Cloudflare) and the page's
  client move to the new paths, with the aliases kept for one release.
- `system.peers` is a new fragment; `core.edge-peers` leaves the core and the architecture test's
  last exception goes.
- #831's N2, N9 and N10 are unblocked.
- Built in statewalker-platform after #851's restructuring, red/green, one pull request with one
  commit per change.
