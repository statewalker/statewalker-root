# Should the Matrix homeserver (cellb.dev `apps/matrix`) move onto the fragment platform?

Research for `statewalker/statewalker-root#1037`. Sources read on 2026-12-22:

- `repos/statewalker-platform` at `c8ea645` (2026-12-21), cited by path;
- the platform ADRs in [`../adr/`](../adr/) and the research notes beside this one;
- statewalker-root issues #723, #732, #813, #977;
- `cellb.dev` at `080ac8a` (2026-12-22): `apps/matrix`, which is
  [matrix-workers](https://github.com/nkuntz1934/matrix-workers) at `eedbf3f`, copied unchanged.

Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Question

The Matrix homeserver runs on CellB today, in Node and in a browser tab, and a browser Matrix
client uses it (statewalker/cellb.dev#477, #478). How could it move onto the fragment platform, and
does that make sense? Work out:

- what maps onto what;
- what the platform gives and lacks;
- the effort;
- what each side gains;
- the cost of diverging from upstream;
- the alternatives.

## Short answer

**Do not migrate it.** Keep it a plain CellB app, upstream's code unchanged. If the platform ever
needs Matrix, add a small fragment that *opens* a Matrix homeserver: it would show the existing
client as an iframe view and take the homeserver's URL as configuration. Leave the server where it
is.

- **The platform has no way to host a Workers project as it is.** Four things stand in the way:
  - A fragment loaded from the store may not declare its own Durable Object classes [1, pt 7].
  - Fragments get no D1, KV or R2 [3][4].
  - A fragment's HTTP is a buffered, data-only forwarded fetch under
    `/runtimes/<user>/<name>/fragments/<id>/`. The edge drops `Authorization` and `Cookie` [5][6].
  - Every request needs a platform token [6].

  The Matrix client-server protocol needs the opposite on each point:
  - its own routes at the origin's root (`/_matrix/…`, `/.well-known/matrix/…`);
  - the client's own `Authorization: Bearer`;
  - long-poll `/sync` and hibernatable WebSockets in its own objects.
- **A full port is a rewrite of a 39,000-line server.** The DO classes would go onto keyed
  instances and instance SQLite, 43 files that use D1 would move too, and so would about 100 KV
  and 24 R2 call sites. Auth and routing would fit the edge. The result would be a fork that could
  no longer take upstream's fixes. **(inference)**
- **Neither side gains enough to pay for that.**
  - The platform would get a chat server it has no plan for. Building follows measured interest
    in the showcase prototypes [10].
  - Matrix gains nothing it lacks. It already runs on the hosts the platform uses (CellB in Node
    and in a tab), and Matrix clients reach it directly.

## Findings

### 1. What Matrix is made of, and where each part would go

| Matrix part (today) | Platform counterpart | Fits? |
|---|---|---|
| One Hono Worker `fetch`, routes at `/_matrix/…` and `/.well-known/…` | A server half's forwarded `fetch` under `/runtimes/<user>/<name>/fragments/<id>/`: plain data `{method, path, query, headers, body}`, body buffered, no `Authorization` or `Cookie` [5][6] | **No.** The prefix breaks Matrix server discovery and every client's base-URL handling, and dropping `Authorization` removes Matrix's access token. **(inference)** |
| 8 Durable Object classes (Room, Sync, Federation, CallRoom, Admin, UserKeys, Push, RateLimit), four with WebSockets | Each fragment gets one main instance plus keyed instances of *its own* class. Extra DO classes (`bindings.objects`) only in fragments compiled into the host release, today only `system.agents` [1, pt 7][2] | **No**, for a fragment from the store. Its own `fetch` or WebSocket class is an open question [1, pt 7][2] |
| D1 (one database, 16 schema files, used in 43 files) | Instance storage: the instance's DO SQLite (`ctx.storage`) [3] | Only by rewriting. One shared relational database becomes per-instance SQLite |
| 6 KV namespaces (~100 call sites) | `ctx.state` (typed key-value per instance) [3]. KV is "offered everywhere but untested", outside the common subset [4] | Only by rewriting, or through a KV port that does not exist |
| 1 R2 bucket (media, 24 call sites) | `ctx.files(spec)` (a FilesApi) [3]. R2 as a blob-store port is proposed, not filed [11] | Only by rewriting |
| 2 Workflows (`RoomJoinWorkflow`, `PushNotificationWorkflow`) | Jobs as Cloudflare-API `WorkflowEntrypoint`s in `bindings.workflows` [7]. For fragments loaded at run time, one generic Workflow class (#983, open) [1, pt 6] | Closest fit. Not yet available to loaded fragments |
| The browser host (`joinProjectShards`, a ServiceWorker that routes the origin's root to the project) | `core.host.browser` runs the app's Worker on CellB in a Dedicated Worker (OPFS) [8] | The same machinery. The platform host owns the origin's routes, though |
| The matrix-js-sdk client page | A2UI views or a React client half. Anything not written in React runs as an iframe app [9]. Framed apps on their own origin exist (`fragment.preview`, `fragment.peershare`) [12] | **Yes, as an iframe view.** This is the one cheap piece |
| Matrix access tokens, its own users and devices | The platform's tokens and access. A fragment holds no server-side secret binding; the vault is unsealed by the client [6][13] | Two auth systems. Clients keep Matrix's, so the edge would have to pass it through |

### 2. What the platform already gives

- **The same runtime.** The Node and browser hosts run cells on CellB
  (`packages/core.host.node`, `packages/core.host.browser`; devkit calls CellB's `loadProject`)
  [8]. Matrix already runs on that runtime, so no engine work is needed to run it beside a
  platform runtime. **(inference)**
- **Workflows with Cloudflare's API** [7], which is what Matrix's two workflows use.
- **A precedent for a foreign app on its own origin**, framed in the workbench: `fragment.preview`
  and PeerShare's session origins [12].
- **Spec #732 (app runtimes) is done, and the seam-2 matrix passes on Node, workerd, CellB
  Node/Bun/Chromium and `wrangler dev --local`** (#732). The runtime-loaded code spec, #977, is
  half done: AppRuntimeDO (#982), the generic Workflow class (#983) and the Cloudflare measurement
  (#984) are open.

### 3. What the platform lacks for this app

Each of these is a platform decision, not a Matrix task:

1. **Its own `fetch` or WebSocket classes for a fragment loaded from the store.** Left open by the
   generic-FragmentDO and keyed-instances ADRs [1][2].
2. **Root-path routing.** A fragment answering at the origin's root (or on a host name of its
   own), not only under `/runtimes/…/fragments/<id>/` [5].
3. **Passing a protocol's own `Authorization` header through, and unauthenticated routes** (Matrix
   registration, `/versions`, federation). The edge strips the header and requires a platform
   token [6].
4. **D1, KV and R2 as tested bindings or ports** [4][11].
5. **Room for a 1.2 MB server bundle per instance under the host budget.** The ADR gives about
   6 MB per distinct code on workerd and about 28 MB on CellB Node, with CellB Node supported
   "for development and small app runtimes" [1, pt 9]. This one fits on size **(inference)**.
   Running eight object classes under one supervisor's rule of "one dynamic worker per object"
   [1, pt 4] is unmeasured.

### 4. Effort, per option

| Option | What it takes | Effort **(inference)** | Upstream |
|---|---|---|---|
| **A. Port to a fragment** (keyed instances, instance SQLite, `ctx.state`, `ctx.files`, forwarded fetch) | Rewrite storage in 43 + ~100 + 24 places; rework 8 DO classes, the routing and the auth; still blocked by points 2 and 3 of §3 | Weeks to months, plus platform decisions | A permanent fork |
| **B. Wrap it unchanged as a host-release fragment** (`bindings.objects`, like `system.agents`) | All of §3 except point 1 for this one fragment; ship a third-party server inside every host release | Large, and against the intent of ADR pt 7 (platform-shipped objects only) [1] | Unchanged |
| **C. A launcher fragment plus the client as an iframe view** | A small fragment (`org.statewalker.matrix`) whose view frames the existing client on its own origin; configuration holds the homeserver URL (a CellB Node install, or a browser-tab install) | Days | Unchanged |
| **D. Nothing: keep `apps/matrix` as a CellB app** | — | None | Unchanged |

### 5. What each side would gain

- **The platform:** a real third-party Workers workload to test its edge, its loaded-code budget
  and its open "own fetch / WebSocket class" question. A spike could do that test (option B, kept
  in a branch) without making Matrix a product. Chat is not on the platform's plan; building
  follows measured interest in the showcase prototypes [10].
- **Matrix:** nothing it lacks. Platform sign-in would sit next to Matrix's own accounts, not
  replace them, because clients such as Element speak only the Matrix protocol. **(inference)**
- **Against:**
  - Diverging from upstream ends free updates. matrix-workers is one person's young repository,
    copied at `eedbf3f`.
  - Federation, calls, push and email still need a reachable server name and outside services
    (cellb.dev `apps/matrix/README.md`).
  - Statewalker repositories hold no code for running managed services [14]. A hosted Matrix
    offer would be SandClaw's: open apps assembled from published `@statewalker/*` packages.

## Recommendation

1. **Now: option D.** Keep `cellb.dev/apps/matrix` as it is: a CellB showcase of an unchanged
   third-party Workers app, in Node and in a tab, with its tests. Nothing in the platform needs it.
2. **If chat inside the workbench is wanted: option C.** It is cheap, keeps upstream unchanged, and
   uses only what the platform already has (iframe apps on their own origin). File it as a ticket
   when the need is real.
3. **If the platform wants to host unchanged Workers apps in general:** decide §3 points 1–3 in a
   platform ADR first, then use matrix-workers as the test workload (a spike, option B in a
   branch). Do not port Matrix to make that decision.
4. **Never option A**, unless Matrix becomes a product of its own. Then a maintained fork belongs in
   SandClaw, not in the platform [14].

## Sources

1. [`../adr/2026-12-20-generic-fragment-do-and-run-time-loaded-code.md`](../adr/2026-12-20-generic-fragment-do-and-run-time-loaded-code.md),
   points 1, 4, 6, 7 and 9.
2. [`../adr/2026-12-19-keyed-fragment-instances.md`](../adr/2026-12-19-keyed-fragment-instances.md),
   point 1 ("No fragment declares a Durable Object class") and Considered options.
3. `repos/statewalker-platform/packages/core.kernel/src/fragment.ts`: `ServerContext` (`state`,
   `storage`, `files`, `alarm`, `instances`, `loader`, `workflows`, `objects`, `jobs`) and
   `ForwardedRequest` (~L352).
4. [`../adr/2026-12-03-runtime-portability.md`](../adr/2026-12-03-runtime-portability.md): KV, R2
   and D1 "offered everywhere but untested", outside the common subset.
5. [`../adr/2026-12-17-runtime-urls-discovery-and-peers.md`](../adr/2026-12-17-runtime-urls-discovery-and-peers.md),
   point 1: all outside traffic under `/runtimes/<user>/<name>/…`. The forwarded fetch is
   statewalker/statewalker-root#813.
6. `repos/statewalker-platform/packages/core.app-runtime/src/edge/edge.ts`: the route table
   (header comment, L15–25), a token on every runtime route, and `authorization` and `cookie`
   stripped from forwarded requests (~L199).
7. [`../adr/2026-12-18-jobs-as-workflows.md`](../adr/2026-12-18-jobs-as-workflows.md), points 1
   and 4.
8. `repos/statewalker-platform/packages/core.host.node`, `packages/core.host.browser`,
   `packages/devkit.app-shell.node/src/hosts/run.ts` (CellB's `loadProject`);
   `vendor/cellb/README.md`.
9. [`../adr/2026-11-18-react-only-shell-with-shared-modules.md`](../adr/2026-11-18-react-only-shell-with-shared-modules.md),
   point 1.
10. The root `CLAUDE.md`, "StateWalker and SandClaw": what gets built is decided by measured
    interest in the showcase prototypes (statewalker/statewalker-root#193).
11. [`files-on-cellb-workerd`](files-on-cellb-workerd.md) §5: R2 as a blob-store port, proposed.
12. `repos/statewalker-platform/fragments/org.statewalker.preview/README.md` (framed output on a
    session origin); `fragment.peershare` and `fragment.sandbox` in the repository's README map.
13. [`../adr/2026-12-11-app-runtimes-and-fragment-instances.md`](../adr/2026-12-11-app-runtimes-and-fragment-instances.md),
    point 4 (`vault:` references only); `packages/core.kernel/src/runtime-api.ts` L56–64.
14. [`../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md`](../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md).
