# statewalker-platform, and one repository per fragment

**Status**: accepted, 2026-11-19; amended by [library-package-families](2026-12-14-library-package-families.md) (the libraries a fragment wraps are `@statewalker/core.{domain}[.{aspect}]`: `core.files`, `core.files.browser`, `core.files.view-react`); amended by [fragment-and-key-naming](2026-12-14-fragment-and-key-naming.md) (non-core fragments are `org.statewalker.<name>`, packaged as `@statewalker/fragment.<name>`, so the reserved package prefix is `fragment.`; files and s3 are core `system.*` fragments shipped with the platform, not in `statewalker-fragment-files`). Amended by [fsm-process-engine-as-fragment](2026-12-15-fsm-process-engine-as-fragment.md) (the human, statewalker-root#645 Q1): `org.statewalker.fsm-process` goes to a new repository, `statewalker-platform-fragments`, which will hold several fragments, instead of its own `statewalker-fragment-fsm-process`. Which other fragments join it is not decided. Decided in
[Where is the platform published, and under which name?](https://github.com/statewalker/statewalker-root/issues/118),
on the map [statewalker-root#112](https://github.com/statewalker/statewalker-root/issues/112).

## Context

The platform's kernel and core fragments come out of `statewalker-kernel` (L4), and its shell out of `statewalker-shell-react` (L6). The decisions on the map cut across both projects ([fragment-manifest-and-extension-points](2026-11-18-fragment-manifest-and-extension-points.md), [react-only-shell-with-shared-modules](2026-11-18-react-only-shell-with-shared-modules.md)), so keeping them apart would force lock-step releases.

The unmerged sandclaw branch `claude/statewalker-shell-consolidation-youwvj` (2026-10-18) had already merged both into sandclaw, mixing the platform with an application built on it.

A fragment's client half depends on the platform's client API. Fragments must therefore be published above the platform, never inside the lower libraries they wrap.

## Decision

1. **`statewalker-kernel` is reused and renamed `statewalker-platform`** (layer L4). The rename was done on 2026-11-29 ([#244](https://github.com/statewalker/statewalker-root/issues/244)); the human confirmed then that the platform layer (kernel, core fragments, shell) belongs in this repository.
   - statewalker-shell-react's packages migrate into it, and shell-react is then archived.
   - Published package names stay.
   - `workspace-vcs.core` moves out to the VCS fragment.
   - "Kernel" keeps its glossary meaning: the minimal loader inside the platform.
2. **Folders in statewalker-platform:**
   - `packages/`: UI-free and isomorphic packages; a lint fails any React import here.
   - `packages-react/`: views, catalog components, the A2UI renderer, the shell.
   - `fragments/`: the core fragments.
   - `apps/`: the demo applications, each with its own fragments and launch configurations for each host.
   - `packages-attic/` (amended 2026-11-29, [statewalker-platform#68](https://github.com/statewalker/statewalker-platform/issues/68)): published packages the platform doesn't use, kept and released for their npm consumers until they move to a user or are deprecated. No core package may depend on them.
3. **Sandclaw is an application** in its own project above the platform (amended 2026-11-27: SandClaw's applications live in `github.com/sandclaw-ai`, [ADR blocks-sandclaw-and-managed-services](../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md)). Its `wiki.core`, `file-mounts.core` and `file-panels.core` become fragments (amended 2026-12-08: `file-mounts.core` and `file-panels.core` fold into the library `@statewalker/files.core` instead; see decision 4). The consolidation branch's useful code moves to statewalker-platform, and the branch is dropped.
4. **One repository per high-level fragment**, named `statewalker-fragment-<name>`:
   - it publishes `@statewalker/fragment-<name>` (further packages `@statewalker/fragment-<name>.<aspect>`);
   - its fragment id is `org.statewalker.fragment-<name>`;
   - each repository is listed in `repos.json`, with its own CI and releases;
   - the repositories are aggregated through `repos.json` and `tools/ws.mjs`.

   **Amended 2026-12-08** ([#622](https://github.com/statewalker/statewalker-root/issues/622), spec [#621](https://github.com/statewalker/statewalker-root/issues/621)):
   - fragment ids stay `org.statewalker.fragment-<name>`, and a fragment's package stays `@statewalker/fragment-<name>`;
   - the libraries a fragment wraps keep the `{domain}.{aspect}` rule of the root `CLAUDE.md` (`@statewalker/files.core`, `files.browser`, `files.view.react`), so a fragment package is the only one named `fragment-*` (now `core.{domain}[.{aspect}]`: see the Status line);
   - the fragments that extend the files fragment (the editors: text, markdown, image viewer; the storages: S3) share **one repository** instead of one each. It releases each fragment on its own through changesets, so the "release on their own schedules" argument below still holds. `statewalker-fragment-files` keeps its own repository, because the others depend on its points;
   - `mime.core`, `explorer.core` (statewalker-platform) and `file-mounts.core`, `file-panels.core` (sandclaw) fold into one new library, `@statewalker/files.core`. The old packages are deprecated on npm once `files.core` is published.

## Considered options

- **A new project for the platform.** Rejected: `statewalker-kernel` already has the history, settings and CI, and a rename keeps redirects.
- **The platform inside sandclaw** (the consolidation branch). Rejected: the platform must be publishable empty, without an application's brand and fragments.
- **One project for all integration fragments.** Rejected: fragments release on their own schedules and wrap libraries from different projects. (Amended 2026-12-08: the files fragment's editors and storages do share one repository, with per-package releases.)
- **An aggregate monorepo of fragment repositories through git submodules.** Rejected: every fragment release would need a submodule bump, and `repos.json` with `tools/ws.mjs` already link projects into one workspace.
- **No UI folder split.** Rejected: the split, with its lint, enforces "only `*.view.<tech>` may import UI". Naming the folder after the technology leaves room for other renderers.

## Consequences

- When the spec is built, the repository is renamed (an organisation admin's action). `repos.json`, the `CLAUDE.md` project table and `docs/projects.md` follow. statewalker-shell-react leaves L6, and the layers above L4 are recomputed: the fragment repositories and sandclaw land above the platform.
- Steps 3.2 and 3.3 of `docs/refactoring/README.md` are superseded.
- Each new fragment repository joins the ecosystem's CI baseline and merge gate like any project.

## Amendment, 2026-12-17: projects, natures, builders and history

Amended by [projects-natures-builders-and-history](2026-12-17-projects-natures-builders-and-history.md) (#706): `workspace-vcs.core` is deleted; history is a `git` fragment in statewalker-platform on webrun-vcs, working on the project's own `.git`, with agent checkpoints in a hidden repository in the fragment instance's storage.

## Amendment, 2026-12-19: one repository for every fragment

Amended by [packaging-and-first-publish](2026-12-19-packaging-and-first-publish.md) (#712, #644): decision 4 is withdrawn for now. Every fragment stays in `fragments/`; a separate repository is created only for a fragment with its own release cadence or from someone else, so `statewalker-fragment-files` and `statewalker-platform-fragments` are not created. Decision 2's `packages-react/` folds into `packages/`, with a name-based React lint. shell-react's last packages are deprecated, not moved.
