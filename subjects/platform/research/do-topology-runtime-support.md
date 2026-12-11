# DO topology: what the runtimes offer for many Durable Objects of one class, and calls between them

Research for [statewalker-root#716](https://github.com/statewalker/statewalker-root/issues/716),
part of the map [#715](https://github.com/statewalker/statewalker-root/issues/715), 2026-12-11.
It builds on [fragment-do-rpc](fragment-do-rpc.md) (2026-11-17) and
[runtime-capabilities](runtime-capabilities.md) (2026-12-03), and says only what is new or
changed since them.

## Sources

- **workerd** at tag `v1.20261209.1` (commit `db93892`, 2026-12-08), the `latest` version on npm
  on the read date (1.20261209.1, published 2026-12-10). Read from a sparse clone of
  `github.com/cloudflare/workerd`: `src/workerd/server/workerd.capnp`, `server/actor.rs`,
  `server/loader.rs`, `cli/wrangler.rs`, `cli/help.rs`, `cluster/deploy.rs`,
  `facet-tree-index.h`. Paths below are relative to `src/workerd/server/`.
- **CellB** (`packages/cellb` of `statewalker/cellb.dev`) at `ced2bd5` (2026-12-10), the clone in
  `repos/cellb.dev`. Paths below are relative to `packages/cellb/`.
- **Not reachable from this session:** `workerd.dev` and `developers.cloudflare.com` (the network
  proxy refused both hosts). Cloudflare facts are those [fragment-do-rpc](fragment-do-rpc.md)
  read on 2026-11-17, not re-read.

Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Short answer

- **Addressing works everywhere.** `idFromName` takes any string, so `<config-id>/<fragment-id>`
  is a valid name on workerd and CellB; ids are an HMAC over a per-class namespace key, and the
  name comes back as `ctx.id.name` when the object is woken by id. The namespace key derives from
  the Worker's `name` on both runtimes, so that name must stay stable.
- **Sleeping costs differ.** workerd shuts an object down after 10 s idle (WebSockets
  hibernated) and drops its slot after 70 s without clients, keeping only its SQLite file on
  disk; nothing caps the number of objects. CellB can hibernate idle objects and close their
  databases, but **only when its low-level runtime is asked to**: `loadProject` and the fragment
  host do not turn it on, so their objects stay resident until the project closes. In a browser,
  one worker holds about 20,000 small open cells (a 2 GiB SQLite heap), and any number on disk.
- **No runtime wakes a set of objects.** An object wakes on a request, an RPC call or its alarm.
  A configuration that reloads must call its fragment instances itself, or let them wake lazily
  on their first call.
- **Calls between objects of different projects** work on CellB's fragment host (service bindings
  to another fragment's entrypoint, `fetch` and JS RPC, cloneable values only). workerd supports
  them only in a **Cap'n Proto config**: its native `wrangler.json` mode serves one project and
  refuses `services`, `worker_loaders` and a `script_name` on a DO binding.
- **Storage is one SQLite database per object** on both. Export and import exist on CellB per
  project (all of a fragment's cells as files); workerd has none beyond its files on disk and its
  cluster bucket, whose layout CellB can read and write.
- **Topology (inference):** the configuration DO keeps its fragment instances as plain data
  (fragment id, instance name), never as stubs, and calls each through the fragment's entrypoint;
  the host must add per-configuration ingress, idle hibernation on CellB, and a multi-project
  config on workerd.

## What changed since the earlier notes

| Earlier finding | Now |
|---|---|
| workerd is reached through `wrangler dev`, several projects with `-c a -c b` ([runtime-capabilities](runtime-capabilities.md) §2) | `workerd serve` reads a `wrangler.json(c)` itself (`cli/wrangler.rs` 5–24), but **one project**, without `services` or `worker_loaders` (the struct `Wrangler`, `deny_unknown_fields`, lines 114–158, has neither field) and without `script_name` on DO bindings (`DurableObjectBinding`, 358–363). Several Workers need a `.capnp` config or a cluster's deployments. |
| workerd's DO storage is local only | **Clusters** (experimental): instances share a bucket (S3, GCS, Azure), each object runs on one leader, any instance routes to it, and a stopping instance hands its objects to its peers (`workerd.capnp` 134–223, 374–420). |
| CellB has no multi-project host ([fragment-do-rpc](fragment-do-rpc.md) §2) | `createFragmentHost` (Node) and `joinFragmentShards` (browser) hold many projects; service bindings between them work, by placement (`README.md` 213–321). |
| CellB does not support `renamed_classes` ([runtime-capabilities](runtime-capabilities.md) §2) | It does, and `deleted_classes`; a class keeps its storage name across renames (`docs/services/durable-objects.md` 64–92). `transferred_classes` is still not supported. |
| CellB stores only celld's format | `format: "workerd"` gives workerd's ids and tables, and CellB joins a workerd cluster as a node (`docs/workerd-format.md` 1–22, 75–150). |
| Stubs cannot be stored | On workerd and CellB, `ctx.exports.X({ props })` stubs, class handles, and persistent stubs from `ctx.restore(params)` (`allow_irrevocable_stub_storage`) can be stored in DO storage, within one project (`docs/services/durable-objects.md` 107–117; workerd `server/actor.rs` 121). |

## 1. workerd (1.20261209.1)

**Naming.** A namespace's `uniqueKey` is hashed into every id; ids cannot be forged without it,
and losing it loses the data (`workerd.capnp` 1199–1211). From a wrangler config, the key is
`<name>-<storage key>`, the storage key being the class name at creation, kept across renames
(`cli/wrangler.rs` 786–801, `do_classes` 1876–1916; `workerd.capnp` 209–212). "Deploying the
project under another name creates separate Durable Objects. They start empty" (`workerd.capnp`
212). Any string is a valid `idFromName` name.

**Many instances, sleeping.** `server/actor.rs` 8–13 and 92–94: "an actor idle for ten seconds is
shut down, its WebSockets hibernated, and rebuilt by the next request; a container with no clients
and no access for seventy seconds is dropped by the namespace's cleanup loop". A container keeps
its hibernation manager and facets across the eviction (1158–1176, 1654–1657). `preventEviction`
pins a namespace's objects in memory, workerd only (`workerd.capnp` 1230–1235). No limit on the
number of objects appears in the namespace (`server/actor.rs`; no constant bounds `actors`). A
sleeping object costs its files on the disk service: `<uniqueKey>/<id>.sqlite` (plus WAL files)
under `localDisk` (`workerd.capnp` 1319–1328). `inMemory` storage lasts only as long as the
process (1310–1317).

**Waking.** A request, an RPC call or an alarm rebuilds the object. Alarms are kept per namespace
in a `metadata.sqlite` and run "on actors the namespace starts for them" (`server/actor.rs`
127–130, 634; `server/actor_alarms.rs` 5–8). Nothing wakes a group of objects.

**Calls between objects.**
- Within one Worker: stubs from `idFromName`/`getByName`, `fetch` and JS RPC; `ctx.exports`
  namespaces.
- Between Workers, in a `.capnp` config only: a `service` binding with `entrypoint` and `props`
  (`workerd.capnp` 738–770, 959–960); a `durableObjectNamespace` with `serviceName`, "discouraged
  … specify a `service` binding to that worker, and have the worker implement an appropriate API"
  (1082–1097); a `durableObjectClass` binding for facets (962–964); a `workerLoader` binding,
  whose loaded Workers are cached by name and unloaded when unused (1028–1041;
  `server/loader.rs` 5–10).
- In wrangler mode: none of these. Fields outside the supported list are an error
  (`cli/wrangler.rs` 17–24).
- In a cluster: every instance must have the same config; deployments published to the bucket
  (`workerd deploy`) are served beside it, each a service named after the deployment, read only
  at startup (`workerd.capnp` 148–218). A wrangler deployment has no `services` either, so two
  wrangler deployments cannot bind each other **(inference from the same struct)**. A `fetch()`
  to an object that moves is forwarded; a JS RPC call through a stub may fail once, retryable
  (`workerd.capnp` 414–416).

**Storage, export, import.** SQLite backs every object; `enableSql` exposes `storage.sql`
(`workerd.capnp` 1237–1243). No export or import API: the objects are the `.sqlite` files, or, in
a cluster, snapshots and per-commit page batches in the bucket. A `localDisk` that already holds
objects is refused when the instance joins a cluster; "they are not imported" (`workerd.capnp`
143–146).

## 2. CellB on Node, and in the browser

**Naming.** Ids are derived synchronously as celld does (`cells:v1:<len>:<script>:<class>`) or,
with `format: "workerd"`, from workerd's `<script>-<Class>` (`src/core/id.ts` 23–38;
`docs/workerd-format.md` 6–13). The name is restored as `ctx.id.name` when an object is woken by
id (`docs/celld-compatibility.md` 85). In the fragment host, each fragment is a project of its own
namespace and data directory (`<data>/fragments/<id>/`), so two fragments may use the same Worker
name and class names without sharing a cell (`src/project/fragment-host.ts` 1–13).

**Many instances, sleeping.**
- The runtime can hibernate objects idle for `hibernateAfterMs` (instances dropped; storage and
  hibernatable WebSockets kept) and close their databases after `closeDatabaseAfterMs`, keeping
  the cell's lease. Both are off by default (`src/core/runtime.ts` 139–147, 662–671, 727–737;
  `README.md` 546–551).
- **Nothing above the core turns them on.** `LoadProjectOptions` has no such field
  (`src/project/built-project.ts` 61–88), and no file under `src/` outside `core/runtime.ts`
  references `hibernateAfterMs`, `hibernateIdle` or `closeDatabaseAfterMs`
  **(inference from a search of `src/`)**. Under `loadProject` and the fragment host, an object
  stays in memory with its database open until its project closes.
- Browser capacity, measured in Chromium (`docs/browser-capacity.md` 36–48, 87–89, 173–184): about
  155–240 KB per open cell, 20,000 small open cells per worker (SQLite WASM's 2 GiB heap, which
  never shrinks), about 125 workers per tab at about 40 MB each, and about 32,000 cells across
  four workers before OPFS failed (likely the off-the-record quota). Cells on disk cost about
  26 KB each and are not limited by memory once idle databases close. Waking a closed cell takes
  10–12 ms; creating one 12–17 ms.
- Node: about 120 KB of SQLite heap per open connection with the same build
  (`docs/browser-host.md` 24–30). No Node capacity measurement exists.
- Bun: not mentioned in the package or its docs; the package requires Node 22.13 or later
  (`package.json` `engines`), for `node:sqlite`.

**Waking.** An object wakes on a request, a call or its alarm. Alarms live in the cell
(`_cf_ALARM`) and survive restarts and moves (`docs/ownership-and-durability.md` 124–139); each
runtime instance keeps an alarm index (`__cellb/alarms`, per shard in a browser) and reads it at
start (`docs/browser-host.md` 320–324). A browser runs nothing while no tab is open
**(inference)**. `runtime.openObject(binding, id)` opens one object without calling a method
(`src/core/runtime.ts` 229–234). Nothing wakes a group.

**Calls between objects.**
- Within a project: stubs, JS RPC, `ctx.exports.<Class>` namespaces, persistent stubs
  (`ctx.restore`), stored `ctx.exports.X({ props })` stubs (`docs/services/durable-objects.md`
  104–117). Stubs pass by reference within one runtime, and fail with `DataCloneError` towards
  another node (tab, shard, peer) (`docs/gaps.md` 20–47). A facet's persistent stub cannot be
  stored (`docs/gaps.md` 127–131).
- Between fragments of a host: `services: [{ binding, service, entrypoint?, props? }]` naming
  another fragment's id is a working binding, `fetch` and JS RPC, on Node and in a browser. It
  runs in-runtime, through the router to another shard, or over HTTP to another host by the route
  table. Contracts carry only structured-cloneable values and at most one `ReadableStream` per
  call and answer; a function, `RpcTarget`, stub or `Request` fails in every placement. A binding
  is resolved per call and fails with `ServiceUnavailableError` while either side is inactive
  (`README.md` 295–321; `src/project/service-bindings.ts` 1–16; `src/project/fragment-host.ts`
  194–213).
- `durable_objects.bindings[].script_name` stays unsupported: "a fragment reaches another's
  objects through its entrypoint" (`README.md` 320–321).
- **Ingress goes to one object per fragment:** `/fragments/{id}/…` reaches `idFromName(<id>)` of
  the fragment's entry binding, directly, not through the Worker's `fetch`
  (`src/project/fragment-host.ts` 377–394).

**Storage, export, import.** One SQLite database per cell, `node:sqlite` on Node, SQLite WASM on
OPFS in a browser (`docs/services/durable-objects.md` 3–7, 45–62). Export and import exist at the
level of a project's data:
- Node: `exportCellFiles(dir, { handOver })`, `importCellFiles`, `reactivateCellFiles`; the
  fragment host's `disable`, `exportData`, `importData`, `reactivate` move a fragment's whole data
  directory (`README.md` 238–258; `src/project/cell-files.ts` 77–95).
- Browser: `exportCells()` and `loadProject(…, { importCells })`, the same file names as Node's,
  and the browser fragment host's `exportData`/`importData` (`docs/browser-host.md` 367–415).
- From Cloudflare: `seedCell: cloudflareImport(…)`, a lazy per-object import by name
  (`src/migrate/cloudflare-import.ts` 11–28).
- To and from workerd: a shared cluster bucket in workerd's layout (`docs/workerd-format.md`
  75–110).

## 3. Cloudflare (reference only)

From [fragment-do-rpc](fragment-do-rpc.md) §1 and §3, not re-read: cross-script DO RPC through
`script_name` and service bindings to `WorkerEntrypoint`s exist; Dynamic Workers run DO classes as
facets of a loader DO, each with its own SQLite database, and a loaded Worker's `env` takes only
cloneable values and service bindings; one object per fragment is the "global singleton"
anti-pattern, with a soft limit of about 1,000 requests per second per object. Eviction cannot be
turned off there (`workerd.capnp` 1235).

## 4. Capability tables

### workerd 1.20261209.1

| Capability | `workerd serve wrangler.json` | `.capnp` config | Cluster |
|---|---|---|---|
| `idFromName(<config>/<fragment>)`, `ctx.id.name` | yes | yes | yes |
| Objects per host | no limit in the namespace; disk-bound | the same | spread over instances |
| Idle objects | shut down after 10 s, slot dropped after 70 s; `preventEviction` not in wrangler fields | the same; `preventEviction` available | the same |
| WebSocket hibernation | yes | yes | sockets close on handoff |
| Wake on request, RPC, alarm | yes | yes | yes; alarms move with objects |
| Wake a set of objects | no | no | no |
| RPC within one Worker | yes | yes | yes; one retryable failure on a move |
| Service bindings to another Worker | no (`services` refused) | yes, with `entrypoint` and `props` | config services yes; wrangler deployments no |
| DO binding to another Worker's class | no (`script_name` refused) | `serviceName`, discouraged | as the config |
| Worker Loader, facets | no (`worker_loaders` refused) | yes | as the config |
| Storing stubs | `allow_irrevocable_stub_storage` | the same | channel tokens pass stubs |
| SQLite per object | yes, files `<uniqueKey>/<id>.sqlite` | yes | local copy plus bucket |
| Export, import | files only | files only | bucket layout (CellB reads it) |

### CellB on Node, and in the browser

| Capability | Node (`loadProject`, `createFragmentHost`) | Browser (`loadProject`, `joinFragmentShards`) |
|---|---|---|
| `idFromName(<config>/<fragment>)`, `ctx.id.name` | yes | yes |
| Objects per host | not measured; about 120 KB SQLite heap per open cell | about 20,000 open small cells per worker; on disk, the OPFS quota |
| Idle objects | stay resident: hibernation and database closing exist in the core but are not turned on | the same |
| WebSocket hibernation | yes | yes, over MessagePorts |
| Wake on request, RPC, alarm | yes; alarm index read at start | yes, while a tab runs |
| Wake a set of objects | no (`openObject` opens one) | no |
| RPC within one project | yes; stubs by reference | yes; stubs refused between shards |
| Service bindings to another fragment | yes, in the fragment host; cloneable values and one stream | yes, in the fragment shards |
| DO binding to another project's class | no (`script_name` reported unsupported) | no |
| Worker Loader, facets | yes; `getDurableObjectClass` props ignored | yes, a Dedicated Worker per loaded Worker |
| Storing stubs | `ctx.exports.X({ props })`, class handles, persistent stubs; not facets' | the same |
| SQLite per object | `node:sqlite` | SQLite WASM on OPFS |
| Export, import | per project or fragment: files, hand-over guard | per project or fragment: `exportCells`, `importCells`, `exportData` |
| Bun | not documented; Node ≥ 22.13 required | n/a |

## 5. Implications for the topology

Map #715's model: one **runtime configuration** DO per workspace references the **fragment
instance** DOs it uses, one per (configuration, fragment), and reactivates them when it reloads.

1. **Key each fragment instance in the fragment's own namespace (inference).** The binding
   already selects the fragment, so the instance name can be the configuration id; a composite
   `<config-id>/<fragment-id>` also works and reads back as `ctx.id.name`, which helps logs and
   exports. The fragment's Worker `name` (the fragment id, dots as dashes) must stay stable on
   both runtimes, since ids derive from it.
2. **Reference instances as data, not stubs.** Stubs do not cross fragments on CellB and are not
   storable across Workers on workerd; persistent stubs work only within one project. The
   configuration DO stores `{ fragmentId, instanceName }` and calls through a service binding to
   the fragment's `WorkerEntrypoint`, passing the configuration id as an argument or in `props`.
   The entrypoint does `getByName(instanceName)`. This is the layering
   [fragment-do-rpc](fragment-do-rpc.md) §5 recommended, now keyed per configuration.
3. **Reactivation is the configuration's job.** No runtime wakes a set. Either the configuration
   DO fans out an explicit `activate(config)` call to each instance when it loads, or instances
   wake lazily on their first call. Lazy waking is cheaper and works on every runtime; the
   explicit call is needed only for instances that must run before anyone calls them, and those
   could set their own alarm instead.
4. **Sleeping instances cost nothing on workerd and memory on CellB.** CellB's hosts must expose
   and turn on `hibernateAfterMs` and `closeDatabaseAfterMs`, or many configurations per user will
   keep every instance's database open. That is a gap to file in `statewalker/cellb.dev`.
5. **Ingress must address an instance.** CellB's `/fragments/{id}/…` reaches only
   `idFromName(<id>)`. Per-configuration instances need a path such as
   `/configs/{config}/fragments/{id}/…` that the host maps to the instance name, or forwarding
   from the singleton. This amends [fragment-host-and-routing](../adr/2026-11-21-fragment-host-and-routing.md)
   and [route-table-and-discovery](../adr/2026-11-21-route-table-and-discovery.md).
6. **workerd needs a multi-project config.** Its wrangler mode serves one project without service
   bindings, so a workerd host must generate a `.capnp` config: one service per fragment, its DO
   namespaces with `uniqueKey` `<fragment>-<Class>` (the same keys as wrangler mode, so data stays
   compatible), and service bindings with `entrypoint` and `props` **(inference)**. The
   [runtime-portability](../adr/2026-12-03-runtime-portability.md) ADR should say so when it moves
   from celld to workerd.
7. **Export works per fragment, not per configuration.** CellB moves a fragment's whole data
   directory; moving one configuration means selecting its instances' cells by id across every
   fragment it uses. Cells are files named by id, so this looks feasible but is not built
   **(inference)**. On workerd, only the files or the cluster bucket exist.
8. **Facets are an alternative to prototype.** Fragment instances could run as facets of the
   configuration DO (Worker Loader plus `ctx.facets`): each keeps its own SQLite database, stored
   and expired with its parent, so reload, sleep and export become one unit. Costs: every
   fragment of a configuration shares one object's single thread; workerd offers it only in a
   `.capnp` config; on CellB a facet's persistent stub cannot be stored and
   `getDurableObjectClass` ignores `props`.
9. **Clusters are optional for now.** workerd clusters, with CellB nodes in the same bucket, spread
   objects over hosts and route calls to them. Multi-region placement is out of the map's scope,
   but nothing in the topology above prevents using them later.

## Sources

- workerd `v1.20261209.1` (`db93892`): https://github.com/cloudflare/workerd/blob/v1.20261209.1/src/workerd/server/workerd.capnp,
  `src/workerd/server/server/actor.rs`, `server/actor_alarms.rs`, `server/loader.rs`,
  `src/workerd/server/cli/wrangler.rs`, `cli/help.rs`, `src/workerd/server/cluster/deploy.rs`,
  `src/workerd/server/facet-tree-index.h` (same base); the npm registry entry
  https://registry.npmjs.org/workerd (`latest` 1.20261209.1).
- CellB, `repos/cellb.dev` at `ced2bd5`: `packages/cellb/README.md`, `docs/services/durable-objects.md`,
  `docs/services/durable-object-facets.md`, `docs/gaps.md`, `docs/browser-capacity.md`,
  `docs/browser-host.md`, `docs/workerd-format.md`, `docs/ownership-and-durability.md`,
  `docs/celld-compatibility.md`, `docs/migrate-from-cloudflare.md`, `src/core/id.ts`,
  `src/core/runtime.ts`, `src/project/fragment-host.ts`, `src/project/service-bindings.ts`,
  `src/project/built-project.ts`, `src/project/cell-files.ts`, `src/migrate/cloudflare-import.ts`.
- Earlier notes: [fragment-do-rpc](fragment-do-rpc.md), [runtime-capabilities](runtime-capabilities.md).
