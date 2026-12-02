# CellB under load, and its logs: findings and ways to improve

Research for [statewalker/cellb.dev#290](https://github.com/statewalker/cellb.dev/issues/290) and
[statewalker/cellb.dev#289](https://github.com/statewalker/cellb.dev/issues/289), which came out of
[statewalker/cellb.dev#269](https://github.com/statewalker/cellb.dev/issues/269), dated 2026-12-02.

**Setup:**
- One Linux VM with 4 vCPUs and 16 GB, with the load generator on the same machine.
- Node 22.23, headless Chromium 1243, workerd 1.20261129.1, celld 0.6.3.
- CellB read at `213648b`, the head of [statewalker/cellb.dev#292](https://github.com/statewalker/cellb.dev/pull/292), which corrects the benchmark of #291 and records its results. `B` stands for `cellb.dev/packages/cellb/`.
- Statements marked **(inference)** are this note's reasoning, not a measurement.

## Question

How do workerd, CellB on Node and CellB in a browser compare under load? What limits CellB, and
how could it be improved? And how are a cell's logs managed (celld keeps them in the bucket as
Parquet)?

## Answer

**Stateless requests cost the same.** Over HTTP, CellB and workerd serve a stateless Worker at
about 8,000–9,500 requests/s, each with about 0.5 core busy; the HTTP client on the same machine is
the limit. In process, CellB answers 63,000/s on Node and 35,000–40,000/s in Chromium.

**Durable Objects are slower in CellB, for three reasons that are each cheap to fix:**
1. **Writes:** the commit's synchronous fsyncs block the one thread.
   - Cells use SQLite's default rollback journal with `synchronous=FULL`: about 4 fsyncs and 14
     writes per commit, against workerd's 1.4 fsyncs and 2.7 writes.
   - CellB's writes stay flat at about 420–470/s as clients grow; workerd's reach about
     1,450–1,550.
   - With WAL and `synchronous=NORMAL`, CellB reached **2,673 writes/s at 32 clients, above
     workerd's 1,552**.
2. **Reads on Node 22:** `AsyncLocalStorage` on `async_hooks` takes about a third of the CPU.
   - With AsyncContextFrame, the default from Node 24, in-process reads go **from about 3,150 to
     about 11,300–12,400/s**.
   - `cellb serve` already turns it on. A library user of `loadNodeProject` does not get it.
   - A prepared-statement cache adds about 36% more on the same run: 12,381 → **16,856/s**.
3. **Chromium:** OPFS's synchronous calls dominate.
   - Reads re-validate SQLite's page cache on every transaction through `getSize` and `read`.
     `locking_mode=EXCLUSIVE` takes them **from about 500 to about 8,300/s**.
   - Writes are bound by `SyncAccessHandle.write`. EXCLUSIVE with WAL doubles to triples them,
     **77 → 167–270/s**.

**Logs: CellB keeps none, celld keeps them in the bucket as Parquet.**
- celld writes them when `CELLD_OTEL=1` turns telemetry on; it is off by default.
- CellB's Worker `console` goes to the host's console. Only Workers loaded through the Worker
  Loader keep their lines, in memory, for Tail Workers.
- #289 proposes writing celld's exact layout, so one DuckDB query reads a mixed fleet.

## Method

### The benchmark

`B/e2e-browser/probes/runtimes.probe.spec.ts` (`pnpm bench:runtimes`;
[#291](https://github.com/statewalker/cellb.dev/pull/291), corrected by
[#292](https://github.com/statewalker/cellb.dev/pull/292)) runs one Worker,
`B/conformance/projects/bench-load`, on each runtime.

**The load.** Closed-loop clients: each sends its next request as soon as the last one answers. It
runs with 1, 8, 32 and 128 clients, for 5 s after a 1 s warm-up. The five workloads:
- `hello`: stateless;
- `write`: a KV increment across 64 objects;
- `read`: a KV read across 64 objects;
- `hot`: increments to one object;
- `sql`: an indexed insert and an aggregate.

**The runtimes:**
- `workerd serve`, with local SQLite under `--data-dir`;
- CellB on Node, over HTTP (`B/bench/runtime-server.mjs`), and in process in that same server;
- CellB in Chromium, loaded by loops inside its Dedicated Worker.

**Measured:** requests/s, latency percentiles, errors, the server's CPU, and its RSS and PSS. CPU
and memory come from `/proc` over the server's whole process tree; Chrome forks from threads other
than main, so the tree includes every thread's children. The results are in
`B/bench/results/runtimes.json`, as #292 records them.

### The experiments

They were run on the same machine, outside the benchmark:
- **E1, SQLite settings:** write and read throughput under different settings
  (`CELLB_SQLITE_PRAGMAS`, applied to every cell database by the bench server).
- **E2, system calls:** fsync and write counts under 32 clients (`strace -f -c`) for workerd and
  for CellB.
- **E3, Node profile:** a CPU profile (`--cpu-prof`) of the CellB server under in-process reads;
  then the same with AsyncContextFrame, and with a prepared-statement cache patched into the built
  driver.
- **E4, Chromium:** a CPU profile of the page's worker through raw CDP (`Target.attachToTarget`,
  `Profiler`) under reads and writes; then the benchmark with extra pragmas on the pool's
  databases, through a temporary hook (removed afterwards).
- **Logs:** celld 0.6.3 with `CELLD_OTEL=1` on RustFS; its Parquet files read with DuckDB.

## Findings

### 1. The benchmark (32 clients)

| Workload | workerd | CellB Node, HTTP | CellB Node, in process | CellB Chromium, in worker |
|---|---|---|---|---|
| `hello` | 9,466/s | 8,241/s | 62,801/s | 35,495/s |
| `write` (64 objects) | 1,451/s, p99 51 ms | 423/s, p99 196 ms | 595/s | 59/s, p99 660 ms |
| `read` (64 objects) | 5,332/s | 3,268/s | 11,374/s | 428/s |
| `hot` (1 object) | 2,041/s | 457/s | 5,872/s | 76/s |
| `sql` (64 objects) | 1,428/s | 442/s | 576/s | 65/s |
| PSS | ~190–315 MB | ~135–160 MB | ~190–265 MB | ~440–490 MB (whole browser) |

- **CellB writes do not grow with clients.** On Node they stay at 325–470/s from 1 to 128
  clients, with 0.4 core busy: the thread waits on I/O. In Chromium they stay at 50–80/s, with p50
  above 0.5 s at 32 clients.
- **In process, `hot` scales (520 → 5,872/s) and over HTTP it does not.** Calls issued in the same
  tick share one commit; requests that arrive one HTTP parse at a time rarely do **(inference)**.
  "In process minus HTTP" is therefore not HTTP's cost.
- **Chromium's memory is the whole browser.** Summing RSS counted the shared pages once per
  process (about 925 MB); PSS splits them (about 480 MB).

### 2. Writes on Node: fsyncs on the event loop

The bench's cells are local files (`nodeSqliteOpener(dir)`, no page capture).
`B/src/adapters/node-sqlite.ts` then sets no journal mode: SQLite runs its rollback journal with
`synchronous=FULL`. node:sqlite is synchronous, so each commit's syncs block the thread that
serves every other request.

**E1: writes/s at 1 and 32 clients, over HTTP, with AsyncContextFrame:**

| SQLite settings | 1 client | 32 clients | p99 at 32 |
|---|---|---|---|
| default (rollback journal, FULL) | 319 | 466 | 327 ms |
| `journal_mode=WAL` (FULL) | 381 | 722 | 116 ms |
| `journal_mode=WAL; synchronous=NORMAL` | 650 | **2,673** | 37 ms |
| workerd | 470 | 1,552 | 42 ms |

**E2: system calls per write request, at 32 clients:**

| | fsync | pwrite |
|---|---|---|
| workerd | 1.4 | 2.7 |
| CellB, default | 4.0 | 13.7 |
| CellB, WAL + NORMAL | 0.5 (checkpoints only) | 6.4 |

workerd's VFS syncs (`util/sqlite.h`: `sync = true` by default), so its lead is not from skipping
durability. It costs fewer syncs per commit, and its I/O does not block the JavaScript thread
**(inference: workerd's actor storage commits after the output gate; not traced further)**.

**What the settings mean for durability:**
- WAL with `synchronous=NORMAL` keeps every commit across a process crash. After a power loss or
  an OS crash, the last commits since the latest checkpoint's sync can be lost.
- WAL with FULL keeps one fsync per commit, workerd's guarantee, and was 1.55× faster than the
  default here.
- When a bucket holds the cell (celld's or workerd's format), the local file is only a working
  copy. CellB already runs those with `synchronous=OFF`
  (`node-sqlite.ts`, `#walSetup`, for temporary files).

### 3. Reads on Node: async_hooks, statement preparation, ids

**E3, a profile of in-process reads without AsyncContextFrame:**
- `AsyncLocalStorage._propagate` (`node:internal/async_local_storage/async_hooks`): **27.9%**;
- `promiseInitHook`: **4.2%**;
- `NodeSqliteDriver.#one`: **15.5%**. It calls `db.prepare(sql)` on every statement;
- the garbage collector: 8.4%;
- `@noble/hashes` HMAC/SHA for `DurableObjectId`, derived from the name on every call: about 3%.

**Measured fixes, in-process reads/s at 32 clients:**

| Change | Reads/s |
|---|---|
| none (async_hooks) | 3,152 |
| `--experimental-async-context-frame` | 12,381 |
| plus a prepared-statement cache (the built driver patched: a `Map` of sql → `StatementSync`, cleared past 256) | 16,856 |

- **`cellb serve` relaunches itself with the flag** on Node below 24 (`B/src/cli.ts`,
  `asyncContextFrameArgs`). `loadNodeProject` and `createCellRuntime` do not, and nothing warns.
- **The benchmark first ran without it** (#291), and so understated CellB's in-process reads 3–4×
  and its HTTP reads about 1.7×. #292 starts the server as `cellb serve` does.
- **Over HTTP, reads reach 3,268/s, against 11,374 in process and workerd's 5,332.** The
  `node:http` → `Request` → `Response` → `node:http` bridge costs the difference **(inference: not
  profiled on its own)**.

### 4. Chromium: OPFS's synchronous calls

The browser's cells live in the opfs-sahpool VFS (`B/src/adapters/wasm-sqlite.ts`), with
`journal_mode=PERSIST`. Each SQLite file operation is a `FileSystemSyncAccessHandle` call.

**E4, profiles of the page's worker:**
- under reads: `getSize` **36.0%**, `read` **35.1%**;
- under writes: `write` **75.0%**, then `read` 8.4% and `getSize` 5.8%.

**E4, requests/s at 32 clients, with extra pragmas on each pool database:**

| Pragmas | read | write | hot |
|---|---|---|---|
| current (PERSIST journal) | 500 | 77 | 90 |
| `locking_mode=EXCLUSIVE` | **8,301** | 110 | 116 |
| EXCLUSIVE, `synchronous=NORMAL` | 8,759 | 109 | 117 |
| EXCLUSIVE, `journal_mode=WAL` | 9,571 | **167** | 178 |
| EXCLUSIVE, WAL, `synchronous=NORMAL` | 8,836 | 246 | **273** |
| EXCLUSIVE, `synchronous=OFF` | 8,253 | 119 | 137 |

- **In SQLite's normal locking mode, every transaction re-validates the page cache.** It reads
  the file size and the header's change counter; with OPFS those are synchronous calls.
  `EXCLUSIVE` keeps the cache across transactions. A cell's database has one owner, the worker
  that holds its pool, so nothing else needs to see its locks **(inference, from the design:
  `B/docs/browser-host.md`)**.
- **Turning syncs off barely helps writes** (119/s). The cost is the write calls themselves:
  the rollback journal writes each page twice, and WAL once.
- Fewer bytes written per commit is the remaining lever.

### 5. Memory

- **workerd grows over the run:** from about 75 MB at idle to 300 MB, flat in each phase.
- **CellB on Node stays at 135–160 MB** over HTTP. In process it reaches 265 MB, with the load
  loops in the same process.
- **No leak was found:** each phase grows, then levels off.
- **Chromium is about 440–490 MB PSS for the whole browser.** The runtime's own share is not
  separated.

### 6. Logs

**celld, checked on the real binary** (and `docs/telemetry.md` at `denoland/celld` main):
- **Off by default.** `CELLD_OTEL=1` writes Parquet to the fleet bucket; `CELLD_OTEL=<URL>` sends
  OTLP/HTTP; `CELLD_OTEL_BUCKET` selects another bucket.
- **Keys**, beside `cells/…/ltx`, `nodes/`, `fleet/` and `wake/`:
  - `telemetry/logs/<node>/<yyyy>/<mm>/<dd>/<hh>/<time_unix_us>-<rand>.parquet`
  - `telemetry/traces/…`, partitioned the same way
- **Logs schema:**
  - `node, region, trace_id, span_id, time_unix_us BIGINT, severity_number INTEGER, severity_text,
    body`;
  - `console.debug` is 5, `log` and `info` 9, `warn` 13, `error` 17.
- **Traces schema:** `node, region, trace_id, span_id, parent_span_id, name, kind, start_unix_us,
  duration_us, ok, error, request_id, cell, epoch, isolate, queue_wait_us, url, http_status,
  parent_remote`. The spans seen: `celld.fetch`, `celld.cell_fetch`, `celld.cell_startup`.
- **One file per flush:** every 5 min or 5 MiB (`CELLD_OTEL_FLUSH_MS`, `CELLD_OTEL_FLUSH_BYTES`),
  from an 8,192-event queue that drops before it slows requests.
- **Retention:** `CELLD_OTEL_RETENTION` (default `30d`), swept at startup and every 6 h. No
  compaction.
- **Reading:** DuckDB's `read_parquet('s3://…/telemetry/logs/*/*/*/*/*/*.parquet',
  union_by_name = true)`.

**CellB:**
- A Worker's `console` goes to the host's console: Node's stdout, or the browser's devtools.
- Only Workers loaded through the Worker Loader feed a `LogSink`
  (`B/src/bindings/worker-loader.ts`), for their Tail Workers, in memory.
- There are no spans, no `traceparent` and nothing in the bucket. The `log/` and LTX files in
  CellB's buckets are storage replication logs, not application logs.

**workerd** has no bucket telemetry; it has stdout, structured logging and tail workers.

## Ways to improve CellB

They are ordered by gain over cost. Each is measured unless marked otherwise.

### 1. AsyncContextFrame wherever CellB runs on Node 22

Reads ×3.6–3.9, and every Durable Object call is cheaper. Options:
- `loadNodeProject` and `createCellRuntime` warn once when `AsyncLocalStorage` runs on
  `async_hooks`;
- the docs and the package README put the flag first;
- or CellB's own context switches to one that needs no hooks, where it can.

Risk: none for Node 24 and later, where it is the default.

### 2. A prepared-statement cache in the Node driver

`NodeSqliteDriver.#one` would keep a bounded map of sql → `StatementSync` per connection, dropped
when the connection closes or is replaced (`restore()`). SQLite re-prepares a statement whose
schema changed (`sqlite3_prepare_v2`). Reads +36% in process, measured on top of AsyncContextFrame.

Risk: low; a statement holding an open read when `exec` is reentered **(inference: none seen)**.

### 3. Journal and sync settings by what holds the cell

| Where the cell is kept | Settings | Effect |
|---|---|---|
| A bucket (celld's or workerd's format) | WAL, `synchronous=OFF` or `NORMAL` | The local file is a working copy, as page capture already treats it. |
| Only the local file (`nodeSqliteOpener(dir)`) | WAL with `synchronous=FULL` by default | One fsync per commit, workerd's guarantee: ×1.55 writes. |

For a single-file cell, an option `durability: "normal"` would give WAL with `NORMAL`, for
×5.7 writes and a p99 9× lower, where losing the last commits on a power loss is acceptable.

### 4. Commits off the event loop, for more cores

Even at WAL with FULL, a commit's fsync holds the one thread it runs on.
- **Node already has shards on worker_threads:** `startProjectShards` in
  `B/src/project/node-shards.ts`, exported from `@statewalker/cellb/node`. Each thread owns the
  cells `shardOf` gives it, with a SQLite directory of its own. The benchmark and `cellb serve`
  run one thread.
- **To do:** measure sharded Node in the benchmark, then consider it as the default for
  `cellb serve`. The fsyncs of cells on different threads would then run in parallel, and writes
  would scale with cores **(inference: not measured)**.
- **Group commit** (one sync for the commits of several cells) is not open to SQLite across
  separate files.

### 5. Chromium: `locking_mode=EXCLUSIVE` on pool databases, then WAL

Reads ×16, writes ×1.4. With WAL in exclusive mode (supported by sahpool without shared memory),
writes ×2.2. With WAL and NORMAL, writes ×3–3.5, with the same durability trade-off as on Node.

Costs and risks:
- A worker must not open the same cell twice. The pool already gives each cell one owner.
- `exportCells` and `importCells` must still read the files. In exclusive mode they read through
  the same connection, or after it closes **(inference)**.
- WAL leaves a `-wal` file per cell in the pool. In exclusive mode there is no `-shm`, so it takes
  the journal's slot, plus perhaps a leftover `-journal`: still within the 3 slots per cell that
  `B/src/adapters/wasm-sqlite.ts` counts (`SLOTS_PER_CELL`).

### 6. Chromium writes: fewer bytes per commit

After WAL, writes are bound by `SyncAccessHandle.write` **(inference: not measured)**:
- **Larger pages:** fewer calls per commit, more bytes per call.
- **Write-behind:** commits applied to memory and flushed to OPFS in batches, the shape of
  `memdb-pages` in `B/e2e-browser/labs`. Acknowledged writes would then not be durable in the tab
  until the flush, and a bucket, where one is configured, would hold durability.

### 7. A cheaper HTTP bridge on Node

Over HTTP, CellB's reads reach 29% of its in-process figure (3,268 against 11,374/s), and
workerd's HTTP figure is 1.6× CellB's.
- Profile the `node:http` → `Request` → `Response` path on its own.
- Candidates **(inference)**: fewer `Headers` copies, writing a body that is already bytes
  without a stream, and undici's server types.

### 8. Cache `DurableObjectId` derivations

About 3% of a read's CPU recomputes HMAC-SHA-256 over the name on every call. A small LRU of
name → id per namespace would remove it.

### 9. Telemetry in celld's layout (#289)

Write the same keys and schemas as celld when telemetry is on:
- a per-handler console with severity;
- spans for requests, cell events, cell start and outbound fetch;
- `traceparent` across workerd-peer and celld-peer hops;
- `hyparquet-writer`: pure JS, about 250 KB, the same code on Node and in a browser;
- a bounded queue that drops before it slows requests, a 5 min or 5 MiB flush, and a 30-day
  sweep.

Then one DuckDB query reads a fleet of celld and CellB nodes. Off by default, as in celld.

### 10. Measure what this note could not

- A load generator on another machine: here the client uses as much CPU as the server for
  `hello`.
- Cluster mode on a bucket: each commit is then an S3 PUT.
- The runtime's own memory in Chromium, apart from the browser.
- The cost of telemetry once it is on.

## Sources

- **CellB at `213648b`:**
  - `B/src/adapters/node-sqlite.ts` (`#connect`, `#walSetup`, `#one`);
  - `B/src/adapters/wasm-sqlite.ts` (the sahpool `openDb`, `journal_mode=PERSIST`);
  - `B/src/cli.ts` (`asyncContextFrameArgs`);
  - `B/src/bindings/worker-loader.ts` (`LogSink`, `TailEvent`);
  - `B/src/core/sql-storage.ts` (`commit`, `_cf_LOG`).
- **The benchmark:** `B/e2e-browser/probes/runtimes.probe.spec.ts`, `B/bench/runtime-server.mjs`,
  `B/bench/results/runtimes.json` and `B/bench/README.md`
  ([#291](https://github.com/statewalker/cellb.dev/pull/291), corrected by
  [#292](https://github.com/statewalker/cellb.dev/pull/292)).
- **workerd:**
  - `src/workerd/util/sqlite.h` (`sync = true`, l.900–905);
  - `src/workerd/util/sqlite.c++` (`PRAGMA synchronous=OFF` only when `sync` is false, l.664).
- **celld:**
  - the `celld` 0.6.3 binary (`--help`; a run with `CELLD_OTEL=1`; its Parquet files read with
    DuckDB 2.0.1);
  - [docs/telemetry.md](https://raw.githubusercontent.com/denoland/celld/main/docs/telemetry.md);
  - [docs/guarantees.md](https://raw.githubusercontent.com/denoland/celld/main/docs/guarantees.md).
- **SQLite:** journal modes, `synchronous` and `locking_mode`, at sqlite.org
  ([pragma.html](https://www.sqlite.org/pragma.html), [wal.html](https://www.sqlite.org/wal.html)).
