# Platform packages use only what every supported runtime offers, or a port with one adapter per runtime

**Status**: accepted, 2026-12-03. Decided in
[statewalker-root#279](https://github.com/statewalker/statewalker-root/issues/279) (the application
platform runs on any Workers / Durable Objects runtime). The inventory it rests on is
[`research/runtime-capabilities.md`](../research/runtime-capabilities.md). It refines
[fragments-with-wrangler-server-halves](2026-11-17-fragments-with-wrangler-server-halves.md) and
[fragment-host-and-routing](2026-11-21-fragment-host-and-routing.md). Amended 2026-12-11 by [app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md): CellD leaves the supported runtimes and the CI matrix; the latest workerd is the server target; the `/fragments/{id}/…` host seam gives way to `/runtimes/<user>/<name>/…`.

## Context

A fragment's server half is a `wrangler.jsonc` project, so in principle any runtime that runs
Workers and Durable Objects can serve it. But the runtimes differ:

- **Cloudflare Workers** is the reference.
- **workerd / `wrangler dev`** is Cloudflare's own runtime, run locally.
- **celld** runs one application per fleet. It has no Workers AI binding, and it fails workerd's
  WebSocket hibernation test.
- **CellB on Node** and **CellB in the browser** do not support `script_name` DO bindings,
  `renamed_classes`, or service bindings to other scripts outside a fragment host. RPC stubs do
  not cross nodes there.

Each host also adds a layer of its own around the server halves: routing `/fragments/{id}/`,
disabling a fragment, deleting its data, injecting its secrets, moving it to another host.

Nothing so far stopped a platform package or a core fragment from using one runtime's extension.
Such a package would quietly tie the platform to that runtime.

## Decision

1. **The supported runtimes** are Cloudflare Workers, workerd (`wrangler dev`), celld, CellB on
   Node and CellB in the browser. Orange is not supported yet. Its research
   ([orange](../../runtimes/research/orange.md)) finds it runs Workers projects unchanged with
   partial Durable Objects and no containers. It is added once the platform runs on it
   (statewalker/cellb.dev#330) and it joins the CI matrix.
2. **The common subset.** A server half of a platform package or core fragment may use only what
   every supported runtime offers. Today that is: a `fetch` handler; SQLite-backed Durable Objects
   named with `idFromName` / `getByName`; text `vars`; Web APIs such as WebCrypto. The inventory
   lists what each runtime lacks. A capability enters the subset once every runtime has it, and
   each one has passed the CI runtime matrix.
3. **Otherwise, a port.** When a feature needs more than the subset, it goes through a port: an
   interface owned by the platform, with one adapter per runtime or host. Where a runtime has no
   adapter, the feature is refused at install, with the reason. It never fails at run time. The
   existing ports:
   - **The host seam** (statewalker-root#259): every host serves `/fragments/{id}/…`. CellB's
     fragment host (Node), the browser's shard pool, and one `wrangler dev` / `celld dev` per
     server half behind the app's server each serve it their own way. Client halves only see the
     URL.
   - **The placement routes** (statewalker-root#263): the route table and the `/_launch/` steps
     (install, disable, export with hand-over, import, switch). A host that cannot do a step
     refuses it.
   - **Host bindings** (`PlatformInfo.bindings` in `kernel.core`): a fragment declares the bindings
     it requires (for example `host-jobs`). A host that does not offer one refuses the install
     (`missing-binding`).
   - **Host lifecycle** (`setEnabled`, "remove with data"): each host disables a server half (503,
     without waking its DO) and deletes its data its own way.
4. **Never one runtime's extension.** A platform package does not import a runtime's own API
   (`@statewalker/cellb/*`, Miniflare, celld's tunnel), nor depend on a runtime's behaviour outside
   the subset. Such code belongs in that runtime's adapter: today `apps/notes`' launch
   configurations and `src/fragment-servers.ts`, and the hosts' own packages
   (`host-cloudflare.core`, `host-jobs.node`). Application
   code may pick a runtime; the platform's packages may not.
5. **Checked in CI.** statewalker-platform's `runtime (<name>)` jobs run the server halves of
   `apps/notes` on each runtime that CI can start: browser, node, wrangler and celld. A runtime
   fails only on gaps that are filed and linked from the inventory, and marked as expected failures
   in the tests.

## Considered options

- **Cloudflare's full API, with each runtime catching up.** Rejected: CellB and celld would always
  lag behind, and a fragment that works on Cloudflare would fail elsewhere at run time.
- **A platform abstraction over storage and transport (no Workers API in fragments).** Rejected:
  it gives up the reason server halves are `wrangler.jsonc` projects (standard tooling, Cloudflare
  deploys as they are) for an API of our own.
- **No rule, tests only.** Rejected: tests show what breaks, but not where new code is allowed to
  reach.

## Consequences

- Everything else stays outside the subset until a platform package needs it and it passes the CI
  runtime matrix on every runtime (decision 2). Until then, a fragment that needs one of these
  declares a host binding or uses a port. They fall in two groups:
  - **Offered everywhere but untested:** DO alarms, Worker Loader, KV, R2, D1, Queues.
  - **Missing on some runtime:** WebSocket hibernation (celld), stubs across nodes (CellB, celld),
    service bindings between fragments, containers and Workers AI.
- RPC between fragments must stay co-located (one host) or fall back to HTTP. This matches
  [fragment-do-rpc](../research/fragment-do-rpc.md).
- The test matrix grows by one job per runtime. Cloudflare's host exists
  (`host-cloudflare.core`, statewalker-root#266), but it is not deployed in CI. Real deploys in the
  matrix are statewalker/statewalker-platform#113. Until then, workerd stands in for Cloudflare.

## Amendment, 2026-12-20: fragment code loaded at run time

Amended by [generic-fragment-do-and-run-time-loaded-code](2026-12-20-generic-fragment-do-and-run-time-loaded-code.md): the Worker Loader and Durable Object facets join the common subset, as the generic supervisors need them on every host.
