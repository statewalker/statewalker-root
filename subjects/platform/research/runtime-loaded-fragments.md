# Can fragments be built alone and loaded into a running host, without rebuilding the app?

Experiment asked by Mikhail on 2026-12-20 ("fragments independently compilable and loadable…
load / unload fragments, including runtime parts, without recompiling the app"). The prototype is
the branch `claude/project-thread-r76f6u` of statewalker-platform, folder
`experiments/dynamic-fragments/` (its README says how to run each part; `results/` holds the runs
quoted here). It runs on workerd 2026-12-10 (`workerd` 1.20261210.1), Node 22.23 and CellB 0.29.0
as vendored in statewalker-platform.

## Answer

**Yes, on every host we run, with no rebuild and no restart.** `org.statewalker.hello` was taken
out of the host's catalog, built alone (its runtime half and its client half, each one ES module,
every `@statewalker/*` import left external), and then loaded, installed, used, upgraded to a new
build, removed and unloaded in a running host:

| Host | How the code loads | Result |
| --- | --- | --- |
| Node (the in-process host, CellB underneath) | `import()` of the archive's file, bare imports resolved to the host's own packages by a `module.register` hook | all steps pass |
| workerd | a **supervisor** Durable Object runs the runtime core and the fragments' runtime halves as one Worker Loader dynamic worker in a **facet**; the fragment's server half the same way in its own supervisor | all steps pass, view hub over WebSocket included |
| CellB on Node | the same supervisor Worker | fails at the first code change: CellB's `facets.abort` doesn't let a later `get()` start a new class. With a 1-line patch all steps pass, with an intermittent `database is locked`. Fixed since in cellb.dev#555 (2026-12-21, closes cellb.dev#500); these runs predate it |
| Page | `import()` of the client half by URL; an import map points its bare imports at the page's shared modules | loads and activates; it fetched only its own file |

The registry needed **no change**: install, remove and the hub's pruning already work at run time.
Only the code source was fixed. The facet's SQLite database survives a facet restart on new code
and a restart of workerd, so the fragment's data is kept across upgrades.

## What we measured (workerd, local)

| Step | Time |
| --- | --- |
| `create`: first facet start, core loaded from the 646 KiB vendor map | 91 ms |
| `install`: the runtime facet restarts on the new code | 60–65 ms |
| first `greet`: the server half's facet starts | 48–54 ms |
| warm `greet` | 10–12 ms |
| after a workerd restart, both facets start cold | 103 ms |

Node: loading the archive took 13–17 ms. These are local runs on one machine, not Cloudflare
figures.

## The answers to the open questions

### Can a facet get its own Worker Loader and the bindings system.agents needs?

**Not as bindings. Yes as RPC stubs of the supervisor's Worker.** A dynamic worker's `env` is
structured-cloned. Passing a `DurableObjectNamespace` or a `WorkerLoader` fails with "Could not
serialize object of type …" (`results/workerd-probe.txt`). Text and `ctx.exports` entrypoint stubs
(with `props`) pass. So the supervisor exports small entrypoints:

- `Namespace({ props: { binding } })` with `getByName(name)`: the facet pipelines
  `.getByName(n).call(m, args)`. This is enough for RuntimeCell's `FRAGMENT` and `PROFILE`, and
  for `fragmentWorker`'s `INSTANCE`. The platform calls nothing on a namespace but `getByName`.
- the existing `RuntimeEntrypoint` as `RUNTIME_SERVICE` for the server halves;
- a Worker Loader **cannot be handed out even as a stub**. Returning a dynamic worker's entrypoint
  is refused: "Entrypoints to dynamically-loaded workers cannot be transferred to other Workers…
  have the parent Worker expose an entrypoint which constructs the dynamic worker and forwards to
  it". A forwarding entrypoint (`LoaderProxy.fetchIn(id, code, request)`) works. For
  `ctx.loader` (system.agents' tool sandboxes, statewalker-platform#413), the supervisor keeps
  the loader and the facet gets a forwarding stub with the same shape.

Nested facets work: a facet's own `ctx.facets` starts a child facet.

### Does storage survive a restart with new code?

**Yes.** `ctx.facets.abort(name)` and then `get(name)` with a new class keeps the database: the
SQL and KV counters went on from 2 to 3. A workerd restart over the same disk kept it too (3 to 4).
`ctx.facets.delete(name)` wipes it. The facet inherits the supervisor's id **and name**
(`ctx.id.name`), so the cells that read their name keep working.

**But facets cannot set alarms:** "Facets currently cannot set alarms." RuntimeCell (runtime
removal) and FragmentCell (`ctx.alarm`) set them. The prototype wraps the facet's
`ctx.storage.setAlarm/deleteAlarm` to call its supervisor through an `Alarms` stub. The
supervisor's own `alarm()` calls the facet's. This works: `removeRuntime` set the supervisor's
alarm 30 days out, and `restoreRuntime` cleared it. In the platform this belongs in
`runtimeWorker`/`fragmentWorker` as an alarm port option, not a Proxy over `ctx`.

### How should client halves load in the page?

**An import map with one URL per shared specifier, and the page's own code importing through
it.** The page already `import()`s each client half by URL (core.workbench.view-shadcn `page.tsx`,
`snapshot.clients`). What has to change is the build: today the page bundles its client halves
with React and the kernel into shared chunks, so a half built later has nothing to import. The
page build must emit the shared packages (React, `react-dom`, `react/jsx-runtime`,
`@statewalker/core.kernel`, `ui.view.shadcn`, `webrun-views-react`) as separate modules and list
them in the page's import map. The page's own code must import them by those specifiers, so that
there is one instance of each. A half is then built with the same externals as its runtime half.
In the browser run, loading hello's half fetched only `client.<hash>.js`
(`browser/run.mjs`).

The import map has to be complete before the first module loads. A fragment can't bring a new
shared library unless the page is reloaded with a larger map, or the library is bundled into the
half itself.

### Does CellB's Worker Loader support facets?

**Partly.** `ctx.facets`, `getDurableObjectClass`, loaded code in its own isolate, the bare
specifier map and the ctx.exports stubs all worked on CellB. **One bug blocks code changes:**
`facets.abort(name)` restarts the running instance of the **old** class and keeps it in its map, so
a later `get(name, start)` never calls `start` and never takes the new class (cellb.dev
`packages/cellb/src/core/object-host.ts`, `createFacets().abort`). workerd documents and behaves
otherwise: "a later `get()` can restart the facet with a different class". Dropping the entry
(`running.delete(name)`) made every step pass. It raced once, though: the old isolate's database
was still open when the new one opened it (`database is locked`). The fix must close the old
facet's host before the next `get` starts the new one: [cellb.dev#500](https://github.com/statewalker/cellb.dev/issues/500).
**Update (2026-12-21):** fixed in cellb.dev#555, "Facets take a new class after abort", which
closes cellb.dev#500. The CellB runs above used CellB 0.29.0, before the fix.

### How do fragment Workflows fit?

**Not yet, on any host, without one change.** Today the host's Workflows are fixed when the host
starts (core.host.node `localHost`, core.host.workerd `workerdConfig`, wrangler `workflows`): each
fragment's Workflow is a class of the Worker. A fragment loaded later answers
"This host runs no Workflows" (all three runs). Cloudflare's
[Dynamic Workflows](https://blog.cloudflare.com/dynamic-workflows)
(`@cloudflare/dynamic-workflows` 0.1.1 on npm) solves exactly this. **One** Workflow class
is registered in the static Worker. Each instance's payload carries metadata naming the tenant
(here: the app runtime and fragment), and the class's `run(event, step)` loads that code and
forwards to its `WorkflowEntrypoint`. The platform already routes a run to its fragment's
instance (`fragmentWorkflowClasses`). Turning the per-fragment classes into one generic class with
the fragment id in the payload would make Workflows loadable on every host, Cloudflare through
that library, workerd and CellB through our own envelope. This was not prototyped.

## The design this points to

1. **Fragment archive** = `fragment.json` (id, version, the content hash of each half; plan C's
   generated manifest adds commands, menus and settings) + `runtime.<hash>.js` +
   `client.<hash>.js`, each built alone with every bare import external
   (`build-fragment.mjs`). Kept in a content-addressed store per host, as the lifecycle ADR already
   says.
2. **Shared modules ("vendor")**, built once per host release: the packages fragments may import,
   each named by its specifier. On workerd a module named `@statewalker/core.kernel` is what a bare
   `import "@statewalker/core.kernel"` gets, **provided the importer sits at the root of the map**
   (workerd resolves bare specifiers against the importer's folder). In the page it is the import
   map; on Node a resolve hook.
3. **The catalog resolves archives**: a Map the host fills from the store, not imports compiled
   in. On Node it is the same Map the runtime reads (`loadFragment` / `unloadFragment`). On
   workerd it is the supervisor's code id: the store's list of hashes.
4. **workerd and Cloudflare: supervisors.** The deployed Worker holds the edge, the profiles, the
   store and two thin supervisor classes, and no fragment code. The runtime's supervisor runs core
   plus every runtime half in one facet, so adapters keep calling each other in process. Each
   fragment instance's supervisor runs that fragment's server half in its own facet. This replaces
   the per-fragment Workers of today's Cloudflare build (`buildCloudflare`) and reverses the
   2026-11-21 ADR's rejection ("Dynamic Workers can't take DO namespaces"): stubs stand in for
   namespaces, and facets give each instance its own SQLite. Adopted since in the ADR
   [generic-fragment-do-and-run-time-loaded-code](../adr/2026-12-20-generic-fragment-do-and-run-time-loaded-code.md).
5. **Upgrade = new code id.** The supervisor aborts the facet and starts it on the new code; the
   data stays. In the prototype each supervisor checks the store on every call. A real host would
   push invalidations, and run the lifecycle ADR's migrations before the new code serves.

## Follow-up

Each fragment in its own facet, with the runtime routing proxies and checking access: latency,
access probes and parallelism are in [facet-per-fragment](facet-per-fragment.md).

## Limits and risks

- **ESM has no unload on Node** (nor in a page). A new version is a new URL, and the old module
  stays in memory until the process restarts. This is fine for upgrades; it leaks only when a host
  churns through many versions. workerd and CellB drop the old isolate.
- **A running Node runtime keeps its registry** until it wakes again (the prototype calls
  `sleep()` after loading v2). It needs a "catalog changed" signal that re-commits the
  configuration.
- **Removing a fragment from the store while a runtime still has it installed** was not tested:
  the prototype removes it from the runtime first.
- **Cloudflare itself was not run.** Dynamic Workers are in open beta on the paid plan, facets
  came with them, and limits, cold starts and the alarm restriction there must be measured. The
  supervisors' `ctx.exports` and `ctx.facets` need the current compatibility date.
- **Trust.** A dynamic worker gets only what its env holds. The prototype gave it all text vars,
  including `AUTH_SECRET_KEY`. A real supervisor passes only what the fragment's manifest
  declares, which is the 2026-11-21 ADR's capability model, now enforced by the env.
- **Every request goes through the supervisor** (one more hop in the same process). A warm call
  took 10–12 ms locally; the direct path without a supervisor was not measured for comparison, nor
  anything on Cloudflare.

## Sources

- Durable Object facets: <https://developers.cloudflare.com/dynamic-workers/usage/durable-object-facets/>
  (`get`, `abort`, `delete`, `getDurableObjectClass`; read 2026-12-20)
- Facets announcement: <https://blog.cloudflare.com/durable-object-facets-dynamic-workers>
- Dynamic Workflows: <https://blog.cloudflare.com/dynamic-workflows>, npm `@cloudflare/dynamic-workflows`
- Dynamic Workers reference: <https://developers.cloudflare.com/dynamic-workers/llms-full.txt>
- workerd 1.20261210.1, run locally: every behaviour above marked as a quote is workerd's own
  error text, in `results/`
- cellb.dev `packages/cellb/src/core/object-host.ts` (`createFacets`), at 4ceff8f
- ADRs: [fragment-lifecycle](../adr/2026-11-20-fragment-lifecycle.md),
  [fragment-host-and-routing](../adr/2026-11-21-fragment-host-and-routing.md),
  [generic-fragment-do-and-run-time-loaded-code](../adr/2026-12-20-generic-fragment-do-and-run-time-loaded-code.md)
  (the decision that followed this note)
