# Packaging and the first publish: one repository, eight core packages, a small first release

**Status**: accepted, 2026-12-19. Decided by the human in a grilling of
[statewalker-root#712](https://github.com/statewalker/statewalker-root/issues/712) and
[statewalker-root#644](https://github.com/statewalker/statewalker-root/issues/644) (12 questions,
recorded on #712). It amends
[platform-project-and-fragment-repositories](2026-11-19-platform-project-and-fragment-repositories.md)
(decisions 2 and 4), [minimal-core](2026-12-17-minimal-core.md) (decision 1's list),
[fragment-and-key-naming](2026-12-14-fragment-and-key-naming.md) (how a sidecar is packaged) and
[fsm-process-engine-as-fragment](2026-12-15-fsm-process-engine-as-fragment.md) (its repository). It
takes option C of [core-package-merge](../research/core-package-merge.md) and Q4 of
[fragment-ui-delivery](../research/fragment-ui-delivery.md) (#854).

## Context

Every core package and fragment of statewalker-platform is `private` at 0.0.0. The only published
one is `ui.view.shadcn` 0.1.5, which statewalker-platform#132 would release as 0.2.0 under its old
name. Releases were held until the platform worked as a whole. Five tickets waited on what to
publish and where fragments live (#245, #631, #632, #633, #791).

npm adds a trusted publisher only to a package that exists, so every new package name costs a
first version published by hand with 2FA, a trusted publisher, and a deprecation if it is renamed
later (`docs/process/README.md` §4). Before the decisions below, the repository had 10 core
packages, `core.edge-peers`, `devkit.app-shell.node`, 36 fragments and 26 l10n sidecars: about 74 names. A name
changed before the first publish costs nothing.

## Decision

### Repositories and folders

1. **Every fragment stays in statewalker-platform's `fragments/`**, `system.*` and `fragment.*`
   alike. Changesets release each package on its own. A separate repository is created only when a
   fragment releases on a cadence other than the core's, or comes from someone else. A fixture test
   proves what a separate repository would have proved: a fragment outside the workspace builds
   against published packages only. `statewalker-platform-fragments` and `statewalker-fragment-files`
   are not created; #631 and #632 close as superseded, and #791 publishes
   `@statewalker/fragment.fsm-process` from statewalker-platform.
2. **`packages-react/` folds into `packages/`.** The lint that keeps React out becomes name-based:
   only a package whose aspect starts with `view-` (`view-react`, `view-shadcn`) may import React.
3. **statewalker-shell-react's nine remaining packages are not moved** (`explorer.view.react`,
   `mime.view.image`, `mime.view.markdown`, `mime.view.pdf`, `mime.view.video`,
   `workspace.view.react`, `webapp.view.react`, `ai-config.view.react`,
   `ai-local-models.view.react`). They depend on the 0.9 line that #760 retired, and the
   fragments' client halves replace them. They are deprecated on npm with #837, then
   statewalker-shell-react is archived, which closes #245.

### The core

4. **Eight core packages** (option C of core-package-merge): `core.access` and `core.edge` merge
   into `core.app-runtime` as its `./access` and `./edge` entries, before the first publish. An
   entry-level test inside `core.app-runtime` keeps the layering that package boundaries kept
   before. `core.kernel` stays what fragments are written against. Minimal-core decision 1's list
   becomes: `core.kernel`, `core.app-runtime`, `core.host.node`, `core.host.workerd`,
   `core.host.browser`, `core.page.browser`, `core.workbench.view-shadcn`, `core.ui.view-shadcn`.
5. **`ui.view.shadcn` becomes `core.ui.view-shadcn` at this release** (library-package-families
   §6), so statewalker-platform#132 publishes the new name instead of `ui.view.shadcn` 0.2.0, and
   the old name is deprecated.

### What is published, and how

6. **The first release is what an application needs to boot from npm:** the eight core packages,
   `devkit.app-shell.node` and the `system.*` fragments except `system.peers`. `system.peers` and
   its library `core.edge-peers` wait for #834. A `fragment.*` package is published when a consumer
   outside the repository needs it (a SandClaw application, #791). Every other package stays
   `private`.
7. **A fragment's default sidecar ships inside its package.** `<id>.l10n` becomes the `./l10n`
   entry of its host fragment's package. It keeps its own fragment id and is still installed or
   removed on its own at run time; only its npm packaging changes. Per-locale sidecars
   (`<id>.l10n-<locale>`) stay packages of their own.
8. **One version for the core set.** The core packages, `devkit.app-shell.node` and
   `core.ui.view-shadcn` form one changesets `fixed` group, starting at 0.1.0. Fragments keep
   independent versions.
9. **No fragment archive yet.** A fragment's npm package is its built `dist/` and its sources, and
   an application takes it as an ordinary dependency that its build bundles. The content-hashed
   archive, and installing one into a running runtime, are #842's. #644's second criterion becomes
   "an application built from npm-only dependencies boots with a published fragment".
10. **The first publish runs once, by the human, from CI's tarballs.** CI's `pack` job builds the
    tarballs (version 0.1.0) from the version pull request's commit, before it merges. A wizard script, run on the human's machine logged in to npm,
    publishes each new name's first version from those tarballs with 2FA, adds each trusted
    publisher (by npm's CLI where it can, otherwise by opening the npmjs.com page), and runs the
    pending #837 deprecations. The version pull request then merges through the merge gate, and
    every later release is CI's.

## Considered options

- **A repository for fsm-process, or for all `fragment.*` packages** (the earlier plan): rejected
  for now; every fragment still changes with the core, and the fixture test gives the proof a
  repository would.
- **Keep four environment-neutral core packages** (option A), **one `@statewalker/core`** (B) or
  **everything in `core.kernel`** (D): see core-package-merge §8. C follows the seam between what
  fragments are written against and what runs them, and saves two publishes.
- **Publish only an SDK** (`core.kernel` and `devkit.app-shell.node`): cannot run an application or
  an e2e host. **Publish everything** (about 74 names): about 50 of them have no outside consumer,
  and each would cost a deprecation if renamed.
- **One npm package per sidecar**: doubles the first publishes for packages that always ship with
  their host.
- **Independent versions for the core**: a consumer would align ten version ranges, and kernel and
  runtime could skew in a lockfile.
- **Design the archive package now** (`.fragment.json` and a `fragment` field): nothing consumes an
  archive yet, and #842 decides the format.

## Consequences

- The work is the spec filed from #712: the core merge, the folder fold, the rename, the sidecar
  entries, the `fixed` group and the public set, the fixture test, the wizard and first publish,
  then closing and re-scoping the tickets that waited.
- `tests/architecture.test.ts`'s core list, `tests/retired.test.ts` (the retired names
  `core.access`, `core.edge`, `ui.view.shadcn`, the sidecar package names) and the repository
  README's map follow the code.
- #791 still waits on `@statewalker/fsm.process`'s first release (#669) before it can publish.

## Amendment, 2026-12-20: fragment code loaded at run time

Amended by [generic-fragment-do-and-run-time-loaded-code](2026-12-20-generic-fragment-do-and-run-time-loaded-code.md): "no archive until #842" no longer holds: the hosts load fragments from archives in a store (the minimum that ADR names); the full archive and its versions stay with #965 and #842. The first publish is not blocked (its point 11).

## Amendment, 2026-12-22: names and boundaries settled before the publish

By [package-names-and-boundaries](2026-12-22-package-names-and-boundaries.md) (#952): seven core packages instead of eight (decision 4), with `core.sdk` and `core.host` for `core.kernel` and `core.app-runtime`, access in `core.sdk`, and `core.shell.browser` for the page. `core.shell.browser` may use React (decision 2). The first release is 15 packages (decisions 6 and 8), with `devkit.app.node` for `devkit.app-shell.node`.
