# Proposal B: naming and organizing the platform the npm way

Lens: the JavaScript/npm ecosystem (VS Code extensions, Angular entry points, Babel presets,
TanStack and Nx scoped packages, `create-*` starters, conditional and subpath exports). In short:
**`package.json` is the manifest, an npm package is the installable unit, and a subpath export is
the default way to split code.** Packages are split only where install, version or runtime
boundaries require it.

---

## 1. Principles

1. **One installable unit = one npm package.** Its version is the package version. Its archive is
   the `npm pack` tarball (plus the built `dist/`). Its manifest is a field in `package.json`.
   *Why:* VS Code does this (package.json + `contributes`). It gives one source of truth for id,
   version and dependencies, and lets npm, changesets, provenance and registries do the
   packaging, signing and cataloguing that we would otherwise write ourselves.
2. **Split code with subpath exports, not with more packages** (`@acme/settings/react`,
   `@acme/settings/unit`, `@acme/settings/server`). A new package is created only when (a)
   someone installs it without its neighbour, (b) its version must move on its own, or (c) its
   dependency set is heavy and needed in only one place. *Why:* Angular's secondary entry points
   (`@angular/common/http`) keep one version and no drift between parts. A pnpm workspace with 80
   tiny packages costs more in release and upgrade work than it saves.
3. **The entry point is the runtime boundary.** The root export (`.`) is always React-free and
   portable. `./react` is the only place React may appear. Runtime-specific code sits behind
   conditional exports (`browser`, `workerd`, `node`) when the API is the same, and behind a
   subpath (`./node`) when the API differs. Nx-style module-boundary lint rules enforce this, so
   the "React-free" constraint is checked by a tool and does not depend on reviewers noticing.
4. **`peerDependencies` = provided by the environment; `dependencies` = bundled.** A unit's
   dependencies on other units, on `@acme/api`, on React and on the shared UI kit are peers:
   the profile or the shell supplies them through the import map. Everything else is bundled
   into the unit's archive. *Why:* npm already has exactly this concept, so the loader reads the
   unit dependency graph from data authors already maintain, with no parallel `requires` list.
5. **Ids are derived from npm names, never invented separately.** `@<scope>/<name>` →
   `<scope>.<name>`. Owning the npm scope proves ownership of the id namespace, as the VS Code
   Marketplace ties ids to a publisher. *Why:* two names that can drift apart eventually do.
6. **Package names are full-word domain nouns.** The kind of package shows in the name only for
   the kinds that contain no importable code: `feature-*`, `app-*`, and `create-acme-app`.
   Libraries and units share one grammar, because by default a unit *is* a library with a
   manifest. *Why:* Babel's `preset-*` vs `plugin-*` shows that a kind prefix is useful when
   consumers handle the kinds differently. Nobody `import`s a feature or an app; everyone imports
   a unit's model.
7. **Folder name = unscoped package name.** Grouping folders are allowed one level up
   (`packages/system/settings`). *Why:* `grep`, the IDE and agents find a package from its name.
8. **Contribution names are `<unit-id>/<local-name>`** for commands, extension points, settings,
   views and adapters. The slash separates the owner (which contains dots) from the local name
   (camelCase). *Why:* VS Code's flat `git.commit` cannot tell `acme.files-explorer.open` apart
   from a unit called `acme.files-explorer.open`.
9. **Published names are permanent. A name is never reused with a new meaning.** A successor gets
   a new name, or a new major version of the same name only when the meaning is unchanged.

---

## 2. Naming convention

### Grammar

```
scope        := "@acme"                      (third parties: their own scope)
domain       := kebab-word ("-" kebab-word)*        e.g. files-explorer, git-peers
library|unit := scope "/" domain                    @acme/resources, @acme/settings
ui library   := scope "/ui" ["-" domain]            @acme/ui, @acme/ui-file-tree
host         := scope "/host-" runtime              @acme/host-workerd, @acme/host-node
feature      := scope "/feature-" domain            @acme/feature-files
application  := scope "/app-" domain                @acme/app-notes
starter      := "create-acme-app"                   (npm create acme-app)
tooling      := scope "/devkit"   (bin: acme)

subpaths     := "."        React-free model / API (always present)
              | "./react"  hooks and components (React as an optional peer)
              | "./unit"   the unit's client entry (activate + UI contributions)
              | "./server" the unit's server part (loaded by a host)
              | "./node"   Node-only API that differs from the portable one
              | "./<sub-domain>"  Angular-style secondary entry (e.g. @acme/profile/vault)
```

React-only component libraries (no React-free core to speak of) get the `ui-` prefix instead of
an empty root export with a `./react` subpath. They are built on `@acme/ui` and are the only
packages whose root export imports React.

### Ids

| Kind | Rule | Example |
|---|---|---|
| Unit | `@s/name` → `s.name` | `@acme/files-explorer` → `acme.files-explorer` |
| System unit | the same, and listed in feature `acme.platform`; the loader reserves exactly those ids | `acme.settings`, `acme.workbench` |
| Feature | `@s/feature-name` → `s.name` (feature namespace) | `@acme/feature-files` → `acme.files` |
| Application | `@s/app-name` → `s.name` (application namespace) | `@acme/app-notes` → `acme.notes` |
| Extension point | `<unit-id>/<name>` | `acme.workbench/views`, `acme.files-explorer/editors` |
| Command | `<unit-id>/<verb>` | `acme.settings/open`, `acme.git/commit` |
| Setting | `<unit-id>/<key>` | `acme.files-explorer/showHidden` |
| Adapter (view type) | short registered name; on a clash, `<unit-id>/<name>` | `markdown`, `image`, `ast` |

Kinds have separate id namespaces: an app manifest lists `units` and `features` under different
keys, so `acme.notes` the unit and `acme.notes` the app never meet in one list. Unscoped npm
packages cannot be units, because a publisher is required.

### URI schemes

Keep the brief's schemes. `resource+<adapter>://` follows the `git+https` precedent that npm users
already know. Two tightenings:
- The authority of `project://` and `resource://` is the **project name within the current
  workspace**. Cross-workspace addressing is written `resource://foo@john/src/a.ts` (userinfo =
  workspace), so URIs stay short in the common case.
- Adapter parameters live in the query (`?w=320`), and adapter names come from the registry
  above. Units cannot mint new schemes; they contribute adapters. This keeps the scheme set
  closed and parseable by `new URL()`.

---

## 3. Code organization

### Repositories

| Repository | Holds | Why separate |
|---|---|---|
| `acme-platform` | A (runtime), B (13 system units), C (porcelain), D (UI kit), feature `acme.platform` | Released as one train; the system units, porcelain and kit evolve together and are always installed together. |
| `acme-files` | Feature E1 (explorer, editors, S3 storage, their UI libraries) | Its own cadence; the first real consumer of the extension points. |
| `acme-git` | Feature E2 | Heavy dependencies (git engine, peers); optional. |
| `acme-webapps` | Feature E3 | Optional; owns server parts. |
| `acme-apps` | F: app definitions, `create-acme-app`, and units used by one app only (chat, planner, model proxy, notes, notebook) | Apps are mostly data; one repository means one place to try the whole stack. A unit moves out when a second app needs it. |
| (existing legacy repository) | G, frozen | See §6. |

### Top level of every repository (pnpm monorepo)

```
<repo>/
  packages/        libraries and units (may group one level: packages/system/*)
  features/        feature packages (manifest only)      — feature repos and platform
  apps/            application packages                  — acme-apps only
  examples/        runnable samples, not published
  docs/            README per package is in the package; docs/ holds ADRs and guides
  tools/           repository scripts (not published)
  .changeset/      changesets; each feature's units form one "fixed" group
  pnpm-workspace.yaml  nx.json (or turbo.json)  tsconfig.base.json
```

### Inside a library

```
packages/porcelain/resources/
  package.json      "exports": { ".": {...conditions}, "./react": ..., "./node": ... }
  src/index.ts      React-free public API
  src/react/        hooks (only if needed)
  src/node/         Node-specific implementations
  test/
  README.md  CHANGELOG.md
```

### Inside an installable unit

```
packages/system/settings/
  package.json      name, version, exports (".", "./react", "./unit", "./server"),
                    peerDependencies (other units, @acme/api, react, @acme/ui),
                    "acme": { manifest }
  src/model/        React-free domain model  -> export "."
  src/react/        hooks for other units    -> export "./react"
  src/unit/         client entry: activate(), views, UI contributions -> export "./unit"
  src/server/       server part              -> export "./server"
  contributes/      settings.schema.json, commands.openapi.yaml, views.json
  l10n/             en.json, de.json …       (localization bundles)
  migrations/       2.0.0.ts, 3.0.0.ts       (data migrations, keyed by target version)
  test/
```

`package.json#acme` (the manifest; id and version are derived and not repeated):

```jsonc
"acme": {
  "kind": "unit",
  "displayName": "%settings.name%",
  "client": "./unit", "server": "./server",
  "extensionPoints": { "schemas": "./contributes/points/schemas.json" },
  "contributes": { "acme.workbench/views": [{ "id": "acme.settings/window" }] },
  "commands": "./contributes/commands.openapi.yaml",
  "settings": "./contributes/settings.schema.json",
  "l10n": "./l10n",
  "permissions": ["acme.profile/read"],
  "migrations": "./migrations"
}
```

A unit package used outside the platform is an ordinary library: `import { … } from
"@acme/settings"`. The `acme` field and the `./unit` entry are simply ignored there.

### Inside a feature (`features/files/package.json`, no code)

```jsonc
{ "name": "@acme/feature-files", "version": "1.4.0",
  "dependencies": { "@acme/files-explorer": "1.4.0", "@acme/files-editor-text": "1.4.0", … },
  "acme": { "kind": "feature", "displayName": "Files workbench",
            "units": { "acme.files-explorer": "^1.4", "acme.files-editor-text": "^1.4", … },
            "requires": { "acme.platform": "^3" } } }
```

### Inside an application (`apps/notes/`)

```
apps/notes/
  package.json   "acme": { "kind": "app", … } ; bin-less; private: false
  brand/         logo.svg, icon.png, theme.json
  layout.json    initial workbench layout
  README.md
```

---

## 4. Features and how applications reference things

- **A feature is a code-free npm package with a manifest** (`kind: "feature"`). It is VS Code's
  extension pack combined with a Babel preset. Its npm `dependencies` pin its units exactly, so
  `pnpm add @acme/feature-files` installs a coherent set for development, and its `acme.units`
  ranges are what the platform resolves at install time. Its version moves with its units
  (changesets `fixed` group). A feature package exists only when it groups two or more units;
  a single-unit offering is referenced as the unit.
- **Features nest.** `acme.platform` is itself a feature: the 13 system units plus `requires` on
  the runtime versions. "System" therefore means "member of `acme.platform`", and the reserved-id
  list is data, not a hard-coded table.
- **An application is a code-free package** whose manifest lists `features` and `units` with
  ranges, a `brand`, a `layout`, and catalogs:

```jsonc
"acme": { "kind": "app", "brand": "./brand", "layout": "./layout.json",
  "features": { "acme.platform": "^3", "acme.files": "^1.4" },
  "units":    { "acme.notes": "^0.6" },
  "catalogs": ["https://catalog.acme.dev/"] }
```

`acme app build` (devkit) resolves the ranges against the catalog into a lock
(`acme-lock.json`, like `package-lock.json`) and emits the import map and the boot bundle for
`@acme/shell`. Version ranges in the app are the baseline. The user's profile may add or upgrade
units within the ranges the app allows.

**Catalog = npm-registry-compatible index.** A catalog answers the npm packument API for unit
packages (filtered by `keywords: ["acme-unit"]`). Installing a unit = fetching its tarball,
verifying provenance, showing consent from `acme.permissions`, then running migrations. Any npm
registry or a static JSON mirror can serve as a catalog.

---

## 5. The full mapping

| # | Module | npm name (id) | Repository | Folder |
|---|---|---|---|---|
| A1 | Loader / registry | `@acme/loader` (`./manifest` = schema + validation) | acme-platform | packages/runtime/loader |
| A2 | Unit client API | `@acme/api` | acme-platform | packages/runtime/api |
| A3 | Unit tooling | `@acme/devkit` (bin `acme`; `.` portable checks, `./node` bundler) | acme-platform | packages/runtime/devkit |
| A4a | Host, Cloudflare-compatible | `@acme/host-workerd` | acme-platform | packages/runtime/host-workerd |
| A4b | Host, Node (+ jobs) | `@acme/host-node` | acme-platform | packages/runtime/host-node |
| A5a | Shell, browser | `@acme/shell` (`./sw` ServiceWorker entry) | acme-platform | packages/runtime/shell |
| A5b | Shell, Node (dev server, app build) | in `@acme/devkit` (`acme app dev / build`) | acme-platform | packages/runtime/devkit |
| B1 | Declarative UI (A2UI) | `@acme/a2ui` (`acme.a2ui`) | acme-platform | packages/system/a2ui |
| B2 | Agents | `@acme/agents` (`acme.agents`; `./mcp`) | acme-platform | packages/system/agents |
| B3 | Appearance | `@acme/appearance` (`acme.appearance`) | acme-platform | packages/system/appearance |
| B4 | Commands | `@acme/commands` (`acme.commands`; `./http`, `./rpc`, `./mcp`) | acme-platform | packages/system/commands |
| B5 | Unit management | `@acme/unit-manager` (`acme.unit-manager`) | acme-platform | packages/system/unit-manager |
| B6 | Device services | `@acme/device` (`acme.device`) | acme-platform | packages/system/device |
| B7 | Localization | `@acme/localization` (`acme.localization`) | acme-platform | packages/system/localization |
| B8 | Profile + vault | `@acme/profile` (`acme.profile`; `./vault`) | acme-platform | packages/system/profile |
| B9 | Security | `@acme/permissions` (`acme.permissions`) | acme-platform | packages/system/permissions |
| B10 | Settings | `@acme/settings` (`acme.settings`) | acme-platform | packages/system/settings |
| B11 | Tasks | `@acme/tasks` (`acme.tasks`) | acme-platform | packages/system/tasks |
| B12 | Workbench | `@acme/workbench` (`acme.workbench`) | acme-platform | packages/system/workbench |
| B13 | Workspace unit | `@acme/workspace` (`acme.workspace`); this is the C porcelain package | acme-platform | packages/system/workspace |
| — | Platform feature | `@acme/feature-platform` (`acme.platform`) | acme-platform | features/platform |
| C1–3 | Workspace / Project / Resource | `@acme/workspace` (root export) | acme-platform | packages/system/workspace |
| C4 | Resource model | `@acme/resources` (`./mime`, `./streams`; library, no manifest) | acme-platform | packages/porcelain/resources |
| C5 | React bindings | `@acme/workspace/react` (`useWorkspace`, `useProject`, `useResource`, `useAdapter`) | acme-platform | packages/system/workspace/src/react |
| D1 | Component kit | `@acme/ui` | acme-platform | packages/ui/ui |
| E1 | Files: explorer | `@acme/files-explorer` (`acme.files-explorer`; root = UI state model) | acme-files | packages/files-explorer |
| E1 | Files: editors | `@acme/files-editor-text`, `-markdown`, `-richtext`, `@acme/files-viewer-image` | acme-files | packages/editors/* |
| E1 | Files: S3 storage | `@acme/files-storage-s3` (`acme.files-storage-s3`) | acme-files | packages/files-storage-s3 |
| E1 | Tree/panel components | `@acme/ui-file-tree` | acme-files | packages/ui-file-tree |
| E1 | Editor components | `@acme/ui-editors` (`./text`, `./markdown`, `./richtext`, `./image`) | acme-files | packages/ui-editors |
| E1 | Feature | `@acme/feature-files` (`acme.files`) | acme-files | features/files |
| E2 | Version control | `@acme/git` (`acme.git`: repository, history, HTTP remotes), `@acme/git-peers` (`acme.git-peers`) | acme-git | packages/* |
| E2 | Feature | `@acme/feature-git` (`acme.git`) | acme-git | features/git |
| E3 | Web apps | `@acme/webapps` (`acme.webapps`: `./unit` preview, `./server` serve) | acme-webapps | packages/webapps |
| F | AI assistant | `@acme/app-assistant` + units `@acme/chat`, `@acme/planner`, `@acme/model-proxy` | acme-apps | apps/assistant, packages/* |
| F | Notes | `@acme/app-notes` + unit `@acme/notes` | acme-apps | apps/notes, packages/notes |
| F | Notebook sandbox | `@acme/app-notebook` + unit `@acme/notebook` | acme-apps | apps/notebook, packages/notebook |
| F | Files app | `@acme/app-files` (no code: platform + `acme.files`) | acme-apps | apps/files |
| F | Template | `@acme/app-template` + `create-acme-app` | acme-apps | apps/template, packages/create-acme-app |
| G | Legacy generation | existing names, unchanged, deprecated | existing repo, frozen | see §6 |

Notes: the lower layers share the scope. If a noun is already taken there (for example a
lower-layer command bus published as `@acme/commands`), the platform package takes the qualified
noun (`@acme/command-model`) rather than renaming a published lower package. Before any release,
check every name above against the registry.

---

## 6. Retiring the legacy generation

1. **Freeze.** Move the legacy packages to `legacy/` in their repository (or keep that
   repository as-is), allow security fixes only, and remove them from the release train. Never
   republish their names with a new meaning.
2. **Bridge where it is cheap**, as separate, clearly named packages so the new ones stay clean:
   `@acme/legacy-bridge` is a unit that hosts old-style plugins inside the new loader. It maps old
   host commands onto `acme.commands`, wraps the old workspace model over `@acme/workspace`, and
   converts the JSON UI to A2UI at load time. It is a stepping stone for the two external
   applications, not a long-term API.
3. **Migrate the two consumers** in pull requests to their repositories: legacy shell and dock →
   `@acme/shell` + `acme.workbench`; settings dialog → `acme.settings`; inline editors →
   `acme.files-editor-*`. Track each consumer as a ticket.
4. **Deprecate** with `npm deprecate "<pkg>@*" "Replaced by @acme/… — see MIGRATION.md"` only
   after both consumers have moved (the warning is noise until they can act on it). Keep the
   tarballs, because unpublishing breaks lockfiles.
5. **Archive** the legacy folder or repository one major platform release later, and deprecate
   `@acme/legacy-bridge` in the same step.

If a legacy package already owns a name this scheme wants (say `@acme/workspace`), the new
package becomes the **next major** of that name only if the old API is a strict subset or is
covered by the bridge. Otherwise it takes a different noun (`@acme/workspaces`). Consumers pinned
to `^1` are unaffected either way.

---

## 7. Inspirations

**Taken**
- **VS Code:** `package.json` as the manifest; `contributes`; `publisher.name` ids derived from
  ownership; extension packs (→ features); built-ins as ordinary extensions under a reserved
  publisher (→ system units in `acme.platform`); `product.json` (→ app manifest); a
  `vscode` API module with no runtime dependencies (→ `@acme/api`).
- **Angular:** secondary entry points instead of sibling packages (`./react`, `./vault`,
  `./mcp`); `@angular-devkit` and the `ng` CLI (→ `@acme/devkit` + `acme`); one version across the
  platform's packages.
- **Babel:** `preset-*` as a code-free bundle of plugins (→ `feature-*`); a kind prefix only where
  consumers treat the kinds differently.
- **TanStack:** framework-agnostic core with a thin React adapter. We take the split but put the
  adapter in a subpath instead of a `react-*` package.
- **Nx:** module-boundary tags (`scope:portable`, `scope:react`) enforced in lint; `fixed`
  release groups.
- **npm itself:** `peerDependencies` semantics; `npm create`; tarballs as archives; the registry
  protocol as the catalog protocol; provenance for signing.
- **Eclipse p2:** feature = versioned set of units with ranges; app = product definition; the
  resolver writes a lock.

**Rejected**
- **Separate manifest files** (`plugin.xml`, `MANIFEST.MF`, `acme.json`): they duplicate the
  name, version and dependencies that `package.json` already holds.
- **`@acme/react-*` packages for every library (TanStack):** they double the package count and let
  the core and the binding drift apart in version. Kept only for React-only libraries, as `ui-*`.
- **A `unit-` prefix on every unit package:** most units are also libraries, and the prefix would
  label a library as platform-only. The kind lives in the manifest and in the `acme-unit` keyword.
- **Reverse-DNS ids (`com.acme.files.explorer`):** they are long, and an npm scope already proves
  ownership.
- **A custom archive format (`.vsix`, `.jar`):** an npm tarball is enough.
- **One package per runtime (`-node`, `-browser`, `-workers`)** where the API is the same:
  conditional exports do this with one name.

---

## 8. Pros and cons

**Pros**
- Few packages (about 25 in the platform repository rather than 50 or more): one name per
  concept, one version per unit, and React bindings that cannot drift from their model.
- Ids, versions and the dependency graph come mechanically from `package.json`. There is nothing
  to keep in sync, and stock tools (pnpm, changesets, provenance, Renovate) work on units as they
  are.
- The catalog, install and archive steps reuse npm protocols, so any registry can host
  third-party units and a static mirror can serve air-gapped installs.
- Being system is data (membership in `acme.platform`), so promoting or demoting a unit is a
  manifest change, not a rename.
- Names read naturally in imports: `import { useResource } from "@acme/workspace/react"`.

**Cons**
- **The name does not say "unit".** You must open `package.json` (or search the `acme-unit`
  keyword) to know that `@acme/settings` is installable. Babel-style prefixes are more
  self-describing.
- **Optional peer React.** Consumers on Workers see `react` as an optional peer of packages they
  use only through the root export. This is harmless at runtime, but adds install-time noise, and
  some older tools mishandle optional peers.
- **Subpath exports demand discipline.** TypeScript `moduleResolution: bundler|node16` and correct
  `exports` maps are required, and a mistake leaks React into the root entry. The lint rule is
  mandatory, not optional.
- **One package for library and unit** means that a breaking change to the unit's UI bumps the
  major version for library-only consumers too. When that happens often, split the unit out
  (`@acme/x` + `@acme/x-unit`), which is a rename of the unit id.
- **Shared scope with lower layers** forces a registry check for every noun and occasional
  qualified names (`command-model`), which breaks the "plain noun" rule in places.
- **Feature packages duplicate ranges** (exact npm `dependencies` for development and
  `acme.units` ranges for the platform). The devkit must generate one from the other, or they
  will drift.
- **Workspace = porcelain = system unit** in one package concentrates a lot of the API there.
  That is intended for discoverability, but it is the package most likely to need splitting
  later.
