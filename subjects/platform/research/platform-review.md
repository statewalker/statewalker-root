# Platform review: a minimal core, everything else fragments, one structure per module

Research for [statewalker-root#836](https://github.com/statewalker/statewalker-root/issues/836), 2026-12-17,
read at statewalker-platform `main` `890c4f2` (the end of the split, #759). The decision this note
feeds is the ADR [minimal-core](../adr/2026-12-17-minimal-core.md). Statements marked
**(inference)** are this note's reasoning, not something read in the code.

**Scope:** every `core.*` package, `ui.view.shadcn`, the platform model's fragments in `fragments/`
(`system.{l10n,workbench,files,explorer,s3}`, `org.statewalker.*` and their sidecars), and
`apps/platform-model`. The legacy line (`kernel-legacy.core`, `workspace.core`, `app-shell.*`,
`client.core`, `fragment-build.*`, `host-*`, `platform.*`, `system-legacy.*`, the old `system.*`
fragments and `apps/{notes,assistant,sandbox,template}`) is out of scope: #760 removes it as #763
migrates its users.

**How it was read:** every package's `package.json`, sources, tests and README; for each export,
a grep of its importers in `packages/`, `packages-react/`, `fragments/` and `apps/` (no
`node_modules`, no `dist`). "Dead" means no importer outside the module itself.

## Short answer

- **The structure is already nearly uniform.** Every module has `README.md`, `package.json`,
  `src/`, `tests/`, `tsconfig.json`, `tsdown.config.ts`, `vitest.config.ts`; the `package.json`
  fields, the eight scripts, the `exports` conditions and the configs are the same byte for byte
  but for a handful of deviations (§3). What is not uniform is the **description**: every README
  but `ui.view.shadcn`'s has no sections, most are a title and a copy of the `package.json`
  description.
- **The core is too wide.** Of the 15 `core.*` packages, 9 are what every application needs and
  no fragment can provide. The others carry one fragment's code (`core.storage-s3`,
  `core.code-editor.browser`), the page's code (`core.vault`, half of `core.runtime-storage`),
  tooling (`core.app-shell.node`) or an optional transport (`core.edge-peers`). Inside the core,
  three things leak in from fragments: S3 into the kernel's types and into every host, the
  explorer's and files' views and the settings dialog into the page package, and app names into
  the browser host.
- **The page package inverts the layers.** `core.workbench.view-shadcn` depends on three
  fragments (`system.explorer`, `system.files`, `system.workbench`) and draws their views; it also
  hand-builds a menu bar, toasts, a modal, tabs and selects that `ui.view.shadcn` provides.
- **Redundancies are small and local:** base64 four times, two homes for the A2UI types and for
  `Kv`/`FilesSpec`/`S3Connection`, one editor view written three times, `locate`/`kindOf`
  twice, two Markdown renderers, two `Level`/`Access` type families with different meanings.
- **Naming:** ids, packages, folders and command/adapter keys follow the ADRs. View names,
  surface ids, workbench menu ids, settings groups and setting keys do not (bare names, camelCase),
  and neither the kernel nor a test checks them.

## 1. Per module

"Core?" answers: is it what every application needs and no fragment can provide (#836, goal 1)?

### 1.1 Libraries (`packages/`, `packages-react/`)

| Module | Purpose | Core? | Dead code and redundancy | Structure |
|---|---|---|---|---|
| `core.kernel` | the porcelain: tokens and keys, the registry, Workspace / Project / Resource, the fragment format, the catalog, the runtime's tokens, client attach | **yes** | `src/a2ui.ts` is used only by `core.a2ui`'s re-exports (move it there); `S3Connection` and `FilesSpec.s3` (`storage.ts:15-34`) are S3 in the kernel; `ResourceAccess` repeats `core.access`'s `Access`, and the token `Access` reuses that name; `mimeOfName`, `TOOL_EXPOSURES` exported but internal | two entry points (`.`, `./views`); no tests of keys, json-schema, catalog (covered by the app's tests) |
| `core.access` | Biscuit tokens, the authorizer, path rules, redaction | **yes** | `PathMode`, `ROLE_LEVEL` dead; `RANK` twice inside (`index.ts:151`, `paths.ts:66`); `Level` (read/write/admin) is the kernel's `CommandAccess` under another name, while the kernel's `Level` means workspace/project/resource | logic in `index.ts` (elsewhere a barrel); no boundaries test |
| `core.a2ui` | the A2UI builders fragments write views with, the `editor` view, the client-half contract | **yes** (the fragments' view-authoring surface) | `CATALOG`, `card`, `treeRow` dead (`TreeRow` is never registered by the page); the five re-exported A2UI types are declared in the kernel; the editor view object is written three times by fragments (§2) | no behaviour tests |
| `core.app-runtime` | the cells (runtime, fragment instance, profile), RPC, the view hub, the runtime-provided adapters (settings, vault store, access, page files) | **yes** | 15 exports no one outside uses (`FORMAT_VERSION`, `RuntimeExport`, `dropTables`, `METHODS`…); `Subscriber`, a test client, ships in the main entry; it re-exports the kernel's `View`/`ViewRef` and six fragments import them from here, so they depend on the runtime for a kernel type; `runtime-views.ts:27-41` rewrites ids for one renderer | doc comments cite paths that no longer exist (`env.ts:3`, `rpc.ts:4`, `fragment-cell.ts:3`, `profile-cell.ts:10`); the runtime cell is tested only from the app |
| `core.runtime-storage` | the kv store, the files-backend registry (`sqlite` built in), page storages served over FilesRpc, vault requests on the same channel | **partly** | kv and the backend registry are the app runtime's internals; page files are the page's; `PAGE_BACKENDS`, `encode`, `decode` dead; a private base64 (`page-files.ts:37-40`); re-exports `Kv` and `FilesSpec`, imported from both homes | `sideEffects: false` though importing it registers `sqlite` |
| `core.vault` | the page's vault crypto (WebCrypto), and the vault agent | **no**: only the page runs it | `b64` duplicates the kernel's base64 without its chunking | empty `dependencies`; no crypto test |
| `core.storage-s3` | registers the `s3` files backend; a DOMParser shim | **no**: storage, the s3 fragment's | `describeS3Error`, `installDomParser` dead as exports; imported for its side effect by `core.host.node` (`local-host.ts:12`) and `core.host.workerd` (`worker.ts:20`, `fragment-worker.ts:14`), so every host carries S3; `system.s3` imports only a type it could take from itself | no boundaries test |
| `core.edge` | the HTTP edge: login, token check, public API, content route, WebSockets, MCP | **yes** | `mcp` export internal; `apps/platform-model` declares it without importing it; its configuration (`AUTH_*`, `DEBUG_API`) is typed in `core.app-runtime`'s `Env` | MCP untested here |
| `core.edge-peers` | the edge over HTTPeers | **no**: an optional transport | used by one app test only | — |
| `core.host.node` | the in-process host over fake DO storage; the `node` backend | **yes** (host seam) | imports `core.storage-s3`; the connection-kind switch and the admit-then-serve sequence are written again here and in `core.host.workerd` and `core.edge` (`local-host.ts:38-49,150-163`, `worker.ts:66-85`, `edge.ts:122-142`) | `sideEffects` a list (registrations) |
| `core.host.workerd` | the Worker shells, the Cloudflare configuration | **yes** (host seam) | imports `core.storage-s3`; `FRAGMENT_ENTRYPOINT`, `WranglerConfig`, `cellEnv` internal | subpath `./worker` maps to `workers.ts` beside a `worker.ts`; stale comments (`cloudflare.ts:3`) |
| `core.host.browser` | the `opfs` and `local` backends, picked-folder handles | **yes** (host seam) | app names inside: IndexedDB `"platform-model-handles"` (`folder-handles.ts:11`), OPFS prefix `pm-` (`backends.ts:17`) | — |
| `core.app-shell.node` | an app's build (Rolldown, Tailwind), the Cloudflare entry, Node WebSocket glue, file-backed DO storage | **no**: tooling | `fileDoStorages` copies `db-sqlite-do/fake` with a path; `catalogFragments` unused; hardcodes one app's file names | `@types/node` from `catalog:platform` |
| `core.code-editor.browser` | CodeMirror for fragments' client halves | **no**: used by `system.files` and `fragment.markdown` only | `revealLine` dead, `languageSupport` internal; its colours live in the app's CSS (`web/styles.css:180-212`); `basename` repeats the kernel's `nameOf` | — |
| `core.workbench.view-shadcn` | the browser page: boot, transports, page storages, vault agent, the dock and chrome, **and** the explorer's and files' views and the settings dialog | **partly** | depends on `system.explorer`, `system.files`, `system.workbench` (layer inversion); `page.tsx:92-128,357-401` hardcodes fragments' titles, icons, a "notes" project and File-menu items; hand-made menu bar, toasts, modal, tabs, selects and checkbox where `ui.view.shadcn` has `Menubar`, `Sonner`, `Dialog`, `Tabs`, `Select` (`workbench.tsx:224,360`, `settings-dialog.tsx:107-160,316,328`, `files-components.tsx:896`); base64 again (`page-actions.ts:15`) | no `dev`, `test:watch`, `clean`; `author: null` |
| `ui.view.shadcn` (0.1.5, published) | shadcn/ui primitives, `cn`, `Icon`, `PointMenu` | **yes**, as the renderer's kit | `./fragment` entry and the `shared-registry` dependency dead; 8 components unused by anything (`Avatar`, `Collapsible`, `Resizable`, `ScrollArea`, `Separator`, `Tabs`, `Textarea`, `Tooltip`; the page should use `Tabs`); two shadcn generations mixed | tests in `src/internal/`; no `tests/`; `test --passWithNoTests`; name is the old grammar until its next release (`core.ui.view-shadcn`) |

### 1.2 Fragments (`fragments/`)

All twelve share one layout: `src/index.ts` (the fragment), `src/api.ts` (`ID` and tokens from
`${ID}`), `src/<role>.ts`, `src/assets/`, `tests/`; `exports` `.` and `./api`. The 22 sidecars
are identical but for their names and messages.

| Fragment | Purpose | Deviations and findings |
|---|---|---|
| `system.l10n` | the language and translation (`L10n`, `system.l10n/locale`) | none; translation keys (`menus.file.system.files/new-file`) are not `<id>/<local>` |
| `system.workbench` | menus, dialogs, notifications, theme, the settings dialog's model | bare surface ids `workbench`, `settings`; bare menus `view`/`file`/`edit`/`settings`/`toolbar`; bare group `appearance`; `*_TYPE` split between `state.ts` and `views.ts`; test `workbench.test.ts` |
| `system.files` | storage behind resources, ~35 commands, the text editor | setting keys camelCase (`confirmDelete`, `markdownEditor`) which the kernel's own key regex refuses (`core.kernel/src/keys.ts:9`) but does not check; hardcodes `org.statewalker.markdown/editor` (`index.ts:35`); a DOM client half without `./client` or a tsdown entry; `ops.ts`/`operations.ts`/`commands.ts` overlap; default storage spec twice (`adapters.ts:18`, `server.ts:27`); `nameOf` again (`server.ts:30` = `runtime-cell.ts:329`); `NAMES` maps MIME to a fake file name though `languageOf(uri, mime)` takes a MIME (`views.ts:37`) |
| `system.explorer` | explorer trees, panels, properties, mounts | bare surface ids `explorer`, `mounts`, `properties`; camelCase settings; groups under the files namespace; `locate`/`kindOf`/`Located` duplicate `system.files/src/ops.ts`; `views.ts` 939 lines; title "Files" as `system.files` |
| `system.s3` | S3 connections as projects, the storages page | bare `storages`; "The ID fragment's" (a botched rename, `api.ts:1,9`); a local `const ID = /regex/` (`commands.ts:36`) |
| `org.statewalker.markdown` | outline, HTML view, editor with preview, recent notes | view `html` bare; the key `${ID}/outline` names an adapter, a command and a memo; two Markdown renderers (`views.ts:38` regex, unescaped; `render.ts:57` marked); settings defaults in `server.ts` |
| `org.statewalker.image` | image viewer, meta and thumb views | views `meta`, `thumb` bare |
| `org.statewalker.pdf` | PDF viewer (EmbedPDF) | no l10n; DOM client without `./client`; "The ID" comment |
| `org.statewalker.javascript` | AST, minified, Markdown renditions of JS/TS | four bare views (`markdown` may clash); no l10n |
| `org.statewalker.portable-text` | rich-text Markdown editor | React client in `client/` (per the layout ADR) but mounted by `createRoot` per instance inside a DOM renderer, a second React tree beside webrun-views-react; own interpolation (`client/i18n.ts:5`), English-only; no sidecars |
| `org.statewalker.fsm-process` | process library and runs over a stand-in engine | fragment version `0.1.0` (others `1.0.0`); no l10n; menus in `commands.ts` |
| `org.statewalker.notes` | the notes demo (#831) | bare `notes` view and group; camelCase `copyButtons`; README and description in another style; only `fr` |

Contract tests: about twelve near-copies (`tests/contract.test.ts`, `files.test.ts`,
`workbench.test.ts`) that check only that commands are commands, so the bare names above pass.

### 1.3 `apps/platform-model`

It holds its application (catalog, `files` and `notes` data), three host entries, the page's
entry, a 615-line stylesheet, the runner (`scripts/run.ts`, 1208 lines) and 28 tests. Findings:

- **CSS that belongs to modules:** the code editor's palette (`web/styles.css:180`), the Markdown
  preview (`:214`), Portable Text (`:334-592`), the DockView theme (`:115`); and an `@source`
  through `core.workbench.view-shadcn/node_modules/…` (`:19`).
- **Generic code an app should not carry:** `web/cellb-host.ts` (the build expects every app to
  supply it), the Node dev server and the Node-request bridge in `scripts/run.ts:386-436`, written
  again in `scripts/cellb-server.ts:36-70`.
- **Tests of packages and fragments run through the app** (explorer, editors, access, edge, mcp,
  peers, runtime, sidecars, …): the modules' own tests are mostly boundaries tests.
- **The repository's architecture rules live in the app** (`test/architecture.test.ts`,
  `test/naming.test.ts`): they apply to the packages, not to the app.
- **Stale docs:** `ARCHITECTURE.md:53,457`, the README's sidecar path, `NOTES.md` (a dated log
  citing `src/model/`, `src/cells/`, … that no longer exist; two §20).

### 1.4 Repository docs

The root `README.md` describes the split as "so far `core.access`, `core.kernel`…", lists the
deleted `files.core` and `apps/files`, and its tree and dependency graph show neither the
`core.*` packages nor the new fragments. `fragments/README.md` describes the old line's twelve
core fragments; `packages-react/README.md` omits `core.workbench.view-shadcn`; `apps/README.md`
describes the legacy app shell.

## 2. Redundancies, one implementation each

| Concern | Copies | Keep |
|---|---|---|
| base64 | `core.kernel/src/base64.ts`, `core.runtime-storage/src/page-files.ts:37-40`, `core.vault/src/vault-client.ts:8`, `core.workbench.view-shadcn/src/page-actions.ts:15` | the kernel's (chunked) |
| A2UI types | `core.kernel/src/a2ui.ts`, re-exported by `core.a2ui` | `core.a2ui` |
| `Kv`, `FilesSpec`, `S3Connection` | declared in the kernel, re-exported by `core.runtime-storage` / `core.storage-s3`, imported from both | one home each (`S3Connection` with the s3 fragment) |
| rights levels | `core.access` `Level`/`Access`; `core.kernel` `CommandAccess`/`ResourceAccess` | the kernel's types (`CommandAccess`, `ResourceAccess`), which `core.access` imports; the kernel stays free of Biscuit **(inference)** |
| editor view object | `system.files/src/views.ts:92-126`, `org.statewalker.portable-text/src/views.ts:36-78`, `org.statewalker.markdown/src/views.ts:72-125` | one helper in `core.a2ui` beside `editorRef` |
| `locate`, `kindOf`, `Located` | `system.files/src/ops.ts:29,133,153`, `system.explorer/src/paths.ts:10,21,32` | `system.files/api` |
| `nameOf` | kernel `uris.ts:7`; a different one in `system.files/src/server.ts:30` and `core.app-runtime/src/runtime-cell.ts:329`; `basename` in the code editor | the kernel's, the other renamed |
| Markdown → HTML | `markdown/src/views.ts:38`, `markdown/src/render.ts:57` | `render.ts` (escapes) |
| message interpolation | `system.l10n/src/format.ts:12`, `portable-text/client/i18n.ts:5` | `system.l10n` |
| connection dispatch, admit-then-serve | `core.host.node`, `core.host.workerd`, `core.edge`, the app's `scripts/run.ts` and `cellb-server.ts` | one `connect(kind, port)` in `core.app-runtime` |
| fake DO storage on files | `core.app-shell.node/src/file-do-storage.ts`, `db-sqlite-do/fake` | `db-sqlite-do` (upstream) |
| contract tests | ~12 per-fragment copies | one repository architecture test |

No dead source file was found; the dead exports are listed per module above.

## 3. The target

### 3.1 The core's boundary

The core is what every application loads and no fragment can provide, and nothing else:

| Package | Why every application needs it |
|---|---|
| `core.kernel` | the porcelain and the fragment format every fragment is written against |
| `core.access` | the rights the runtime enforces on every call |
| `core.a2ui` | how a fragment describes its views and its client half |
| `core.app-runtime` | the app runtime and fragment-instance cells, with the runtime-provided adapters (settings, vault store, access, page files: [porcelain-layer](../adr/2026-12-16-porcelain-layer.md) decision 11), the kv store and the files-backend registry |
| `core.edge` | the one HTTP and MCP entry |
| `core.host.node`, `core.host.workerd`, `core.host.browser` | the host seams, one per runtime |
| `core.page.browser` (new, from `core.workbench.view-shadcn`, `core.vault` and the page half of `core.runtime-storage`) | the page's runtime without React: boot, transports, page storages, vault agent |
| `core.workbench.view-shadcn` (narrowed) | the page's renderer: dock, chrome, dialogs, on webrun-views-react and `ui.view.shadcn` |
| `ui.view.shadcn` (→ `core.ui.view-shadcn` at its next release) | the shadcn kit the renderer and fragments' client halves use |

Everything else moves out:

| Now | Goes to |
|---|---|
| `core.storage-s3` | `system.s3`, as its `./backend` entry; the application's host entries import it, as they import the `node`/`opfs` backends; no host imports it |
| `S3Connection`, `FilesSpec.s3` in the kernel | `system.s3/api`; `FilesSpec` keeps a backend name and an open options record |
| `core.code-editor.browser` | `system.files`, as its `./code-editor` entry (its two users already depend on `system.files`), with its colours as a stylesheet |
| `core.vault` | `core.page.browser` |
| `core.runtime-storage` | kv and the backend registry into `core.app-runtime`; page files split between `core.app-runtime` (the adapter) and `core.page.browser` (the hub) |
| explorer and files views, settings dialog in the page | the client halves of `system.explorer`, `system.files`, `system.workbench` (`client/`, React), registered into the page's webrun-views-react registry, not mounted with `createRoot` |
| fragment titles, icons, menu items in `page.tsx` | contributions of their fragments |
| `core.app-shell.node` | tooling; out of the core by its family (Waiting on human, §4) |
| `core.edge-peers` | an optional transport; where it goes depends on #834 (peer exposure, Waiting on human) |

Rules that hold the boundary (checked by the architecture test): a core package never depends on
a fragment (`system.*`, `fragment.*`); the core is a fixed list, a subset of the `core` family; any
other `core.*` package is a declared feature library with users beyond one fragment and its
dependants (none today); a host package imports only its own runtime's backends; React only in
`view-react`/`view-shadcn` packages and fragments' `client/`.

### 3.2 The layout of a core package

```
packages/core.<domain>[.<aspect>]/      (packages-react/ for view-react, view-shadcn)
  README.md            the template, §3.4
  package.json         name = @statewalker/<folder>; version, private, type "module", description,
                       bugs, homepage, author, license MIT, repository {directory}, exports, files
                       ["dist","src"], scripts (build, dev, test, test:watch, typecheck, clean,
                       lint, format), dependencies, devDependencies, sideEffects (false, or the
                       list of the files that register something)
  src/index.ts         a barrel (export … from) only
  src/<topic>.ts       the code; one file per subpath export, named as the subpath
  tests/<topic>.test.ts
  tsconfig.json  tsdown.config.ts (one entry per export)  vitest.config.ts
```

Every `exports` entry has `source`, `types`, `import`, `default`, a source file that exists and a
tsdown entry. Test helpers a consumer needs go to a `./testing` subpath, never the main entry.

### 3.3 The layout of a fragment

```
fragments/<id>/                         package @statewalker/system.<name> | @statewalker/fragment.<name>
  README.md            the template, §3.4
  package.json         as a core package; exports "." and "./api", "./client" only when other
                       code loads the client half, other entries for libraries it offers
                       (system.files/code-editor, system.s3/backend)
  src/index.ts         defineFragment({...}): id from api.ts, version "1.0.0", contributions
  src/api.ts           export const ID; every token and key built from ID; contract types
  src/<role>.ts        views, commands, server, adapters, state (one file per role)
  src/client.ts        a DOM client half; client/*.tsx a React one (the only JSX)
  src/assets/
  tests/contract.test.ts  (the fragment's behaviour; the naming rules are the repository's test)
fragments/<id>.l10n-<locale>/           a sidecar: src/index.ts (defineSidecar) + src/messages.json,
                                        exports "." only, no tests
```

Every key a fragment declares is `<id>/<local>` with `[a-z0-9-]` parts (`system.files/confirm-delete`):
commands, adapters, settings, settings groups, menus and items, surfaces, vault keys,
translation keys. View names are bare only when well-known (`text`), else `<id>.<name>`
([resource-views](../adr/2026-12-16-resource-views.md)). The kernel refuses the others at
assembly; today it checks only commands and adapters.

### 3.4 The README template

Every core package and fragment:

```markdown
# @statewalker/<name>

<One sentence: what it is. The same sentence opens package.json's description.>

## Provides
<exports or, for a fragment, its id, commands, adapters, views, settings, menus>

## Requires
<the packages or tokens it needs, and why>

## Use
<the smallest example>

## Test
<what its tests cover; the command>
```

A sidecar's README is the title and one line naming its host and locale. The repository's
`README.md` holds the map: one line per core package and fragment, generated from the
`description` fields and checked by the test.

## 4. Decisions that are the human's

1. **The tooling's name.** `core.app-shell.node` is build and dev tooling, not runtime. The
   [library-package-families](../adr/2026-12-14-library-package-families.md) ADR says `core` covers
   every library the platform ships. Recommended: a `devkit` family for tooling
   (`@statewalker/devkit.app-shell.node`), unpublished so free to rename; the ADR amended.
2. **`core.edge-peers`.** It waits on #834 (where peer exposure lives under an app runtime).
   Recommended: a library a peers fragment depends on, `system.peers` once #834 decides peer
   exposure, kept as it is until then.
3. **`ui.view.shadcn`'s rename** to `core.ui.view-shadcn` happens at its next release (the families
   ADR, §6); its unused components are kept (a kit), its dead `./fragment` entry removed in a minor.

## 5. The changes, in order

Each is one pull request in statewalker-platform, red/green, through the merge gate.

1. **Architecture test** (`tests/architecture.test.ts`): the layouts (§3.2, §3.3), the package
   fields and scripts, the exports' sources and tsdown entries, the README template, the core
   list and its dependency rule, key shapes. The rules not yet met are listed in the test as
   known exceptions, each naming the step below that removes it; the test fails when an exception
   is no longer needed, so the list only shrinks. The app's `architecture.test.ts` and
   `naming.test.ts` move here.
2. **Dead code and duplicates in the core:** the dead exports (§1.1), base64 once, the A2UI types
   in `core.a2ui`, `Kv`/`FilesSpec` one home, `Subscriber` to `./testing`, `View`/`ViewRef` from the
   kernel, stale comments, `sideEffects` right.
3. **S3 out of the core:** `core.storage-s3` into `system.s3/backend`, `S3Connection` into
   `system.s3/api`, the hosts without S3.
4. **Code editor into `system.files`** (`./code-editor`, its stylesheet), `revealLine` dropped.
5. **`core.runtime-storage` folded** into `core.app-runtime` (kv, backends) and the page.
6. **The page split:** `core.page.browser` (boot, transports, storages, `core.vault`) and the
   renderer; app names out of `core.host.browser`.
7. **Fragments' views out of the page:** the client-half contract gains React components
   registered into webrun-views-react; the explorer's, files' and settings views move to their
   fragments' `client/`; portable-text stops calling `createRoot`; titles, icons and menu items
   become contributions.
8. **shadcn in the renderer:** `Menubar`, `Sonner`, `Dialog`, `Tabs`, `Select`, `Checkbox` in
   place of the hand-made ones.
9. **Keys:** the kernel checks every key kind; settings in kebab-case; surfaces, menus, groups
   and view names under their fragment's id; the editor view helper; `locate` once; one Markdown
   renderer.
10. **The connection dispatch once** in `core.app-runtime`, used by the hosts and the edge.
11. **READMEs** in the template, the repository map, `fragments/`, `packages-react/`, `apps/`
    READMEs; `apps/platform-model`'s docs current; the modules' tests out of the app where a test
    catalog allows.

Steps 6 and 7 change what an app's page imports and what a fragment's client half looks like;
#763's migrations (notes, template, assistant, sandbox) follow them.
