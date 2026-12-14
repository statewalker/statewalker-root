# Platform naming and code layout

**Status**: proposed, 2026-12-10; amended by [fragment-and-key-naming](2026-12-14-fragment-and-key-naming.md) (ids `org.statewalker.<name>` and packages `@statewalker/fragment.<name>` replace `org.statewalker.fragment-<name>` and `fragment-<name>` in rules 2, 3 and 5, the integration-fragment row and the demo fragments' ids; files, explorer and s3 are core `system.*` fragments shipped with the platform, so §3's placement of `fragment-files`, `fragment-s3` and their views in `statewalker-fragment-files` no longer holds); amended by [library-package-families](2026-12-14-library-package-families.md) (§2's repository-wide rule and aspects: the platform's libraries are `@statewalker/core.{domain}[.{aspect}]`, aspects none, `view`, `view-react`, `view-shadcn`, `browser`, `node`, `workerd`). To be decided on
[Platform API review: decide package names and repository organization](https://github.com/statewalker/statewalker-root/issues/712),
on the map [statewalker-root#699](https://github.com/statewalker/statewalker-root/issues/699). Built
on [platform-package-naming](../research/platform-package-naming.md) (inventory, npm costs) and
the answers given so far on #703 (2026-12-10, [grilling record](https://github.com/statewalker/statewalker-root/issues/703#issuecomment-7619391106)): the Workspace / Project / Resource porcelain is the
platform's main API, `files.core` splits, and a core fragment provides the workspace.

## Context

statewalker-platform holds 52 packages: 23 are published (the 0.9 workspace family, its views, the
attic, `ui.view.shadcn`) and 29 are not (the kernel family). The repository-wide naming rule
(`CLAUDE.md`, "Package names") does not cover fragments' own packages or apps, and several names
mislead (`platform.*` is not the platform's core, `ui.view.react` is not a UI kit, there are three
`Settings` types). The renames are cheap now: no kernel-family package is on npm yet.

## 0. Principles

Every rule below follows from these.

1. **A name says what a module is.** The domain says which concept it is about (`workspace`,
   `files`, `kernel`); the aspect says its role or where it runs (`core`, `browser`, `node`,
   `view`); the modifier says its technology (`react`, `shadcn`). Read left to right, the name
   answers "about what, in which role, with what".
2. **One concept, one domain, one home.** A concept (files, settings, MIME types, commands) is
   modelled in exactly one package. Others reach it through that package, never through a copy.
3. **Logic is portable by default.** Anything that can run everywhere is a `.core` (browser, Node,
   Workers, tests); what a runtime adds is a thin runtime adapter (`.browser`, `.node`, `host-*`)
   over the same contract.
4. **Views are adapters, not owners.** A `.view.*` package renders a model it is given (a `.core`
   model or porcelain adapters) and sends commands back. It holds no business logic and never reads
   storage directly: everything high-level goes through the porcelain.
5. **Dependencies point one way, and the name shows it.** `view → core`, `browser/node → core`,
   fragment → libraries, application → fragments, platform repository → lower layers. A package
   never depends on a kind or a layer above it.
6. **The folder is the kind.** A module's kind (library, view, fragment, app, retired) decides its
   folder; the folder name equals the unscoped package name.
7. **A fragment is a unit of distribution, so its package is its id.** A fragment's aspects
   (client, server, per-runtime manifests) are folders inside it, not separate packages.
8. **The platform holds what everybody builds on; features live in fragment repositories.** A
   module moves into statewalker-platform only if most applications need it.
9. **Applications are definitions, not code.** An app is a brand, a baseline of fragments and a
   layout on the template app.
10. **Published names are forever.** A published package is retired (attic, then deprecation),
    never renamed in place or reused for something else. Rename only what npm has never seen.

## 1. Kinds of module

Every module of the platform is one of these kinds. The kind fixes its name, its folder and what
it may depend on.

| Kind | What it is | Name | Folder | May depend on |
|---|---|---|---|---|
| **Kernel library** | the loader, manifests, registry, the fragments' client API | `{domain}.core` (`kernel.core`, `client.core`) | `packages/` | lower layers only |
| **Porcelain** | Workspace / Project / Resource and their adapters; the resource model (resource URIs, mounts, the MIME table) | `workspace.core` (portable), `workspace.{browser,node}` (runtime adapters) | `packages/` | kernel libraries, lower layers |
| **Platform library** | any other UI-free logic the platform builds on | `{domain}.core` | `packages/` | kernel libraries, porcelain |
| **Runtime adapter** | the same contract for one runtime | `{domain}.{browser,node}`; a fragment host: `host-{runtime}.{aspect}` | `packages/` | its `{domain}.core` |
| **View adapter** | React components and hooks over a `.core` model or over porcelain adapters; no business logic, no storage access | `{domain}.view.react`; a component kit: `{domain}.view.shadcn` | `packages-react/` | its `{domain}.core`, `workspace.view.react`, `ui.view.shadcn` |
| **Core fragment** | system code shipped with the platform, reserved id `system.<name>` | `system.<name>`: the id itself | `fragments/system.<name>/` | kernel libraries, porcelain, view adapters (client half only) |
| **Integration fragment** | an installable fragment, id `org.statewalker.fragment-<name>` | `fragment-<name>`: the id without `org.statewalker.` | its own repository `statewalker-fragment-<name>` | published platform packages only |
| **Application** | an application definition: brand, baseline of fragments, layout | `{name}.app`, private | `apps/{name}/` | fragments through the baseline; `app-shell.*` |
| **Tooling** | building, packing and testing fragments and apps | `devkit.{core,node}` | `packages/` | kernel libraries |
| **Attic** | published packages the platform no longer builds on, kept for their consumers | unchanged published name | `packages-attic/` | anything they already depend on |

## 2. Naming rules

The repository-wide rule stays: `@statewalker/{domain}.{aspect}[.{modifier}]`, the folder named
after the unscoped name. This decision adds:

1. **Aspects:** `core` (UI-free, portable: browser, Node, Workers), `browser`, `node`, `view`
   (rendering, always with a modifier: `react`, `shadcn`), `app` (private applications only).
2. **A fragment's own package is its id without `org.statewalker.`:** `system.<name>` for a core
   fragment, `fragment-<name>` for an integration fragment. No aspect: a fragment's aspects are its
   folders (below), not its packages.
3. **Reserved prefixes:** `system.` and `fragment-` belong to fragments' own packages; a library
   never starts with them. `host-` names fragment hosts. Infrastructure families keep theirs
   (`webrun-*`, `vcs-*`, `httpeers-*`, `indexer-*`, `shared-*`).
4. **Libraries a fragment wraps** follow the general rule in the fragment's repository
   (`files-explorer.core`, `files.view.react`), not the `fragment-` prefix.
5. **Ids never change once shipped.** Every non-core fragment id is
   `org.statewalker.fragment-<name>`, demos included, so any fragment can leave for its own
   repository without a migration.
6. **A published name is never reused** for a different package (`platform.core` stays retired).

## 3. Folders

**statewalker-platform:**

```
packages/          kernel, porcelain, platform libraries, runtime adapters, tooling (no React: lint)
packages-react/    view adapters (*.view.react, *.view.shadcn)
fragments/         core fragments, system.<name>/
apps/              application definitions on the template app, {name}/
packages-attic/    retired published packages, until their consumers move
tests/             cross-package and runtime tests (CI runs server halves per runtime)
scripts/           repository scripts
```

**Inside a library package:** `src/` (sources; `index.ts` is the public entry), `tests/`,
`README.md`, `package.json`, build and test configs.

**Inside a fragment** (`fragments/system.<name>/`, or a `statewalker-fragment-<name>` repository's
`fragment/`): `fragment.jsonc` (manifest), `fragment.<aspect>.jsonc` (per platform aspect),
`src/` (React-free logic, export `.`), `client/` (the client aspect, export `./client`; React
allowed), `server/` and `wrangler.jsonc` (the server half, if any), `l10n/`, `tests/`.

**Inside an application:** `application.json` (brand, baseline with version ranges, layout),
`fragments/` (the app's own demo fragments, ids `org.statewalker.fragment-<name>`), `tests/`.
No build, launch or ServiceWorker code: that is `app-shell.*` and the template app.

**A `statewalker-fragment-<name>` repository:** `fragment/` (the fragment package
`fragment-<name>`), `packages/` (its UI-free libraries), `packages-react/` (its view adapters),
`apps/` (a demo app), with the same rules.

## 4. Packages: today → target

`kept` = name unchanged. "npm" is the state on 2026-12-10. Proposed choices that need your answer
are marked **(choose)**.

### Kernel, porcelain, platform libraries (`packages/`)

| Today | npm | Target | Action |
|---|---|---|---|
| `kernel.core` | private | kept | publish (#644) |
| `client.core` | private | kept | publish (#644); exposes the porcelain through a `workspace` entry |
| `workspace.core` | 0.9.0 | kept, **0.10** | becomes the porcelain: adapter hosts, natures, `ProjectBuilder`, and the resource model taken from `files.core`; drops its Settings/Secrets files, `files:*` commands, service locator |
| `workspace.browser` | 0.9.0 | kept, **0.10** | browser mounts and handle persistence for the porcelain |
| `files.core` (resource half: URIs, mounts, mount-type contract, streams, MIME) | not on npm | **into `workspace.core`** (choose: or kept as a platform `files.core` under the porcelain) | split |
| `files.core` (UI half: explorer, panels, transfer, default editor) | not on npm | `files-explorer.core`, in `statewalker-fragment-files` | split, then move (#631) |
| `fragment-build.core` / `.node` | private | **`devkit.core` / `devkit.node`** (choose the name) | rename before first publish |
| `app-shell.browser` / `.node` | private | kept | keep |
| `host-cloudflare.core`, `host-jobs.node` | private | kept | keep |
| `platform.core`, `platform.browser` | 0.9.0 | kept name, `packages-attic/` | move `createBrowserHostServices` to `system.host`'s `client/`, then attic; deprecate as sandclaw moves |
| `shell.core`, `render.core`, `settings.core`, `mime.core`, `inline.core` | 0.9.0 / 0.4.3 | kept names, `packages-attic/` | attic; `mime.core` deprecated for `files.core`/`workspace.core`; `inline.*` to sandclaw |

### View adapters (`packages-react/`)

| Today | npm | Target | Action |
|---|---|---|---|
| `ui.view.shadcn` | 0.1.5 | kept | keep: the component kit |
| shell-react's `workspace.view.react` | 0.5.0 | kept, `packages-react/`, new minor | porcelain hooks: `useWorkspace`, `useProject`, `useResource`, `useAdapter` (#245) |
| `files.view.react` | not on npm | kept, `statewalker-fragment-files` | move (#631); reads resources through `workspace.view.react` |
| `file-editor.view.react` | private | `files-editor.view.react`, `statewalker-fragment-files` | rename (choose: or keep), move |
| `ui.view.react` | 0.5.0 | kept name, `packages-attic/` | attic; its hooks go to `workspace.view.react` |
| `shell.view.react`, `settings.view.react`, `render.view.react`, `inline.view.react` | 0.5.0 / 0.3.0 | kept names, `packages-attic/` | attic |

### Core fragments (`fragments/`)

| Today | Target | Action |
|---|---|---|
| `system.a2ui`, `system.agents`, `system.appearance`, `system.commands`, `system.fragments`, `system.host`, `system.l10n`, `system.profile`, `system.security`, `system.settings`, `system.tasks`, `system.workbench` | kept | keep; legal under rule 2 |
| (new) | **`system.workspace`** | the 13th core fragment: owns the user's workspace instance and fronts settings, vault, access, commands, l10n (#703 Q3, Q14) |

### Applications (`apps/`)

| Today | Target | Action |
|---|---|---|
| `assistant.app`, `notes.app`, `sandbox.app`, `template.app` | kept | keep; demo fragment ids become `org.statewalker.fragment-<name>` (rule 5) |
| `files.app` | kept, `statewalker-fragment-files` `apps/files` | move (#631) |
| `lunora-todos.fragment` (in `apps/notes`) | none | delete with the Lunora prototype |

### Integration fragments (own repositories)

| Repository | Fragment packages | Libraries |
|---|---|---|
| `statewalker-fragment-files` | `fragment-files`, `fragment-text-editor`, `fragment-markdown`, `fragment-image-viewer`, `fragment-portable-text`, `fragment-s3` | `files-explorer.core`, `files.view.react`, `files-editor.view.react` |
| `statewalker-fragment-vcs` | `fragment-vcs` | `workspace-vcs.core` (from the attic, name kept) |
| `statewalker-fragment-webapp` | `fragment-webapp` | `webapp.core`, `webapp.browser`, `webapp.view.react` |

### Attic (`packages-attic/`)

| Package | Action |
|---|---|
| `backbone.core`, `backbone.browser`, `backbone.node` | deprecate on npm, delete |
| `explorer.core` | deprecate once `files.core` / `workspace.core` 0.10 is published |
| `platform.node` | deprecate when sandclaw's `app-shell` drops it |
| `webapp.*`, `workspace-vcs.core` | move to their fragment repositories |
| shell-react's `explorer.view.react`, `mime.view.{image,markdown,pdf,video}`, `webapp.view.react` | arrive here (#245), then leave for the fragment repositories |

## Consequences

- No published package is renamed. Costs on npm: first publishes for names that don't exist yet
  (`devkit.*`, `system.*` and `fragment-*` when #644 publishes them) and 17 deprecations, all on
  names the platform no longer uses ([research](../research/platform-package-naming.md) §7).
- `workspace.core` 0.10 is a new minor: sandclaw (`^0.7`) and shell-react (`^0.9`) keep resolving
  their line until they move.
- #631 moves only the fragment half of `files.core`; the resource model stays under the porcelain.
- `CLAUDE.md` "Package names" gets rules 1–3 of §2; ADR 2026-11-19 decision 2 gets §3's folder list.
