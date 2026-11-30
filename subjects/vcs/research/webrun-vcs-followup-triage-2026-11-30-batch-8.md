# webrun-vcs follow-up triage drafts (batch-8 follow-ups, 2026-11-30)

Drafted for statewalker-root#456 after batch 8, checked against webrun-vcs `main` at 87200654. **Not posted yet:** the human decides the five `HUMAN:` questions first, then each brief is posted as the `## Agent Brief` comment on its webrun-vcs issue, which is labelled `ready-for-agent`.

Checked against webrun-vcs `main` 87200654 (2026-11-30): in the code, in git's source, and with native git 2.43 where it was cheap. Drafts only: nothing was posted.

Verdicts:
- **12 ready:** each has a brief with acceptance criteria.
- **5 need your decision:** #745 part 2, #748, #753, #754, #764.
- **0 to close.**

| Issue | Category | Verdict | Reason |
|---|---|---|---|
| #719 | bug | ready | A server that does not store the empty tree cannot send it. Git reads it from its cached objects. |
| #763 | bug | ready | Same root cause as #719: a commit naming the unstored empty tree cannot be packed. |
| #724 | bug | ready | A dry run lists every remote tag still missing locally twice, explicit refspecs included. Ours lists explicit ones once. |
| #732 | bug | ready | git's `backfill_tags` always opens a new connection. Ours only lists the tags it didn't follow, on every v0 transport (git://, ssh, local, `ext::`). |
| #761 | enhancement | ready | Fetch trims band-2 messages and push returns them raw. Neither shows git's `remote:` lines; `SidebandRelay` exists but only upload-archive uses it. |
| #764 | enhancement | **HUMAN** | Two changes in one issue: receive-pack's v0 capability line (wrong order, no `object-format`/`agent`), and upload-pack's progress text. |
| #725 | bug | ready (**security**) | A served `updateInstead` push can run the served config's `credential.helper` through a lazy fetch during `read-tree -u`. Reachable today. Fix as in #716. |
| #768 | bug | ready | write-tree drops the `lazy fetching disabled` warning outside a fetch death. |
| #743 | bug | ready | Refused-batch hook lines for a held symref lock. git's side verified on 2.43. |
| #720 | bug | ready | `remote set-head` never reads legacy remote files. 2.5x warns in every mode. |
| #748 | enhancement | **HUMAN** | The tree FilesApi's `lstat` fetches a missing blob to report its size. Keep it (and close), or change `LinkStats`? |
| #760 | bug | ready | The conflict list in MERGE_MSG lacks the scissors line under `commit.cleanup=scissors`, in merge, cherry-pick and rebase. |
| #756 | bug | ready | The corrupt-index message names the path differently from git when the index path was given relative or absolute. |
| #741 | bug | ready | fast-import frontend write failures. The native oracle is settled: a closed pipe gives SIGPIPE (exit 141, nothing printed), while other errors give `die_errno` (exit 128). `--export-pack-edges` refusals are covered too. |
| #753 | bug | **HUMAN** | `merge -s resolve -X <opt>` passes `--<opt>` to read-tree. git applies the names read-tree knows and dies with usage text for the rest. |
| #754 | bug | **HUMAN** | `merge -s resolve` with directory/file paths. Native git leaves an index it cannot use itself (`d` and `d/d/d` at stage 0). |
| #745 | bug | ready (part 1) + **HUMAN** (part 2) | Part 1: sparse re-entries are written out of index order. Part 2: the "empty filter session" is git's child `git stash create`. |

## #725 security assessment

- **Who controls it:** whoever can write the served repository's config (its owner or tenant). It needs all of: `receive.denyCurrentBranch=updateInstead`, a non-bare worktree, a promisor remote and a `credential.helper`. A pusher only triggers it.
- **What runs:** that config's `credential.helper`. A `!<shell>` value is arbitrary code, run on the server host through the hook runner. Any credential it returns goes to the promisor remote's host.
- **Reachable today?** Yes, on such a configuration. Unlike #694, this was concluded from reading the code, not run end to end. A pushed tree can reuse blobs the partial clone lacks. `read-tree -u` then fetches them through the default fetcher, and that fetcher stays installed after the push.
- **Native git:** also runs the helper here. Only upload-pack sets `GIT_NO_LAZY_FETCH`. Failing closed is this project's own rule for served repositories (#688, #694).
- **Severity:** low to medium.
- **Fix:** install a fetcher that never asks the served config's helper, then restore the previous one, as #716 did in `afterPushOf`. Share one helper between both call sites.

## Groups for child sessions (in order)

1. **Served promisor fetcher and warnings:** #725 (security, first), then #768.
2. **Empty tree on the serving side:** #719 + #763 (one fix).
3. **Fetch tag following:** #724, then #732. #732 needs a reconnect from the connectors.
4. **Sideband and server text:** #761, then #764 (after your decision).
5. **Ref hooks and remotes:** #743, then #720.
6. **Commit messages and setup:** #760, then #756.
7. **fast-import:** #741.
8. **merge -s resolve:** #753 + #754 (after your decision).
9. **Sparse checkout:** #745 part 1 (part 2 after your decision).
10. **Tree FilesApi:** #748, only if you choose to change it; otherwise close it.

---

## statewalker/webrun-vcs#725

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `receive.denyCurrentBranch=updateInstead` on a served repository (`pushToDeploy`) installs the default promisor fetcher, which runs the served repository's own `credential.helper`. It can fetch lazily with it during the push and leaves it installed afterwards. Close it the way #716 closed `afterPushOf` (#694).

**Severity (assessed on `main` 87200654):**
- *Who controls the input:* whoever can write the served repository's `.git/config`: its owner, or a tenant on a host that serves other people's repositories. That person sets `receive.denyCurrentBranch=updateInstead`, a promisor remote and `credential.helper`, and the repository must be non-bare. The pusher only triggers the path. A pusher cannot change the config through a push.
- *Trigger:* any served push (`servedRepositoryOf` → `receivePackSettingsOf` → `updateWorktree`), and any local push, that updates the checked-out branch of a worktree of such a repository. `pushToDeploy` (`local-transport.ts`) builds `StatusCommand` and then `ReadTreeCommand` over `worktrees.open(wt)`. The served store has no fetcher before this, so the `GitCommand` constructor (`git-command.ts:381`) installs `createPromisorFetcher(workingCopy)` with the configured helper allowed, on the promisor the served backend shares.
- *What runs:* that config's `credential.helper` (`!<shell>` is arbitrary code). It runs on the server host through the hook runner of the host environment the served `FileWorktree` was opened with (no runner means no helper). Any credentials it returns go to the promisor remote's host.
- *Reachable today?* **Yes, during the push, on such a configuration** (from reading the code; not run end to end). This differs from #694, where the named path was unreachable. A pusher can push a commit whose tree reuses blobs the partial clone lacks. One example is an old tree from history: `blob:none` keeps only the checked-out blobs, and the connectivity check accepts promised objects. `read-tree -u -m`'s `writeTreeRestorePlan` then prefetches those blobs through the fetcher, and the fetcher asks the helper. The fetcher also **stays installed** after the push, as in #694, so later lazy reads on a cached `OpenedRepository` would run the helper too.
- *Native git:* `push_to_deploy` (builtin/receive-pack.c) runs the `read-tree -u -m` child with receive-pack's environment. Only upload-pack sets `GIT_NO_LAZY_FETCH` (builtin/upload-pack.c), so native git *does* lazy fetch here and runs the configured helper. Failing closed is the project's deliberate policy for served repositories (#688, #694), already applied in `afterPushOf`.
- *Severity:* low to medium. Every precondition is in the repository owner's config, and the owner can already run hooks if the operator enables them. On hosts that serve untrusted tenants' repositories with a hook-runner environment, though, the owner gets code execution through config alone. The fix is cheap.
- *Order:* work it first. It is a small change and follows the security policy.

**Current behavior:**
`pushToDeploy` constructs `StatusCommand` and `ReadTreeCommand` with no guard. The first constructor installs the default fetcher, with the configured helper allowed, on the served store's promisor. `read-tree -u`'s checkout batch can fetch lazily through it during the push. Nothing removes it afterwards.

**Desired behavior:**
- Before any command is constructed in `pushToDeploy`, the store's promisor gets `createPromisorFetcher(workingCopy, { configuredCredentialHelper: false })`, with no static credentials. A `finally` puts the previous fetcher back, or none, and only if the installed one is still in place. This is the same pattern as `afterPushOf`. Prefer one shared helper (for example `withServedPromisorFetcher(workingCopy, run)`) used by both call sites.
- No helper from the served configuration runs, during or after the push. A lazy fetch without credentials still happens, as #716 allows in `afterPushOf`.
- git's outcomes are unchanged where no helper is involved: the refusal reasons ("Working directory has unstaged changes", "... staged changes", "Could not update working tree to new HEAD") and a successful update.

**Key interfaces:**
- `pushToDeploy` and `afterPushOf` (vcs-commands `local-transport.ts`), and `receivePackSettingsOf`'s `updateWorktree`.
- `createPromisorFetcher` and `PromisorFetcherOptions.configuredCredentialHelper`, `promisorOf`, `ObjectPromisor.fetcher`/`setFetcher` (`promisor-remote.ts`).
- The fetcher the `GitCommand` constructor installs (`git-command.ts`).

**Acceptance criteria:**
- [ ] Test, shaped like `tests/served-autogc-promisor-fetcher.test.ts`. The served repository is a non-bare `blob:none` partial clone with `receive.denyCurrentBranch=updateInstead`. Its promisor remote answers 401, and its `credential.helper` is `!` a script that writes a marker file. Over served smart HTTP or git://, and over a local push, push a commit whose tree needs blobs the clone lacks. The marker is never written.
- [ ] The same test: after the push, the store's promisor fetcher is the one it had before (identity, or `undefined`).
- [ ] Test: a lazy read on the served store after the push does not run the helper.
- [ ] The existing `updateInstead` twins (`tests/push-local-receive-native.test.ts`, `tests/hooks-push-native.test.ts`) and `tests/served-autogc-promisor-fetcher.test.ts` still pass.
- [ ] Whole test suite passes.

**Out of scope:**
- Whether a served push should lazy fetch at all (refuse, as upload-pack does by default). Keep #716's choice, helper-less fetch, for consistency. Changing it is a separate decision for both sites.
- The push-to-checkout hook path (`pushToCheckout`), which runs the operator-enabled hook rather than config.
- #700 (the `compat` getter on served stores).

---

## statewalker/webrun-vcs#768

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** Under `GIT_NO_LAZY_FETCH`, `git write-tree` in a partial clone loses the promisor's `warning: lazy fetching disabled; ...` line whenever it does not die through `PromisorFetchError`.

**Current behavior:**
`WriteTreeCommand.call` (vcs-commands `write-tree-command.ts`) prefetches the index's absent objects (`fetching.prefetch`, cache_tree_update's `prefetch_cache_entries`). Under `GIT_NO_LAZY_FETCH` the fetcher in `promisor-remote.ts` refuses that batch and pushes `LAZY_FETCH_DISABLED_WARNING` onto `promisor.warnings`. It throws only when an object it was asked for is a promisor object. The object here, `1111…`, is not one, so the call carries on. `checkAndWrite` then dies with `error: invalid object ... for 'd/new'` and `fatal: git-write-tree: error building trees`, or succeeds with the tree id. Neither path prints the collected warnings. Only the `PromisorFetchError` catch prepends them (`error.warnings`). Confirmed by reading the code.

**Desired behavior:**
git 2.45+ (`fetch_objects` in promisor-remote.c): under `GIT_NO_LAZY_FETCH` it prints `warning: lazy fetching disabled; some objects may not be available` once per process and returns failure. `promisor_remote_get_direct` dies only for objects that `is_promisor_object` says are promised. `update_one` (cache-tree.c) then reports the invalid entry. So stderr is warning, then `error: invalid object 100644 <id> for 'd/new'`, then `fatal: git-write-tree: error building trees`, exit 128 (as the issue shows for 2.56).

The same applies to a successful run whose prefetch was refused. For example, the absent object sits under a cache-tree directory that `update_one` reuses, or in a skip-worktree entry that `must_check_existence` skips. That run prints the warning on stderr plus the tree id on stdout, exit 0.

git 2.43 has no `GIT_NO_LAZY_FETCH`: it really fetches, so that case is outside this issue. The promisor fetcher already follows the 2.43 compatibility.

**Key interfaces:**
- `WriteTreeCommand.call` and `checkAndWrite`, and the `die`/`dies` helpers (`write-tree-command.ts`).
- `ObjectPromisor.warnings` (vcs-core `object-promisor.ts`), `LAZY_FETCH_DISABLED_WARNING` and `createPromisorFetcher`'s `noLazyFetch` path (`promisor-remote.ts`).
- `PromisorFetchError.warnings`.

**Acceptance criteria:**
- [ ] Native twin, in the file that already has write-tree's partial-clone twins (`tests/write-tree-update-one-native.test.ts`), for 2.45+ and skipped under 2.43: the issue's steps (`clone --filter=blob:none`, `update-index --cacheinfo 100644,<missing id>,d/new`, `write-tree` with `GIT_NO_LAZY_FETCH=1`). Stdout, stderr and the exit status equal native git's.
- [ ] Native twin: a successful `write-tree` whose refused prefetch named an object it does not need (a skip-worktree entry or a reused valid cache-tree directory, whichever native git takes). The warning is on stderr, and the tree id equals native's.
- [ ] The `PromisorFetchError` death path still prints each warning once (no duplicate from the new prepend).
- [ ] Only warnings collected during this call are printed, not warnings an earlier command on the same store left in `promisor.warnings`.
- [ ] Whole test suite passes.

**Out of scope:**
- Other plumbing commands that may drop `promisor.warnings` the same way (audit separately if found).
- 2.43's real fetch failure output.

---

## statewalker/webrun-vcs#719

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** upload-pack fails a pack whose wants include the empty tree when the served repository does not store it (fix together with #763: same root cause).

**Current behavior:**
A `want 4b825dc…` (the SHA-1 empty tree; SHA-256's `emptyTreeId` likewise) of an object the served repository never stored makes our upload-pack (local transport and served, v0 and v2) fail the pack: vcs-core `pack/list-objects.ts`'s `read` throws `MissingObjectError` (`object … is missing`), and `pack/write-pack.ts`'s `load`/planning `objects.get` would throw the same. The client sees `ERR MissingObjectError: …` on band 3; our client under 2.43 compatibility (which sends this want for a remote tag of the empty tree, per #682) then fails with `git-pack-objects died with error`, and so would a native 2.43 client. `history.impl.ts`'s `readChildIds` and `Trees` already treat the unstored empty tree as present; the pack path does not. Under v2, the server's `ANY` want check (`server-v2-fsm.ts`, `ctx.repository.has(oid)`) must also accept it, or the want is refused as "not our ref" first.

**Desired behavior:**
As native upload-pack (2.43, 2.56.1 and master alike): pack-objects reads the empty tree from git's cached objects (2.43 `find_cached_object` in object-file.c; master `odb/source-inmemory.c` `find_cached_object`), so `parse_want`'s `parse_object` succeeds and the pack carries an empty tree object. The transcript in the issue (`git tag et 4b825dc…` in a source that never stored it, then `git fetch ../src master:refs/heads/m` from a 2.43 client) stores `et` and prints `* [new tag] et -> et`. Client side, only 2.43 sends the want (its `find_non_local_tags` counts the empty tree as present); 2.5x clients do not. The server must serve it under every compatibility. Confidence: high for 2.43 (reproducible here); for 2.56.1, based on the issue's report and master's source.

**Key interfaces:**
- vcs-core `listObjects` (`read`/`tryRead`) and `writePack` (`planPack`, `load`, `PackObjectSource.get`/`header`): the format's `emptyTreeId` is read as a zero-length tree when the store has no such object. A small `PackObjectSource` wrapper applied in the facade's `exportPack` (`repository-facade-factory.ts`) would also work. It must not change `GitObjects.has` for fsck/gc.
- The upload-pack want checks (`server-v2-fsm.ts` `ANY` policy, v0 policies): the facade's `has` for the empty tree.

**Acceptance criteria:**
- [ ] Twin: a native 2.43 client (`git fetch`, or `-c protocol.version=0` and `=2`) against our upload-pack (local and git:// or smart HTTP) with a source tag of the unstored empty tree: refs, FETCH_HEAD and stderr equal those against native upload-pack.
- [ ] Twin: our client under 2.43 compatibility does the same fetch against ours and against native upload-pack, with equal results.
- [ ] `tests/fetch-follow-tags-native.test.ts` gets a variant that does not store the empty tree in its source.
- [ ] A v2 direct `want` of the unstored empty tree is served (pack holding one empty tree), not refused as "not our ref".
- [ ] SHA-256: the same with the SHA-256 empty tree (unit test level).
- [ ] fsck, gc and `has` outside upload-pack are unchanged.
- [ ] Whole test suite passes.

**Out of scope:**
- The empty blob (git caches only the empty tree in pack paths).
- Client-side `has` semantics per version (done in #682).

---

## statewalker/webrun-vcs#763

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** upload-pack cannot pack a commit whose tree is the unstored empty tree (same root cause as #719; fix in one session).

**Current behavior:**
A commit made with `git commit-tree 4b825dc642cb6eb9a060e54bf8d69288fbee4904` stores no tree object. Fetching it from our upload-pack makes vcs-core `pack/list-objects.ts` read the commit's root tree through `read` (required), which throws `MissingObjectError`. `write-pack.ts` `load`/`planPack` (`objects.get`, then `header`) would fail the same way for that id. The answer is `ERR MissingObjectError: object 4b825dc… is missing` on band 3, where native answers `packfile` with 2 objects (the commit and an empty tree).

**Desired behavior:**
As native pack-objects (2.43 and 2.5x, master too: object-file.c / `odb/source-inmemory.c` `find_cached_object`): the empty tree is always readable, so the walk lists it as the commit's tree (with path "") and the pack writes it as a zero-length tree entry. The reproduction in the issue, v2 `want <commit>` + `done`, yields a 2-object pack. Native behaviour is reproducible with 2.43 here.

**Key interfaces:**
- vcs-core `listObjects` (tree reads, `LOFR_SKIP_TREE` handling) and `writePack` (`planPack`, `load`, `header` fallback). Treat `objectFormatOf(objects).emptyTreeId` as `{ type: "tree", data: empty }` when the store answers nothing. This is the same change #719 needs. `history.impl.ts`'s `readChildIds` already does this for connectivity.
- Bitmap paths (`bitmapWalk`, `writePackBitmap`) when a bitmapped pack lacks it: the object must still be counted and listed.

**Acceptance criteria:**
- [ ] Twin (in `tests/jgit-upload-pack-native*.test.ts` or a new file): a repository whose only commit names the unstored empty tree, v2 `fetch` (`want` + `done`) to ours and to native `git upload-pack`. Both answer `packfile`; the packs hold the same object set (commit + empty tree, checked with native `index-pack`/`verify-pack`).
- [ ] The same over v0 (native `git clone --no-local` / `fetch` from our git:// or smart-HTTP server), after which native `fsck` of the clone is clean.
- [ ] A filtered fetch (`tree:0`, `blob:none`) gives the same object set as native.
- [ ] fsck/gc of the served repository are unchanged (the tree is still not stored there).
- [ ] Whole test suite passes.

**Out of scope:**
- Writing the empty tree into the served repository.
- Commits whose trees are missing for other reasons (still `MissingObjectError`).

---

## statewalker/webrun-vcs#724

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `fetch --dry-run` prints a tag that a refspec fetched under its own name once, where git prints it again in the backfill's lines.

**Current behavior:**
`FetchCommand`'s display (vcs-commands `fetch-command.ts`, the `this.dryRun` branch) repeats only `result.followedTags` and `backfilled` (`again`, sorted by name). `fetchFromConnection`'s auto-follow (vcs-transport `fetch-remote.ts`) skips every remote tag whose name a refspec maps (`mapped`, by `localRef`), so an explicitly fetched tag is never repeated. The display check in `tests/fetch-flags-native.test.ts` ("a merge entry that is no commit") skips `--dry-run` for this reason.

**Desired behavior:**
In git (verified with 2.43 here; the issue reports 2.56.1 alike), a dry run queues no ref update, so `backfill_tags`' second `find_non_local_tags` finds every remote `refs/tags/X` whose local `refs/tags/X` is still missing and whose object (or peeled object) is here now. That includes tags a refspec stored under their own name. All of them are printed again, in name order, after the main lines:
```
git fetch --dry-run ../up refs/tags/at:refs/tags/at main:refs/heads/x   # at annotated, ct lightweight
 * [new tag]         at         -> at
 * [new branch]      main       -> x
 * [new tag]         ct         -> ct
 * [new tag]         at         -> at
 * [new tag]         ct         -> ct
```
A tag mapped to another name (`refs/tags/ct:refs/tags/other`) is auto-followed in the first round as `ct -> ct`, and the second round repeats `ct -> ct`, not `other`. Ours already handles that case.

**Key interfaces:**
- The dry-run repeat set: auto-followed tags, backfilled tags, and remote tags mapped by a refspec to the same `refs/tags/<name>` that did not exist locally. Either `fetchFromConnection` reports it (e.g. a list of tags `backfill_tags` would find again), or `FetchCommand` derives it from `result.fetched`. Keep `refusedUpdate`'s gating.
- `fetchUpdateDisplay` for the repeated lines.

**Acceptance criteria:**
- [ ] The display comparison in `tests/fetch-flags-native.test.ts` also runs for `--dry-run`.
- [ ] Twin of the three cases above (explicit lightweight tag, explicit annotated tag, tag mapped to another name), with `--porcelain` too, against native 2.43 and 2.5x. Ref files are unchanged by the dry run.
- [ ] A non-dry-run fetch of the same refspecs prints each tag once, as now.
- [ ] Whole test suite passes.

**Out of scope:**
- #732 (v0 backfill reconnect), although it touches the same auto-follow code.

---

## statewalker/webrun-vcs#732

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** Over a stateful protocol v0 connection (git://, ssh://, local paths and file:// under `protocol.version=0`, every `ext::` session), a tag backfill that needs tag objects the first pack did not bring fetches nothing, so those tags are missing.

**Current behavior:**
In vcs-transport `fetch-client/fetch-remote.ts`'s tag auto-follow, annotated tags whose peeled object is here after the fetch but whose tag object is missing go into `backfill`. When `!connection.stateless && connection.version !== 2`, they are only recorded in `FetchResult.tagsNotFollowed`: no second fetch, no refs, no display lines. Stateless (smart HTTP) and v2 connections already run the second `runFetchPack` round.

**Desired behavior:**
As `builtin/fetch.c` `backfill_tags` (2.43, 2.5x and master): the backfill always fetches.
- A helper transport (`ext::`, `cannot_reuse`) or a `--shallow-since`/`--shallow-exclude` fetch uses a secondary transport (`prepare_transport`).
- A builtin transport is reused, but transport.c's `fetch_refs_via_pack` closed it (`data->conn = NULL`, `finished_handshake = 0`), so it connects and handshakes again.
- The second fetch has `TRANS_OPT_FOLLOWTAGS` off and depth 0. Its wants are the found tags not COMPLETE, the tags are written with the rest, and their `[new tag]` lines are printed after the main ones.
- git master also passes the first round's fetched tips as negotiation-include tips (`negotiation_include_tips`). The existing `written` logic for 2.43 vs 2.51+ already models what counts as known.

**Key interfaces:**
- `fetchFromConnection` (`fetch-remote.ts`): the backfill branch, `runFetchPack`, and `connection` reopening. The client needs a way to open a new connection for the same remote and service (a reconnect callback on the connection or in `FetchClientOptions`, supplied by vcs-commands' transport layer and `createExtConnector` / `createGitDaemonConnector` / ssh / local).
- `FetchResult.tagsNotFollowed`: remove it, or keep it only for a reconnect that fails.

**Acceptance criteria:**
- [ ] Twin first: a remote with an annotated tag of a commit the fetch brings, served without `include-tag`. Use our git:// / ext:: server with that capability dropped, or an `ext::` wrapper that strips it from native upload-pack's advertisement. Native `git fetch` (protocol v0) and ours give equal refs, FETCH_HEAD and stderr, and native upload-pack sees two connections in both runs.
- [ ] Same over a local path with `protocol.version=0`, over git://, and over `ext::`, under 2.43 and 2.5x compatibility.
- [ ] A `--shallow-since` fetch backfills over a fresh connection without deepen options.
- [ ] `--dry-run` and refused-update cases keep git's behaviour (no second round after a refusal).
- [ ] The CLAUDE.md `ext::` bullet's note on this difference is updated.
- [ ] Whole test suite passes.

**Out of scope:**
- Negotiation `have` lines of the backfill round beyond what existing twins compare.
- #724 (dry-run display of explicitly fetched tags), though it touches the same code.

---

## statewalker/webrun-vcs#761

> *This was generated by AI during triage.*

## Agent Brief

**Category:** enhancement
**Summary:** Fetch and push do not give the text native git writes to stderr for the server's side-band messages (`remote: <line>` plus git's suffix).

**Current behavior:**
- Fetch: `fetch-client/fetch-pack.ts` passes each band-2 payload to `onProgress` trimmed (`m.trim()`, for both the `sideband-all` demultiplexer and `readSidebandPack`). The CR/LF structure is lost, and so are partial lines split across packets.
- Push: `PushResult.messages`/`warnings` (`push-client/send-pack.ts`) carry raw payloads.
- `fetchOutputText` (vcs-commands `fetch-command.ts`) prints only the display lines, `messages` and errors.
- Tests rebuild the lines by hand (`remoteLinesOf` in `tests/proc-receive-native.test.ts`).
- `SidebandRelay` (vcs-transport `protocol/sideband-relay.ts`, a port of sideband.c `demultiplex_sideband`) is used only by upload-archive (`RemoteArchiveCommand`).

**Desired behavior:**
As sideband.c `demultiplex_sideband`, called by fetch-pack's and send-pack's side-band demultiplexers (`sideband_demux` / `recv_sideband`):
- Every band-2 line is written as `remote: <line>` followed by eight spaces (dumb terminal) and its own `\r` or `\n`. A line split across packets is held until its end; a flush writes out a held line with `\n`.
- A band-3 message is written as `remote: <message>`.
- git 2.5x masks control characters (`strbuf_add_sanitized`; `sideband.allowControlCharacters` and its `sideband.<url>.*` form, transport.c `sideband_apply_url_config`). 2.43 writes them raw. This is already implemented in `SidebandRelay` and twinned.

**Key interfaces:**
- `FetchResult` and `PushResult` gain the relay's text (e.g. `remoteStderr: string`) beside the raw `messages`, which stay.
- `fetchPack`/`sendPack` feed packets to a `SidebandRelay` built with the compatibility and the URL-matched `allowControlCharacters`, as `RemoteArchiveCommand` does (`sidebandAllowControlCharacters`).
- `FetchCommand`/`PushCommand` pass compatibility and config. `fetchOutputText` can include it where git writes it (during transfer, before the `From` / ref lines).

**Acceptance criteria:**
- [ ] Twin: `git fetch --progress` from native upload-pack, ours vs native client, compares the `remote: …` text (progress normalised to final `done`/`Total` lines if needed), under 2.43 and 2.5x compatibility.
- [ ] Twin: a push whose pre-receive/post-receive hook prints lines (including a line split across writes and a control character) gives the same `remote:` text as native `git push` under 2.43 and 2.5x. Use local or ext:: pushes, not native smart-HTTP pushers that hang on receive-pack deaths (CLAUDE.md).
- [ ] `sideband.allowControlCharacters` (URL-matched) honoured on fetch and push under 2.5x and ignored under 2.43.
- [ ] `remoteLinesOf` in `tests/proc-receive-native.test.ts` replaced by the new field.
- [ ] Whole test suite passes.

**Out of scope:**
- The server's progress text (#764).
- Terminal (ANSI clear-to-eol) output.

---

## statewalker/webrun-vcs#764

> *This was generated by AI during triage.*

HUMAN: This issue holds two unrelated changes. Should it be split into (a) receive-pack's v0 capability line, a small exact fix, and (b) upload-pack progress, which is bigger and can never fully match native? For (b), should the band-2 text follow pack-objects' phases with our own counts, so `reused`/`pack-reused` and the delta counts come from our writer, and twins compare only fixtures where both writers agree (loose objects only, `pack.threads=1`)? Recommended answer: yes to both. Split, do (a) first, and define (b) as "git's phase lines and formats, our counts". Byte equality of the `Total` line in general would need git's pack reuse, which we deliberately do not have.

## Agent Brief

**Category:** enhancement
**Summary:** Our upload-pack's progress text and our receive-pack's v0 capability line differ from native git.

**Current behavior:**
1. Progress. The v0 upload-pack (`fsm/fetch/send-pack-stream.ts`) writes `Sending objects: <bytes>\r` on band 2 after every band-1 frame. The v2 upload-pack sends no progress (`server-v2-fsm.ts` passes `progress: false` / `!noProgress` but nothing is written).
2. receive-pack's v0 first ref line. `RECEIVE_PACK_CAPABILITIES` (`fsm/push/server-push-fsm.ts`) is `report-status report-status-v2 delete-refs ofs-delta side-band-64k atomic push-options quiet`, so the order differs from git's. `v0ObjectFormatCapabilities` (`protocol/object-format.ts`) adds `object-format=` only for SHA-256, and no `agent=` is sent. The HTTP path (`http-server.ts` `receivePackCapabilities`) appends `session-id=` last.

**Desired behavior:**
1. upload-pack relays pack-objects' stderr (upload-pack.c `create_pack_file` / 2.56's `odb_generate_pack`; pack-objects runs with `--progress` unless `no-progress`). The lines are, from `builtin/pack-objects.c` through progress.c's `display`:
   - `Enumerating objects: N, done.`
   - `Counting objects: P% (k/n)` per percent change, then `…, done.`
   - `Compressing objects: …` (total `nr_deltas`)
   - `Total N (delta D), reused R (delta RD), pack-reused P` with `\n`. 2.44+ add ` (from M)` (verified: 2.43 prints no `(from …)`; master's format has it).

   Each `\r`/`\n` piece goes to band 2 as git writes it. Under `packfile-uris` the progress may precede the lazily written `packfile` line (`relay_pack_data`). Nothing is sent under `no-progress` or without side-band.
2. receive-pack's `show_ref` (2.43 = master, verified natively with 2.43) writes `report-status report-status-v2 delete-refs side-band-64k quiet`, then ` atomic` (if advertised), ` ofs-delta`, ` push-cert=<nonce>` (if set), ` push-options` (if advertised), ` session-id=<sid>` (if `transfer.advertiseSID`), then ` object-format=<hash>` and ` agent=<agent>`, always, for SHA-1 too. Native 2.43 here: `report-status report-status-v2 delete-refs side-band-64k quiet atomic ofs-delta object-format=sha1 agent=git/2.43.0`.

**Key interfaces:**
- `receivePackCapabilitiesOf`, `RECEIVE_PACK_CAPABILITIES`, `v0ObjectFormatCapabilities` (receive-pack callers), and the push-cert / session-id insertion on every serving path (duplex FSM, HTTP, local transport). A function like `uploadPackV0Capabilities` for receive-pack would fit.
- Progress: `writePack`'s existing `ProgressMonitor` phases (`Counting`/`Compressing`/`Writing objects`, as repack reports them) and `listObjects` enumeration, rendered as progress.c lines into band 2 by `send-pack-stream.ts` and the v2 fetch answer. This replaces `Sending objects`.
- Our clients must keep parsing both advertisements: `agent=`/`object-format=sha1` from our own servers.

**Acceptance criteria:**
- [ ] Twin: receive-pack's advertisement (first pkt-line, `agent=` value normalised) from ours equals native `git receive-pack` for SHA-1 and SHA-256, with and without `receive.advertiseAtomic=false`, `receive.advertisePushOptions`, `receive.certNonceSeed` (nonce normalised) and `transfer.advertiseSID`, over the duplex, HTTP and local paths.
- [ ] Native `git push` (2.43 and 2.5x) to ours still succeeds, and the existing push twins pass.
- [ ] Twin: v0 and v2 band-2 text of a fetch from a loose-object-only repository (`pack.threads=1`) equals native upload-pack's. Compare the `done` lines and the `Total` line per version; intermediate `\r` updates only where deterministic.
- [ ] `no-progress` sends no band-2 text, in both versions.
- [ ] Whole test suite passes.

**Out of scope:**
- Client-side `remote:` rendering (#761).
- Matching git's pack reuse counts on packed sources.
- Timer-driven progress updates.

---

## statewalker/webrun-vcs#743

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** When a files-store batch updates through a symbolic ref and git refuses at the symref's own lock, the reference-transaction hook's `aborted` lines (deletions queued in the nested packed transaction) do not match git's.

**Current behavior:**
`refusalPoints` (vcs-store-files `refs/files-ref-batch.ts`) handles a dereferencing command (`targets[i] !== c.name`) by placing any refusal at the referent's appended slot (`slots`), then `continue`s. Every `early()` check on the symref's own name is skipped: a held `<sym>.lock` (`locked`), a loose ref at an ancestor of the symref's name, and a D/F conflict on the symref's path. So:
1. A held `refs/heads/sym.lock` is reported after every command. All the batch's deletions are queued, and so is every deletion that `split_symref_update` appended before that slot.
2. Name conflicts on the symref itself are never placed at its own index.

Confirmed by reading the code. Ours was not run, because the read-only checkout has no `node_modules`. Whether a real held symref lock reaches `refusalPoints` today (through `planRefBatch`'s `locked`) or only the multi-ref lock path is for the session to find out. The fix must cover whichever path reports it.

**Desired behavior:**
git's `files_transaction_prepare` → `lock_ref_for_update` locks `update->refname` with `lock_raw_ref` at the update's own index, before reading it and calling `split_symref_update` (refs/files-backend.c). So a refusal on the symref's own lock or name happens at index `i`: only the deletions of commands before `i` are in the nested packed transaction, and no referent is appended yet. A refusal on the referent's lock happens at the appended slot, after every command.

Verified with native git 2.43. Packed `a`, `z`, `main`, and `refs/heads/sym -> refs/heads/main`. Run `update-ref --stdin` with `delete a`, `update sym <id>`, `delete z`, and a hook logging stdin:
- `refs/heads/sym.lock` held: `aborted` lists only `refs/heads/a`.
- `refs/heads/main.lock` held: `aborted` lists `refs/heads/a` and `refs/heads/z`.

The files backend's locking order is the same in 2.5x; expect the same, but the twin decides.

**Key interfaces:**
- `refusalPoints`, `deletedBefore` and the refused-batch hook path (`files-ref-batch.ts`).
- `planRefBatch` rejections (`RefRejection.reason`: `locked`, `df-conflict`, `mismatch`).
- `RefTransactionHook` `aborted` with `{ packed: true }`.

**Acceptance criteria:**
- [ ] Native twins in `tests/refused-batch-hook-native.test.ts`, run against 2.43 and 2.5x: (a) the held `<sym>.lock` case above, and (b) the held referent lock case, both with deletions before and after the symref update. Hook logs, exit status and stderr (path-normalised) equal native's.
- [ ] Native twin: a name conflict on the symref's own path (a loose ref at an ancestor of its name, or a D/F conflict), if native git can be made to reach it. If it cannot, document in the test why item 2 cannot occur.
- [ ] Existing refused-batch and JGit ref twins (`jgit-batch-ref-update-native`, `jgit-ref-directory-native`) still pass.
- [ ] Whole test suite passes.

**Out of scope:**
- The reftable store (other locking).
- Refusals that `planRefBatch` does not report before the hook runs, except where the twin shows ours diverges.

---

## statewalker/webrun-vcs#720

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `git remote set-head` ignores remotes defined only by `.git/remotes/<name>` or `.git/branches/<name>`. With `-a` it fails where git succeeds, and under 2.5x it never prints git's deprecation warning.

**Current behavior:**
`RemoteSetHeadCommand` (vcs-commands `remote-command.ts`) never calls `loadLegacyRemote`. Its `remoteHeads` reads `RemoteConfigStore.urlFor(remote)`, which finds nothing for a file-only remote, so it throws `InvalidRemoteError`. The explicit-branch and `-d` forms also never read the file, so 2.5x's warning is missing there too. Confirmed by reading the code. Native 2.43 sets `a/HEAD` from a `remotes/a` file with `-a` (exit 0, `a/HEAD set to master`).

**Desired behavior:**
- `set_head` (builtin/remote.c) with `-a` calls `get_remote_ref_states(..., GET_HEAD_NAMES)` → `remote_get(name)`. That reads the legacy file (remote.c `read_remotes_file`/`read_branches_file`, the same `loadLegacyRemote` port), and the remote's URL is used for the transport.
- git 2.5x (current master) also calls `remote = remote_get(argv[0])` unconditionally at the start of `set_head`. So every mode (`-a`, an explicit branch, `-d`) prints `warn_about_deprecated_remote_type`'s warning once for a file-only remote, before anything else. The issue verified this for `-a` with 2.52.
- git 2.43 prints no warning in any mode, and in the explicit and `-d` modes reads no remote at all.
- With the legacy switch on (`breakingChanges`, git 3.0) the files are never read: `-a` fails as for an unknown remote.

**Key interfaces:**
- `RemoteSetHeadCommand.call`, `remoteHeads`, `getWarnings()` (`remote-command.ts`).
- `TransportCommand.loadLegacyRemote` (`legacy-remotes.ts`). `RemoteShowCommand`'s `loadLegacyRemotes` shows the pattern.
- `RemoteConfigStore.urlFor`.

**Acceptance criteria:**
- [ ] Native twin in `tests/legacy-remotes-native.test.ts`: `remote set-head <name> -a` for a `remotes/<name>` remote and for a `branches/<name>` remote. Ref result, stdout, stderr and the exit status equal native's on 2.43 and 2.5x.
- [ ] Native twin: `remote set-head <name> <branch>` and `remote set-head -d <name>` for a file-only remote print the warning under 2.5x and nothing under 2.43.
- [ ] The warning is first in `getWarnings()`, before any transport warnings, and is printed once.
- [ ] Under `breakingChanges` (the `$GIT3` twin, if the file has one), the file is not read.
- [ ] Whole test suite passes.

**Out of scope:**
- Other remote subcommands (`show`, `prune`, `update` already load legacy remotes).
- `followRemoteHEAD` handling.

---

## statewalker/webrun-vcs#760

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** The `# Conflicts:` block written to MERGE_MSG has no scissors block before it when the cleanup mode is `scissors`, in rebase picks, cherry-pick/revert and `git merge`.

**Current behavior:**
`conflictsComment(paths, unclean, comment)` (vcs-commands `merge-support.ts`) always returns `\n<c> Conflicts:\n<c>\t<path>\n...`. Its three callers never pass a cleanup mode: the rebase pick's conflict path (`rebase-command.ts`, `commentPrefixOf(...)`), `sequencer-pick.ts` (cherry-pick/revert; it also passes no comment string, so `core.commentChar` is ignored there), and `MergeCommand`'s two conflict paths (`merge-command.ts`, `state.write("MERGE_MSG", conflictsComment(...))`). Under `commit.cleanup=scissors` the list therefore sits above the cut line, and `--continue` / `git commit` keep it in the message.

Verified with native 2.43 (`-c commit.cleanup=scissors`, a conflicting `cherry-pick`, `merge` and `rebase`): every MERGE_MSG ends
```
<message>
(blank line)
# ------------------------ >8 ------------------------
# Do not modify or remove the line above.
# Everything below it will be ignored.
#
# Conflicts:
#	f
```

**Desired behavior:**
git's `append_conflicts_hint(istate, msgbuf, cleanup_mode)` (sequencer.c, identical in 2.43 and 2.5x): under `COMMIT_MSG_CLEANUP_SCISSORS` it first appends `\n`, `wt_status_append_cut_line` (the cut line and its two lines, all with `comment_line_str`) and the bare comment string, then the usual `\n<c> Conflicts:` list. Callers pass:
- sequencer (cherry-pick, revert, rebase picks via `do_recursive_merge`): `opts->default_msg_cleanup`, which is `--cleanup=<mode>` (cherry-pick/revert) else `commit.cleanup` (`git_sequencer_config`);
- `git merge`'s `suggest_conflicts`: `get_cleanup_mode(cleanup_arg, 1)` (the editor variant: `merge --cleanup=<mode>`, else `commit.cleanup`; only `scissors` adds the block).
Under 2.5x `rebase-merge/message` carries the same block (2.43's holds only the message, as today).

**Key interfaces:**
- `conflictsComment` (merge-support.ts): take the cleanup mode (or a `scissors` flag); reuse `cutLine(comment)` (status-command.ts, git's wt_status_append_cut_line; `merge-command.ts` builds another copy for its template) rather than a third copy.
- `MergeCommand.cleanupMode` / `commit.cleanup`; `RebaseCommand` and `sequencer-pick.ts` cleanup options (`--cleanup` of cherry-pick/revert).
- `sequencer-pick.ts`'s call should also pass the comment string (`core.commentChar`/`commentString`), as the other two callers do.

**Acceptance criteria:**
- [ ] Native twin: a conflicting `cherry-pick`, `revert`, `rebase` (merge backend) and `merge` under `commit.cleanup=scissors` leave MERGE_MSG (and `rebase-merge/message` where 2.5x writes it) byte-equal to native 2.43 and 2.5x.
- [ ] Same with `cherry-pick --cleanup=scissors` and `merge --cleanup=scissors` and no config.
- [ ] Same with `core.commentChar=';'` (cut line and list use it), including cherry-pick.
- [ ] `--continue` / `git commit` after resolving produce the same commit message as native (the list dropped below the cut line).
- [ ] Without scissors the MERGE_MSG bytes are unchanged.
- [ ] Whole test suite passes.

**Out of scope:**
- Other strategies' MERGE_MSG (git adds no hint for them).

---

## statewalker/webrun-vcs#756

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** The fatal line for a corrupt bare index names the index path differently from git when the index was located through `GIT_INDEX_FILE`, `GIT_DIR` or discovery from a subdirectory.

**Current behavior:**
`indexDisplayPath(admin)` (vcs-commands `worktree-support.ts`, used by `readStaging`/`unreadableIndexGuard` to build `IndexUnreadableError`) prints `./index` whenever the staging's FilesApi location is `<git dir>/index`, else the absolute FilesApi location. Exit status already matches; only stderr differs. Verified against native 2.43 (`ls-files` in a bare repository whose `index` and `my.index` are `garbage`):

| Setup | native 2.43 | ours (per the issue) |
|---|---|---|
| at the bare dir | `./index` | `./index` |
| `GIT_INDEX_FILE=my.index` | `my.index` | absolute FilesApi path |
| `GIT_INDEX_FILE=./my.index` | `./my.index` | absolute FilesApi path |
| discovered from `sub/` (or `git -C sub`) | `/abs/bare.git/index` | `./index` |
| `GIT_DIR=$abs` | `/abs/bare.git/index` | `./index` |
| `GIT_DIR=..` from `sub/` | `../index` | `./index` |

**Desired behavior:**
git prints `repo->index_file` as setup built it (`do_read_index` → `die("%s: index file smaller than expected", path)` etc., with `path` = `repo_get_index_file()`): `$GIT_INDEX_FILE` verbatim when set, else `repo_set_gitdir`'s git directory string plus `/index` (`.` for a bare repository found at the cwd, hence `./index`; the absolute path after discovery climbed or for an absolute `GIT_DIR`; `GIT_DIR` as given otherwise). Same in 2.43 and 2.5x (the message text is shared with #668's twins).

**Key interfaces:**
- `setupGitDirectory` / `openRepositoryFromEnvironment` (vcs-store-files `safety/discover-repository.ts`): carry the index path *as setup spelled it* (and the git directory string) alongside the resolved FilesApi location.
- The bare admin's staging (`WorktreeAdmin`, vcs-store-files `git-linked-worktrees.ts`) / `indexLocation()`: expose that display path; `indexDisplayPath` prints it, falling back to today's rule only when no setup spelling is known.
- `IndexCorruptError.linesAt(path)`.

**Acceptance criteria:**
- [ ] Twins in `tests/bare-index-file-native.test.ts` for each row of the table (`ls-files` on a corrupt bare index): stderr and exit code equal native.
- [ ] Also a twin for `GIT_INDEX_FILE=my.index` run from `sub/` of the bare repository (native decides which file is read and what is printed).
- [ ] The existing bare-index twins keep passing (`./index` at the bare directory).
- [ ] Whole test suite passes.

**Out of scope:**
- Non-bare worktrees' index messages (unless the same plumbing fixes them for free; check one twin).
- Which commands refuse a corrupt bare index (#668).

---

## statewalker/webrun-vcs#741

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** fast-import's failed writes to the frontend, and `--export-pack-edges` paths git cannot open, do not end as native git does.

**Current behavior:**
1. `FastImportCommand.catBlobWrite` (vcs-commands `fast-export/fast-import-command.ts`) and the stdout path (`PlumbingCommand.write`, used for `progress` lines and answers without `--cat-blob-fd`) let a rejecting `WritableStream`'s reason escape: it is not a `FastImportDeath`, so `call()` rethrows it raw (`callOutput()` rejects), no marks are dumped and no ref moves; objects already stored stay.
2. `openPackEdges` returns silently without `setMarksFiles` (git always opens the file), creates the file's leading directories through `FastMarksFiles.write` (git dies on a missing directory), and lets the raw FilesApi error escape when the path is a directory.
3. `catBlobWrite` joins header, blob and `\n` into one new array, so a large blob is held twice.

**Desired behavior:**
1. Oracle (native 2.43, a frontend that reads one `cat-blob` answer from `--cat-blob-fd`, closes its end, then sends more commands, with `--export-marks`): git is **killed by SIGPIPE** (signal 13, exit 141 from a shell), prints nothing, writes no marks file and no crash report, moves no ref, and the objects of its open pack are lost (`objects/pack/tmp_pack_*` left behind). This is the same whether the parent ignores SIGPIPE or not: git's `common_init` → `restore_sigpipe_to_default()` (common-init.c; common-main.c in 2.43) resets it to `SIG_DFL` at startup, and fast-import never ignores it, so `cat_blob_write`'s `die_errno("write to frontend failed")` is reachable only for other errors (e.g. `--cat-blob-fd=9` not open: `fatal: Write to frontend failed: Bad file descriptor` in 2.43, lowercase `write` in 2.5x, crash report, marks dumped, exit 128 via `die_nicely`). A rejected stream write is the closed-pipe case, so map it to the repository's existing SIGPIPE convention (as `RemoteArchiveCommand`/`requestRemoteArchive`, statewalker/webrun-vcs#516): exit status 141, empty stderr, no marks dumped, no ref or tag updated, nothing further read from the input. The same for a rejected stdout write.
2. `option_export_pack_edges` → `xfopen(fn, "a")`: a path that cannot be opened dies through `die_nicely` (marks dumped, exit 128) with `fatal: could not open '<path>' for writing: <strerror>` (verified 2.43, same text in master's wrapper.c): `Is a directory`, `No such file or directory` (no leading directories created). Without `setMarksFiles` refuse as `marksFilesOrDie` does for the marks options.
3. No observable difference: chunk boundaries of a byte stream are not part of git's contract (a pipe splits `writev` anyway). Write the three parts as separate chunks.

**Key interfaces:**
- `FastImportCommand.catBlobWrite`, `call()` (the death handling around `FastImportDeath`, `dumpMarks`, `dumpBranches`/`dumpTags`), `openPackEdges`, `marksFilesOrDie`, `FastMarksFiles`.
- `PlumbingCommand.write` / `writableSink` for the output stream.
- The 141 convention in `archive/remote-archive-command.ts` and vcs-transport `operations/upload-archive.ts`.

**Acceptance criteria:**
- [ ] A frontend that cancels its `--cat-blob-fd` reader after one answer: `call()` returns 141 with empty stderr, no marks file written, refs unchanged (native twin: the same scenario through a pipe; compare exit status/signal, stderr, marks file presence, refs).
- [ ] The same with the output stream cancelled after a `progress` line.
- [ ] `--export-pack-edges=<dir>` and `=<missing>/x` (argv and `option git`): stderr (crash-report line stripped, as the existing twins do), exit 128 and marks file equal native.
- [ ] `--export-pack-edges` without `setMarksFiles` refuses like `--export-marks`.
- [ ] A large `cat-blob` answer arrives byte-identical when written in three chunks.
- [ ] Whole test suite passes.

**Out of scope:**
- Losing the open pack's objects on SIGPIPE (ours stores objects directly, so they survive: harmless, unreachable until gc).
- Crash reports (not supported).

---

## statewalker/webrun-vcs#753

> *This was generated by AI during triage.*

HUMAN: git-merge-resolve hands each `-X <opt>` to `git read-tree` as `--<opt>`, so the outcome is read-tree's option parser: unknown names die with `error: unknown option` plus read-tree's whole usage text (which differs between 2.43 and 2.5x), while names read-tree knows or abbreviates are applied (`-X aggressive`, `-X v` → `--verbose`, `-X ag` merge normally; `-X trivial` refuses as `--trivial`; `-X empty` dies `fatal: passing trees as arguments contradicts --empty`). Should ours (a) print read-tree's usage text per version, or follow the repository's plumbing convention (git's `error:` line only, twins compare stderr with the usage block removed), and (b) port read-tree's option table with parse-options' abbreviation/negation rules, or only refuse every `-X` under `-s resolve` as an unknown option? Recommended: (a) the convention, no usage text, since usage texts are not ported anywhere else and change per version; (b) port the small option table (it decides real outcomes, e.g. `-X aggressive` succeeding), refusing everything else with `error: unknown option \`<opt>'`.

## Agent Brief

**Category:** bug
**Summary:** `git merge -s resolve -X <opt>` ignores `-X` and merges; git's git-merge-resolve passes `--<opt>` to `read-tree -u -m --aggressive`, which refuses it (exit 2, `Merge with strategy resolve failed.`).

**Current behavior:**
`MergeCommand.doResolve` (vcs-commands `merge-command.ts`) runs the trivial in-index merge, then `doOctopus(..., { resolve: true })` → `octopusMerge` and `switchTrees`; `this.strategyOptions` are never consulted on this path, so the merge proceeds through git-merge-one-file and ends `CONFLICTING` (exit 1) or merged. Twin `JGit MergeCommandTest#testContentMergeXtheirs: "-s resolve -X theirs"` (`merge-command-jgit-native.test.ts`) is skipped with this issue.

**Desired behavior:**
builtin/merge.c `try_merge_command` appends `--<xopt>` for each `-X` before `--`; git-merge-resolve.sh takes every argument before `--` as a merge base, so (in this order) after its `diff-index --cached` check (`Error: Your local changes...`, exit 2), the two-remotes check and the baseless check (a `-X` makes `bases` non-empty, so a baseless merge with `-X` now reaches read-tree), `git update-index -q --refresh`, then `git read-tree -u -m --aggressive --<opt>... <base> HEAD <remote>`: read-tree's parse-options decides. Verified with native 2.43 (the issue reports 2.55 the same):
- `-X theirs`: stdout `Trying really trivial in-index merge...`, `Nope.`; stderr `error: Merge requires file-level merging`, ``error: unknown option `theirs'``, read-tree's usage, `Merge with strategy resolve failed.`; exit 2; no MERGE_* files, index and worktree as before (merge's `restore_state`).
- `-X trivial`: a second `error: Merge requires file-level merging`, then the failure line, exit 2.
- `-X empty`: `fatal: passing trees as arguments contradicts --empty`, exit 2.
- `-X aggressive`, `-X ag`, `-X v` (abbreviations of read-tree options): the merge goes on as without `-X` (`-X v` adds read-tree's verbose output, if any).
- The trivial in-index merge (`Wonderful.`) happens before the strategy, so `-X` never matters there.
- `-s octopus -X <opt>` is unaffected (git-merge-octopus collects the bases but never uses them; checked: it merges) and `-s ours` ignores its arguments.

**Key interfaces:**
- `MergeCommand.doResolve`, `doOctopus`, `octopusMerge(..., { resolve })` (`octopus-merge.ts`): apply the `-X` list where git-merge-resolve calls read-tree.
- `ReadTreeCommand` (no argv parser today): a small parse-options table for read-tree's long options (abbreviations, `--no-` negation, ambiguity), shared rather than ad hoc.
- `restoreStateQuirk` for the state left after exit 2.

**Acceptance criteria:**
- [ ] Unskip `testContentMergeXtheirs` (`-s resolve -X theirs`): exit code, stdout, stderr (per the decision on usage text), index, worktree and MERGE_* equal native 2.43 and 2.5x.
- [ ] Twins for `-X trivial`, `-X empty`, `-X aggressive` (merges) and a baseless `-s resolve -X theirs --allow-unrelated-histories` (native decides; expected: read-tree's refusal instead of the silent exit 2).
- [ ] `-s octopus -X theirs` keeps merging as native does.
- [ ] Whole test suite passes.

**Out of scope:**
- `-X` handling of `ort`/`recursive` (already merge-ort's `parse_merge_opt`).

---

## statewalker/webrun-vcs#754

> *This was generated by AI during triage.*

HUMAN: In this scenario native git (2.43 verified; the issue reports 2.55 alike) leaves an index it cannot use itself: `c` at stage 0 beside `c/c/c` at stage 3, and `d` *and* `d/d/d` both at stage 0 (git-merge-one-file's `update-index --add --cacheinfo d` passes `has_file_name` because `d/d/d` is still stage 2 then, and the later `update-index --add --cacheinfo d/d/d` slips past `has_dir_name`), and `checkout-index -f -- d` replaces the directory `d/` with the file. `git write-tree` then dies `You have both d and d/d/d`. Should ours reproduce that index byte for byte, or diverge by refusing `d/d/d` as git refuses `c/c/c`? Recommended: reproduce it (stdout, stderr, exit 1, MERGE_*, worktree and `ls-files -s` equal native), porting read-cache.c's `has_dir_name` fast path in `UpdateIndexCommand` if that is what lets it through; our `writeTree` then refuses the commit just as git does, so nothing invalid is ever stored. If the human prefers not to keep a D/F-clashing index, document the divergence in the twin.

## Agent Brief

**Category:** bug
**Summary:** `git merge -s resolve` where one side adds a file and the other a directory of the same name refuses as an untracked-file overwrite and restores; git's aggressive read-tree succeeds and git-merge-one-file fails per path, ending in a conflict (exit 1).

**Current behavior:**
`MergeCommand.doResolve` → `doOctopus` → `octopusMerge(..., { resolve: true })` (in-memory merge-one-file plan, `planOneFile`) → `switchTrees(...)`, which refuses `error: Untracked working tree file 'c' would be overwritten by merge.` and the merge ends `Merge with strategy resolve failed.`, restored. Twin `JGit MergeCommandTest#testMergeConflictFileFolder` (`merge-command-jgit-native.test.ts`) is skipped with this issue.

**Desired behavior:**
git-merge-resolve.sh: `read-tree -u -m --aggressive <base> HEAD <remote>` (unpack-trees' `threeway_merge`: here it writes nothing new to the worktree, leaving `c` stage 2, `c/c/c` stage 3, `d` stage 3, `d/d/d` stage 2 or merged), `write-tree` fails silently, then `git merge-index -o git-merge-one-file -a`, which runs git-merge-one-file per unmerged path in index order and goes on after a failure (`-o`). Native 2.43 output for the JGit setup (base: `a`; master adds file `c` and `d/d/d`; side adds `c/c/c` and file `d`):
- stdout: `Trying really trivial in-index merge...`, `Nope.`, `Trying simple merge.`, `Simple merge failed, trying Automatic merge.`, `Adding c/c/c`, `Adding d`, `Automatic merge failed; fix conflicts and then commit the result.`
- stderr: `error: Merge requires file-level merging`, `error: 'c/c/c' appears as both a file and as a directory`, `error: c/c/c: cannot add to the index - missing --add option?`, `fatal: git update-index: --cacheinfo cannot add c/c/c`, `fatal: merge program failed`
- exit 1; MERGE_HEAD/MERGE_MODE/MERGE_MSG written; `ls-files -s`: `a` 0, `c` 0, `c/c/c` 3, `d` 0, `d/d/d` 0; worktree: files `c` and `d` (the directory `d/` gone).

**Key interfaces:**
- `octopusMerge` (`octopus-merge.ts`) and the `switchTrees` call in `MergeCommand.doOctopus`: split git-merge-resolve's two phases (aggressive read-tree with its own checks, then merge-index over the resulting index), rather than planning the whole result in memory and switching to it.
- `MergeIndexCommand` / `MergeOneFileCommand` (`merge-index-command.ts`, `merge-one-file.ts`; `planOneFile`) and the in-process `UpdateIndexCommand` (`add_index_entry`'s `has_file_name`/`has_dir_name`) and `CheckoutIndexCommand`, which already reproduce git's per-path lines.
- `ReadTreeCommand`'s three-way aggressive merge.

**Acceptance criteria:**
- [ ] Unskip `testMergeConflictFileFolder` with `-s resolve`: stdout, stderr, exit code, MERGE_*, `ls-files -s` (per the decision above) and the worktree equal native 2.43 and 2.5x.
- [ ] A twin of the mirror case (file/directory swapped between sides) and of a single D/F path, so the order of merge-index's per-path calls is exercised.
- [ ] Existing resolve and octopus twins keep passing (git-merge-octopus also runs `merge-index -o git-merge-one-file -a`; if the change reaches octopus, add a D/F octopus twin: native exits 2 with `Should not be doing an octopus.`, to be checked).
- [ ] Whole test suite passes.

**Out of scope:**
- `-X` under `-s resolve` (#753).
- merge-ort's D/F handling.

---

## statewalker/webrun-vcs#745

> *This was generated by AI during triage.*

HUMAN: Finding 2 is not a stray session in git's merge but git's child process: builtin/merge.c `save_state` (run before every real merge, after the trivial in-index and fast-forward cases) does `refresh_index` in the parent and then spawns `git stash create`, a separate process whose own index refresh starts its own long-running filter when it must clean a racily clean entry (in the twin `in.r`, rewritten by the fixture's `git stash`), and stops it when it exits. Its requests are only `clean` ones, which `logWithoutClean` hides, hence "START, init handshake complete, STOP" nested inside the parent's session (verified with native 2.43 and a logging filter: parent `START`, `clean in.r`, child `START`, `clean in.r`, `STOP`, then the parent's smudges and `STOP`). Should ours emulate git's child-process filter sessions (run the save_state step's refresh in its own filter-process scope, so a filter sees a second START/STOP exactly when git's child would clean something), or accept the divergence and keep comparing only smudge lines for merge? Recommended: accept and document it in the twin (it is visible only to a logging filter, depends on raciness, and emulating child processes' sessions would have to be done for every git child, e.g. pull's fetch and merge); split it out of this issue so finding 1 can proceed.

## Agent Brief

**Category:** bug
**Summary:** Files coming back into a sparse checkout are written (smudged) after the unpack's other files, where git's `check_updates` writes every updated entry in index order.

**Current behavior:**
Index-writing commands write their switched paths first (`switchTreesWith`, `resetMerge`/`resetKeep`, `restoreWorktreeHard`, read-tree, stash apply), then `SparseUnpack.finish` (vcs-commands `sparse-checkout-support.ts`) collects the skip-worktree entries now inside the patterns (`back`) and writes them through its own `planFlatRestore`. With a long-running filter the smudge order shows it: after `out/a.r` (skip-worktree) re-enters with `/*`, `git merge side` (side adds `s.r`) logs `smudge s.r` before `smudge out/a.r`; native logs `out/a.r` first. The twin "files coming back into a sparse checkout carry the unpack's metadata" (`tests/filter-process-native.test.ts`) works around it with a fixture whose added path (`aside.r`) sorts before `out/`.

**Desired behavior:**
unpack-trees.c: entries re-entering the checkout get `CE_UPDATE` in `mark_new_skip_worktree`/`apply_sparse_checkout` before `check_updates`, which then unlinks the `CE_WT_REMOVE` entries and writes every `CE_UPDATE` entry in one pass in index order (2.43 and 2.5x alike). Decide the re-entering entries (and their orphaned/untracked checks) before the command writes, and merge them into the command's single sorted write plan, keeping the checkout metadata they already carry.

**Key interfaces:**
- `SparseUnpack.start`/`writes`/`leaving`/`finish` (`sparse-checkout-support.ts`): a step that returns the re-entering entries before the writes.
- The write plans of `switchTreesWith`, `resetMerge`/`resetKeep`, `restoreWorktreeHard`, read-tree, stash apply (`planFlatRestore`/`writeTreeRestorePlan`).

**Acceptance criteria:**
- [ ] The sparse re-entry twin's fixture uses an added path sorting *after* `out/` (e.g. `s.r`) and the filter logs (without clean lines) equal native for `merge --ff-only`, `reset --hard`, read-tree, stash apply, checkout; for merge (merge-ort) at least the smudge lines in order.
- [ ] Orphaned files (a re-entering path with an untracked file in the way) still produce git's warnings and stay unwritten.
- [ ] Whole test suite passes.

**Out of scope:**
- Finding 2 (the empty filter session of `git merge`), per the decision above.

---

## statewalker/webrun-vcs#748

> *This was generated by AI during triage.*

HUMAN: In a partial clone, should `createTreeFilesApi`'s `lstat` keep fetching a blob it lacks so it can report `LinkStats.size`? Recommended answer: keep the fetch (option 4, already documented in the module docs) and close this issue. Reasons:
- Asking a promisor object's size fetches it in git too: `oid_object_info_extended` without `OBJECT_INFO_SKIP_FETCH_OBJECT`, as `git cat-file -s` on a missing blob does.
- No `src/` code calls `createTreeFilesApi` today, only the test suite, so nothing walks `listKinds` + `lstat`.
- Making `LinkStats.size` optional changes the vcs-utils contract for every FilesApi consumer, and many compare sizes against index stat data.
- A placeholder size would lie to those size-comparing consumers.

If a walking consumer appears (#277's composed views), add the batch prefetch below as an opt-in. The brief below is for that choice.

## Agent Brief

**Category:** enhancement
**Summary:** A walk over the tree FilesApi in a partial clone (`listKinds`, then `lstat` per entry) fetches each absent blob in its own round trip. Batch those fetches per directory.

**Current behavior:**
`createTreeFilesApi(...).lstat(path)` of a file whose blob the store lacks calls `requiredSize` → `sizeOf(id, true)` → `blobs.size(id)`. The lazy fetch then sends one promisor fetch per blob. `list` and `stats` leave `size` out and fetch nothing. A walk of N absent files therefore costs N fetches (`ObjectPromisor.fetchCount === N`).

**Desired behavior (only if the human picks batching):**
- The first `lstat` that needs an absent blob in a directory prefetches, in one `Blobs.prefetch` call, the absent blobs of every regular file and symlink entry of that directory, then answers from the store. This mirrors git's batched prefetches (check_updates, diffcore_std), not one fetch per object.
- A directory is prefetched at most once per view (pinned: its entries never change). `read`, `readlink`, `list` and `stats` keep their current fetch behaviour.
- Under `GIT_NO_LAZY_FETCH`, or with no promisor remote, `lstat` behaves as today: `EIO` for a blob it cannot get.
- Optional: a view option to turn the prefetch off, for callers that lstat one file in a large directory.

**Key interfaces:**
- `createTreeFilesApi` and its `lstat`, `requiredSize` and `sizeOf` (vcs-core `history/tree-files/tree-files-api.ts`).
- `Blobs.prefetch`, `Blobs.mayFetch`, `ObjectPromisor.prefetch`/`fetchCount`.
- `LinkStats` (vcs-utils `files/files-api.ts`), unchanged.

**Acceptance criteria:**
- [ ] Test: in a `blob:none` partial clone, a directory of N files whose blobs are absent. `listKinds` plus `lstat` of every entry makes exactly one promisor fetch (`fetchCount` 1), and every reported `size` equals native `git cat-file -s`.
- [ ] Test: `lstat` of a single file in a directory whose other entries are already present fetches only that blob.
- [ ] Test: `list` and `stats` still fetch nothing (`fetchCount` 0).
- [ ] `vcs-testing`'s `tree-files-api.suite.ts` still passes.
- [ ] Whole test suite passes.

**Out of scope:**
- Making `LinkStats.size` optional, or reporting placeholder sizes.
- Composed views (#277).
