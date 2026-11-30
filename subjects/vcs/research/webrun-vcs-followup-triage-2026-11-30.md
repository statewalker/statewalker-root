# webrun-vcs follow-up triage drafts (batch-7 follow-ups and older items, 2026-11-30)

Drafted for statewalker-root#456 after batch 7, checked against webrun-vcs `main` at ed18004. The human approved every recommendation ("go with the recommended options"). Each brief was posted as the `## Agent Brief` comment on its webrun-vcs issue and was worked in batch 8 (see the batch-8 handoff note). #276 and #563 carry the human's design decisions.

Checked against webrun-vcs `main` ed18004 (2026-11-30). Every claim was checked against the code; none is fixed on main. Drafts only: nothing was posted.

Verdicts: **22 ready** (`ready-for-agent`, each brief has acceptance criteria), **1 HUMAN** (#692), **0 CLOSE**.

| Issue | Category | Verdict | Reason |
|---|---|---|---|
| #653 | bug | ready | `repack -a` carries promisor packs only with a promisor remote (`promisorExclusions` gates on `partialClone`); git always runs `repack_promisor_objects` |
| #655 | bug | ready | backfill round haves: 2.43 `c5, c3`, 2.56 none, ours `c5`; 2.5x change to be bisected and cited |
| #657 | bug | ready | config save on multi-header lines: two byte differences against `git config -f` |
| #658 | bug | ready | `fetchHeadEntries` demotes non-commit merge refs even without FETCH_HEAD; changes 2.43's transaction order |
| #659 | enhancement | ready | tests for #652's untested `generated_pack_install` paths |
| #661 | bug | ready | `parseGitUlong` (vcs-utils) checks the unit before overflow; git's `strtoimax` ERANGE wins. Fix in the shared parser |
| #666 | bug | ready | commit's config deaths in fixed order, not config order; clean never reads `clean.requireForce` |
| #667 | bug | ready | write-tree checks every object; `update_one` skips valid cache-tree nodes and promisor skip-worktree entries |
| #668 | bug | ready | a bare repository's corrupt index reads as empty outside `readCurrentIndex`; fail closed at the staging |
| #672 | bug | ready | short terminated packed-refs line: our words instead of git's `unexpected line` death |
| #673 | bug | ready | midx bitmaps: base re-walk (perf), promisor commits selected, bad booleans ignored |
| #674 | bug | ready | `--max-pack-size` parts buffered whole; midx repack and loose-objects ignore `pack.packSizeLimit`; duck-typed `packOrderIds` |
| #675 | bug | ready | three want-ref request corners in `fetch-remote.ts` |
| #678 | bug | ready | checkout metadata missing for `--orphan <start>` and other unpack writers |
| #681 | bug | ready | refused batch's nested `aborted` list: deletion through a symref listed in place; git appends the referent |
| #682 | bug | ready | post-fetch auto-follow uses commit completeness; git uses presence, so tags of trees/blobs are never followed |
| #692 | enhancement | **HUMAN** | whether to reproduce native remote-ext's stray `Bad command` line |
| #694 | bug | ready | served push leaves a fetcher that would run the served repo's `credential.helper`; latent (prefetch never runs under `--auto`), fail closed |
| #697 | bug | ready | picks refuse malformed authors; git copies the raw line (sequencer, replay) or dies with its own words (am, date options) |
| #698 | enhancement | ready | `rev-list --objects --bisect*` refused; port bisect-then-traverse |
| #700 | enhancement | ready | upload-pack view's `compat` uses the store's fetcher (latent); item 2 (facade caches) out of scope without a benchmark |
| #703 | bug | ready | `remote set-head -a` ignores `remote.<n>.uploadpack` and warnings; remote show legacy-warning order |
| #704 | bug | ready | ext:: `GIT_DIR`/cwd for lazy fetch and literal setups; missing twins |

## #694 assessment (security)

- **Who controls it:** whoever can write the served repository's `.git/config` (its owner or tenant on a host serving other people's repositories). A pusher cannot change it through a push alone.
- **What would run:** that config's `credential.helper` (`!<shell>` is arbitrary code), on the server host, through the hook runner.
- **Is it reachable today?** No. The path the issue names (maintenance `prefetch`) never runs under `maintenance run --auto`. `autoCondition` returns `false` for prefetch, as git's prefetch task has no auto condition, and the other auto tasks read without lazy fetch.
- **What is real:** `GitCommand`'s constructor (`git-command.ts:384`) installs the configured-helper fetcher on the served store's promisor, and it stays installed after the push. Any later lazy read on that store, from a host caching the `OpenedRepository` or from future code, would run the served config's helper.
- **Severity:** low and latent, but a silent breach of the project's rule for served repositories, and cheap to close.
- **Fix:** fails closed. While `afterPush` runs, the store holds a fetcher that never runs a helper from the served config, and the previous fetcher is restored afterwards. Output stays identical to git's.
- **Order:** work it first. Policy puts it there, not urgency.

## Groups for child sessions (in order)

1. **Served repositories and promisor fetchers:** #694 → #700. Both touch the promisor fetcher on served stores (`local-transport.ts` `afterPushOf`, `promisor-remote.ts`, vcs-core `historyWithPromisorFetcher`).
2. **ext:: remotes:** #703 → #704 → #692 (only if the human picks reproduction; else a one-line CLAUDE.md note). All touch `remote-transport.ts` session options and `tests/ext-transport-native.test.ts`.
3. **Fetch tag following and want-ref negotiation:** #682 → #675 → #655 → #658. The first three are in `vcs-transport/src/fetch-client/fetch-remote.ts` (tag auto-follow, `mapTags`, backfill `runFetchPack`). #658 is the FETCH_HEAD/`writeFirst` side in `fetch-command.ts`. Twins go in `want-ref-order-native.test.ts` and `fetch-flags-native.test.ts`.
4. **Repack promisor packs and pack install:** #653 → #659. Both cover `repack.ts`/`cruft-pack.ts` promisor and `generated_pack_install` behaviour from #652. Write #659's tests on top of #653's change.
5. **Multi-pack-index, bitmaps and max-pack-size:** #673 → #674. Both touch `multi-pack-index.ts` (midx bitmap, midx repack), the vcs-core pack writers, and `repack-geometric.ts`.
6. **Config value deaths and placement:** #661 → #666 → #657. These cover git's numeric parsing (vcs-utils), config-order death passes (`listWithOrigin`), and `GitWorkingCopyConfig.save()` bytes.
7. **Corrupt or partial repository state:** #672 → #681 → #668 → #667. The ref store comes first: packed-refs `unexpected line`, then the refused batch's hook lines (`files-ref-batch.ts`). The index readers follow: the corrupt bare index fails closed, then write-tree's `update_one` checks.
8. **Rewriting and walking commits, checkout metadata:** #697 → #678 → #698. These are independent pieces of the sequencer, replay and checkout writers, and rev-list. They are loosely grouped and can be split if a session runs long.

## Duplicates and overlaps

- No duplicates.
- **#682 and #675 item 1:** both are tag auto-follow in `fetch-remote.ts`. #682 covers post-fetch presence vs completeness; #675 covers `mapTags` skipping already-wanted ids. Do them in one session.
- **#655 and #675:** both change want and have lines in tag and backfill rounds, and share the `want-ref-order-native.test.ts` twin harness.
- **#694, #700 and #704 item 1:** all are about which fetcher, credentials and `localRepository` a lazy fetch uses (`promisor-remote.ts`). #704 item 1 adds `localRepository` to the same `withRemoteUploadPack` call #694 restricts.
- **#703, #704 and #692:** all concern ext:: transport options. #703 is the `uploadpack` warning that CLAUDE.md attributes to #639.
- **#653 and #659:** both are #652 follow-ups in repack. #659's cruft `.promisor` test meets #653's new promisor pack path.
- **#673 item 3, #661 and #666:** all concern bad config values that git dies on. #673's bitmap booleans can reuse #666's config-order pass if it lands first.
- **#673 item 2 and #653:** both decide promisor objects by "has a promisor remote" vs "promisor packs exist". Keep `promisorExclusions` semantics consistent.
- **#674 item 2 and #673:** both touch `multiPackIndexRepack` and maintenance tasks.
- **#668:** the `merge-index` raw `Error` aside folds into the staging-level fix.

## Notes for briefs that disagree with their issue

- **#692:** the issue's suggested fix (run the host's command again and close its stdin) is not what git does. remote-ext never starts the command without `connect`, and the line comes from git's helper itself.
- **#694:** the issue's concrete path (prefetch under autogc) is unreachable, as git's is. The brief targets the lingering fetcher instead.
- **#700:** item 2 has no measurement and is left out of scope per CLAUDE.md's benchmark rules.
- **#661:** the bug is in the shared vcs-utils `parseGitUlong`, not only in `index-host.ts`. Other ulong settings show the same wording.

---

## statewalker/webrun-vcs#276

> *This was generated by AI during triage.*

**Decision (human, 2026-11-30):** the recommended options from the triage comment above:
1. **Scope:** read-only now. The copy-on-write overlay (`snapshot()`, `commit()`) is a separate ticket after statewalker/statewalker-root#413.
2. **Gitlinks:** an empty directory whose `lstat` mode is 160000.
3. **Times:** `lastModified` is the committer time when the view is built from a commit or tag, otherwise undefined.
4. **Home package:** vcs-core, taking an object id or a full ref name.
5. **Views are pinned:** a ref is resolved once, when the view is created.

## Agent Brief

**Category:** enhancement
**Summary:** A read-only `PosixFilesApi` over a git tree, pinned at creation, in vcs-core.

**Current behavior:**
Nothing on `main` is a tree-backed FilesApi. The building blocks exist: `Trees`, `Blobs` (`open`, `load`, `size`, `mayFetch`), `decodeGitPath`.

**Desired behavior:**
- A constructor takes a history (object store plus refs) and a tree source: a tree id, commit id, annotated-tag id or full ref name. It resolves the source once (pinned) and returns a `PosixFilesApi`.
- A blob or missing object is refused with a typed error. Every write method (`write`, `mkdir`, `remove`, `move`, `copy`, `symlink`, `chmod`) is refused with a typed read-only error, and nothing is written to the store.
- `list` (flat and recursive), `stats`, `exists`, `read` (with `start`/`length`), `lstat`, `readlink`, `listKinds`. Symlinks (120000) report kind `symlink`, their target being the blob's bytes; modes come from the entry (100644, 100755); a gitlink is an empty directory whose `lstat` mode is 160000; names that are not UTF-8 come through `decodeGitPath`'s escapes.
- A subtree is read only when a path reaches it; blob content streams; in a partial clone an absent blob is fetched through the store's lazy fetch, only when read.
- `lastModified` is the commit's committer time when built from a commit or tag, otherwise undefined.
- SHA-1 and SHA-256 stores both work. The code is portable (no `node:*`).

**Key interfaces:**
- `FilesApi`/`PosixFilesApi`, `FileStats`, `LinkStats`, `DirectoryEntry` (vcs-utils), unchanged.
- `Trees`, `Blobs` and the ref store as inputs.
- New: a factory (e.g. `createTreeFilesApi(history, { tree })`) and two typed errors (bad source, read-only).

**Acceptance criteria:**
- [ ] For a fixture built by native git (nested dirs, an executable file, a symlink, a gitlink, a non-UTF-8 name, an empty file, a blob above 1 MiB), recursive `list` plus `lstat` give exactly the paths, kinds, sizes and modes of native `git ls-tree -r -l -z <rev>`; `read` gives `git cat-file blob <rev>:<path>` bytes; `readlink` gives the link target byte for byte.
- [ ] A ranged `read` of a large packed blob returns exactly those bytes, stops inflating at the range's end, and reads no sibling subtree (checked with an object-read-counting store wrapper).
- [ ] Each write method rejects with the read-only error, and the store's object count is unchanged.
- [ ] A tree id, a commit id, an annotated tag and a ref name give the same view; a blob id and a missing id reject with the typed error.
- [ ] The suite passes on the files, memory, KV and SQL stores and on a SHA-256 repository built by native git.
- [ ] In a `--filter=blob:none` clone, listing fetches nothing and reading one file fetches only that blob.
- [ ] A README section with the issue's example.

**Out of scope:**
- The copy-on-write overlay, `snapshot()` and `commit()` (separate ticket).
- Live views following a ref.
- Composite views (#277).

---

## statewalker/webrun-vcs#563

> *This was generated by AI during triage.*

**Decision (human, 2026-11-30):** the recommended options:
- **`--cat-blob-fd`, option (a):** a second output stream.
- **Pack output, option (b):** keep loose objects; accept the pack options and document them as accepted and ignored.

## Agent Brief

**Category:** enhancement
**Summary:** fast-import's `--cat-blob-fd` as a second output stream. The pack options (`--max-pack-size`, `--depth`, `--big-file-threshold`) are accepted and documented as ignored.

**Current behavior:**
- `FastImportCommand` (vcs-commands `commands/fast-export/fast-import-command.ts`) writes the answers to `cat-blob`, `ls` and `get-mark` to its one output stream.
- It ignores the pack options.
- It has no `export-pack-edges`.

**Desired behavior:**
- **`--cat-blob-fd`:** a new setter (e.g. `setCatBlobOutput(WritableStream)`, mapped from `--cat-blob-fd=<n>` in the argv helpers) receives exactly the bytes git writes to that descriptor: `cat-blob`, `ls` and `get-mark` answers. With it set, nothing of those answers reaches the main output, matching git (fast-import.c `cat_blob_fd`, default stdout).
- **Backpressure:** a frontend that reads the answers before writing more input keeps working. The stream is awaited per answer.
- **Pack options:** they are parsed, as today, and documented in the command's JSDoc and the CLAUDE.md fast-import bullet as accepted and ignored: objects are written loose through the store.
- **`export-pack-edges`:** accepted as an option. Its file stays empty, since no packs are written; document it.
- **Portability:** web streams only, no file descriptors.

**Key interfaces:**
- `FastImportCommand` (`setInput`/`setOutput`), the argv mapping used by the twins (`tests/fast-export-import-native.test.ts`).

**Acceptance criteria:**
- [ ] Native twins port t9300's `cat-blob`/`ls`/`get-mark` tests that use `--cat-blob-fd=3`. The answer stream equals native's fd 3 byte for byte, and the main output equals native stdout. Against 2.43 and 2.5x; t9300 titles are cited as CLAUDE.md asks.
- [ ] A frontend twin writes a `cat-blob` command, waits for its answer on the answer stream, then continues. It must not deadlock.
- [ ] With `--max-pack-size`/`--depth`/`--big-file-threshold`/`export-pack-edges` given, the imported object set and refs equal native git's; packs are not compared. The documentation states that these options are ignored.
- [ ] Whole vcs-commands suite passes.

**Out of scope:**
- Writing packs (decision (b)).
- `--stats` and crash reports (wontfix on #427).

---

## statewalker/webrun-vcs#653

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `repack -a` ignores promisor packs unless the repository has a promisor remote; git always repacks them into a new promisor pack.

**Current behavior:**
`repack` (`packages/vcs-store-files/src/repack.ts` ~line 619) builds its promisor list only from `promisorExclusions` (`promisor-objects.ts:36`), which returns `undefined` unless `readRepositoryFormat(...).partialClone` is set. In a repository with a `.promisor` pack and no promisor remote, ours writes one ordinary pack and (since #652) drops the `.promisor`. Repro: three commits, `git repack -adq`, `touch` the pack's `.promisor`, repack again: native 2.43 and 2.56.1 end with one pack under a new name keeping a `.promisor`.

**Desired behavior:**
Follow git's `ALL_INTO_ONE` path: `repack_promisor_objects` (2.43 builtin/repack.c; 2.5x repack-promisor.c) always runs, writing every object of the existing promisor packs (`for_each_packed_object` with `FOR_EACH_OBJECT_PROMISOR_ONLY`) into a new promisor pack with an empty `.promisor`; the main pack-objects leaves those objects out (`--keep-pack=<new promisor pack>` when non-kept packs exist). `repo_has_promisor_remote` decides only `--exclude-promisor-objects` (the walk's exclusions and absent-object handling), not whether promisor packs are carried. Split the two concerns: "promisor pack objects" (always, from the pack set) vs `promisorExclusions` (only with a promisor remote).

**Key interfaces:**
- `repack` / `repackListed` (vcs-store-files `repack.ts`), `promisorExclusions`, the promisor-pack listing (`ObjectPromisor.promisorPackObjects` or a pack-set query that needs no promisor remote).
- `RepackResult.promisorPack`.

**Acceptance criteria:**
- [ ] Native twins in `packages/vcs-commands/tests/repack-native.test.ts` of the issue's sequence with `-ad`, `-a` (no `-d`) and `-ad --cruft`: pack set (by content, as `midxPacks` compares), `.promisor`/`.keep`/`.rev`/`.mtimes` file set equal native 2.43 and 2.5x.
- [ ] Partial-clone repack twins (`tests/partial-clone-lazy-native.test.ts`, gc twins) still pass.
- [ ] Whole test suite passes.

**Out of scope:**
- Geometric repack's promisor handling (already per version).

---

## statewalker/webrun-vcs#655

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** A tag backfill round's `have` lines differ from native git: 2.43 sends `have <c5>`, `have <c3>`, 2.56.1 none; ours `have <c5>` under both.

**Current behavior:**
`packages/vcs-transport/src/fetch-client/fetch-remote.ts`: the backfill's `runFetchPack(backfillWants, { wantRefs })` (~line 1153) rebuilds `knownCommon` (~line 667, deduplicated, from every complete remote ref) and the negotiator from scratch; with the issue's scenario (empty repository, v2, `uploadpack.allowRefInWant`, pack-objects hook dropping `--include-tag`, c1..c5, annotated `t1` on c4, remote branch `same` at c3) it sends `want-ref refs/tags/t1`, `have <c5>`, `done`. Objects and refs are already right. The twin `packages/vcs-commands/tests/want-ref-order-native.test.ts` ("a tag backfill seeks the tags by name") compares only the want lines of that round.

**Desired behavior:**
The backfill round's request equals native's per version. git runs the second fetch-pack in the same process (builtin/fetch.c `backfill_tags`), keeping the first round's object flags:
- 2.43: fetch-pack.c `mark_complete_and_common_ref` tells the default negotiator (negotiator/default.c `known_common` → `COMMON_REF`) each remote ref now complete; `get_rev` sends a `have` for each `COMMON_REF` commit (c5, then c3) before marking ancestors common. Ours drops c3.
- 2.5x: no haves. Find the change between 2.43 and 2.56.1 that stops them (bisect fetch-pack.c / builtin/fetch.c history; candidates are the flags kept across rounds and whether `known_common` tips are still sent) and port it under the non-2.43 compatibility.

**Key interfaces:**
- `runFetchPack` / `knownCommon` / `parsedCommits` in `fetchFromConnection`; `createNegotiator` (vcs-transport `negotiator.ts`); the fetch's compatibility.

**Acceptance criteria:**
- [ ] The twin compares the backfill round's whole request (wants, haves, `done`) with native 2.43 and with 2.5x (`GIT_TRACE_PACKET`), and passes for both.
- [ ] The git commit that changed the behaviour is cited in a code comment.
- [ ] `tests/fetch-negotiators-native.test.ts` still passes (skipping negotiator too, if its backfill differs, follow native).
- [ ] Whole test suite passes.

**Out of scope:**
- v0 stateful backfill (ours reports `tagsNotFollowed`); want-ref corners (#675).

---

## statewalker/webrun-vcs#657

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `GitWorkingCopyConfig.save()` on lines holding several headers: no split when the line's inline variable changed, and `unsetSection` of a line's first header keeps the line.

**Current behavior:** (`packages/vcs-store-files/src/workspace/working-copy/working-copy-config.files.ts`; not regressions of #654)
1. `[a] [b] z = 2\n`, then `set("a.x", "v")`, `set("b.z", "3")`, save: ours writes `[a] [b]\n\tz = 3\n[a]\n\tx = v\n` (`serializeGitConfig`, the `asRead` branch ~line 1579); git (`git config a.x v`, then `git config b.z 3`) writes `[a]\n\tx = v\n [b]\n\tz = 3\n`.
2. `[a][b]\n\tz = 1\n`, then `set("b.k", "1")`, `unsetSection("a")` (`unsetSection` ~line 1016 takes the `removedSections` path once keys are dirty): ours keeps `[b]\n\tz = 1\n\tk = 1\n`; git's `remove_section` matches `[a]` (the line's first header) and removes everything up to the next header line: an empty file.

**Desired behavior:**
Bytes equal native `git config -f` running the same sequence of commands (config.c `git_config_set_multivar_in_file_gently` and `git_config_copy_or_rename_section_in_file`), for 2.43 and 2.5x. A save stands for git's commands in order where CLAUDE.md "Config unsets and re-adds" does not already document a known difference.

**Key interfaces:**
- `GitWorkingCopyConfig` `set`/`unsetSection`/`save`, `serializeGitConfig`, `headerNames`, `priorSections`/`kept`.

**Acceptance criteria:**
- [ ] Two native twins (temp file, the steps run through `git config -f`, ours through the API then `save()`): output bytes equal for 2.43 and 2.5x, in the existing config-save twin file.
- [ ] Existing `tests/config-write-native.test.ts` and working-copy-config tests still pass.
- [ ] Whole test suite passes.

**Out of scope:**
- `ConfigCommand` (it writes through `config-file-edit.ts`, already byte-exact).

---

## statewalker/webrun-vcs#658

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** With `--no-write-fetch-head`, git keeps a non-commit merge ref in 2.43's first pass; ours demotes it, so 2.43's per-ref transaction order differs.

**Current behavior:**
`FetchCommand.fetchHeadEntries` (`packages/vcs-commands/src/commands/fetch-command.ts` ~line 2170) always demotes an entry that does not peel to a commit (`peelsToCommit`) to not-for-merge, and since #651 the `writeFirst` option (~line 1127) takes the merge entries from it to order 2.43's per-ref transactions. Under 2.43 compatibility, `fetch --no-write-fetch-head origin refs/tags/treetag:refs/tags/treetag main:refs/heads/x` (`treetag` names a tree) with a refusing reference-transaction hook: git refuses `refs/tags/treetag` first, ours `refs/heads/x` first.

**Desired behavior:**
As builtin/fetch.c `store_updated_refs` in 2.43: the demotion of a non-commit merge entry happens only while FETCH_HEAD is open (`if (fetch_head->fp)`), so with `--no-write-fetch-head` (and `--dry-run`, which also leaves FETCH_HEAD unopened in `open_fetch_head`: confirm with the twin) the entry stays in the first pass for `writeFirst`. FETCH_HEAD's written content is unchanged. 2.5x writes one transaction (no passes), so only its hook log needs to stay equal.

**Key interfaces:**
- `FetchCommand.fetchHeadEntries`, `peelsToCommit`, `writeFirst` (vcs-commands); `fetchFromConnection`'s `writeFirst` option (vcs-transport).

**Acceptance criteria:**
- [ ] Twin in `tests/fetch-flags-native.test.ts` of the issue's scenario with a refusing reference-transaction hook: hook log, refs left, stderr and exit code equal native 2.43 and 2.5x, with and without `--no-write-fetch-head`.
- [ ] Whole test suite passes.

**Out of scope:**
- FETCH_HEAD formatting.

---

## statewalker/webrun-vcs#659

> *This was generated by AI during triage.*

## Agent Brief

**Category:** enhancement
**Summary:** Pin every `generated_pack_install` path changed by #652 with a test that fails without its fix.

**Current behavior:**
`removeUnwrittenPackFiles` (`packages/vcs-store-files/src/pack/generated-pack-install.ts`) is called from `repack.ts:841`, `cruft-pack.ts:196` and `repack-geometric.ts:584`. Only "a cruft pack's stale .mtimes is unlinked" fails without #652. Unpinned: a cruft pack written under an existing name removing a stale `.promisor`/`.bitmap`; the geometric repack's call; the bitmap twin ("stale .bitmap ... stale .rev" passes on the old code since `installBitmap` already removed a stale `.bitmap`); #652's second commit (a same-named pack keeps its `.mtimes` when `installBitmap` throws).

**Desired behavior:**
Each path has a test that fails when its fix is reverted. git's rule (2.43 builtin/repack.c, 2.5x repack.c `generated_pack_install`): a pack written under an existing name loses the optional files it did not write (`.mtimes`, `.bitmap`, `.promisor`, `.rev`). Native twins where git can reach the state; unit tests (FilesApi in memory or a temp dir) where it cannot (a stale `.promisor` beside a cruft pack).

**Key interfaces:**
- `removeUnwrittenPackFiles`, `writeCruftPacks` (`cruft-pack.ts`), `geometricRepack`, `installBitmap`.

**Acceptance criteria:**
- [ ] One test per path above; the PR description shows each failing with its fix reverted (local revert, not committed).
- [ ] Twins added to `tests/repack-native.test.ts` pass for 2.43 and 2.5x; unit tests in vcs-store-files `tests/`.
- [ ] Whole test suite passes.

**Out of scope:**
- Behaviour changes (#653 is separate).

---

## statewalker/webrun-vcs#661

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** A numeric config value whose digits overflow and that carries a bad unit says `invalid unit`; git says `out of range`.

**Current behavior:**
`intErrorReason` (`packages/vcs-commands/src/commands/index-host.ts:247`) delegates to vcs-utils `parseGitUlong` (`packages/vcs-utils/src/encoding/git-config-bool.ts:116`), which matches the whole value against `INTEGER` (digits plus unit) first and returns `invalid unit` for `99999999999999999999x` or `0xFFFFFFFFFFFFFFFFFz`. The same shared parser answers every other ulong setting that reports a reason (e.g. `core.bigFileThreshold`).

**Desired behavior:**
As git's `git_parse_signed` / `git_parse_unsigned` (2.43 config.c, 2.5x parse.c): `strtoimax`/`strtoumax` (base 0: `0x` hex, leading-`0` octal, else decimal) runs first and ERANGE wins (`out of range`) before `get_unit_factor` looks at the suffix; only then an unknown suffix is `invalid unit`, and a product past the maximum is `out of range`. Fix it in the shared parser so every caller agrees; `die_bad_number`'s line is otherwise unchanged.

**Key interfaces:**
- `parseGitUlong` (vcs-utils), `intErrorReason` (vcs-commands `index-host.ts`); note vcs-core `object-filter.ts` has a separate `parseGitUlong` that already scans the digits first.

**Acceptance criteria:**
- [ ] Twins: `git -c index.threads=99999999999999999999x ls-files`, `-c index.threads=0xFFFFFFFFFFFFFFFFFz`, and one ulong key (e.g. `core.bigFileThreshold=99999999999999999999x` through a command that reads it): stderr and exit code equal native 2.43 and 2.5x.
- [ ] vcs-utils unit tests cover decimal, hex and octal overflow with and without a valid or invalid unit.
- [ ] Whole test suite passes.

**Out of scope:**
- Other config readers that do not report git's reason.

---

## statewalker/webrun-vcs#666

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** commit's config deaths come in a fixed order instead of config order; `clean` never reads `clean.requireForce` (so never dies on a bad value).

**Current behavior:**
1. `CommitCommand` (`packages/vcs-commands/src/commands/commit-command.ts` ~lines 852-856 and 1343-1347) calls `readShowUntrackedFiles`, then `columnConfigOf(..., "status")`, then `readDiffSubmoduleConfig`: with `[column] ui = bogus` (line 7) and `[status] showUntrackedFiles = bogus` (line 8), ours dies on `status.showuntrackedfiles`; native 2.43 and 2.56.1 die on `column.ui` at line 7.
2. `CleanCommand` (`clean-command.ts`) reads only `column.ui`/`column.clean` (~line 262); `clean.requireForce` is read nowhere except `sparse-checkout clean` (`sparse-checkout-command.ts:534`). git's `git_clean_config` dies in file order on a bad value (`fatal: bad boolean config value 'maybe' for 'clean.requireforce'`).

**Desired behavior:**
One pass over the configuration in config order (`listWithOrigin`), running every check git's callback makes, so the first bad key in file order decides the death and its `in file <f> at line <n>` text: builtin/commit.c `git_commit_config` → `git_status_config` → `git_diff_ui_config` (status.*, column.*, diff.*, commit.*); builtin/clean.c `git_clean_config` (column.*, `clean.requireforce`, and whatever else it dies on via `git_color_default_config`/`git_default_config`), 2.43 and 2.5x. A shared helper (a list of key matchers with their checkers, run over the ordered entries) is preferable to per-command code.

**Key interfaces:**
- `readShowUntrackedFiles`, `columnConfigOf`, `readDiffSubmoduleConfig`, `CommitCommand`, `CleanCommand`; `GitWorkingCopyConfig.listWithOrigin`.

**Acceptance criteria:**
- [ ] Twins (e.g. `tests/commit-config-native.test.ts`, `tests/clean-native.test.ts`): the issue's two-key config for `commit` and `commit --dry-run` (and `status` if it shares the pass), both line orders; `clean -n` with `clean.requireForce=maybe` alone and combined with a bad `column.ui` before and after it. stderr and exit code equal native 2.43 and 2.5x.
- [ ] Whole test suite passes.

**Out of scope:**
- `clean.requireForce`'s refusal without `-f`: the library `CleanCommand.call()` stands for `git clean -f`; only the bad-value death is in scope.

---

## statewalker/webrun-vcs#667

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `write-tree` checks every index entry's object; git's `update_one` skips entries under valid cache-tree nodes and, with a promisor remote, skip-worktree entries.

**Current behavior:**
`WriteTreeCommand.call` (`packages/vcs-commands/src/commands/write-tree-command.ts` ~lines 55-62) loops over every stage-0 entry and dies `error: invalid object <mode> <id> for '<path>'` / `fatal: git-write-tree: error building trees` (128) when `objects.has` is false. Repro: `git clone --filter=blob:none --sparse`, `git update-index --add --cacheinfo ... d/new`, `GIT_NO_LAZY_FETCH=1 git write-tree` with `d/x` skip-worktree and its blob absent: native prints the tree and exits 0.

**Desired behavior:**
As cache-tree.c `update_one` (2.43 and 2.5x): a subtree whose cache-tree node is valid is reused without looking at its entries; for the rest, the existence check is made only when `must_check_existence(ce)` (not when the repository has a promisor remote and the entry is skip-worktree); `--missing-ok` and the null-id check stay as they are. The check must never lazily fetch (`has` does not).

**Key interfaces:**
- `WriteTreeCommand`, `writeIndexAsTree` (cache-tree reuse), the staging's cache-tree; promisor remote detection (`readRepositoryFormat(...).partialClone` / `repo_has_promisor_remote`).

**Acceptance criteria:**
- [ ] Twin of the issue's repro (2.5x with `GIT_NO_LAZY_FETCH=1`; 2.43 without the variable, relying on no fetch being attempted, checked through a server that records requests): stdout, stderr, exit code equal, and no fetch made.
- [ ] Twin: a missing object under a valid cache-tree node (no promisor remote) is not reported, as native; one under an invalidated node is.
- [ ] Whole test suite passes.

**Out of scope:**
- Writing missing trees (`WRITE_TREE_MISSING_OK` paths elsewhere).

---

## statewalker/webrun-vcs#668

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** A bare repository's corrupt index reads as empty in commands that do not go through `readCurrentIndex`; git dies.

**Current behavior:**
Since #663 the bare admin keeps a failed index read as `WorktreeAdmin.stagingReadError` (vcs-store-files `git-linked-worktrees.ts` ~line 1140) and leaves the staging empty; only `readCurrentIndex` → `readStaging` (vcs-commands `worktree-support.ts:59`) refuses with it. With `index` = `garbage\n` in a bare repository: `diff --cached --name-status HEAD` prints `D\tf` (native 2.43: `fatal: ./index: index file smaller than expected`, 128); `fsck` exits 0 (native: `fatal: index: index file smaller than expected`, 128); `rev-parse :f` says the path does not exist (native: the index fatal). Separately, `merge-index` with a corrupt index throws a raw `Error` instead of returning exit 128 in its `PlumbingTextOutput`.

**Desired behavior:**
Every reader of a bare repository's index dies with git's index lines while the read error is kept, as git dies in `do_read_index` whoever reads it. Fail closed at the staging: wrap the admin's staging so `entries`/`entryList`/`getEntry` (and any other read) throw the kept error (`IndexCorruptError` lines, exit 128), rather than patching each caller; then `DiffCommand`'s cached side, `RevisionResolver`'s `:path`, fsck's `staging: () => this.staging` and merge-index all inherit it. The path in the message follows each command's git (`./index` vs `index`), per 2.43 and 2.5x.

**Key interfaces:**
- `WorktreeAdmin.stagingReadError` (vcs-working-tree `linked-worktrees.ts`), the bare admin's staging (vcs-store-files), `readStaging` (vcs-commands `worktree-support.ts`), `IndexCorruptError`.

**Acceptance criteria:**
- [ ] Twins of the issue's three commands plus `merge-index -a git-merge-one-file` in a bare repository with a corrupt index: stdout, stderr, exit code equal native 2.43 and 2.5x.
- [ ] Bare repositories without an index file still read as an empty index (unborn index rules unchanged).
- [ ] Whole test suite passes.

**Out of scope:**
- Non-bare worktrees (already refuse).

---

## statewalker/webrun-vcs#672

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** A packed-refs file with a terminated line shorter than `hexsz + 2` is read with our own error words; git dies `fatal: unexpected line in <path>: <line>`.

**Current behavior:**
Two parsers throw plain errors: `packed-refs-reader.ts:176` (`Invalid packed-refs line: <line>`) and `files-ref-batch.ts:268` (`malformed packed-refs line: <line>`) in vcs-store-files `src/refs/`. Only the unterminated last line (#626) has a typed error (`PackedRefsUnterminatedLineError`) that `GitCommand` (`git-command.ts:474`) and `RevisionResolver` (`revision-resolver.ts:1524`) turn into git's death.

**Desired behavior:**
As packed-backend.c (2.43 and 2.5x): `verify_buffer_safe` refuses a file whose last line is terminated but shorter than `hexsz + 2`, and `sort_snapshot` refuses such a line anywhere in an unsorted file, both through `die_invalid_line`: `fatal: unexpected line in <path>: <line>`, the line cut at 75 bytes plus `...` from 80 bytes on, exit 128. A typed error (extend `PackedRefsUnterminatedLineError` or a sibling `PackedRefsUnexpectedLineError` carrying path and line) is thrown by both parsers and translated at the same command-side points; the hex width follows the repository's object format.

**Key interfaces:**
- vcs-store-files `packed-refs-reader.ts`, `files-ref-batch.ts`; vcs-commands `git-command.ts` and `revision-resolver.ts` translations.

**Acceptance criteria:**
- [ ] Twins: the issue's file with `for-each-ref`, `rev-parse x`, `update-ref`; a short line in the middle of an unsorted file (no `sorted` trait); a line of 79, 80 and 100 bytes for the cut. stdout, stderr, exit code equal native 2.43 and 2.5x (SHA-1; one SHA-256 case for `hexsz`).
- [ ] Whole test suite passes.

**Out of scope:**
- Other malformed-line classes git reads (`peeled` handling is covered elsewhere).

---

## statewalker/webrun-vcs#673

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** Midx bitmap follow-ups: layer bitmaps re-walk the base history, midx bitmap selection includes promisor commits, bad bitmap booleans are ignored.

**Current behavior:**
1. `writePackBitmap` with a `base` (vcs-core `packages/vcs-core/src/pack/pack-bitmap-writer.ts`, `baseCommit` ~line 330) walks every base commit, tree and blob for each incremental layer. Bytes are right; cost equals a full bitmap.
2. `writeMidxBitmap` (vcs-store-files `multi-pack-index.ts:654`) lists commits in promisor packs too; git's `find_commits_for_midx_bitmap` (2.43 midx.c, 2.5x midx-write.c) walks with `revs.exclude_promisor_objects = 1` (confirm in both versions' sources), so a partial clone's midx bitmap selection and bytes differ.
3. `compactBitmapSettings` (`multi-pack-index.ts:606`) keeps the previous value for an unparsable `pack.writeBitmapHashCache` / `pack.writeBitmapLookupTable` (`parseGitBool(text) ?? on`); git's `git_config_bool` dies `fatal: bad boolean config value '<v>' for '<key>'`.

**Desired behavior:**
1. As pack-bitmap-write.c `bitmap_writer_build` (with `prepare_bitmap_git` over the base chain): a base commit with a bitmap in the base layers contributes its bits (`bitmap_for_commit`/`rebuild_bitmap`) and the walk stops there. Output bytes unchanged.
2. The midx bitmap's commit walk excludes promisor objects (`promisorExclusions`), giving git's selection and bytes.
3. A bad value dies as git (line and exit 128) wherever `compactBitmapSettings` is read, as the other bitmap settings readers do.

**Key interfaces:**
- `writePackBitmap` (`base` option), the base layers' `BitmapPack`; `writeMidxBitmap`, `compactBitmapSettings`, `promisorExclusions` (vcs-store-files).

**Acceptance criteria:**
- [ ] (1) Existing incremental-midx bitmap twins (`tests/repack-incremental-midx-native.test.ts`, vcs-store-files midx tests) still byte-equal; a unit test counts objects read for a layer over a bitmapped base and shows the walk stops at bitmapped base commits.
- [ ] (2) Twin: partial clone (`clone --filter=blob:none` from a server with extra history), `git multi-pack-index write --bitmap` vs ours: bitmap bytes equal (2.43 and 2.5x; or `rev-list --test-bitmap` plus selected commits equal if bytes are blocked by pack differences).
- [ ] (3) Twin: `-c pack.writeBitmapHashCache=maybe multi-pack-index write --bitmap` (and the compact path git runs it on): stderr and exit code equal native.
- [ ] Whole test suite passes.

**Out of scope:**
- `--max-pack-size` (#674).

---

## statewalker/webrun-vcs#674

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `--max-pack-size` follow-ups: split parts are buffered whole in memory, midx repack and maintenance's loose-objects task ignore `pack.packSizeLimit`, `packOrderIds` duck-types.

**Current behavior:**
1. `writePackSplit` (vcs-core `packages/vcs-core/src/pack/write-pack.ts:516`) yields each part's bytes whole (`PackPart`, ~line 486), including blobs above `bigFileThreshold` and reused whole entries; the unlimited `writePack` streams them (CLAUDE.md "Pack reader limits").
2. `multiPackIndexRepack` (vcs-store-files `multi-pack-index.ts:1261`) and maintenance's loose-objects task (vcs-commands `maintenance-run-command.ts:722`) call plain `writePack`; git's children read `pack.packSizeLimit` (midx-write.c `midx_repack` runs `pack-objects`; builtin/gc.c `pack_loose` runs `pack-objects`).
3. `packOrderIds` (vcs-store-files `repack-geometric.ts:788`) casts to reach `packOrder`/`idAt` and silently falls back to idx order.

**Desired behavior:**
1. A split part streams: its bytes go out as produced (to `installPack` through the FilesApi, e.g. a temporary pack file whose header count and trailer are patched afterwards, as pack-objects' `fixup_pack_header_footer`, or an install path that takes the count when the stream ends). Memory stays bounded by the window sizes, not the part size. Portable APIs only (FilesApi, Web Streams).
2. Both paths split under `pack.packSizeLimit` (and its 2.43/2.5x minimum/units as `--max-pack-size` already reads them), producing git's pack count and object distribution.
3. `packOrderIds` takes the pack type that declares `packOrder`/`idAt` (`PackFile`), so a missing method is a type error; no silent fallback.

**Key interfaces:**
- `writePackSplit`, `writePack`, `installPack` (vcs-core); `multiPackIndexRepack` (vcs-store-files); `MaintenanceRunCommand` loose-objects task (vcs-commands).

**Acceptance criteria:**
- [ ] (1) Test: a split repack under a low `pack.packSizeLimit` of a repository with a blob larger than the limit and above `bigFileThreshold` never holds the blob whole (instrumented sink or memory-bounded check, as `tests/archive-remote-streaming.test.ts` does for archives); resulting packs byte-equal to the buffered implementation's.
- [ ] (2) Twins: `git multi-pack-index repack --batch-size=0` and `git maintenance run --task=loose-objects` with `pack.packSizeLimit` set: number of packs and objects per pack equal native 2.43 and 2.5x (`tests/maintenance-native.test.ts`, vcs-store-files midx tests).
- [ ] (3) `pnpm -r typecheck` passes with the typed signature.
- [ ] Whole test suite passes.

**Out of scope:**
- Bitmaps of split packs (git writes none).

---

## statewalker/webrun-vcs#675

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** Three want-ref request corners differ from git: equal-id map tags not sought by name, `.promisor` of a deepen with nothing left, short `branch.<name>.merge` values.

**Current behavior:** (`packages/vcs-transport/src/fetch-client/fetch-remote.ts`, `main` ed18004)
1. The `mapTags` loop (~line 1001) skips a `find_non_local_tags` tag whose id is already wanted (`if (wanted.has(oid)) continue;`), so it is never added to `soughtByName`; git's fetch-pack `add_wants` still writes `want-ref refs/tags/<t>` for it when the server takes `ref-in-want`.
2. `promisorSought` (~line 1038) is set only inside `if (wants.length > 0)`, from `sought`/`opportunistic`; under a deepen where nothing is left it stays the empty list, while git passes every ref to fetch-pack, so a filtered deepening fetch's `.promisor` lists them all.
3. `mergeRefspecs` (~line 958) maps a short `branch.<name>.merge` only to itself and `refs/heads/<name>`; git's `branch_merge_matches` uses `refname_match` (refs.c `ref_rev_parse_rules`: `refs/`, `refs/tags/`, `refs/heads/`, `refs/remotes/`, `refs/remotes/%s/HEAD`), so a short value naming a tag is treated as up to date by git under `--deepen` and sought by ours.

**Desired behavior:**
Request lines and `.promisor` contents equal native git's (2.43 and 2.5x; follow each where they differ) in all three cases: fetch-pack.c `add_wants`/`filter_refs`, fetch.c `add_merge_config`/`branch_merge_matches` with remote.c `refname_match`, index-pack `--promisor` content from fetch-pack's `sought`.

**Key interfaces:**
- `fetchFromConnection` (vcs-transport): `mapTags`, `soughtByName`, `promisorSought`, `mergeRefspecs` option.
- vcs-commands `FetchCommand` (passes `mergeRefspecs`).

**Acceptance criteria:**
- [ ] Three twins in `packages/vcs-commands/tests/want-ref-order-native.test.ts` comparing native `GIT_TRACE_PACKET` `upload-pack<` lines (server with `uploadpack.allowRefInWant`): lightweight tag on a moved branch tip; filtered `--deepen` with nothing left (compare `.promisor` bytes too); short merge value naming a tag under `--deepen`. Equal for 2.43 and 2.5x.
- [ ] Whole test suite passes.

**Out of scope:**
- Backfill round haves (#655); tags of trees/blobs (#682).

---

## statewalker/webrun-vcs#678

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `checkout --orphan <new> <start>` and several sparse/unpack writers send no checkout metadata to long-running filters.

**Current behavior:**
1. `checkout --orphan <new> <start>`: the orphan plan in `packages/vcs-commands/src/commands/checkout-command.ts` (`switchTo.kind === "orphan"`, `orphanStart` ~line 1224) never computes `checkoutRefOf`, so the rot13 process filter gets no `ref`/`treeish`; native 2.43 and 2.52 send `ref=refs/heads/<start> treeish=<commit>` for the files written.
2. `SparseUnpack.finish` callers other than checkout's switch and `resetHardToHead` pass no metadata: clone, `switchTrees` in `merge-support.ts` (~line 923), reset, read-tree (`read-tree-command.ts:571`, `:851`), stash apply (`stash-apply-command.ts:676`).

**Desired behavior:**
Each write carries what unpack-trees.c `check_updates` gives (`o->meta`): the blob always; `ref`/`treeish` only where git calls `init_checkout_metadata` (builtin/checkout.c `merge_working_tree` for the orphan start point and branch switches, `checkout_paths`; builtin/reset.c `reset --hard` with a ref under `refs/`; `checkout_fast_forward`; rebase's `reset_head`; clone), per CLAUDE.md "Long-running filters". For each caller listed, a twin first records what native sends, and ours matches it, including files coming back into a sparse checkout.

**Key interfaces:**
- `GitCommand.checkoutRefOf`, `CheckoutRef`, `SparseUnpack.finish` options, `WorktreeWriteOptions.metadata`, `TreeWriteOptions.metadata`/`SwitchTreesOptions.metadata`.

**Acceptance criteria:**
- [ ] Twins in `tests/filter-process-native.test.ts` (rot13 filter log): `checkout --orphan new start`; files re-entering a sparse checkout through clone, merge, `reset --hard <ref>`, `reset --hard <id>`, `read-tree -mu`, stash apply. Filter logs equal native 2.43 and 2.5x.
- [ ] Whole test suite passes.

**Out of scope:**
- Delayed checkout (`can-delay`).

---

## statewalker/webrun-vcs#681

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** When a ref batch is refused while preparing, the nested packed transaction's `aborted` list names a deletion through a symbolic ref at its own position; git queues the referent last (and only when the refusal comes after every lock).

**Current behavior:**
`tellRefusedPrepare` / `deletedBefore` (`packages/vcs-store-files/src/refs/files-ref-batch.ts` ~lines 841-865) list the deletions queued before the refusal point, including a dereferenced deletion under the symref's own name at its position. Setup: packed `d1`, `d2`, `p`; loose `d3`; `refs/heads/sym` → `refs/heads/d3`; `update-ref --stdin`: `delete d1`, `delete sym`, `delete d2`, then `update z B B` (wrong old value) or `create p/x` (D/F with packed `p`). Native 2.43: `d1, d2` in both; 2.55: `d1, d2` and `d1, d2, d3`; ours `d1, sym, d2` in both.

**Desired behavior:**
As refs/files-backend.c `split_symref_update` (the referent's update appended to the end of the transaction) and the point where `files_transaction_prepare` stops (2.43 and 2.5x differ, as the table shows): a dereferenced deletion is never listed at its own position; its referent (if under `refs/`) is listed after the other deletions only when the refusal comes after every update was locked, per version.

**Key interfaces:**
- `tellRefusedPrepare`, `deletedBefore`, the refusal points (`points.legacy`, `points.current`) in vcs-store-files `files-ref-batch.ts`.

**Acceptance criteria:**
- [ ] Both table rows twinned in `packages/vcs-commands/tests/refused-batch-hook-native.test.ts`: hook log (each phase's lines), refs left, stderr, exit code equal native 2.43 and 2.5x.
- [ ] A `no-deref` deletion of the symref itself still lists `sym` (twin).
- [ ] Whole test suite passes.

**Out of scope:**
- Reftable (its hook calls do not include a nested packed transaction).

---

## statewalker/webrun-vcs#682

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** Fetch does not auto-follow lightweight tags of trees and blobs that are present after the fetch.

**Current behavior:**
`packages/vcs-transport/src/fetch-client/fetch-remote.ts`, tag auto-follow after the pack (~lines 1104-1125): a candidate tag is followed when `complete.isComplete(ref.oid)`, else backfilled when its peeled id is complete. `Completeness.isComplete` (`completeness.ts`) answers only for commits reached from the tips (and direct tips); a tree or blob that is merely present is "complete" only as a tip, so a lightweight tag of `HEAD^{tree}` or `HEAD:f` is never followed. The pre-fetch pass (`tagsOfTips`, ~line 927) already uses presence (`repository.has`).

**Desired behavior:**
As fetch.c `find_non_local_tags` (2.43, 2.5x), run again after the fetch for `backfill_tags`: a tag (or its peeled object) counts when the object is present (`repo_has_object_file_with_flags(..., OBJECT_INFO_QUICK | OBJECT_INFO_SKIP_FETCH_OBJECT)`), never lazily fetched, or is in the fetched set. A lightweight tag of a tree or blob present after the fetch is written (and listed in the fetch report and FETCH_HEAD in git's order). Version difference: 2.43 counts the empty tree as present (`has`), 2.5x does not, so a tag of the empty tree is "here before the fetch" under 2.43 compatibility only.

**Key interfaces:**
- `fetchFromConnection` tag auto-follow and `tagsOfTips` (vcs-transport `fetch-remote.ts`); `Completeness` (unchanged for commits).
- The facade's `has` without lazy fetch.

**Acceptance criteria:**
- [ ] Twin (e.g. in `tests/fetch-flags-native.test.ts` or a new `fetch-follow-tags-native.test.ts`) of the issue's transcript: `tt` (tree) and `bb` (blob) followed; stdout/stderr, FETCH_HEAD and refs equal native 2.43 and 2.5x.
- [ ] Twin of a tag of the empty tree under each version's compatibility.
- [ ] A tag whose object stays absent (filtered clone) is not followed and causes no lazy fetch.
- [ ] Whole test suite passes.

**Out of scope:**
- Negotiation lines of the backfill round (#655, #675).

---

## statewalker/webrun-vcs#692

> *This was generated by AI during triage.*

**Decision (human, 2026-11-30):** option (b), the recommended one. Declare it a deliberate divergence: ours does not reproduce remote-ext's stray `Bad command` line. Document it, keep the twins' filter citing the note, and close this issue.

## Agent Brief

**Category:** enhancement
**Summary:** Native ext:: fetches that backfill a tag print remote-ext's `Bad command` from a second helper; ours prints nothing.

**Current behavior:**
Native git (2.43, 2.5x): fetch.c `backfill_tags` sees `transport->cannot_reuse` (set by transport-helper.c for every helper) and opens a second transport (`prepare_transport` → `gsecondary`), whose `git remote-ext` gets `capabilities` and then the disconnect's empty line; builtin/remote-ext.c `command_loop` answers `fprintf(stderr, "Bad command")` (no newline) and exits 1. No `connect` is sent, so **the user's command is never started**: the issue's suggestion "run the host's command a second time and close its stdin" is not what git does. Ours (`createExtConnector`, vcs-transport `connect/ext-connector.ts`) never opens a second helper; the twins in `packages/vcs-commands/tests/ext-transport-native.test.ts` drop the line from native stderr.

**Desired behavior:**
CLAUDE.md's `ext::` bullet names the divergence:
- what native git prints: remote-ext's `Bad command`, with no newline, from the second helper `backfill_tags` opens;
- why ours does not: the line is an artefact of git's helper lifecycle, and the host's command is never run for it;
- how the twins handle it: `tests/ext-transport-native.test.ts` filters the line, with a comment citing the note and this issue.

No runtime change.

**Key interfaces:**
- vcs-transport `fetch-client/fetch-remote.ts` (tag auto-follow / backfill), `connect/ext-connector.ts`.
- vcs-commands `FetchCommand` stderr lines (`fetchOutputText`).

**Acceptance criteria:**
- [ ] The CLAUDE.md note lands, and the filter in the twins cites it.
- [ ] Whole test suite passes.

**Out of scope:**
- Smart-HTTP helpers (`git-remote-https` prints nothing in the same situation).

---

## statewalker/webrun-vcs#694

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** A served push's `receive.autogc` leaves a promisor fetcher that runs the served repository's own `credential.helper` installed on the served store; fail closed instead.

**Severity (assessed on `main` ed18004):**
- *Who controls the input:* whoever can write the served repository's `.git/config` (the repository's owner or tenant on a host serving other people's repositories; never the pusher through a push alone). The project treats that config as untrusted for served repositories (#688; `uploadpack.packObjectsHook` read only from protected config; lazy fetch opt-in, see CLAUDE.md "Lazy fetch").
- *Trigger:* any push that reaches `afterPushOf` (`packages/vcs-commands/src/commands/local-transport.ts:828`): `receive.autogc` defaults to true and `prepare_auto_maintenance` passes by default.
- *What runs:* `credential.helper` of that config (a `!<shell>` value is an arbitrary command) through `HookSession.runCredentialHelper` on the server host, with whatever the helper can reach; a helper's answer (credentials) would be sent to the promisor remote's host.
- *Reachable today?* Not through the path the issue names: `MaintenanceRunCommand.autoCondition` returns `false` for `prefetch` (`maintenance-run-command.ts:397`), as git's prefetch task has no auto condition, so `maintenance run --auto` never fetches; gc, repack, commit-graph and the other auto tasks read without lazy fetch. What is real: `GitCommand`'s constructor (`git-command.ts:384`) installs `createPromisorFetcher(workingCopy)` (configured helper on) on the served store's promisor when none is set, and it **stays** after `afterPush` returns. Any later lazy-fetching read on that store (a library host running commands over a cached `OpenedRepository`, a future code path) then runs the served config's helper. So: latent, low today, but it breaks the served-repository rule silently and is cheap to close.
- *Order:* work it first (security policy, small), not because it is exploitable now.

**Current behavior:**
`afterPushOf` builds `GarbageCollectCommand` / `MaintenanceRunCommand` over `worktreeAdminWorkingCopy(admin)` with receive-pack's environment; constructing them installs the default fetcher (configured helper allowed) on the served store's promisor, and nothing removes it.

**Desired behavior:**
- Fail closed: while `afterPush` runs, the served store's promisor holds a fetcher that never runs a helper from the served repository's config (`createPromisorFetcher(..., { configuredCredentialHelper: false })` with no static credentials, or a refusing fetcher, matching upload-pack's default refusal), installed **before** the commands are constructed, and the previous fetcher (or none) is put back in a `finally`, so nothing installed by a served push outlives it.
- Any `FetchCommand` the maintenance run might start under `afterPush` (prefetch, should a later change let it run) gets no configured credential helper and no static credentials (`setCredentialHelper` off; transports guarded as `GuardedTransportCommand` does).
- Output unchanged: git's `maintenance run --auto` runs no prefetch, so pushers see the same lines as native receive-pack (2.43 `gc --auto --quiet`, 2.5x `maintenance run --auto --quiet`).

**Key interfaces:**
- `afterPushOf` (vcs-commands `local-transport.ts`), `worktreeAdminWorkingCopy`, `withEnvironment`.
- `createPromisorFetcher` / `PromisorFetcherOptions.configuredCredentialHelper` (`promisor-remote.ts`), `promisorOf`, the promisor's `fetcher`/`setFetcher`.
- `GitCommand` constructor's fetcher installation (`git-command.ts:384`).

**Acceptance criteria:**
- [ ] Test: a served repository (local push and served smart HTTP / git://) whose config sets `remote.p.promisor=true`, a `credential.helper` of `!` a script that writes a marker file, `maintenance.prefetch.enabled=true` and a low `gc.auto`/loose-objects threshold; after a push that runs auto maintenance, the marker does not exist and the store's promisor fetcher is the one it had before the push (identity or `undefined`).
- [ ] Test: a lazy read on the served store after the push does not run the served config's helper.
- [ ] The existing `tests/receive-limits-native.test.ts` autogc twins (2.43, 2.5x) still pass with identical pusher output.
- [ ] Whole test suite passes.

**Out of scope:**
- Changing git-visible output of `receive.autogc`.
- Other served paths already restricted by #688 (upload-pack's view, upload-archive); #700's `compat` getter.

---

## statewalker/webrun-vcs#697

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** Picks refuse commits whose author line git reads only in part; git copies the raw author line where it does not parse it, and dies with its own words where it does.

**Current behavior:**
Since #689 such commits load as `PersonIdent { malformed }` and writers refuse them (`formatPersonIdent`, vcs-core `history/format/person-ident.ts`). cherry-pick and rebase refuse before any change: `refuseMalformedAuthor` (`packages/vcs-commands/src/commands/sequencer-support.ts:1064`, called from `sequencer-pick.ts:522` and `rebase-command.ts:2164`): `fatal: commit <id> has a malformed author line, which webrun-vcs cannot copy yet`, exit 128. Native git (2.43, 2.56) picks a commit with `author Bad Author` or `author Bad <b@x>` and copies the line byte for byte.

**Desired behavior:**
Follow each git caller:
- Raw copy where git takes the raw header: sequencer.c `do_pick_commit`/`try_to_commit` (`get_author` → `commit_tree_extended`), squash/fixup that keep the author, replay.c `create_commit` (`git replay`, `git history` replays). The model needs a way to carry and write the raw author text (e.g. `PersonIdent.malformed` written verbatim by an explicit opt-in on the commit writer), never by re-formatting the parsed ident.
- git's own death or error where git parses it: `--ignore-date` / `--committer-date-is-author-date` (sequencer.c `ignore_author_date`/`split_ident_line`: `malformed ident line`), am `--rebasing` / rebase `--apply` (builtin/am.c `get_commit_info`: `invalid ident line`), each with git's lines and exit status per version.
Then drop `refuseMalformedAuthor`.

**Key interfaces:**
- vcs-core `PersonIdent` (`malformed`), `formatPersonIdent`, commit writer (`commit-format.ts`).
- vcs-commands `refuseMalformedAuthor`, sequencer pick, `RebaseCommand`, `AmCommand.setRebasing`, `ReplayCommand`, `HistoryCommandBase.pickCommit`.

**Acceptance criteria:**
- [ ] Twins with both malformed shapes: `cherry-pick`, `rebase` (merge backend), `rebase -i` squash and fixup, `rebase --apply`, `cherry-pick` and `rebase` with `--committer-date-is-author-date`/`--ignore-date`, `git replay` and `git history` where the native version has them: commit bytes (ids with fixed committer env), stdout, stderr, exit code and state left equal native 2.43 and 2.5x.
- [ ] No writer outside these opt-in paths emits a malformed ident (existing refusal tests still pass).
- [ ] Whole test suite passes.

**Out of scope:**
- Malformed committer lines; `commit -C/-c/--amend` (they parse the author: follow git only if a twin shows a difference, separately).

---

## statewalker/webrun-vcs#698

> *This was generated by AI during triage.*

## Agent Brief

**Category:** enhancement
**Summary:** `rev-list --objects` refuses `--bisect`, `--bisect-vars` and `--bisect-all`; git bisects first, then traverses objects.

**Current behavior:**
`RevListCommand` (`packages/vcs-commands/src/commands/rev-list-command.ts:649`) throws `GitApiError("rev-list --objects is not supported with --bisect")` (since #696); the `--bisect-vars --objects` and `--bisect-all --objects` combinations are not ported either.

**Desired behavior:**
As builtin/rev-list.c `cmd_rev_list` (2.43 and 2.5x): with `--bisect*`, `prepare_revision_walk` and `find_bisection` (bisect.c) run first and replace the commit list; `--bisect-vars` prints its variables and returns (`show_bisect_vars`, which with `--objects` may differ: let the twin decide); otherwise `traverse_commit_list` runs over the result, printing the chosen commit(s) and the objects git's traversal reaches from them minus the uninteresting side, in git's order; `--bisect-all` prints each commit with its `(dist=N)` as git does with objects following.

**Key interfaces:**
- `RevListCommand` bisect path, `listObjects`/the object traversal it uses for `--objects`, the bisection (`find_bisection` port used by `BisectCommand`).

**Acceptance criteria:**
- [ ] Twins in `tests/rev-list-objects-native.test.ts` (or `bisect-native.test.ts`): `--objects --bisect A..B`, `--objects --bisect-all A..B`, `--objects --bisect-vars A..B`, with and without `--first-parent`, on a history with shared trees and blobs: stdout, stderr, exit code equal native 2.43 and 2.5x.
- [ ] The refusal is removed.
- [ ] Whole test suite passes.

**Out of scope:**
- `--objects` with path limiting (already refused elsewhere).

---

## statewalker/webrun-vcs#700

> *This was generated by AI during triage.*

## Agent Brief

**Category:** enhancement
**Summary:** Make the upload-pack lazy-fetch view's `compat` read through the view's own fetcher (latent; no caller today).

**Current behavior:**
`historyWithPromisorFetcher` (vcs-core `packages/vcs-core/src/history/create-history.ts`) passes the store's `compat` through (`Object.defineProperty(objects, "compat", { get: () => stored.compat })`, ~line 398). That `compat` is built in `create-git-files-backend.ts` over the store's lazy objects, so a compat read through the upload-pack view (`uploadPackHistory`, vcs-commands `served-lazy-fetch.ts`) would use the **store's** promisor fetcher instead of the view's refusing or opted-in one. No upload-pack path reads `compat` today (a compat repository serves only its storage format).

Item 2 of the issue (facade caches rebuilt per connection in `serve-repository.ts` `openUploadPackRepository`) is a speed hunch with no measurement.

**Desired behavior:**
- Any object read through the view's `compat` (`toCompat`, `toStorage`, `readAsCompat`, `convertToCompat`) goes through the view's objects and its fetcher, never the store's, as #699 requires for the plain reads. Simplest fail-closed form: the view's `compat` is rebuilt over the view's objects, or is `undefined` on the view while upload-pack never needs it.

**Key interfaces:**
- `historyWithPromisorFetcher` / `promisorWithFetcher` (vcs-core), `GitObjects.compat`.
- `uploadPackHistory` (vcs-commands `served-lazy-fetch.ts`).

**Acceptance criteria:**
- [ ] Unit test: a view over a store whose promisor fetcher records calls; a `compat` read through the view that misses an object never calls the store's fetcher (it uses the view's, or the view has no `compat`).
- [ ] `tests/upload-pack-lazy-fetch.test.ts` and `tests/compat-object-format-git3-native.test.ts` still pass.
- [ ] Whole test suite passes.

**Out of scope:**
- Item 2 (sharing facade caches across connections): only with a benchmark per CLAUDE.md "Benchmark noise" showing a gain; file separately if measured.

---

## statewalker/webrun-vcs#703

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** `remote set-head <name> -a` ignores `remote.<name>.uploadpack` and drops its transport warnings; `remote show` orders legacy-remote warnings differently from git.

**Current behavior:**
- `RemoteSetHeadCommand.remoteHeads` (`packages/vcs-commands/src/commands/remote-command.ts:1255`) opens the remote with `this.remoteSessionOptions()` only: no `program` from `remote.<name>.uploadpack` and no `onWarning`. Fetch, ls-remote and remote show pass `this.remoteProgram(name, "uploadpack")` (`fetch-command.ts:1180`, `ls-remote-command.ts:182`, `remote-show-command.ts:131`).
- `RemoteShowCommand.prepareRemotes` (`remote-show-command.ts`) loads every legacy remote (and 2.5x's deprecation warning) before any connection: `remote show a b` gives legacy(a), legacy(b), warn(a), warn(b).

**Desired behavior:**
- set-head `-a` goes through the transport as builtin/remote.c `set_head` → `get_remote_ref_states` → `transport_get` (with `remote->uploadpack`): the configured program is passed, and an `ext::` remote with `uploadpack` set prints transport-helper.c's `warning: setting remote service path not supported by protocol` on stderr (kept apart from set-head's stdout report), as native 2.43 and 2.5x.
- remote show: per remote, `remote_get` then its transport (legacy(a), warn(a), legacy(b), warn(b)), as builtin/remote.c `show` loops; 2.43 has no legacy deprecation warning (check with the twin).

**Key interfaces:**
- `RemoteSetHeadCommand.remoteHeads`, `TransportCommand.remoteProgram`, `remoteSessionOptions()` (`onWarning`).
- `RemoteShowCommand.prepareRemotes`, `loadLegacyRemote` (`legacy-remotes.ts`).

**Acceptance criteria:**
- [ ] Twin in `tests/ext-transport-native.test.ts`: `remote set-head origin -a` on an `ext::` remote with `remote.origin.uploadpack` set; stdout, stderr, exit code and the resulting `refs/remotes/origin/HEAD` equal native 2.43 and 2.5x.
- [ ] Test that a connector honouring the program receives the configured `uploadpack` for set-head `-a`.
- [ ] Twin `remote show a b` with two legacy-file `ext::` remotes setting `uploadpack`: stderr order equal to native 2.43 and 2.5x (`tests/legacy-remotes-native.test.ts` or `remote-show-prune-native.test.ts`).
- [ ] Whole test suite passes.

**Out of scope:**
- set-head without `-a`; `remote prune`/`update`.

---

## statewalker/webrun-vcs#704

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** ext:: commands get the wrong `GIT_DIR`/cwd from a lazy fetch and from setups where git passes the value literally; several setups lack twins.

**Current behavior:**
1. Lazy fetch from an `ext::` promisor remote: `createPromisorFetcher` (`packages/vcs-commands/src/commands/promisor-remote.ts` ~236-262) calls `withRemoteUploadPack` with options it builds itself, without `localRepository` (the `RemoteSessionOptions.localRepository` that clone and fetch pass, `remote-transport.ts:357`). git's lazy fetch is a child `git fetch` (promisor-remote.c `fetch_objects`) that inherits git's exported `GIT_DIR` and runs in the worktree top, so `ext::git %s ../srv.git` resolves from the top in git and from the host's own directory in ours.
2. Literal values: a bare repository discovered from a subdirectory (`b.git/refs`): git exports an absolute `GIT_DIR` and stays in the subdirectory; ours gives `.` and the git directory. `GIT_DIR` set without `GIT_WORK_TREE` (`openRepositoryFromEnvironment`): git passes `$GIT_DIR` as given and keeps the starting cwd; ours `.git` and the top. (setup.c `setup_explicit_git_dir` / `setup_discovered_git_dir` / `setup_bare_git_dir` decide what is exported and where git chdirs.)
3. No twins for a linked worktree, a bare repository, `--separate-git-dir` and `clone --bare`.

**Desired behavior:**
The `GIT_DIR` value and cwd handed to the host's ext:: exec equal what native git (2.43, 2.5x) gives its child for every setup above, including a lazy fetch (which passes the working copy's `localRepository` like any fetch).

**Key interfaces:**
- `RemoteSessionOptions.localRepository` / `LocalRepositoryContext` (vcs-commands `remote-transport.ts`), `GitConnectRequest.localRepository`.
- `createPromisorFetcher` (`promisor-remote.ts`), `setupGitDirectory` / `openRepositoryFromEnvironment` (vcs-store-files `safety/discover-repository.ts`).
- `createExtConnector` (vcs-transport `connect/ext-connector.ts`).

**Acceptance criteria:**
- [ ] Twins in `tests/ext-transport-native.test.ts` (the command records `$GIT_DIR` and `pwd`) for: lazy fetch from an `ext::` promisor remote; bare repository discovered from a subdirectory; `GIT_DIR` without `GIT_WORK_TREE`; linked worktree; bare with `GIT_DIR=.`; `--separate-git-dir`; `clone --bare`. Recorded values equal native 2.43 and 2.5x (paths normalised only for the temp root).
- [ ] Whole test suite passes.

**Out of scope:**
- `--upload-pack` warning (#703, #639); `Bad command` (#692).
