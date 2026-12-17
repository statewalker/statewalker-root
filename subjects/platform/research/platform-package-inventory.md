# Which statewalker-platform packages does apps/platform-model replace, and how does it split?

Research for `statewalker/statewalker-root#758`. Read on 2026-12-14 at statewalker-platform `66c5ca0`.

Decisions it feeds: #712 (package names and repositories), #760 (retirements), #756 (fragment ids).
The rule it applies: ADR [prototype-is-the-platform](../adr/2026-12-14-prototype-is-the-platform.md)
and its amendment ("land it as it is, then split module by module"); names per the root
`CLAUDE.md` "Package names" and the proposal
[platform-naming-and-layout](../adr/2026-12-10-platform-naming-and-layout.md). Statements marked
**(inference)** are this note's reasoning, not something read in code or on GitHub.

## Short answer

- **`apps/platform-model` uses no package of its own repository.** Its `package.json` has only
  `devDependencies`, and every `@statewalker/*` one comes from another repository: `cellb`,
  `db-sqlite-do`, `httpeers-access`, `httpeers-bridge`, `httpeers-core`, `shared-baseclass`,
  `webrun-biscuit`, and the `webrun-files*` family (`apps/platform-model/package.json`). A grep of
  every import under `src/`, `fragments/`, `apps/`, `web/`, `scripts/` and `test/` finds no other
  `@statewalker/*` name. (The tests also import `@statewalker/webrun-files-mem`, which is not
  declared and resolves only as a transitive install: `test/mounts.test.ts:6`,
  `test/user-mounts.test.ts:6`.)
- So no statewalker-platform package is **used**. Of the 46 packages: 16 are **replaced** by a
  prototype module (most of the kernel family, the files family, `workspace.core`), 8 **overlap
  partly**, 2 have **no counterpart** in the prototype (tasks and host jobs), and 20 are **unused
  by both** (the 0.9 line, its React views, the private `host-cloudflare.core` and the whole attic).
- One package the prototype should adopt rather than retire: `ui.view.shadcn` (the prototype keeps
  its own shadcn copies in `web/ui/`) **(inference)**.
- The split runs bottom-up in about ten pull requests. Two steps come first. The first breaks the
  type cycles between `src/model`, `src/views`, `src/a2ui` and `src/storage`. The second decides
  how an npm app outside the pnpm workspace consumes workspace packages. `shared-views` goes
  upstream before the views step; the small-file fast path (T10) blocks nothing.

## How the evidence was gathered

- **Packages:** every `package.json` under `packages/`, `packages-react/`, `fragments/`,
  `packages-attic/`; `npm view <name> version deprecated` for the published state (none is
  deprecated).
- **In-repo dependants:** two passes, which agree. The first reads `dependencies`,
  `devDependencies` and `peerDependencies` of every package and app. The second greps the imports
  (`from "@statewalker/<name>"`, `import("…")`) in `*.ts`, `*.tsx`, `*.js`, `*.mjs` and `*.jsonc`,
  outside `node_modules/` and `dist/`, and leaves out the package's own folder.
- **Users in other projects:** GitHub code search `"@statewalker/<name>" org:statewalker
  filename:package.json` for the 17 public packages, without `filename:` for the attic and a few
  private ones, and `org:sandclaw-ai` for six. The local clones (`cellb.dev`, `httpeers`,
  `statewalker-fsm`, `webrun-vcs`, `repos/statewalker-ci`) hold no reference; a clone of the old
  `statewalker/sandclaw` (`repos/sandclaw`, 01a2196) was checked after review and its consumers
  are added below. Code search indexes
  default branches of repositories this session can see. The private `statewalker-sites` and the
  old `statewalker/sandclaw` were not searchable (HTTP 403). For sandclaw the counts of
  [platform-package-naming](platform-package-naming.md) §1 (2026-12-10) are cited, not re-checked.
- **Verdicts:** the prototype's own "Replaces"/"Sources"/"COPIED from" comments, and
  `apps/platform-model/NOTES.md` ("Size" table and §1–§4, §10, §13, §14). Each verdict cites its
  evidence.

## 1. Inventory

Verdicts:
- **replaced:** a prototype module holds the same responsibility;
- **used:** the prototype imports it (none);
- **overlaps partly:** some of the responsibility is in the prototype, some is not;
- **no counterpart:** a responsibility the prototype does not have yet;
- **unused by both:** no app imports it, the prototype neither.

"npm" is the published `latest`. "not on npm" is a public `0.0.0` never published; "private" is
`"private": true`.

### 1.1 `packages/` (18)

| Package | Version / npm | Purpose | In-repo dependants | Other projects | Verdict vs `apps/platform-model` |
|---|---|---|---|---|---|
| `app-shell.browser` | 0.0.0 private | the app's boot in the page: kernel, core fragments, CellB's ServiceWorker | apps `assistant`, `files`, `notes`, `template` | none (private) | **replaced** **(inference)**: the page's boot per host is `web/platform.ts`, `web/cellb-host.ts`, `src/hosts/entry-browser.ts`. It boots `kernel.core` and the `system.*` fragments, which the prototype replaced |
| `app-shell.node` | 0.0.0 private | the app's build into `dist/` and its launch configurations | apps (dev) `assistant`, `files`, `notes`, `template` | none | **replaced** **(inference)**: `scripts/build.ts` (Rolldown), `scripts/run.ts` (the four hosts) |
| `client.core` | 0.1.0 private | what a fragment's client half imports: views, commands, dialogs, host services, l10n | apps `assistant`, `files`, `notes`, `template`; `system.host`, `file-editor.view.react`, `app-shell.browser` | none | **replaced**: `src/a2ui/client.ts` (`ClientContext`: commands and bytes by URI over the closed edge). Dialogs, l10n and host services run in the runtime there, not in the client half |
| `files.core` | 0.0.0 not on npm | file URIs, MIME by name, editor ordering, transfer planning | `apps/files`, `files.view.react` | none | **replaced**: `fragments/files/` (`ops.ts`, `editors.ts`, `operations.ts`), `src/storage/files-backends.ts` (its header cites `files.core`'s mount table), the MIME table in `src/model/workspace.ts:47`; `fragments/files/index.ts:11` "Replaces … files.core" |
| `fragment-build.core` | 0.1.0 private | `defineFragment` for `fragment.config.ts`, the generated `fragment.jsonc`, aspects | `fragment-build.node` | none | **replaced**: the prototype has no manifest files. `defineFragment` is a typed object (`src/model/fragment.ts:1-24`, "Replaces … fragment.jsonc + fragment.<aspect>.jsonc manifests") |
| `fragment-build.node` | 0.1.0 private | loads a `fragment.config.ts`, writes the generated files, packs the archive | `app-shell.node` | none | **replaced** for bundling (`scripts/build.ts` builds client halves into `web/build/fragments/`); archives have **no counterpart** (NOTES.md §3, "No versions resolution, consent, archives") |
| `host-cloudflare.core` | 0.0.0 private | deploys each fragment's server half as its own Worker through the Cloudflare API | none | none | **unused by both; overlaps partly**: the prototype runs every fragment instance as one generic `FragmentDO` in one Worker (`src/hosts/worker.ts:4`, NOTES.md §3). Per-fragment Workers "change how `f.call` is routed, not the model" |
| `host-jobs.node` | 0.0.0 private | fragment scripts as OS processes, one per task lease | `notes.app`, `app-shell.node` | none | **no counterpart**: tasks are deferred in the prototype (`platform-functional-description.md` line 684) |
| `inline.core` | 0.4.3 npm | inline-content specs and the `inline-content` slot | `inline.view.react` | sandclaw (per [platform-package-naming](platform-package-naming.md) §7) | **unused by both** |
| `kernel.core` | 0.1.0 private | manifests and schema, fragment lifecycle, app runtime, runtime configuration, settings precedence | 12 `system.*`, apps `files`, `notes`, `sandbox`, `app-shell.*`, `fragment-build.*`, `host-cloudflare.core` | none | **replaced**: `src/model/{fragment,runtime-api,catalog}.ts`, `src/cells/*`, `src/hosts/worker.ts`. NOTES.md "Size": 5208 lines become 714; `src/model/fragment.ts:21`, `src/cells/runtime-cell.ts:15-17`, `src/storage/kv.ts:4` name what they replace. Not replaced yet: version resolution, consent, archives, migrations (NOTES.md §3) |
| `mime.core` | 0.9.0 npm | `files:visualize`/`files:open`, MIME renderer slots | `inline.view.react`; attic `explorer.core` | shell-react `mime.view.*`, `explorer.view.react` | **unused by both**; the responsibility is the registry's view selection by `mime` (ARCHITECTURE.md "Views: the provider is chosen by MIME type") |
| `platform.browser` | 0.9.0 npm | browser host capabilities: pickers, downloads, clipboard, preferences | `app-shell.browser` (one function, `createBrowserHostServices`, `src/boot.ts:39`, `:788`) | sandclaw `app-shell`, `chat-mini.app` (`repos/sandclaw` at 01a2196: `packages/app-shell/package.json:39-44`, `apps/chat-mini.app/package.json:68-71`) | **overlaps partly**: `web/page-actions.ts` (upload, download), `web/page-storages.ts` and `src/hosts/folder-handles.ts` (picked folders) |
| `platform.core` | 0.9.0 npm | the command declarations of those capabilities | `platform.browser`; attic `platform.node` | sandclaw `app-shell`, `chat-mini.app` (`repos/sandclaw` at 01a2196: `packages/app-shell/package.json:39-44`, `apps/chat-mini.app/package.json:68-71`) | **overlaps partly**, as `platform.browser` |
| `render.core` | 0.9.0 npm | json-render spec and layout stores | `shell.core`, `mime.core`, `shell.view.react`; attic `webapp.browser` | shell-react (8 packages) | **unused by both**; the prototype renders A2UI view objects (`src/views/`) |
| `settings.core` | 0.9.0 npm | the 0.9 settings dialog's logic | `settings.view.react` | shell-react `ai-config.view.react`; sandclaw `app-shell`, `chat-mini.app` (`repos/sandclaw` at 01a2196: `packages/app-shell/package.json:39-44`, `apps/chat-mini.app/package.json:68-71`) | **unused by both**; the prototype's settings are an adapter plus the workbench's dialog (ARCHITECTURE.md "Menus, dialogs and settings") |
| `shell.core` | 0.9.0 npm | the dock's slots and intents | `mime.core`, `settings.view.react`, `shell.view.react`; attic `explorer.core`, `webapp.browser` | shell-react `workspace.view.react`, `explorer.view.react` | **unused by both**; the prototype's dock is DockView in `web/app.tsx` |
| `workspace.browser` | 0.9.0 npm | the 0.9 workspace's browser bridge | `ui.view.react` | shell-react `workspace.view.react` | **unused by both**; **overlaps partly** with `src/hosts/browser-backends.ts` (OPFS, picked folders) |
| `workspace.core` | 0.9.0 npm | Workspace / Project / Resource over one FilesApi, class-keyed adapters, natures, `ProjectBuilder` | 17 packages of the 0.9 line and the attic; `kernel.core` (types: `src/app-runtime-object.ts:8`, `src/runtime-settings.ts:2`) | shell-react (9 packages); sandclaw-ai `peershare` (`apps/peershare.share`); sandclaw (8 manifests, per §7) | **replaced**: `src/model/{tokens,registry,adaptable,workspace}.ts` (NOTES.md §1–§2; "Size": 2876 lines become 430). Natures, `ProjectBuilder` and `ProjectWatcher` are dropped, not prototyped (§2, #706) |

### 1.2 `packages-react/` (8 packages; the folder's ninth entry is `README.md`)

| Package | Version / npm | Purpose | In-repo dependants | Other projects | Verdict |
|---|---|---|---|---|---|
| `file-editor.view.react` | 0.0.0 private | CodeMirror setup, the file editor panel, editing sessions | `apps/files` | none | **replaced**: `src/a2ui/code-editor.ts` is "COPIED from … file-editor.view.react/src/{codemirror,languages}.ts" (line 7) |
| `files.view.react` | 0.0.0 not on npm | explorer tree, file panel, file properties over `files.core` | `apps/files` | none | **replaced**: `web/files-components.tsx` plus `fragments/explorer/` (`views.ts:27`, `state.ts:11` cite apps/files' client) |
| `inline.view.react` | 0.5.0 npm | inline-content renderer | none | sandclaw (§7) | **unused by both** |
| `render.view.react` | 0.3.0 npm | `<SpecRenderer>`, the json-render boundary | `shell.view.react` | shell-react (7 packages) | **unused by both** |
| `settings.view.react` | 0.5.0 npm | the 0.9 settings dialog | none | sandclaw `app-shell`, `chat-mini.app` (`repos/sandclaw` at 01a2196: `packages/app-shell/package.json:39-44`, `apps/chat-mini.app/package.json:68-71`) | **unused by both**; the prototype's is `web/settings-dialog.tsx` |
| `shell.view.react` | 0.5.0 npm | dockview host, `MainShell`, header | none | shell-react (6 packages) | **unused by both**; overlaps in purpose with `web/app.tsx` |
| `ui.view.react` | 0.5.0 npm | mount, `AppRoot`, slot and adapter hooks | `inline.view.react`, `settings.view.react`, `shell.view.react` | shell-react (8 packages) | **unused by both** |
| `ui.view.shadcn` | 0.1.5 npm | shadcn primitives and `cn()` | apps `assistant`, `files`, `notes`, `template`; `system.{fragments,profile,settings,workbench}`; `files.view.react`, `settings.view.react`, `shell.view.react`, `ui.view.react` | shell-react (4 packages); sandclaw (2, §7) | **overlaps partly**: `web/ui/{button,card,dialog,input,menu,icons,utils}` are the prototype's own copies "from ui.shadcn.com" (`web/ui/button.tsx:1`) |

### 1.3 `fragments/` (12 core fragments; the thirteenth entry is `README.md`)

All are private 0.1.0, with no users in other projects. Each is used by `app-shell.browser` and by
the demo apps through their baseline.

| Fragment | Purpose | Other in-repo dependants | Verdict (prototype counterpart) |
|---|---|---|---|
| `system.a2ui` | catalog point, A2UI 1.0 surfaces | `system.agents` (dev) | **replaced**: `src/a2ui/messages.ts`, `src/views/` (view objects on `shared-views`), `web/components.tsx` (a component per A2UI type) |
| `system.agents` | agent sessions whose tools are agent-exposed commands, approvals | none | **overlaps partly**: `expose: ["agent", "mcp"]` on command tokens (`src/model/tokens.ts:33`) and the MCP server (`src/hosts/mcp.ts`); no sessions, policy or approvals in the prototype |
| `system.appearance` | branding and themes points, shadcn tokens | none | **overlaps partly**: `branding` in the application data (`apps/files.ts:22`), the light/dark theme as a setting (NOTES.md §15); no brands or themes extension points |
| `system.commands` | commands and keybindings points, the command bus | `system.{a2ui,agents,fragments,security,tasks,workbench}`, `app-shell.*`, `fragment-build.*` | **replaced**: `commandToken` and the registry's commands (`src/model/{tokens,registry}.ts`), `runtime.run`; keys as menu contributions (`fragments/workbench/`) |
| `system.fragments` | the fragment manager, consent | none | **overlaps partly**: `install`/`remove` with "assemble, then commit" (`src/cells/runtime-cell.ts`, ARCHITECTURE.md "Registration"); no consent or archives |
| `system.host` | host services: clipboard, file picker, URL state | none | **overlaps partly**: `src/storage/page-files.ts`, `web/page-storages.ts`, `web/page-actions.ts` |
| `system.l10n` | l10n point, bundles per locale, language switch | `system.settings`, `system.workbench` (dev) | **replaced**: `fragments/l10n/` and the `<id>.<locale>` sidecars (NOTES.md §15) |
| `system.profile` | the user's profile on the device, the vault | `system.settings` (dev) | **replaced**: `src/cells/profile-cell.ts`, `src/vault/vault-client.ts` (NOTES.md §4, "Size": 2882 lines become 148 with `system.settings`); passkeys and a remembered device key not tested |
| `system.security` | capabilities point, grants, the Allow/Ask/Block gate | `system.agents`, `system.fragments` (dev) | **overlaps partly**: `src/auth/auth.ts` (Biscuit tokens, the runtime's authorizer, NOTES.md §21); no user policy or sandbox grants |
| `system.settings` | settings point (JSON Schema per fragment), the settings view | none | **replaced**: the settings adapter with scopes (`src/model/runtime-api.ts`, `src/cells/runtime-cell.ts`) and the workbench's settings dialog |
| `system.tasks` | the host's durable task queue, `task` exposure | `host-jobs.node`, `app-shell.*` | **no counterpart** (tasks deferred, as `host-jobs.node`) |
| `system.workbench` | views, menus, dialogs, notifications, layouts per device mode | `system.{a2ui,fragments,profile,settings}` (dev) | **replaced**: `fragments/workbench/` (menus, dialogs, notifications, settings dialog), `web/workbench.tsx`, `web/app.tsx` (DockView, the phone stack). Its header says so: "The chrome apps/files gets from system.workbench" (`fragments/workbench/index.ts:1`) |

### 1.4 `packages-attic/` (8)

All published. None has a user in the prototype or in `apps/`.

| Package | Version | Purpose | In-repo dependants | Other projects | Verdict |
|---|---|---|---|---|---|
| `backbone.core` | 0.4.3 | the old loader's primitives | `backbone.browser`, `backbone.node` | none (only root handoffs mention it) | **unused by both** |
| `backbone.browser` | 0.4.3 | the old loader in the browser | none | none | **unused by both** |
| `backbone.node` | 0.4.3 | the old loader on Node | none | none | **unused by both** |
| `explorer.core` | 0.9.0 | the 0.9 explorer's logic | none | shell-react `explorer.view.react`; sandclaw (§1.3) | **unused by both**; its responsibility is in `fragments/explorer/` |
| `platform.node` | 0.9.0 | Node preferences for `platform.core` | none | sandclaw `app-shell` (§1.3) | **unused by both** |
| `webapp.core` | 0.9.0 | the web-app project nature | `webapp.browser` | none (a shell-react lockfile entry) | **unused by both**; natures are not prototyped |
| `webapp.browser` | 0.9.0 | its ServiceWorker host binding | none | shell-react `webapp.view.react` | **unused by both** |
| `workspace-vcs.core` | 0.10.0 | Git as a project nature | none | none | **unused by both**; natures are not prototyped (NOTES.md §2) |

### 1.5 Totals

| Verdict | Count | Packages |
|---|---|---|
| replaced | 16 | `app-shell.browser`, `app-shell.node`, `client.core`, `files.core`, `fragment-build.core`, `fragment-build.node`, `kernel.core`, `workspace.core`; `file-editor.view.react`, `files.view.react`; `system.{a2ui,commands,l10n,profile,settings,workbench}` |
| overlaps partly | 8 | `platform.core`, `platform.browser`, `ui.view.shadcn`; `system.{agents,appearance,fragments,host,security}` |
| no counterpart | 2 | `host-jobs.node`, `system.tasks` |
| unused by both | 20 | `host-cloudflare.core`, `inline.core`, `mime.core`, `render.core`, `settings.core`, `shell.core`, `workspace.browser`; `inline.view.react`, `render.view.react`, `settings.view.react`, `shell.view.react`, `ui.view.react`; all 8 of the attic |
| used | 0 | — |

Each package is counted once, under its main verdict. Two carry a second one:
`host-cloudflare.core` (unused by both) also overlaps partly with `src/hosts/worker.ts`;
`fragment-build.node` (replaced for bundling) has no counterpart for archives. Outside the
packages, the `sandbox` app's broker has no counterpart either.

## 2. Split plan

### 2.1 What is in the prototype, and how it hangs together

Lines of TypeScript per module (tests excluded), and their imports of each other:

| Module | Lines | Imports (other modules) | Tests that exercise it |
|---|---|---|---|
| `src/model/` (tokens, registry, adaptable, workspace, fragment, runtime-api, catalog, json-schema, uris, base64) | 1274 | **types** from `src/views/runtime-views.ts` (`ViewType`, `View`, `ViewRef`), `src/storage/` (`FilesSpec`, `Kv`) | `test/model.test.ts`, `test/token-types.ts` (`tsc`) |
| `src/auth/auth.ts` | 151 | `webrun-biscuit` only | `test/auth.test.ts` |
| `src/vault/vault-client.ts` | 127 | none | `test/user-mounts.test.ts` |
| `src/storage/` (`kv`, `files-backends`, `page-files`, `s3/`) | 531 | `src/vault/` | `test/mounts.test.ts`, `test/user-mounts.test.ts` |
| `src/a2ui/` (`messages`, `views`, `client`, `code-editor`) | 669 | `src/model/tokens.ts`, `src/views/runtime-views.ts` | `test/views.test.ts`, `test/editors.test.ts` |
| `src/views/` (`runtime-views`, `subscriber`, `shared-views/` copy of 2819 lines) | 3302 | `src/model/fragment.ts` (`CommandScope`), `src/a2ui/messages.ts` | `test/views.test.ts` |
| `src/cells/` (runtime, fragment instance, profile DOs; `rpc`, `env`) | 1168 | model, storage, auth, vault, views | `test/runtime.test.ts` |
| `src/hosts/` (`edge`, `mcp`, `peers`, `worker`, `local-host`, `entry-*`, backends) | 637 | cells, auth, storage, views, model, `apps/` (`local-host`) | `test/{edge,mcp,peers,serve-restart}.test.ts` |
| `fragments/<f>/` (workbench, l10n, files, explorer, markdown, image, pdf, portable-text, s3, and 18 sidecars `<f>.{de,fr,ru}`) | 6600 | model, a2ui, views, storage; other fragments' `api.ts` | `test/{explorer,explorer-nav,editors,sidecars,mounts,user-mounts}.test.ts` |
| `web/` (page, `shared-views-react/` copy, `ui/`) | 5201 | most `src/` modules, fragments' `api.ts` | the `browser` host run (steps 16–22) |
| `apps/` (`files.ts`, `notes.ts`, `catalog.ts`), `scripts/` | | everything | `test/scenario.test.ts`, `scripts/run.ts` on four hosts |

What has to be untangled before any package can leave:

1. **A type cycle across `src/model`, `src/views`, `src/a2ui` and `src/storage`.**
   `src/model/fragment.ts`, `registry.ts` and `runtime-api.ts` import types from
   `src/views/runtime-views.ts` and `src/storage/`. `runtime-views.ts` imports `CommandScope` from
   `src/model/fragment.ts`. Inside `src/model`, `registry.ts`, `fragment.ts` and `adaptable.ts`
   import each other too. Packages cannot have cycles, so the view, storage and A2UI types the
   model names have to move into the model's package, or behind interfaces it owns
   **(inference)**.
2. **Two cycles between fragments' contracts.** `fragments/l10n/index.ts:10` imports
   `../workbench/api.ts`, and `fragments/workbench/{index,views}.ts` import `../l10n/api.ts`. As
   packages with an `./api` export this is a dependency cycle. Either both move in one step, or
   `SetSetting` (what l10n takes from the workbench) moves to the runtime's API **(inference)**.
3. **A fragment importing the page.** `fragments/portable-text/toolbar.tsx:48-49` imports
   `web/ui/button.tsx` and `web/ui/menu.tsx`, outside the rule in `test/architecture.test.ts`.
   It needs a UI kit package first (step S3 below).
4. **The app is outside the pnpm workspace** (`pnpm-workspace.yaml`: `"!apps/platform-model"`),
   with its own npm lockfile. It runs `.ts` sources directly (Node type stripping, no build), while
   the workspace's packages build with tsdown. The first split step has to decide how the app
   consumes a workspace package. Options: (a) the app joins the pnpm workspace first, its
   dependencies moved to the catalog; (b) `file:` links from npm; (c) each package published
   before the app uses it. (a) is the only one that keeps "one pull request per module, green
   after each" cheap **(inference)**; it is an open question below.

### 2.2 Upstream first

| Upstream step | Where in the prototype | What goes up | Blocks |
|---|---|---|---|
| **U1. `shared-views` with the N1 access additions** (statewalker-shared) | `src/views/shared-views/` (29 files, "COPIED from statewalker-shared packages/shared-views/src/… at 9dc9573", each file's first line) | `AccessPolicy.canRun(clientId, object, action)` (`hub/view-hub.ts:145-147`, checked at `:338`) and `ServeOptions.clientId(claimed)` (`wire/serve.ts:59`, used for `canSee`/`canWrite` per connection), from NOTES.md §21 (lines 1158–1160). NOTES.md §13 lists the other changes of the copy: `.js` imports turned to `.ts`, three parameter properties made plain fields (`erasableSyntaxOnly`), and the copy's tests not copied | the views step (S4) |
| **U1b. `shared-views-react`** (statewalker-shared) | `web/shared-views-react/` (copied at the same commit, 1565 lines) | nothing found added beyond the import rewrites (a grep for `canRun`/`clientId` finds none there); diff it against `9dc9573` before the release | the page step (S11) |
| **U2. T10, the small-file fast path** (webrun-files, `webrun-files-rpc` 0.3.0 on npm) | `fragments/files/` (the `FileContent` adapter over `newFilesRpcClient`) | the open call returns a small file's content, so a first small read costs 1–2 instance calls, not 7 (`platform-functional-description.md` §10.1 and T10; NOTES.md "Open"; ARCHITECTURE.md "What will surprise you") | nothing in the split: `fragments/files/` adopts the new version whenever it is released |

Neither `@statewalker/shared-views` nor `@statewalker/shared-views-react` is on npm (`npm view`:
E404; NOTES.md §13: "Neither package is on npm (both are 0.0.0)"). Their release is a **first
publish**, which root `docs/process/README.md` §4 leaves to a human once.

### 2.3 Steps, lowest first

Each step is one pull request in statewalker-platform. It moves a module into `packages/`,
`packages-react/` or `fragments/`. The app then imports it by package name, and the app's
`test/architecture.test.ts` keeps holding. The CI job `platform-model` (`.github/workflows/ci.yml:124`,
matrix `node`, `workerd`, `cellb`, `browser`) must stay green on all four hosts. The names follow
the rule `@statewalker/{domain}.{aspect}`. Names marked **(choose)** are for #712. Fragment names
are placeholders until #756 decides the id rule.

| Step | Module(s) | Proposed package | Replaces in the repository | Tests that move with it |
|---|---|---|---|---|
| S0 | (no package) the app joins the pnpm workspace; type cycles broken (§2.1, items 1, 2) | — | — | all, unchanged; `architecture.test.ts` gains "`src/model` imports only itself" |
| S1 | `src/auth/auth.ts` (a leaf: `webrun-biscuit` only) | `access.core` **(choose)**; the handoff's "new access package, the build of #740" | none (overlaps `system.security`) | `test/auth.test.ts` |
| S2 | `src/model/*` plus the view, storage and A2UI types it names | `kernel.core` (private, never on npm, so it can take the new content) **(choose: or `workspace.core` 0.10 for the porcelain half, `kernel.core` for the fragment format and runtime API)** | `packages/kernel.core` (content replaced) and, if chosen, `packages/workspace.core` 0.9 (a new minor) | `test/model.test.ts`, `test/token-types.ts` |
| S3 | `web/ui/*` | **adopt `ui.view.shadcn`**: add the components it lacks (`menu`, `icons`) and drop the copies **(inference)** | none (unblocks item 3 of §2.1) | the `browser` host run |
| S4 | `src/views/runtime-views.ts`, `subscriber.ts`, `src/a2ui/{messages,views,client}.ts`; `src/views/shared-views/` deleted for the npm package (after U1) | `a2ui.core` **(choose: `views.core`)** | `system.a2ui`'s responsibility | `test/views.test.ts` |
| S5 | `src/storage/{kv,files-backends}.ts`, `src/vault/vault-client.ts`, `src/storage/page-files.ts` | `runtime-storage.core` and `vault.core` **(choose: or fold into S6)** | `files.core`'s mount table, `system.profile`'s vault | `test/mounts.test.ts`, `test/user-mounts.test.ts` |
| S6 | `src/cells/*` (runtime, fragment instance, profile Durable Objects, `rpc`, `env`) | `app-runtime.core` **(choose: or into `kernel.core`)** | `kernel.core`'s app runtime, `system.profile`, `system.settings`, `system.fragments` (install, remove) | `test/runtime.test.ts`, `test/serve-restart.test.ts` |
| S7 | `src/hosts/edge.ts`, `mcp.ts`, `src/cells/rpc.ts` if not in S6; `peers.ts` apart (HTTPeers dependencies) | `edge.core`, `edge-peers.core` **(choose)** | none | `test/edge.test.ts`, `test/mcp.test.ts`, `test/peers.test.ts` |
| S8 | the hosts: `worker.ts` + `entry-node.ts` (workerd, CellB on Node); `local-host.ts` + `node-backends.ts` (Node in process); `entry-browser.ts`, `browser-backends.ts`, `folder-handles.ts`, `web/cellb-host.ts` (CellB in a tab) | `host-workers.core`, `host-local.node`, `host-browser.browser` **(choose; `host-cloudflare.core` is the unused private name for the first)** | `host-cloudflare.core` (its per-fragment Worker deploy has no counterpart: open question 4) | `scripts/run.ts` per host; `test/ws-server.test.ts` |
| S9 | `src/storage/s3/` | into the S3 fragment (S10), or `dom-parser.ts` up to `webrun-files-s3` **(inference)** | — | `scenario` step 15 |
| S10 | fragments, one pull request each, in contract order: `l10n` + `workbench` (together, unless S0 broke their cycle), `files`, `explorer`, `markdown`, `image`, `pdf`, `s3`, `portable-text`; each with its `<f>.{de,fr,ru}` sidecars | placeholders: `system.l10n`, `system.workbench` (core) and `fragment-files`, `fragment-explorer`, … (integration). **Ids are #756's.** The prototype's ids are `org.example.*` (`fragments/*/api.ts`) | `system.l10n`, `system.workbench` (contents replaced); `files.core`, `files.view.react`, `file-editor.view.react` (by `files`, `explorer` and their page components) | `test/{sidecars,explorer,explorer-nav,editors}.test.ts`; scenario steps 11–14 |
| S11 | `web/` (the page: `app.tsx`, `components.tsx`, `workbench.tsx`, `files-components.tsx`, `settings-dialog.tsx`, `vault.tsx`, `platform.ts`), after U1b | `workbench.view.react` and `files.view.react` (not on npm, so free to reuse) **(choose)**; `shared-views-react` from npm | `shell.view.react`'s purpose (its name is published, so not reused), `files.view.react` (content replaced) | the `browser` host run, steps 16–22 |
| S12 | `scripts/build.ts`, `scripts/run.ts`; `apps/{files,notes,catalog}.ts` | `app-shell.node` / `app-shell.browser` (private, so free to reuse) **(choose; the naming ADR's `devkit.*` is the other candidate)**; the applications stay as definitions in `apps/` | `app-shell.*`, `fragment-build.*` | `test/scenario.test.ts` on the four hosts |

What the order follows: each step depends only on steps above it in the import graph of §2.1. S1
(auth) and S3 (UI kit) are leaves, so they may come first if S0 is slow. S4 needs U1 released.
S10's fragments import only `kernel.core`, `a2ui.core`, storage types and each other's `api.ts`.
`portable-text` also needs S3. After S12 nothing is left in `apps/platform-model` but the two
application definitions and their tests: the app is then an ordinary `apps/<name>` on the shared
shell **(inference)**.

### 2.4 The names the split took (#759)

The "(choose)" names above predate the naming ADRs
([library-package-families](../adr/2026-12-14-library-package-families.md),
[fragment-and-key-naming](../adr/2026-12-14-fragment-and-key-naming.md)). The split applied them:

| Step | Packages |
|---|---|
| S1 | `@statewalker/core.access` |
| S2 | `@statewalker/core.kernel` |
| S4 | `@statewalker/core.a2ui` |
| S5 | `@statewalker/core.vault`, `@statewalker/core.runtime-storage` |
| S6 | `@statewalker/core.app-runtime` (the cells, the RPC lists, the view hub) |
| S7 | `@statewalker/core.edge` (the edge and MCP), `@statewalker/core.edge-peers` |
| S8 | `@statewalker/core.host.node` (in process), `core.host.workerd` (`runtimeWorker`, `fragmentWorker`, the Cloudflare configuration), `core.host.browser` (OPFS and picked folders) |
| S9 | `@statewalker/core.storage-s3` (the `s3` files backend, registered on import) |
| S10 | before the fragments: ui.view.shadcn's `PointMenu`, `@statewalker/core.code-editor.browser`; then every fragment as `fragments/<id>`: `@statewalker/system.{l10n,workbench,files,explorer,s3}`, `@statewalker/fragment.{markdown,image,pdf,javascript,fsm-process,portable-text}`, each sidecar its own package (layout: the ADR's amendment of 2026-12-17) |
| S11 | `@statewalker/core.workbench.view-shadcn` (the page); its copies of webrun-views-react's `Button` and `TextField` replaced by the library's (webrun-views-react 0.5.0) |
| S12 | `@statewalker/core.app-shell.node` (`appBuilder`, the WebSocket bridge, file-backed storages) |

What stays in `apps/platform-model`: the application definitions (`apps/`), its entries
(`src/hosts/entry-*.ts`, `web/main.tsx`, `web/index.html`, `web/styles.css`, `web/cellb-host.ts`, and `web/files-app-data.ts`, which
moves apps/files' browser data at start), its build's paths and runner (`scripts/`), and its tests,
which run the platform over its catalog. Its `package.json` lists only what that code uses.

## 3. Retirement candidates (for #760)

Rules applied: published packages go to `packages-attic/` and are deprecated on npm through CI,
never renamed or reused (ADR prototype-is-the-platform point 5; naming ADR principle 10).
Private or never-published packages have no npm state; they are deleted, or their name is taken
by a split step **(inference: the attic is for published names)**.

| Order | Package(s) | Why | Who still depends on it | Proposed route |
|---|---|---|---|---|
| R1 (any time; independent of the split) | `backbone.core`, `backbone.browser`, `backbone.node` | unused by both; already in the attic | nobody (in repo, org search) | npm deprecate via CI, then delete the folders |
| R2 (any time) | `render.core`, `shell.core`, `settings.core`, `mime.core`, `inline.core`, `workspace.browser`, and `render.view.react`, `shell.view.react`, `settings.view.react`, `ui.view.react`, `inline.view.react` | unused by both; no app imports any of them | each other only (`render.core` ← `shell.core`, `mime.core`, `shell.view.react`, attic `webapp.browser`; `ui.view.react` ← three views); outside: shell-react (to be archived, #245), sandclaw (`inline.*`, `shell.*`, per §7; `settings.core`, `settings.view.react` in `app-shell` and `chat-mini.app`) | move to `packages-attic/` as **one cluster** (they depend on each other); deprecate after shell-react is archived and sandclaw-ai moves off |
| R3 (any time) | attic `explorer.core`, `platform.node`, `webapp.core`, `webapp.browser`, `workspace-vcs.core` | unused by both | shell-react (`explorer.view.react`, `webapp.view.react`); sandclaw (`explorer.core`, `platform.node`) | as the naming ADR's attic table: deprecate when their consumers move; the `webapp.*` and `workspace-vcs.core` decision depends on whether natures are rebuilt in the prototype (#706) |
| R4 (after S12, which replaces the boot that uses it) | `platform.core`, `platform.browser` | overlap partly; only `app-shell.browser` uses one function | `app-shell.browser`; attic `platform.node`; outside: sandclaw `app-shell`, `chat-mini.app` | attic after S12; deprecate only after sandclaw-ai moves off (as R2) |
| R5 (with S2) | `workspace.core` 0.9 | replaced by `src/model` | the whole 0.9 line and attic (R2, R3); `kernel.core` (types); outside: shell-react, sandclaw-ai `peershare`, sandclaw | if #712 gives the name to the prototype's porcelain: a 0.10 line, 0.9 left on npm for its consumers (0.x carets stop at the minor); otherwise attic and deprecate after R2, R3 |
| R6 (with the step that takes the name, or deletion after the apps go) | private kernel family: `kernel.core` (S2), `client.core`, `fragment-build.core`, `fragment-build.node`, `app-shell.browser`, `app-shell.node` (S12), `host-cloudflare.core` (S8) | replaced (`host-cloudflare.core`: unused by both) | the five demo apps (`assistant`, `files`, `notes`, `sandbox`, `template`) and the twelve `system.*` | delete their current content, together with the apps that use it (R8); the names S2, S8, S12 reuse keep their folders |
| R7 (with S10) | `files.core`, `files.view.react`, `file-editor.view.react` | replaced by `fragments/files`, `fragments/explorer`, `web/files-components.tsx`, `src/a2ui/code-editor.ts` | `apps/files` only | delete (never published), or `files.view.react` reused by S11; this changes #631's scope |
| R8 (after S12, and after open question 4) | `fragments/system.*` (12) and the apps `notes`, `assistant`, `files`, `template`, `sandbox` | the six **replaced** ones have counterparts; `agents`, `appearance`, `fragments`, `host`, `security` overlap partly; `tasks` has none | each other, `app-shell.*`, the apps; nothing outside | delete as a set with the apps and their CI jobs, once the human decides which missing features to port first; `system.l10n` and `system.workbench` may keep their names for S10's content |
| R9 (with R8) | `host-jobs.node` | no counterpart, only the old line uses it | `notes.app`, `app-shell.node` | delete with R8, or keep if tasks are ported (open question 4) |
| keep | `ui.view.shadcn` | overlaps partly, and the prototype needs a UI kit | apps, `system.*`, views; shell-react, sandclaw | **keep** and adopt it in S3 **(inference)** |

Also for #760, as its body asks: the repository's scripts and docs that name retired packages
(`apps/README.md`, `fragments/README.md`, `packages-react/README.md`, `pnpm-workspace.yaml`'s catalog
entries used only by the old line, such as Lunora and `@json-render/*`) follow the step that retires
what they name.

## 4. Open questions for #712

1. **Names of the split's packages** (§2.3, every **(choose)**). In particular, is `src/model`
   one package, or does it split into the porcelain (`workspace.core` 0.10) and the fragment format
   and runtime API (`kernel.core`)? The import cycles inside `src/model` (registry, fragment,
   adaptable) favour one package now **(inference)**.
2. **How the app consumes split packages** (§2.1, item 4): join the pnpm workspace first (S0), and
   do the split packages ship `.ts` sources the app runs directly, or built `dist/`?
3. **Fragments' ids and homes** (with #756, #631): are `workbench` and `l10n` the `system.*` core
   fragments under their old names? Do `files`, `explorer` and the editors stay in the platform or
   go to `statewalker-fragment-files` now? Is a sidecar (`explorer.fr`) its own package or a
   folder of its fragment?
4. **The old line's features the prototype lacks:** tasks and host jobs, agent sessions with
   approvals, consent, archives, versions and migrations, per-fragment Worker deploys, the
   sandbox's broker, passkeys, device modes and layouts. Each could be ported into the prototype
   before its package is retired, or retired now and rebuilt later.
5. **The demo apps** (`notes`, `assistant`, `files`, `template`, `sandbox`): retired with the
   kernel family (R8), or ported to the model first? `apps/files` is the one the prototype claims
   parity with (README "This round", NOTES.md §16).
6. **Reusing private, never-published names** (`kernel.core`, `client.core`, `app-shell.*`,
   `files.view.react`, `host-cloudflare.core`) for the split's new content. Principle 10 forbids
   reuse of published names only; confirm.
7. **`workspace.core` on npm** (R5): give the 0.10 line to the prototype's porcelain, whose API
   differs entirely from 0.9 (no FilesApi on the workspace, string tokens instead of class keys),
   or retire the name and pick a new one?
8. **`ui.view.shadcn`:** adopt it in place of `web/ui/` (S3)?
9. **The first publish of `shared-views` and `shared-views-react`** (U1, U1b): who runs it, and
   when.
10. **#644** (publish the platform packages a fragment repository builds against): redirect it to
    the split's packages rather than today's `kernel.core` and `client.core`?
