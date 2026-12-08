# How should the files prototype become packaged application fragments?

Research for [statewalker-root#611](https://github.com/statewalker/statewalker-root/issues/611),
2026-12-08. Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Sources

- **statewalker-platform**, branch `claude/theia-prototype-platform-vpyk2a` at `95f4efb`
  (statewalker/statewalker-platform#148, open): `apps/files/` (README, `application.json`,
  `platform.json`, `package.json`, `scripts/`, `src/`, the five fragments under `fragments/`),
  `apps/notes/scripts/build.mjs`, `apps/README.md`, `README.md`, `fragments/README.md`,
  `fragments/system.workbench/README.md`, `packages/client.core/README.md`,
  `packages/fragment-build.node/README.md`.
- **The platform ADRs** in [`../adr/`](../adr/), and the issues
  [statewalker-root#210](https://github.com/statewalker/statewalker-root/issues/210) (the human's
  decisions of 2026-12-04 on integration fragments),
  [statewalker/statewalker-platform#68](https://github.com/statewalker/statewalker-platform/issues/68)
  (the minimal platform and its template app), read through the REST API on 2026-12-08.
- **npm**, 2026-12-08: `@statewalker/mime.core` 0.9.0 and `explorer.core` 0.9.0 (statewalker-platform),
  `file-mounts.core` 0.1.0 and `file-panels.core` 0.2.0 (sandclaw); `files.core`, `files.view.react`
  and `fragment-files` are free.
- **The Theia prototype**, statewalker-shell-theia at `4729811`: `README.md`,
  `packages/theia-files-mounts/README.md` (its mount types).

## Answer

Turn the prototype into **one integration fragment repository, `statewalker-fragment-files`**, that
holds the files fragment and its libraries, and **move the editors out as fragments of their own**
that contribute to its `editors` point. The application itself (brand, baseline, layout) becomes a
thin app made from the platform's **template app** (statewalker-platform#68), which today does not
exist; that is the first blocker, because apps/files borrows apps/notes' build, launch, boot and
ServiceWorker by relative imports.

The prototype already has the right *shape*: client halves only, one owner of the `editors` and
`file-types` points, editors contributing by data alone, everything through commands on the bus.
What it lacks is the *packaging* the ADRs require: fragment repositories, ids that never change,
no source imports between fragments, archives built by the fragment tool, published libraries named
by the package rule, and a server half (or a port) for anything other than the browser's storage.

## 1. What exists today

| Piece | Where | What it is |
|---|---|---|
| `org.statewalker.files` | `apps/files/fragments/files/` | client half only (`fragment.jsonc`: `"aspects": { "client": {} }`); opens `editors` and `file-types` (`fragment.client.jsonc:12-99`); 29 commands, 54 menu entries, 9 dialogs, 9 keybindings, 3 views (explorer, panel, properties), a `FilesTree` catalog component, a settings page; holds the mounts (`client/files.ts`: OPFS folder `org.statewalker.files`, `files.ts:37`, plus memory) |
| `org.statewalker.text-editor`, `.markdown`, `.portable-text`, `.image-viewer` | `apps/files/fragments/<name>/` | client halves contributing to `org.statewalker.files/editors`; each declares its own `save` command (text, markdown, portable-text) |
| The application definition | `apps/files/application.json` | id `org.statewalker.apps.files`, brand, `baseline` (the five fragments), `layout.zones.left` |
| The shell | `apps/files/platform.json`, `src/boot.ts`, `src/main.tsx` | the import-map shared modules (React, dockview, `ui.view.shadcn`, `client.core`, `system.a2ui`) and a boot trimmed from apps/assistant's (`boot.ts:1-11`) |
| Build and launch | `apps/files/scripts/build.mjs:5-7`, `launch.mjs:8-12`, `app-root.mjs:1-6` | apps/notes' scripts run on apps/files' folder through `STATEWALKER_APP_ROOT`, "until a template app holds them (statewalker/statewalker-platform#68)" |

The app also imports apps/notes' sources directly: `src/boot.ts:97` (`../../notes/src/app-points.js`),
`src/main.tsx:17` (`fragment-servers.js`), `src/fragments-sw.ts:4` and `src/fragment-shard.ts:4`.

## 2. Where the prototype breaks the ADRs

| # | Constraint | Source | The prototype |
|---|---|---|---|
| B1 | A high-level fragment has its own repository `statewalker-fragment-<name>`, its own CI and releases | [platform-project-and-fragment-repositories](../adr/2026-11-19-platform-project-and-fragment-repositories.md) decision 4 (l. 29-33); [kernel-and-core-fragments](../adr/2026-11-20-kernel-and-core-fragments.md) decision 4 ("Files, explorer, mime renderers and web apps are not core. They move to fragment repositories", l. 47); #210 decision 3 ("Files is one fragment, `statewalker-fragment-files`") | all five fragments live inside `apps/files/fragments/` of the platform repository, which `apps/README.md:3` says holds private demos that "are never published" |
| B2 | The fragment id is `org.statewalker.fragment-<name>`, reverse-domain, **never changes** | 2026-11-19 decision 4; [fragment-manifest-and-extension-points](../adr/2026-11-18-fragment-manifest-and-extension-points.md) decision 1 (l. 21) | `org.statewalker.files`, `org.statewalker.text-editor`, … The id is already baked into data: the OPFS folder (`files.ts:37`), settings keys (`settings.of(FILES)`, `files.ts:40`), saved layouts (`org.statewalker.files/explorer`), `editor.associations` values naming editors, and the point id `org.statewalker.files/editors` other fragments write in their manifests. Renaming is free only before the first release |
| B3 | On the client, fragments reach each other only through commands (and extension references, scoped to the point's owner) | [fragments-with-wrangler-server-halves](../adr/2026-11-17-fragments-with-wrangler-server-halves.md) Consequences ("On the client, fragments call each other only through commands"); 2026-11-20 kernel ADR decision 2 | `markdown` imports `../../text-editor/client/editor/codemirror.js`; `portable-text` imports `../../text-editor/client/editor/session.js`; a portable-text test imports `../../files/client/seed.js`. Each copies `ViewPanel` by shape (`files/client/panel.ts:1-3`, `text-editor/client/editor/panel.ts:1-3`) because `system.workbench/client` is not a shared module (`platform.json` lists only `system.a2ui`) |
| B4 | Archives are built by the fragment tool; `fragment.config.ts` may generate the manifests, the generated JSON is the contract | 2026-11-18 manifest ADR decision 2; `packages/fragment-build.node/README.md` | hand-written `.jsonc` (the files aspect file alone is 2,634 lines), packed by apps/notes' `build.mjs` as `dist/archives/<id>/`; no fragment is built by `fragment-build` |
| B5 | Contracts between fragments carry only cloneable values and streams | [fragment-host-and-routing](../adr/2026-11-21-fragment-host-and-routing.md) decision 4 (l. 33) | `read`/`write` move whole files as `text` or `base64` JSON (`apps/files/README.md:39-40`): fine on the bus, but no stream, so large files are held whole three times (bytes, base64, editor) **(inference)** |
| B6 | Declared dependencies | 2026-11-18 decision 4 ("Contributing needs no dependency on the owner") | editors contribute without `requires`, which is correct; but they *call* `org.statewalker.files/read` and `write`, so they cannot work without it. Nothing in their manifests says so: `requires` is empty in every `fragment.jsonc` (inference: they should require `org.statewalker.fragment-files` with a range, or declare the point owner as an optional dependency the consent screen shows) |
| B7 | React only in the shell; non-React UI only as an iframe app | [react-only-shell-with-shared-modules](../adr/2026-11-18-react-only-shell-with-shared-modules.md) decision 1, Consequences | CodeMirror and the PortableText editor run inside React components (a DOM library under React, not a second view technology). Not a break (inference), but the ADR names Theia/VS Code views as iframe-only, so a Monaco or Theia editor would have to be an iframe app |
| B8 | A2UI is for UI from an agent or a server half; "rarely a static surface declared by a client half"; hand-written views are plain React | [a2ui-client-spec-layer](../adr/2026-11-20-a2ui-client-spec-layer.md) decision 1 | the Explorer and File Properties are client-made surfaces of origin `user` (`explorer.tsx:1-5`, `properties.tsx:1-4`). Allowed as the rare case; the UI-objects doctrine (note [ui-models-subscribers-a2ui](ui-models-subscribers-a2ui.md)) changes how they should be built |
| B9 | Overlap with published file packages | 2026-11-19 decision 3 (sandclaw's `file-mounts.core`, `file-panels.core` "become fragments"); statewalker-platform `README.md` table (`mime.core`: "Chooses a viewer for a file by MIME type; `files:open`") | the prototype re-implements mounts, panels and MIME dispatch from scratch; `mime.core` (platform, published) and `explorer.core` (attic) are not used |

What the prototype gets right and should keep: the editors are separate fragments contributing data
only (#210 decision 3 asks exactly for "a viewer/editor extension point by MIME type"); a
data-only fragment can add an editor (`apps/files/README.md:28`, tested); every action is a
command; views are workbench `multiple` views keyed by URI; settings are a `system.settings` page.

## 3. The target

### 3.1 Fragments and repositories

| Fragment id | Repository | Holds | Server half |
|---|---|---|---|
| `org.statewalker.fragment-files` | `statewalker-fragment-files` | the explorer, file panels, properties, the 29 commands, the `editors`, `file-types` and (new) `mount-types` points, the browser mounts (OPFS, memory) | optional, later: a fragment DO serving a FilesApi (see [files-on-cellb-workerd](files-on-cellb-workerd.md)) |
| `org.statewalker.fragment-text-editor` | `statewalker-fragment-text-editor` | CodeMirror editor, and the shared CodeMirror setup the Markdown editor reuses | none |
| `org.statewalker.fragment-markdown` | `statewalker-fragment-markdown` | Markdown editor, preview, outline; PortableText rich-text editing of `.md` | none |
| `org.statewalker.fragment-image-viewer` | `statewalker-fragment-image-viewer` | images | none |

Two choices in this table are open and should go to the human with the first ticket:

- **Four repositories or one "editors" repository.** The ADR says one repository per *high-level*
  fragment. Text, Markdown and image editors are small, release together and share CodeMirror. A
  `statewalker-fragment-editors` repository holding several fragments breaks the letter of the ADR
  but not its reason ("fragments release on their own schedules", 2026-11-19 Considered options)
  **(inference)**. Recommended: merge Markdown and PortableText into one `fragment-markdown`
  (both edit `.md`) and keep text and image apart, so three editor repositories, or amend the ADR
  for a family repository.
- **Where the explorer lives.** Kept inside `fragment-files` (as #210 decided: files is *one*
  fragment). The explorer, panels and properties are not separate fragments.

The demo itself stays in statewalker-platform `apps/files`, now holding only `application.json`,
its brand and tests, and installing the fragments from their published archives (like apps/notes
installs `notes-export` from its catalog `archives/index.json`).

### 3.2 Published packages

The root `CLAUDE.md` rule ("Package names": `@statewalker/{domain}.{aspect}[.{modifier}]`, aspect
required) and the ADR rule (`@statewalker/fragment-<name>`, further packages
`@statewalker/fragment-<name>.<aspect>`) disagree for the fragment package itself: `fragment-files`
has no aspect. Proposed reading, to be confirmed by the human:

| Package | Holds | Runs |
|---|---|---|
| `@statewalker/files.core` | the pure parts tested in Node today: file URIs, MIME by name, editor ordering and default editor (`model.ts`, `default-editor.ts`), transfer plans and free names (`transfers.ts`, `panel-model.ts`), the mount table over `CompositeFilesApi` | anywhere (`.core`: no DOM, no Node) |
| `@statewalker/files.browser` | OPFS and File System Access mounts (`webrun-files-browser`), the seed | browser |
| `@statewalker/files.view.react` | the tree, the file panel, the properties view, as components given a model (no `client.core` import) | React |
| `@statewalker/fragment-files` | the built fragment folder (manifests, `client/index.js`, CSS, `openapi.json`) and its content-hashed archive, for hosts and app catalogs | — |

The editors follow the same split only where a library is useful to others
(`@statewalker/editor-text.view.react`, CodeMirror setup), else they publish only their
`@statewalker/fragment-<name>` archive package. `mime.core` and `explorer.core` either become the
`files.core` above (a major version, same names: the cheaper path for their npm users) or are
deprecated in its favour; `file-mounts.core` and `file-panels.core` (sandclaw) are the material for
`files.core`'s mounts and panels, not a second implementation. That choice is the human's
(2026-11-19 decision 3 already says sandclaw's two packages "become fragments").

### 3.3 Where the FilesApi and mounts live

- **In the packages**, not in the fragment: the mount table, mount *types* and the composite
  FilesApi are `files.core` (portable), the browser backends `files.browser`. The fragment's client
  half wires them to settings and the vault. This is what lets the same mounts run in a server half
  (CellB, workerd) and in the browser.
- **Mount types become an extension point**, `org.statewalker.fragment-files/mount-types`
  (`{ id, title, configSchema, secrets?, reference }`, the reference a module export building a
  FilesApi). The Theia prototype has memory, browser storage, local folder and S3 types
  (`theia-files-mounts/README.md:5-11`) plus an HTTPeers mesh; the platform demo has two fixed
  mounts. S3 keys go to `system.profile`'s vault through the fragment's `secrets` declaration
  (kernel ADR decision 5).
- **A remote mount** is a FilesApi over the fragment's own server half
  (`servers.of(id).fetch`, `client.core` README l. 78) or over a peer's, through
  `webrun-files-http`'s client stub; the route table decides where it lives
  ([route-table-and-discovery](../adr/2026-11-21-route-table-and-discovery.md) decision 1). Details
  in [files-on-cellb-workerd](files-on-cellb-workerd.md).
- **Editors never see a FilesApi.** They read and write through the files commands (the prototype
  already does this), extended with a streamed form for large files: `read`/`write` return or take a
  `ReadableStream` on the bus (cloneable, as fragment-host-and-routing decision 4 allows), or a
  `url` under `/fragments/org.statewalker.fragment-files/files/<path>` the editor fetches.

### 3.4 The application definition and the template app

- `application.json` stays the app's only own file besides brand assets: `id`, `brand`, `baseline`
  (now the new ids, each with a version range: today it lists bare ids), `layout`. Adding version
  ranges to `baseline` is a kernel change (inference: the lifecycle ADR's "one version per fragment
  id per host" and consented installs need a range to pick an archive from a catalog).
- The **template app** of statewalker-platform#68 (item 4, still open) is the missing piece: the
  build, launch, boot, ServiceWorker and shard scripts apps/files and apps/assistant borrow from
  apps/notes. Proposed form: a package `@statewalker/app-shell.browser` (or `platform.app`) holding
  `boot` (the core fragments and the baseline install), the build (`build.mjs`), the launch
  configurations and the ServiceWorker/shard entry points, with an `apps/template/` folder
  ("start an application in five steps", #68 acceptance) that uses it. apps/files then shrinks to
  `application.json`, `platform.json` and tests.
- The **app catalog** (`archives/index.json`) lists fragments by id, version and archive hash; the
  files app's catalog pulls the published `@statewalker/fragment-*` archives instead of building
  sibling folders.

### 3.5 Versioning and upgrades

- Each fragment repository releases through its own `ci.yml` with changesets (root `CLAUDE.md`,
  "Releases only through CI"); its `engines.platform` follows statewalker-platform's
  `platform.json` `version` (`0.1.0` today) and the shared modules' ranges.
- The point schemas are the fragment's public contract. A breaking change of the `editors` entry
  shape is a major version of `fragment-files`, and editors declare `requires:
  { "org.statewalker.fragment-files": "^1" }`. Extensions written against an old schema stay dormant
  and are re-validated when the owner arrives (2026-11-18 decision 4), so a schema change must stay
  additive within a major version.
- Upgrades follow [fragment-lifecycle](../adr/2026-11-20-fragment-lifecycle.md) decision 3: no data
  migration is needed while there is no server half; the OPFS folder name and settings keys are
  data, so they move with the id only once (B2), before the first release.

## 4. Work items

Ordered bottom-up; each is one ticket.

1. **Template app and shared app scripts** (statewalker-platform#68 item 4). Goal: apps stop
   importing apps/notes. Files: a new package holding boot, build, launch, ServiceWorker and shard
   entries; `apps/template/`; apps/notes, apps/assistant and apps/files switched to it. Acceptance:
   `grep -r "../../notes" apps/files apps/assistant` is empty; each app starts with one command per
   launch configuration; existing e2e suites green.
2. **Share the workbench client API.** Goal: no copied `ViewPanel` types. Files: `platform.json`
   shared list (`@statewalker/system.workbench/client` types, or `ViewPanel` moved into
   `client.core`). Acceptance: the five fragments import `ViewPanel` from one module; the build
   leaves it external.
3. **Decide names and ids** (human). Goal: confirm fragment ids `org.statewalker.fragment-*`, the
   package names of §3.2, one or several editor repositories, and the fate of `mime.core`,
   `explorer.core`, `file-mounts.core`, `file-panels.core`. Acceptance: decisions recorded on the
   ticket and, if the ADR changes, an amendment to 2026-11-19.
4. **Rename ids and remove cross-fragment imports** (in apps/files, before moving). Goal: B2 and B3
   fixed while everything is still in one repository. Files: every `fragment.jsonc`, the point id in
   editor manifests, `FILES`/`OPFS_FOLDER`, tests; CodeMirror setup moved into the text editor's
   own package or duplicated; the PortableText close dialog using its own decision helper.
   Acceptance: no `../../<other fragment>/` import (a lint rule or test); e2e green under new ids.
5. **`files.core` and `files.view.react` libraries.** Goal: the pure model and views as packages.
   Files: `model.ts`, `default-editor.ts`, `panel-model.ts`, `transfer.ts`, the mount table;
   tests moved from `apps/files/tests/files-model.test.ts`, `files-panels-model.test.ts`.
   Acceptance: Node tests run in the package; the fragment imports only the packages and
   `client.core`; reconciled with `file-mounts.core`/`file-panels.core` per item 3.
6. **Build fragments with `fragment-build`.** Goal: content-hashed archives from the fragment tool,
   manifests optionally generated (`fragment.config.ts`, commands' schemas from Zod). Acceptance:
   `fragment-build ./fragment` produces an archive the kernel installs; the generated JSON equals
   today's manifests modulo ids.
7. **Create `statewalker-fragment-files`** (org admin creates the repository; human step). Goal:
   the files fragment and its packages leave statewalker-platform. Files: `repos.json`,
   `subjects/subjects.json`, `docs/projects.md` in root; CI baseline; history carried over with
   `git subtree split` or `git filter-repo` where possible. Acceptance: the repository releases `@statewalker/files.*` and
   `@statewalker/fragment-files` through CI; apps/files installs the published archive.
8. **Editor fragment repositories.** Same as 7 for the editors (one or several per item 3), each
   with `requires` on `fragment-files`. Acceptance: a data-only `.demo` editor fragment still works
   (the existing e2e); uninstalling an editor leaves the others working; the dormant-extension case
   (editor installed before files) is tested.
9. **Mount types point and the vault.** Goal: user-defined mounts (memory, OPFS, local folder, S3,
   remote) as in the Theia prototype. Files: `fragment.client.jsonc` (`mount-types` point, a mounts
   settings page), `files.browser`. Acceptance: an S3 mount with keys in the vault; a mount whose
   type's fragment is missing shows as unavailable, not fatal.
10. **Streamed `read`/`write`.** Goal: B5. Acceptance: a 200 MB file opens in the image viewer and
    copies between mounts without being held whole (a test measuring heap or chunk count).
11. **Agent and HTTP exposures.** Goal: the commands the catalogue should offer (`list`, `stat`,
    `read`, `write` as `agent` read/write, `http` where a server half exists), per
    [commands-exposures-and-agents](../adr/2026-11-21-commands-exposures-and-agents.md); today none
    of the 29 commands has an `exposures` entry. Acceptance: `.well-known/openapi.json` lists them;
    an agent session lists files and reads one under Ask.
12. **Conventions ADR for integration fragments** (#210 decision 4: "after the first fragment").
    Goal: record what files taught: point ownership, editor contracts (`save`, dirty, close veto),
    `requires` for command callers, naming. Acceptance: ADR in `subjects/platform/adr/`, linked
    from #210.

## 5. Risks

- **Ids and data.** Any user data written under `org.statewalker.files` (OPFS, settings, layouts)
  is orphaned by the rename; fine for a demo, not after a release. Rename first (item 4).
- **The template app is shared infrastructure.** Three apps depend on apps/notes' scripts; moving
  them changes every e2e suite at once. Do it alone, before anything else.
- **Shared module drift.** Each fragment repository pins `engines.platform`; a React or dockview
  upgrade in the shell is a platform version change every fragment repository must follow
  (react-only-shell ADR, Consequences). With four or five repositories this is real release work.
- **Bundle weight.** CodeMirror and PortableText are bundled per fragment; with editors in
  separate fragments, shared CodeMirror code may be loaded twice unless it becomes a shared module
  or one fragment owns it (inference).
- **Two implementations of the same domain.** Without item 3's decision, `mime.core`,
  `explorer.core`, sandclaw's `file-*.core` and the new `files.core` coexist on npm.
- **Repository creation is a human step** (#210 Agent Brief), and each new repository joins the CI
  baseline and merge gate.
