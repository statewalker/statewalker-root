# Can an app runtime reactivate its fragments? Eager wiring, lazy proxies and facets, on workerd and CellB

Prototype report for [statewalker-root#720](https://github.com/statewalker/statewalker-root/issues/720),
on the map [#715](https://github.com/statewalker/statewalker-root/issues/715), 2026-12-11.
It builds on [do-topology-runtime-support](do-topology-runtime-support.md) (#716) and
[configuration-and-session-prior-art](configuration-and-session-prior-art.md) (#717).

**Asset:** the throwaway branch
[`prototype/do-active-runtime`](https://github.com/statewalker/statewalker-platform/tree/prototype/do-active-runtime/prototypes/do-active-runtime)
in statewalker-platform, commit `61ecefc`, never merged. Every number below comes from its
`results/*.json`, except two behaviours marked as seen in a first development run. Each measurement was taken once, on one container. Read the timings as orders
of magnitude.

Terms, as the human decided them on #718 (2026-12-11):
- an **app runtime** is the persistent DO that defines a workspace, with the states created,
  active, asleep and removed;
- an **active app runtime** is one that is awake;
- a **runtime configuration** is the app runtime's stored, serialized form;
- a **fragment instance** is one DO per (app runtime, fragment).

The prototype's code uses these names. Statements marked **(inference)** are this
note's reasoning, not a measurement.

## Question

Can an app runtime DO bring its fragments back when it wakes, and register their
commands, extensions and adapters on Workspace / Project / Resource again? The Workspace must not
know about DOs. Which way works on every target runtime: **A**, eager reactivation on wake; **B**,
lazy JS `Proxy` stand-ins that create the RPC link on first call; **C**, facets or dynamic Workers?
And what does workers RPC allow across eviction?

## What was built

- **Porcelain** (`src/porcelain.js`): Workspace, Project and Resource, with adapter factories by
  level, commands, and extension contributions. It imports nothing from Workers.
- **Two fragments** (`src/fragments.js`). Each has three parts:
  - a **manifest**, which declares commands, adapter tokens with their level and condition, and
    extensions;
  - an **in-process client part**, which builds adapters and command handlers over
    `call(method, ...args)`;
  - a **server half**, which runs over the instance's own SQLite.

  The markdown fragment's `markdown/view` adapter reads through the files fragment's
  `files/content` adapter **in process**. Its instance never calls the files instance.
- **The host's wiring** (`src/host.js`):
  - `eager` (A) calls `activate()` on every instance and registers what each answers;
  - `lazy` (B) registers stand-ins from the manifests stored in the runtime configuration, and
    makes a link on the first call.

  Adapters are `Proxy` objects in both modes.
- **Four placements** (`src/worker.js`, `makeLinks`):

  | Placement | Where the fragment instance runs |
  |---|---|
  | `stub` | a DO of the app runtime's own project |
  | `service` | a DO of the fragment's own project (Worker), reached through its `WorkerEntrypoint` with the instance name as an argument |
  | `facet` (C) | the fragment's class, bundled with the app runtime's Worker, run with `ctx.facets` |
  | `loader` (C) | the fragment's code loaded by a Worker Loader, its class run as a facet |

  Variant C was run with both wirings.
- **One scenario, run on every runtime** (`scenario.mjs`):
  1. An application template creates an app runtime for each combination.
  2. A markdown view is written and read.
  3. Everything goes to sleep, twice: **idle** (workerd's own 10 s eviction; CellB's hibernation)
     and a **restart** (the process, or a page reload in the browser).
  4. The first request after the wake is timed. Then the run checks that the commands, adapters
     and extensions are registered again, the data is there, and a write-back works.

  A **browser client** page attaches to an active app runtime, reads the markdown view, writes it
  back and reads it again. `runProbes` checks RPC behaviour across eviction.
- **Runtimes:**
  - **workerd** 1.20261209.1: three Workers in one `.capnp` config, `--experimental`.
  - **CellB 0.24.2 on Node** 22.23 and on **Bun** 1.4.4: `createFragmentHost` with three
    projects.
  - **CellB in Chromium** 158:
    - one project in a Dedicated Worker on OPFS (`loadProject`), for `stub`, `facet` and
      `loader`;
    - the browser fragment host (ServiceWorker, a shard worker, three fragments), for `service`.
- **CellB hibernation was turned on explicitly.** `loadProject` and `createFragmentHost` take no
  `hibernateAfterMs` in 0.24.2 (cellb.dev#435 adds it), so the Node host and the browser worker
  sweep `runtime.hibernateIdle(1000)` themselves. The browser fragment host exposes neither the
  runtimes nor an option, so its only sleep was a page reload.

## Short answer

- **Yes, on every runtime.** Every variant and placement reactivated after both sleeps on
  workerd, CellB Node, CellB Bun and CellB in the browser. The browser fragment host (the
  `service` placement in Chromium) was tested only across a page reload. After each wake, the commands,
  adapters and extensions were registered again, the data was there, and the browser client read
  and wrote the markdown view. There is one exception: Worker-Loader facets on CellB Node and
  Bun **lose their data on a process restart** (cellb.dev#438).
- **The Workspace never saw a DO.** It received factories and handlers. The host decided what
  `call` reaches: a stub, a service binding, a facet or a loaded class.
- **Wake cost:**
  - **A** makes one RPC per fragment at wake and **wakes every fragment instance**, used or not.
    Its wake took 0–39 ms. After a restart or reload, a loaded Worker's first start raised it to
    12 ms on workerd and 215–318 ms on CellB.
  - **B** makes no call at wake (0–1 ms). It then pays one link per fragment that a request
    actually reaches.
  - For a markdown read, A made 4 calls and B made 2.
- **RPC across eviction behaves the same on both runtimes for the path the topology needs:**
  - A plain stub held by the app runtime survives the fragment's idle eviction: the next call
    builds a new instance.
  - Stubs cannot be stored.
  - A held `RpcTarget` **pins the fragment instance in memory**.
- **The runtimes differ on errors and across Workers:**
  - After `ctx.abort()`, workerd breaks held stubs, `RpcTarget`s and callbacks for good. CellB
    reconnects the stubs and keeps calling the aborted instance through the others
    (cellb.dev#440).
  - Across Workers, workerd passes stubs and callbacks. CellB refuses them (cloneable values only,
    as documented).
- **Recommendation:**
  - **B (lazy proxies) by default.** Contributions are stored as data in the runtime
    configuration.
    Fragment instances are separate DOs, named `<app runtime>/<fragment>` and called through
    the fragment's entrypoint with cloneable values.
  - **A as a per-fragment opt-in**: for a fragment that must run at wake, and to refresh one
    fragment's stored contributions after it is upgraded.
  - **C is not the default.** Bundled facets work everywhere but put every fragment's code into the
    app runtime's Worker. Loaded facets are experimental on workerd and lose data on CellB Node.

## Results per variant and runtime

"Yes": after the sleep the app runtime was rebuilt (its persistent wake counter went up), and
the commands, adapters, extensions and data all worked, including a write-back. Wake is the time
the app runtime spent rebuilding itself inside its constructor
(`blockConcurrencyWhile`), and the calls it made then. First request is the client-measured time of
the first markdown read after the sleep. Ranges cover the four placements unless a row says
otherwise.

| Runtime | Sleep | A eager: reactivated, wake (calls), first request | B lazy: reactivated, wake (calls), first request |
|---|---|---|---|
| workerd | idle (10 s eviction) | yes; 2–11 ms (2); 5–25 ms | yes; 0 ms (0); 5–9 ms |
| workerd | process restart | yes; 3–6 ms (2), loader 12 ms; 7–16 ms | yes; 0 ms (0); 6–20 ms |
| CellB Node | idle (hibernation) | yes; 0–4 ms (2); 4–10 ms | yes; 0 ms (0); 3–5 ms |
| CellB Node | process restart | yes, **loader: data lost**; 3–21 ms (2), loader 268 ms; 8–26 ms, loader 276 ms | yes, **loader: data lost**; 0 ms (0); 5–16 ms |
| CellB Bun | idle (hibernation) | yes; 0–4 ms (2); 4–14 ms | yes; 0 ms (0); 3–6 ms |
| CellB Bun | process restart | yes, **loader: data lost**; 3–7 ms (2), loader 215 ms; 9–19 ms, loader 223 ms | yes, **loader: data lost**; 0–1 ms (0); 7–17 ms |
| CellB Chromium, one project (`stub`, `facet`, `loader`) | idle (hibernation) | yes; 0–13 ms (2); 17–30 ms | yes; 0 ms (0); 17–29 ms |
| CellB Chromium, one project | page reload | yes; 31 ms (2), loader 318 ms; 64–68 ms, loader 346 ms | yes; 0 ms (0); 56–65 ms |
| CellB Chromium, fragment host (A: `service`, `stub`; B: `service` only) | page reload | yes; 29–39 ms (2); `stub` 58 ms, `service` 623 ms (the first request after the reload) | yes; 1 ms (0); 55 ms |

All rows are in `results/tables.md` on the branch.

- The `service` placement is not in the one-project browser rows: there, a project's `services`
  to other scripts are reported unsupported. It ran in the browser fragment host instead.
- The page reload itself took about 500 ms to ready (the project load was 370 ms).
- A loaded Worker's first start costs about 215–320 ms on CellB: a worker thread, or a Dedicated
  Worker per loaded Worker. On workerd it costs 12 ms.

**What each variant showed:**

- **A, eager.**
  - **Worked:** everywhere.
  - **Cost:** the wake blocks the first request for one round trip per fragment. It wakes every
    referenced instance, which multiplies sleeping objects into awake ones. With *n* fragments, a
    wake costs *n* calls and *n* instance constructions, whatever the request needs
    **(inference from the 2-fragment runs)**.
  - **What it gives:** contributions come from the live instance, so they always match the
    deployed fragment version. A fragment can also run code at wake.
- **B, lazy proxies.**
  - **Worked:** everywhere. Registration from the stored manifests needs no I/O, so a stand-in can
    be returned synchronously. The `Proxy` must not answer `then`, or `await` treats it as a
    promise.
  - **Cost:** nothing at wake. The first call to each fragment creates its link, and wakes its
    instance only if that instance was asleep.
  - **What it needs:** the runtime configuration must hold a snapshot of each fragment's
    contributions.
    A stale snapshot after an upgrade registers commands or adapters the new version may lack.
    Drift was not prototyped (open point 1).
- **C, facets (bundled class).**
  - **Worked:** everywhere, including restarts. On workerd it needs no `--experimental`.
  - **Storage:** the facets' SQLite files sit beside the app runtime's, so one app runtime
    moves as one set of files:
    - workerd: `<id>.sqlite`, `<id>.1.sqlite`, `<id>.2.sqlite`, `<id>.facets`;
    - CellB: `AppRuntime_<id>_facets_<hash>.sqlite`.
  - **Costs:**
    - The fragment's class must be part of the app runtime's Worker, so every app runtime
      project bundles every fragment it may use. This defeats separately deployed fragments.
    - A facet shares its parent's single thread.
    - A facet can be reached only through its parent.
- **C, dynamic Workers (Worker Loader, class as a facet).**
  - **Worked:** everywhere after idle sleep.
  - **Failed:** on CellB Node and Bun, a process restart lost the facets' data. The isolate keeps
    them in temporary files when the host gives no data directory (cellb.dev#438). In Chromium the
    data survived a reload.
  - **Limits:** workerd refuses the `workerLoader` binding without `--experimental`, and the
    first load on CellB costs 215–320 ms.
- **The `service` placement** (each fragment is its own project, reached through its
  entrypoint). It worked with A and B on workerd (`.capnp`), CellB Node, CellB Bun and the CellB
  browser fragment host. This is the only placement that matches the platform's
  separately-deployed fragments and its cloneable-only contracts.

## RPC behaviour across eviction

The probes (`runProbes`) used the `stub` placement. "Idle" means the fragment instance went idle
while the app runtime, pinged, stayed awake. "Abort" means `ctx.abort()` in the instance, called
over RPC.

| Probe | workerd | CellB Node, Bun, Chromium |
|---|---|---|
| Plain stub held by the app runtime, target idle | the target sleeps; the next call through the same stub builds a new instance | the same |
| Control: target woken by the Worker, nothing holds it | sleeps, rebuilt on the next call | the same |
| `RpcTarget` returned by the target and held | **pins the target**: it never slept | the same |
| Plain stub after the target's abort | **broken for good**: every call rethrows the abort error; a new stub is needed | reconnects to the new instance |
| `RpcTarget` after the target's abort | rejects: "execution context … no longer running" | **answers from the aborted instance** (cellb.dev#440) |
| Callback (a `dup()`ed function stub) kept by the target, after the caller's abort | rejects | **runs in the aborted instance** (cellb.dev#440) |
| Callback without `dup()` (seen in a first development run, not in `results/`) | disposed when the call returns ("RPC stub used after being disposed") | not probed |
| `ctx.storage.put(stub)` | `DataCloneError` | `DataCloneError`, "only `ctx.exports.<name>({ props })` stubs and class handles" |
| `ctx.storage.put(ctx.exports.FragmentApi({ props }))` | `DataCloneError`; stored with `allow_irrevocable_stub_storage` | stored |
| A service binding's method returns a DO stub of another Worker | works | Node, Bun: `DataCloneError`, cloneable values only between fragments; Chromium: not testable in one project (its `services` are unsupported) |
| A function passed to another Worker's entrypoint | works | Node, Bun: `DataCloneError`; Chromium: not testable in one project |
| `ctx.abort()` inside the app runtime's own `fetch()` (probe p5) | 500 | answers with the error; no unhandled rejection |
| `ctx.abort()` inside a fragment instance's `fetch()`, reached through another object's `stub.fetch()` (seen on Node in a first development run, not in `results/`) | not probed | **the request never answered; the rejection crashed the Node host** (cellb.dev#439) |

**What this means for the topology (inference):**
- Hold **names**, not stubs, across requests. A stub may be cached for speed, but it must be
  dropped and rebuilt from the name after any error: on workerd a broken stub stays broken.
- Never hold an `RpcTarget` or a callback beyond one call. It keeps the instance awake,
  dies with it on workerd, and outlives it on CellB.
- Never pass functions or stubs to a fragment. CellB refuses them across fragments, which is the
  platform's rule anyway (ADR fragment-host-and-routing, decision 4).

## Per runtime

- **workerd.**
  - **Config:** a multi-Worker topology needs a `.capnp` config. The prototype generates one
    (`workerd/gen-config.mjs`): one service per fragment, DO namespaces with `uniqueKey`
    `<worker>-<Class>`, service bindings with `entrypoint`, and `durableObjectStorage` on a disk
    service. The #716 finding stands: wrangler mode serves one project, without services or
    loaders.
  - **Experimental:** facets need no flag. The Worker Loader needs `--experimental`.
  - **Eviction:** idle eviction at 10 s was observed. No setting was needed for sleeping.
- **CellB on Node and Bun.**
  - **Bun:** undocumented, but CellB 0.24.2 ran the same on Bun 1.4.4 as on Node 22.
  - **Hibernation:** it works when the host sweeps `hibernateIdle`. The fragment host exposes each
    project's `runtime`, so a host can do this today. cellb.dev#435 makes it the default.
  - **Ingress:** the fragment host's ingress reaches only `idFromName(<fragment id>)`, so the
    app runtime's project needs a router DO in front of `AppRuntime`. Every request pays
    that hop (the #716 finding 5).
  - **Defects:** #438 (loaded facets' data on restart), #439 (`ctx.abort()` in `fetch`), #440
    (aborted instances still answering).
- **CellB in the browser.**
  - **One project:** `loadProject` of a `cellb build` folder in a Dedicated Worker runs `stub`,
    `facet` and `loader`. Loaded Workers run in their own Dedicated Workers.
  - **Fragment host:** `joinFragmentShards` (ServiceWorker, one shard worker) runs three
    fragments and the `service` placement. It offers **no hibernation control**: neither an option
    nor access to the runtimes. This is noted on cellb.dev#435.
  - **Reload:** a reload costs about 0.5 s before the first request. In the fragment host, the
    first request after it took up to 0.6 s (A, `service`); the others took under 0.1 s.

## What the wiring contract (#719) has to take from this

1. **A fragment contributes as data plus an in-process factory.** The manifest lists commands,
   adapter tokens with level and condition, and extensions. The fragment's in-process module
   builds adapters and handlers from a `call(method, ...args)` function. Workspace / Project /
   Resource receive factories and handlers only.
2. **The host owns the link.**
   - It maps a fragment reference to a `call`, creates the link on the first call, and caches it.
   - It drops and rebuilds the link after any error.
   - It never stores a stub, never holds an `RpcTarget` or a callback across requests, and never
     passes one to an instance.
3. **Calls carry the instance name and cloneable values only.** The fragment's entrypoint resolves
   `getByName(<app runtime>/<fragment>)`. That is the only door between projects, and it behaves
   the same on all four runtimes.
4. **Activation is lazy by default, eager by opt-in.**
   - An optional `activate(appRuntimeId)` on the instance is called at wake only for fragments
     that ask for it. It is also called once after a version change, to refresh the stored
     contributions.
   - D7 (activate a fragment on the first `loadAdapter` of its token) is this, with the `Proxy`
     stand-in in place of an explicit `loadAdapter`.
5. **Fragments compose in process, not instance to instance.** The markdown adapter reads through
   the files adapter in the active app runtime. Its instance receives text, not a link to the files
   instance. This is D5's rule, adapters within a process and commands across processes, and it
   keeps each instance independent of the others' sleep.
6. **Adapter lookup can stay synchronous** **(inference)**. A stand-in needs no I/O to be created,
   so `getAdapter` can return it at once, and only its methods are async.

## What the configuration format (#721) has to take from this

Per fragment reference:
- the fragment id;
- the exact version;
- the instance name (`<app runtime id>/<fragment id>`);
- the **snapshot of its contributions** (commands; adapter tokens with level and condition;
  extensions), which variant B registers from;
- the activation mode (`lazy` | `eager`);
- the placement (`instance` through the entrypoint, or `facet`).

Also:
- The app runtime's id is its DO name, and its projects are listed in its runtime configuration.
- **Upgrade rule:** when a referenced fragment's installed version differs from the stored one,
  the host activates that fragment once and replaces its snapshot.
- **Export and move:**
  - In the facet placement, an app runtime's data is its own files (the app runtime plus its
    facets).
  - In the instance placement, its data is spread over each fragment's namespace, found by
    instance name. A per-app-runtime export must select those cells, as #716 noted.

## Recommendation

1. **Variant B as the default**, as above. Its cost does not grow with the number of fragments a
   app runtime references. It wakes only what a request uses, and it behaved the same on all
   runtimes.
2. **Variant A only as a per-fragment opt-in**: fragments that must run at wake, and the one-time
   refresh after an upgrade. Eager wake of every fragment does not scale with large
   app runtimes.
3. **Separate fragment instance DOs through the fragment's entrypoint** (the `service`
   placement). It is the only placement that keeps fragments separately deployed and that holds
   the cloneable-only contract on CellB.
4. **Variant C: keep facets in view, do not adopt them now.** Bundled facets make an app runtime
   one storage unit, which is attractive for export and move, but they require bundling fragment
   code into the app runtime's Worker. Loaded facets are the way to run third-party code private
   to one app runtime. Revisit them when workerd's Worker Loader is no longer experimental and
   cellb.dev#438 is fixed.
5. **CellB work this depends on:** default hibernation, including the browser shard pool
   (cellb.dev#435), plus #438, #439 and #440.

## Open points

These are recorded for the grilling tickets. None was asked mid-way.

1. **Snapshot drift.** What happens when a stored snapshot names a command or token that the
   upgraded fragment removed? Not prototyped. The proposal is the upgrade rule above; the error
   a stale stand-in raises still has to be specified (#719).
2. **Server-side composition.** A fragment instance that needs another fragment's data at the
   server (not in the active app runtime) would call the other fragment's entrypoint by instance name.
   This was not prototyped.
3. **Clients attached over hibernatable WebSockets**, rather than HTTP requests, across the
   app runtime's sleep. Not tested.
4. **The cost of many sleeping app runtimes per host**, and many open tabs or devices on one
   active app runtime. Not measured.
5. **Per-app-runtime ingress** on CellB's fragment host. The router-DO hop works but costs a
   call per request. A host-level `/configs/{id}/…` route would remove it (#716 finding 5).

## Sources

- The prototype, statewalker-platform branch `prototype/do-active-runtime`, commit `61ecefc`:
  `prototypes/do-active-runtime/` (`README.md`, `src/`, `scenario.mjs`, `run-*.mjs`, `results/`).
- workerd 1.20261209.1 (npm `workerd`, binary `workerd 2026-12-09`); `@statewalker/cellb` 0.24.2:
  its README and type declarations (`dist/core/runtime.d.ts`, `dist/project/fragment-host.d.ts`,
  `dist/project/built-project.d.ts`, `dist/project/browser-fragment-tabs.d.ts`,
  `dist/isolate/node-entry.js`, `dist/project/wrangler.js`).
- Issues filed: [cellb.dev#438](https://github.com/statewalker/cellb.dev/issues/438),
  [#439](https://github.com/statewalker/cellb.dev/issues/439),
  [#440](https://github.com/statewalker/cellb.dev/issues/440); note on
  [#435](https://github.com/statewalker/cellb.dev/issues/435#issuecomment-7624697471).
