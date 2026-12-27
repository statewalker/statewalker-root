# What should be cleaned up in statewalker-platform?

Research for [statewalker-root#708](https://github.com/statewalker/statewalker-root/issues/708),
part of the map [statewalker-root#699](https://github.com/statewalker/statewalker-root/issues/699)
(platform API review, with Workspace / Project / Resource as the porcelain layer), 2026-12-10.
Statements marked **(inference)** are this note's own reasoning, not a source's claim.

The map makes `@statewalker/workspace.core` (Workspace / Project / Resource with adapters) the
porcelain API. Where the porcelain could absorb a package, this note marks it **pending #703**
(where the porcelain sits and which services the workspace owns,
[statewalker-root#703](https://github.com/statewalker/statewalker-root/issues/703)) and doesn't
propose deleting it.

## Sources

- **statewalker-platform** at `068e0a5` (`main`, 2026-12-10), a read-only clone:
  `README.md`, `package.json`, `pnpm-workspace.yaml`, `.github/workflows/ci.yml`, `.changeset/`,
  `scripts/`, `tests/attic.test.ts`, `tests/release-coverage.test.ts`, each package's
  `package.json` and README, `packages-react/README.md`, `apps/README.md`,
  `apps/notes/README.md`.
- **Other projects** (shallow clones, `main` on 2026-12-10), searched for `package.json` files
  naming a platform package: statewalker-shell-react `891f6cc`, sandclaw `4688d01`,
  statewalker-sandbox `dfd024e`, statewalker-ai `e6b55d8`, statewalker-shell-theia `45ece12`,
  cellb.dev `ced2bd5`, webrun-vcs `0907d3c`, statewalker-shared, statewalker-fsm,
  statewalker-knowledge, httpeers, webrun-sites, webrun-devtools. The private statewalker-sites
  was not read.
- **npm registry** (`npm view @statewalker/<name> version versions time.modified repository.url`),
  2026-12-10. **Download counts are missing:** `api.npmjs.org` was refused by this session's
  network, so no package's downloads were read.
- **Issues** (REST API, 2026-12-10): statewalker-root
  [#245](https://github.com/statewalker/statewalker-root/issues/245),
  [#210](https://github.com/statewalker/statewalker-root/issues/210) (the human's decisions of
  2026-12-04), [#644](https://github.com/statewalker/statewalker-root/issues/644),
  [#631](https://github.com/statewalker/statewalker-root/issues/631) and the map's tickets #700–#709.
  The issues and pull requests of statewalker-platform, statewalker-shell-react and sandclaw
  could not be read (GitHub access to those repositories is not enabled for this session), so
  the states of statewalker/statewalker-shell-react#53, statewalker/sandclaw#90 and any open
  platform version pull request are **not checked**.
- **Handoff** [2026-12-04.245-migrate-shell-react-integration-views](../handoffs.archive/2026-12-04.245-migrate-shell-react-integration-views.md).
- **Research** [lunora.md](lunora.md) (recommendation: don't adopt Lunora).
- **knip** (`npx knip@latest`, no configuration) on a scratch copy of the platform at `068e0a5`
  after `pnpm install --frozen-lockfile`. Without a configuration knip doesn't know the fragments'
  entry points (`fragment.jsonc`, `client/index.tsx`, `server/index.js`), so it reported 77
  "unused files" under `apps/*/fragments/` and `fragments/*/server/` and most apps' dependencies
  as unused. Those are false positives and are left out below.

## Short answer

- **The attic:** delete `backbone.*` (no user anywhere) after deprecating it on npm; keep
  `explorer.core`, `workspace-vcs.core`, `webapp.*` pending #703 (they are a file explorer, a
  VCS nature and a web-app nature over `workspace.core`, exactly what the porcelain will host);
  keep `platform.node` until sandclaw stops using it.
- **shell-react's seven integration views** have not moved yet: #210 decision 1 (2026-12-04) sends
  them to the platform's `packages-attic/`; that move is still open. The two AI views are to be
  deprecated on npm, not moved (not deprecated yet, 2026-12-10).
- **`files.core` and `files.view.react`** are public at `0.0.0`, absent from npm, with first-version
  changesets on `main`. They need the human's first publish before a version pull request merges,
  or they will make the `publish` job fail **(inference)**; they move with the files fragment to
  `statewalker-fragment-files` (#631).
- **Version lines:** keep them independent (changesets version each package on its own); the 0.9
  line is the pre-fragment workbench API that #703 will reshape, so don't bump anything to "align".
- **#644:** publish a small fragment SDK first (`kernel.core`, `client.core`, `fragment-build.*`,
  `system.a2ui`); `app-shell.*` and the other core fragments wait for #644's decision 1.
- **Repository hygiene:** a stale root README and `package.json` description, a dead script
  (`scaffold-substrate.sh`), a script CI never runs (`check-backbone-isolation.ts`, goes with
  backbone), the Lunora prototype in `apps/notes` (research says don't adopt), unused declared
  dependencies in the apps, and three packages without tests.

## 1. The eight `packages-attic/` packages

`packages-attic/` holds "published packages the platform does not use", kept "for other projects
that install them from npm", which "leave by moving to their users or by deprecation"
(`tests/attic.test.ts`, header). The test fails if a core folder depends on an attic package. All
eight were last published on 2026-11-29 from statewalker-platform (npm `time.modified`,
`repository.url`). In-repo users come from every workspace `package.json`; external users from
the clones listed above.

| Package | npm latest (versions) | In-repo users | Users in other projects | Action | Reason |
|---|---|---|---|---|---|
| `backbone.core` | 0.4.3 (0.1.1, 0.4.1–0.4.3) | `backbone.browser`, `backbone.node` | none | **deprecate on npm, then delete** | The pre-kernel fragment bootstrap; the kernel (`kernel.core`) replaced it (ADR kernel-and-core-fragments). Nothing outside the backbone trio uses it. |
| `backbone.browser` | 0.4.3 | none | none | **deprecate on npm, then delete** | As above. knip also reports duplicate exports `loadAppManifest` / `loadShellConfig` in `src/shell-config.ts`. |
| `backbone.node` | 0.4.3 | none | none | **deprecate on npm, then delete** | As above; it has no tests. |
| `explorer.core` | 0.9.0 (0.1.1 … 0.9.0) | none | shell-react `explorer.view.react` (^0.9); sandclaw `packages/file-panels.core`, `apps/chat-mini.app` (catalog ^0.7) | **keep, pending #703** | The file explorer model over `workspace.core`. `files.core`'s `ExplorerModel` (over a composite `FilesApi`) duplicates it (§5); #707 decides which one the porcelain keeps. |
| `workspace-vcs.core` | 0.10.0 (0.1.1 … 0.10.0) | none | none found | **keep, pending #703** (and #706) | Git as an opt-in project nature (`VcsNature`), the shape #699 wants for "history (git)". No consumer today, so if #706 rejects it: deprecate on npm. |
| `webapp.core` | 0.9.0 | `webapp.browser` | none directly | **keep, pending #703** (and #706) | The web-app project nature with a builder over `workspace.core`: a nature/builder candidate for #706. |
| `webapp.browser` | 0.9.0 | none | shell-react `webapp.view.react` (^0.9) | **keep, pending #703** | Goes with `webapp.core`; its only user moves into the attic with #245. knip: `tests/host-app.e2e.ts` is matched by no test config (never run). |
| `platform.node` | 0.9.0 | none | sandclaw `packages/app-shell` (catalog ^0.7) | **keep until sandclaw drops it, then deprecate on npm** | The Node half of `platform.core`'s preference commands (one JSON file). The only user is on the 0.7 line, so the 0.9 copy here serves no one. Preferences may become a workspace service (#703). knip: `@statewalker/shared-commands` declared but unused. |

Deprecating needs the human (`npm deprecate` is a publish-side action; `docs/process/README.md` §4
allows no hand publish, so the deprecation message itself is the human's call) **(inference)**.
After deleting `backbone.*`, `scripts/check-backbone-isolation.ts` and the README's backbone
sections go too (§5).

## 2. shell-react views still to move (#245, #210 decision 1)

The human decided on 2026-12-04 (#210 comment): "shell-react's integration views go into
statewalker-platform's `packages-attic/`, published under the same names until their fragment
repositories take them". At `068e0a5` the platform's `packages-attic/` still holds only the eight
packages above, and statewalker-shell-react `891f6cc` still holds all nine (`packages/`). npm
shows the seven at 0.5.0, published 2026-12-03 from statewalker-shell-react.

| Package | npm | Depends on (platform) | External users | Action | Reason |
|---|---|---|---|---|---|
| `explorer.view.react` | 0.5.0 | `explorer.core`, `workspace.core`, `render.core`, `shell.core`, `mime.core`, `ui.view.*`, `shell.view.react`, `render.view.react` | sandclaw catalog (^0.3) | **move** to `packages-attic/`, then to `statewalker-fragment-files` (#631) | #210 decision 1; decision 3 makes files one fragment. Its model is pending #703/#707. |
| `mime.view.image`, `mime.view.markdown`, `mime.view.pdf`, `mime.view.video` | 0.5.0 | `mime.core`, `render.core`, `render.view.react`, `shell.view.react`, `ui.view.react`, `workspace.core`, `workspace.view.react` | none found | **move** to `packages-attic/` | Same decision; document viewers contribute to the files fragment's viewer/editor point (decision 3). |
| `workspace.view.react` | 0.5.0 | `workspace.core`, `workspace.browser`, `shell.core`, `ui.view.*` | sandclaw catalog (^0.3) | **move** to `packages-attic/`, pending #703 | The workspace's React views; the porcelain's views are #705's question. |
| `webapp.view.react` | 0.5.0 | `webapp.browser`, `render.core`, `shell.view.react` | none found | **move** to `packages-attic/`, pending #703 | Goes with `webapp.*`. |
| `ai-config.view.react`, `ai-local-models.view.react` | 0.4.0 | `workspace.core`, `settings.core`, … (0.8 line) | none found | **deprecate on npm**, don't move | The handoff and statewalker/statewalker-shell-react#53; they wait on statewalker/sandclaw#90 (states not checked). |

The handoff's steps hold unchanged: copy with names, versions and changelogs; point at
`workspace:^`; keep one copy of each `@statewalker/shared-*` (port shell-react's
`single-shared-copies.test.ts`); the human repoints the npm trusted publishers; then shell-react
is archived and the root's lists updated.

## 3. Version lines and the `0.0.0` packages

Public packages and their npm `latest` (npm, 2026-12-10):

| Line | Packages | What they are |
|---|---|---|
| 0.10 | `workspace-vcs.core` | attic |
| 0.9 | `workspace.core`, `workspace.browser`, `platform.core`, `platform.browser`, `render.core`, `shell.core`, `mime.core`, `settings.core`; attic `explorer.core`, `platform.node`, `webapp.*` | the pre-fragment workbench model over `workspace.core` |
| 0.5 | `shell.view.react`, `settings.view.react`, `inline.view.react`, `ui.view.react` (and shell-react's views) | their React views |
| 0.4 | `inline.core` 0.4.3; attic `backbone.*` 0.4.3 | |
| 0.3 / 0.1 | `render.view.react` 0.3.0, `ui.view.shadcn` 0.1.5 | |
| 0.1 (private) | `kernel.core`, `client.core`, `fragment-build.*`, `system.*` | the fragment platform, unpublished |
| 0.0.0 (public, not on npm) | `files.core`, `files.view.react` | first versions in `.changeset/` |

| Item | Action | Reason |
|---|---|---|
| Mixed lines (0.10 / 0.9 / 0.5 / 0.4 / 0.3 / 0.1) | **keep**, no aligning bump | Changesets version each package independently and the release planner bumps a minor when a dependency moves line (`.changeset/README.md`). An aligning bump would publish nothing new. The real split is between the 0.9 "workbench" family and the 0.1 fragment-platform family: the README should say which family each package belongs to, and #703 decides what becomes of the 0.9 family **(inference)**. |
| `files.core` 0.0.0 | **move** with #631; meanwhile the human publishes its first version, or it is marked `private` | It is public (`release-coverage.test.ts` makes CI pack it) but absent from npm, and `.changeset/files-core-first.md`, `files-core-streams.md`, `files-view-react-first.md` are on `main`. CI says a first version "is published by hand ... before the version pull request that releases it merges" (`ci.yml`, comment above `version`). If the version pull request merges first, `publish` has no trusted publisher for it **(inference)**. Its content (file URIs, MIME types, editors, `ExplorerModel`) is the files model #707 moves onto the porcelain. |
| `files.view.react` 0.0.0 | **move** with #631; same first-publish condition | Same reasons; its only user is `apps/files`. |
| `file-editor.view.react` 0.0.0, private | **move** with #631 | Only `apps/files` uses it; it has no README. |

## 4. Private packages a fragment repository needs published (#644)

#644 lists what `statewalker-fragment-files` needs and leaves two decisions to the human. In-repo
dependencies and current state:

| Package | Version | Depends on (platform) | Proposed action | Reason |
|---|---|---|---|---|
| `kernel.core` | 0.1.0 private | `shared-slots` only | **publish** (first version by the human) | The archive format and its hash check; every core fragment and both `fragment-build.*` depend on it. |
| `client.core` | 0.1.0 private | none | **publish** | The client API (10 imports in the files fragment, #644); no dependencies, cheap to release. |
| `fragment-build.core`, `fragment-build.node` | 0.1.0 private | `kernel.core` | **publish** | A fragment repository's CI builds its archive with them. |
| `system.a2ui` | 0.1.0 private | `kernel.core` | **publish** | Surface types the fragment's client code imports (#644). |
| `app-shell.browser`, `app-shell.node` | 0.0.0 private | `kernel.core`, all `system.*`, `client.core`, `platform.browser`, `fragment-build.node`, `host-jobs.node` | **keep private** until #644 decision 1 | Publishing them drags in every core fragment and `host-jobs.node`. #644 offers the alternative (fragment repo tests only in Node; `apps/files` keeps the browser e2e suites). |
| other `system.*` (commands, security, agents, workbench, profile, settings, l10n, tasks, host, fragments, appearance) | 0.1.0 private | `kernel.core` | **keep private**, publish only with `app-shell.*` | Needed only for an e2e host. |
| `host-jobs.node`, `host-cloudflare.core` | 0.0.0 private | `kernel.core` | **keep private** | Hosts, not fragment SDK. `host-cloudflare.core` has no in-repo user. |

Before a first publish the names are free to change and afterwards they are not: the core
fragments' package names `@statewalker/system.<name>` carry no aspect, unlike the
`{domain}.{aspect}` rule in `CLAUDE.md` (the fragment ids are `system.<name>`, per ADR
kernel-and-core-fragments) **(inference)**. Check the names once, as part of #644.

## 5. Unused exports, duplicated models, stale docs, demo apps, dead scripts, test gaps

### Duplicated models

| Duplicate | Where | Action | Reason |
|---|---|---|---|
| File explorer model | `explorer.core` (`files-tree.model.ts`, `files-list.model.ts`, over `workspace.core`) vs `files.core` `ExplorerModel` / `listFolder` (over a composite `FilesApi`) | **merge**, pending #703/#707 | Two explorer models; #699 says the files fragments go through the porcelain. |
| MIME types and file types | `workspace.core` `internal/mime-types.ts` (`mimeTypes`, `extensionToMimeType`), `getMimeType`; `mime.core` (`pick-mime-renderer`); `files.core` `model.ts` (`BUILTIN_FILE_TYPES`, `mimeTypeOf`, `isTextType`, `editorsFor`) | **merge**, pending #705 | Three MIME tables; typed views of a resource by type is #705's subject. |
| `files:*` commands | `workspace.core` `public/files-commands.ts` (`files:load-directory`, … on `WorkspaceFilesManager`) vs the files fragment's commands in `apps/files/fragments/files/client/commands.ts` | **merge**, pending #707 | Two command sets for the same files. |
| Settings and secrets | `workspace.core` `types/settings.ts`, `types/secrets.ts` vs `system.settings` and `system.profile`'s vault | **merge**, pending #703 | #699: settings and vaults are workspace-level services. |
| Dock / panels / commands | `shell.core` (`dock-host.ts`), `render.core`, `platform.core` commands vs `system.workbench`, `system.commands`, `system.host` | **pending #703** | The 0.9 family and the fragment platform model the same shell twice; only `platform.browser`'s `createBrowserHostServices` is imported by the new side (`app-shell.browser/src/boot.ts`). |
| Base64 helpers | `files.core` `model.ts` (`toBase64`, `fromBase64`) and `system.profile` `src/vault-records.ts` (same names) | **merge** into one (e.g. a `shared-*` helper) when one of them is touched | Small; knip also flags the profile's as unused exports. |

### Unused exports (knip; fragment entry points excluded)

| Where | Unused | Action |
|---|---|---|
| `workspace.core` `src/internal/mime-types.ts`, `internal/lru.ts` | `mimeTypes`, `mimeTypesDescriptions`, `mimeTypeToExtensions`, `MimeTypeEntry`, `bindLruMethods` | **delete** (internal), unless #705 reuses the table |
| `mime.core` `src/internal/files.manager.ts` | `filenameFromUri` | **delete** |
| `system.profile` `src/vault-records.ts` | `MAX_ITERATIONS`, `MAX_PASSKEYS`, `toBase64`, `fromBase64`, type `Wrapped` | un-export |
| `system.commands` `src/json-schema.ts` | `describeErrors` | un-export or delete |
| `system.workbench` `client/dock.tsx`, `client/zones.tsx` | `useRevision`, `PHONE_TABS` | un-export |
| `ui.view.shadcn` `src/internal/components/avatar.tsx` | `AvatarBadge`, `AvatarGroup`, `AvatarGroupCount` | **keep** (vendored shadcn component) |
| `app-shell.node` `src/placement.mjs`, `src/sealed-vars.mjs` | `cannotPlace`, `sealValue`, `boundNames`, `entrySource` | un-export (or keep if tests import them) |
| `workspace-vcs.core` `src/adapters/git-remote.ts` | `assertNoRefDrift`; duplicate exports `pushRefspecOf` / `duplexRefspecOf` / `httpRefspecOf` | pending #703 (attic) |
| apps: `files` `src/fragment-ids.ts` (`RENAMED`, `migrateOpfs`, `migrateVault`), `notes` `src/placement.ts` (`moveKey`, `PlacementError`, `PendingMove`), `url-layout.ts` (`VIEWS_PARAM`), `sandbox` (`SandboxGrantError`, `BrokerRequest`) | | un-export; low value |

Unused declared dependencies that are real (the import graph shows them; knip agrees):
`@statewalker/platform.browser` in `apps/assistant`, `apps/files`, `apps/notes` (only
`app-shell.browser` imports it); `@statewalker/shared-registry` in `ui.view.react` and
`ui.view.shadcn`; `@statewalker/shared-commands` in `platform.node`; `react-dom` and
`@types/react-dom` in `system.appearance` and `system.l10n`; `@statewalker/shared-slots` in
`system.a2ui`, `system.host`, `system.workbench` (dev); the root's `tsx` and `turbo`. Action:
**delete** each after a build confirms it. knip also reports `@tailwindcss/cli` used in
`packages/app-shell.node/src/build.mjs` but not declared there (**add it**). The many other
"unused" app dependencies are used by the apps' own fragments, which knip doesn't see.

### Stale docs and READMEs

| Doc | Stale part | Action |
|---|---|---|
| `README.md`, "What it is" | "`packages/` holds ... (`backbone.*`)"; lists 8 of the 12 core fragments (missing `system.tasks`, `system.l10n`, `system.settings`, `system.fragments`); "All packages but `kernel.core`, `fragment-build.*` and the core fragments ... are published", but `client.core`, `app-shell.*`, `host-*`, `file-editor.view.react` are private too, and `files.*` aren't on npm yet | **rewrite** |
| `README.md`, "The shape" and the dependency diagrams | no `files.core`, `files.view.react`, `file-editor.view.react`, `host-jobs.node`, the four missing fragments or `apps/files`; the diagram still draws `backbone.*` | **rewrite** |
| `README.md` lines 153 and 180–182 | the backbone rule and `check-backbone-isolation.ts` (attic only); `scaffold-substrate.sh` | **delete** with backbone |
| root `package.json` `description` | "Kernel of the StateWalker workbench (backbone, platform, workspace, explorer, render, shell, settings, mime, inline, webapp) ..." | **rewrite** |
| `packages-react/README.md` | "The views of integration fragments ... stay in statewalker-shell-react for now", superseded by #210 decision 1 | **update** when §2 lands |
| `packages-react/file-editor.view.react` | no README | **add** (or with #631) |

### Demo-only apps

| App | What it is (`apps/README.md`) | Action | Reason |
|---|---|---|---|
| `template` | the smallest app, to copy | **keep** | The starting point (statewalker/statewalker-platform#68). |
| `notes` | the shell and fragment-lifecycle tracer, with most seam-2 and per-runtime e2e suites | **keep** | It is the platform's integration test bed, not only a demo. |
| `notes` `fragments/lunora-todos` | Lunora prototype (statewalker-root#532), alpha versions pinned in the catalog (`lunorash 1.0.0-alpha.483`, `@lunora/react`) | **delete** (fragment, its e2e suite and catalog entries) | [lunora.md](lunora.md) recommends not adopting Lunora; it costs a CI job on four runtimes. Keep the WebSocket bridging it tests if another suite covers it. |
| `notes` `fragments/jobs-demo` | the host-jobs demo | **keep** | It is `host-jobs.node`'s only end-to-end test. |
| `assistant` | agents on a fake model | **keep** | The only e2e of `system.agents` / `system.security`. |
| `files` | the Theia prototype as fragments | **move** to `statewalker-fragment-files` (#631) | Already decided; the platform keeps at most an e2e app against the published archive (#644). |
| `sandbox` | untrusted code behind a broker | **keep** | Demonstrates the sandbox security model; knip: `src/runtime.ts` is reached by no entry (**check, delete if dead**). |

### Dead scripts

| Script | Action | Reason |
|---|---|---|
| `scripts/scaffold-substrate.sh` | **delete** | Scaffolds packages from `openspec/changes/fragmentize-workbench-and-collapse-explorer/tasks.md`, which isn't in the repository; the README calls it "not needed for normal work". |
| `scripts/check-backbone-isolation.ts` | **delete with `backbone.*`** | Checks only `packages-attic/backbone.*`; "CI does not run it" (README). |
| `scripts/check-no-react.mjs` | **keep** | Run by `lint:check`. |

### Test gaps

Test files per package (`*.test.ts(x)`, `*.e2e.ts`):

| Package | Tests | Action |
|---|---|---|
| `inline.core` | 0 | **add** a smoke test, or decide its fate with the 0.9 family (#703) |
| `backbone.node` | 0 | none (deleted, §1) |
| `mime.core`, `settings.core`, `workspace.browser` | 1 each | pending #703; add tests where the porcelain keeps them |
| `client.core`, `host-*`, `system.host`, `system.l10n`, `system.appearance` | 1 each | **add** before the first publish of `client.core` (#644) |
| `webapp.browser` `tests/host-app.e2e.ts` | never run (no config matches it) | wire it in or delete it, pending #703 |

The repository-level tests (`tests/attic.test.ts`, `tests/release-coverage.test.ts`,
`tests/apps-imports.test.ts`, `tests/no-react-in-packages.test.ts`) already guard the attic and
the release coverage.

## Order (inference)

1. Now, no decision needed: the dead script, the stale README and `package.json` description, the
   unused dependencies and exports of the non-attic packages, the Lunora prototype.
2. With the human: first publishes of `files.*` (or mark them private) before the next version pull
   request; `npm deprecate` of `backbone.*` and the two AI views; then delete `backbone.*`.
3. #245: move the seven shell-react views into the attic, then archive shell-react.
4. #644: publish the fragment SDK.
5. After #703/#705/#707: merge the duplicated models; decide `explorer.core`, `workspace-vcs.core`,
   `webapp.*`, `platform.node` and the 0.9 family.
