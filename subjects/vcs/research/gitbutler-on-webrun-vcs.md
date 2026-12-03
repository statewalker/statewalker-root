# Which GitButler features could be built on webrun-vcs and FilesApis?

Research for [statewalker-root#414](https://github.com/statewalker/statewalker-root/issues/414),
2026-12-03.

**Sources** (all accessed 2026-12-03):
- GitButler's source, `gitbutlerapp/gitbutler` at
  [`989c470`](https://github.com/gitbutlerapp/gitbutler/tree/989c470dbb96756c7cf392d296b4eeae49614c89)
  (master, 2026-12-02). Below, **GB:** `path` links a file at that commit.
- Grit, `gitbutlerapp/grit` at
  [`aeddf5e`](https://github.com/gitbutlerapp/grit/tree/aeddf5e561b49aea802bf0155aae60eb53e5134b)
  (2026-12-02). Below, **grit:** `path`.
- GitButler's docs, [docs.gitbutler.com](https://docs.gitbutler.com) (read through its
  `llms-full.txt` and the page URLs cited), and its blog, [blog.gitbutler.com](https://blog.gitbutler.com).
- webrun-vcs `main` at `bd0e193` and webrun-files `main` at `e4ae479`, both 2026-12-03.

**How it was built.** Both GitButler repositories were read as text from shallow clones, and no
code from them was run. Line numbers are approximate; paths are exact. The claims this note leans
on most were re-checked by hand at the pinned commit: the conflicted-commit layout, the workspace
ref, the oplog tree layout, and the removal of Rules. The `gitbutlerapp/docs` repository was not
used because its last commit is from 2024. The git/JGit parity work is not repeated here
([git-jgit-feature-coverage](git-jgit-feature-coverage.md),
[statewalker-root#456](https://github.com/statewalker/statewalker-root/issues/456)).

## Summary

- **All eight candidates are confirmed.** Mesh is only partly verifiable: its program
  (`but-mesh`) and its server are not public.
- **GitButler keeps almost all of its state in git objects and refs.** Branches are
  `refs/heads/*`. The workspace is an octopus merge commit on `refs/heads/gitbutler/workspace`.
  Conflicts are stored inside commit trees, and the undo log is a chain of commits. The rest is
  metadata in `.git/gitbutler/but.sqlite`: stack grouping, hunk assignments and obsolescence
  markers. A GitButler repository stays usable from plain git. A webrun-vcs build can reach the
  same compatibility by writing the same objects and refs, and nothing it adds needs to change
  git's formats.
- **webrun-vcs already holds most of the engine.** It has in-memory merge-ort and octopus merges,
  `git replay`, `git history` (reword, split, fixup, drop, squash), rebase with `--update-refs`
  and `--autosquash`, `merge-tree --write-tree`, the reflog, notes, linked worktrees, hooks,
  partial-hunk selection (`add-patch`), and a read-only tree `FilesApi` (`createTreeFilesApi`,
  webrun-vcs#276). It also has git transport between httpeers peers (`vcs-transport-httpeers`).
- **Five blocks are missing**, lowest layer first:
  1. a writable, copy-on-write tree view whose `snapshot()` returns a tree id;
  2. a rebase/replay mode that **keeps conflicts in the commit** instead of stopping;
  3. a **hunk-range dependency map** (which commit each worktree hunk depends on) and `absorb`;
  4. an **operations log** (snapshots of refs, index and worktree as commits, with restore);
  5. the **parallel-branch workspace** itself (a workspace commit, plus assignment metadata),
     with a UI.
- **Recommendation:** build blocks 1 to 4 in webrun-vcs first, because each is useful alone,
  can be checked against native git, and can be stored in GitButler's own format. A
  GitButler-like client (block 5, the UI, Mesh-style sharing) is a product decision for the human
  ([§ Recommendation](#recommendation)).

## What GitButler keeps on disk

This table is the reference for the native-git verdicts below.

| State | Where | Source |
|---|---|---|
| Storage directory | `<git-dir>/gitbutler/` | GB: [`crates/but-project-handle/src/storage_path.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-project-handle/src/storage_path.rs) |
| Project database | `.git/gitbutler/but.sqlite`, with the tables `vb_state`, `vb_stacks`, `vb_stack_heads`, `hunk_assignments`, `branch_order`, `worktree_meta`, `obs_markers`, `forge_reviews`, `ci_checks` and `gerrit_metadata`. `virtual_branches.toml` is legacy. | GB: [`crates/but-db/src/table/`](https://github.com/gitbutlerapp/gitbutler/tree/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-db/src/table), [`crates/but-meta/src/legacy/storage.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-meta/src/legacy/storage.rs) |
| Workspace ref | `refs/heads/gitbutler/workspace`, pointing to the "GitButler Workspace Commit" | GB: [`crates/but-core/src/lib.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-core/src/lib.rs) (`WORKSPACE_REF_NAME`, line 116) |
| Edit mode | `refs/heads/gitbutler/edit`, `refs/gitbutler/edit-uncommitted-changes`, `.git/gitbutler/edit_mode_metadata.toml` | GB: [`crates/gitbutler-operating-modes/src/lib.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-operating-modes/src/lib.rs) |
| Oplog | Snapshot commits in the object database. The head is in `.git/gitbutler/operations-log.toml`. A rewritten reflog of `refs/heads/gitbutler/target` keeps them from GC. | GB: [`crates/gitbutler-oplog/src/reflog.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-oplog/src/reflog.rs), [`state.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-oplog/src/state.rs) |
| Commit headers | `change-id`, legacy `gitbutler-change-id` and `gitbutler-headers-version: 2`, and `gitbutler-conflicted: <n>` | GB: [`crates/but-core/src/commit/mod.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-core/src/commit/mod.rs) (lines 171–178) |
| Managed hooks | `pre-commit` and `post-checkout`. An existing user hook is kept as `*-user`. | GB: [`crates/gitbutler-repo/src/managed_hooks.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-repo/src/managed_hooks.rs) |
| Legacy refs | `refs/gitbutler/<name>`. `but teardown` removes them, together with `refs/heads/gitbutler/*`. | GB: [`crates/gitbutler-reference/src/refname/virtual.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-reference/src/refname/virtual.rs) |

The [workspace-branch docs](https://docs.gitbutler.com/workspace-branch) still show a sample
message with `refs/gitbutler/<name>`, which the current code no longer writes.

## The features

Each section says what the feature is, how it maps onto webrun-vcs and FilesApi blocks, what is
missing and where it belongs, and whether native git can still use the repository.

### 1. Parallel (virtual) branches: confirmed

**What it is.** Several branches ("stacks") are applied at once in one worktree, and each
uncommitted hunk is assigned to one of them. With two or more applied,
`refs/heads/gitbutler/workspace` points to a synthetic commit authored by GitButler. Its parents
are the stack tips (an octopus merge) and its tree is their merge. The index is set to that tree,
so `git status` shows only uncommitted work. Since 0.23 the workspace commit exists only while
more than one branch is applied, and GitButler can also place branches in linked worktrees
(`but worktree new`). The internal model is moving from "stacks" to a graph of commits and refs
edited by a graph rebase.
Sources: [virtual branches](https://docs.gitbutler.com/features/branch-management/virtual-branches),
[workspace branch](https://docs.gitbutler.com/workspace-branch),
[parallel agents](https://docs.gitbutler.com/ai-agents/parallel-agents),
[blog: GitButler 0.23](https://blog.gitbutler.com/gitbutler-0-23);
GB: [`crates/but-workspace/src/commit/mod.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-workspace/src/commit/mod.rs) (`new_from_stacks`),
[`crates/WORKSPACE_MODEL.md`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/WORKSPACE_MODEL.md).

**Mapping.**
- The workspace tree is an N-way merge of the stack tips. That is the octopus merge in
  vcs-commands (`octopus-merge.ts`, on merge-ort's in-memory `mergeStoredTrees`).
- The workspace commit is an ordinary commit with N parents, and the ref is an ordinary ref
  written in a ref transaction with a reflog entry.
- The read-only view of each branch is `createTreeFilesApi` (vcs-core, webrun-vcs#276). Seeing
  several branches side by side, or the merge result as a FilesApi with no worktree, is case 1
  and case 3 of webrun-vcs#277 (composite trees).
- Committing one branch's share of the worktree means building a tree of that branch's tip plus
  the hunks assigned to it, then committing it as a child of that tip. That is `add-patch`'s
  hunk selection applied to a temporary index (as `git history split` already does), or a
  copy-on-write tree view over the tip with `snapshot()`.

**Gaps.**
- *webrun-vcs*: a copy-on-write tree view with `snapshot()` / `commit()`. The human deferred it
  from webrun-vcs#276 to a ticket of its own, after
  [statewalker-root#413](https://github.com/statewalker/statewalker-root/issues/413). Follow-up
  filed: webrun-vcs#852 (below).
- *webrun-vcs* (vcs-workspace or a new package): the workspace model. That means applying and
  unapplying a branch, rebuilding the workspace commit and setting the index to its tree, and a
  store for hunk-to-branch assignments, with stable hunk ids across edits. It is not filed: it
  depends on the product decision ([§ Recommendation](#recommendation)).
- *webrun-files*: `cow()` in webrun-files-composite already keeps changes in a writable layer,
  with whiteouts. But it is a plain `FilesApi`, while modes and symlinks belong to
  `PosixFilesApi`, which is defined in vcs-utils. A tree overlay that keeps 100755 and 120000
  entries needs a POSIX-aware copy-on-write layer. Where it lives is the open question already
  recorded on webrun-vcs#277 ("vcs-utils or webrun-files' composite"). It is noted on the
  follow-up, not filed separately.
- *statewalker-kernel/shell*: the lanes UI.

**Native git.** Compatible if the build writes what GitButler writes: branch refs under
`refs/heads/`, the workspace commit on `refs/heads/gitbutler/workspace`, and a `pre-commit` hook
that refuses commits on it. Plain git can read everything, and `git checkout <branch>` leaves the
workspace. The assignment metadata is the one part plain git cannot see, and losing it loses only
the hunk-to-branch assignment, not any work.

### 2. Stacked branches: confirmed

**What it is.** A stack is a chain of dependent branches, each based on the one below.
`but push <top>` pushes the branch and every branch below it, with `--force-with-lease` plus
`--force-if-includes`. `but pr new` opens one pull request per layer, each based on the PR below,
and uses GitHub's native stacked PRs when the repository supports them (since 0.22). `but pull`
rebases whole stacks onto the updated target.
Sources: [stacked branches](https://docs.gitbutler.com/features/branch-management/stacked-branches),
[but push](https://docs.gitbutler.com/commands/but-push), [but pr](https://docs.gitbutler.com/commands/but-pr),
[blog: GitButler 0.22](https://blog.gitbutler.com/gitbutler-0-22);
GB: [`crates/gitbutler-git/src/repository.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-git/src/repository.rs) (push flags, ~line 575).

**Mapping.** Mostly present. `rebase --update-refs` moves every branch inside a rebased range,
and `git replay --onto … --contained` does the same with no worktree. Push in vcs-commands
supports leases. Reordering a stack is a replay of commit ranges onto new bases.

**Gaps.**
- None for pushing: `push-command.ts` already has `--force-with-lease` and `--force-if-includes`.
- Per-layer pull requests need a forge client. No project of the vcs subject has one, so this is
  left to an application (§ Recommendation).
- Stack metadata (which branches form a stack, in what order) is the same model gap as in §1.

**Native git.** Fully compatible: a stack is a set of branches based on each other.

### 3. Hunk assignment and hunk dependencies: confirmed

**What it is.** Every uncommitted hunk has a stable UUID and an assigned branch, stored in
`hunk_assignments` in `but.sqlite`. Locks are computed, not stored. For each applied stack,
GitButler walks the commits from base to tip, takes each commit's first-parent diff, and builds a
blame-like map from line ranges to commits for every path, shifting earlier ranges by later edits.
A worktree hunk that overlaps a commit's range is **locked** to that commit and its stack.
Adjacent ranges also count when the edit looks like a reorder or a block move. Locks drive
`absorb`, limit reassignment, and stop `uncommit` of a commit that later commits depend on. The
module calls a state-based algorithm "a possible future".
Sources: GB: [`crates/but-hunk-dependency/src/lib.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-hunk-dependency/src/lib.rs),
[`ranges/paths.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-hunk-dependency/src/ranges/paths.rs),
[`crates/but-hunk-assignment/src/lib.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-hunk-assignment/src/lib.rs),
[`crates/but-db/src/table/hunk_assignments.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-db/src/table/hunk_assignments.rs);
docs: [but absorb](https://docs.gitbutler.com/commands/but-absorb). The docs do not explain how
locks are computed; that comes from the source alone.

**Mapping.** The inputs exist in webrun-vcs: tree diffs (vcs-utils diff, `diff-command`), hunk
splitting (`add-patch`), blame's line tracking (`blame-command.ts`), and `commit --fixup` with
`rebase --autosquash` to fold a change into an older commit.

**Gaps.**
- *webrun-vcs* (vcs-commands): a hunk dependency map. Given a base and a branch tip, return which
  commit each worktree hunk depends on, plus `absorb`, which builds fixups for those commits and
  folds them in with an in-memory replay. Follow-up filed: webrun-vcs#854. The oracle for the
  map is native `git blame` over the same range. `absorb` has no native git counterpart, but
  its result can be checked with `git range-diff`.
- *webrun-vcs*: the assignment store is the same model gap as in §1.

**Native git.** Unaffected: assignments and locks are GitButler-side metadata.

### 4. Commit editing in place: confirmed

**What it is.** These commands each rewrite history and rebase the descendants:
- `but amend -t <commit>`: amend any commit, not only HEAD;
- `absorb`: send each change to the commit it is locked to;
- `squash`, `split`, `move` (commits, files or hunks, to another position, branch or new stack),
  `uncommit`, `reword` and `pick`.

"Edit mode" checks one commit out on `refs/heads/gitbutler/edit`, parks the uncommitted work under
`refs/gitbutler/edit-uncommitted-changes`, and replaces the commit on finish. Commits carry a
`change-id` header that survives rewrites. For a commit without one, GitButler derives a
Jujutsu-compatible id from the SHA. Each rewrite also records Mercurial-style obsolescence markers
(`obs_markers`).
Sources: [commits](https://docs.gitbutler.com/features/branch-management/commits),
[rubbing](https://docs.gitbutler.com/cli-guides/cli-tutorial/rubbing);
GB: [`crates/gitbutler-edit-mode/src/lib.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-edit-mode/src/lib.rs),
[`crates/but-core/src/commit/mod.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-core/src/commit/mod.rs) (`synthetic_change_id_from_commit_id`),
[`crates/but-evo/README.md`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-evo/README.md).

**Mapping.** This is webrun-vcs's strongest area. `git history reword | split | fixup | drop |
squash` rewrite a commit and replay its descendants with no worktree, and move every branch that
pointed at them in one ref transaction (`history-command.ts`). `git replay` replays ranges in
memory and keeps the original commit's extra headers (`replay-command.ts`), so a `change-id`
header would survive it. Interactive rebase, `--autosquash`, `--update-refs` and `range-diff`
cover the rest.

**Gaps.**
- *webrun-vcs*: amending into any commit with worktree hunks is `commit --fixup` followed by an
  in-memory autosquash. It is covered by the `absorb` follow-up (webrun-vcs#854), which needs
  the same "fold these hunks into commit X, replay descendants" primitive.
- *webrun-vcs*: moving hunks between commits, and an edit mode without a checkout, both need a
  writable tree view (webrun-vcs#852).
- Change ids and obsolescence markers: no ticket. They are only worth adopting together with
  the workspace model.

**Native git.** Compatible: the rewritten commits are ordinary commits. Git ignores extra headers.

### 5. Conflicts as state: confirmed

**What it is.** Rebases never stop. A commit that does not replay cleanly is written as a
**conflicted commit**:
- a `gitbutler-conflicted: <n>` header;
- `[conflict] ` before the subject, and a multi-line `GitButler-Conflict:` trailer that explains
  the layout;
- a tree whose top level holds the files auto-resolved to "ours", plus `.conflict-side-0` (ours),
  `.conflict-side-1` (theirs), `.conflict-base-0` (the base), `.auto-resolution` and
  `.conflict-files` (metadata).

Descendants keep rebasing on top. Conflicts are resolved later, either without a checkout
(`but resolve apply <path> --ours|--theirs`) or in a checkout mode (`but resolve <commit>` …
`finish`).
Sources: [conflict resolution](https://docs.gitbutler.com/cli-guides/cli-tutorial/conflict-resolution),
[but resolve](https://docs.gitbutler.com/commands/but-resolve),
[fixing conflicts outside GitButler](https://docs.gitbutler.com/troubleshooting/fixing-conflicts-outside-gitbutler);
GB: [`crates/but-core/src/commit/conflict.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-core/src/commit/conflict.rs) (lines 1–24, checked by hand),
[`crates/but-rebase/src/graph_rebase/cherry_pick.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-rebase/src/graph_rebase/cherry_pick.rs).

**Mapping.** webrun-vcs's merge-ort already produces every part. In-memory merges give the three
sides and the result tree, conflict markers included (`merge-tree --write-tree` prints the
conflicted stages), and `git replay` replays ranges in memory and writes that tree even on a
conflict. But `git replay` then exits 1 and moves no refs (`replay-command.ts`), and the older
`mergeTreesThreeWay` helper returns no merged tree on conflicts (`tree-merge.ts`). A
conflicted path in a merge view should show its stages, which is case 3 of webrun-vcs#277.

**Gaps.**
- *webrun-vcs* (vcs-commands): a replay mode that writes a conflicted commit in GitButler's
  layout and goes on with the descendants, plus a way to read and resolve one: list its
  conflicts, choose a side or a resolved blob, write the resolved commit, and replay the
  descendants. Follow-up filed: webrun-vcs#853. Using GitButler's exact layout and header makes
  the commits readable by both tools. That is a choice for that ticket's triage, recorded there.

**Native git.** The repository stays valid, but a conflicted commit checked out with plain git
shows the dot-directories. GitButler's trailer documents the manual fix. A build should keep
conflicted commits off shared branches, as GitButler does.

### 6. Operations log and undo: confirmed

**What it is.** Before each change, GitButler records a snapshot. Each snapshot is a **git commit**
whose tree holds `index/`, `worktree/` (a tree of the working directory, uncommitted work
included), `target_tree/`, `conflicts/`, `project_meta.toml`, `branch_order.toml`, each stack's
commits and trees, and `additional-refs/<i>/{name,target,…}`. Snapshots chain parent to child.
The head pointer is in `operations-log.toml`, and a rewritten reflog on `refs/heads/gitbutler/target`
keeps the chain reachable without showing it in `git log --all`. Restoring checks out
`worktree/`, restores the refs and metadata, and first snapshots the current state, so a restore
can be undone too (`but undo`, `but redo`, `but oplog restore`). A newer layer groups several
edits into one undo step.
Sources: [timeline](https://docs.gitbutler.com/features/timeline),
[but oplog](https://docs.gitbutler.com/commands/but-oplog), [but undo](https://docs.gitbutler.com/commands/but-undo);
GB: [`crates/gitbutler-oplog/src/oplog.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/gitbutler-oplog/src/oplog.rs) (tree layout ~lines 138–160, checked by hand; restore ~lines 236–250),
[`crates/but-oplog/src/lib.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-oplog/src/lib.rs).

**Mapping.** Every piece is in webrun-vcs:
- `stash create` already builds a commit holding the index and the worktree;
- `write-tree` builds trees, and refs are written in transactions with reflogs;
- `createTreeFilesApi` can show any snapshot read-only.

vcs-workspace has `checkpoint` / `restore`, but they record only a manifest and the HEAD commit,
and restore is a checkout of that commit. They are not a log of the whole repository's state.

**Gaps.**
- *webrun-vcs*: an operations log. A snapshot captures every ref (or a chosen set), the index,
  the worktree as a tree, and in-progress operation state, as a commit chained on a log ref.
  Restore applies it as one ref transaction plus a checkout, after snapshotting the current
  state. The log must be kept from GC and listable. Follow-up filed: webrun-vcs#855. The ticket
  leaves two choices to triage: a GitButler-compatible layout, or a ref under `refs/` of its own;
  and whether it belongs in vcs-commands or vcs-workspace.

**Native git.** Compatible: the snapshots are ordinary objects. GitButler's reflog trick keeps
them from GC without a visible branch. A plain ref under a namespace of its own would also work
and is simpler, but `git log --all` would show it.

### 7. Mesh: sharing branches without GitHub: confirmed, partly verifiable

**What it is.** `but mesh …` is a separate program, `but-mesh`, that `but` runs as an external
subcommand. Its daemon reports this machine's repositories to a server, by default
`https://but.dev`. Other machines' checkouts, with their branches, commits and uncommitted files,
show up in `status`. `fetch <mesh_id>` brings a branch "under a ref of the mesh's own", and
`apply` applies it to the workspace as `<name>-from-<machine>`. The evidence is the desktop app's
calls into it, all with `--json`. GitButler's grit "maintenance factory" posts show agents
sharing, stacking and reviewing branches through Mesh (`but mesh get`).
Sources: GB: [`crates/but-gpui/src/backend/mesh.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-gpui/src/backend/mesh.rs),
[`crates/but/src/command/external.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but/src/command/external.rs);
grit: [`content/blog/the-grit-maintenance-factory.md`](https://github.com/gitbutlerapp/grit/blob/aeddf5e561b49aea802bf0155aae60eb53e5134b/content/blog/the-grit-maintenance-factory.md),
[`content/blog/two-weeks-of-the-factory.md`](https://github.com/gitbutlerapp/grit/blob/aeddf5e561b49aea802bf0155aae60eb53e5134b/content/blog/two-weeks-of-the-factory.md).

**Not verifiable.** No `but-mesh` source is public, and neither the docs nor the blog mention
Mesh. `but.dev` was unreachable from this session. So the protocol, the ref namespace, and
whether the server can be self-hosted are unknown. The blog's `but mesh get` also differs from
the app's `fetch`/`apply`. "Agent factory" names GitButler's internal agent pipeline, not a
product.

**A verifiable relative: GitButler Code.** It is a grit-based host where `grit share` shares a
branch and every member keeps their own head of it, fetched as `<remote>/shared/<branch>/<user>`.
Pushing after a rewrite then needs no `--force`. `grit sync` keeps a clone and the user's space in
step. GitButler's forge crate for it notes "no pull request or CI API yet".
Sources: grit: [`grit-cli/src/commands/share/mod.rs`](https://github.com/gitbutlerapp/grit/blob/aeddf5e561b49aea802bf0155aae60eb53e5134b/grit-cli/src/commands/share/mod.rs),
[`grit-cli/src/commands/sync/mod.rs`](https://github.com/gitbutlerapp/grit/blob/aeddf5e561b49aea802bf0155aae60eb53e5134b/grit-cli/src/commands/sync/mod.rs);
GB: [`crates/but-gitbutler-code/src/lib.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-gitbutler-code/src/lib.rs).

**Mapping.** httpeers plus `vcs-transport-httpeers` already serve git fetch and push, and LFS,
between the peers of a mesh, with access rules (`gitRules({ contributors: true })`). Each peer
publishing its branches under a namespace of its own (`refs/peers/<peer>/<branch>`, or grit's
`shared/<branch>/<user>`) gives Mesh's model without a central server. A relay or hub stands in
where GitButler uses `but.dev`. Live status of other machines' uncommitted work is a separate
signal, closer to webrun-sync (files) than to git.

**Gaps.**
- *webrun-vcs* (`vcs-transport-httpeers`): a per-peer ref namespace convention and a fetch/apply
  flow. *httpeers*: peer discovery and presence are already its job.
- No follow-up is filed: the design is unverifiable on GitButler's side, and its value depends
  on the product decision. Recorded as an option.

**Native git.** An applied branch is an ordinary branch. The per-peer refs are ordinary refs, and
fetching them is ordinary git.

### 8. The agent-facing CLI (`but`): confirmed

**What it is.** `but` covers the workspace, history editing, pushing, PRs, worktrees, undo and
the oplog (the list in [commands overview](https://docs.gitbutler.com/commands/commands-overview)).
Its output contract:
- `--json` is a per-command flag, accepted only by commands that declare it;
- `--json-schema` prints the JSON Schema of a command's output without running it;
- `BUT_OUTPUT_FORMAT=json|human` sets the format;
- mutating commands take `--status-after`, which appends the workspace status.

`but` has **no** `--markdown`. When one of about 40 agent environment variables is set
(`CLAUDECODE`, `CURSOR_AGENT`, `CODEX_*`, …), it switches to a plain-text agent mode with no
pager, prompts or truncation. It addresses objects with short ids: change-id prefixes for
commits, `ab` for a file, `ab:cd` for a hunk, `@` for the uncommitted area.

`but agent setup` installs a skill and steering text for Claude Code, Codex, Cursor, Copilot and
others. The skill tells agents to make every git write through `but`. A hidden `but mcp serve`
exposes only read and review tools at this commit, so the older
[MCP blog post](https://blog.gitbutler.com/using-gb-mcp) no longer matches the source. No hook
integration is documented, and a hidden `but agentlog hook` has no installer.
Sources: [scripting](https://docs.gitbutler.com/cli-guides/cli-tutorial/scripting),
[but agent](https://docs.gitbutler.com/commands/but-agent),
[AI agents overview](https://docs.gitbutler.com/ai-agents/overview);
GB: [`crates/but/src/args/mod.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but/src/args/mod.rs) (`OutputFormat`, lines 61–110),
[`crates/but-utils/src/detect_agent.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-utils/src/detect_agent.rs),
[`crates/but/src/command/mcp/mod.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but/src/command/mcp/mod.rs),
[`crates/but/skill/SKILL.md`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but/skill/SKILL.md).

**Grit's contract, for comparison.** Grit has three modes: human, `--json` and `--markdown`.
With `--json`, stdout carries exactly one JSON value, either the outcome or `{"error": …}`, and
the process still exits non-zero on failure. Progress goes to stderr. `--filter` applies a
jq-like expression, errors carry a stable `kind` (`conflict`, `would_overwrite`, …), and each
command has a v1 JSON Schema.
Source: grit: [`grit-cli/src/output.rs`](https://github.com/gitbutlerapp/grit/blob/aeddf5e561b49aea802bf0155aae60eb53e5134b/grit-cli/src/output.rs) (lines 1–15),
[`grit-cli/src/error_kind.rs`](https://github.com/gitbutlerapp/grit/blob/aeddf5e561b49aea802bf0155aae60eb53e5134b/grit-cli/src/error_kind.rs).

**Mapping.** webrun-vcs commands already return typed result objects (`results/`), and git's text
output and exit status come on top of them. A JSON contract is a serialization of those results,
with a schema per command. webrun-vcs ships no CLI binary of its own: its contract is git's.

**Gaps.** An agent-facing CLI or MCP surface belongs with whichever application assembles the
workspace model, not in webrun-vcs. No follow-up is filed. If one is built, grit's contract
(one JSON value on stdout, a stable error `kind`, schemas) is the model to copy.

**Native git.** Not applicable.

### Features not on the list

| Feature | Status | Relevance here |
|---|---|---|
| **Change ids and obsolescence markers**: a `change-id` header, JJ-compatible synthetic ids, hg-style markers in `obs_markers` | Confirmed, source only (GB: [`crates/but-evo/README.md`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-evo/README.md)) | `git replay` keeps extra headers, so it is cheap to carry later. Part of the workspace model. |
| **Target branch and `but pull`**: rebase all applied branches onto the target, conflicts kept as conflicted commits, integrated branches removed. A local target works since 0.23. | Confirmed ([upstream integration](https://docs.gitbutler.com/features/branch-management/upstream-integration)) | Built from §5 and `replay`. Part of the workspace model. |
| **Linked worktrees** per branch (`but worktree`), with copy-on-write copies of ignored files | Confirmed ([but worktree](https://docs.gitbutler.com/commands/but-worktree)) | webrun-vcs has linked worktrees. Copy-on-write of ignored files is a host concern. |
| **AI messages and AI conflict resolution** (`--ai`) | Confirmed ([AI assistance](https://docs.gitbutler.com/features/branch-management/ai-assistance)) | An application concern (the AI harness), not a vcs block. |
| **Forges**: GitHub (native stacked PRs), GitLab, Bitbucket, Gerrit mode (a `Change-Id` trailer, `refs/for/…`), GitButler Code | Confirmed ([GitHub](https://docs.gitbutler.com/features/forge-integration/github-integration), [Gerrit mode](https://docs.gitbutler.com/features/gerrit-mode)) | Out of scope. No forge client in the ecosystem. |
| **Signed commits** | Confirmed ([signing](https://docs.gitbutler.com/features/branch-management/signing-commits)) | webrun-vcs signs (GPG, SSH, X.509 through its signer interface). |
| **Diff comments for agents, Briefs, agent log** | Confirmed, source only, experimental | Application features. |
| **Rules**: auto-assign changes to branches by path or content regex | **Dropped**: the [docs](https://docs.gitbutler.com/features/branch-management/rules) describe it, but at this commit a migration drops its table, "as the rules feature has been removed" (GB: [`crates/but-db/src/table/mod.rs`](https://github.com/gitbutlerapp/gitbutler/blob/989c470dbb96756c7cf392d296b4eeae49614c89/crates/but-db/src/table/mod.rs), ~line 84, checked by hand) | Not to copy. |
| **Butler Review** (patch-series review) | Dropped: [paused](https://docs.gitbutler.com/review/overview) | — |

**Grit itself** is GitButler's Git engine in Rust, MIT licensed: `grit-lib` and an opinionated CLI,
`grit`, with smart-HTTP serving. It powers GitButler Code. **The GitButler app does not use it**:
the app is built on `gix`. Since 2026-10, GitButler's agent factory maintains grit
(grit: [`README.md`](https://github.com/gitbutlerapp/grit/blob/aeddf5e561b49aea802bf0155aae60eb53e5134b/README.md);
[blog: True Grit](https://blog.gitbutler.com/true-grit)).

## Recommendation

What to build first, ranked. Each block lives in webrun-vcs, the lowest layer that can hold it.
Each has a native-git oracle and is useful without a GitButler-like client.

1. **Copy-on-write tree view with `snapshot()` / `commit()`** (webrun-vcs#852). It is the base
   of hunk moves, edit mode without a checkout, committing one branch's share of a workspace,
   and image layers (statewalker-root#413). The human ordered it after #413, and the ticket
   keeps that order.
2. **Replay that keeps conflicts** (webrun-vcs#853). It turns every rebase in the ecosystem
   (stacks, `pull`, agent branches) into an operation that never stops. It is the biggest
   behavioural difference from git, and it needs no UI.
3. **Hunk dependency map and `absorb`** (webrun-vcs#854). `absorb` is useful in plain git
   workflows, and agents produce exactly the "fix this into the right commit" edits it handles.
4. **Operations log** (webrun-vcs#855). Undo for agents' history rewrites. It is cheap given
   `stash create` and ref transactions.
5. **Then, if the human chooses a GitButler-like client:** the parallel-branch workspace model
   (§1), stacks (§2), Mesh-style sharing over httpeers (§7), and an agent CLI with grit's output
   contract (§8). That is a cross-project plan for statewalker-root, started with `/wayfinder`.
   Where it ships (a SandClaw application, a workbench fragment, a VS Code web extension) joins
   the open question on
   [statewalker-root#217](https://github.com/statewalker/statewalker-root/issues/217). This note
   records the option and does not decide it.

## Follow-up issues

Duplicate check, run before filing: every issue title and body, open and closed, in webrun-vcs
(850 issues and pull requests), webrun-files (64) and statewalker-root was searched for "virtual branch",
"stacked", "absorb", "oplog", "operations log", "undo", "conflicted commit", "copy-on-write",
"overlay", "snapshot()", "workspace commit", "hunk lock/assign", "gitbutler", "change-id" and
"posix". The only related issues are webrun-vcs#276 (closed; its copy-on-write half deferred) and
webrun-vcs#277 (open, composite trees). Neither covers the tickets below. webrun-sync's tracker is
not readable from this session, and no ticket is filed there.

| Issue | Project | Block |
|---|---|---|
| [webrun-vcs#852](https://github.com/statewalker/webrun-vcs/issues/852) | webrun-vcs | Copy-on-write tree view: `snapshot()` / `commit()` (the deferred half of #276) |
| [webrun-vcs#853](https://github.com/statewalker/webrun-vcs/issues/853) | webrun-vcs | Replay that keeps conflicts in the commit, and resolving them later |
| [webrun-vcs#854](https://github.com/statewalker/webrun-vcs/issues/854) | webrun-vcs | Hunk dependency map and `absorb` |
| [webrun-vcs#855](https://github.com/statewalker/webrun-vcs/issues/855) | webrun-vcs | Operations log: snapshot and restore the repository's state |

## Unsure points

- **Mesh** internals are unknown (§7).
- **Rules** is documented but removed in the source. The docs page is probably stale.
- **`but mcp`** is hidden, and its surface changed between the blog post and the source, so it
  may change again.
- Whether a plain `git rebase` keeps GitButler's extra commit headers is an inference from git's
  behaviour, not checked against either tool.
