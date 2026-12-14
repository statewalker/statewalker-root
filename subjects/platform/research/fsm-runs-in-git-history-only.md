# Can an FSM run keep its files only in git history?

Research for [statewalker-root#780](https://github.com/statewalker/statewalker-root/issues/780),
asked by the human on 2026-12-14. Code read on 2026-12-14: statewalker-fsm `main` at 6c3e74a
(`packages/fsm-process.core/src`, cited below as `core/…`, `history/…`), webrun-vcs `main`
(`packages/…`) and the npm releases `@statewalker/vcs-core`, `vcs-store-files`, `vcs-store-mem`
0.17.0, `vcs-utils` 0.14.0 and `vcs-transport-lfs` 0.13.0. All numbers come from four throwaway
prototypes run on one 4-core VM. None of them will be merged:

- **A, a git-overlay FilesApi** with micro-benchmarks;
- **B, the engine's run store on that FilesApi**, measured with the scale harness against `main`;
- **C, object-store growth** at 100,000 commits for each webrun-vcs backend, with the git CLI as
  the reference;
- **D, a survey** of webrun-vcs and of the engine's dependencies on the working folder.

The code is on the statewalker-fsm branches
[`proto/780-git-only-run-store`](https://github.com/statewalker/statewalker-fsm/tree/proto/780-git-only-run-store)
(B) and
[`proto/780-micro-benchmarks`](https://github.com/statewalker/statewalker-fsm/tree/proto/780-micro-benchmarks)
(A and C, raw results included). Statements marked **(inference)** are this note's reasoning, not a
measurement. Issue and pull request numbers below #300 (#227, #243, #270, …) are statewalker-fsm's;
#594 and #780 are statewalker-root's.

**The baseline is older than today's `main`.** The prototypes ran against `main` at 6c3e74a. While
they ran, statewalker-fsm merged the decisions that §5 discusses:
- #270: runs commit every 10,000 entries;
- #281: #243, run layout 2;
- #278: #227, content streams in extents;
- #288: #265, `run.json` written only when it changes beyond its stamp;
- #284: #247, a summary of ended instances per run commit;
- #286: #246, open visits per run commit;
- #282: #227 B, run layout 3, a large write logged by reference and stored once.

The "main" columns below are therefore `main` before these merges. Where a merge changes a
conclusion, this note says so. The biggest change: with #282, `main` already stores the sweep's
10 × 16 MiB data in 176 MB, the same as git-only. Most of git-only's one measured gain is already
on `main`.

## Question

Today a run is a working folder plus git (decided on
[#594](https://github.com/statewalker/statewalker-root/issues/594)). The working folder holds the
log chunks, appended one entry at a time, the snapshots and `run.json`, rewritten at each leaf
entry, and the data files that handlers write. A **run commit** happens at significant events
(start, edit, ask and answer, cancel, end), or once the log timeout passes (60 s by default:
`history/history.ts:254`, `:594`–`:770`). Since #270 a run also commits every 10,000 entries.

The question: drop the working folder entirely.
- A `FilesApi` writes straight into git blobs and a staging overlay.
- Every step, meaning every leaf entry, produces one commit.
- Reads come from the overlay, then from the HEAD tree.

What does that cost, what does the engine lose, what does webrun-vcs lack, and how does it meet the
decisions already taken on statewalker-fsm #243, #246/#247, #227 and #265?

## Short answer

**It works, but do not adopt it as the run's storage model.**

- Prototype B passed every Node conformance scenario's own checks with nothing on disk but `.git`.
  That covers restore at a stamp, history pages, the explorer and debugger reads, `file:/` and
  `watchFolder` triggers, cleanup on exit and alternatives.
- At the budget scale (1,000 children, 100 waiting, 100,000 entries) it costs:
  - **11–14x the CPU** of `main` (231–279 s against 20 s);
  - **23–31x the bytes stored** (358–476 MB against 15 MB);
  - **7–23x the peak heap** (0.8–2.7 GB against 117 MB).
- Even the best layout, with the entry in the commit and fanned-out trees, measured in A, costs
  **6–7x the CPU** of a commit every 100 steps.
- It also writes **66x more objects**: at 100,000 steps, 400,000–700,000 loose objects, 1.6–4 GB
  on a 4 KiB-block disk.
- webrun-vcs cannot write packs directly, and it packs only in `vcs-store-files`. A repack of 700k
  objects takes 6–12 minutes on Node and hours on OPFS.
- It won on one thing against the old baseline: **file content stored once.** For 10 data files
  of 16 MiB it stored 176 MB against 496 MB. Since #282, `main` stores the same point in 176 MB.
  - The sweep's ten files share one content, so they share one object.
  - For distinct files `main` still keeps two copies: the working copy and the object. Git-only
    keeps one.
  - That last 2x → 1x was not measured. statewalker-fsm#274 (option C of #227) already tracks
    sharing the two copies on the SQL store.

The recommendation is option **1** in [Decision needed](#decision-needed):
- keep today's layout and its commit cadence;
- let statewalker-fsm#274 remove the remaining second copy of large data files;
- file the webrun-vcs gaps below as low-priority tickets, so a fuller move stays possible later.

## 1. Design

### The FilesApi over git (prototype A, `proto-a/src/git-overlay-files.mjs`)

A `GitOverlayFiles` implements the webrun-vcs `FilesApi` (`vcs-utils/src/files/files-api.ts:68-129`):
read, write, append, list, stats, exists, remove, move, copy and mkdir.

| Operation | Maps to |
|---|---|
| `write(path, content)` | A blob. It is stored at once when the size is known (one streaming pass), and buffered until the commit for small files rewritten within one step. The best is a hybrid: buffer small files, store large ones at once. The overlay maps path → blob id or buffered bytes |
| `append(path, bytes)` | There is no git primitive: a blob is immutable. The chunk is read back and rewritten (see "Appends" below) |
| `read(path, range)` | The overlay, else the HEAD tree's blob. A ranged read inflates the blob from its start: webrun-vcs has no seekable blob read (`vcs-core/src/history/blobs/blobs.ts:52-94`). LFS objects have ranged reads (`vcs-transport-lfs/src/store.ts:52`) |
| `list`, `stats`, `exists` | The overlay merged with the HEAD tree (trees cached by id; they are immutable, so the cache never goes stale) |
| `remove` | A tombstone in the overlay. Removing a folder hides that subtree of HEAD |
| `move`, `copy` | Only the blob or tree id is referenced again; no bytes move |
| the commit (at each leaf entry) | The new tree is built bottom-up from the overlay over the parent tree, storing only the trees on changed paths (as `adapters/vcs/webrun-vcs.ts:146` `applyChanges` does today). Then one commit object and a ref move, and the overlay is cleared |

**Appends (log chunks)** decide the cost. A measured three ways at 1,000 / 10,000 / 100,000 steps,
one instance, on the files backend:

| Log design | CPU per step | Bytes per step | How it scales |
|---|---|---|---|
| (i) rewrite the chunk blob at each commit (today's chunk, 1 MiB / 10,000 entries) | 3.7 / 11.0 / 13.3 ms | 7.4 / 50 / 61 KB | Quadratic until the chunk closes. Every version of the chunk stays in history: about **5.5 GB at 100,000 steps** |
| (ii) a blob per entry, fanned out 100 per folder | 3.0 / 2.6 / 2.7 ms | 2.1 / 3.2 / 3.3 KB | Flat, but the leaf tree is rewritten at each commit. A flat folder is unusable: 2.4 MB per step at 100,000 |
| (iii) **the entry carried in the commit**: the commit chain is the log | 2.2 / 1.5 / 1.5 ms | 0.64 KB | **Flat**. Reading the log means walking the chain: 2.0–2.5 s per 100,000 entries, 0.9 s packed, and there is no index from stamp to entry |

On the mem backend (iii) costs 0.34 ms per step.

Today a run commit closes every open chunk (#594's decision; `history/history.ts:528`). With a
commit per step, that makes every chunk one entry long. That is design (ii) without fan-out:
prototype B's `close` variant, the worst one at 100,000 entries.

**Large files.** For a 16 MiB file written in one step:

| Path | Wall time | Bytes written | Extra memory |
|---|---|---|---|
| A blob, size known (one streaming pass) | 0.9 s | 16.8 MB | 11 MB |
| A blob, size unknown: `FilesApi.write` passes no size, so the blob is spooled (`blobs.impl.ts:38-45`) | 1.3–1.5 s | 33.6 MB, **written twice** | 11 MB |
| LFS (a hash pass, then `put`) | 0.45 s, no deflate | 16.8 MB | 17 MB |

LFS stays the right store for large files. Its `put` needs the oid up front
(`vcs-transport-lfs/src/store.ts:59`), so a stream that cannot be read twice must be spooled.

**A file read back in the same step** comes from the overlay: a buffered blob, or a blob stored
but not yet committed.

**Concurrent instances in one run** write to one overlay, and the run commit takes all of it. The
engine already serialises a run's commits through `state.queue` (`history/history.ts:523`).
Prototype B hands the overlay to the commit and evicts only what did not change meanwhile
(generation counters).

## 2. What the engine loses or changes

From prototype B and survey D:

| Area | Git-only |
|---|---|
| **Crash safety** | **Lost between commits.** Today each entry is a durable append and each leaf writes a working checkpoint (`history/checkpoint.ts:37`). Git-only must commit at every point where a run may rest: every leaf entry, every ask and answer, every job record written ahead. B added commits for asks and answers. Whatever is in the overlay when the process dies is lost |
| Idempotent handlers re-reading state | Work: reads go overlay → HEAD |
| Restore at a stamp | Simpler: a checkout of the commit at the stamp, with no log fold. Restore today folds the log after the last commit (`history/history.ts:966-1075`) |
| Reload | Comparable: 0.25–0.6 s at 1,000 children, read from HEAD and the log, with no working checkpoint |
| Debugger and explorer reads | Unchanged: they go through the engine API and its FilesApi (`explorer/explorer.ts:376-556`, `debug/engine-api.ts:790`) |
| Alternatives | Need a change. Every step already has a commit, so an alternative's own commit at its stamp duplicates one, and native git's "stamps unique, newest first" check failed in 9–10 scenarios. An alternative should branch at the commit at its stamp |
| File triggers (`file:/`, `watchFolder`) | Unchanged in the engine. Detection is pushed in-process from `instanceFiles` (`core/instance.ts:353-398`, `:461-468`), not from file-system events, so a diff of trees is not needed. A tree diff would matter only for writes from outside the engine, and webrun-vcs has no core `diffTrees` |
| Cleanup on exit (`removeFolder`) | A tombstone over a subtree. It works |
| Archive and bundle | Simpler: the repository is the run (`history/archive.ts:79-95`, `adapters/vcs/bundle.ts:163-176`), and nothing needs checking out on unbundle (inference) |
| Node | Works (B) |
| Browser, OPFS | Each loose object costs about **25 ms** (a locked exclusive create, a touch, a move). At 100,000 commits that is hours of I/O (C), so it is not usable without packs |
| workerd / Durable Object SQL, CellB | The engine runs `vcs-store-files` over its own `sqlRunStore` FilesApi (`durable-object/sql-store.ts:90`), at about 37 row writes per commit (C). gc works, but the SQLite file keeps its freed pages without `VACUUM` |
| Tests and CLI | Tests that read the run folder fail by design. The CLI's "pause, step and continue" fails on commit latency |

## 3. Cost, measured

### Engine level: prototype B against `main`

Same machine, each point in its own process.
- **Stored**: the whole store.
- **Written**: the process's `wchar`.
- **CPU**: the whole scenario.

The two git-only variants:
- `append` keeps a chunk open and rewrites it at each commit;
- `close` closes every chunk at each commit.

"main" is 6c3e74a, before #270 and #282: see the note at the top.

| Point | main | git-only `append` | git-only `close` |
|---|---|---|---|
| **SCALE_BUDGETS**: stored / written | 15.2 MB / 24.9 MB | 358 MB / 387 MB | 476 MB / 496 MB |
| SCALE_BUDGETS: CPU / peak heap / reload | 20.2 s / 117 MB / 245 ms | 231.6 s / 835 MB / 364 ms | 279.0 s / 2,667 MB / 308 ms |
| Length 10,000: stored / CPU | 1.3 MB / 2.3 s | 13.9 MB / 14.6 s | 3.6 MB / 8.9 s |
| Length 100,000: stored / CPU / peak heap | 12.6 MB / 21.0 s / 100 MB | 154 MB / 108 s / 163 MB | 287 MB / 149 s / 1,818 MB |
| Width 1,000: stored / CPU | 3.2 MB / 8.4 s | 100 MB / 61.6 s | 99 MB / 61.4 s |
| Depth 100: stored / CPU | 0.46 MB / 1.2 s | 2.2 MB / 5.0 s | 2.1 MB / 5.2 s |
| Data, 10 × 1 MiB: stored | 30 MB | — | **10 MB** |
| Data, 10 × 16 MiB (LFS): stored / CPU / peak heap | 496 MB / 9.5 s / 651 MB. **176 MB / 118 MB peak heap on `main` with #278 and #282** (#227's closing comment) | — | **176 MB / 8.1 s / 440 MB** |

At the budget scale there are about 4,800 commits. B's peak heap partly comes from its own tree
cache.

Where the cost bends:
- **Width**: the 1,000-entry `instances/` tree is rewritten at every commit, which grows with the
  square of the width.
- **Long logs**: with `close`, the `log/` tree gains an entry per commit; with `append`, the chunk
  blob is rewritten up to 1 MiB.
- **Store calls**: git-only does 7–15x the reads, reading HEAD trees and blobs back at each
  commit.

### Micro level: prototype A

Per commit, at 10,000 steps on the files backend:

| Shape | (iii) entry in the commit | Baseline: working folder, commit every K steps |
|---|---|---|
| Depth 1 | 1.46 ms / 639 B | K = 1: 12.7 ms; K = 10: 1.4 ms; **K = 100: 0.24 ms / 592 B** |
| Depth 10 | 2.8 ms / 1.05 KB | — |
| Depth 100 | 16.6 ms / 5.3 KB | K = 100: 0.45 ms |
| 1,000 siblings, flat | 5.0 ms / **24 KB** | K = 100: 0.85 ms / 840 B |
| 1,000 siblings, fanned out 32 × 32 | 2.2 ms / 2.2 KB | — |

- A commit costs about the sum of the sizes of the trees on the changed path: about 150 µs and
  45 bytes per tree level.
- Each loose-object write costs 0.4–0.5 ms on the files backend (a temp file, a rename, lstat
  checks). That is most of a step.
- With the files backend, live heap stayed flat at 40–60 MB through 20,000 commits. The mem
  backend holds every object: 660 MB at 400,000 objects.

### Object store: prototype C, per 100,000 commits

| Workload (depth / siblings / chunk) | Objects | Loose: content / on disk | Packed (`git repack -ad`) | Commit every 100 steps, packed |
|---|---|---|---|---|
| 1 / 1 / 100 entries | 700k | 1.49 GB / 3.97 GB | 126 MB (381 s) | 3.2 MB |
| 1 / 1,000 / 100 | 702k | 3.96 GB / 6.4 GB | 127 MB (802 s) | 3.3 MB |
| 10 / 1 / 100 | 1.6M | 0.53 GB / 6.7 GB | ~161 MB | — |
| 100 / 1 / 100 | 10.6M | 0.74 GB / 44 GB | ~800 MB | — |
| 3 / 1 / 1 MiB chunk | 900k | 8.5 GB / 12 GB | ~119 MB | 3.5 MB |

The rows at depth 10 and 100 and with the 1 MiB chunk were scaled linearly from 2k–20k commits.

How packing behaves:
- Snapshot rewrites, `run.json` rewrites and growing chunks delta almost perfectly: 851 MB loose
  becomes 12 MB packed.
- Wide trees delta well too.
- Chains of one-entry trees at depth 100 do not: they stay about 8 KB per commit even packed.
- `gc --aggressive` saves at most 20%.

webrun-vcs backends, CPU per commit and what 100,000 commits cost:

| Backend | CPU per commit | Store at 100,000 commits | gc |
|---|---|---|---|
| `vcs-store-files`, Node | 2.3 ms; 2.7 → 5.4 ms over 100k | 1.49 GB (identical bytes to git) | Yes: 126.4 MB packed, but 738 s single-threaded, about 2x git |
| `vcs-store-files` over the engine's DO SQLite FilesApi | 3.2 ms | ~1 GB, about 3.7M row writes | Yes, but freed pages are kept without `VACUUM` |
| `vcs-store-files`, OPFS (headless Chrome) | **183 ms wall** | — | Yes, but 117–156 s for 7–9k objects |
| `vcs-store-sql`, native schema | 1.5 ms; **19.4 ms at 1,000 siblings** | ~2 GB; ~17 GB at 1,000 siblings (1,028 rows per commit) | Prune only |
| `vcs-store-sql`, raw objects | 1.8 ms | 0.55 GB | Prune only |
| `vcs-store-mem` | 0.9 ms | 37 MB per 10k, in the heap | Prune only |

The OPFS figures come from runs of 1,000 commits. Every backend produced commit ids identical to
git's, and the git reference passes `fsck --strict`.

**What a commit per step costs at 100,000 history entries, in short:**
- 400k–700k objects;
- 1.5–4 GB on disk before packing, about 126 MB after;
- about 2.5–5 minutes of commit CPU on Node, and hours on OPFS;
- 6–12 minutes of repack;
- against 3.2 MB packed when the run commits every 100 steps.

Repacking 10,000 objects at a time costs about 1.6 ms per step amortised, which doubles the step.

## 4. webrun-vcs: what it offers, and its gaps

What it offers:
- **`FilesApi`**, with ranged `read`, streaming `write` and optional `append` and
  `createExclusive` (`vcs-utils/src/files/files-api.ts`).
- **`createMountedFilesApi`**, which can mount any FilesApi (`vcs-utils/src/files/mounted-files-api.ts:316`).
- **`createTreeFilesApi`**, a **read-only** FilesApi over a tree, commit or ref, with a directory
  LRU (`vcs-core/src/history/tree-files/tree-files-api.ts:133`; writes reject at `:340-371`).
  Mounted together, these two give read access to any commit today.
- **Staging** (`vcs-working-tree/src/staging/staging.ts:125-186`). An entry can be set from a blob
  id with no worktree. The cost of an edit depends on the store:
  - `GitStaging` rewrites the whole index file but reuses cache-tree nodes (`git-staging.ts:228-260`, `:446-466`);
  - the SQL and KV staging stores delete and reinsert every row on each edit (`vcs-store-sql/src/staging-store.ts:711-792`, `vcs-store-kv/src/kv-staging-store.ts:752-835`);
  - SQL, KV and mem rebuild every tree on `writeTree`.

  A staging is the wrong base for a commit per step: it is O(all files) per commit. A path-level
  tree edit over the parent tree is O(depth).
- **`Blobs.store(content, size?)`**: one pass with a size; without one it spools above 1 MiB. LFS
  has ranged reads and resumable partial appends (`vcs-transport-lfs/src/store.ts:16-59`).
- **Packing and gc in `vcs-store-files`**: `gc.ts`, `repack.ts`, `repack-geometric.ts`, MIDX and
  cruft packs. In SQL and mem, gc only prunes (`vcs-store-sql/src/gc-strategy.ts`,
  `vcs-core/src/gc/memory-gc-strategy.ts:38-42`). KV has no gc strategy.
- **Tree diff only as commands** (`vcs-commands/.../diff-plumbing-command.ts:146`). Ref and index
  write listeners do not say which paths changed.

**Candidate webrun-vcs tickets.** None is filed by this note: they wait for the decision below.
1. **Write a commit's objects as one small pack** (bulk check-in), with `repack-geometric` keeping
   the pack count down. It removes the per-object cost: a 4 KiB block on disk, about 25 ms on OPFS,
   about 37 rows on the DO store.
2. **A public `editTree(trees, base, edits)` in vcs-core.** Three private copies exist: vcs-commands
   `commit-command.ts:2861`, fast-import `treeSet`, and the engine's `applyChanges`. Add a
   tree-entry cache in `History` with it.
3. **A read-write `createOverlayTreeFilesApi`**: a base tree plus an overlay, with `commit()`. It is
   the writable twin of `createTreeFilesApi`, the shape prototype A built.
4. **`FilesApi.write` and LFS `put` take the size, or compute the oid while writing**, so large
   writes stop spooling twice and LFS stops needing two passes.
5. **A seekable blob read**, `Blobs.read(id, {start, length})`, aware of packs and deltas.
6. **An auto-maintenance entry point for History users.** `needsAutoGc` lives only in vcs-commands'
   `GcCommand`. Also: gc runs about 2x slower than git and is very slow on slow FilesApis.
7. **`compact` and `deltify` in `vcs-store-sql`** (no-ops, "Phase 5"), a KV gc strategy, and fixes
   to the native SQL schema: inline blobs uncompressed up to 256 KB, and one row per tree entry.
8. **Incremental staging edits in SQL and KV**: today one edit is O(N).
9. **A core `diffTrees(a, b, prefix)` iterator** and path-level change events.

Two follow-ups for the engine itself, also unfiled:
- the DO run store never reclaims pages after a gc;
- the engine never runs gc.

## 5. Interaction with the approved decisions

All four are merged on statewalker-fsm `main` (see the note at the top).

| Decision | Under git-only |
|---|---|
| **#243**, relative zero-padded instance ids (#281, layout 2) | Neutral to slightly simpler: smaller blobs, but the cost is in trees, not ids. Git-only would need fanned-out instance folders of 32–100 entries per tree. The configurable segment width from #243 could name those buckets (inference) |
| **#246**, open visits per run commit (#286), and **#247**, a summary of ended instances per run commit (#284) | **Harder.** Each is a new file per run commit (`history/visit-checkpoints.ts`, `history/ended-instances.ts`). With a commit per step, that is a new blob and a new tree entry at every step: the same quadratic growth of a folder that the `close` variant measured. It would need fan-out, or a file written only every N commits. Under the recommendation, unchanged |
| **#227 B**, large write content by reference, stored once as the run's object (#282, layout 3) | **Unnecessary under git-only**: content is a blob stored once, and the entry can reference the blob id. On `main` it already brings the stored copies down to two for distinct content (the working copy and the object). The one left is #274's subject |
| **#265**, `run.json` written only when it changes beyond its stamp (#288) | **Simpler.** Git deduplicates identical blobs, and with #288 `run.json` rarely changes, so most commits would add no `run.json` blob. Git-only adds nothing here |

## Decision needed

These are for the human, on [#780](https://github.com/statewalker/statewalker-root/issues/780).
They touch stored formats and the run layout.

1. **Not adopted (recommended).** Keep the working folder and the run-commit cadence. statewalker-fsm#274
   removes the remaining second copy of large data files. File the webrun-vcs candidates as low-priority
   tickets.
2. **Adopt in part.** Keep the working folder for the log, the snapshots and `run.json`, and the
   commit cadence. The working copy of a large data file that handlers write becomes a reference
   to the run's object, on every store.
   - This brings distinct content from two copies to one. The gain was not measured, since the
     sweep's files share one content.
   - It needs run layout 4: one format module, and readers for every layout.
   - It overlaps statewalker-fsm#274, which does the same on the SQL store without a format change.
   - File webrun-vcs tickets 2, 3 and 4 as the building blocks (an overlay FilesApi, `editTree`,
     size-aware writes).
3. **Adopt fully, later.** Git-only, with the entry in the commit, fanned-out trees and a pack per
   commit. This needs webrun-vcs tickets 1–4 and 6 first, a rewrite of the run layout, an
   alternatives change and new tests. Even with all of them it measured 6–7x the CPU and 66x the
   objects of today's commit every 100 steps. It also gives up per-entry durability, unless every
   resting point commits.
