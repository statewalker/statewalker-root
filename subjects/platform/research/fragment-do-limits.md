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
| create runtime (first facet) | 88 ms | 238 ms | 255 ms |
| install (runtime facet restarts) | 70 ms | 200 ms | 157 ms |
| first call (instance facet starts) | 68 ms | 132 ms | 112 ms |
| warm call | 11 ms | 24 ms | 24 ms |
| cold read after a host restart | 151 ms | 316 ms | 339 ms |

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
| first failure | **in the batch of codes 751–1,000**: workerd aborts, `V8 fatal error … JavaScript heap out of memory` (SIGABRT), at 4.3 GB measured last, 5.3 GB peak | cap: 11 GB after 250 codes | 52nd code: `SQLITE_CANTOPEN`, 3 calls of 90; host up |
| memory per code | ~6 MB | ~28–58 MB (one worker thread each) | ~3.4 MB |
| pairs/s | 21–23 | 4–5 | 11 |

- **workerd** breaks on the V8 heap, not on the machine's memory. The committed run died in the
  batch of codes 751–1,000 (an earlier run, not kept, died after 850). **(inference)** Each code costs about 6 MB because each one evaluates its own copy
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
worker thread per code id. A cluster does not split one runtime's fragments over nodes (below), so that host
needs one isolate shared by many code ids, or fewer bytes per code.

### Cold start, CPU, dynamic workers in flight

| | workerd | CellB on Node | browser |
|---|---|---|---|
| new pair, same code (median of 5) | 10 ms | 18–20 ms | 30 ms |
| new pair, new code | 41 ms | 108–286 ms | 137 ms |
| two objects burning 500 ms, same code | 1,001 ms: serial | 1,003–1,008 ms: serial | 1,001 ms: serial |
| the same, different codes | 1,001 ms: serial | 503 ms: **parallel** | 1,001 ms: serial |
| k distinct dynamic workers in flight from one object (k = 4, 10, 11, 50, 200) | all pass; 200 in 1.4 s | all pass; 200 in 7.5 s | all pass; 200 in 0.86 s |

Cloudflare refuses an 11th dynamic worker in flight from one object, and a 5th from one request.
No local host enforces either limit, so local runs can't catch code that breaks them.

## The alternative: a fragment as a plain Dynamic Worker

The same limits with no Durable Object and no facet (`limits.mjs --dw`,
`results/limits-<host>-one-codes-dw.txt`). The fragment's server half runs in a stateless Worker
Loader entrypoint, code id `dw:<fragment>@<hash>`, called from the Worker's fetch. It has the same
vendor map plus archive. A key is a Map inside the one worker, not another object, so "one code,
N keys" is one dynamic worker.

| | workerd: DO+facet / DW | CellB on Node: DO+facet / DW | browser: DO+facet / DW |
|---|---|---|---|
| 10,000 keys of one code: memory | 973 MB / **223 MB** | cap before 5,000 / **559 MB** | 3,800 MB / **475 MB** |
| the same: calls/s | 114 / **5,318** | 5 (at 2,500) / **4,157** | 2 / **6,464** |
| new key, same code | 10 ms / 1 ms | 18 ms / 2 ms | 30 ms / 1 ms |
| new code (first answer) | 41 ms / 22 ms | 108–286 ms / 256 ms | 137 ms / 16 ms |
| memory per distinct code | ~6 MB / **~4.3 MB** | ~28–58 MB / ~26–34 MB | ~3.4 MB / **~0.5 MB** |
| distinct codes, first failure | 751–1,000: V8 OOM / **1,251–2,500**: workerd exits (code 1) at 5.4 GB | cap after 250 / cap between 250 and 500 | 52 (`SQLITE_CANTOPEN`, 32 in flight) / **none at 10,000** (4.8 GB) |

- **Per object, a DW is almost free. Per code, it saves little except in the browser.** Without
  the DO, the facet and their two SQLite connections, keys cost nothing. A distinct code still
  costs its own isolate and vendor map:
  - workerd: 4.3 MB instead of 6 MB;
  - CellB on Node: a worker thread either way, so no saving;
  - the browser: a Blob-URL module graph in the tab's realm, about 0.5 MB.
- **What a DW does not give** **(inference)**:
  - durable state: its memory goes with the isolate, so state would need a DO, D1 or R2 anyway;
  - alarms, and one serialized instance per key;
  - isolation between keys.

  And Cloudflare allows only 10 distinct dynamic workers in flight per Durable Object and 4 per
  request. A runtime object that calls its fragments as DWs would hit that limit, while one
  FragmentDO per fragment holds one each.
- **(inference)** The comparison points at the code, not the DO+facet pair, as the cost to cut. A
  fragment whose server half keeps no state could run as a DW beside the DO+facet ones. The
  limiting resource in both shapes is distinct code ids per isolate host.

## A cluster over one RustFS bucket

`cluster.mjs`: 3 or 4 nodes share an S3 bucket on RustFS. Their ownership leases and the objects'
pages live in the bucket. A call is routed to the owner over workerd's cluster protocol: the
workerd cluster port, or CellB's relay for a tab. Each run does the following, and every pair is
called again after each node loss (`results/cluster-*.txt`):

1. One fragment is installed and called through every node.
2. 300 keyed pairs and 60 pairs of 60 codes, entered **directly** (`/admin/burst`), round-robin
   over the nodes in batches of 20.
3. 60 fragments installed in **one runtime** and called through its commands, each call entering
   a different node.
4. One node leaves cleanly (SIGTERM, or a tab's runtime closed).
5. Another node is killed (SIGKILL).

| | workerd ×3 | CellB ×3 | mixed: 2 workerd + 1 CellB | CellB ×2 + 2 browser tabs |
|---|---|---|---|---|
| direct entry: objects per node | 120 / 120 / 120 | 120 / 120 / 120 | 120 / 120 / 120 | 100 / 100 / 100 / 60 |
| memory per node for those 120 | 239–276 MB | 927–1,069 MB | workerd 247–288, CellB 1,000 MB | CellB 901–1,176; Chromium (2 tabs) 724 MB |
| 300 pairs started in | 3.1 s | 29 s | 7.8 s | 48 s |
| **one runtime's 60 fragments** | **60 / 0 / 0**: all on the runtime's node (653 MB vs 250) | failed: the runtime did not take the new repository version | **60 / 0 / 0** on the runtime's workerd node | failed, as on CellB ×3 |
| clean leave | data kept, objects move | data kept | 20 of 300 calls failed: `Network connection lost` | data kept (tab closed) |
| after a SIGKILL | `Network connection lost` until the lease runs out | `The Durable Object owner is currently unreachable` | `Network connection lost` | `owner is currently unreachable` |
| every pair answers again | 21 s | 39 s | 21 s | 30 s |

- **Placement is by the first caller's node, and nothing rebalances it.** Calls entering the
  nodes round-robin spread the objects evenly. One runtime's fragments do not spread: the
  runtime's adapters call them all from the runtime's one facet, so every FragmentDO starts on the
  runtime's node. With 60 fragments, that node held 653 MB and the others 250 MB. **A cluster
  therefore spreads many runtimes (and keyed instances called from outside), not one runtime's
  fragments.** **(inference)** Only one runtime was tested. Spreading one runtime would need the supervisor to place a fragment's object on
  another node, which workerd's cluster does not offer.
- **CellB clusters fail at the runtime's second code change.** After the repository upload (the
  runtime's second code id), `install` answered `No fragment or feature` for 60 s on CellB ×3 and
  on CellB with tabs. This happened with the local #500 patch, which a single CellB host passes
  four times in the scenario. Not diagnosed: re-test once cellb.dev#500 is fixed.
- **The browser tab is a full node.** It owns objects that the server nodes call, and calls theirs,
  through the page server's relay (`attachClusterBridge`) and its S3 proxy (`signAs`). It hands
  them over when its runtime closes. When the tab dies, the server nodes take its objects after
  the lease. The platform's `serveBrowserHost` has no bucket option, so the prototype runs its own
  tab host (`hosts/cellb-cluster-host.mjs`).
- **Mixed clusters work after two fixes in the configuration:**
  - workerd's wrangler.json mode refuses `worker_loaders`, so its nodes use the Cap'n Proto config
    with the disk service named `do-storage`;
  - workerd's service must carry the wrangler `name`, or CellB answers `Worker "fragment-do" not
    found`.

  The calls that failed after a workerd node left came from the CellB node routing to the departed
  node. **(inference)** It keeps a stale route until it rereads the owner from the bucket.
- In the cluster tables, "code ids" counts running facets, so a moved object that only the probe
  has woken counts none. The object counts are exact.

## Why CellB on Node costs more, and a fix measured

Filed as [cellb.dev#502](https://github.com/statewalker/cellb.dev/issues/502). In summary:

- **A worker thread per code id.** A bare Node worker thread costs 0.1–0.6 MB. One that imports
  CellB's isolate entry (`node-entry.bundle.mjs`, 544 KB) costs about 17 MB before any loaded
  code. The browser host loads code in its own realm, so it never pays this.
- **Measured fix: in-realm loading on Node.** With a local edit (`CELLB_IN_REALM=1` in
  `patch-cellb-500.mjs`), CellB on Node passes the scenario (that run was not kept), and the cost per code drops from
  ~28–58 MB to **~6–10 MB**: 1,121 MB at 100 codes (`results/limits-cellb-in-realm.txt`). The
  costs: no isolation between codes, and CPU work of different codes runs serially (1,001 ms
  against 503 ms isolated).
- **In-realm is not yet enough for a 500-fragment runtime.** At 500 codes it holds 3.8 GB, but
  warm calls take 622 ms (p50) and new pairs start at 4/s. At code 751 the host stops answering
  (180 s timeout, host up). Memory stops being the limit; the one thread becomes it.
- **About 2 MB per open object, either way.** In-realm it is still 1.8–2.3 MB per pair, freed
  only after an idle minute. **(inference)** Each object's open SQLite connection and its page
  cache cause it.
- **Throughput falls as objects accumulate:** 4–5 pairs/s at 2,500 objects of one code, isolated
  or in-realm. Not profiled.
- **Fix options** (in #502):
  - an isolate pool with many code ids per thread;
  - an in-realm mode for trusted code;
  - a lighter isolate entry;
  - closing idle databases;
  - a profile of the per-call path.

## What follows (for step 2, after reading)

- **(inference)** The cost per fragment is the code, not the object. workerd holds 10,000 objects
  of one code in 1 GB, but about 6 MB per distinct code. CellB on Node holds about 28 MB per code
  and 2–3 MB per open object. The levers are:
  - a smaller vendor map in each fragment's worker;
  - CellB sharing one isolate across code ids;
  - closing idle facets' databases.
- One runtime of fewer than 500 fragments fits on workerd and in a tab. On CellB on Node it doesn't
  fit, and a cluster doesn't help: one runtime's fragments all start on the runtime's node. **(inference)** A
  cluster spreads runtimes, not the fragments of one.
- Re-test CellB once cellb.dev#500, #501 and #502 are fixed, without `patch-cellb-500.mjs`.
