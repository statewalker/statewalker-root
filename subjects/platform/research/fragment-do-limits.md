# How many FragmentDO+facet pairs can each host start, and how does a cluster spread them?

Research for `statewalker/statewalker-root#974`, measured on 2026-12-20. The prototype is
`experiments/fragment-do/` in statewalker/statewalker-platform#500 (draft, not for merging). Its
`results/` folder holds every run quoted here. Statements marked **(inference)** are this note's
own reasoning, not a measurement.

## Question

A generic Durable Object class, `FragmentDO`, is deployed once. Each of its objects loads one
fragment's server half with **one** Worker Loader dynamic worker and runs it in a facet. The app
runtime's object loads one more: the core plus every runtime half of the repository version. Does
this work on workerd, CellB on Node and CellB in the browser? How many object+facet pairs can each
host start? What does each pair cost? What happens when the objects spread over several nodes that
share one bucket?

## Setup

- **Machine:** one cloud container, 4 cores and 15 GB of memory. The runners kill a host whose
  processes pass 11 GB (PSS), so the container survives. Such a stop is marked **cap**: it is the
  runner's limit, not the host's.
- **Versions:** workerd 1.20261210.1; CellB 0.29.0 at cellb.dev `7ab9010` (the platform's vendored
  copy); Chromium 1243 (Playwright's); RustFS 1.0.3.
- **The fragment:** `org.example.counter`, a real platform fragment built alone with
  `build-fragment.mjs`. Its server half is a counter in SQLite, `burn`, `write`, and an alarm. Its
  runtime half is one adapter that calls its instance. Each FragmentDO's dynamic worker is the
  646 KiB vendor map (core.kernel, core.app-runtime, core.host.workerd/worker, l10n, workbench)
  plus the archive.
- **Memory** is the PSS of the host's processes: the workerd process, the Node process (CellB's
  worker threads included), or every Chromium process. A Dedicated Worker has no
  `performance.memory`, so the page heap would miss the host.
- **CellB needs a local patch** (`patch-cellb-500.mjs`, measurement only):
  - [cellb.dev#500](https://github.com/statewalker/cellb.dev/issues/500): `facets.abort` keeps
    the old class. Without the patch, CellB fails at the first code change:
    `results/cellb-without-500-fix.txt`. In the browser, the patch must **close** the old facet's
    host, not restart it, or the new class gets `SQLITE_BUSY: database is locked`.
  - [cellb.dev#501](https://github.com/statewalker/cellb.dev/issues/501) (new): CellB's browser
    Worker Loader does not link a static bare import of a module in the map, which workerd
    resolves. The first install fails with `Failed to resolve module specifier
    "@statewalker/core.kernel"`.

## The scenario: OK on all three hosts

`scenario.mjs` passes on workerd, CellB on Node and CellB in the browser (`results/scenario-*.txt`):

- create a runtime, upload the archive, install it, and call it: one dynamic worker in the
  runtime object (`runtime@1`) and one in the instance object (`org.example.counter@<hash>`);
- restart the host: the counter is kept, and an alarm armed in the facet fires through its
  supervisor;
- upload v2: both supervisors restart their facets, and the counter and the facet's own table stay;
- remove the fragment, unload it, then reinstall it: the data is kept;
- keyed instances `:k1` and `:k2`: each has its own object and counter on one code id, and k2's
  alarm fires in k2 only.

Two details the prototype had to settle:
- workerd answers no `alarm()` over a facet's stub, so the supervisor calls the facet's
  `call("alarm")`.
- Keyed instances share one dynamic worker, so its env can't name one supervisor. The facet
  passes its own `ctx.id` to `Alarms`.

| | workerd | CellB on Node | CellB in browser |
|---|---|---|---|
| create runtime (first facet) | 88 ms | 209 ms | 218 ms |
| install (runtime facet restarts) | 59 ms | 452 ms | 174 ms |
| first call (instance facet starts) | 63 ms | 337 ms | 125 ms |
| warm call | 11 ms | 19 ms | 24 ms |
| cold read after a host restart | 125 ms | 405 ms | 341 ms |

## Limits on one host

### Many pairs, one code (N keyed instances of one fragment)

32 calls in flight. "Start" is the time to start the step's new pairs. "Warm" calls back a sample
of 200 started pairs.

| pairs | workerd: start s, pairs/s, MB | CellB Node: start s, pairs/s, MB | browser: start s, pairs/s, MB |
|---|---|---|---|
| 100 | 0.6, 147, 217 | 1.3, 70, 676 | 2.9, 31, 458 |
| 1,000 | 3.6, 140, 630 | 30, 17, 2,643 | 29, 17, 823 |
| 2,500 | 10.7, 140, 950 | 325, 5, 8,261 | 158, 9, 1,331 |
| 5,000 | 21, 118, 965 | **cap** at 2,501 (11.3 GB) | 480, 5, 2,192 |
| 10,000 | 22, 114, 973 | – | 1,043, 2, 3,800 |
| first failure | none at 10,000 | cap: 11 GB before 5,000 | none at 10,000 |
| warm p50 / p99 at the top | 82 / 96 ms | 2,827 / 5,901 ms (2,500) | 202 / 284 ms |
| memory per pair | ~480 KB, then flat | 2–3 MB, growing | ~350–410 KB |

- **workerd** evicts idle objects while the burst runs, so its memory stays flat near 1 GB from
  5,000 pairs on. Afterwards it keeps most of it: 973 → 807 MB after 120 s idle.
- **CellB on Node** puts every facet of one code id in one worker thread, so the calls queue
  (first-call p99 14 s at 2,500). Each idle pair keeps its SQLite open. Idle, it frees memory:
  2,778 → 860 MB within 60 s (`limits-cellb-one-codes.txt`, a 1,000-pair run).
  **(inference)** About 2 MB per pair is SQLite's default page cache of the supervisor's and the
  facet's connections, which `closeDatabaseAfterMs` would release.
- **CellB in the browser** has no failure but slows down steadily, to 2 pairs/s at 10,000, with
  first calls at 13 s.

### Many pairs, many codes (N fragments that differ by a constant, one object each)

The marketplace case: every pair is a new code id, so a new dynamic worker with its own copy of
the vendor map.

| codes | workerd: start s, MB | CellB Node: start s, MB | browser: start s, MB |
|---|---|---|---|
| 10 | 0.45, 172 | 2.4, 894 | 0.9, 419 |
| 100 | 4.0, 702 | 17.6, 4,106 | 8.3 (failed at 52) |
| 250 | 6.9, 1,577 | 33.5, 7,185 | – |
| 500 | 11.7, 3,009 | **cap** at 251 | – |
| first failure | **751–850 codes**: workerd aborts, `V8 fatal error … JavaScript heap out of memory` (SIGABRT), at 4.3–5.3 GB | cap: 11 GB after 250 codes | 52nd code: `SQLITE_CANTOPEN`, 3 calls of 90; host up |
| memory per code | ~6 MB | ~28–58 MB (one worker thread each) | ~3.4 MB |
| pairs/s | 21–23 | 4–5 | 11 |

- **workerd** breaks on the V8 heap, not on the machine's memory. Two runs died between 751 and
  1,000 codes. **(inference)** Each code costs about 6 MB because each one evaluates its own copy
  of the 646 KiB vendor map. A smaller vendor map, or code ids shared across fragments, raises
  this limit; the object count does not.
- **CellB on Node** starts one worker thread per code id. Idle, it gives back little (3.2 → 2.3 GB
  after 120 s): the threads stay.
- **CellB in the browser** runs loaded code in the tab's own worker, with no isolates. With 32
  calls in flight it failed with `SQLITE_CANTOPEN` while the OPFS pool grew. With 8 in flight,
  500 codes passed (below).

### The realistic load: 500 fragments in one app runtime, one host

All 500 fragments are in the repository and installed in one runtime, so the runtime's one
dynamic worker holds every archive. Each fragment is called through its command, adapter to
instance, with 8 calls in flight (`results/runtime500-*.txt`).

| fragments | workerd: restart ms, warm p50, MB | CellB Node: restart ms, warm p50, MB | browser: restart ms, warm p50, MB |
|---|---|---|---|
| 50 | 87, 48, 434 | 416, 57, 1,882 | 222, 93, 591 |
| 100 | 106, 38, 752 | 483, 76, 3,288 | 497, 38, 808 |
| 250 | 118, 42, 1,669 | 847, 117, 7,391 | 433, 112, 1,394 |
| 500 | 169, 86, 3,198 | **cap** (would need ~14 GB) | 1,353, 162, 2,184 |
| result | all 500 answer | fails before 500 on 15 GB | all 500 answer |

"restart" is the runtime facet's start on the new repository version with N archives.

**An application runtime under 500 fragments fits on one workerd (3.2 GB) and in one browser tab
(2.2 GB). It does not fit on one CellB-on-Node host of this size:** about 28 MB per fragment, one
worker thread per code id. That host needs either distribution (below) or one isolate shared by
many code ids.

### Cold start, CPU, dynamic workers in flight

| | workerd | CellB on Node | browser |
|---|---|---|---|
| new pair, same code (median of 5) | 8–10 ms | 18–20 ms | 30 ms |
| new pair, new code | 39–47 ms | 108–286 ms | 137 ms |
| two objects burning 500 ms, same code | 1,001 ms: serial | 1,003–1,008 ms: serial | 1,001 ms: serial |
| the same, different codes | 1,001 ms: serial | 503 ms: **parallel** | 1,001 ms: serial |
| k distinct dynamic workers in flight from one object (k = 4, 10, 11, 50, 200) | all pass; 200 in 1.4 s | all pass; 200 in 7.5 s | all pass; 200 in 0.86 s |

Cloudflare refuses an 11th dynamic worker in flight from one object, and a 5th from one request.
No local host enforces either limit, so local runs can't catch code that breaks them.

## A cluster over one RustFS bucket

`cluster.mjs`: 3 or 4 nodes share an S3 bucket on RustFS. Their ownership leases and the objects'
pages live in the bucket. A call is routed to the owner over workerd's cluster protocol: the
workerd cluster port, or CellB's relay for a tab. The load goes round-robin over the nodes, in
batches of 20 calls: one fragment installed, 300 keyed pairs, then 60 pairs of 60 codes. Then one
node leaves cleanly (SIGTERM, or a tab's runtime closed) and another is killed (SIGKILL), and every
pair is called again (`results/cluster-*.txt`).

| | workerd ×3 | CellB ×3 | mixed: 2 workerd + 1 CellB | CellB ×2 + 2 browser tabs |
|---|---|---|---|---|
| objects per node | 120 / 120 / 120 | 120 / 120 / 120 | 120 / 120 / 120 | 100 / 100 / 100 / 60 |
| memory per node for 120 objects | 237–281 MB | 937–1,104 MB | workerd 248–289, CellB 969 MB | CellB 886–1,085; Chromium (2 tabs) 751 MB |
| 300 pairs started in | 3.0 s | 28 s | 7.7 s | 45 s |
| clean leave | data kept, objects move | data kept | 20 of 300 calls failed: `Network connection lost` | data kept (tab closed) |
| after a SIGKILL | the dead node's objects fail until its lease runs out | `The Durable Object owner is currently unreachable` | `Network connection lost` | `owner is currently unreachable` |
| every pair answers again | 21 s | 33 s | 21 s | 22 s |

- **Placement is by entry node.** An object starts on the node whose Worker first called it.
  Round-robin entry gives an even spread, but nothing rebalances it: one batch of 50 codes entering
  one node put 51 code ids there and 1 on another (the first workerd run).
- **The browser tab is a full node.** It owns objects that the server nodes call, and calls theirs,
  through the page server's relay (`attachClusterBridge`) and its S3 proxy (`signAs`). It hands
  them over when its runtime closes. When the tab dies, the server nodes take its objects after
  the 20 s lease. The platform's `serveBrowserHost` has no bucket option, so the prototype runs its
  own tab host (`hosts/cellb-cluster-host.mjs`).
- **Mixed clusters work after two fixes in the configuration:**
  - workerd's wrangler.json mode refuses `worker_loaders`, so its nodes use the Cap'n Proto config
    with the disk service named `do-storage`;
  - workerd's service must carry the wrangler `name`, or CellB answers `Worker "fragment-do" not
    found`.

  The 20 failed calls after a workerd node left came from the CellB node routing to the departed
  node. **(inference)** It keeps a stale route until it rereads the owner from the bucket.
- In the cluster tables, "code ids" counts running facets, so a moved object that only the probe
  has woken counts none. The object counts are exact.

## What follows (for step 2, after reading)

- **(inference)** The cost per fragment is the code, not the object. workerd holds 10,000 objects
  of one code in 1 GB, but about 6 MB per distinct code. CellB on Node holds about 28 MB per code
  and 2–3 MB per open object. The levers are:
  - a smaller vendor map in each fragment's worker;
  - CellB sharing one isolate across code ids;
  - closing idle facets' databases.
- One runtime of fewer than 500 fragments fits on workerd and in a tab. On CellB on Node it needs
  distribution today, and a cluster over one bucket spreads it evenly when calls enter
  round-robin.
- Re-test CellB once cellb.dev#500 and #501 are fixed, without `patch-cellb-500.mjs`.
