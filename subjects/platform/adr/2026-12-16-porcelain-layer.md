# The porcelain layer: Workspace, Project and Resource in `core.kernel`

**Status**: accepted, 2026-12-16; amended by [resource-views](2026-12-16-resource-views.md) (decision 5: the view contract, names, chains, caching and editors that pick views; decision 7: `provide()` gains `cache` and `needs`, and `provideView`; decision 8: `requires` may name a view token). Decided by the human in the grilling of
[statewalker-root#703](https://github.com/statewalker/statewalker-root/issues/703), part of the map
[#699](https://github.com/statewalker/statewalker-root/issues/699). Rounds 1–3 (2026-12-10) and
rounds 4–5 (2026-12-16) are recorded on the ticket. Following
[prototype-is-the-platform](2026-12-14-prototype-is-the-platform.md), rounds 4–5 take the
prototype (`apps/platform-model` and `packages/core.*` in statewalker-platform) as the answer and
record what it does; where it disagrees with an earlier answer, the earlier answer is amended. The
research behind it: [porcelain-runtime-consolidation](../research/porcelain-runtime-consolidation.md)
(D1–D7) and [porcelain-walkthrough](../research/porcelain-walkthrough.md).

## Context

Fragments and views need one programming surface for "where am I and what can I do with this
thing": the user's workspace, its projects and the resources in them, with typed representations
(adapters) that fragments contribute. Before the prototype there were two candidate designs: the
`workspace.core` package (class keys, a FilesApi on the workspace, natures and builders) and the
research's proposals (D1–D7: an `init(ctx)` fragment format, extension points per level, lazy
activation, a host context above the workspace). The prototype built a third, working one. This ADR
records it as the decision.

## Decision

**Where it lives.**
1. The porcelain is the library **`core.kernel`**: `Workspace`, `Project`, `Resource`,
   `ResourceView`, the adapter registry, the typed tokens and the fragment format. There is no
   `system.workspace` fragment: the app runtime builds its Workspace. (Q16; drops Q14's package.)
2. `core.kernel` **replaces `workspace.core`**; it is not a 0.10 line of it. Files are an adapter
   (`FileContent`, `ProjectFiles`), not a FilesApi on the workspace; natures, builders, watchers and
   VCS are not carried over. `workspace.core`, `kernel-legacy.core` and `client.core` get no new
   features and retire through #760 once the old apps move (#763). (Q9.)

**The model.**
3. **Three levels**, resource → project → workspace, one Workspace per app runtime; lookups walk up.
   There is no host level: what the app runtime itself provides (settings, the vault, views, page
   files) sits at the workspace, with the source "runtime". (D4.)
4. **Projects are declared by the app runtime's configuration**: `ProjectDeclaration { name,
   title?, mountPoint?, ...options }`. `name` is the permanent identity under which storage,
   settings and fragment data are kept; `mountPoint` maps the project to
   `resource://<mountPoint>/…`; fragments read their own options from it. There is no `.project/`
   record. Natures are left to #706, as options of the declaration until then. (Q7.)
5. **Addresses**: `workspace://<user>/<name>`, `project://<name>`,
   `resource://<mountPoint>/<path>`. A **resource view** is an address with parameters,
   `resource+<view>://…?params`, opened through `resource.view(name, params)`, the provider of that
   view picked by priority; a view is not a level and there are no view adapters. (Q8, Q12, D1.)

**Adapters and fragments.**
6. **One adapter mechanism**, the kernel's registry: typed string tokens (`adapterToken`,
   `commandToken`, `viewToken`), a synchronous lookup that walks up to the parent, providers with a
   level, a MIME or extension condition and a priority, whose `create` may decline. Class keys are
   retired. It does not build on `shared-adapters`. (D2.)
7. **Fragments contribute with `provide(token, { level, mime, extensions, priority, view, create
   })`** inside their `contributes`. There are no extension points per level; matching is by level,
   then MIME or extension, then priority. (Q6.)
8. **The fragment format is `defineFragment({ id, settings, requires, server, contributes, client
   })`**: removal through the registry's source (`removeSource`), order from `requires`, a client
   half as `{ source, components }` with `activate(renderer)`. There is no `init(ctx) → cleanup`.
   (D3 dropped.)
9. **Contributions are eager, instances lazy**: the app runtime contributes every fragment when it
   assembles; a fragment's instance (its Durable Object) wakes on its first `f.server` call. (D7
   dropped.)
10. **Adapters run in-process**, in the app runtime. A fragment's server half is reached only
    through `f.server.<method>` RPC, never as a remote adapter; commands are the surface for
    clients, MCP and agents. (D5.) A server half that speaks HTTP is reached by a forwarded fetch
    under the app runtime, `/runtimes/<user>/<name>/fragments/<id>/<path>` (#813).

**Services and access.**
11. **The workspace's services replace the `system.*` core fragments**: settings and the vault are
    adapters the app runtime provides; l10n is the ordinary fragment `system.l10n`; commands run
    with `CommandScope { workspace, runtime, caller }`; appearance is a `theme` setting with a
    command in `system.workbench`. `client.core`'s hard-wired core fragments go. (Q3, Q10, D6.)
12. **Scopes**: settings have three, user, workspace and project, the narrower winning; the vault is
    workspace-only; commands, l10n and appearance are workspace-only. Tasks are not part of the
    porcelain until a ticket builds them into the prototype. (Q15.)
13. **Identity stays off the handles.** The caller travels in `CommandScope` (`withCaller`); the
    app runtime's authorizer (`core.access`) enforces access on commands and view actions, from each
    command token's `access` and `expose`, on the side that holds the data. The porcelain runs in
    client halves, server halves and agents alike. The rights model is #704's. (Q4.)
14. **The porcelain is mandatory** for views and fragments; only storage sits below it. Fragments
    and apps import `core.*` and their own packages, never `workspace.core`, `kernel-legacy.core` or
    `client.core`; CI enforces it once those packages are retired. (Q5.)

## Consequences

- Earlier ADRs are amended where this changes them:
  [fragment-manifest-and-extension-points](2026-11-18-fragment-manifest-and-extension-points.md)
  (extension points → `provide()` contributions),
  [kernel-and-core-fragments](2026-11-20-kernel-and-core-fragments.md) (core fragments → runtime
  adapters and ordinary `system.*` fragments) and
  [fragment-lifecycle](2026-11-20-fragment-lifecycle.md) (`defineFragment`, eager contributions,
  lazy instances).
- #704 (identity and rights), #705 (typed views), #706 (natures, builders, indexes) and #712
  (package names) continue from this; #712 records `core.kernel` as the porcelain's package.
- Gap tickets: the CI import rule (decision 14, statewalker/statewalker-platform#234) and a tasks service (decision 12, statewalker/statewalker-platform#235).

## Amendment, 2026-12-16: resource views

Decided by the human on [#705](https://github.com/statewalker/statewalker-root/issues/705) (round
1), recorded in [resource-views](2026-12-16-resource-views.md). It amends decisions 5, 7 and 8. Decision 5 stands: a view is an
address with parameters, and there are no view adapters. The view itself is now specified:
- **Contract:** found synchronously, opened asynchronously with `open(params, context)`, returning
  a cloneable `Rendition`, with no streams.
- **Names:** well-known view names are bare; any other view is `<fragment id>.<name>`.
- **Chains:** views build on other views only through the view context, and a cycle is an error.
- **Caching:** opt-in (`cache: true`), keyed by (provider, view, params, resource version, registry
  revision).
- **Contributions** (decisions 7 and 8): `provide()` gains `cache` and `needs`, and a `provideView`
  helper is added; a fragment's `requires` may name a view token.
- **Editors:** they declare the views they need, and a view URI opens read-only in the workbench.

## Amendment, 2026-12-17: projects, natures, builders and history

Amended by [projects-natures-builders-and-history](2026-12-17-projects-natures-builders-and-history.md) (#706). Decision 2: natures, builders, search and history return, as fragments: natures detected through the registry, builders on webrun-builder, a search fragment and a `git` fragment. Decision 4: a project is a folder with `.project/manifest.json` in the one composite file system; declared projects stay for storages that cannot hold `.project/`, and the declaration wins. Decision 12: the project scope of settings is the manifest's `settings`.

## Amendment, 2026-12-22: the porcelain's package is `core.sdk`

By [package-names-and-boundaries](2026-12-22-package-names-and-boundaries.md) (#952): `core.kernel` is `core.sdk`. The porcelain itself is unchanged.
