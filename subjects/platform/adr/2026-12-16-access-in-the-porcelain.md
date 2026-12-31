# Access in the porcelain: roles, path rules, enforcement and the access surface

**Status**: accepted, 2026-12-16. Decided by the human in the grilling of
[statewalker-root#704](https://github.com/statewalker/statewalker-root/issues/704) (round 1,
recorded on the ticket), part of the map
[#699](https://github.com/statewalker/statewalker-root/issues/699). Following
[prototype-is-the-platform](2026-12-14-prototype-is-the-platform.md), it records what the prototype
does after statewalker-platform#237 (#740, merged as 2780ef2): `apps/platform-model/src/cells/runtime-cell.ts`,
`packages/core.access`, `packages/core.kernel` (`runtime-api.ts`, `fragment.ts`) and
`apps/platform-model/fragments/system.files/ops.ts`. It builds on
[app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md) point 6
(#722) and [porcelain-layer](2026-12-16-porcelain-layer.md) (identity stays off the handles).

## Context

#722 decided who a request acts for (principals, Biscuit tokens, the envelope) and that path rules
are enforced in the storage layer. It left open how the porcelain (Workspace, Project, Resource)
exposes access, and it put project rules in `.project/access.json`, a record the porcelain-layer ADR
dropped. #740 then built roles, teams, path rules, guarded storage, the envelope, `access/check`,
reply filtering and consent in the prototype.

## Decision

1. **Roles.** An app runtime's access list gives users and teams a role: **owner**, **editor** or
   **viewer**, stored as the levels `admin`, `write` and `read` (`core.access`: `levelOf`,
   `roleOf`). A token names its user's teams; a team may hold a role and may own a runtime.
   Sharing (`share`, `revoke`), path rules (`setRules`), consent (`consent`), installing and
   removing fragments, export and import need `admin`; removing and restoring the runtime are for
   its owner alone.
2. **Path rules live in the runtime configuration** (amends #722). A `PathRule` is
   `{ path, mode: "hidden" | "read" | "write", user?, role? }`, where `path` is a resource URI (it
   and everything under it) or a glob over URIs. Rules for the whole runtime are set with
   `setRules`; each `ProjectDeclaration` has its own `rules`, with paths relative to the project
   root, and they follow the project when its mount point moves. There is no `.project/access.json`.
   Path rules only narrow a principal's level.
3. **The app runtime enforces, never the client**, in four layers:
   1. at entry, each command's required level against the caller's;
   2. storage guarded per caller: when a command reaches a project's files for a caller, it gets a
      `FilteredFilesApi` (hidden paths are missing) inside a `GuardedFilesApi` (read-only paths
      refuse writes);
   3. fragment server halves receive the **envelope** `{ appRuntime, principal?, teams?, role? }`
      (`core.kernel` `Envelope`) and check what they derived with `ctx.access.check(uris)` before
      returning it;
   4. as a safety net, URIs named in a call, replies and view frames are filtered by the caller's
      rules (`run`, `tool`, `readContent`, `writeContent`).

   The Workspace, Project and Resource handles carry no identity (porcelain-layer decision 13): the guard
   is chosen from `CommandScope.caller`.
4. **Hidden means absent.** A hidden path does not exist for that principal: it is missing from
   listings, search, indexes and derived views (`resource+<view>://…` is checked as its
   resource's URI), and reading it answers **404**, never 403. Copying a folder copies only the
   entries the caller sees. Moving or removing a folder that holds an entry the caller may not
   write (hidden or read-only) is refused with **403**, since it would touch what they cannot see
   or change; a move across projects still copies before it is refused (statewalker-platform#249).
   Writing a read-only path is refused with 403.
5. **Identity.** Today a principal is a user name (and teams) in a Biscuit token signed by the
   host's key, and login is a development endpoint. This is interim: public-key principals, the
   profile key as the implicit identity on a local single-user CellB, and a real login remain the
   target (#722), tracked in statewalker-platform#242.
6. **The whole access surface of the porcelain** is three things, and nothing on the handles:
   - a command that writes a resource's content itself asserts it with the `Access` adapter
     (`runtime/access`): `assert(uri, "read" | "write", { caller })` throws 404 where hidden and 403
     where read-only; `of({ caller })` compiles the caller's rules once for code that walks storages
     (a recursive copy, a search);
   - a server half calls `ctx.access.check(uris)` (batched) and drops what is `hidden`;
   - views and fields are read-only for viewers through webrun-views' `canWrite` / `canRun`. This
     part is decided but not built: the runtime's view hub has no access policy yet
     (statewalker-platform#248); a viewer's write is still refused at entry and in storage.
7. **Consent** is stored per app runtime and per fragment: `allow`, `ask` or `block`. Only `admin`
   sets it. `block` refuses an install, including one that comes through a feature, and removes the
   fragment if it is installed. The owner installing a fragment is the consent `ask` waits for.
   Consent never crosses to another runtime.

## Considered options

- **Rules in `.project/access.json`** (#722). Rejected: the porcelain-layer ADR removed `.project/`
  records; projects are declared in the runtime configuration, so their rules sit there too.
- **Access on the handles** (`resource.canWrite()`, a caller-bound Workspace). Rejected: handles are
  shared across callers and stay identity-free; the caller is in the scope.
- **403 for hidden paths.** Rejected: it confirms that the path exists.
- **Enforcement in the client or only in fragments.** Rejected: the runtime holds the data and
  filters again whatever a fragment returns.

## Consequences

- Amends [app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md)
  point 6 (where rules live; the envelope gains `teams`).
- Every server half that derives data from resources (indexes, task lists, search) must call
  `ctx.access.check` before answering; the runtime's reply filter catches what one forgets but is
  not the contract.
- Follow-ups: statewalker-platform#242 (real identity); statewalker-platform#248 (the view hub's
  access policy); statewalker-platform#249 (a cross-project move copies before refusing); statewalker-platform#241 (a non-canonical
  URI routed before its path is normalised, found by #237's gate).

## Amendment, 2026-12-18: agents

Built with the git fragment ([#858](https://github.com/statewalker/statewalker-root/issues/858), statewalker/statewalker-platform#344). An agent acts for a user and never gets more than that user:
- **Mark:** `asAgent(token, name)` narrows a token with `agent(<name>)` in a later Biscuit block. The mark only narrows, and no block removes it. `Envelope.agent` and `Principal.agent` carry it.
- **Rules for agents:** a path rule with `agent: true` applies to agents only, and never lifts an agent above its user.
- **Fragment defaults:** `Fragment.rules` are default rules, applied after the user's rules and the rules for agents, and they only narrow. An owner's rule for the same audience sets a default aside only where it names the defaulted path or something under it. A broader rule, or one whose last segment is only a wildcard, leaves the default in place.
- **No administration:** an agent's token is refused every admin runtime method (rules, sharing, consent, installs).
- **Secrets:** only the owner, never their agent, may name a vault secret in a command's arguments.
- **In-process calls:** a call made inside the runtime as a caller must pass the same checks as the runtime's entry: level, the URIs its arguments name, and the reply's redaction. `withCaller` makes them through `AccessApi.run`, with the peer the entry proved for the token (statewalker/statewalker-platform#352).

## Amendment, 2026-12-30: agents and a project's git history

Decided by the human ([#1175](https://github.com/statewalker/statewalker-root/issues/1175)): agents commit in a project, asking their person each time.
- The git fragment's default rule stays: an agent's file tools see no `.git` (it may hold a remote's token).
- The fragment's own commands tell agents the history all the same (`status`, `diff`, `log`, `commit-files`, `branches`), without the files hidden from them.
- `commit` asks the person (`ASK_FIRST`, unless the owner chose another policy for this command), who sees the message and every file recorded, those hidden from the agent as a count; a commit that would record another file is refused. It reaches a `.git` that no rule opened only for a call the policy let through (the assistant's `AllowedCalls`), so an agent's token on the JSON API can't commit unasked.
- Undoing (also `commit` with `amend`), branches, remotes and pushing need the owner's rule for agents, as before. A rule of the owner's that hides `.git` closes the history too.
- For this a fragment may ask what the owner's rules alone say (`Access.of` with `defaults: false`): for the fragment whose own default hides something, nothing else.
