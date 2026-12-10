# What did the Workspace / Project / Resource API do, and what of it can be restored?

Research for [statewalker-root#701](https://github.com/statewalker/statewalker-root/issues/701),
on the map [#699](https://github.com/statewalker/statewalker-root/issues/699), 2026-12-10.
Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Sources

- **statewalker-platform** (formerly statewalker-kernel) at `068e0a5` (2026-12-09), full history:
  `packages/workspace.core`, `packages/workspace.browser`, `packages-attic/workspace-vcs.core`,
  `packages-attic/explorer.core`, `packages-attic/webapp.core`, and the packages that still import
  `workspace.core` (`platform.core`, `platform.browser`, `render.core`, `shell.core`, `mime.core`,
  `settings.core`). Paths below are relative to that repository unless stated.
- **statewalker-shell-react** at `891f6cc`, full history (the workbench monorepo where the
  workspace packages were written, April to October 2026, before `1b7f9c0` moved the headless
  packages to statewalker-kernel).
- **sandclaw** at `4688d01` (`packages/wiki.core`, the main consumer); statewalker-ai,
  statewalker-sandbox and statewalker-knowledge at their heads (none imports the workspace packages
  any more).
- **Decisions:** the platform ADRs in [`../adr/`](../adr/), the spec
  [statewalker-root#215](https://github.com/statewalker/statewalker-root/issues/215), the
  issues #118, #210, #244, #245, #622, and the archived handoff
  [`2026-12-03.215-…`](../handoffs.archive/2026-12-03.215-spec-empty-fragment-platform-kernel-core.md).

## Answer

The workspace API was a **service locator and a file model in one object**. `Workspace`, `Project`
and `Resource` were class-keyed adapter hosts over one `FilesApi`; a single level-aware registry
let any package attach behaviour to every workspace, project or resource without the core knowing
it. Natures, `ProjectBuilder`, `ProjectWatcher`, `Settings`/`Secrets` and the `files:*` commands
were all adapters or command handlers on that model. The wiki (sandclaw), the web-app nature and
git (`workspace-vcs.core`) were built on it.

It was **never dropped by a decision; it was bypassed.** The fragment platform (spec #215, ADRs of
2026-11-18 and 2026-11-20) built a new kernel from scratch on `shared-slots` and moved commands,
settings, secrets and the profile into `system.*` core fragments, and the spec sent
"`workspace-vcs.core`, `workspace.*`, `explorer.*`, `mime.*` and `webapp.*`" out "for integration
fragments" (#215, Implementation Decisions). The files prototype then wrote its own composite
`FilesApi` with a mount table (`files.core`). No ADR weighs the workspace model and rejects it.

**What can be restored as-is:** the adapter host (`Adaptable` + `AdaptersRegistry`), the resource
adapter chain with dependency-tracked references, `ProjectBuilder` (already a thin layer over
`webrun-builder`), `ProjectWatcher`, the `Nature` bundle, and `workspace-vcs.core` almost
unchanged. **What needs reshaping:** the workspace's file system (one `FilesApi` → the composite,
mount-aware and identity-filtered one), settings and secrets (become views onto `system.settings` /
`system.profile`, not files under `.settings/`), the `files:*` commands (keyed by `file://` URI,
over mounts, declared as fragment commands), the workspace as the holder of `Commands`/`Slots`
(the kernel owns those now), per-project nature membership (today a nature applies to every
project), and change events (polling only).

## 1. Timeline

| Date | Commit | What happened |
|---|---|---|
| 2026-04-23 | shell-react `1e9ce05` | `workspace.{api,core}` Phase 1: a `Workspace` with `files`, `systemFiles`, `secrets`, `label`; `buildWorkspaceViews` splits the root into a main view that **hides** the system folder and a system view re-rooted at it; `workspace:open` / `workspace:change`. Motive: "Every other fragment will consume workspace adapters from here instead of deriving `.settings/` paths themselves." |
| 2026-04-24 | `9d58359` | Rewritten to "the adapter-registry design": class-keyed abstract tokens `SystemFiles` / `Secrets` / `Settings`, lazy instantiation, cycle detection, explicit `open`/`close` lifecycle; ctx-level surface collapses to `getWorkspace`. |
| 2026-05-02 | `ea55eda` | `close()` no longer tears adapters down: stale `Intents`/`Dialogs` instances left "buttons silently doing nothing" after a workspace change. Adapters are stable for the workspace's lifetime. |
| 2026-05-10 | `ee845ca` | `workspace-core` (the menu half) retired with the legacy `workbench-*` packages; the api half stays. |
| 2026-06-12 | `319dc82` | **The class-keyed project/resource model** (OpenSpec change `workspace-project-resource-model`): `Adaptable`, level-aware `AdaptersRegistry`, `Project`, `Resource`, LRU caches, `newReference`, `ContentRead/Write`, `Text`, `Json` adapters. "The workspace absorbs the repository role." |
| 2026-06-12 | `422d960` | `ProjectBuilder` ported from `resources-workspace` (signal-driven over `shared-dataflow`), `BuilderProvider` "nature" + `applyNature`. |
| 2026-06-13 | `0d9c751`, `692d7c5` | The seven `files:*` commands move into the workspace (`WorkspaceFilesManager`), booted by a host-neutral `files-fragment` root "so non-browser hosts get the same command surface". |
| 2026-07-30 | `6df6ef2` | `ProjectWatcher` (polling) added for `WebAppNature`. |
| 2026-07-31 – 08-01 | `127730d` … `57bf758` | `workspace-vcs.core`: TDD build (T2–T12) then hardening (F1–F24, G1–G15): file-backed `.git`, remotes, push/fetch, credentials in `Secrets`. |
| 2026-08-02 | `5f97240` | **Unified `Nature`** (`adapters()` + `builders()`, `applyNature(workspace, nature)`); the wiki expressed as `wikiNature`. |
| 2026-08-03 | `e82c230` | `ProjectBuilder` becomes "a thin `BuildEngine<Project>` adapter" over `@statewalker/webrun-builder`. |
| 2026-10-03 | shell-react `1b7f9c0` | 17 headless packages (the workspace ones among them) move with history to statewalker-kernel. |
| 2026-11-13 | `c3599dc`, `0264776`, `843fc1b` | webrun-builder 0.3 (builders over collections); `reopen()`; `steps()` async generator. Last feature work on `workspace.core`. |
| 2026-11-23 | `c18ad38` (#42) | `kernel.core` written from scratch: manifests, lifecycle as `shared-slots` membership. It depends on `shared-slots`, JSON Schema, `jsonc-parser`, `semver`; nothing from the workspace (`packages/kernel.core/package.json:46-51`). |
| 2026-11-29 | `3216567` (#88) | Packages "the platform does not use" go to `packages-attic/`: `explorer.core`, `workspace-vcs.core`, `webapp.*`, `backbone.*`, `platform.node`. `workspace.*` stays in `packages/` only because the six core views still depend on it. |
| 2026-12-08 | `52f4f00` (#158) | `files.core` added as the files fragment's pure parts, written for its first publication (not on npm yet, 2026-12-10); it "supersedes `@statewalker/mime.core` … and `@statewalker/explorer.core`" (`packages/files.core/README.md:24`). |

## 2. The adapter model

**Hosts.** `Workspace`, `Project` and `Resource` all extend `Adaptable`, itself a `BaseClass`
(observable `onUpdate`) (`packages/workspace.core/src/public/types/adaptable.ts:37`). A `Project`
is a top-level directory holding its root `Resource` (`types/project.ts:15-51`); a `Resource` is
any path with a `mimeType` guessed from its name (`types/resource.ts`). The workspace caches
resources (LRU, 1000) and projects (LRU, 256) as promises (`types/workspace.ts:51-52`), resolves
them with `getResource(path, create)` / `getProject(name, create)` and lists projects as top-level
directories (`:147`, `:168`, `:185`).

**Keys.** An adapter is keyed by its class: abstract classes are allowed as tokens
(`AdapterCtor<T> = abstract new (...) => T`, `types/adapters-registry.ts`).

**Registration**, three ways:

1. Handle-local: `host.setAdapter(Token, ImplClass | (host) => instance | null)`; replacing an
   instance calls its optional `close()` (`adaptable.ts:47-61`). `initWorkspace` uses this for
   `SystemFiles`, `Secrets`, `Settings` (`public/init-workspace.ts:23-25`).
2. Level-scoped, shared: `workspace.adaptersRegistry.register(level, Token, impl)` with `level` in
   `"workspace" | "project" | "resource"`; returns an unregister function
   (`adapters-registry.ts:38`). Every handle of that level resolves through it. A factory may
   return `null` for "not applicable": sandclaw's `ContentAdapter` exists only on resources with
   an extractor for their type (`sandclaw/packages/wiki.core/src/content/content-adapter.ts:66-75`).
3. Self-hosting: a concrete class used as its own token is constructed with the handle
   (`new X(host)`); `ResourceAdapter` and `ProjectAdapter` bases exist for this
   (`public/adapters/resource-adapter.ts`, `project-adapter.ts`). `ProjectBuilder`,
   `ProjectWatcher`, `TextAdapter`, `JsonAdapter` need no registration.

**Lookup.** `getAdapter(T)`: instance cache → handle-local registration → registry factory for the
host's level → self-host if `T` is a concrete class → `null`; `requireAdapter` throws
`No adapter registered for X` (`adaptable.ts:63-94`). Cycles throw (`:76`). Instances are cached
strongly per handle; derived values inside adapters are weak, dependency-tracked `Reference`s
(`TextAdapter.textRef` → `JsonAdapter.jsonRef`, `public/adapters/text-adapter.ts`,
`json-adapter.ts`), so large contents can be freed while subscribers keep a stable adapter
(README, "One workspace, three levels of adapter hosts").

**The workspace as service locator.** The same registry held the shell's services: `Commands`
(the bus, auto-instantiated per workspace; `packages/platform.core/src/adapters.ts:1-32`),
`Slots`, `SpecStore`, `DockHost`, `LayoutStore` (`shell.core`, `render.core`, `mime.core`), and in
sandclaw `AiConfig`, `ActiveModel`, `AgentRuntimeAdapter`. `getWorkspace(ctx)` was how every
fragment `init(ctx)` reached them (`types/workspace.ts:9`).

**Limits recorded by the package itself:** an evicted project comes back as a new `Project` with
new adapter instances, so stateful adapters must keep state on disk (README "Internals"); two
handles on one folder can coexist, which is why `workspace-vcs.core` re-reads `.git/index` on
every `add`/`commit`/`status` (`packages-attic/workspace-vcs.core/README.md:105`). There is no
notion of a user: every adapter sees the whole `FilesApi` **(inference** from the code: no
identity parameter anywhere in `workspace.core`).

## 3. Natures

A `Nature` is `{ adapters(): NatureAdapter[]; builders(): RegisteredBuilder[] }`
(`public/builders/nature.ts:24-27`). `applyNature(workspace,
nature)` registers every adapter on the shared registry and a project-level `NatureBuilders`
provider; `applyNature(project, provider)` attaches the builders to that project's
`ProjectBuilder` (`nature.ts:46-77`).

Three natures existed, each with the same shape: a façade `ProjectAdapter`, an `exists()` check,
and an optional `.project/nature.<id>.json`:

| Nature | Where | Membership test | Config file |
|---|---|---|---|
| `WikiNature` | sandclaw `packages/wiki.core/src/runtime/register-wiki.ts:117-143` | per-project, driven by `wireWikiProject` | `.project/nature.wiki.json` (`wiki-nature.ts:79`) |
| `WebAppNature` | `packages-attic/webapp.core/src/web-app-nature.ts:52-56` | convention detection, overridable | `.project/nature.webapp.json` (`web-app-config.ts:20`) |
| `VcsNature` | `packages-attic/workspace-vcs.core/src/runtime/vcs-nature.ts:168`, `registerVcs` `:638-646` | `.git/HEAD` exists | `.project/nature.vcs.json` |

A nature is registered **workspace-wide**: its adapters resolve on every project, and the façade
decides with `exists()` whether the project really has it. There is no list of a project's natures
and no way to add or remove one per project **(inference** from `nature.ts` and the three
façades).

## 4. Builders and the watcher

**`ProjectBuilder`** (`public/builders/project-builder.ts:99`) is a self-hosted project adapter
over `@statewalker/webrun-builder`. Each `run()` mirrors the project's files into the `sources`
collection (`.projectignore` and dot-folders skipped), then runs the registered builders to
convergence. State persists in `.project/state/build` (`:88`, `:167`), so a new session continues
incrementally. It remembers each builder's `version` and re-queues a builder that is new, changed or
was absent while sources changed; `restartFrom(id)`, `status`, dead letters, `get`/`list`,
`configureScanBatch`, `configureEngine` (concurrency), `reopen()` for writers taking turns
(`:333`), and `steps()` as an async generator so a UI can pause between batches (`:209`). A
`RegisteredBuilder` is a `BuilderDef` whose `run`/`dispose` also receive the `Project`
(`public/builders/types.ts:9-18`). The wiki runs eleven builders on it (content, summarize, meta,
tables, embedder, topics, reorganize, cleanup, prune, orphan sweep, search;
`register-wiki.ts:174-196`).

**`ProjectWatcher`** (`public/builders/project-watcher.ts:48`) polls the project's files
(default 30 s, `:23`), diffs mtimes and emits `{ changed, removed }` to glob-scoped subscribers.
It knows no nature; `WebAppNature.startHotRefresh()` subscribes its source folders and rebuilds
(`web-app-nature.ts:140-146`). It is the only change signal in the model: resources do not
notify, and adapters are invalidated only by their own writes (`TextAdapter.setText` resets
`textRef`) **(inference** from `text-adapter.ts` and the absence of any other invalidation path).

**Why it was not carried into the platform:** the platform's builds are fragment-level (the
`fragment-build` tool, the ADR of 2026-11-18, decision 2), and project builders belonged to "the
builders" integration fragment of #210, which is not built. Nothing in the platform replaced
`ProjectBuilder`; it was left to integration fragments.

## 5. Settings and secrets

`Settings` and `Secrets` were abstract workspace tokens with `get/set/delete/list/onUpdate`;
`Secrets` added optional `isLocked/lock/unlock` "so an encrypted impl can drop in later"
(`types/secrets.ts`, `types/settings.ts`; commit `1e9ce05`). The defaults
(`FilesBacked*`) store **one JSON file per key** under `.settings/secrets/` and
`.settings/settings/` in the opened folder, via a `SystemFiles` adapter re-rooted at `.settings`
(`internal/secrets-files.impl.ts:14` — `isLocked = false`, never encrypted;
`internal/system-files.impl.ts`). Keys are free strings shared by all packages: the VCS nature
stores remote credentials as `vcs.remote.<project path>.<remote>` (`workspace-vcs.core/README.md:93`).
The hidden-system-folder view of April (`1e9ce05`) did not survive: `WorkspaceConfig` still
documents `systemDir` as "hidden from the main files view" (`types/config.ts:7`), but nothing
hides it and `initWorkspace` ignores the config (README "What breaks", last paragraph).

**Replaced, deliberately**, by the kernel ADR (2026-11-20) decisions 3 and 5 and spec #215 user
stories 30–34: settings values live in `system.profile`'s store per fragment, with schemas declared
statically on `system.settings`' `settings` point; secrets live in an encrypted vault (AES-GCM,
PBKDF2 + passkeys) in `system.profile`, declared per fragment on its `secrets` point, namespaced by
fragment id, and server halves get them as env bindings (`fragments/system.profile/README.md`,
`fragments/system.settings/README.md`). Clear-text secrets inside the user's folder contradict
story 31 ("keys are never stored in clear").

## 6. The VCS adapters (`workspace-vcs.core`)

Git as an opt-in project nature (`packages-attic/workspace-vcs.core/README.md`): a real `.git`
inside each project folder written with `vcs-store-files`, readable by native git; branch always
`main`; `.project` excluded on every open; manual commits only (no builders); HTTP(S) remotes in
`.git/config`, credentials in `Secrets`; push/fetch over smart HTTP with an injected `fetch`. It
also implements the `@statewalker/vcs-workspace` contract (`createGitRepository`,
`createHttpGitRemote`, `createDuplexGitRemote`, ref store, history), so the same project can sync
over a duplex (peer) channel. Registration is `registerVcs(workspace, deps)` → two project-level
factories, `VcsConfiguration` and `VcsNature` (`vcs-nature.ts:638-646`); access is
`vcsNatureOf(project)`. It has a large hardening record (commits `db08c66` … `57bf758`, including
config injection, symlink/exec refusal, credential redaction) and "190 tests, no consumer"
([unified-do-platform](unified-do-platform.md) l. 198).

**Fate:** ADR [platform-project-and-fragment-repositories](../adr/2026-11-19-platform-project-and-fragment-repositories.md)
decision 1: "`workspace-vcs.core` moves out to the VCS fragment"; moved to `packages-attic/` by
`3216567`. The VCS fragment does not exist yet (#210 open).

## 7. The `files:*` commands and the explorer

`workspace.core` declared seven async commands, `files:load-directory`, `load-file`,
`write-file`, `move-file`, `delete-file`, `mkdir`, `rename`, taking workspace-relative paths and
handled by `WorkspaceFilesManager` against `workspace.files`
(`public/files-commands.ts:34-89`; `internal/workspace-files.manager.ts:32-70`), plus
`workspace:change` (close → `initWorkspace` → open; `internal/change-workspace.handler.ts`) and
`platform:pick-directory`, declared here to avoid a dependency cycle (README). `workspace.browser`
added `workspace:reconnect` / `workspace:disconnect`, the IndexedDB-persisted directory handle,
permission re-requests and a `WorkspaceShellAdapter` state (`loading | unsupported | empty |
needs-permission | ready`, `workspace.browser/src/internal/workspace-shell-adapter.ts:16-20`).
Consumers were the shell-react mime viewers (`mime.view.{image,markdown,pdf,video}`) and sandclaw's
`wiki.view.react` (`site-data.ts`). `explorer.core` handled `files:open` by probing
`workspace.files` and routing to a panel or to `files:visualize` (`packages-attic/explorer.core/src/public/init.ts:29-74`).

**Fate:** the files prototype (`apps/files`) never used them. It has its own 29 commands under
`org.statewalker.fragment-files/*` (`apps/files/fragments/files/fragment.client.jsonc`), keyed by
`file:///<mount>/<path>` URIs over a composite `FilesApi` of mounts
(`apps/files/fragments/files/client/files.ts:1-6`, `packages/files.core/README.md`).
`explorer.core` and `mime.core` are superseded by `files.core` (ADR 2026-11-19, amendment of
2026-12-08; #622).

## 8. Where the model is today

- `workspace.core` and `workspace.browser` are still in `packages/` and still released. Their
  importers are the old shell packages (`platform.core`, `platform.browser`'s default
  `initPlatformWeb`, `render.core`, `shell.core`, `mime.core`, `settings.core`), which use the
  workspace only as the holder of `Commands`, `Slots`, `SpecStore`, `DockHost`, `LayoutStore`,
  `Settings`. The running apps boot through `app-shell.browser`, which takes only
  `createBrowserHostServices` from `platform.browser` (`packages/app-shell.browser/src/boot.ts:39`,
  `:788`), and that function imports nothing from the workspace
  (`packages/platform.browser/src/host-services.browser.ts`). `kernel.core`, `client.core`,
  `files.core` and the `system.*` fragments do not import it (consistent with #699's check).
- Outside the platform: sandclaw's `wiki.core`, `wiki.view.react`, `file-panels.core`,
  `app-shell` and the chat-mini, wiki-viewer and peershare apps depend on `workspace.core`;
  statewalker-ai's `ai-config.core` / `ai-local-models.core` are unreleased and pinned to
  `workspace.core` ^0.8.0 (handoff 2026-12-03, l. 21-23). statewalker-sandbox and
  statewalker-knowledge no longer reference it.

## 9. Why it was bypassed, by piece

| Piece | Replaced by / reason | Source |
|---|---|---|
| Workspace as service locator (`Commands`, `Slots`, ctx) | the kernel owns the `shared-slots`/`shared-commands` substrate; fragments get the client API (`client.core`) | ADR kernel-and-core-fragments decision 1; ADR fragment-manifest decision 5 |
| Fragment boot (`init(ctx)` + `getWorkspace`) | static manifests and the lifecycle engine; "`init(ctx)` code shrinks to registering handlers" | ADR fragment-manifest, Consequences |
| `Settings` | `system.settings` (schemas) + `system.profile` (values per fragment) | ADR kernel decision 3; #215 stories 10, 30 |
| `Secrets` | encrypted vault in `system.profile`, per-fragment `secrets` point | ADR kernel decision 5; #215 stories 31–34 |
| `Workspace.files` (one picked folder) | composite `FilesApi` with a mount table in the files fragment | `files.core`; ADR 2026-11-19 amendment |
| `files:*`, `explorer.core`, `mime.core` | `org.statewalker.fragment-files/*` commands, `files.core` | #622; ADR 2026-11-19 decision 4 amendment |
| `Project`, natures, `ProjectBuilder`, `ProjectWatcher` | nothing; deferred to integration fragments ("builders", "VCS") | #215 ("leave for integration fragments"); #210 open |
| `workspace-vcs.core` | the future VCS fragment | ADR 2026-11-19 decision 1 |
| `webapp.*` | not core; to fragment repositories | ADR kernel decision 4 |

The pattern **(inference)**: the platform was specified top-down from fragments, aspects and
hosts; the workspace's file-and-project half had no owner among the twelve core fragments, so it
fell to integration fragments that were never written, while its service-locator half was
genuinely superseded by the kernel.

## 10. What can be restored as-is, what needs reshaping

Against the porcelain described in #699's Notes (Workspace: projects, resources, settings, vaults,
access rights, commands, l10n; Project: natures, builders, indexes, history; Resource: typed views
through adapters; everything identity-aware).

**Restore as-is (or with renames only):**

1. **`Adaptable` + `AdaptersRegistry`**: class-keyed tokens, three levels, handle-local override,
   self-hosting, `null` = not applicable, cycle detection, strong instances / weak values. It is
   exactly the "typed views through adapters" mechanism #705 asks for; `ContentAdapter`'s
   per-type factory already shows "a resource only has this view if its type allows it".
2. **`newReference`** and the `Text` → `Json` adapter chain, as the pattern for derived views
   (TS as AST, PNG as metadata JSON).
3. **`ProjectBuilder`**: already a thin layer over `webrun-builder`, with persistence, versions,
   batching, `steps()`; the wiki proves it at scale. Same for `RegisteredBuilder` /
   `BuilderProvider`.
4. **`Nature`** as a bundle of adapters + builders, and `applyNature`.
5. **`workspace-vcs.core`** as the Project's "history" adapter, with its tests; it only needs the
   project's `FilesApi` and a credentials store.
6. **`ProjectWatcher`'s subscription API** (glob scopes, `{ changed, removed }`), whatever drives it.

**Reshape:**

1. **The file system.** `Workspace.files` must become the composite, mount-aware `FilesApi` of
   `files.core` (URIs `file:///<mount>/<path>`), filtered by the current user's grants before any
   adapter sees it. Projects can no longer be "top-level directories of one folder": they need a
   declared root (a mount and a path), and `Resource.path` becomes a URI.
2. **Settings and secrets.** Keep the workspace-level `Settings` / `Secrets` tokens as the porcelain
   names, but back them with `system.settings` / `system.profile` (per-fragment namespaces,
   schemas, the vault, lock/unlock). Drop the `.settings/` JSON files and free-string keys; the VCS
   credential keys need a fragment namespace.
3. **Commands, slots, l10n.** The workspace should expose the kernel's services (as #699 asks: "the
   workspace manages commands, l10n"), not own a second `Commands` bus: two buses mean commands
   reaching no handler (handoff 2026-12-03, l. 17-19). Decide in #703.
4. **`files:*` commands.** Re-key on URIs over mounts and declare them as fragment commands
   (exposable to agents), or let the files fragment's commands become the porcelain's resource
   operations. The seven old ids have users only outside the platform.
5. **Nature membership.** Add a per-project record of natures (the `.project/nature.<id>.json`
   convention is a start) instead of workspace-wide registration plus `exists()`.
6. **Change events.** Replace polling with mount-level change notifications feeding resource
   invalidation and the view-object doctrine of the shared-views ADRs (#699, "Not yet specified").
7. **Identity.** Nothing in the old model knows the user; the porcelain needs the identity of
   `system.security` at the `Workspace` and an access check at every `getResource`/listing.
8. **Lifecycle.** `open`/`close` around one picked folder, `workspace:change`, and
   `workspace.browser`'s handle persistence become mount-level concerns of the files fragment;
   adapter registration should follow fragment enable/disable (registry `register` already returns
   a disposer).
