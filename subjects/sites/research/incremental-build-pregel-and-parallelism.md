# Should webrun-builder converge to Pregel, and how can its build steps run in parallel?

Research asked by the human in a session, 2026-12-10; no ticket. Read at: webrun-sites `bd668ba`
(`@statewalker/webrun-builder`, `webrun-build-lab`, `webrun-modules`, `webrun-modules-build`,
`apps/document-index-example`). Short names: `B` = `packages/webrun-builder/`, `LAB` =
`packages/webrun-build-lab/`, `MB` = `packages/webrun-modules-build/src/`, `MOD` =
`packages/webrun-modules/src/`. Statements marked **(inference)** are this note's own reasoning,
not a source's. Nothing here was run or benchmarked: every claim about cost comes from reading the
code or from LAB's published benchmark tables.

## Question

1. How do the builder algorithms compare with Pregel? Could the engine converge to Pregel, and
   would it make sense?
2. Can incremental building be done with Pregel?
3. How can individual processing steps run in parallel, for example by splitting the list of
   changed files into batches and processing the batches in parallel?

## Answer

1. **Converging to Pregel does not make sense.** `B` is already a specialised incremental Pregel
   for graphs without cycles. A task is a vertex. The reverse index carries the "row changed"
   messages. The queue is the active set. A builder's topological rank plays the role of a
   superstep, and it is stricter than Pregel's barrier: that strictness is what makes a diamond's
   join run once. What Pregel would add is iteration to a fixed point over cycles, which the
   builder graph forbids by design. What it would cost is the dynamic reads (`ctx.get`), which are
   the point of the engine.
2. **Incremental Pregel exists and works well for computations that only grow**: keep vertex
   state, wake only the vertices a change touches. Deletions and values that go down need
   dependency tracking (KickStarter, GraphBolt) or difference-based models (Differential
   Dataflow, DBSP). `B` already solves deletion for graphs without cycles with retraction and
   ownership.
3. **Parallelism inside one builder exists, but only in a narrow form.** `concurrency` runs a
   batch's tasks as concurrent promises on one thread, and `shared: true` lets several processes
   claim batches from one SQLite store. Neither gives real CPU parallelism in a browser or one
   Node process. Both are held back by one global rank barrier and by a batch that commits only
   once its slowest task finishes. The best next step is a **worker-pool executor**: the engine
   stays the only scheduler and the only writer, and tasks run in Web Workers or `worker_threads`.
   Second, **relax the barrier to the builder's ancestors**. Third, **commit tasks as they
   finish** instead of per batch. The literal "batches of changed files in parallel" is
   **partitioning the key space into shards**. It is the right shape for map-only work at scale,
   and it needs a combiner step for reduce builders.

The one place where a Pregel-style computation is justified is **inside the module graph**, which
has cycles. That needs `Preprocess` split into tasks per module first, which is also what makes
module builds parallel.

## 1. What the engine does today

- **Model.** Builders read and write collections of `key → JSON` rows. A map builder has one task
  per key, a reduce builder one task `"*"`. Reads through `ctx.get` / `ctx.list` are recorded as
  dependencies (`B/README.md`, "Builders").
- **Scheduling.** Writing a row queues every dependent task in the same commit: map tasks keyed by
  the row, reduce tasks over the collection, and readers found in the reverse index `x/` and
  `xl/`. Queue keys start with the builder's topological rank (`q/<rank>/<builder>/<task>`), so
  one prefix scan returns the most upstream work first (`B/docs/how-it-works.md` §2–3).
- **No cycles.** The topology refuses a builder that consumes its own output and any cycle among
  builders (`B/src/topology.ts:32`, `:75`).
- **Why this design.** LAB built three alternatives against one conformance suite: changelog
  cursors, an eager dirty queue, and verifying traces. At N = 5 000, all three run the same minimal
  number of tasks. The queue writes the fewest rows, its incremental cost does not grow with N,
  and it keeps the smallest state. Traces' verification grows with N (`LAB/README.md`, "Results").
- **Module builds.** `MB/builders.ts` has one map builder, `Preprocess`, with one task per entry.
  The task walks the entry's whole import closure (`MOD/preprocess/walk.ts:21`) without reading
  through `ctx`. So the engine does not see the module graph. Incremental behaviour comes from
  side files the engine does not know about: a per-module `.hash` gate (`MB/build.ts:170-183`) and
  per-proxy `.shape.json` accumulators (`MOD/preprocess/resolve.ts:262-300`).

## 2. Pregel and the engine

Pregel ([Malewicz et al., SIGMOD 2010][pregel]) is vertex-centric and built on Bulk Synchronous
Parallel. In each superstep, every active vertex reads the messages sent to it, updates its state
and sends messages along its edges, and then waits at a global barrier. A vertex votes to halt and
wakes when a message reaches it. Combiners merge messages to one vertex. Aggregators compute
global values. State is checkpointed at superstep boundaries so the cluster can recover from
failures.

| Pregel | `webrun-builder` |
|---|---|
| Vertex | task (builder, key) |
| Active vertex / vote to halt | queue row `q/…` / dequeue |
| Message along an edge | "this row changed", sent through `x/`, `xl/` and keyed map tasks |
| Superstep and global barrier | the builder's rank: the most upstream builder with queued work runs first |
| Combiner | incremental reduce (`ctx.changes`, `ctx.state`) |
| Aggregator | reduce builder |
| Checkpoint every N supersteps | every batch committed atomically |
| Changing the graph's shape | a key appears or disappears; outputs are retracted |

### Why converging the engine to Pregel does not pay

- **No cycles to iterate over.** Pregel exists to reach a fixed point over graphs with cycles
  (PageRank, shortest paths). The builder graph has no cycles by design.
- **A global barrier is weaker than the rank order.** On a graph without cycles, a Pregel vertex
  runs in every superstep in which a message reaches it. A diamond's join whose two inputs are at
  different depths would run twice, unless the supersteps are aligned to ranks, and then they are
  the engine's rank order **(inference)**.
- **Pregel cannot read rows on demand.** A Pregel vertex sees only the messages sent to it. A
  `ctx.get` of another key becomes a request in one superstep and a reply in the next, so a
  compiler following imports d levels deep needs 2d supersteps **(inference)**.
- **Different failure and distribution model.** Pregel's checkpoints and hash partitioning target
  a cluster. The engine runs in a browser, one Node process, a Durable Object or SQLite, and
  resumes from a per-batch commit on a plain key-value store.
- **Deletion.** Plain Pregel says nothing about withdrawing results. The engine retracts the rows
  a task stops emitting, and the deletion cascades (`B/docs/how-it-works.md` §5).

Using Pregel's vocabulary in the engine's docs is cheap and useful. Pregel's semantics are not.

## 3. Incremental computation with Pregel

Incremental graph systems keep vertex state from the previous run and wake only the vertices the
change touches:

- **Computations that only grow** (reachability, min/max, unions) converge correctly when they
  restart from the old state.
- **Deletions and values that go down** leave the old state wrong. [KickStarter][kickstarter]
  (ASPLOS 2017) tracks lightweight dependencies for monotonic algorithms and trims the affected
  approximations. [GraphBolt][graphbolt] (EuroSys 2019) tracks how intermediate values were
  computed and keeps Bulk Synchronous Parallel semantics. [Ingress][ingress] (VLDB 2021) derives
  incremental versions of vertex-centric algorithms automatically, choosing among memoization
  policies.
- **Difference-based models.** [DBSP][dbsp] (VLDB 2023) gives incremental view maintenance for
  relational algebra, aggregation, and recursion that grows or not (so Datalog too).

All of them spend their complexity on deletion inside cycles. The engine avoids that problem by
forbidding cycles.

### Where Pregel-style iteration is justified

The **import graph** has cycles: circular imports, `export *` chains. Several things computed over
it are fixed points:

- an entry's closure (reachability);
- export shapes passed through `export *`;
- each `~deps` proxy's import shape: the union over its importers. Today this is an accumulator
  that only grows, filed as [statewalker/webrun-sites#121][issue121]. It matters for `host`
  proxies and for one `cdn` edge case. `local` / `cdn` proxies re-export with `export *`
  (`MOD/deps/proxy.ts:122-143`).

On the site side, a link graph (backlinks, broken links, ranking) is another fixed point.

**Recommended order:**

1. Split `Preprocess` into tasks per module: `Analyze` emits `imports/<id>`, `Transform` runs
   once per module, and `Closure` runs once per entry and reads `imports/*` through `ctx.get`. This
   is the "compiler following imports" pattern in `B/README.md`. Import cycles are fine because
   tasks read another collection, not their own output. The `.hash` gates become the engine's
   cut-off, and `dispose` becomes retraction.
2. Make each proxy shape a group-by or incremental reduce over the current importers' rows. It
   then shrinks when an import goes away (#121).
3. Only if a real fixed point remains, add a builder kind that **iterates within one connected
   cycle**. Tasks of that builder may send messages (`m/…` rows) to keys of the same builder, and
   sub-supersteps run inside its rank until nothing is active. On a deletion, recompute the
   affected cycle from scratch rather than withdrawing parts of it. Measure in LAB first: for
   hundreds to thousands of modules, recomputing from scratch is likely enough **(inference)**.

## 4. Parallelism today

**Inside one engine.** `steps()` claims up to `batchSize` (default 64) queued tasks of **one**
builder: the most upstream one with queued work (`B/src/engine.ts:376-432`). `#executeAll` runs
them on `min(concurrency, batch)` async workers (`:357-367`). `#commitBatch` then validates and
commits the whole batch under the store lock (`:756-825`).

- **concurrency default 1.** `document-index-example` uses `concurrency: 4, batchSize: 128`
  (`apps/document-index-example/src/document-index.ts:238`). `Preprocess` uses the default.
- **Concurrency means concurrent promises on one thread.** It helps tasks that wait on I/O: npm
  fetches, embedding or LLM APIs, `FilesApi` reads. It does not help tasks that keep the CPU busy:
  esbuild-wasm, Tailwind, PDF extraction, local embeddings **(inference: JavaScript runs on one
  thread)**.
- **Head-of-line blocking.** A batch commits only when all its tasks have finished. One slow PDF
  holds back 127 finished tasks and the next builder. A crash loses them all.
- **`Preprocess` is unsafe above concurrency 1.** Each task clears and refills the shared
  `host.emitted` set (`MB/builders.ts:19`, `MB/host.ts:13-16`). Concurrent entries would also
  walk and transform the same shared modules twice. The gate on proxy writes
  (`MOD/preprocess/resolve.ts:452-470`) serialises proxy writes, but not the walk.

**Across engines (`shared: true`).** Claims become leases taken with conditional writes, and every
write a task commits is guarded by its claim (`B/README.md`, "Concurrent writes and several
engines"):

- Works across processes only on `SqlKV`. `FilesKV` is single-process; `MemKV` works within one
  process.
- Incremental reduce builders are refused with `shared: true` (`B/src/engine.ts:159-163`).
- Engines still obey the global rank barrier. When the most upstream work is all leased by
  others, an engine returns `pending: true` instead of working downstream (`:332-336`, `:418`).
- Each claim scans the queue from the start and skips rows leased by others one by one, so the
  cost of a claim grows with the work in flight **(inference)**.
- A task may run twice after a lease expires; external side effects must be idempotent.

## 5. Options for parallel steps

### A. Worker-pool executor (recommended first)

Keep one engine as the only scheduler and the only writer. Replace `#execute` with a dispatcher
that sends a task to a pool of Web Workers or `worker_threads`. The worker loads the builder by
module URL and export name, and runs `run(ctx)`. `ctx.get` / `ctx.list` become RPC calls to the
coordinator, or are answered from a prefetch of the previous trace's reads. `emit` calls come back
with the result. The batch commit stays as it is.

- **Pros:** real CPU parallelism in the browser, Node and workers; no leases, no store contention,
  no change to the commit protocol or to what the conformance suite checks; works with every
  store, including `FilesKV`; incremental reduce stays supported.
- **Cons:** builders must be loadable by URL, and their closures cannot capture the host. In
  `MB`, `host` is captured, so the builder needs a factory loaded in the worker. Each read is a
  message round trip; batching reads or prefetching from the trace hides most of it. Values must
  be structured-clonable, which they already are, being JSON.
- **Fits:** esbuild-wasm transforms, Tailwind, PDF extraction, local embeddings.

### B. Relax the barrier from global rank to ancestors

Today an engine claims only from the first rank that has queued work. Instead, any builder none of
whose ancestors (in the builder graph) has queued work is **ready**. Keep a per-builder queued
count, or scan the queue for distinct builders, and claim from the ready set. Every task still
sees its upstream finished, because the condition is on ancestors, so the build stays free of
glitches **(inference)**.

- **Pros:** independent branches overlap (the left and right sides of a diamond, `Render` and
  `Index` of unrelated pipelines), and it adds to A and to D.
- **Cons:** the claim is no longer one ordered scan; needs an ancestor set per builder (static,
  from `topology.ts`). Readiness at the level of keys (`Index/a` may run once `Render/a` is done)
  is not safe with dynamic reads and is out of scope.

### C. Commit tasks as they finish (a window instead of a batch)

Workers pull the next claim when they finish. The coordinator commits finished tasks every k tasks
or t milliseconds instead of once per batch.

- **Pros:** removes the head-of-line blocking described above; a crash loses only the uncommitted
  window.
- **Cons:** more commits than one per batch (LAB measured that grouping commits cut commits about
  5×; keep k large); the `steps()` progress unit becomes the window.

### D. Partition the key space (the "batches of changed files" idea)

Split the keys into N shards (by `hash(key) mod N`, or by path prefix), and run one engine or
worker per shard. Each claims only queue rows whose task key falls in its shard. The claim needs
a filter; the queue key may carry the shard. `scanSources` already pages a large scan with `limit`
and `after` (`B/README.md`, "Mirror a file tree"); sharding is the parallel form of the same thing.

- **Pros:** no lease contention between shards; shards of a pipeline made only of map builders
  (extract → chunk → embed for each file) are fully parallel. With one store per shard it also
  scales across machines.
- **Cons:** reduce builders cross shards. They need a **combiner**: a partial reduce in each shard
  and a global reduce that merges the partials, which is exactly Pregel's combiner and aggregator.
  Dynamic reads across shards need a shared store or forwarding. With separate stores, outputs
  must be merged, and a row's owner must stay in one shard. Rebalancing shards means rehashing
  keys.
- **Fits:** re-indexing large document folders, not module builds (their closures overlap).

### E. Builders that take a whole batch

Expose the claimed batch to a builder as one call: `runBatch(ctxs)`. Each context still records
its own reads and emits.

- **Pros:** throughput for vectorised steps: embedding APIs take many texts per request, esbuild
  can build several entries in one call, LLM batch APIs. It adds to every option above.
- **Cons:** one failure must be attributed to one task; a whole-batch failure needs splitting and
  retrying. This is batching rather than parallelism.

### F. Several engines on a shared store (exists)

The existing `shared: true` on `SqlKV`.

- **Pros:** already built and tested (LAB's crash storms); tolerant of a process dying.
- **Cons:** see §4. It is the right model for several machines or Durable Objects, not for using
  more cores of one machine.

### G. A dataflow runtime (Differential Dataflow, DBSP / Feldera, Naiad-style timely dataflow)

- **Pros:** parallelism by data partitioning and correct incremental results, iteration included.
- **Cons:** a different model and runtime (Rust, servers); loses the plain key-value store and
  running in the browser. Not a fit for the platform's constraints **(inference)**.

## 6. Recommendation

1. **Split `Preprocess` into tasks per module** (§3, step 1). Without it, module builds cannot run
   in parallel safely, and the engine cannot see what changed.
2. **Worker-pool executor (A)**, with **finishing-order commits (C)**. Prototype it in LAB against
   the conformance suite. The executor is the only part that changes; the suite should pass
   unchanged.
3. **Barrier on ancestors (B)** once A is in, measured on a graph with independent branches.
4. **Batch builders (E)** where an API is vectorised (the document index's embedding step).
5. **Sharding (D)** only when a single coordinator becomes the bottleneck. Before that, A uses
   every core of one machine.
6. **Pregel-style iteration within a cycle** only for a fixed point that remains after steps 1–2
   of §3.

Follow-up filed: [statewalker/webrun-sites#121][issue121] (proxy shape only grows). Nothing else
is filed. Options A–E are candidates for tickets when the sites subject plans engine work.

## Sources

- webrun-sites `bd668ba`: `packages/webrun-builder/README.md`, `docs/how-it-works.md`,
  `src/engine.ts`, `src/topology.ts`; `packages/webrun-build-lab/README.md`,
  `bench/results/bench-5000.md`; `packages/webrun-modules-build/src/builders.ts`, `build.ts`,
  `host.ts`; `packages/webrun-modules/src/preprocess/walk.ts`, `resolve.ts`, `deps/proxy.ts`;
  `apps/document-index-example/src/document-index.ts`.
- [Malewicz et al., "Pregel: A System for Large-Scale Graph Processing", SIGMOD 2010][pregel].
- [Vora, Gupta, Xu, "KickStarter: Fast and Accurate Computations on Streaming Graphs via Trimmed
  Approximations", ASPLOS 2017][kickstarter].
- [Mariappan, Vora, "GraphBolt: Dependency-Driven Synchronous Processing of Streaming Graphs",
  EuroSys 2019][graphbolt].
- [Gong et al., "Automating Incremental Graph Processing with Flexible Memoization", PVLDB 14,
  2021][ingress].
- [Budiu et al., "DBSP: Automatic Incremental View Maintenance for Rich Query Languages", PVLDB 16,
  2023][dbsp].

[pregel]: https://research.google/pubs/pub37252/
[kickstarter]: https://www2.cs.sfu.ca/~keval/contents/papers/kickstarter-asplos17.pdf
[graphbolt]: https://www2.cs.sfu.ca/~keval/contents/papers/graphbolt-eurosys19.pdf
[ingress]: https://cs.sjtu.edu.cn/~qyin/papers/inc-2.pdf
[dbsp]: https://www.vldb.org/pvldb/vol16/p1601-budiu.pdf
[issue121]: https://github.com/statewalker/webrun-sites/issues/121
