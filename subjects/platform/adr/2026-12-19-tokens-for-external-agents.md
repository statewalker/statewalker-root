# Tokens for external agents: the host as an OAuth 2.1 server, scopes as capability selectors

**Status**: accepted, 2026-12-19. Decided by the human in the grilling of
[statewalker-root#924](https://github.com/statewalker/statewalker-root/issues/924) (eight
questions, one at a time). Settles decision 8 of ADR
[agent-and-ui-protocols](2026-12-19-agent-and-ui-protocols.md). MCP version read: 2026-07-28
(`basic/authorization`, `client-registration`). Point 5 narrowed 2026-12-27 by
[fragment-installation](2026-12-27-fragment-installation.md): the owner's commands on fragments are
never granted to an agent, not even by exact id. Point 3 narrowed 2027-01-01 by
[command-categories-and-capabilities](2027-01-01-command-categories-and-capabilities.md): which tags
select, and that a command joining one later waits for the person.

## Context

External agents (A2A callers) and MCP clients (desktop assistants, IDEs) call an app runtime with
a Biscuit bearer token. Today the only issuer is the development endpoint
`POST /auth/dev-login` in `core.edge`, which mints a one-hour session token; `asAgent` in
`core.access` already narrows a token for an agent, and `revocationId` names what revokes it. A
real login is open as statewalker-platform#242. MCP 2026-07-28 requires RFC 9728 protected-resource
metadata, OAuth 2.1 with PKCE and RFC 8707 resource indicators, and prefers Client ID Metadata
Documents (CIMD) over Dynamic Client Registration (DCR), which it deprecates. Standard MCP clients
find their authorization server only through that metadata, so a token someone pastes in does not
reach them.

## Decision

1. **The host is an OAuth 2.1 authorization server, and a pasted token is its fallback.** Each
   host serves the authorization code flow with PKCE and refresh tokens, and issues Biscuit tokens
   narrowed for an agent (`asAgent`, with the client's name). Each runtime publishes RFC 9728
   metadata for its MCP endpoint and its A2A interface, naming the host's server. Its sign-in step
   is whatever login the host has (the development issuer today, the real login of
   statewalker-platform#242 later). A page in the person's UI mints the same token to paste into
   a client that cannot do OAuth (a headless agent, a script); both paths share one mint and one
   revoke. A2A and MCP take the same answer: the Agent Card declares the OAuth scheme beside the
   Biscuit bearer scheme.
2. **One token reaches one app runtime.** The RFC 8707 `resource` is the runtime's prefix URL
   (`…/runtimes/<user>/<name>/`), and the token carries a check pinning that runtime. A client
   that needs two runtimes authorizes twice.
3. **A scope selects capabilities; a capability is a command.** Access is granted per command
   (its id, `<fragment id>/<name>`), the way a JWT grants claims, and commands are grouped by
   **tags**, as Kubernetes groups objects by labels:
   - a command declares tags in its token, beside `access` and `expose` (`tags: ["editor.write"]`);
     it also carries implicit tags in reserved namespaces: `fragment.<fragment id>` and
     `level.<level>` (`level.read`, `level.write`, `level.admin`), which no fragment declares;
   - tags are dot hierarchies; a scope is a **selector**: a command id, a tag, or a tag prefix
     (`editor.*` matches `editor.read` and `editor.write.draft`);
   - the token carries the granted selectors as one check; the authorizer adds a `tag(command,
     t)` fact for each tag of the command it is asked about, beside the class and exposure facts
     it adds today, and the check holds only when a tag matches;
   - path rules, the agent exposure and "an agent gets no more than its user" still apply on top;
   - the consent screen shows the selectors and the commands they expand to.
4. **Fragments tag; applications name groups.** Fragments tag their commands in `api.ts`. An
   application (or a runtime's configuration) may also define named groups, aliases for a list of
   selectors (`writer` = `files.write`, `settings.create`, `editor.*`), offered as scopes. A group
   expands to its selectors when the token is minted, so the check stays the same. A group's name
   may not equal a tag in use or start with a reserved namespace (`fragment.`, `level.`): the
   runtime refuses such a configuration, so a scope never means two things.
5. **Admin commands only by exact id.** A command of level `admin` (consent, access lists,
   installs) is granted to an external agent only when a scope names it exactly, never through a
   tag, a group or a prefix. The consent screen marks such a grant.
6. **External tokens reach only the command surfaces:** MCP, `<prefix>/commands/<id>`, declared
   `<prefix>/http/…` routes, A2A, and the filtered `openapi.json` and Agent Card. `/content`,
   `/api`, `/ws` and `/fragments` refuse a token narrowed for an outside client; an agent reads and
   writes files through commands. A built-in capability for those routes can be added when an
   agent needs it.
7. **Each consent is a grant in the user's profile.** Access tokens are Biscuits that live one
   hour; refresh tokens are opaque, rotate on each use (a reused one revokes the grant), and lapse
   after 30 days unused. A pasted token is a grant too, with an expiry the user chooses, at most
   90 days. A view in the profile lists the grants (client, runtime, scopes, last use); revoking
   one ends its refresh token and adds its revocation id to the list the runtime checks.
8. **Client registration: CIMD first, DCR as a fallback.** The server's metadata advertises
   `client_id_metadata_document_supported` and a `registration_endpoint` for clients that only do
   DCR. Clients are public, with PKCE. No device authorization grant for now: pasted tokens cover
   agents without a browser.
9. **Each host serves the server for the runtimes it holds.** A Worker and a local CellB alike; on
   a local single-user CellB the consent screen is in its own UI and needs no login (the profile
   key is the identity, statewalker-platform#242). Nothing crosses HTTPeers: no sign-in route
   answers over a peer, so an outside client uses the runtime's own host URL.

## Considered options

- **Pasted tokens only, OAuth later.** Rejected: standard MCP clients discover their server only
  through RFC 9728 metadata.
- **OAuth only.** Rejected: headless agents and scripts would have no way in.
- **A token for every runtime the user may reach, or for a set the user ticks.** Rejected: a
  leaked token exposes more, and MCP clients already send one resource per server.
- **Scopes as levels (`read`, `write`).** Rejected by the human for capabilities grouped by tags;
  levels survive as implicit `level.*` tags.
- **Tags and groups defined only by fragments, or only by the runtime's owner.** Rejected: fragment
  authors know their commands, applications know the bundles a person understands.
- **Admin never granted, or granted like any command.** Rejected: the first blocks a trusted agent
  installing a fragment; the second lets a broad selector pull admin in by accident.
- **Stateless refresh Biscuits.** Rejected: no list of connected agents and no reuse detection.
- **Authorization across peers.** Rejected for now: no sign-in crosses peers, and the host that
  signs a token is the one that verifies it.

## Consequences

- One build ticket under spec #920, [statewalker-root#932](https://github.com/statewalker/statewalker-root/issues/932): command tags and selectors in
  `core.kernel` and `core.access`; the OAuth endpoints, RFC 9728 and RFC 8414 metadata, CIMD and
  DCR in `core.edge`; grants, refresh tokens and their view in the profile; the paste page; the
  refusal on the non-command routes.
- `asAgent` gains the client's name and the runtime and selector checks; the existing agent
  exposure check stays.
- The real login (statewalker-platform#242) replaces only the sign-in step of the flow.
