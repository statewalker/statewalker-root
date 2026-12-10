# How are statewalker-platform's packages named and organized, and what would a consistent scheme look like?

Research for [statewalker-root#711](https://github.com/statewalker/statewalker-root/issues/711),
part of the map [statewalker-root#699](https://github.com/statewalker/statewalker-root/issues/699)
(platform API review, with Workspace / Project / Resource as the porcelain layer), 2026-12-10.
It feeds the decision ticket [#712](https://github.com/statewalker/statewalker-root/issues/712).
Statements marked **(inference)** are this note's own reasoning, not a source's claim.

It builds on three notes of the same map and doesn't repeat them:
[platform-api-surface.md](platform-api-surface.md) (#700: what each package exports, who imports it,
the two families), [platform-cleanup-inventory.md](platform-cleanup-inventory.md) (#708: attic,
version lines, #644 publishes) and [workspace-api-history.md](workspace-api-history.md) (#701: what
the Workspace / Project / Resource API did).

## Sources

- **statewalker-platform** at `068e0a5` (`main`, 2026-12-09), a read-only clone. Every
  `package.json` under `packages/`, `packages-react/`, `packages-attic/`, `fragments/`, `apps/`
  and `apps/*/fragments/*`; every `fragment.jsonc` (the `id`); `README.md`; `apps/README.md`;
  `packages/kernel.core/src/ids.ts`; `packages/files.core/src/index.ts` and its README;
  `tests/no-react-in-packages.test.ts`. Paths are relative to
  `github.com/statewalker/statewalker-platform/blob/main/` unless stated.
- **sandclaw** at `4688d01` and **statewalker-shell-react** at `891f6cc` (clones under
  `repos/`, 2026-12-09): every `package.json` and `pnpm-workspace.yaml` (catalog ranges). Also
  grepped: statewalker-sandbox, statewalker-ai and the other clones in `repos/` for the platform's
  package names. The private statewalker-sites was not read.
- **npm**, `npm view @statewalker/<name> version deprecated time.modified`, 2026-12-10. None of
  the published platform packages is deprecated today. Download counts were not read.
- **Rules:** the root [`CLAUDE.md`](../../../CLAUDE.md) "Package names" (lines 77–84); ADR
  [platform-project-and-fragment-repositories](../adr/2026-11-19-platform-project-and-fragment-repositories.md)
  (decisions 2 and 4, amendment of 2026-12-08); ADR
  [kernel-and-core-fragments](../adr/2026-11-20-kernel-and-core-fragments.md) decision 3 (the
  reserved `system.` prefix).
- **Issues** (REST API, 2026-12-10): #699, #703, #711, #712, #631, #644.

## Answer

- **52 workspace packages**: 18 in `packages/`, 8 in `packages-react/`, 8 in `packages-attic/`,
  12 core fragments, 5 apps, and one app fragment with its own `package.json`
  (`lunora-todos`). The other 17 app fragments live inside their app's package. **23 are
  published** on npm, all in the 0.9 "workspace" family, its views, the attic, and
  `ui.view.shadcn`. **The 29 kernel-family packages are private or not yet on npm**, so their
  names can still change for free (`README.md:122`: they "stay private until their names are
  confirmed").
- **Breaking the naming rule:** the 12 `system.*` core fragments (no aspect; the name is the
  fragment id), the 5 apps (`{name}.app`, an aspect the rule doesn't list, folder `apps/{name}`
  not matching), `fragment-build.*` (it sits in the `fragment-<name>` namespace the ADR reserves
  for fragments' own packages), and `lunora-todos.fragment`. Everything else conforms. All folders
  follow the ADR's layout, except that the 0.9 family sits in `packages/` and `packages-react/`
  though the platform doesn't use it (the attic rule of ADR decision 2).
- **Misleading names** come almost all from the 0.9 family: `platform.*` (host commands, not "the
  platform"), `shell.*` (a second shell beside `system.workbench` and `app-shell.*`), `ui.view.react`
  (workspace hooks, not a UI kit), `settings.core` (dialog state, a third `Settings`), `render.*`
  (json-render, against the A2UI ADR), `mime.core` (renderers, not MIME types).
- **Proposal:** keep the kernel family's names (rename only `fragment-build.*`), codify two
  exceptions in the rule (core fragments, apps), move the platform-unused 0.9 family to the attic
  under its published names, and **make `@statewalker/workspace.core` the porcelain's home on a
  new 0.10 line**. A 0.x caret range doesn't cross a minor, so neither sandclaw (`^0.7.0`) nor
  shell-react (`^0.9.0`) picks up 0.10 by accident; no rename or deprecation is needed for it.
  The resource model (file URIs, mounts, the MIME table) should come down from `files.core`
  into the platform, because `files.core` leaves for `statewalker-fragment-files` (#631) and a
  platform package can't depend on a fragment repository **(inference)**.
- **npm cost:** the proposal renames **no published package**. It costs deprecations of 14
  published names (later, as their consumers move) plus the 3 `backbone.*` (17 in all), and one first publish
  per new name (`devkit.*`, `fragment-*`). The migration work falls on sandclaw (9 package
  manifests; 2 more use only `ui.view.shadcn`, which stays) and shell-react (9 packages, to be moved by #245 and archived).

## 1. Inventory

Columns: **npm** is the published `latest` (or "private", or "not on npm" for public `0.0.0`);
**Tier** is the longest chain of in-repository `@statewalker/*` dependencies (0 = none), inside
the repository's layer L4 ([`docs/projects.md`](../../../docs/projects.md) line 20); **Rule** is the
`CLAUDE.md` naming rule (lines 77–84), **ADR** the folder layout of ADR 2026-11-19 decision 2.
Fragment id: from `fragment.jsonc`; "backbone init" means the package exports a `./fragment`
entry (an `init(ctx)` for the attic's backbone loader) with no id.

### 1.1 `packages/` (UI-free, isomorphic)

| Folder / npm name | npm | Tier | Family | Fragment id | Rule | ADR |
|---|---|---|---|---|---|---|
| `kernel.core` | private 0.1.0 | 0 | kernel | none | yes | yes |
| `client.core` | private 0.1.0 | 0 | kernel | none | yes | yes |
| `files.core` | not on npm (0.0.0, public) | 0 | kernel | none | yes | yes; leaves for `statewalker-fragment-files` (#631) |
| `fragment-build.core` | private 0.1.0 | 1 | kernel | none | **no**: domain `fragment-build` reads as fragment `build`, aspect `core` (ADR decision 4: "further packages `@statewalker/fragment-<name>.<aspect>`") | yes |
| `fragment-build.node` | private 0.1.0 | 2 | kernel | none | **no**, same | yes |
| `host-cloudflare.core` | private 0.0.0 | 1 | kernel | none | yes | yes |
| `host-jobs.node` | private 0.0.0 | 3 | kernel | none | yes | yes |
| `app-shell.browser` | private 0.0.0 | 4 | kernel | none | yes | yes |
| `app-shell.node` | private 0.0.0 | 4 | kernel | none | yes | yes |
| `workspace.core` | 0.9.0 | 0 | 0.9 | backbone init (+ `./files-fragment`) | yes | **no**: unused by the platform (attic rule) |
| `workspace.browser` | 0.9.0 | 1 | 0.9 | backbone init | yes | **no**, same |
| `platform.core` | 0.9.0 | 1 | 0.9 | none | yes | **no**, transitive use only |
| `platform.browser` | 0.9.0 | 2 | 0.9 | none | yes | yes (one function used, `packages/app-shell.browser/src/boot.ts:39`, `:788`) |
| `render.core` | 0.9.0 | 1 | 0.9 | backbone init | yes | **no** |
| `settings.core` | 0.9.0 | 1 | 0.9 | backbone init | yes | **no** |
| `shell.core` | 0.9.0 | 2 | 0.9 | backbone init | yes | **no** |
| `mime.core` | 0.9.0 | 3 | 0.9 | backbone init | yes | **no** (and deprecated by the ADR amendment once `files.core` is published) |
| `inline.core` | 0.4.3 | 0 | 0.9 | backbone init | yes | **no** |

### 1.2 `packages-react/` (views)

| Folder / npm name | npm | Tier | Family | Fragment id | Rule | ADR |
|---|---|---|---|---|---|---|
| `ui.view.shadcn` | 0.1.5 | 0 | shared | backbone init | yes | yes |
| `files.view.react` | not on npm (0.0.0, public) | 1 | kernel | none | yes | yes; leaves with #631 |
| `file-editor.view.react` | private 0.0.0 | 1 | kernel | none | yes (domain `file-editor` beside `files`) | yes; leaves with #631 |
| `ui.view.react` | 0.5.0 | 2 | 0.9 | backbone init | yes, but no `ui.core` and it is not a UI kit (§3) | **no** |
| `render.view.react` | 0.3.0 | 0 | 0.9 | none | yes | **no** |
| `shell.view.react` | 0.5.0 | 3 | 0.9 | backbone init | yes | **no** |
| `settings.view.react` | 0.5.0 | 3 | 0.9 | backbone init | yes | **no** |
| `inline.view.react` | 0.5.0 | 4 | 0.9 | backbone init | yes | **no** |

### 1.3 `packages-attic/`

All published, last on 2026-11-29. All conform to the rule; all sit where ADR decision 2 (amended
2026-11-29) puts them.

| Folder / npm name | npm | Tier | Fragment id | Users outside (catalog range) |
|---|---|---|---|---|
| `backbone.core` / `.browser` / `.node` | 0.4.3 | 0 / 1 / 1 | none | none |
| `explorer.core` | 0.9.0 | 4 | backbone init | sandclaw `^0.7.0` (`file-panels.core`, `chat-mini.app`), shell-react `^0.9.0` (`explorer.view.react`) |
| `platform.node` | 0.9.0 | 2 | none | sandclaw `^0.7.0` (`packages/app-shell`) |
| `webapp.core` | 0.9.0 | 1 | none | none |
| `webapp.browser` | 0.9.0 | 3 | none | shell-react `^0.9.0` (`webapp.view.react`) |
| `workspace-vcs.core` | 0.10.0 | 1 | none | none |

### 1.4 `fragments/` (core fragments)

All twelve: private 0.1.0, folder `fragments/system.<name>`, npm name `@statewalker/system.<name>`,
fragment id `system.<name>` (`fragments/*/fragment.jsonc` line 5). Exports `.` (React-free `src/`)
and `./client` (the client aspect, may use React; e.g. `fragments/system.settings/package.json`).

| Package | Tier | Package depends on |
|---|---|---|
| `system.a2ui`, `system.appearance`, `system.l10n`, `system.commands` | 1 | `kernel.core` (+ `shared-commands`) |
| `system.fragments`, `system.profile`, `system.settings` | 1 | `kernel.core`, `ui.view.shadcn` |
| `system.host` | 1 | `kernel.core`, `client.core` |
| `system.security`, `system.tasks`, `system.workbench` | 2 | `system.commands` |
| `system.agents` | 3 | `system.security` |

**Rule: no** — no aspect, so the rule would parse `system.commands` as domain `system`, aspect
`commands` **(inference)**. **ADR: yes.** The name equals the id the kernel ADR fixes (decision
3; `packages/kernel.core/src/ids.ts:2`), which is the one exception to reverse-domain ids.

### 1.5 `apps/` and their fragments

| Folder | npm name | Fragments (id) | Rule |
|---|---|---|---|
| `apps/assistant` | `@statewalker/assistant.app`, private | `org.statewalker.chat`, `.model-proxy`, `.planner`, `.tally`, `.todos` | **no**: aspect `app` not in the rule; folder ≠ unscoped name |
| `apps/files` | `@statewalker/files.app`, private | `org.statewalker.fragment-files`, `fragment-image-viewer`, `fragment-markdown`, `fragment-portable-text`, `fragment-s3`, `fragment-text-editor` | same; the fragment ids conform to ADR decision 4 |
| `apps/notes` | `@statewalker/notes.app`, private | `org.statewalker.notes`, `.notes-export`, `.surfaces`, `.jobs-demo`, `.lunora-todos` | same; `lunora-todos` has its own package `@statewalker/lunora-todos.fragment` (aspect `fragment`, not in the rule) |
| `apps/sandbox` | `@statewalker/sandbox.app`, private | `org.statewalker.notebook` | same |
| `apps/template` | `@statewalker/template.app`, private | `org.statewalker.hello` | same |

App fragments have no package of their own; their ids follow two patterns:
`org.statewalker.fragment-<name>` (files app, ready for its own repository) and
`org.statewalker.<name>` (every other demo). The kernel's own doc example,
`org.statewalker.fragment-notes` (`packages/kernel.core/src/ids.ts:13`, `:25`), names an id that
doesn't exist; the notes fragment is `org.statewalker.notes`
(`apps/notes/fragments/notes/fragment.jsonc:8`). sandclaw names its apps three ways:
`peershare.app`, `chat-mini-app`, `wiki-viewer-app` (`repos/sandclaw/apps/*/package.json:2`).

## 2. Names that break the rule

| Name | Breaks | Cost to fix now | Proposal |
|---|---|---|---|
| `system.*` (12) | no aspect | free (private) — but the name equals a fixed id | **Amend the rule**: "a fragment's own package is named after its id without `org.statewalker.`": `fragment-<name>` for integration fragments, `system.<name>` for core fragments. One mapping, no new exception per fragment. The alternative, `@statewalker/fragment-system-<name>`, breaks the id→name mapping and makes 12 imports longer for nothing **(inference)**. |
| `fragment-build.core` / `.node` | sits in the `fragment-<name>.<aspect>` namespace | free (private, not on npm) | **Rename** before #644's first publish, to a domain outside `fragment-`: e.g. `devkit.core` / `devkit.node` (free on npm, 2026-12-10). Then reserve `fragment-` in the rule for fragments' own packages. |
| `*.app` (5) | aspect `app`; folder `apps/<name>` | free (private, never published) | **Amend the rule**: private apps are `@statewalker/<name>.app` in `apps/<name>`. Same pattern as sandclaw's `peershare.app` (its `*-app` names would follow when it moves to sandclaw-ai). |
| `lunora-todos.fragment` | aspect `fragment` | free | Deleted with the Lunora prototype ([cleanup note](platform-cleanup-inventory.md) §5). |
| Demo fragment ids `org.statewalker.<name>` | not ADR decision 4's form, which binds only fragments with their own repository | free until shipped (ids never change once shipped, kernel ADR "Considered options") | Optional: use `org.statewalker.fragment-<name>` everywhere so any demo can leave for its own repository unchanged; at least fix the doc example in `ids.ts:13`. |

## 3. Names that overlap or mislead

| Word | Meanings today | Where | Proposal |
|---|---|---|---|
| **platform** | the repository and subject; `platform.core` = `platform:*` host commands (clipboard, pickers, preferences, URL state); `platform.browser` = their browser handlers + `createBrowserHostServices` | `packages/platform.*`, attic `platform.node` | `@statewalker/platform.core` reads as "the platform's core", which is `kernel.core`. Move `createBrowserHostServices` to `system.host`'s `client/` (it is the default of its `host-services` point), then the whole `platform.*` trio goes to the attic. Never reuse the name for a new package **(inference)**. |
| **kernel / client / shell** | `kernel.core` = loader and registry; `client.core` = fragments' client API; `shell.core` = 0.9 dock commands and slots; `shell.view.react` = 0.9 dockview host; `app-shell.*` = what every kernel app boots with; `system.workbench` = the real workbench; statewalker-shell-react = a repository | | Once `shell.*` is in the attic, "shell" means only `app-shell.*` and "workbench" only `system.workbench`. Keep `kernel.core`, `client.core` (the client aspect's API, matching `fragment.client.jsonc`) and `app-shell.*` **(inference)**. |
| **Settings** | `workspace.core` `Settings` (JSON files under `.settings/`); `settings.core` `Settings` = the settings dialog's open state (`packages/settings.core/src/public/settings.adapter.ts:5-7`); `system.settings` `Settings` (schemas, values in `system.profile`) | | `settings.core` / `settings.view.react` to the attic; the porcelain's workspace-level `Settings` fronts `system.settings` (pending #703). One type named `Settings` remains. |
| **ui** | `ui.view.shadcn` = the shadcn kit every kernel-family view uses; `ui.view.react` = `useAdapter`, `useSlot`, `AppWorkspaceProvider`, `DirectoryPickerEmptyState` over `workspace.core` (`packages-react/ui.view.react/src/public/index.ts:1-16`) | | `ui.view.react` is not a React UI kit; it is the 0.9 workspace's hooks. Attic; its `useAdapter` / workspace provider belong to the porcelain's `workspace.view.react` (§6). |
| **render / declarative UI** | `render.core` / `render.view.react` = json-render specs; `system.a2ui` = A2UI | | Contradicts the A2UI ADR (decision 1). Attic. |
| **mime / files / explorer** | `mime.core` = renderer slots and `files:open`, not MIME types; MIME tables in `workspace.core`, `files.core`; explorer models in `explorer.core` and `files.core`; shell-react's `mime.view.*` | | ADR amendment already folds `mime.core` / `explorer.core` into `files.core`. Add: one MIME table, in the resource model (§6). |
| **host** | `system.host` = device host services (clipboard, pickers, URL state); `host-cloudflare.core`, `host-jobs.node` = fragment hosts (where server halves run, ADR fragment-host-and-routing) | | Mild. Keep the `host-*` family for fragment hosts; `system.host`'s id is fixed by the kernel ADR. Note it in the GLOSSARY rather than rename **(inference)**. |
| **app-shell** | platform `app-shell.browser` / `.node`; sandclaw's private `@statewalker/app-shell` 0.0.0 (`repos/sandclaw/packages/app-shell/package.json`), a 0.9-family shell | | No npm clash (sandclaw's is private, and leaves for sandclaw-ai). Keep. |
| **file / files** | `files.core`, `files.view.react`, `file-editor.view.react` | | Singular vs plural domain in one family. Low value; keep, or rename to `files-editor.view.react` while it is private and moves with #631. |

## 4. Domains to merge or split

- **Merge: the resource model.** File URIs, the mount table and `composeFiles` (`files.core`),
  the MIME table (`workspace.core` `src/internal/mime-types.ts`, `files.core` `model.ts`), and
  `Workspace.files` (one `FilesApi`) are one concern: what a Resource is and where it lives. Today
  they are spread over three packages ([api surface](platform-api-surface.md) §2).
- **Split: `files.core`.** It holds two things (`packages/files.core/src/index.ts:1-14`): the
  resource model above (`model.ts`, `mounts.ts`, `mount-types.ts`, `streams.ts`) and the files
  fragment's UI state (`explorer-model.ts`, `panel-model.ts`, `transfer.ts`,
  `default-editor.ts`). The first is what the porcelain needs below every fragment; the second
  belongs to the files fragment. #631 moves all of it out of the platform, which would leave the
  porcelain without its file model **(inference)**.
- **Split: `workspace.core`.** It holds the adapter hosts and natures (keep), plus a service
  locator, `Settings`/`Secrets` file stores, `files:*` commands, a copy of
  `platform:pick-directory`, and a re-export of all of `webrun-builder`
  ([history](workspace-api-history.md) §10). The 0.10 line keeps the first and drops or re-points
  the rest (#703).
- **Merge: shell views.** `shell.*`, `render.*`, `settings.*`, `ui.view.react`, `inline.*` and
  `system.workbench` model the shell twice; nothing to merge in code, the 0.9 half retires to the
  attic.
- **Keep apart:** `kernel.core` / `client.core` (manifests and registry vs the facade a fragment's
  client half imports; merging would put the kernel in every fragment's import map); `files.view.react`
  / `file-editor.view.react` (the editor depends on `client.core` and the files fragment's commands,
  the tree view doesn't).

## 5. What moves to fragment repositories

| Repository | Fragment package (id) | Libraries | From |
|---|---|---|---|
| `statewalker-fragment-files` (#631) | `fragment-files` (`org.statewalker.fragment-files`); editors and storages in the same repository: `fragment-text-editor`, `fragment-markdown`, `fragment-image-viewer`, `fragment-portable-text`, `fragment-s3` | `files.core` (UI state only, if §4's split is taken), `files.browser`, `files.view.react`, `file-editor.view.react` | `apps/files`, `packages/files.core`, `packages-react/files.*` |
| same, later | (viewers become editor fragments) | shell-react's `explorer.view.react`, `mime.view.{image,markdown,pdf,video}`: attic first (#245), deprecate when the fragments cover them | statewalker-shell-react |
| VCS fragment (#210, #706) | `fragment-vcs` | `workspace-vcs.core` (keep the name: renaming costs a first publish and a deprecation for a package without users) | `packages-attic/` |
| web-app fragment (#706) | `fragment-webapp` | `webapp.core`, `webapp.browser`, `webapp.view.react` | attic, shell-react |
| none: sandclaw / sandclaw-ai | | `inline.core`, `inline.view.react` (sandclaw is the only user) | attic |

## 6. Proposed target layout and naming

### 6.1 The porcelain's home

| Option | Names | npm cost | Verdict |
|---|---|---|---|
| **A. `workspace.*` on a new 0.10 line** | `workspace.core` (Workspace / Project / Resource, `AdaptersRegistry`, natures, `ProjectBuilder`, the resource model: URIs, mounts, MIME), `workspace.browser` (browser mounts, handle persistence), `workspace.view.react` (hooks: `useWorkspace`, `useResource`, `useAdapter`) | none: 0.x carets stop at the minor (`^0.9.0` = `<0.10.0`), so sandclaw (`^0.7.0`, `repos/sandclaw/pnpm-workspace.yaml:85-87`) and shell-react (`^0.9.0`, `repos/statewalker-shell-react/pnpm-workspace.yaml:41-42`) keep resolving the old line | **Recommended.** The word is already the glossary's and the map's; the old consumers opt in. |
| B. A new name (`porcelain.core`, or `project.core` + `resource.core`) | | first publish of each name, `workspace.*` deprecated, every consumer edited | "Porcelain" is jargon; splitting the three levels across packages splits one adapter registry. |
| C. Inside `client.core` | | none | `client.core` is the client aspect's facade with no dependencies; the porcelain also runs in server halves and agents. Expose it through `client.core` (a `workspace` entry), don't implement it there **(inference)**. |

Under A, `workspace.core` moves down to tier 1 (it needs `files.core`'s URIs and mounts, or takes
them over, and `kernel.core` types for identity), and the kernel family uses it; whether a core
fragment (`system.workspace`) owns the instance is #703's question. `workspace.view.react` comes
from shell-react through the attic (#245) and starts its own new minor line in `packages-react/`.

### 6.2 Target per package

| Today | Target | Where | Action |
|---|---|---|---|
| `kernel.core`, `client.core` | same | `packages/` | keep; publish (#644) |
| `fragment-build.core` / `.node` | `devkit.core` / `devkit.node` (or another non-`fragment-` domain) | `packages/` | rename before first publish |
| `app-shell.browser` / `.node`, `host-cloudflare.core`, `host-jobs.node` | same | `packages/` | keep |
| `workspace.core`, `workspace.browser` | same, 0.10 | `packages/` | porcelain (§6.1) |
| `files.core` resource half | into `workspace.core` (or stays as a platform `files.core`, and the fragment's half is renamed `files-explorer.core`) | `packages/` | split; pending #703 / #707 |
| `files.core` UI half, `files.view.react`, `file-editor.view.react` | same names | `statewalker-fragment-files` | move (#631) |
| `platform.core`, `platform.browser` | same | `packages-attic/` | `createBrowserHostServices` → `system.host` `client/`; then attic |
| `shell.core`, `render.core`, `settings.core`, `mime.core`, `inline.core` | same | `packages-attic/` | attic (ADR decision 2) |
| `ui.view.react`, `shell.view.react`, `settings.view.react`, `render.view.react`, `inline.view.react` | same | `packages-attic/` | attic |
| `ui.view.shadcn` | same | `packages-react/` | keep |
| shell-react's `workspace.view.react` | same, new minor | `packages-react/` (via attic, #245) | porcelain hooks |
| `system.*` (12) | same | `fragments/` | keep; amend the rule (§2) |
| `apps/*` (`*.app`) | same | `apps/` | keep; amend the rule; `files` moves (#631) |
| attic `backbone.*` | none | | deprecate, delete |
| attic `explorer.core`, `platform.node` | none | | deprecate once `files.core` is published / sandclaw drops it |
| attic `webapp.*`, `workspace-vcs.core` | same | fragment repositories (§5) | move with #706 |

Resulting `packages-attic/` holds the whole 0.9 family until its consumers move: the 8 of today,
12 from `packages/` (7) and `packages-react/` (5), and shell-react's integration views (#245)
until they leave for fragment repositories. `packages/` and `packages-react/` then hold only what the platform builds on.

### 6.3 Rule amendments for #712

1. A fragment's own package is its id without `org.statewalker.`: `fragment-<name>`, or
   `system.<name>` for a core fragment.
2. The `fragment-` prefix is reserved for fragments' own packages.
3. A private application is `@statewalker/<name>.app` in `apps/<name>`.
4. (Optional) Every non-core fragment id is `org.statewalker.fragment-<name>`, demos included.

## 7. npm cost of each change

Mechanics: a new public name fails `publish` with a 404 until a human publishes its first version
and sets its trusted publisher (`README.md:191-193`); a deprecation is a human `npm deprecate`
([cleanup note](platform-cleanup-inventory.md) §1). Deprecating doesn't break installs; it warns.
Moving a published package between folders of the same repository costs nothing on npm (same name,
same trusted publisher, `ci.yml`'s `pack` walks all four folders).

| Change | New names to first-publish | Deprecations | Dependents to migrate |
|---|---|---|---|
| `fragment-build.*` → `devkit.*` | 2 (part of #644 anyway) | none | none |
| `system.*`, `*.app`: rule amended, no rename | 0 (12 first publishes only if #644 publishes them) | none | none |
| 0.9 family → attic (12 packages) | 0 | none now | none now |
| `workspace.core` / `.browser` 0.10 | 0 | none | sandclaw `wiki.core`, `wiki.view.react`, `app-shell`, `chat-mini.*`, `peershare.share`, `wiki-viewer.app` (8 manifests) when they want the porcelain; shell-react: none (its views move to the attic) |
| `workspace.view.react` (shell-react → platform) | 0 (trusted publisher repointed, #245) | none | sandclaw `app-shell`, `chat-mini.app`, `chat-mini.chat-react`, `wiki.view.react` (`^0.3.0`) |
| `platform.core` / `.browser` / `.node` retired | 0 | 3 | sandclaw `app-shell`, `chat-mini.app` (`^0.7.0`) |
| `shell.*`, `render.*`, `settings.*`, `ui.view.react`, `inline.*` retired | 0 | 9 | sandclaw `app-shell`, `chat-mini.*`, `wiki.view.react`; shell-react's 9 packages (moot once archived) |
| `mime.core`, `explorer.core` folded into `files.core` (ADR) | 1 (`files.core`) | 2 | sandclaw `file-panels.core`, `chat-mini.*`, `app-shell`, `wiki.view.react`; shell-react `explorer.view.react`, `mime.view.*` |
| `files` fragment and editors to their repository | 6 (`fragment-files` + 5 editor/storage fragments) + `files.browser` | none | none (unpublished) |
| `backbone.*` deleted | 0 | 3 | none |

Totals for the proposal: **no published package renamed**; 17 deprecations (`backbone.*` now,
the rest as sandclaw moves), all on names the platform no longer uses; first publishes only for
names that don't exist yet. statewalker-sandbox uses only `ui.view.shadcn` (6 apps), which stays.

## 8. Open for #712 and #703

- Whether the resource model lives in `workspace.core` or a platform `files.core` (§4, §6.2);
  this decides what #631 moves.
- Whether a core fragment owns the workspace instance (`system.workspace`, a 13th reserved id)
  or `system.profile` / `client.core` carry it.
- The `fragment-build.*` replacement name.
- Whether demo fragment ids switch to `org.statewalker.fragment-<name>` before anything ships.
