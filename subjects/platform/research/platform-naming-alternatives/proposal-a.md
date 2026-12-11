# Proposal A: names and layout through the Eclipse / IntelliJ lens

Lens: Eclipse (OSGi bundles, features, products, p2 profiles and repositories, the `core`/`ui`
split, `org.eclipse.core.resources`) and the IntelliJ Platform (`plugin.xml`, `api`/`impl` modules,
the platform vs. IDE distributions). I keep their **structure** (one identity per unit, headless vs.
UI, contracts vs. implementations, features as data, products as thin definitions) and drop their
**Java-isms** (reverse-DNS ids, two manifests, package-level imports, fragments).

---

## 1. Principles

1. **One identity, derived mechanically.** The npm name, the unit/feature/application id and the
   folder name are three spellings of one string: `@acme/files.explorer` ⇔ `acme.files.explorer`
   ⇔ `units/files.explorer/`. *Why:* in Eclipse the bundle id, the project folder and the jar
   share one name, so nobody keeps a lookup table; drift between "package name" and "plug-in id" is
   a classic source of bugs and of confused docs.
2. **The npm scope is the namespace; no reverse-DNS.** A unit id is `<scope>.<name>`. *Why:* OSGi
   needed `org.eclipse.` because Java had no registry-owned namespace; npm scopes are owned and
   verified, so a second namespace would only make ids longer.
3. **Kind and aspect are read from the last segment, from a closed vocabulary.** Library aspects:
   `api`, `core`, `react`, `browser`, `node`, `workerd`, `tools`. Containers: `feature`, `app`. No
   reserved suffix ⇒ installable unit. *Why:* you must be able to tell from a dependency list what
   may pull React in and what is installable, without opening the package.
4. **Headless vs. UI is split at the library level; the unit stays one package.** (Eclipse
   `jdt.core` / `jdt.ui`.) A unit is the unit of versioning and install, so its client and server
   parts ship in one package as subpath exports (`./client`, `./server`); the React-free logic it
   wraps lives in a `.core` library. *Why:* two packages per unit would mean two versions for one
   install step; one package with lint-enforced entry points keeps React out of `./server`.
5. **Contracts apart from implementations** (IntelliJ `platform-api` / `platform-impl`). Unit
   authors compile against small `.api` packages with no dependencies; `.core` packages implement
   them. *Why:* units then do not bundle or pin the implementation, and the runtime can upgrade
   under them.
6. **Everything a unit declares is prefixed by its id.** Extension points, commands, settings
   keys, localization bundles, Durable Object classes: `acme.platform.workbench.views`,
   `acme.files.explorer.newFolder`. *Why:* Eclipse's single rule for `org.eclipse.ui.views`,
   `org.eclipse.ui.file.save` etc. makes ownership obvious and collisions impossible.
7. **Name by domain, never by generation or layer.** No `v2`, `next`, `new`, `legacy` in new
   names; the old generation keeps its old names, frozen. *Why:* the generation is temporary, the
   published name is forever.
8. **Features and applications are data.** Code-free packages holding a manifest. *Why:* Eclipse
   features and products, IntelliJ distributions: the thing that changes between "files app" and
   "notes app" is a list and a brand, not code.
9. **Runtime variants by conditional exports when the API is the same; a separate `.node` /
   `.workerd` / `.browser` package only when the API differs.** *Why:* npm resolves `"workerd"`,
   `"node"`, `"browser"` conditions natively; Eclipse needed *fragments* for this, npm does not.
10. **Publish late.** Packages stay `"private": true` until their API has been reviewed once, and a
    library is split out only when a second consumer exists. *Why:* names are cheap until npm has
    them, expensive afterwards.

---

## 2. Naming convention

### Grammar

```
package     := "@" scope "/" name
name        := domain ("." area)* "." suffix        -- libraries, features, apps
             | domain ("." area)+                   -- units (no reserved suffix)
domain/area := [a-z][a-z0-9-]*                      -- hyphens inside a word only: "a2ui", "rich-text"
suffix      := aspect | "feature" | "app"
aspect      := "api" | "core" | "react" | "browser" | "node" | "workerd" | "tools"
id          := scope "." name                       -- "@acme/files.explorer" -> "acme.files.explorer"
member-id   := id "." localName                     -- extension points, commands, settings, l10n
```

Rules: at most four segments after the scope; a unit's last segment may not be a reserved suffix
(the registry and the linter refuse it); the prefix `acme.platform.` is reserved for system units;
unscoped packages cannot be units (they have no namespace).

| Kind | Pattern | Examples |
|---|---|---|
| Contract library | `<domain>[.<area>].api` | `@acme/platform.api`, `@acme/workspace.api` |
| React-free library | `<domain>[.<area>].core` | `@acme/workspace.core`, `@acme/files.explorer.core` |
| React library / bindings | `<domain>[.<area>].react` | `@acme/workspace.react`, `@acme/ui.react` |
| Runtime-specific library | `….browser` / `….node` / `….workerd` | `@acme/platform.host.workerd`, `@acme/platform.shell.browser` |
| Build/dev tooling | `<domain>.tools` | `@acme/platform.tools` (bin: `acme`) |
| Installable unit | `<domain>.<area>[.<sub>]` | `@acme/platform.settings`, `@acme/files.editor.markdown` |
| Feature | `<domain>.feature` | `@acme/files.feature`, `@acme/platform.feature` |
| Application | `<name>.app` | `@acme/notes.app`, `@acme/assistant.app` |
| Starter | `create-app` | `@acme/create-app` (so `npm init @acme/app` works) |

Ids: unit `acme.files.explorer`, feature `acme.files.feature`, application `acme.notes.app`
(the suffix stays in the id, as p2's `….feature.group`, so a reader of a profile knows the kind).
Extension point `acme.files.explorer.editors`; command `acme.files.explorer.newFolder`; setting
`acme.platform.appearance.theme`; Durable Object class `Unit_acme_files_explorer`.

Why "workerd" and not "workers" or "cloudflare": it is the export-condition name bundlers already
use, and it covers every workerd-compatible host, not one vendor.

### URI schemes

Kept: `workspace://<user>`, `project://<project>`, `resource://<project>/<path>`. Kept too:
`resource+<adapter>://…` (the `+` form is the established "scheme over scheme" idiom, cf.
`git+https`), with one rule: `<adapter>` is the **local name** of an adapter registered through the
extension point `acme.platform.workspace.adapters`, and query parameters belong to the adapter
(`resource+image://foo/pic.png?w=320`). Added: `unit://<unit-id>/<path>` for a unit's own assets
(Eclipse's `platform:/plugin/<id>/…`), so the shell, the ServiceWorker and catalogs share one way
to address files inside an installed unit.

---

## 3. Code organization

### Repositories

| Repository | Holds | Layer |
|---|---|---|
| `acme-ui` | the component kit (D) | below the platform: no platform dependency |
| `acme-platform` | runtime foundation (A), porcelain and resource model (C), 13 system units (B), `platform.feature` | the platform |
| `acme-files` | files workbench feature (E1) | above the platform |
| `acme-vcs` | version control feature (E2) | above the platform, beside files |
| `acme-webapps` | web apps feature (E3) | above the platform |
| `acme-apps` | all demo applications and the starter (F) | top |
| `acme-legacy` | the old generation (G), frozen | side branch |

Why the platform is one repository (IntelliJ choice) and not Eclipse's split (`equinox`,
`eclipse.platform`, `eclipse.platform.ui`): the 13 system units, the porcelain and the loader
change together during this design phase; cross-repository changes cost a release each. Split
`acme-runtime` out later, when the loader's API has been stable for a few releases.
Why applications share one repository: they hold almost no code; one repository shows them side by
side and keeps the template honest (it is tested in the same CI as the demos).

### Top-level folders (same in every repository)

```
libs/        plain libraries (api, core, react, browser, node, workerd, tools)
units/       installable units
features/    feature packages (code-free)
apps/        applications (only in acme-apps, and in feature repos for a dev-only "sandbox.app")
tests/       cross-package and end-to-end tests
docs/        the project's own docs and ADRs
```
Folder name = unscoped package name (`units/files.explorer/`, `libs/files.explorer.core/`), so
`pnpm-workspace.yaml` is `libs/*`, `units/*`, `features/*`, `apps/*`. Eclipse's `bundles/`,
`features/`, `tests/`, `examples/` layout, renamed to what each folder holds in npm terms.

### Inside a library

```
libs/workspace.core/
  package.json     exports ".", conditions "browser" | "node" | "workerd" if needed
  src/index.ts     the public surface only (re-exports)
  src/…            implementation, one folder per concept
  tests/
  README.md        usable without the platform: show it
```

### Inside an installable unit

```
units/files.explorer/
  package.json     name, version (the unit's version), exports "./client", "./server", "./unit.json"
  unit.json        the manifest (see below)
  src/client/      the UI part: React allowed, imports @acme/ui.react and *.api packages
  src/server/      the server part: portable, React forbidden (lint rule on the folder)
  src/shared/      types used by both parts; React forbidden
  schema/          extension-point schemas, settings schemas, commands.openapi.yaml
  l10n/            en.json, de.json, …  (bundle id = unit id)
  migrations/      0002-rename-setting.ts …, ordered by target version
  tests/
```

`unit.json` (one manifest, not Eclipse's MANIFEST.MF + plugin.xml; not VS Code's `package.json`
`contributes`, because contributions grow large and `package.json` belongs to npm):

```json
{
  "requires":       { "acme.platform.workbench": "^1.2", "acme.platform.commands": "^1" },
  "extensionPoints": { "editors": "schema/editors.json", "fileTypes": "schema/file-types.json",
                       "storageTypes": "schema/storage-types.json" },
  "extensions":     { "acme.platform.workbench.views": [ { "id": "tree", "client": "./client#Tree" } ] },
  "commands":       "schema/commands.openapi.yaml",
  "settings":       "schema/settings.json",
  "l10n":           "l10n/",
  "server":         { "entry": "./server", "jobs": true },
  "formerIds":      []
}
```
Id and version are **not** in `unit.json`: they come from `package.json` (principle 1). Local names
(`editors`, `tree`) are qualified by the unit id at load time. `formerIds` lets the registry carry a
user's data across a rename.

---

## 4. Features and applications

**A feature is an npm package with a `feature.json` and no code** (Eclipse `feature.xml`, p2
feature group):

```json
{
  "label": "%feature.label",
  "units":    { "acme.files.explorer": "3.4.1", "acme.files.editor.text": "2.0.3",
                "acme.files.editor.markdown": "1.7.0", "acme.files.storage.s3": "0.9.2" },
  "requires": { "acme.platform.feature": "^1.4" },
  "optional": { "acme.vcs.feature": "^1" }
}
```
- Units are pinned to **exact** versions, written by release tooling (`acme feature sync`) when a
  version PR is cut: a feature version names a tested combination, as p2 features do. Units keep
  independent versions, so an unchanged unit is not re-installed (no needless migrations).
- Libraries are not listed: they are bundled into units or shared through the import map; they are
  released from the same repository by the same changesets run, which is what "released together"
  means here.
- Features may include features (`platform.feature` = the 13 system units, the IntelliJ "platform"
  distribution; an "SDK" feature could add tooling later).

**An application is a package with an `app.json`** (Eclipse `.product`, IntelliJ product
descriptor):

```json
{
  "brand":    { "name": "Acme Notes", "icon": "brand/icon.svg", "theme": "brand/tokens.json" },
  "include":  { "acme.platform.feature": "^1.4", "acme.files.feature": "^3",
                "acme.notes.editor": "^0.3" },
  "catalogs": [ "https://catalog.acme.dev/stable" ],
  "layout":   "layout.json"
}
```
Applications reference features and units **by id with ranges**; the shell's resolver picks the
newest matching feature versions from the catalogs, and the feature pins its units. Units the user
installs later live in the user's profile (p2 terminology on purpose: profile = installed set),
outside the application's baseline. Units specific to one application are still units, in that
application's folder (`apps/assistant.app/units/assistant.chat/`), published only if reused.

The **catalog** is the p2 repository / IntelliJ plugin repository: a JSON index (`catalog.json`)
of unit, feature and application ids → versions → archive URL, integrity hash, `requires`. It is
generated from npm by `acme catalog build`, so npm stays the single source of what was published.

---

## 5. Full mapping

| # | Module | Name | Repository | Folder |
|---|---|---|---|---|
| A1 | Loader / registry | `@acme/platform.runtime.core` | acme-platform | `libs/platform.runtime.core` |
| A2 | Unit client API | `@acme/platform.api` | acme-platform | `libs/platform.api` |
| A3 | Unit tooling (portable validate/pack, `./node` bundler driver, bin `acme`) | `@acme/platform.tools` | acme-platform | `libs/platform.tools` |
| A4a | Server host, Workers / DO | `@acme/platform.host.workerd` | acme-platform | `libs/platform.host.workerd` |
| A4b | Server host, Node + jobs | `@acme/platform.host.node` | acme-platform | `libs/platform.host.node` |
| A5a | Shell, browser (import map, SW, catalog, vault unlock) | `@acme/platform.shell.browser` | acme-platform | `libs/platform.shell.browser` |
| A5b | Shell, Node (dev server, app build) | `@acme/platform.shell.node` | acme-platform | `libs/platform.shell.node` |
| B1 | Declarative UI (A2UI) | unit `@acme/platform.a2ui`; lib `@acme/a2ui.core`, `@acme/a2ui.react` | acme-platform | `units/platform.a2ui`, `libs/a2ui.*` |
| B2 | Agents | unit `@acme/platform.agents`; lib `@acme/agents.core` | acme-platform | `units/platform.agents` |
| B3 | Appearance | unit `@acme/platform.appearance` | acme-platform | `units/platform.appearance` |
| B4 | Commands | unit `@acme/platform.commands`; lib `@acme/commands.core` | acme-platform | `units/platform.commands` |
| B5 | Unit management | unit `@acme/platform.units` | acme-platform | `units/platform.units` |
| B6 | Device services | unit `@acme/platform.device` | acme-platform | `units/platform.device` |
| B7 | Localization | unit `@acme/platform.l10n` | acme-platform | `units/platform.l10n` |
| B8 | Profile + vault | unit `@acme/platform.profile` | acme-platform | `units/platform.profile` |
| B9 | Security | unit `@acme/platform.security` | acme-platform | `units/platform.security` |
| B10 | Settings | unit `@acme/platform.settings` | acme-platform | `units/platform.settings` |
| B11 | Tasks | unit `@acme/platform.tasks`; lib `@acme/tasks.core` | acme-platform | `units/platform.tasks` |
| B12 | Workbench | unit `@acme/platform.workbench` | acme-platform | `units/platform.workbench` |
| B13 | Workspace | unit `@acme/platform.workspace` | acme-platform | `units/platform.workspace` |
| — | The 13 system units as a set | `@acme/platform.feature` | acme-platform | `features/platform.feature` |
| C1 | Porcelain contracts (Workspace, Project, Resource, adapter, nature, builder, index, history) | `@acme/workspace.api` | acme-platform | `libs/workspace.api` |
| C2 | Porcelain implementation | `@acme/workspace.core` | acme-platform | `libs/workspace.core` |
| C3 | Resource model (URIs, mount table, storage contract, MIME table, streams) | `@acme/resources.core` | acme-platform | `libs/resources.core` |
| C4 | React bindings (`useWorkspace`, `useProject`, `useResource`, `useAdapter`) | `@acme/workspace.react` | acme-platform | `libs/workspace.react` |
| D1 | Component kit (shadcn) | `@acme/ui.react` | acme-ui | `libs/ui.react` |
| E1 | Files workbench feature | `@acme/files.feature` | acme-files | `features/files.feature` |
| E1 | Explorer unit | `@acme/files.explorer` | acme-files | `units/files.explorer` |
| E1 | Editors: text, markdown, rich text, image viewer | `@acme/files.editor.text`, `.editor.markdown`, `.editor.rich-text`, `@acme/files.viewer.image` | acme-files | `units/files.editor.*`, `units/files.viewer.image` |
| E1 | S3 storage unit | `@acme/files.storage.s3` | acme-files | `units/files.storage.s3` |
| E1 | Explorer UI state model | `@acme/files.explorer.core` | acme-files | `libs/files.explorer.core` |
| E1 | Tree / panel components | `@acme/files.explorer.react` | acme-files | `libs/files.explorer.react` |
| E1 | Editor components | `@acme/files.editor.react` | acme-files | `libs/files.editor.react` |
| E2 | Version control feature; git unit; libs | `@acme/vcs.feature`; `@acme/vcs.git`; `@acme/vcs.git.core`, `@acme/vcs.git.react` | acme-vcs | `features/`, `units/vcs.git`, `libs/vcs.git.*` |
| E3 | Web apps feature; preview + serve units | `@acme/webapps.feature`; `@acme/webapps.preview`, `@acme/webapps.serve` | acme-webapps | `features/`, `units/webapps.*` |
| F1 | AI assistant (chat, planner, model proxy units) | `@acme/assistant.app`; units `@acme/assistant.chat`, `.planner`, `.proxy` | acme-apps | `apps/assistant.app` (+ its `units/`) |
| F2 | Notes app | `@acme/notes.app` (+ unit `@acme/notes.editor` if needed) | acme-apps | `apps/notes.app` |
| F3 | Notebook sandbox | `@acme/notebook.app` | acme-apps | `apps/notebook.app` |
| F4 | Files app | `@acme/files.app` (= platform + files + vcs features, a brand) | acme-apps | `apps/files.app` |
| F5 | Template | `@acme/create-app` (template inside) | acme-apps | `apps/create-app` |
| G1–G7 | Old loader, shell and dock, JSON UI, settings dialog, inline editors, host commands, old workspace | existing names, frozen | acme-legacy | as they are today |
| G+ | Optional bridge (see §6) | `@acme/legacy.compat` (unit) | acme-legacy | `units/legacy.compat` |

Note on B: a system unit's React-free model sits in `libs/<domain>.core` only when something else
needs it without the unit (A2UI rendering outside the shell, the command model in a Worker);
otherwise it stays in the unit's `src/shared/`. The domain of the library drops the `platform.`
prefix because the library is usable without the platform (`@acme/commands.core`).

---

## 6. Retiring the legacy generation

Eclipse 4 did this once: it shipped the e4 model and kept 3.x plug-ins running through a
**compatibility layer** (`org.eclipse.ui.workbench` re-implemented on e4) for years, then let
consumers move at their pace. Same plan here:

1. **Freeze.** Move the old packages to `acme-legacy` unchanged. Their published names are kept
   forever and never reused (principle 7). Only security and blocking fixes, as patch releases,
   through the normal CI.
2. **No name sharing.** The new generation never publishes under an old name, not even as a major
   version: a consumer of `@acme/<old>` must never get a different design by running `npm update`
   across a major. The new grammar (dots and reserved suffixes) makes collisions unlikely; the
   linter checks against a `legacy-names.txt` list.
3. **Map and codemod.** A table "old package → new package/unit/command" in `acme-legacy/README.md`,
   and `acme migrate legacy` in `@acme/platform.tools` for the mechanical renames (imports, command
   ids, settings keys → `acme.platform.settings` ids with `formerIds`).
4. **Bridge, only if a consumer needs to move in steps.** `@acme/legacy.compat` is a unit that runs
   inside the new shell and adapts: JSON UI → A2UI, host commands → `acme.platform.commands`,
   settings dialog contributions → settings schemas, the old workspace → `workspace.api`. It is
   deleted when the last external consumer has moved; it is never a system unit.
5. **Deprecate on npm** (`npm deprecate` with a message naming the replacement) when each
   replacement is published and documented, not before; never unpublish. Track the two external
   consumers on one ticket each; the generation is retired when both are closed.

---

## 7. Inspirations

**Taken**
- *Eclipse / OSGi:* one id for bundle, folder and artifact; ids qualifying extension points and
  commands; the `core` / `ui` split (here `core` / `react`); features as code-free version sets
  pinning exact plug-in versions; products as thin definitions; `schema/` folder for extension-point
  schemas; the `bundles/ features/ tests/` repository layout; the 3.x compatibility layer as the
  retirement path.
- *p2:* installable unit, profile, repository (our catalog) as separate concepts; feature ids
  carrying their kind (`.feature.group` → `.feature`).
- *IntelliJ Platform:* `api` vs. `impl` packages (`platform-api`/`platform-impl` → `.api`/`.core`);
  the platform as a distribution of its own (`platform.feature`) under which products are thin;
  one repository for the platform while it moves fast; `<depends>` on plugin ids (our `requires`).
- *npm / Node:* conditional exports for runtime variants; `npm init @acme/app` → `@acme/create-app`;
  scopes as owned namespaces; `lodash.debounce`-style dotted names.
- *VS Code:* contributions declared statically in a manifest file shipped with the package, read
  without running unit code.

**Rejected**
- *Reverse-DNS ids* (`org.acme.files.explorer`): redundant with npm scopes, longer everywhere.
- *Two manifests* (MANIFEST.MF + plugin.xml): Eclipse's own most-complained-about split; one
  `unit.json`, with id/version taken from `package.json`.
- *OSGi `Import-Package` and dynamic services:* package-level wiring and services that come and go
  at runtime are too fine and too dynamic for a browser shell; units depend on units.
- *Eclipse fragments:* conditional exports do the job.
- *IntelliJ's single monorepo for everything:* conflicts with the layered multi-repository setup;
  only the platform itself is one repository.
- *Separate client/server packages per unit* (as some VS Code remote extensions do): two versions
  for one install step.
- *IntelliJ module capabilities* (`com.intellij.modules.java` virtual dependencies): useful later,
  not needed with 13 system units.

---

## 8. Pros and cons

**Pros**
- Zero lookup tables: from any of npm name, id, folder, extension point or command id, the others
  follow by string rules a linter can check.
- The React boundary is visible in every dependency list (`.react` vs. `.core`/`.api`) and enforced
  inside units by folder-level lint.
- Units depend on `.api` packages, so the platform's implementation can change under installed
  units without re-publishing them.
- Features mean something precise (a tested, pinned set) and applications stay data, which matches
  the "little or no code" goal.
- The old generation is never confused with the new one, and retiring it needs no breaking release.

**Cons**
- "No suffix means unit" only works if everyone knows the closed vocabulary; a newcomer cannot tell
  `files.editor.text` (unit) from a library without it. Mitigation: `keywords: ["acme-unit"]` and a
  lint rule, but it is still a convention, not a type.
- Many packages end in `.core`; with `.api` added, the count of packages roughly doubles in the
  platform repository. Mitigation: principle 10 (split only with a second consumer).
- Ids derived from npm names couple renames: renaming a unit changes its id, so user profiles need
  `formerIds` migrations; a pure package rename is never free.
- Exact pinning in features forces a feature release on every unit patch (Eclipse's well-known
  churn); tooling must generate `feature.json`, or it becomes busywork.
- Dotted npm names are legal and have precedent, but are less common than hyphens; some tooling
  (e.g. folder globbing, Docker tags) needs care.
- One large platform repository: CI time and release coordination grow with it; the split into
  `acme-runtime` is deferred, not avoided.
- Long qualified ids (`acme.platform.workbench.views`) are verbose in manifests; local names inside
  a unit's own `unit.json` soften this only for the unit itself.
