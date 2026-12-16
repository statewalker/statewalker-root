# How can FSM run repositories grow large without being loaded into memory?

Asked by the human in the FSM orchestration session (spec
[#650](https://github.com/statewalker/statewalker-root/issues/650)) on 2026-12-16, after the
run-object measurements of
[statewalker-fsm#392](https://github.com/statewalker/statewalker-fsm/issues/392) showed that "a run
whose packed repository nears 128 MB cannot be restarted in another object". Read on 2026-12-16 from
the code: webrun-vcs `main` (paths below `packages/`, marked **V**) and statewalker-fsm `main` after
#404 and #406 (paths below `packages/fsm.process/src/`, marked **F**). Statements marked
**(inference)** are this note's reasoning, not something the code shows.

## Question

FSM runs keep their history as a git repository through webrun-vcs, on a FilesApi; on Cloudflare
that FilesApi is the Durable Object's SQLite (`fs_entries`, `fs_extents`), and the object has a
128 MB memory limit while its storage holds gigabytes. Where does a large repository get loaded
into memory, and how can it be worked with in bounded memory? The human also asked for the pros
and cons of one option: a temporary store that keeps about 1 MiB of a file in memory and
overflows the rest to a persistent FilesApi (below, "A spill buffer").

## Answer in short

The limit is memory, not storage, and webrun-vcs is already streaming almost everywhere. The
whole-repository loads are a few FSM paths around **bundles** (archive, reload, Restart from here
across objects) and two webrun-vcs defaults sized for a desktop. Streaming the bundle paths,
carrying LFS objects beside the pack, and passing a memory profile make a run's size bounded by
the object's storage instead of its memory. A spill buffer is the right tool where bytes must be
read twice or their size is unknown; it is not needed where a stream can go straight to its
destination, and it is already built into webrun-vcs at the object level (`putUnsized`).

## What already streams (webrun-vcs)

| Area | Behaviour | Memory | Where |
|---|---|---|---|
| Pack reads | Ranged FilesApi reads through 64 KiB windows; one window cache for all packs, 32 MiB cap; ranges over 256 KiB streamed, not cached. `.idx` and `.rev` read whole at open | O(objects) index + bounded | V `vcs-core/src/pack/pack-file.ts:296-321, :1187-1203` |
| Blob reads | ≤1 MiB as one buffer, larger streamed from the inflater; `Blobs.load` is an `AsyncIterable` | O(1 MiB) | `pack-file.ts:24-29`; `vcs-core/src/history/blobs/blobs.ts:57-63` |
| Objects of unknown size | `putUnsized`: up to `spoolThreshold` (1 MiB) in memory, the rest spooled to the store's temporary storage (`tmp_obj_*`), then stored | O(1 MiB) | V `vcs-core/src/history/objects/git-objects.impl.ts:510-560`; `vcs-store-files/src/storage/loose/files-staging-store.ts:219` |
| Pack writing, repack, gc | `writePack` streams in 64 KiB chunks; repack is `listObjects` → `writePack` → install, "no pack is held in memory" | O(objects) metadata | V `vcs-core/src/pack/write-pack.ts:1-19`; `vcs-store-files/src/repack.ts:1-10` |
| Pack import | Incoming stream spooled to `tmp_pack_*`, indexed in one pass, ~80 bytes per entry | O(objects) + 32 MiB base cache | V `vcs-core/src/pack/index-pack.ts:1-18, :90-94` |
| LFS | Put hashes while streaming to a temporary file then moves it; read is a true range | streamed | V `vcs-transport-lfs/src/files-store.ts:112-186` |
| SQL FilesApi | Writes stream into 256 KiB extents of a new file id; reads seek by extent; move is metadata, copy is `INSERT … SELECT` | streamed (but see gap 9) | F `durable-object/sql-store.ts:210-320, :389-455` |
| Transport | Fetch streams the pack into `importPack`; shallow (`deepen*`) and partial (`filter=blob:none`) fetch; lazy fetch of missing objects (`createObjectPromisor`, v2 `promisor-remote`); push streams `exportPack` | streamed | V `vcs-transport/src/fetch-client/fetch-pack.ts`; `vcs-core/src/history/objects/object-promisor.ts` |

## Where whole things are loaded (the gaps)

| # | Gap | Where | Ticket |
|---|---|---|---|
| 1 | `RunVcs.bundle`/`unbundle` and `RunCopy.bundle` are `Uint8Array`; `writeBundle` collects the pack (`readAll(writePack(…))`) and copies it again with the header, so the sender holds about 2× the pack. #404 streams the copy over HTTP, but both ends still hold the bundle | F `adapters/vcs/bundle.ts:113-118`; `history/repository.ts`; `debug/restart-across.ts:64, :146` | statewalker-fsm#410 |
| 2 | `writeBundle` searches deltas with the default 256 MiB window; the pack set's delta-base cache defaults to 96 MiB. Both are larger than the object; the FSM passes no limits | F `bundle.ts:114`; V `write-pack.ts:975`, `pack-set.ts:249` | webrun-vcs#954, statewalker-fsm#412 |
| 3 | `writeBundle` reads each LFS object whole and stores it again as a loose git blob in the source repository (memory per object and a lasting duplicate) | F `bundle.ts:107` | statewalker-fsm#411 |
| 4 | `readBundle` reads each LFS blob whole before `lfs.put`, and checks out the head's files whole | F `bundle.ts:159-160, :172` | statewalker-fsm#411, #413 |
| 5 | The archive holds the bundle, then reads the stored copy back whole to check its length; reload reads it whole | F `history/archive.ts:91-95, :123` | statewalker-fsm#410 |
| 6 | Restart in one object, `read(commit, path)` of an LFS file and `bundleRun`'s working files read large files whole; `storeObject` reads an LFS source twice (hash, then put) and retries if it changed | F `history/alternatives.ts`; `adapters/vcs/webrun-vcs.ts:328-339, :434-439`; `debug/restart-across.ts` | statewalker-fsm#413 |
| 7 | Run repositories are never repacked: all objects stay loose (one stored file each) | no gc/repack call in F | statewalker-fsm#414 |
| 8 | A delta-resolved blob is held whole, also for a range read | V `pack-file.ts:30-35`; `history/blobs/read-blob-range.ts:1-7` | webrun-vcs#954 (optional part) |
| 9 | `sqlRunStore` returns up to 8 MiB of a ranged read in one query (`wholeReadLimit`); `append` takes one buffer and is not forwarded by the FSM's `scopedFiles` | F `durable-object/sql-store.ts:228-236, :466-514`; `adapters/vcs/webrun-vcs.ts:90-109` | statewalker-fsm#412 |
| 10 | vcs-commands' own `bundle create`/`unbundle` are whole-buffer: no streaming bundle reader or writer to reuse | V `vcs-commands/src/commands/bundle/bundle-create-command.ts:355-364`; `bundle-verify.ts:32-55` | webrun-vcs#952 |
| 11 | Restore checkpoints are bounded by count, not bytes | F `history/restore-checkpoints.ts:43-44` | statewalker-fsm#412 |
| 12 | A restart across objects always ships the full history, though partial and lazy fetch exist | F `debug/restart-across.ts` | statewalker-fsm#415 (design) |

## Options

1. **Stream the bundles** (gaps 1, 5, 10). Write the header, then pipe `writePack` into the
   archive file or the HTTP body; read the header from the stream and hand the rest to
   `importPack`, which already spools to the FilesApi. Verify the archive by hashing and counting
   while writing. Memory: O(window) per bundle, whatever the repository size.
2. **Carry LFS objects beside the pack** (gaps 3, 4). A section per object (oid, size, bytes),
   streamed from `lfs.read` into `lfs.put`. Sizes and hashes are known, so nothing needs
   spilling, and the source repository stops gaining blob copies of LFS files.
3. **A memory profile for 128 MB hosts** (gaps 2, 8, 9, 11). One option bag in webrun-vcs with a
   preset (about 16 MiB base cache and delta window; no delta search over 1 MiB, which matches
   the FSM's LFS threshold), a ~1 MiB whole-read limit in `sqlRunStore`, a byte budget for
   restore checkpoints.
4. **Read large files as streams or ranges** (gap 6), and store LFS objects with one read of the
   source (through a spill buffer, below).
5. **Repack** run repositories at run end and at a bounded cadence on long runs (gap 7), sliced
   by the pacer so a repack fits an event's CPU.
6. **Fetch instead of copy** (gap 12): the alternative's object clones shallowly (the commit at
   the stamp, the log after it) and fetches older objects lazily from the original's object over
   git's protocol. Restart cost becomes O(working set) instead of O(history). A design question
   (archived originals, completeness before archive); prototype first.

Options 1–3 remove the 128 MB packed-repository limit; 4–6 make large runs cheaper.
**(inference)** With 1–3 in place a run is bounded by the object's SQLite storage (10 GB per
object on Cloudflare) and by CPU per event, not by memory.

## A spill buffer: pros and cons

The option: a temporary store (a FilesApi, or a buffer object over one) that keeps the first
~1 MiB of a file in memory and overflows the rest to a persistent FilesApi, so a large blob can be
built, measured, hashed and re-read without holding it.

**What exists already.** webrun-vcs does exactly this for git objects of unknown size:
`GitObjects.putUnsized` keeps up to `spoolThreshold` (1 MiB) and spools the rest through
`StagingBlobStore.spool` (`SpooledContent`: `size`, re-readable `read()`, `dispose()`), because a
git id hashes the size first (`blob <size>\0…`). `writePackSplit` and index-pack have their own
spools (`tmp_pack_*`). What is missing is one reusable helper for callers outside the object store
(webrun-vcs#953).

**Pros**

- **Bounded memory for content of unknown size.** Anything that needs the size or hash before the
  bytes (a git object header, an LFS pointer, a `Content-Length`, a bundle section length) can be
  built from a single pass over the source.
- **One read of the source.** The FSM's `storeObject` hashes an LFS file by reading it twice and
  retries when the file changed between the reads; spilling once removes both the second read and
  the race.
- **Small content stays fast.** Under the threshold nothing touches storage, which is the common
  case (log chunks and most data files are under 1 MiB).
- **No extra copy at the end when spill and destination share a FilesApi.** On `sqlRunStore`,
  `move` rewrites entries only, so spilling into a temporary path and moving it into place
  (`tmp_obj_*` → object, `lfs/tmp` → `lfs/objects`) writes each byte once, as git does with
  `finalize_object_file`.
- **Re-readable.** Several consumers can read the spilled bytes (hash, then store; verify, then
  import).
- **One abstraction for many places.** The same helper serves object storage, LFS puts, bundle
  sections and run copies, instead of each path reimplementing a spool.

**Cons**

- **Write amplification when the destination is elsewhere.** Spilling to the object's SQLite
  then copying to another store (R2, another object, an HTTP body) writes the bytes twice; on
  Durable Objects storage writes are billed and count toward the storage limit. Where a stream
  can go straight to its destination (the bundle stream, LFS sections of known size), a spill
  adds cost and nothing else.
- **Temporaries leak on eviction.** A Durable Object can be evicted mid-spill; the temporaries
  stay. A sweep of stale temporaries at object start (as `sweepStale` does for staging) is
  required, inside `blockConcurrencyWhile` with the rest of resume.
- **CPU per event.** Spilling and re-reading cost CPU in the same event; a very large spill must
  be sliced across events like any other long work (the pacer), or it hits the 30 s limit.
- **It does not help random access.** Delta application needs random access to its base and
  builds its result in memory; a spill makes the base re-readable by range but does not stream
  the result (gap 8 needs a streaming delta applier or the existing "no delta search over 1 MiB"
  rule).
- **SQL store details.** Reads of a spilled file are still bounded by `wholeReadLimit` (gap 9),
  and a long read fails if the file is replaced while read; a spill must be private to its
  writer until moved.
- **Not a fix for whole-buffer APIs.** If an interface takes `Uint8Array` (today's
  `RunVcs.bundle`), spilling inside it still ends in one buffer; the interface has to become a
  stream first (option 1).

**Recommendation (inference).** Build the spill buffer as a small, reusable helper
(webrun-vcs#953) and use it where bytes must be read twice or their size is unknown: LFS puts of
unknown hash (statewalker-fsm#413), objects of unknown size (already done), and receiving a
stream whose consumer needs a size first. Spill into the same FilesApi as the destination so the
final step is a move. Do not put it in the bundle and run-copy paths: stream those end to end
(option 1), with LFS sections of known size (option 2).

## Tickets

- webrun-vcs: [#952](https://github.com/statewalker/webrun-vcs/issues/952) streaming bundles,
  [#953](https://github.com/statewalker/webrun-vcs/issues/953) spill buffer,
  [#954](https://github.com/statewalker/webrun-vcs/issues/954) memory profile.
- statewalker-fsm: [#410](https://github.com/statewalker/statewalker-fsm/issues/410) stream run
  bundles (after webrun-vcs#952), [#411](https://github.com/statewalker/statewalker-fsm/issues/411)
  LFS objects beside the pack (after #410),
  [#412](https://github.com/statewalker/statewalker-fsm/issues/412) memory profile,
  [#413](https://github.com/statewalker/statewalker-fsm/issues/413) streams and ranges for large
  files, [#414](https://github.com/statewalker/statewalker-fsm/issues/414) repack,
  [#415](https://github.com/statewalker/statewalker-fsm/issues/415) design: restart without
  copying the history.
