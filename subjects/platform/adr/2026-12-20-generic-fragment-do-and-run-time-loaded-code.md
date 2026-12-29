# One generic FragmentDO per host: fragment code loaded at run time, one dynamic worker per object

**Status**: accepted, 2026-12-20, by the human (spec
[statewalker-root#977](https://github.com/statewalker/statewalker-root/issues/977)), after a check
against the planned work that changed points 2, 3, 7 and 11 (recorded on #977). Decided on the
results of the prototype [statewalker-root#974](https://github.com/statewalker/statewalker-root/issues/974)
([fragment-do-limits](../research/fragment-do-limits.md), statewalker/statewalker-platform#500) and
the research of root PR #957 (`runtime-loaded-fragments.md`, `facet-per-fragment.md`, prototype
statewalker/statewalker-platform#496). It supersedes points 2 and 3 of
[fragments-with-wrangler-server-halves](2026-11-17-fragments-with-wrangler-server-halves.md) and
the rejection of Dynamic Workers in
[fragment-host-and-routing](2026-11-21-fragment-host-and-routing.md), and amends
[app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md) points 2,
8 and 9, [runtime-portability](2026-12-03-runtime-portability.md) (the Worker Loader and facets
join the common subset) and [packaging-and-first-publish](2026-12-19-packaging-and-first-publish.md)
("no archive until #842": the host needs an archive now, its full form stays #842's and #965's).
It changes no fragment's source: the declaration API is decided apart, on
[#960](https://github.com/statewalker/statewalker-root/issues/960). It settles the Cloudflare and
Workflows parts of [#968](https://github.com/statewalker/statewalker-root/issues/968); the rest of
#968 (an app's catalog as references, which fragments stay bundled, caching, offline installs) stays
there. Point 10 amended 2026-12-20 with #978's design (below). Point 5 amended 2026-12-26 by the
human: which imports an archive's halves keep (below); amended again 2026-12-27 by
[fragment-archives-in-git-repositories](2026-12-27-fragment-archives-in-git-repositories.md): only
the `/api` modules of the `system.*` fragments bundled with the host stay imports, other fragments'
are packed in, and the page gives client halves a fixed list of shared modules. Point 9 amended
2026-12-28 by the human: the size limit of a fragment's code (below).

## Context

Every fragment instance is already one Durable Object, `<app runtime>/<fragment id>[:<key>]`, in
one `FRAGMENT` namespace, served by the host-free `FragmentCell`. What differs per host is how the
fragment's **code** gets there:

- workerd and CellB compile every fragment of the catalog into the one app Worker, and workerd's
  configuration is generated from the catalog;
- Cloudflare deploys one Worker per fragment with a server half, from a generated entry module and
  wrangler configuration, joined to the app runtime's Worker by service bindings both ways, so a
  first deployment takes three stages;
- each binding a fragment declares (`bindings.loader`, `bindings.workflows`, `bindings.objects`)
  becomes host configuration.

So installing, upgrading or removing a fragment means rebuilding and redeploying the host, and a
fragment from someone else's repository (the marketplace of map
[#959](https://github.com/statewalker/statewalker-root/issues/959)) can't be installed at all.

The prototype of #974 ran one generic `FragmentDO`, deployed once, that loads one fragment's server
half per object with one Worker Loader dynamic worker and runs it in a facet, beside an app runtime
object that loads one more for the core and the runtime halves. Measured on 2026-12-20:

- install, restart (alarm included), upgrade, remove and reinstall, and keyed instances pass on
  workerd, CellB on Node and CellB in the browser (CellB with a local patch for
  [cellb.dev#500](https://github.com/statewalker/cellb.dev/issues/500) and
  [cellb.dev#501](https://github.com/statewalker/cellb.dev/issues/501));
- an app runtime with 500 distinct fragments fits on one workerd (3.2 GB) and in one browser tab
  (2.2 GB), and not on one CellB-on-Node host of 15 GB (about 28 MB per fragment, one worker thread
  per code id);
- the cost is per distinct **code**, not per object: workerd holds 10,000 objects of one code in
  under 1 GB but aborts on the V8 heap at 751–850 distinct codes, about 6 MB each, because every
  dynamic worker evaluates its own copy of the 646 KiB shared-modules map;
- a warm call through the supervisor took 11 ms on workerd, 24 ms on CellB on Node and 24 ms in
  the browser; a new pair of known code 10–30 ms, of new code 41–286 ms.

The 2026-11-21 rejection ("Dynamic Workers can't take DO namespaces") no longer holds: the
supervisor passes `ctx.exports` stubs in their place, and facets give each object its own SQLite,
kept across code changes.

## Decision

1. **One Worker per host, deployed once, the same on every host.** It holds the edge, the profile
   object, two supervisor classes (`AppRuntimeDO` and `FragmentDO`), the archive store and one
   generic Workflow class (point 6), and **no fragment code** except the host-release fragments
   of point 7 (today `system.agents`). Nothing in a host's configuration
   depends on which fragments are installed. On Cloudflare this one Worker replaces the per-fragment
   Workers and their service bindings.
2. **`FragmentDO`, the fragment supervisor.** Objects keep today's names,
   `<app runtime>/<fragment id>[:<key>]`. Each object:
   - loads **exactly one** dynamic worker, code id `<fragment id>@<server hash>`, from the store,
     and runs it in one facet;
   - keeps what the platform owns: the alarm (an alarm port on `FragmentCell`; facets can't set
     alarms), the envelope and access checks, the key registry and the purge;
   - gives the facet an env holding only what the fragment's manifest declares, as stubs: no
     binding, secret or variable the manifest doesn't name;
   - on a new hash, aborts the facet and starts it on the new code. The storage stays. The
     lifecycle ADR's migrations run before the new code serves.

   An object of its own per instance is the **default placement**, not part of the API: as the
   human decided on #960 (2026-12-20), which supervisor holds a server part (its own object, or a
   facet of the runtime's object) is a placement choice. A host may place a server part otherwise,
   and no fragment code may depend on where it runs.
3. **`AppRuntimeDO`, the runtime supervisor**, loads **exactly one** dynamic worker per repository
   version, code id `runtime@<repository version>`: the shared modules plus the runtime half of
   every fragment installed in that app runtime. Adapters still compose in process, and lazy
   stand-ins still link an instance only on its first call (app-runtimes ADR point 5). A new
   repository version restarts the facet. This holds the **trusted** runtime halves
   (`facet-per-fragment.md`: the runtime's facet by default, direct calls). A runtime half that must
   be isolated (third-party, generated by an agent, CPU-heavy) runs in an object of its own, named
   under its fragment, with the same supervisor, so point 4 holds; when a runtime half is isolated
   is decided with the trust question of map #959.
4. **One dynamic worker per object** is a rule, not an accident. It keeps every host inside
   Cloudflare's limits (10 distinct dynamic workers in flight per object, 4 per request) by
   construction, so local runs, where no host enforces them, can't hide a breach.
5. **Fragments are archives in a store.** The store keeps archives by fragment id and content hash.
   A **repository version** is the set of hashes an app runtime has installed. Install, upgrade
   and remove change the runtime configuration's resolved section and the repository version; none
   rebuilds or redeploys the host. This ADR fixes only what the hosts need from an archive: the id,
   the version, and a content hash and a module per half (server, runtime, client), each built
   alone. (Amended 2026-12-26, was "with every bare import left external".) The server and runtime
   halves import only the platform's own modules (`@statewalker/core.*`, and the `/api` entries of
   `system.*` and `fragment.*`) and the runtime's built-ins (`node:*`, `cloudflare:*`). They bundle
   every other library, another fragment's non-API entries included, so that point 8's shared
   modules stay small: `fragment.git/repo` alone would make them 9.3 MB. The client half still
   leaves every bare import to the page. The archive's layout, manifest and signing stay with
   [#965](https://github.com/statewalker/statewalker-root/issues/965),
   [#963](https://github.com/statewalker/statewalker-root/issues/963) and
   [#211](https://github.com/statewalker/statewalker-root/issues/211); versions and rollback with
   [#842](https://github.com/statewalker/statewalker-root/issues/842).
6. **Workflows are loaded at run time too.** One Workflow class per host; each instance's payload
   names the app runtime, the fragment and the workflow, and `run` forwards to that fragment's code
   (Cloudflare's Dynamic Workflows on Cloudflare, the platform's own envelope on workerd and CellB).
   `bindings.workflows` stays a declaration and no longer generates host configuration.
7. **What the declared bindings become.** `bindings.loader` gives the facet a forwarding stub of
   the supervisor's loader (a loader can't be handed out). `bindings.objects` (a fragment's own
   Durable Object classes) can't be loaded at run time, because a class must be in the Worker when
   the host starts. So a fragment that declares it ships **in the host release**, compiled into the
   one Worker like the profile object: today only `system.agents` (the harness objects of the
   platform-ai ADR). A fragment loaded from the store may not declare it, and uses keyed instances
   instead; the case of a loaded fragment needing its own `fetch` or WebSocket class stays open, as
   in the keyed-instances ADR.
8. **The shared modules are small.** They are built once per host release and hold only what a
   fragment imports (the kernel's declaration API and types); host services reach the facet through
   its context, as stubs of the supervisor, not as copies inside each dynamic worker. The budget is
   measured per distinct code on workerd and set in the spec.
9. **Supported capacity per host is measured, not assumed.** The spec records a budget per host
   (distinct codes and objects per process) from `fragment-do-limits`, and CI's limits run fails
   when a release exceeds it. CellB on Node is supported for development and small app runtimes
   until it shares one isolate across code ids and closes idle facets' databases (cellb.dev).

   **A fragment's code has a size limit per half** (the human, 2026-12-28), minified and
   uncompressed. The archive build and the store enforce it.
   - **Runtime half: 1 MB.** It runs in the application's own object, whose one dynamic worker
     (point 3) holds those of all its fragments. It holds declarations, access checks and calls to
     the server part, never a library that the server part could hold (#1119).
   - **Server half: 16 MB.** It is a Worker of its own. A loadable Worker has at most 64 MiB, in
     workerd's Worker Loader and on Cloudflare, and on Cloudflare 128 MB of memory for its code and
     its work together. A larger half is split into several fragments.
   - **Client half: no limit**, as the page loads it. An upload is one call, 32 MB for all halves.

   The store keeps an archive's code in several rows, as Cloudflare allows 8 MB in one. The limits
   are of code, not memory: the memory one code takes on workerd (about 6 MB measured on #979, most
   of it the runtime core) is a measurement. They replace the 4.5 MB for both halves together,
   decided the same day.

10. **Placement, rebalancing and failover** (the human, 2026-12-20; designed and measured in
    #978, [cluster-rebalancing-and-failover](../research/cluster-rebalancing-and-failover.md)).
    - **Placement.** An object's target is a weighted rendezvous pick (SHA-256 of
      `name \0 node`, score `-weight / ln u`) over the serving nodes of the bucket's node
      records; the weight is the host's capacity from point 9. Calls are routed to the target.
      A node that leads an object whose target is another node drains it: in-flight calls
      finish, the object is released as on a clean stop, it is woken on its target, and the
      calls that waited follow it. Every node sweeps its objects on each membership change.
    - **Failure detection.** The bucket stays the only authority: a commit is acknowledged only
      once its batch is in and the leader record names its session. A node whose process is
      gone (its peer connection closed, confirmed by a refused reconnect) has its node record
      fenced by a survivor, so its objects are claimed at once, not after its lease. A silent
      node is fenced only by its lease. A node fences another only while its own record is live
      and its own loop did not stall. Every node reads its own record at each lease renewal at
      least, and drops its objects as soon as it finds the record fenced. That bounds how long
      a wrongly fenced node may serve stale reads or repeat effects to one renewal interval.
    - **Callers.** Each host gives its app runtimes owner events (`moved`, `down`); in a browser
      also a Web Lock per node. The runtime's link layer keeps the adapters' links per instance
      through weak references, invalidates them on those events, re-resolves, and retries a
      call once only if it is a read or a write with a call id, which the instance stores with
      its effect.
    - **State.** An instance's databases (its supervisor's registry and alarm, its facet's
      tables) and its alarm-index entry move with it; an alarm due while nobody owns the object
      is fired by the survivor that adopted the entry.

    Measured: every object on its target 1.3 s after a node joined and 2.3 s after a clean
    leave; after a SIGKILL every object answered again in 0.5 s (16 s with the 20 s lease); no
    acknowledged write lost and none applied twice under kills and paused-then-resumed nodes.

11. **Order against the first publish.** This work does not block the 0.1.0 publish of spec
    [#947](https://github.com/statewalker/statewalker-root/issues/947). Removing the compiled-in
    path (`fragmentWorker`, `cloudflareConfig` and the generated workerd configuration in
    `core.host.workerd`) after 0.1.0 is a breaking change, released as 0.2.0, or those exports are
    marked experimental in 0.1.0's docs; the ticket that removes them says which.

## Considered options

- **Keep compiling fragments into the host, one Worker per fragment on Cloudflare** (today).
  Rejected: no install without a rebuild and a redeploy, generated configuration per set of
  fragments, a three-stage first deployment, and no third-party fragments.
- **Every server part as a facet of the app runtime's object, by default.** Not the default: every
  fragment's calls would serialise in one object and its storage would hold every fragment's data,
  the bottleneck the app-runtimes and keyed-instances ADRs removed. One object per instance keeps
  their isolation and spread across a cluster. It stays allowed as a placement (point 2).
- **One dynamic worker per fragment that bundles its own copy of the shared modules.** Rejected:
  on workerd the measured per-code cost (about 6 MB) is mostly that copy. On CellB on Node the cost
  (about 28 MB) is the worker thread per code id (about 17 MB before any loaded code), which a
  smaller map doesn't change: that needs one isolate shared by many code ids (cellb.dev#502,
  point 9).
- **A Node resolve hook instead of the Worker Loader on CellB.** Not chosen: it would make CellB a
  second model, and ESM can't be unloaded on Node, so every upgrade would leak the old module.

## Consequences

- **Fragment authors:** no server packaging, no deploy step, no host configuration. A fragment is
  built alone into an archive and installed into a running app runtime.
- **The platform deletes** the per-fragment Worker generation, the catalog-generated workerd
  configuration, the two-way service bindings and the staged first deployment.
- **Blocked on CellB:** cellb.dev#500 and #501 for any CellB host; one isolate per many code ids and
  idle database closing for CellB on Node at scale ([cellb.dev#502](https://github.com/statewalker/cellb.dev/issues/502)).
- **Not yet measured:** Cloudflare itself (Dynamic Workers are in open beta; cold starts, the alarm
  restriction, limits), and the generic Workflow class on any host. The spec measures both before
  the compile-in path is removed.
- **Placement:** point 10. The work it needs is filed: statewalker/cellb.dev#503 (placement),
  statewalker/cellb.dev#504 (drain one object), statewalker/cellb.dev#505 (fencing a dead node's
  record), statewalker/cellb.dev#506 (stale route after a clean leave), statewalker/cellb.dev#507
  (owner events, Web Locks), and root #988 (the runtime's link layer).
- **The ADRs it amends** carry a line naming it, and the glossary has *fragment supervisor*,
  *code id* and *repository version*.

## Amendment, 2026-12-20: point 10 designed

Point 10's body is replaced by the design and measurements of #978
([cluster-rebalancing-and-failover](../research/cluster-rebalancing-and-failover.md), root PR
#989), at the human's request ("Apply the amendment", recorded on #977; root PR #990).
