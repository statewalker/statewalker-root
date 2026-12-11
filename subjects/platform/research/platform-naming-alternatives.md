# How would independent designers name and organize the platform's modules?

Asked on [Platform API review: decide package names and repository organization](https://github.com/statewalker/statewalker-root/issues/712)
(map [#699](https://github.com/statewalker/statewalker-root/issues/699)), 2026-12-10.

## Method

Four agents got the same [brief](platform-naming-alternatives/brief.md). It describes only what
each module does, with no current names and no folders, plus Eclipse's three levels: installable
unit (plug-in/bundle), feature (a coherent set of units) and application. None of them read the
code. Each worked from a different main lens:

| Proposal | Lens | File |
|---|---|---|
| **A** | Eclipse / OSGi / p2, IntelliJ Platform | [proposal-a.md](platform-naming-alternatives/proposal-a.md) |
| **B** | npm and VS Code: extension packs, Angular secondary entry points, Nx | [proposal-b.md](platform-naming-alternatives/proposal-b.md) |
| **C** | Android/Jetpack, Apple frameworks and bundles | [proposal-c.md](platform-naming-alternatives/proposal-c.md) |
| **D** | free, told to question the obvious (Backstage, Rust, Kubernetes, Nix, JSR) | [proposal-d.md](platform-naming-alternatives/proposal-d.md) |

The proposals use the placeholder scope `@acme/` (read `@statewalker/`). The four came out
different enough that no second round was needed.

## The same module under each scheme

| Module | A | B | C | D |
|---|---|---|---|---|
| Loader / registry | `platform.runtime.core` | `loader` | `unit-registry` | `loader` |
| Unit client API | `platform.api` | `api` | `unit-api` | `unit-api` |
| Unit tooling (CLI) | `platform.tools` | `devkit` | `unit-tools`, `unit-tools-node` | `devkit` |
| Browser shell | `platform.shell.browser` | `shell` | `shell-browser` | `shell` |
| Settings system unit | `platform.settings` | `settings` | `settings.unit` (+ lib `settings`) | `sys.settings` |
| Workspace system unit | `platform.workspace` | `workspace` (= the porcelain) | `workspace.unit` | `sys.workspace` |
| Porcelain library | `workspace.core` + `workspace.api` | `workspace` | `workspace` | `workspace` |
| Resource model | `resources.core` | `resources` | `resources` | `resources` |
| Porcelain React hooks | `workspace.react` | `workspace/react` (subpath) | `workspace-react` | `workspace/react` (subpath) |
| Component kit | `ui.react` (own repo) | `ui` | `ui-kit` | `ui-kit` |
| Files feature | `files.feature` (package) | `feature-files` (package) | `files.feature` (package) | `acme.files` (`feature.json` in a catalog, not on npm) |
| Explorer unit | `files.explorer` | `files-explorer` | `files-explorer.unit` | `files.explorer` |
| Markdown editor unit | `files.editor.markdown` | `files-editor-markdown` | `files-editor-markdown.unit` | `files.markdown` |
| Unit id of the explorer | `acme.files.explorer` | `acme.files-explorer` | `org.acme.files.explorer` | `acme.files.explorer` |
| Notes app | `notes.app` | `app-notes` | `notes.app` | `app.json` in `acme-apps` |

## Patterns all four (or three of four) arrived at independently

1. **One installable unit is one npm package with one version.** Its parts are subpath exports:
   `.` (React-free model), `./client` or `./ui` (UI part), `./server` (server part). All four.
   Our `system.*` fragments already work this way.
2. **The root export is React-free, enforced by a lint rule or test**, not by splitting packages.
   All four. A splits React out only for libraries, not for units.
3. **The resource model is its own library, beneath the porcelain** (`resources`). All four, with
   no hint from the brief. That answers the open choice "resource model inside `workspace.core`
   or apart": apart.
4. **The porcelain is a library, and the workspace system unit wraps it.** A, C and D. Only B
   merges them into one package. This argues against Q16's recommendation ([#703 grilling record](https://github.com/statewalker/statewalker-root/issues/703#issuecomment-7619391106)), which was to keep
   the porcelain inside `system.workspace`.
5. **The 13 system units form one feature, "the platform"**, which every application requires.
   All four. Whether an id is "reserved" then comes from the feature's data, not from a list
   hard-coded in the loader (B, D).
6. **Features and applications are code-free definitions.** A feature pins exact unit versions;
   an application lists features and units with version ranges, plus brand and layout. All four.
   A, B and C publish features as npm packages; D keeps them out of npm, in a catalog.
7. **One identity, derived mechanically.** A unit id is computed from its npm name, or the npm
   name from the id. All four. A, B and D derive the id from the npm name; C derives the npm
   name from a reverse-DNS id.
8. **Units are named under their feature**: `files.explorer`, `files.editor.markdown`. A, C and D.
   Everything a unit declares (extension points, commands, settings) is prefixed with its id. All
   four.
9. **Runtime variants use conditional exports** (`browser`, `node`, `workerd`), with a separate
   package only when the API itself differs. A, B and D. C uses suffix packages instead.
10. **Repositories:**
    - one platform repository holds runtime, porcelain and system units, and in B, C and D the kit;
    - one repository per feature (files, VCS, web apps);
    - one apps repository with a `create-…-app` starter;
    - one frozen legacy repository.

    All four. C also splits the runtime into its own repository, and A the UI kit.
11. **Every repository has the same top-level folders**: `libs/` (or `core/`), `units/`,
    `features/`, `apps/`. A, C and D. B uses `packages/<group>/`.
12. **Legacy is retired, never renamed.** Freeze the old generation, never reuse its names, offer
    a bridge unit and a codemod, and deprecate on npm only after both consumers have moved. All
    four.

## Where they differ

| Axis | A | B | C | D |
|---|---|---|---|---|
| How a name shows its kind | the last segment is a library aspect from a fixed list (`.api` `.core` `.react` `.browser` `.node` `.workerd` `.tools`); no suffix means a unit; `.feature`, `.app` | it doesn't: a unit *is* a library; only `feature-*` and `app-*` are prefixed | an explicit suffix: `.unit`, `.feature`, `.app`; no suffix means a library | punctuation: a dot means a unit, a hyphen or plain name means a library |
| Library vs unit | separate packages (`.api`, `.core`, `.react`) plus a thin unit | the same package (`.` = library, `./ui` = unit) | separate library plus a `.unit` wrapper | one unit package; a library is extracted only when a second consumer appears |
| Contracts | separate `.api` packages (IntelliJ api/impl) | none | none | none |
| React bindings | a separate `.react` package | subpath `./react` | a separate `-react` package | subpath `./react` |
| System unit namespace | `platform.<x>` | plain names, reserved by the platform feature | plain `<x>.unit` | `sys.<x>` |
| Features on npm | yes | yes | yes | no, catalog documents |
| Package count for the platform repository | ~60 (most) | ~30 | ~45 | ~26 (fewest) |

## Pros and cons

**A. Eclipse / IntelliJ: aspect suffixes, api/core/react split, units named under their feature**

- **Pros:**
  - Closest to today's names (`workspace.core`, `*.view.react`), so the fewest changes.
  - The suffix states what a package may depend on.
  - `.api` packages give stable contracts for third-party units.
  - Feature and app as packages give a single place to look.
- **Cons:**
  - A unit has no marker of its own: you have to know the suffix list.
  - It has the most packages, roughly twice the others.
  - Exact pins in features mean a feature release for every unit patch.

**B. npm / VS Code: a unit is a library; the manifest lives in `package.json`**

- **Pros:**
  - The smallest mental model: one package, one name, and the archive is the `npm pack` tarball.
  - The catalog can be any npm registry, with npm provenance as the signature.
  - Dependencies come from data authors already keep.
- **Cons:**
  - A name doesn't show that a package is a unit.
  - Library users get the UI's major version bumps.
  - React becomes an optional peer of every package.
  - Short plain names (`settings`, `commands`) collide with nouns the lower layers already use.

**C. Android / Apple: an explicit kind suffix, reverse-DNS ids**

- **Pros:**
  - The kind is visible at a glance (`settings.unit`, `files.feature`, `notes.app`).
  - Each library sorts next to the unit that wraps it.
  - Runtime and React suffixes make portability checkable by a lint rule.
  - Third-party adapters get unique reverse-DNS names.
- **Cons:**
  - Two identifiers per unit (the reverse-DNS id and the npm name).
  - Long names for nested units.
  - The id root (`org.statewalker`) must be settled forever.
  - A unit's id is tied to its feature, so moving it means a new id and a migration.

**D. Contrarian: only code goes on npm, punctuation shows the kind, few packages**

- **Pros:**
  - The fewest packages.
  - Features and apps can be renamed for free, since they're not on npm.
  - Kubernetes-style `apiVersion`/`kind` manifests and versioned extension points (`…/views@v1`) are the cleanest story for evolving contracts.
  - `sys.*` reads clearly.
- **Cons:**
  - Subpath exports isolate less than separate packages do.
  - A dot-means-unit rule is subtle, and clashes with our published dotted library names (`workspace.core`).
  - It needs a catalog service for features.
  - Extracting a library later is a breaking change for its importers.

## How the current proposal compares

The proposed ADR ([2026-12-10-platform-naming-and-layout](../adr/2026-12-10-platform-naming-and-layout.md))
is closest to **A**: aspect suffixes for libraries, `system.<name>` for core units, and
`.app` for applications. It differs from the shared patterns on five points:
- **Feature:** it has no feature level (pattern 5–6).
- **Names:** integration units are prefixed `fragment-<name>`, not named under their feature
  (pattern 8).
- **Resource model:** it goes into `workspace.core` (pattern 3).
- **Porcelain:** Q16 keeps it inside `system.workspace` (pattern 4).
- **Legacy:** it sits in an in-repository attic rather than a frozen repository (pattern 12).

## Suggestions

Keep what costs nothing to keep (the published dotted library names), and adopt what all four
designers converged on:

1. **Keep A's grammar for libraries:** `{domain}.{aspect}[.{modifier}]`, aspects from a fixed
   list (`core`, `browser`, `node`, `workerd`, `view.react`, `view.shadcn`). It matches every
   published name, so it costs nothing.
2. **Name units under their feature, and drop the `fragment-` prefix**:
   - an integration unit becomes `files.explorer`, `files.editor.markdown`, `files.storage.s3`;
   - its id is `org.statewalker.files.explorer`, derived from the npm name;
   - core units stay `system.<name>`, which already fits.

   None of these is published yet, so this is free. A unit is recognized by having
   `fragment.jsonc` and no aspect suffix (a lint rule).
3. **Introduce the feature level:** a code-free package `{feature}.feature` holding a
   `feature.json` that lists its units with exact versions. `platform.feature` holds the 13
   system units. Applications reference features and units with ranges.
4. **Make the resource model a library of its own**, beneath the porcelain: the resource half of
   `files.core`, under a domain name such as `resources.core` (unpublished, so free). This
   reverses the earlier "into `workspace.core`" proposal.
5. **Reconsider Q16:** keep the porcelain as a library, `workspace.core` 0.10, wrapped by the
   `system.workspace` unit, as A, C and D do. Server halves, agents and other repositories then
   import the library without the unit.
6. **One unit = one package with `.`, `./client` and `./server`** (already true for `system.*`).
   Runtime variants use conditional exports; a separate `.browser`/`.node` package only when the
   API differs.
7. **Repositories:**
   - **statewalker-platform:** runtime, porcelain, system units and kit.
   - **One repository per feature:** for example `statewalker-files` rather than
     `statewalker-fragment-files`, since the repository holds a feature.
   - **Apps:** apps stay in the platform repository for now; a separate apps repository with a
     starter is a later step.
   - **Legacy:** the 0.9 generation is frozen, never renamed. Instead of moving it into the
     platform's attic, consider keeping it where it came from: **statewalker-shell-react becomes
     the frozen legacy repository** rather than being archived now.
8. **Prefix every contribution with its unit id** (`<unit-id>/<point>`). Consider D's versioned
   extension points (`…/views@v1`) when the first contract breaks.

Points 2, 3, 4, 5 and 7 change the proposed ADR. They are for the human to decide on #712.
