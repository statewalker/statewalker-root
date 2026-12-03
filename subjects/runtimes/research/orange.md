# What is Orange (OpenOrange), and how does it relate to cellb, celld and Workers?

Research for `statewalker/statewalker-root#277`. Sources read on 2026-12-03. Statements marked
**(inference)** are this note's own reasoning, not a source's claim. Orange's pages about celld and
workerd are a competitor's claims; they are reported as such, not checked.

## Question

What is Orange (https://openorange.dev/), and how could the statewalker ecosystem use it or stay
compatible with it? What it runs, how it is built, whether projects move between it and cellb or
celld in both directions, whether nodes could share a bucket or a protocol, and its license,
maturity and activity. Also: what Orange says about migration off Cloudflare and about containers,
and what that changes for `statewalker/cellb.dev#233` and `#234`.

## Short answer

- **Orange is "OpenOrange", by Rivet (Rivet Gaming, Inc.).** It runs an existing Cloudflare
  Workers project (Wrangler config, Workers, Durable Objects and 21 bindings) on Node.js 22+, with
  each Durable Object as a Rivet Actor. The CLI is `orange` (`orange dev`, `orange deploy`,
  `orange migrate`) [1][2][12].
- **"River" in cellb.dev#234 is Rivet.** No Orange page or file says "River" (searched the site
  text and the whole repository). The target platform is Rivet: Rivet Cloud, BYOC, or a
  self-hosted Rivet Engine [1][3][7].
- **It is a fleet.** Each node is a Docker container that runs the Workers and Durable Objects in
  Node.js and connects out to the Rivet control plane (the Rivet Engine). The Engine places each
  actor on a node and routes requests to it. State lives in Rivet's storage (an SSD/log tier in
  front of object storage such as S3) [3][9][20].
- **Not a workerd fork, not a V8-isolate runtime.** It implements the Workers API on Node.js and
  reuses MIT Cloudflare code (the Workflows engine). There is no per-Worker isolation: "Same as any
  Node.js service" [10][12]. Worker Loader runs each dynamic Worker in an agentOS VM [12].
- **Durable Objects are "Partial".** SQL and KV storage, gates, alarms, RPC, WebSockets work;
  WebSocket hibernation is emulated; idle instances are dropped after 10 s; `stub.connect()`,
  PITR and read replicas are missing [4][8].
- **Containers do not run.** Only Cloudflare Sandbox images work, mapped to a sandbox provider
  (E2B, Daytona, Freestyle, an embedded agentOS VM, or a local directory). Dockerfiles are not
  built or run [3][5].
- **cellb → Orange: mostly yes for plain Cloudflare projects (inference).** Orange reads the same
  Wrangler config. cellb's own extensions (the `cellb.containers` key, Wasmer/Lifo engines) do not
  carry over, and Orange fixes one compatibility profile (2026-09-03, `nodejs_compat`) [14].
- **Orange → cellb: yes for the shared subset (inference).** Orange apps are plain Workers
  projects. Hyperdrive, Email, Browser Rendering, Secrets Store, Version Metadata and the Sandbox
  SDK, which Orange runs, are "not provided" by cellb [31].
- **No bucket-level interop.** Orange's storage is the Rivet Engine's internal store, reached only
  through the Engine; nodes never read a shared bucket. Its object IDs differ from Cloudflare's,
  celld's and workerd's. There is no shared bucket and no shared peer protocol, unlike cellb with
  celld [22] and workerd [23].
- **Migration off Cloudflare is the reusable part.** `orange migrate` is built on
  `@rivet-dev/durable-object-migrator` (MIT). It wraps the Cloudflare Worker with an export route,
  then copies each SQLite-backed Durable Object lazily on first request after a DNS cutover, plus a
  backfill. The package is destination-agnostic (Postgres, Rivet Actors, SQLite files) [6][18].
  cellb could use it as its Cloudflare-side exporter **(inference)**.
- **Apache 2.0, very young, very active.** First public commit 2026-11-11, 163 commits, 15 tags
  from v0.0.2 (2026-11-11) to v1.0.8 (2026-11-25), last commit 2026-12-02. The npm package
  `open-orange` was created on 2026-09-04. Stars and GitHub contributor counts are unknown, because
  the GitHub API was not reachable [12][16][17].

## 1. What it runs

**Runtime model.** A Worker runs in a Node.js process (Node 22 or later), with the Workers API
(fetch handler, `env`, `waitUntil`, Cache) built on Node. Node.js APIs are always on, with
"workerd-shaped `process` and `fs`" [3][10]. Orange ignores `compatibility_date` and most
`compatibility_flags`. It always runs the profile `2026-09-03` with `nodejs_compat` [14]. Each
Durable Object, KV namespace, D1 database, queue, Workflow instance and cache name is a Rivet
Actor [3][12].

**The service map, as Orange states it** [3][12]:

| Cloudflare API | On Orange | Status |
|---|---|---|
| Workers (fetch, globals) | the Orange runtime on Node.js | Drop-in |
| Durable Objects | one Rivet Actor per object, with its own SQLite | Partial |
| KV | one actor per namespace, strongly consistent | Drop-in |
| D1 | SQLite in one actor per database | Drop-in |
| R2 | one actor per bucket, or any S3-compatible store (S3, GCS, R2, B2, MinIO) | Pluggable |
| Queues | one actor per queue, batching, retries, DLQ; one batch at a time per queue | Drop-in |
| Workflows | Cloudflare's engine from `@cloudflare/workflows-shared`, one actor per instance; no `instance.subscribe()` | Partial |
| Cron Triggers | actor schedules | Drop-in |
| Cache API | one actor per cache name | Partial |
| Service bindings, multiple Workers | in one session; `connect()` and WebSocket upgrades to another Worker throw | Partial |
| Worker Loader | one Node.js process per dynamic Worker in an agentOS VM, RPC over Cap'n Web | Partial |
| Workers AI | any OpenAI-compatible endpoint (OpenRouter by default) | Pluggable |
| Sandbox SDK, `ctx.container` | E2B, Daytona, Freestyle, agentOS VM or a local directory; Cloudflare Sandbox images only | Pluggable / Partial |
| Hyperdrive | passes the connection string through | Drop-in |
| Browser Rendering | Browserbase or any DevTools Protocol browser | Pluggable |
| Email | send through SMTP; inbound via the provider's webhook | Pluggable |
| Rate Limiting, Secrets Store, Version Metadata, Tail Workers (via Rivet Durable Streams) | built in | Drop-in / Partial |
| Analytics Engine | `writeDataPoint()` drops the point | Not supported |
| Vectorize, Images, Media, Stream, Pipelines, AI Search, mTLS, VPC, legacy blobs | bindings load, calls throw | Not supported |

Python Workers do not run [9].

**Durable Objects in detail** [4][13]. SQL (`ctx.storage.sql`), synchronous KV (`ctx.storage.kv`),
the async storage API, `transactionSync()` and `transaction()`, input and output gates,
`blockConcurrencyWhile()` (30 s cap), alarms (6 retries), method RPC (streams, `RpcTarget`,
pipelining), `stub.fetch()`, WebSockets, `ctx.exports` and part of `ctx.facets` work. Bookmarks
use workerd's local format. Not supported: `stub.connect()`, `getBookmarkForTime()`,
`snapshot()`, read replication, `ctx.props`, `ctx.restore`, `ctx.version`. Location hints and
jurisdictions are checked but do not change placement. Differences that reach applications:

- An idle object loses its instance fields after 10 seconds. With an open WebSocket the instance
  is dropped and the socket stays ("emulated" hibernation). Real hibernation is "coming soon" [8].
- All synchronous SQL runs on the one Node.js thread, so a long query delays every other Worker
  and object in the process [4].
- One commit may change at most 128 MiB of SQLite pages; one RPC call at most 32 MiB. One runner
  holds at most 4,000 awake objects by default [4].
- A multi-statement `exec()` returns the rows of every statement (workerd returns the last).
  `BEGIN`/`COMMIT` through `exec()` fail [4].
- Orange stores every class in SQLite, including `new_classes` (KV-backed on Cloudflare) [4].

**Conformance, as Orange measures it.** 1,670 of 1,851 tests pass (90.2%): workerd's own suite
(1,602 of 1,774), Orange's Durable Object tests (68 of 77), and 51 real open-source projects, 39 of
them unmodified. Run of 2026-11-10 against workerd v1.20260903.1 [8].

## 2. How it is built

**A fleet of containers and a control plane.** `orange deploy` builds the Worker and the Orange
runtime into a Docker image (linux/amd64) and rolls a "runner pool" out to it. Each container
connects out to the Rivet control plane, which "places each Actor on one of your containers,
routes requests to it, and scales the load across them". To add capacity, add containers [3][7].
Self-hosting means running the Rivet Engine (Kubernetes, ECS, Docker Compose, VMs, Hetzner,
Railway, Render) plus worker nodes with `RIVET_ENDPOINT=https://<namespace>:<token>@<engine-host>`.
Rivet Cloud and BYOC run the same set-up, operated by Rivet [7][12].

**Process model.** "One process per Worker per instance. Rivet places Actors across instances" [10].
Orange pins RivetKit `3.1.2-rc.6` (commit `7d2fda3`), which needs native NAPI and Engine binaries.
Only Linux x64/arm64 and macOS hosts are supported; Windows is rejected [13].

**Ownership and placement.** The Rivet Engine owns placement: it "finds it, wakes it on one of
your containers, and routes each request to it" [3]. A Durable Object maps to an actor named by
the class in kebab case plus a short hash of deployment and class (for example
`greeter-5c8cd02c`), keyed by the canonical 64-hex object ID [13]. Named IDs are deterministic
within a deployment-and-class namespace. Orange states that its "encoded ID bytes are
runtime-local and are not expected to equal IDs issued by Cloudflare" [13]. During a rollout, old
and new runners overlap for about 100 s, and new objects can land on the old runner [8].
**(inference)** Single-writer fencing is the Engine's job, not the nodes'. Orange documents no
node lease, ownership record or epoch that a node keeps itself.

**Storage backends.** Durable Objects, KV, D1, queues and Workflows keep their data in actor
SQLite databases inside the Rivet Engine's storage, which Orange calls WarpDrive: "S3 with an SSD
tier in front", 0.6 ms from the SSD tier [9][11]. Rivet's self-host guide configures a local log
directory ("recent writes") and an `object_storage` primary (file system, S3, GCS, Azure) [20].
R2 is the exception. By default a bucket is one actor (bounded by one actor's storage). Set
`ORANGE_R2_<BUCKET>_S3_ENDPOINT` and it maps straight onto an S3-compatible bucket with
path-style keys `<endpoint>/<bucket>/<key>` [14]. cellb keeps R2 objects in a fleet bucket at
`r2/<bucket>/<key>`, with celld's `celld-r2` metadata entry [29], so the two layouts differ. Locally (`orange dev`) Engine state sits in
`.open-orange/rivetkit/` [13].

**Unknown:** the on-disk and in-bucket format of Rivet's actor storage. Orange's docs do not
describe it. Reading Rivet's engine source (`rivet-dev/rivet`, the storage/"depot" packages) would
settle it.

## 3. Compatibility in both directions

**A cellb project on Orange.** A cellb project is a standard Wrangler project (`wrangler.jsonc`
plus `main`) [21][22]. Orange reads the same files [2][12]. **(inference)** What carries over and
what does not:

- Workers, Durable Objects (SQLite classes), KV, D1, R2, Queues, Workflows, Cron, static assets,
  Worker Loader and the `ai` binding exist on both [3][21].
- cellb's `cellb.containers` key and its Wasmer/Lifo images [28] mean nothing to Orange. A
  `containers` class on Orange gets a `ctx.container` only for a Cloudflare Sandbox image [5].
  So cellb's container examples (Python in Wasmer, the Lifo notebook) do not run there. Whether
  Orange stops on the unknown top-level `cellb` key is unknown. Orange says only that "a few keys,
  such as legacy_assets, stop orange dev" [10]. Running `orange doctor` on
  `packages/containers/examples/python` would settle it.
- Behaviour that cellb keeps from celld does not hold on Orange: celld's error texts (`KV_ERROR: …`,
  `Worker failed: rejected: …`), the D1 bookmark `celld:primary`, and the `_cf_` authorizer
  wording [22]. Apps that depend on in-memory fields across idle periods over 10 s behave
  differently [4].
- Projects that set a compatibility date or flags Orange's profile does not match run on Orange's
  profile anyway [14].
- Storage does not move with the code. A cellb or celld bucket cannot be read by Orange (§4).

**An Orange app on cellb or celld.** Orange's examples carry "no OpenOrange imports" [12], so an
Orange app is a Cloudflare project. **(inference)** It runs on cellb for the shared subset. Not
on cellb: Hyperdrive, Browser Rendering, Email, Secrets Store, Version Metadata (listed as
"not provided by CellB" [31]), `cloudflare:sockets` (only loads [26]), and the Cloudflare
Sandbox SDK [28]. Orange's extensions ("Fork Durable Objects" via facet `clone()`, Node APIs
outside `nodejs_compat`, no memory cap) are not portable either [9][11]. celld lacks Workers AI,
Email, Hyperdrive, Browser Rendering, Rate Limiting and Tail Workers, by Orange's count [9].

## 4. Cluster-level interop

cellb shares a bucket with celld (celld's `own.json` CAS, node leases, LTX logs, the HMAC-signed
peer protocol v5) [22], and since cellb.dev#269 with workerd (workerd's ownership records,
snapshots and Cap'n Proto log batches, and its cluster port) [23][32]. Both work because each
runtime's nodes read and write the shared bucket themselves, through cellb's `Lease` and
`CellStorage` ports, and fence by epoch [24][25].

Orange is built the other way round. Nodes ("runners") hold no ownership records and never read a
bucket. They connect out to the Rivet Engine, which decides placement and owns storage [3][7].
**(inference)** So:

- **A shared bucket: no.** No documented layout to write, and the Engine is the only writer of
  its object storage. Writing into it behind the Engine would break its fencing.
- **A shared ID space: no.** Orange's IDs are runtime-local and differ from celld's
  (`cells:v1:<len>:<script>:<class>`), workerd's (`<script>-<Class>`) and Cloudflare's [13][22][23].
  Even a shared name gives a different ID.
- **A shared protocol: only by cellb becoming a Rivet runner.** A cellb node would have to speak
  the runner protocol to the Engine and host actors (rivetkit is Apache 2.0 [19]). That would make
  cellb a node of a Rivet cluster, not a peer of Orange on equal terms. Its storage would be the
  Engine's, not celld's or workerd's format. The runner protocol is not documented on Orange's
  site; reading `rivet-dev/rivet` would settle whether it is stable and open.
- **Data exchange: yes, through migration.** The practical interop path is the one Orange uses
  for Cloudflare: an export route on the source and a lazy copy plus backfill on the target (§ on
  #234).

## 5. License, maturity and activity

- **License:** Apache 2.0 (`LICENSE`, `package.json` `"license": "Apache-2.0"`) [12]. Its
  dependencies: rivetkit and `@rivet-dev/agentos` and `@rivet-dev/sandbox-adapter` are Apache 2.0.
  `@rivet-dev/durable-object-migrator` is MIT [19][18]. Rivet itself is Apache 2.0 [11].
- **Maintainer:** Rivet Gaming, Inc. ("Rivet"), with Rivet Cloud and BYOC as paid offers [1][12].
  Orange says Rivet "has invested in this platform since December 2024" [9].
- **History:** the public history starts with one squashed commit, `f6e0201` "feat: OpenOrange",
  on 2026-11-11. HEAD is `d29104f` on 2026-12-02. 163 commits. Most are on 2026-11-12 (71) and
  2026-11-21 (23); two after 2026-11-25 [16]. The internal spec is dated 2026-09-06 [15], and the
  npm package was created on 2026-09-04 [17], so work predates the public repository.
- **Releases:** 15 tags in 15 days: v0.0.2 and v0.0.3 (2026-11-11/12), v1.0.0 (2026-11-12), up
  to v1.0.8 (2026-11-25), with release candidates for v1.0.4 and v1.0.6. npm `latest` is 1.0.8 [16][17].
- **Contributors (git authors):** 7 distinct names. Nathan Flurry (84 commits under three
  addresses) and Sree Narayanan (75) wrote almost all of it [16].
- **Maturity markers:** it pins a RivetKit release candidate [13]. Durable Objects are "Partial",
  hibernation is emulated, and 46 of 66 claims "fully hold" in its own matrix [8].
- **Unknown:** stars, forks, open issues and GitHub's contributor count. The GitHub API and
  github.com both answered 403 from this session. `gh api repos/rivet-dev/open-orange` from a
  session with access would settle it.

## What it changes for cellb.dev#233 and #234

**#233 (container pools as a service any Workers/DO runtime can use).** Orange already does the
"pool as a service" idea, at a different seam [5]:

- It does not implement `ctx.container` over arbitrary images. It implements Cloudflare's
  **Sandbox SDK** (`@cloudflare/sandbox`: `exec`, streamed output, files, processes,
  `gitCheckout`, preview URLs) and a subset of `ctx.container` for Sandbox images. Both go through
  one provider interface, `ORANGE_SANDBOX_PROVIDER`.
- Providers come from `@rivet-dev/sandbox-adapter` (E2B, Daytona, Freestyle) and
  `@rivet-dev/agentos` (an in-process VM) [5][19]. **(inference)** A cellb pool (Wasmer, Lifo)
  could reach Orange as one more provider of that adapter. That is the "Orange: per the Orange
  research" line of #233. It needs the adapter's provider interface (Apache 2.0, in
  `rivet-dev/agents`) and a network protocol for the pool, which #233 already asks for.
- **(inference)** The Sandbox SDK surface is a better common port than `ctx.container` for
  agent-style use: it is what Orange runs on every provider. cellb today says
  `@cloudflare/sandbox` "does not run", because its control server lives in the Docker image [28].
  Implementing the SDK's Durable Object over cellb's `ContainerEngine`, as Orange does over its
  providers, would let the same Worker code use a pool on wrangler, cellb and Orange.
- Orange keeps "one sandbox per object". The object stores the sandbox's id and reconnects after a
  restart [5]. That matches #233's question of which side keeps the one-container-per-cell rule:
  on Orange, the Durable Object side.

**#234 (migration off Cloudflare, and whether cellb can offer the same).**

- **What moves:** SQLite-backed Durable Objects, live (SQL tables, rowids, indexes, triggers,
  views, AUTOINCREMENT counters, KV values, a pending alarm). D1 moves with a write outage of
  about 3 minutes per GB through Cloudflare's export API. KV, R2, Queues, Workflows, Secrets and
  the rest do not move; R2 is copied with `rclone`. KV-backed classes (`new_classes`), facets,
  FTS5 virtual tables and objects in a jurisdiction cannot move [6].
- **How it moves:** `orange migrate prepare` writes a wrapped copy of the Worker (each SQLite
  class passed through `migratable()`, routes `/__migrate/*` and `/__migrate-d1/*`). That copy is
  deployed to Cloudflare with a `WORKER_MIGRATOR_TOKEN`. Then: deploy to Rivet with
  `ORANGE_MIGRATE_WORKER_URL`, move D1, switch DNS, and each object copies itself on its first
  request. `orange migrate backfill` copies the rest, using Cloudflare's API to list objects.
  Cloudflare refuses requests for a moved object, so a write never lands twice. Rollback: point DNS
  back and set `MIGRATOR_DISABLED` [6][18].
- **What "transparent" covers:** the code and the Wrangler config do not change; named objects
  keep their names (their ID string differs); `newUniqueId()` IDs keep the same string; writes on
  the target never sync back [6].
- **The engine of it is reusable.** `@rivet-dev/durable-object-migrator` (MIT) has a Worker side
  (`/worker`: `migratable`, `migrationRoute`) and a client side (`/client`: `createClient`,
  `resolve`, `exportObject` yielding SQL pages, `backfill`). It names Postgres, Rivet Actors and
  SQLite files as destinations [18]. **(inference)** A cellb destination is a `migrate()` that
  writes the SQL pages into a cell's SQLite file in celld's or workerd's table layout, before the
  cell first opens. Combined with cellb's existing `importCells`/`exportCellFiles(dir, { handOver
  })` (#199) [30], this gives a Cloudflare → cellb path with no new protocol.
- **cellb ↔ Orange (inference):** no shared bucket (§4), so moves go through export and import.
  If cellb served the migrator's Worker-side routes (`/__migrate/*`) for its own objects, Orange's
  lazy migration could pull from a cellb deployment as it pulls from Cloudflare. Backfill would
  still need a way to list objects, which the migrator gets from Cloudflare's API. In the other
  direction, cellb would need an export from Orange. Orange claims live moves "between OpenOrange
  deployments" [9] but documents no export route for that.
- **Recommendation for #234 (inference):** integrate with Orange's tooling at the package level.
  Use the MIT migrator as cellb's Cloudflare exporter, rather than writing an exporter or adopting
  the `orange` CLI. Do not pursue cluster interop with Orange.

## Follow-ups

1. **[cellb.dev#325](https://github.com/statewalker/cellb.dev/issues/325) — Cloudflare → cellb live migration with `@rivet-dev/durable-object-migrator`.**
   Write a cellb destination for the migrator's client: a `migrate({ id })` that pulls
   `exportObject()` pages and writes them into a cell's SQLite in the bucket's format (celld or
   workerd tables: `_cf_KV`, alarm), maps Cloudflare's `_cf_KV` values and the pending alarm, and
   resolves named objects by name to cellb's own IDs. Add a `cellb migrate` command (or a
   `cellb serve` option) for lazy copy on first request and backfill. Acceptance: an e2e test where
   a wrapped Worker on `wrangler dev` stands in for Cloudflare, `cellb serve` takes the traffic,
   and a counter class moves by lazy copy and by backfill with no lost or doubled writes. The test
   covers a named object, an alarm, and the refusal on the source after the move. Part of #234.
2. **[cellb.dev#326](https://github.com/statewalker/cellb.dev/issues/326) — accept foreign unique IDs on import.** Cloudflare-issued `newUniqueId()`
   strings keep their value on Orange [6]. cellb validates IDs against its own HMAC namespace
   [22][23], so imported unique IDs would likely be refused **(inference)**. Scope: decide and
   implement how an imported cell keeps an ID string cellb did not issue (an alias table, or
   accepting it within the class namespace), without weakening cross-class rejection. Acceptance:
   a unit test where `idFromString()` of an imported Cloudflare-format unique ID reaches the
   imported cell, and a malformed or cross-class ID is still rejected.
3. **[cellb.dev#327](https://github.com/statewalker/cellb.dev/issues/327) — serve the migrator's export routes from cellb (cellb → Orange and others).**
   Implement the Worker-side protocol of `@rivet-dev/durable-object-migrator` (`/__migrate/*`:
   resolve, export as SQL pages, block after copy, rollback flag) for cellb-hosted objects. Then
   `orange migrate` with `ORANGE_MIGRATE_WORKER_URL` set to a cellb URL can pull objects lazily.
   Acceptance: `orange dev`, pointed at a `cellb serve` node, copies a cellb Durable Object on first
   request, and cellb then refuses requests for it. Report whether backfill can work without
   Cloudflare's list API. Part of #234.
4. **[cellb.dev#328](https://github.com/statewalker/cellb.dev/issues/328) — run the Cloudflare Sandbox SDK on cellb's container engines.** Orange runs
   `@cloudflare/sandbox` by mapping its Durable Object onto a provider instead of the Docker control
   server [5]. Do the same over cellb's `ContainerEngine` (Wasmer, Lifo): `getSandbox`, `exec`,
   `execStream`, files, processes. Acceptance: Orange's `examples/sandbox`-style Worker (exec,
   files, a background process) runs unchanged on cellb in Node with Lifo and with Wasmer, and the
   unsupported calls throw named errors. Feeds #233.
5. **[cellb.dev#233](https://github.com/statewalker/cellb.dev/issues/233) (added there) — a cellb pool as a `@rivet-dev/sandbox-adapter` provider.** Read the
   provider interface in `rivet-dev/agents` and prototype a provider that talks to a remote cellb
   pool over #233's network protocol. Acceptance: `orange dev` with that provider runs `exec()` in
   a Wasmer or Lifo sandbox served by a cellb pool process. Add this as a line item on #233, not
   as a separate issue, unless #233's protocol work is already done.
6. **[cellb.dev#329](https://github.com/statewalker/cellb.dev/issues/329) — record cellb's conformance corpus on Orange.** Run the corpus projects (celld
   examples, probe projects, workerd DO tests) on `orange dev` and record transcripts as a third
   column. Acceptance: a generated table (`docs/orange-compatibility.md` or a column in
   `conformance.md`) listing each scenario as same / differs / fails on Orange, from a recorded run
   with Orange's version pinned. Tells users which cellb projects run on Orange unchanged.
7. **[cellb.dev#330](https://github.com/statewalker/cellb.dev/issues/330) — run `packages/platform` on Orange.** The platform is composed into one Worker for
   Wrangler, celld and cellb [21]. Try `orange dev` (and `orange doctor`) on it. Acceptance: the
   platform's smoke e2e passes on `orange dev`, or each blocker is filed with the binding or API
   that fails. Input for the platform-portability issue in statewalker-root.
8. **[cellb.dev#331](https://github.com/statewalker/cellb.dev/issues/331) — check celld's activity and the choice of judge.** Orange states that celld has
   had no commit or release since v0.6.3 (2026-10-21), after Cloudflare acquired Deno, and that
   its pull requests are disabled [9]. cellb pins celld 0.6.3 and uses it as the conformance judge
   [27]. Scope: verify from `denoland/celld`'s own history and issues, and decide whether workerd
   becomes the primary judge, now that cellb shares workerd's format (#269). Acceptance: a dated
   decision (ADR in cellb.dev) with the evidence.
9. **[cellb.dev#332](https://github.com/statewalker/cellb.dev/issues/332) — fix the stale containers row in the root README.** `README.md` says containers
   are "no; reported in `unsupported`" on cellb [21]. `celld-compatibility.md` and
   `services/containers.md` say experimental, on Wasmer or Lifo [22][28]. Acceptance: the README
   row matches `celld-compatibility.md`.
10. **[statewalker-root#278](https://github.com/statewalker/statewalker-root/issues/278) (added there) — no cluster interop with Orange, recorded.** Add Orange to the runtimes
    subject's comparison material (the comparison-site issue): a fleet on the Rivet Engine,
    Engine-owned storage, runtime-local IDs, so no shared bucket or peer protocol with cellb.
    Revisit only if Rivet documents a stable runner protocol. Acceptance: the comparison issue
    links this note, and lists Orange with these properties.

## Sources

1. OpenOrange home page, https://openorange.dev/ (JSON-LD: publisher Rivet Gaming, Inc., Apache
   2.0, repository `rivet-dev/open-orange`)
2. Documentation introduction, https://openorange.dev/docs/
3. Architecture, https://openorange.dev/docs/architecture/
4. Durable Objects binding, https://openorange.dev/docs/bindings/durable-objects/
5. Sandbox and Containers, https://openorange.dev/docs/bindings/sandbox/
6. Migrate from Cloudflare, https://openorange.dev/docs/migrate/
7. Deploy and self-host, https://openorange.dev/docs/deploy/
8. Compatibility (test results, run 2026-11-10), https://openorange.dev/docs/compatibility/
9. OpenOrange vs celld (as of 2026-11-12), https://openorange.dev/vs-celld/
10. OpenOrange vs workerd, https://openorange.dev/vs-workerd/
11. OpenOrange vs Rivet, https://openorange.dev/vs-rivet/
12. `rivet-dev/open-orange` at `d29104f726f1a37bdd0b77b81523fc0e9e675083`
    (https://github.com/rivet-dev/open-orange): `README.md`, `LICENSE`, `package.json` (1.0.8),
    `packages/runtime-node/package.json`, `docs/modules/worker-loader.mdx`
13. Same commit: `docs/internals/durable-objects.mdx` (actor definitions, RivetKit pin, Engine
    storage, IDs and namespaces)
14. Same commit: `docs/modules/r2.mdx` (S3 backend), `docs/modules/globals.mdx` (fixed
    compatibility profile)
15. Same commit: `docs-internal/specs/open-orange.md` (dated 2026-09-06)
16. Same repository: `git log` (163 commits, first `f6e0201f3fe5f56cc11fbfa963a35ae7fcd90f23`
    2026-11-11), `git shortlog -sne`, `git tag` (v0.0.2 to v1.0.8)
17. npm registry, https://registry.npmjs.org/open-orange (created 2026-09-04, latest 1.0.8)
18. `@rivet-dev/durable-object-migrator` 1.0.3, npm tarball `README.md` and `package.json` (MIT,
    https://github.com/rivet-dev/durable-object-migrator)
19. npm registry metadata: `rivetkit` 3.1.2 (Apache-2.0, `rivet-dev/rivet`),
    `@rivet-dev/sandbox-adapter` 0.5.8 (Apache-2.0, `rivet-dev/agents`), `@rivet-dev/agentos`
    0.4.9 (Apache-2.0)
20. Rivet self-hosting, Docker Compose control plane,
    https://rivet.dev/docs/deploy/self-host/control-plane/docker-compose/
21. `statewalker/cellb.dev` at `b59599056f49c74e770fa015cad81e36590cc0a2`
    (`/home/user/statewalker-root/repos/cellb.dev`): `README.md`
22. Same: `packages/cellb/docs/celld-compatibility.md`
23. Same: `packages/cellb/docs/workerd-format.md`
24. Same: `packages/cellb/docs/architecture.md`
25. Same: `packages/cellb/docs/ownership-and-durability.md`
26. Same: `packages/cellb/docs/gaps.md`
27. Same: `packages/cellb/docs/conformance.md`
28. Same: `packages/cellb/docs/services/containers.md`
29. Same: `packages/cellb/docs/services/r2.md` (R2 at `r2/<bucket>/<key>` with `celld-r2`
    metadata, unlike Orange's plain S3 keys [14])
30. Same: `packages/cellb/docs/browser-host.md` (`exportCells()`, `importCells`, #199)
31. Same: `packages/cellb/src/project/host-support.ts` (binding kinds cellb does not provide)
32. `statewalker/cellb.dev` issues #233, #234 and #269, read through the GitHub REST API
