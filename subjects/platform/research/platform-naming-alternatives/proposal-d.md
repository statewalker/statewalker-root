# Proposal D: "Packages for code, documents for composition"

The usual answer to this brief is one npm package per level and per aspect: `x-core`, `x-react`,
`x-server`, `x-feature`, `x-app`, Backstage-style. This proposal questions that answer. Its central
claims:

1. **Only code goes on npm.** Libraries and installable units are code, so they are packages.
   Features and applications are *compositions* (lists of ids with version ranges, a brand, a
   layout), so they are versioned **documents** in a catalog, like Eclipse p2 `feature.xml`, Nix
   flakes or Kubernetes objects. They never take an npm name, so their names cost nothing to change.
2. **One versioned thing is one package.** An installable unit has one version, so it is one npm
   package. Its model, UI and server parts are **subpath exports** (Angular secondary entry points,
   Rust features) and are not separate packages.
3. **Name things by domain. Aspects and runtimes go in the export map, never in the package name.**

---

## 1. Principles

| # | Rule | Why |
|---|------|-----|
| P1 | **A package exists only where something gets its own version.** A library or a unit is one package. A feature or an application is not a package. | Every npm name is a liability that is costly to retire. Four packages that always release in lockstep only multiply the costs: ranges to keep in sync, deprecations, publish jobs. |
| P2 | **Aspect is a subpath, not a name.** `@acme/x` (React-free root), `@acme/x/react`, `@acme/x/server`. Runtime differences use **export conditions** (`workerd`, `node`, `browser`). | Precedent: Angular (`@angular/common/http`), JSR exports maps, Node conditions. Adding a React binding later is a minor release, not a new name. Consumers only ever learn one name. |
| P3 | **The root export is always React-free and portable.** React is an *optional* peer dependency, and only `/react` and `/ui` may import it. A lint rule (Nx module boundaries or dependency-cruiser) enforces this in CI. | This keeps the brief's hard constraint without paying for it with package boundaries. The check is mechanical, so it is as strong as a package split. |
| P4 | **The punctuation shows the kind.** A dot in the unscoped name means an installable unit (`@acme/files.explorer`). A hyphen or no punctuation means a library (`@acme/workspace`, `@acme/host-node`). | Anyone reading a `package.json` sees at a glance which entries are platform units. A lint rule can check that every dotted package has a `unit.json`. |
| P5 | **A unit's id is derived from its npm name, both ways.** `@acme/files.explorer` ⇄ `acme.files.explorer`. | There is one identity, not two that drift apart (Android's `applicationId` vs Java package, Eclipse's bundle id vs Maven coordinates). Catalogs can resolve a unit to npm with no lookup table. |
| P6 | **Hierarchy comes from the namespace, not from folders or suffixes.** A unit's first segment is its feature: `files.explorer` belongs to feature `acme.files`. System units use the reserved segment `sys`. | The id says where a unit belongs, like Kubernetes API groups and IntelliJ's `com.intellij.*`. The `sys.*` namespace is enforced by the loader. |
| P7 | **Contracts are versioned apart from code.** Extension points, commands and manifest schemas carry an API version (`v1`, `v2`), as in Kubernetes `group/version/kind`. | A unit can ship version 4.2.0 while still serving `views@v1`. Breaking a point is then visible and can be negotiated, instead of being hidden in a semver major. |
| P8 | **Extract a library on its second consumer.** A unit's model lives in the unit package until something outside the platform needs it. Only then does it become a library. | This avoids 13 empty "core" twins of the system units. The brief's "units wrap libraries" remains true wherever a library has a real reason to exist. |
| P9 | **One repository per release train.** What releases together lives together: the platform (A–D) is one repository, each feature is one repository. | Changes that span parts of the platform stay atomic. The layer rule (bottom-up release) only ever applies between repositories. |
| P10 | **Retired names are never reused.** A name, once deprecated, keeps its meaning forever. | Old lockfiles and the two external consumers must never resolve to a different meaning. |

## 2. Naming convention

### npm grammar (one scope, `@acme/`)

```
library      := @acme/<domain>[-<qualifier>]        e.g. @acme/workspace, @acme/host-node
unit         := @acme/<namespace>.<name>            e.g. @acme/sys.settings, @acme/files.markdown
starter      := create-acme-app                     (npm create convention; unscoped is required)
subpaths     := .            React-free model / public API (always present)
                ./react      React hooks and components (libraries)
                ./ui         the unit's client part (units; may use React)
                ./server     the unit's server part (units)
                ./unit.json  the manifest, exported as data
conditions   := workerd | node | browser | default  (runtime variants inside one subpath)
<domain>,<name>,<namespace> := lowercase [a-z0-9-]+ ; no dots except the single unit separator
```

A **separate package for a runtime** is allowed only when the whole package is bound to that
runtime (`@acme/host-workers`, `@acme/host-node`). It is never a suffix on a portable package.

### Ids

| Kind | Grammar | Example | Where it lives |
|------|---------|---------|----------------|
| Unit | `acme.<namespace>.<name>` (= npm name, `/` → `.`, `@` dropped) | `acme.sys.workbench`, `acme.files.explorer` | `unit.json`, npm |
| Feature | `acme.<namespace>` | `acme.files`, `acme.platform` | `feature.json`, catalog |
| Application | `acme.app.<name>` | `acme.app.notes` | `app.json`, deployed only |
| Extension point | `<unit-id>/<point>@v<N>` | `acme.sys.workbench/views@v1`, `acme.files.explorer/editors@v1` | declared in `unit.json` |
| Command | `<unit-id>/<verb-noun>` | `acme.files.explorer/open-file` | OpenAPI `operationId` |
| Setting | `<unit-id>/<key>` | `acme.sys.appearance/theme` | settings schema |

Third parties use their own prefix (`com.example.foo.bar`, npm `@example/foo.bar`). The rule is:
the npm scope maps to the first id segment. The loader rejects any `acme.sys.*` id that is not
signed by the platform catalog.

Ids are unique **per kind**, and every reference names its kind (`unit:`, `feature:`, `app:`), as
Kubernetes objects carry `kind`. So the files *app* (`acme.app.files`) and the files *feature*
(`acme.files`) never collide.

### Manifests share one schema family (Kubernetes style)

```json
{ "apiVersion": "acme.dev/v1", "kind": "Unit", "id": "acme.files.explorer", "version": "1.4.0",
  "requires": { "unit:acme.sys.workbench": "^3", "unit:acme.sys.workspace": "^1" },
  "uses":     ["acme.sys.workbench/views@v1"],
  "provides": ["acme.files.explorer/editors@v1", "acme.files.explorer/file-types@v1"],
  "entries":  { "ui": "./ui", "server": "./server" } }
```

### URI schemes

Keep the brief's schemes, with two adjustments:
- `project://foo` is defined as an alias of `resource://foo/`, so there is one resolver.
  `workspace://john` remains the only scheme that crosses identities.
- `resource+<view>://` keeps the `+` composition, after the precedent of `git+https`. A view name
  is an **adapter id**. Short names (`markdown`, `image`) are reserved for system adapters.
  Third-party adapters must be qualified (`resource+com.example.ast://…`), so that two units can
  never claim the same view.

## 3. Code organization

### Repositories

| Repository | Holds | Releases as |
|------------|-------|-------------|
| `acme-platform` | A (foundation), B (13 system units), C (porcelain), D (ui-kit) | the `acme.platform` feature + its packages |
| `acme-files` | E1 | feature `acme.files` |
| `acme-vcs` | E2 | feature `acme.vcs` |
| `acme-webapps` | E3 | feature `acme.webapps` |
| `acme-apps` | F: all application definitions, plus the few units that belong to one app; the template | not published, except `create-acme-app` |
| `acme-legacy` | G, frozen | existing names, patch-only, then archived |

I considered giving `ui-kit` its own repository, because it is shared by everything. I rejected
it: the shell pins the kit in its import map, so the kit and the shell must release together.

### Top level of a code repository (same in platform and feature repositories)

```
libs/<unscoped-name>/       libraries        (folder name = unscoped npm name)
units/<namespace.name>/     installable units (folder name = unscoped npm name, dot included)
hosts/, tools/              only in acme-platform (runtime-bound packages, devkit)
feature.json                the feature document (absent in acme-apps)
catalog/                    generated: the catalog fragment CI publishes (gitignored)
```

### Inside a library

```
libs/workspace/
  package.json        exports: ".", "./react"; peerDependenciesMeta.react.optional = true
  src/index.ts        React-free API
  src/react/index.ts  hooks; the only folder allowed to import react
  test/
```

### Inside an installable unit

```
units/files.explorer/
  package.json        name @acme/files.explorer; exports ".", "./ui", "./server", "./unit.json"
  unit.json           manifest (id derived from name; CI checks the two agree)
  openapi.yaml        commands this unit declares
  settings.schema.json
  l10n/<lang>.json
  src/model/          React-free  → "."
  src/ui/             client part → "./ui"   (may import react, @acme/ui-kit)
  src/server/         server part → "./server" (conditions: workerd, node)
  migrations/<from>-<to>.ts
```

The unit **archive** (`acme pack`) is built from this package. It bundles each entry with its own
dependencies, so a browser that installs `./ui` never downloads server dependencies. The npm
package is the source and the archive is the artifact, the way an Eclipse bundle is built from a
Maven module.

### Inside a feature

A feature is a repository plus one file at its root:

```json
{ "apiVersion": "acme.dev/v1", "kind": "Feature", "id": "acme.files", "version": "2.1.0",
  "units": { "acme.files.explorer": "1.4.0", "acme.files.text": "1.1.2", "acme.files.markdown": "1.3.0",
             "acme.files.richtext": "0.9.0", "acme.files.image": "1.0.4", "acme.files.s3": "1.2.0" },
  "optional": ["acme.files.s3"] }
```

CI writes the exact unit versions when the repository releases. The feature version is semver
computed from its units: the highest bump among them.

### Inside an application

```
acme-apps/apps/notes/
  app.json       brand, feature/unit ranges, initial layout
  app.lock.json  resolved exact versions + integrity hashes (Nix flake.lock / pnpm lock analogue)
  assets/        icons, splash
```

```json
{ "apiVersion": "acme.dev/v1", "kind": "Application", "id": "acme.app.notes",
  "brand": { "name": "Notes", "icon": "assets/icon.svg" },
  "requires": { "feature:acme.platform": "^3", "feature:acme.files": "^2",
                "unit:acme.notes.journal": "^1" },
  "exclude": ["unit:acme.files.s3"],
  "layout": { "left": ["acme.files.explorer/tree"], "center": ["acme.notes.journal/editor"] } }
```

## 4. How features and applications are represented

- **A feature is a document, not a package.** It is published to the catalog as
  `catalog/features/acme.files/2.1.0.json`. It is also attached to the repository's release, so a
  git tag, a GitHub release and a catalog entry all carry the same version. No npm name is spent.
- **The platform is itself a feature** (`acme.platform`). "System units are always installed"
  then means only this: the shell refuses an `app.json` that does not require `feature:acme.platform`.
- **An application references features and units by id and range** (`requires`), can remove
  optional units (`exclude`), and is pinned by `app.lock.json`. The shell boots from the lock, and
  the lock is never re-resolved at runtime.
- **During development**, `acme dev` resolves ids from the local pnpm workspace first, then from npm
  through the id⇄name rule (P5), so no catalog server is needed.
- Escape hatch: if a consumer outside the platform must `npm install` a whole feature, CI can
  generate a code-free `@acme/<ns>.feature` package from `feature.json`. Do this only on request.
  It is not part of the scheme.

## 5. Full mapping

| Module | Name | Repository | Folder |
|---|---|---|---|
| A1 Loader / registry | `@acme/loader` | acme-platform | libs/loader |
| A2 Unit client API | `@acme/unit-api` | acme-platform | libs/unit-api |
| A3 Unit tooling | `@acme/devkit` (bin `acme`; `./node` = bundler driver) | acme-platform | tools/devkit |
| A4 Host, Cloudflare | `@acme/host-workers` | acme-platform | hosts/host-workers |
| A4 Host, Node (+jobs) | `@acme/host-node` | acme-platform | hosts/host-node |
| A5 Shell, browser | `@acme/shell` | acme-platform | libs/shell |
| A5 Shell, Node (dev server, app build) | merged into `@acme/devkit` (`acme dev`, `acme build`) | acme-platform | tools/devkit |
| B1 Declarative UI | unit `@acme/sys.a2ui`; library `@acme/a2ui` (+`/react`), reusable outside | acme-platform | units/sys.a2ui, libs/a2ui |
| B2 Agents | `@acme/sys.agents` | acme-platform | units/sys.agents |
| B3 Appearance | `@acme/sys.appearance` | acme-platform | units/sys.appearance |
| B4 Commands | unit `@acme/sys.commands`; library `@acme/commands` (`./http`, `./mcp`, `./rpc`) | acme-platform | units/sys.commands, libs/commands |
| B5 Unit management | `@acme/sys.units` | acme-platform | units/sys.units |
| B6 Device services | `@acme/sys.device` | acme-platform | units/sys.device |
| B7 Localization | `@acme/sys.l10n` | acme-platform | units/sys.l10n |
| B8 Profile + vault | `@acme/sys.profile` | acme-platform | units/sys.profile |
| B9 Security | `@acme/sys.security` | acme-platform | units/sys.security |
| B10 Settings | `@acme/sys.settings` | acme-platform | units/sys.settings |
| B11 Tasks | unit `@acme/sys.tasks`; library `@acme/tasks` (conditions workerd/node) | acme-platform | units/sys.tasks, libs/tasks |
| B12 Workbench | `@acme/sys.workbench` | acme-platform | units/sys.workbench |
| B13 Workspace | `@acme/sys.workspace` (wraps `@acme/workspace`) | acme-platform | units/sys.workspace |
| C Workspace / Project / Resource | `@acme/workspace` | acme-platform | libs/workspace |
| C Resource model | `@acme/resources` (plumbing: URIs, mounts, storage contract, MIME, streams) | acme-platform | libs/resources |
| C React bindings | `@acme/workspace/react` (subpath, not a package) | acme-platform | libs/workspace/src/react |
| D Component kit | `@acme/ui-kit` | acme-platform | libs/ui-kit |
| E1 feature | `feature:acme.files` | acme-files | feature.json |
| E1 explorer unit | `@acme/files.explorer` | acme-files | units/files.explorer |
| E1 editors | `@acme/files.text`, `files.markdown`, `files.richtext`, `files.image` | acme-files | units/files.* |
| E1 S3 storage unit | `@acme/files.s3` | acme-files | units/files.s3 |
| E1 explorer state + tree/panels | `@acme/explorer` (`.` state model, `./react` tree & panels) | acme-files | libs/explorer |
| E1 editor components | `@acme/editors` (`.` editor contracts, `./react` components) | acme-files | libs/editors |
| E2 Version control | `feature:acme.vcs`; unit `@acme/vcs.git` | acme-vcs | feature.json, units/vcs.git |
| E3 Web apps | `feature:acme.webapps`; units `@acme/webapps.preview`, `@acme/webapps.serve` | acme-webapps | feature.json, units/webapps.* |
| F AI assistant | `app:acme.app.assistant`; units `@acme/assistant.chat`, `assistant.planner`, `assistant.model-proxy` | acme-apps | apps/assistant, units/assistant.* |
| F Notes | `app:acme.app.notes` (+ `@acme/notes.*` units if any) | acme-apps | apps/notes |
| F Notebook sandbox | `app:acme.app.notebook` | acme-apps | apps/notebook |
| F Files app | `app:acme.app.files` (pure data: platform + files + vcs) | acme-apps | apps/files |
| F Template | `create-acme-app` (copies `apps/template`) | acme-apps | apps/template, tools/create-acme-app |
| G Legacy (all 7 parts) | existing names, frozen | acme-legacy | as today |

The platform publishes 13 system units and 13 libraries and tools, 26 packages in total. The usual
aspect-split scheme would need roughly 60 packages for the same modules.

## 6. Retiring the legacy generation

1. **Freeze**: move the legacy packages unchanged to `acme-legacy`. Allow security and bug patches
   only, and no new features. Add a README banner that names each replacement.
2. **No collisions by construction**: every new unit name contains a dot and every new library
   has a new domain name. A new package therefore never inherits a legacy name (P10), and both
   generations can sit side by side in one lockfile.
3. **Migration aids, not shims, in `@acme/devkit`**: `acme migrate json-ui` converts the JSON
   declarative UI to A2UI, and `acme migrate manifest` converts old unit manifests to `unit.json`.
   Write a one-page guide per legacy package (old → new).
4. **A compatibility unit only if asked**: if the two consumers must run old contributions inside
   the new shell, add `@acme/compat.v1`, a unit that hosts legacy settings, inline editors and
   host commands on the new extension points. It is outside `sys.*` and gets removed when unused.
5. **Deprecate on evidence**: run `npm deprecate` with a pointer message once both consumers ship
   on the new generation. Archive `acme-legacy` one minor cycle later. Never unpublish.

## 7. Inspirations

**Taken:**
- **Eclipse p2 / OSGi**: features as pure metadata that list exact bundle versions; the bundle as
  the unit of versioning.
- **Kubernetes**: `apiVersion` + `kind` on every manifest; API versions on contracts (`@v1`)
  separate from release versions; ids unique per kind.
- **Rust crates**: one crate with optional parts behind feature flags. This maps to subpath
  exports with optional peer dependencies.
- **Angular / JSR**: secondary entry points and an explicit exports map as the public surface.
- **Nix flakes**: an application is a declaration plus a lockfile, reproducible from the lock alone.
- **VS Code / IntelliJ**: extension point and contribution ids qualified by the owner's id;
  `create-*` starters.
- **Apple / Android**: reverse-DNS ids, with the npm scope standing in for the domain.
- **Nx**: module-boundary lint rules that enforce React-free code within a package.

**Deliberately rejected:**
- **Backstage's `plugin-x` / `-backend` / `-common` / `-react` split.** It gives four versions to
  one installable thing and forces consumers to align ranges by hand. Backstage needs the split
  because its frontend and backend deploy separately as npm installs. Here the archive build
  separates the parts, so npm does not have to.
- **`core` / `browser` / `react` suffixes in names.** They put an implementation detail into a
  name that cannot be changed. Export conditions and subpaths can evolve with no migration.
- **Publishing features and applications to npm.** That spends permanent names on data that
  contains no code.
- **A separate id registry, as in Android (applicationId ≠ package).** Two identities drift apart.
- **Eclipse's one-repository-per-bundle tendency.** It makes atomic platform changes impossible.

## 8. Pros and cons

**Pros**
- Far fewer npm names. Every name stands for a real versioned artifact, so there are fewer future
  deprecations.
- A unit has one name, one version and one id, mapped both ways. Tools need no lookup tables.
- Features and applications can be renamed, split or merged freely. Only catalog documents change.
- React-freeness, runtime portability and server-only dependencies are all enforced by tooling
  (lint, export conditions, archive bundling), not by the shape of the package graph.
- The kind of a package shows in its name (dot = unit). The id shows where a unit belongs
  (`files.*` belongs to `acme.files`).
- Contracts that are versioned apart from code (`views@v1`) make breaking changes explicit.

**Cons (honest)**
- **Subpaths are weaker isolation than packages.** A missed lint rule lets React leak into the
  root export. The mitigation is CI lint plus a test that loads `.` with no React installed.
  This remains a discipline that a package split would make impossible to break.
- **npm cannot express "this subpath needs that peer dependency".** A Node-only consumer still
  sees React listed as an optional peer, and a missing optional peer fails at runtime, not at
  install time.
- **The model and the UI of a unit share one version.** A UI-only fix bumps the version for model
  consumers too. For units this is the intended behaviour; for widely used libraries it can be
  noisy.
- **Dots in npm names are legal but uncommon.** Some tools (bundler aliases, a few CDNs) treat them
  carelessly, and some readers will mistake `files.explorer` for a file name.
- **Features that are not on npm need a catalog.** Plain npm users cannot `npm install` a feature
  (the generated-package escape hatch covers this, at the cost of a name).
- **The platform is one large repository.** CI is slower and the blast radius of a change is
  bigger, though changes that span parts of the platform stay atomic.
- **The id⇄name coupling makes a unit rename a new unit.** A rename needs a loader-level `replaces`
  entry and a data migration. This is costly, but it matches the true cost of renaming an
  installed thing.
