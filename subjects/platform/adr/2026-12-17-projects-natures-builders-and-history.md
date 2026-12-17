# Projects, natures, builders, search and history as fragments

**Status**: accepted, 2026-12-17. Decided by the human in the grilling of
[statewalker-root#706](https://github.com/statewalker/statewalker-root/issues/706), part of the map
[#699](https://github.com/statewalker/statewalker-root/issues/699). The rounds (Q1–Q21) are recorded
on the ticket. It amends [porcelain-layer](2026-12-16-porcelain-layer.md) decisions 2 and 4,
[app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md) (project
settings), [commands-tasks-and-jobs](2026-11-23-commands-tasks-and-jobs.md) and
[platform-project-and-fragment-repositories](2026-11-19-platform-project-and-fragment-repositories.md)
(the VCS fragment).

## Context

The human's direction: every application becomes a predefined configuration of fragments in
statewalker-platform, one folder per executable app under `apps/`. Fragments are added and removed
while an application runs. They share the menus, dock panels, dialogs, notifications and settings.
A code studio combines file explorers, editors, compilers, builders, app previewers, AI assistant
chats, HTTPeers connectors and git. A file sharing and syncing app over HTTPeers preconfigures some
of the same fragments. SandClaw's branding comes later; first everything works in StateWalker.

The porcelain ADR left natures, builders, watchers and VCS out (decision 2) and kept project
configuration in the runtime configuration only (decision 4). On statewalker-platform `main` none of
them exist any more: `workspace.core`, `workspace-vcs.core`, `system.tasks` and the host jobs were
deleted (#760, #836). The code studio (cellb.dev's sandbox) and versioned documents need them back.
cellb.dev's sandbox already detects a project's kind by convention, builds it on every save, keeps
its history in a hidden repository and checkpoints before each agent run.

## Decision

**Applications.**
1. An **application is a predefined configuration of fragments**. Each executable application is a
   folder `apps/<name>/` holding its definition, its run and deploy scripts and its own end-to-end
   tests, and no fragment code (statewalker-platform#338). Branding is data of the application
   (name, accent, theme), rendered by the page; SandClaw's branding comes later.

**Projects.**
2. **One composite file system.** The workspace sees one file system, the mounts composed and
   filtered per caller. A mount is only where storage attaches; it is not a namespace of projects.
   A picked folder, a bucket or OPFS can be a project, hold several, or sit inside one.
3. **A project is a folder with `.project/manifest.json`.** The manifest holds the project's name,
   natures, the fragments it asks for, its builders and their output folder, and its project-scope
   settings. Detection is lazy: a mount is scanned when first listed, with a depth limit, cached,
   and kept current by the change stream (decision 8). Projects do not nest: the scan stops inside
   a project. "Open as project…" creates `.project/` for a folder, suggesting natures from the
   detectors.
4. **`.project/` holds only configuration a person writes** and can commit to git: the manifest, and
   a fragment's own configuration under `.project/<fragment id>/`. Derived state never goes there:
   build state, indexes, checkpoints and detection results live in the fragment instances' storage.
5. **Access never lives in `.project/`.** Path rules and roles stay in the runtime configuration,
   which only the owner changes ([access-in-the-porcelain](2026-12-16-access-in-the-porcelain.md)).
   Anyone who may write the project's files may edit `.project/`, under the path rules; the owner
   can hide or lock it with a rule.
6. **Declared projects stay.** The runtime configuration can declare a project by path, with its
   natures, where a storage cannot take a `.project/` (a read-only bucket, a shared folder). The
   declaration wins over the manifest.
7. **Project settings** are the manifest's `settings`, the narrowest scope: fragment default <
   application < user < workspace < project.

**Natures and changes.**
8. **One project change stream.** `system.files` emits batched change events with paths. Writes
   inside the runtime feed it at once; changes from outside come from each host's watcher
   (`fs.watch` on Node, `FileSystemObserver` in the browser where it exists), else from a scan by
   size and modification time while the project is open. Consumers re-read through the porcelain as
   the caller.
9. **Natures** say what a project is and so which behaviour, fragments and builders apply. A
   fragment contributes a nature through the registry: a cheap synchronous detector by convention
   over the project's files, its result cached by the project's change version. The manifest (or a
   declaration) turns natures on or off over the detectors.
10. **A nature may bring fragments.** When a project asks, through its natures or its manifest, for a
    fragment its application does not have, the owner is asked to consent before it is installed
    (`propose-install`, #844); nothing is installed silently. The application's own fragments are
    always there.

**Builders, search and history.**
11. **Builders are fragments** contributing a builder for a nature (a server bundle, client modules,
    Astro, notebooks; type checking later). They run on webrun-builder, incremental and resumable,
    their state in the fragment instance's storage, triggered by the change stream; output goes to
    the manifest's output folder; problems show in a Problems view, progress through notifications
    and status. They need no tasks service now; when long-running jobs management returns (the
    human expects it soon), builders move their runs onto it.
12. **Search is a fragment** on statewalker-search's `indexer-api`: one index per project, fed by the
    change stream, filtered per caller at query time (`access.check`), its `search` offered to
    views, commands and agents. The wiki moves onto it later. There is no symbol index: the code
    studio's editor gets symbols from its TypeScript language service.
13. **History is a `git` fragment** on webrun-vcs over the project's FilesApi, working on the
    project's own `.git`: status, diff, commit, log, branches, restore, push and pull over smart
    HTTP and HTTPeers. **Checkpoints**, the snapshots taken before an agent runs, go to a hidden
    repository in the fragment instance's storage and never touch the user's `.git`. Agents see
    neither `.git` nor checkpoints unless granted, through path rules.
14. **Hosting needs are declared by the application**: `crossOriginIsolated` (COOP/COEP, for
    Astro's shared WASM memory) and a session origin for the previewer, which reuses PeerShare's
    session-origin shell.

**Order of work.**
15. Apps restructuring (#338); the change stream and natures with `.project/`; the git fragment;
    builders and the previewer; `apps/code-studio`; `apps/file-sync`; the search fragment and the
    wiki on it; versioned documents (history of a resource's parts) last.

## Considered options

- **Mount points as namespaces of projects.** Rejected: it ties projects to storage, which mounts
  exist to hide, and a project could not move between storages with its configuration.
- **Projects only in the runtime configuration** (porcelain decision 4). Kept for storages that
  cannot hold `.project/` (decision 6); otherwise the configuration travels with the project.
- **Access rules in `.project/`.** Rejected: an editor could widen their own access by editing a
  file.
- **The VCS on a hidden repository only** (cellb's `.cellb/history`). Kept for checkpoints; the
  user's history is their own `.git`, so other git tools and GitHub keep working.
- **A generic tasks service now.** Postponed: builders run in their instances until jobs return.
- **Natures as core.** Rejected by [minimal-core](2026-12-17-minimal-core.md): natures, builders,
  search and git are fragments; the kernel's registry carries them.

## Consequences

- The manifest file name is `.project/manifest.json`.
- `core.kernel`'s `Project` gains the manifest, natures and the change stream; detection and the
  stream live in `system.files`.
- New fragments: git, search, builders (one per build kind), the previewer; new applications
  `apps/code-studio` and `apps/file-sync`.
- Build tickets follow decision 15, each started when the restructuring merges.
