# What is statewalker-platform's public API surface, and where does it overlap, contradict the ADRs or go unused?

Research for [statewalker-root#700](https://github.com/statewalker/statewalker-root/issues/700),
part of the map [#699](https://github.com/statewalker/statewalker-root/issues/699), 2026-12-10.
Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Sources

- **statewalker-platform** at `068e0a5` (`main`, 2026-12-09). Paths below are relative to
  `github.com/statewalker/statewalker-platform/blob/main/`. Read: every `package.json` in
  `packages/`, `packages-react/`, `packages-attic/`, `fragments/` and `apps/`; every package's
  `src/index.ts` (and `src/public/index.ts`); every fragment's `fragment.*.jsonc`; the README.
  "Who imports it" is a grep for `from "@statewalker/<name>"` (and dynamic `import()`) over `.ts`,
  `.tsx`, `.js`, `.mjs`, excluding `node_modules` and `dist`.
- **Other projects**, shallow clones of every public repository in `repos.json`, pulled
  2026-12-10: cellb.dev, httpeers, sandclaw, statewalker-ai, -ci, -db, -fsm, -knowledge, -sandbox,
  -search, -shared, -shell-react, -shell-theia, webrun-capabilities, -devtools, -files, -sites,
  -sync, -vcs, -wire. Grepped for `@statewalker/<name>` in `package.json` and source files.
  statewalker-sites (private) was not read. GitHub code search and the archive status of
  statewalker-shell-react were not reachable from this session.
- **npm**, `npm view @statewalker/<name> version`, 2026-12-10.
- **The platform ADRs** listed in [`../README.md`](../README.md), "Decisions".

## Answer

statewalker-platform ships **two platforms side by side that share almost nothing**:

1. **The 0.9 "workspace" family** (published 2026-11-29): `workspace.core`, `workspace.browser`,
   `platform.core`, `platform.browser`, `shell.core`, `render.core`, `settings.core`, `mime.core`,
   `inline.core`, and the views `ui.view.react`, `shell.view.react`, `settings.view.react`,
   `render.view.react`, `inline.view.react`. Its plumbing is a context bag, `Workspace` adapters,
   string-keyed `shared-commands` (`files:*`, `platform:*`, `dock:*`, `spec:*`, `settings:*`) and
   `shared-slots` extension points, activated by `./fragment` `init(ctx)` entries written for the
   backbone loader, which is now in `packages-attic/` (README.md:157).
2. **The kernel family** (unpublished, `private` or version 0.0.0/0.1.0): `kernel.core`,
   `client.core`, `files.core`, the twelve `system.*` fragments, `app-shell.*`, `files.view.react`,
   `file-editor.view.react`, and the apps. Its plumbing is the kernel's extension registry over
   `fragment.<aspect>.jsonc`, OpenAPI commands `<fragment-id>/<operation>` on `system.commands`,
   and the `client.core` facade.

The kernel family, every core fragment and every app **import nothing from the 0.9 family**, with
one exception: `app-shell.browser` calls `createBrowserHostServices()` from `platform.browser`
(packages/app-shell.browser/src/boot.ts:39, :788), which pulls `platform.core` and `workspace.core`
in transitively. The fact in the ticket is confirmed: no fragment, `kernel.core`, `files.core`,
`files.view.react`, `file-editor.view.react` or app imports `@statewalker/workspace.core`.

The 0.9 family's real users are outside the repository: **sandclaw** (its `app-shell`, `wiki.*`,
`chat-mini.*`, `peershare.share`, `wiki-viewer.app`; pinned at `^0.7.0`, two minors behind) and
**statewalker-shell-react** (nine view packages on `^0.9.0`/`^0.8.0`). No other statewalker project
imports any of these packages, nor `kernel.core`, `client.core` or `files.core`.

Seven concepts are modelled two to four times: files, MIME types, editors, settings, secrets,
host services (clipboard, pickers, URL state), and views/dock/declarative UI. The kernel family
models each in line with the ADRs; the 0.9 family contradicts four ADRs (one command model, A2UI
only, the vault, manifests for extension points) and the platform-repository ADR's own clean-up
plan (fold `mime.core`/`explorer.core` into `files.core`, archive shell-react, move
`workspace-vcs.core` out).

## 1. Inventory

"Repo importers" counts importing files per package or fragment inside statewalker-platform;
"Outside" lists importing projects. `attic/` means `packages-attic/`.

### 1.1 Kernel family (unpublished)

| Package | npm | What it exports | Repo importers | Outside |
|---|---|---|---|---|
| `kernel.core` 0.1.0, private | not published | Fragment manifest types and JSON Schemas (`FragmentManifest`, `AspectManifest`, `ExtensionDeclaration`), `createKernel`/`Kernel`/`PlatformInfo`, `createExtensionRegistry`, lifecycle errors, archives and baseline, migrations, `KernelProfile`, state slots (`installedFragmentsSlot` … `extensionRefusalsSlot`), ids (`SYSTEM_PREFIX`, `workerNameOf`) (packages/kernel.core/src/index.ts) | all 12 fragments, `app-shell.*`, `fragment-build.*`, `host-cloudflare.core`, apps files/notes/sandbox | none |
| `client.core` 0.1.0, private | not published | The one module a fragment's client half imports: `installClient(api)` and singletons `commands`, `host`, `dialogs`, `notifications`, `settings`, `l10n`, `servers`, `points`, `agents`, `translator`; types `HostServices`, `ClientSettings`, `ClientCommands`, view types (packages/client.core/src/index.ts:293, :342, :357, :409). No files, no secrets, no identity. | `system.host`, `app-shell.browser`, `file-editor.view.react`, every app fragment (files, notes, assistant, template) | none |
| `files.core` 0.0.0, public | not published | File URIs `file:///<mount>/<path>` (`pathOf`, `uriOf`, …), `BUILTIN_FILE_TYPES`, `fileTypeOf`, `mimeTypeOf` (src/model.ts:188, :205, :220), editor associations and `editorsFor`, `ExplorerModel`, panel sort, transfer plans, `MountRegistry` and `composeFiles` over `FilesApi` (src/mounts.ts:50, :224), the `mount-types` contract, byte streams | `files.view.react`, apps/files (`files`, `s3` fragments) | none |
| `files.view.react` 0.0.0, public | not published | Files tree, file panel, properties, DnD, icons, labels | apps/files `files` fragment | none |
| `file-editor.view.react` 0.0.0, private | not published | CodeMirror editor, editor session, panel; reads and writes through the files fragment's commands `org.statewalker.fragment-files/read|write|stat` (src/panel.ts:7-9, src/file-editor.tsx:48, :158) | apps/files editors (text, markdown, image, portable-text) | none |
| `app-shell.browser`/`.node` 0.0.0, private | not published | Boot of a kernel app; `.node`: launch, runtimes, static server, relay | all apps but sandbox | none |
| `fragment-build.*`, `host-cloudflare.core`, `host-jobs.node` | not published | Archive building, Cloudflare deploy, Node jobs host | app-shell, apps | none |

### 1.2 The core fragments' contracts

All twelve are private 0.1.0 packages, unpublished, consumed only by `app-shell.*` and the apps.
Each exports its archive (`system<X>Archive`, manifest, schemas) and a `createSystem<X>()` model.
Extension points and contributions are from `fragments/<id>/fragment.<aspect>.jsonc`.

| Fragment | Declares points | Contributes (commands by operation id) | Main TS API |
|---|---|---|---|
| `system.commands` | `commands`, `keybindings` | none | `createSystemCommands`, `CommandBus`, `createCommandEndpoints` (HTTP/MCP), `harnessTools`, `mcpTools`, `CommandCallError` |
| `system.workbench` | `views`, `layouts`, `menus`, `notifications`, `dialogs`, `statusbar`, `activitybar` | `open-surface`, `close-surface`, `get-context`, `open-view`, `close-view`, `update-view`, `list-views` | `createSystemWorkbench`, layout, menus, keybindings, `when`, requests |
| `system.settings` | `settings`, `settings-categories` | `open`, `open-dialog`, `open-keyboard-shortcuts`, `open-color-theme`, `open-language`; the settings view | `createSystemSettings`, `Settings` (fragments/system.settings/src/settings.ts:239), `SettingsStore` (:308, values under the profile key `settings/<fragment-id>`), `SettingsSecrets` (:183) |
| `system.profile` | `secrets` | the vault view | `createVault`/`Vault` (src/vault.ts:71, :138), `createFragmentSecrets`/`FragmentSecrets` (src/secrets.ts:143, :204), passkeys, key stores, `createStorageProfile` |
| `system.security` | `capabilities` | none | `createSystemSecurity`, `decide`/`Policy`, `createIssuer` (Biscuit), principals and grants |
| `system.agents` | `agent-plugins`, `tools` (agent aspect), `agent-context` | `ask-user` | `createSystemAgents`, model proxy, ask-user |
| `system.a2ui` | `catalog` | none | `createSystemA2ui`, `defineComponent`, `buildCatalog`, `importJsonRenderCatalog` |
| `system.host` | `host-services` | none | `createSystemHost` |
| `system.l10n` | `l10n` | | `createSystemL10n`, `formatMessage` |
| `system.appearance` | `branding`, `themes` | | `createSystemAppearance`, `tokensCss` |
| `system.fragments` | none | `propose-install` | `createFragmentManager` |
| `system.tasks` | none | `publish`, `cancel`, `job`, `jobs` | queue stores, `createSystemTasks` |

The **files fragment** (`apps/files/fragments/files`, id `org.statewalker.fragment-files`, not core,
not published) is today's de facto file API: points `editors`, `file-types`, `mount-types`; 30
commands including `read`, `write`, `stat`, `list`, `mime-type`, `editors-for`, `new-file`,
`rename`, `delete`, `copy`/`move`, `open`, `open-with` (fragment.client.jsonc). It mounts storages
with `MountRegistry` and `composeFiles` (apps/files/fragments/files/client/files.ts:150, :172).
Editors and the S3 storage contribute to its points.

### 1.3 The 0.9 workspace family (published, `packages/`)

| Package | npm | What it exports | Repo importers | Outside |
|---|---|---|---|---|
| `workspace.core` | 0.9.0 | `Workspace`, `Project`, `Resource` as `Adaptable` hosts with `AdaptersRegistry` at levels workspace/project/resource (src/public/types/workspace.ts:45, project.ts:15, resource.ts:12, adapters-registry.ts:2); resource adapters `TextAdapter`, `JsonAdapter`, `ContentRead/WriteAdapter`, `ProjectAdapter`; `Settings`, `Secrets`, `SystemFiles` adapter tokens (types/settings.ts:9, secrets.ts:11); `ProjectBuilder`, `ProjectWatcher`, natures, and the **whole of `@statewalker/webrun-builder` re-exported** (src/public/builders/index.ts:2); commands `workspace:change` and `files:load-directory|load-file|write-file|move-file|delete-file|mkdir|rename` (src/public/files-commands.ts:34-86); a copy of `platform:pick-directory` (src/public/pick-directory.ts:13) | `platform.*`, `shell.core`, `render.core`, `settings.core`, `mime.core`, `workspace.browser`, `ui/shell/settings/inline.view.react`; attic `explorer.core`, `platform.node`, `webapp.*`, `workspace-vcs.core` | sandclaw (8 packages and apps), shell-react (9 packages) |
| `workspace.browser` | 0.9.0 | `WorkspaceShellAdapter`, `workspace:reconnect`/`disconnect` | `ui.view.react` | sandclaw, shell-react |
| `platform.core` | 0.9.0 | `platform:copy-to-clipboard|download-blob|download-to-files|pick-directory|pick-file|preference-get|preference-set` commands, `UrlStateView` (`model:url-state`), `getCommands(ctx)` = `getWorkspace(ctx).requireAdapter(Commands)` (src/adapters.ts:10) and two deprecated no-ops (:20, :31) | `platform.browser`, attic `platform.node` | sandclaw (`app-shell`, `chat-mini.app`) |
| `platform.browser` | 0.9.0 | Default `initPlatformWeb(ctx)` (browser handlers for the `platform:*` commands, pino logger on the workspace) and `createBrowserHostServices()` (src/host-services.browser.ts:39) | `app-shell.browser` (only `createBrowserHostServices`) | sandclaw |
| `shell.core` | 0.9.0 | `dock:show-panel|close-panel|focus-panel|set-panel-title`, `DockHost`, slots `dock:side-panels|header-items|overlays` | `mime.core`, `shell.view.react`, `settings.view.react`; attic | sandclaw, shell-react |
| `render.core` | 0.9.0 | json-render specs: `SpecStore`, `LayoutStore`, `spec:create`/`spec:patch`, `catalogsSlot` (`json:catalogs`) | `shell.core`, `mime.core`, `shell.view.react`; attic `webapp.browser` | sandclaw, shell-react |
| `settings.core` | 0.9.0 | `settings:open`/`close`, `settingsTabSlot`, and a `Settings` class that is **the dialog's open/active-tab state**, not settings values (src/public/settings.adapter.ts:10) | `settings.view.react` | sandclaw, shell-react |
| `mime.core` | 0.9.0 | `files:open`, `files:visualize`, slots `files:mime-renderers|mime-icons|editor-factories|indexers` (src/public/extension-points.ts:10-29), `pickMimeRenderer` | `inline.view.react`; attic `explorer.core` | sandclaw, shell-react |
| `inline.core` | 0.4.3 | `inlineComponentSlot`, inline content types | `inline.view.react` | sandclaw |

### 1.4 Published views (`packages-react/`)

| Package | npm | Exports | Repo importers | Outside |
|---|---|---|---|---|
| `ui.view.shadcn` | 0.1.5 | shadcn components, styles | 4 core fragments (`system.fragments`, `.profile`, `.settings`, `.workbench`), every app fragment, `files.view.react`, the 0.9 views | sandclaw, statewalker-sandbox, shell-react |
| `ui.view.react` | 0.5.0 | `useAdapter`, `useSlot`/`useKeyedSlot`, `DirectoryPickerEmptyState` (depends on `workspace.core` + `workspace.browser`) | `shell/settings/inline.view.react` | sandclaw, shell-react |
| `shell.view.react` | 0.5.0 | `MainShell`, dockview host, slots | **none** | sandclaw, shell-react |
| `settings.view.react` | 0.5.0 | a `./fragment` init only (public index exports `{}`) | **none** | sandclaw |
| `render.view.react` | 0.3.0 | `SpecRenderer` (json-render) | `shell.view.react` | sandclaw, shell-react |
| `inline.view.react` | 0.5.0 | inline content registry and view | **none** | sandclaw |

`ui.view.shadcn` is the only published view the kernel family uses.

### 1.5 `packages-attic/` (published, "not used by the platform", README.md:120)

`backbone.*` 0.4.3, `explorer.core` 0.9.0, `platform.node` 0.9.0, `webapp.core`/`.browser` 0.9.0,
`workspace-vcs.core` 0.10.0. Outside users: `explorer.core` (sandclaw `file-panels.core`,
`chat-mini.app`; shell-react `explorer.view.react`), `platform.node` (sandclaw `app-shell`),
`webapp.browser` (shell-react). **`workspace-vcs.core` has no importer anywhere.** No package in
`packages/` or `packages-react/` depends on the attic, as the ADR requires.

## 2. Concepts modelled more than once

| Concept | 0.9 family | Kernel family | Note |
|---|---|---|---|
| **Files** | `Workspace.files`: one `FilesApi`, the folder the user opened (workspace.ts:75); `files:*` commands over it; attic `explorer.core` | `files.core` `composeFiles` + `MountRegistry` (a mount table); the files fragment's `read`/`write`/`stat`/`list` commands over `file:///<mount>/<path>` URIs | Two path schemes (workspace paths vs `file://` URIs), two command sets, two explorers. |
| **MIME types** | `workspace.core` internal table (src/internal/mime-types.ts:8) behind `Resource.mimeType` | `files.core` `BUILTIN_FILE_TYPES`/`mimeTypeOf` + the `file-types` point | `mime.core` holds renderers, not types. |
| **Editors / renderers** | `mime.core` slots `files:editor-factories`, `files:mime-renderers`, `files:open` | files fragment's `editors` point, `editors-for`, `open-with` | ADR plans the fold into `files.core`. |
| **Settings** | `workspace.core` `Settings` (key/value JSON files under `.settings/`); `settings.core` `Settings` (dialog state) + `settingsTabSlot`; `platform:preference-get|set` | `system.settings` `Settings` (JSON-Schema pages, values in `system.profile` under `settings/<fragment-id>`); `client.core` `settings` | Four types named or acting as "settings"; two named `Settings` with unrelated meanings. |
| **Secrets** | `workspace.core` `Secrets`: plain JSON files per key, `isLocked = false` (src/internal/secrets-files.impl.ts:11-15), optional `lock`/`unlock` | `system.profile` vault (sealed, passkeys) + `secrets` point + `FragmentSecrets` scoped per fragment | Only the vault meets the kernel ADR (decision 5). |
| **Commands** | `shared-commands` `Command.async("ns:verb")`, bus as a workspace adapter (platform.core src/adapters.ts:10) | `system.commands` OpenAPI operations `<fragment-id>/<op>` with exposures | `platform:pick-directory` is itself declared twice, in `workspace.core` and `platform.core` (identical contract, to dodge a package cycle; workspace.core src/public/pick-directory.ts:5-12). |
| **Extension points** | `shared-slots` `defineSlot("files:…")`, `"dock:…"`, `"settings:tabs"`, `"json:catalogs"` in code | `extensionPoints` in `fragment.<aspect>.jsonc` with JSON Schemas, resolved by the kernel | |
| **Host services** | `platform:copy-to-clipboard`, `platform:pick-file`, `model:url-state` | `system.host` `host-services` point, `client.core` `HostServices` | `platform.browser` bridges: `createBrowserHostServices` runs the `platform:*` handlers on a private bus to serve `system.host`. |
| **Views, dock, layout** | `shell.core` dock commands and slots, `render.core` `LayoutStore`, `shell.view.react` (dockview) | `system.workbench` views, layouts, `open-view` …, its own dockview | Two dockview hosts. |
| **Declarative UI** | `render.core` json-render `SpecStore`, `render.view.react` `SpecRenderer` | `system.a2ui` catalog and surfaces | |
| **Wiring** | context bag + `Workspace` adapters (`getWorkspace(ctx)`) | `client.core` singletons installed at boot; kernel extension references | |
| **Identity / access** | none | `system.security` principals, grants, Biscuit capabilities | Neither family filters files by user. |

## 3. Contradictions with the ADRs

- **[commands-exposures-and-agents](../adr/2026-11-21-commands-exposures-and-agents.md), decision 1
  ("one command model", declared in OpenAPI).** All 0.9 commands (`files:*`, `platform:*`,
  `dock:*`, `spec:*`, `settings:*`, `workspace:*`) are `shared-commands` string keys with no
  OpenAPI operation, no exposures and no catalogue entry.
- **[a2ui-client-spec-layer](../adr/2026-11-20-a2ui-client-spec-layer.md), decision 1 (A2UI the
  only declarative UI layer; json-render rejected as a definition or wire layer).**
  `render.core`/`render.view.react` remain the json-render spec layer, in `packages/` (not the
  attic), published at 0.9.0/0.3.0. Only the import of json-render catalogs into A2UI
  (`system.a2ui` `importJsonRenderCatalog`) is in line.
- **[kernel-and-core-fragments](../adr/2026-11-20-kernel-and-core-fragments.md):**
  - decision 5 (secrets declared per fragment, in the vault): `workspace.core` `Secrets` keeps
    workspace-wide secrets in plain JSON files;
  - decision 3 (settings in `system.settings`, values in `system.profile`): `workspace.core`
    `Settings` and `platform:preference-*` are parallel stores;
  - decision 4 (files, explorer and MIME renderers are not core; the empty platform has no file
    UI): `workspace.core` ships a `files-fragment` with `files:*` handlers, and `mime.core` the
    `files:*` renderer slots, in `packages/`;
  - decision 1 (the kernel holds the `shared-slots`/`shared-commands` substrate): `kernel.core`
    depends on `shared-slots` only (packages/kernel.core/package.json:48); `shared-commands` is in
    `system.commands`. A small drift, not a conflict.
- **[fragment-manifest-and-extension-points](../adr/2026-11-18-fragment-manifest-and-extension-points.md):**
  extension points are declared per aspect in `fragment.<aspect>.jsonc`. The 0.9 family's slots
  are declared in code only and activated by `init(ctx)` for the backbone loader, which the
  platform no longer uses (README.md:157, `backbone.*` in the attic).
- **[platform-project-and-fragment-repositories](../adr/2026-11-19-platform-project-and-fragment-repositories.md):**
  - decision 1: shell-react "is then archived" and `workspace-vcs.core` "moves out to the VCS
    fragment". Shell-react still has nine live packages (last commit 2026-12-09) on the 0.9
    family; `workspace-vcs.core` is still in the attic, unused;
  - decision 2: `packages-attic/` is for "published packages the platform doesn't use". By that
    rule the platform-unused 0.9 packages in `packages/` (`workspace.*`, `shell.core`,
    `render.core`, `settings.core`, `mime.core`, `inline.core`) and `packages-react/`
    (`shell/settings/render/inline/ui.view.react`) belong there too, except what
    `createBrowserHostServices` needs **(inference)**;
  - decision 4 amendment: `mime.core` and `explorer.core` fold into `@statewalker/files.core` and
    are deprecated once it is published. `files.core` is not published, so both live on.
- **[runtime-portability](../adr/2026-12-03-runtime-portability.md):** no contradiction found.
  `workspace.core` works over any `FilesApi`; the browser parts are in `.browser` packages.

## 4. Unused or nearly unused

Inside the platform (kernel, fragments, apps):
- **unused**: `workspace.core`, `workspace.browser`, `shell.core`, `render.core`,
  `settings.core`, `mime.core`, `inline.core`, `ui.view.react`, `shell.view.react`,
  `settings.view.react`, `render.view.react`, `inline.view.react`; `platform.core` only as a
  transitive dependency;
- **one function used**: `platform.browser` `createBrowserHostServices`; its default
  `initPlatformWeb` and the seven `register*Browser` exports are unused here;
- **dead surface**: `platform.core` `setCommands`/`removeCommands` (deprecated no-ops);
  `workspace-vcs.core` (no importer anywhere); the `webrun-builder` re-export from
  `workspace.core` (sandclaw and shell-react use it through `workspace.core` or not at all;
  not checked per symbol).

In other projects: only sandclaw and statewalker-shell-react use any of it. `kernel.core`,
`client.core`, `files.core` and the fragments have no user outside the repository.

## 5. Implications for the porcelain layer

- **`workspace.core` already has the porcelain's skeleton**: `Workspace`/`Project`/`Resource` as
  adapter hosts with a level-keyed registry, typed resource adapters (`TextAdapter`,
  `JsonAdapter`), project natures and builders. What it lacks against #699's direction: identity
  (no user, no access filtering), the composite mount table (one `FilesApi` per workspace), the
  vault, and any link to the kernel (manifests, `system.commands`, extension points)
  **(inference)**.
- **The kernel family already has the services the workspace level must expose**: settings
  (`system.settings`), the vault (`system.profile`), access (`system.security`), commands, l10n.
  The porcelain should front these, not reimplement them: `workspace.core`'s `Settings`,
  `Secrets` and `files:*` commands are the parts to drop or re-point **(inference)**.
- **Files have to converge on one model**: `files.core`'s `file:///<mount>/<path>` URIs and
  `composeFiles` versus `workspace.core`'s single `FilesApi` with project-relative paths. A
  Resource over a mount-table workspace with the user's grants applied is the merge point
  **(inference)**.
- **The files fragment's 30 commands are the de facto Resource API today** (`read`, `write`,
  `stat`, `list`, `mime-type`, `editors-for`); editors reach files only through them via
  `client.core` `commands.call`. Resource adapters (text, JSON, AST, thumbnail) could be served
  through the same commands or replace them; `editors`/`file-types` points map onto
  adapter/view registrations **(inference)**.
- **`client.core` has no workspace, files or secrets entry.** Making the porcelain "the main
  API" means adding it there (the facade fragments import), or a sibling facade
  **(inference)**.
- **Release impact**: `workspace.core` 0.9.0 has external users (sandclaw on `^0.7.0`,
  shell-react on `^0.9.0`). A breaking redesign means a 0.10/1.0 line plus migration of those
  consumers, or a new package name with `workspace.core` sent to the attic and deprecated
  **(inference)**. `workspace-vcs.core` (git history per project) and attic `explorer.core` are
  the starting material for Project history and the explorer on the porcelain.
- **Cleanup list candidates**: move the platform-unused 0.9 packages and views to the attic or
  deprecate them; extract `createBrowserHostServices` so `app-shell.browser` stops pulling in
  `workspace.core`; remove the duplicated `platform:pick-directory`; publish `files.core` and
  deprecate `mime.core`/`explorer.core` per the ADR; rename one of the two `Settings` types.
