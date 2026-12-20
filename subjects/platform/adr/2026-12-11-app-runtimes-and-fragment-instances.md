# App runtimes and fragment instances: one Durable Object per workspace, one per fragment in it

**Status**: accepted, 2026-12-11. Decided on the map
[statewalker-root#715](https://github.com/statewalker/statewalker-root/issues/715) (DO topology), in
[#723](https://github.com/statewalker/statewalker-root/issues/723), on the answers of
[#718](https://github.com/statewalker/statewalker-root/issues/718) (terms and lifecycle),
[#719](https://github.com/statewalker/statewalker-root/issues/719) (wiring contract),
[#721](https://github.com/statewalker/statewalker-root/issues/721) (stored format, features) and
[#722](https://github.com/statewalker/statewalker-root/issues/722) (identity and access). It rests on
the research and prototypes of [#716](../research/do-topology-runtime-support.md),
[#717](../research/configuration-and-session-prior-art.md) and
[#720](../research/do-active-runtime-prototypes.md). It amends
[fragment-host-and-routing](2026-11-21-fragment-host-and-routing.md),
[route-table-and-discovery](2026-11-21-route-table-and-discovery.md) and
[runtime-portability](2026-12-03-runtime-portability.md). The terms are those of `GLOSSARY.md`
(Application, Feature (platform), App runtime, Runtime configuration, Fragment instance, Host, Home,
Route table, Profile, Principal, Access list).

## Context

Until now each fragment had one Durable Object, `idFromName(<fragment id>)`, with one home per
fragment per user and a route table of fragments in the profile. The human asked instead for
workspaces as user-specific objects, managed by the runtime (workerd, CellB, Cloudflare): an object
that defines a workspace (its mounts, projects, access filters, settings and the fragments it uses),
like a VS Code `.code-workspace` file, with Workspace / Project / Resource knowing nothing about
Durable Objects. The prototypes of #720 showed that such an object can sleep and bring its
fragments back on workerd, CellB on Node and Bun, and CellB in the browser.

No released platform holds user data in the earlier model: the kernel family is unpublished and the
applications are demos.

## Decision

1. **App runtime.** One Durable Object defines one workspace and runs the fragments it uses. It is
   named `<user>/<name>`, and a user may have several.
   - **States:** created (from an application or blank), active (a client attached, an alarm fired,
     an agent called), asleep (evicted by the runtime when idle) and removed (by an owner: hidden
     and restorable for 30 days by default, then deleted with its fragment instances and their
     storage).
   - **Upgrade** is a transition: the user accepts a newer application or fragment version.
   - **Where it lives:** the app runtime DO class is part of the kernel (a server part of
     `kernel.core`), and each host instantiates it.
2. **Fragment instance.** One Durable Object per (app runtime, fragment), named
   `<app runtime>/<fragment id>`, holding that fragment's data for that app runtime only. It
   replaces the single fragment DO.
   - A fragment's Worker is reached through its entrypoint, which receives the instance name and
     the identity envelope from the host and resolves `getByName(<app runtime>/<fragment id>)`.
   - Every server half uses one platform helper for this (`serveFragment(FragmentClass)` or the
     like); no fragment resolves its own DO any more.
   - Facets and the Worker Loader are not used for now (#720).
3. **Application and features.** An application is a code-free template: a top-level **feature**
   plus brand and layout, like an Eclipse product. A feature includes fragments and other features
   (with version ranges, optionally), requires others, and sets setting defaults. Features and
   fragments sit in the host's **catalog**.
4. **Runtime configuration.** The stored form of an app runtime is one JSON document in its DO,
   which is also the export (#721):
   - a reference to the application (id and version), never a copy;
   - the user's **overlay**: features and fragments added or excluded, mounts, project roots,
     app-runtime settings, l10n, the access list and path rules, fragment consent, and secrets only
     as `vault:` references;
   - the host-written **resolved** section: the flattened fragments with exact version, placement,
     activation and contribution snapshot. Resolution (highest version satisfying every range;
     missing `requires` added as "required by") runs at create, upgrade and install only.
   - A JSON Schema with an integer `formatVersion`, migrated forward on wake.
   - Each setting declares its scope (`profile`, `app-runtime` or `project`) in the fragment's
     manifest; project settings are stored in the project's `.project/settings.json`. Setting
     precedence, strongest first: project → overlay → profile → application → features → the
     fragment's default; `profile`-scoped settings skip project and overlay.
5. **Wiring** (#719).
   - A fragment is a manifest (snapshotted in the runtime configuration), an in-process module
     whose `init(ctx)` gets a **per-fragment context**, and an optional fragment instance.
   - The context offers the workspace, adapter and command registration, extensions, events,
     settings and l10n scoped to the fragment, and `ctx.call` to its own instance only. It records
     every registration and undoes them on deactivation.
   - On wake, the app runtime registers **lazy stand-ins** from the snapshots and links an instance
     only when it is called. Eager activation is a per-fragment opt-in.
   - One Workspace per process: the app runtime's is the authority, and each attached client
     builds its own from the same manifests. Adapters are local where their module runs, and
     proxies over commands across processes; composition happens in process.
   - The host owns every link to an instance: created on first call, rebuilt after errors,
     cloneable values only, no stored stubs, `RpcTarget`s or callbacks.
   - Instance-to-instance calls are allowed only along `requires`. A contribution that an upgrade
     removed fails with `ContributionRemoved`. `getAdapter` stays synchronous.
6. **Identity and access** (#722).
   - Principals are users or teams with public keys, proven by Biscuit tokens scoped to one app
     runtime; a purely local, single-user CellB takes the profile's key implicitly.
   - The access list gives each principal a role: owner, editor or viewer.
   - The token is verified once, when a client attaches. Every instance call carries the envelope
     `{ principal, appRuntime, role }`.
   - Path rules are enforced in the storage layer of the app runtime that holds the data.
     Instances check result URIs with a batched `access/check`, and the app runtime filters again.
   - Agents act under narrowed tokens.
7. **Routing and placement** (amending
   [fragment-host-and-routing](2026-11-21-fragment-host-and-routing.md) and
   [route-table-and-discovery](2026-11-21-route-table-and-discovery.md)).
   - A client attaches to an app runtime at `/runtimes/<user>/<name>/…`: HTTP for commands, a
     hibernatable WebSocket for events. Fragment instances are not routable from outside: only the
     host reaches them. The direct `/fragments/{id}/` route to a fragment's DO, the per-fragment
     peer exposure, and the `/fragments/{id}/…` host seam of
     [runtime-portability](2026-12-03-runtime-portability.md) are withdrawn for fragment instances.
     How fragment URLs, `.well-known` discovery and peer exposure look under an app runtime is
     open (Consequences).
   - The **home** is per app runtime: an app runtime and all its fragment instances live on one
     host. The **route table** maps app runtimes, not fragments, to homes; unlisted app runtimes are
     at home locally.
   - **Move** moves a whole app runtime with its instances, through the export and import of
     #721 (the document plus each instance's data through its `export` / `import` commands).
8. **Runtimes** (amending [runtime-portability](2026-12-03-runtime-portability.md)). The supported
   runtimes are the latest **workerd**, **CellB** in the browser and on Node or Bun, and
   **Cloudflare**. **CellD leaves** the supported list and the CI matrix; it may return through its
   own decision. Every test of this model runs on workerd, CellB in the browser and CellB on Node
   or Bun. Facets and the Worker Loader stay outside the common subset.
9. **What the hosts change.**
   - **CellB's fragment host:** hibernation by default is done
     ([cellb.dev#435](https://github.com/statewalker/cellb.dev/issues/435)). Routing (update,
     2026-12-11): the host-side `/runtimes/<name>/` route of
     [cellb.dev#443](https://github.com/statewalker/cellb.dev/issues/443) (CellB 0.25.0) is being
     withdrawn by [cellb.dev#447](https://github.com/statewalker/cellb.dev/issues/447), in progress.
     After it, no host routes URL paths: each host passes every request unchanged to the platform's
     **ingress Worker**, which routes `/runtimes/<user>/<name>/…` to the app runtime with
     `getByName`, the same way on CellB (Node, Bun, browser), workerd and Cloudflare. The outside
     route of point 7 is unchanged; only where it is implemented moves.
   - **workerd:** a `.capnp` configuration generated from the catalog, as the #720 prototype used.
   - **Cloudflare:** one deployed Worker per fragment, as today, plus the app runtime's Worker with
     service bindings to them.
   - **app-shell (browser and Node):** attaches to an app runtime instead of booting the fragments
     itself. The hard-wired activation of core fragments and the `installClient` singleton give way
     to per-fragment contexts.
10. **No data migration.** Demo data held in the earlier fragment DOs is discarded when the new
    model lands. Later moves use export and import.

## Considered options

- **One fragment DO per fragment, per user** (the earlier model). Rejected: it cannot isolate two
  workspaces of the same user, and it gives the workspace no object of its own to anchor its
  configuration, access and lifecycle.
- **Eager activation of every fragment on wake** (#720 variant A). Kept only as a per-fragment
  opt-in: its cost grows with the number of fragments.
- **Fragments as facets of the app runtime, or loaded through the Worker Loader** (#720 variant C).
  Not now: it requires bundling fragment code into the app runtime's Worker, the Worker Loader is
  experimental in workerd, and loaded facets lost data on CellB (cellb.dev#438, since fixed).
  Revisit when the Worker Loader is stable.
- **Passing the app runtime itself to fragments** (the scenario of
  [app-runtime-scenario](../research/app-runtime-scenario.md)). Replaced by a per-fragment context,
  which makes cleanup automatic and keeps each fragment to its own storage and the user's access.
- **A copy of the template in each app runtime.** Rejected: the template could not be upgraded;
  the overlay keeps the user's changes apart.

## Consequences

- The porcelain decisions (#703 on the review map
  [#699](https://github.com/statewalker/statewalker-root/issues/699)) build on this: the
  workspace's id is `<user>/<name>`, and its services are reached through the per-fragment context.
- The build is planned as one spec on the root, broken into tickets: the app runtime DO and the
  resolver; per-fragment contexts and lazy stand-ins; `serveFragment` with every server half moved
  to it; host routing on CellB, workerd and Cloudflare; identity and access; client attach.
- Every fragment's server half changes once, to the helper of point 2.
- Open, for later decisions: the form of fragment URLs, `.well-known` discovery and peer exposure
  under an app runtime; agents as clients of an app runtime (beyond delegated tokens); whether a
  client's WebSocket survives the app runtime's sleep, several
  tabs or devices on one active app runtime, data shared across a user's app runtimes beyond the
  profile, upgrading a fragment that several active app runtimes use, the cost of many sleeping
  app runtimes per host, and a browser-only CellB that holds the app runtime and its instances in
  the tab (map #715, "Not yet specified").

## Amendment, 2026-12-16: access in the porcelain

Point 6 is refined by [access-in-the-porcelain](2026-12-16-access-in-the-porcelain.md) (#704):
path rules live in the runtime configuration (rules for the whole runtime, and `rules` on each
project declaration), not in `.project/access.json`; the envelope is
`{ appRuntime, principal, teams, role }`; a hidden path answers 404. User-name tokens signed by the
host's key are interim until public-key principals land (statewalker-platform#242).

## Amendment, 2026-12-17: runtime URLs, discovery and peers

The open question of point 7 is decided by
[runtime-urls-discovery-and-peers](2026-12-17-runtime-urls-discovery-and-peers.md) (#834): one prefix
`/runtimes/<user>/<name>/` for everything an app runtime offers (api, content, attach, ws, mcp, HTTP
commands, the forwarded fetch, `.well-known/openapi.json`), `/.well-known/host.json` per host, and a
runtime exposed to peers as a whole under `/peers/<peerId>/runtimes/…` through a `system.peers`
fragment.

## Amendment, 2026-12-17: projects, natures, builders and history

Amended by [projects-natures-builders-and-history](2026-12-17-projects-natures-builders-and-history.md) (#706): project settings are the `settings` of `.project/manifest.json`, not `.project/settings.json`; `.project/` holds only configuration a person writes, never derived state or access.

## Amendment, 2026-12-19: keyed fragment instances

Point 2 is extended by [keyed-fragment-instances](2026-12-19-keyed-fragment-instances.md) (#793): a
fragment may also reach instances of itself named `<app runtime>/<fragment id>:<key>`, from its
runtime half and its own instances only, kept in a key registry of its main instance that removal,
export, import and move walk.

## Amendment, 2026-12-20: fragment code loaded at run time

Amended by [generic-fragment-do-and-run-time-loaded-code](2026-12-20-generic-fragment-do-and-run-time-loaded-code.md): point 2's "facets and the Worker Loader are not used for now" and point 8's exclusion of them are lifted; point 9's "one deployed Worker per fragment" on Cloudflare becomes one Worker per host. Fragment instances keep their names; their code is loaded at run time.
