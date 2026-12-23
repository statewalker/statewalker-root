# Does today's Cloudflare OS run on CellB in a browser tab, and still on Node and workerd?

Research for `statewalker/statewalker-root#1051`, 2026-12-22. Read and run:
[Cloudflare OS](https://github.com/cloudflare/cloudflare-os) (Apache-2.0) at
`d66b51e94d156ef4bbf97de4027060563e2c2e8e` (2026-12-21); `@statewalker/cellb` 0.30.0 from npm; workerd 1.20261123.1
through wrangler 4.167.0's test harness; Node 22.24; Chrome 159. It continues [cloudflare-os-local](cloudflare-os-local.md)
(#608), which covers the stand-ins for Access and AI Gateway and the services a local install misses. Scripts:
[`cloudflare-os-in-a-tab/`](cloudflare-os-in-a-tab/README.md). **(read)** marks what was read and not run;
**(inference)** marks this note's own reasoning.

## Short answer

- **workerd and CellB on Node: yes, unchanged.** Chat, code execution, apps ("gadgets"), PDF export, and the Access and
  AI Gateway stand-ins all pass on CellB. PDF export was not run on workerd.
- **CellB in a browser tab: yes, with two workarounds.** The whole product runs in one tab: backend, its own frontend, the
  agent, an app with its UI, and everything is still there after a reload. It needs a `node:zlib` shim, and cells kept in
  IndexedDB instead of the default OPFS pool, which **loses an app's data when its code changes**
  (statewalker/cellb.dev#646). Reloading a deep link also answers 404 until CellB is fixed.
- **Connectors ("gatekeepers"): yes on workerd; on CellB only after a one-line fix**, and bundled into the backend's
  script. CellB refuses them as separate Workers.

![Cloudflare OS in a tab: a document the agent wrote](cloudflare-os-in-a-tab/tab-workspace.png)

## What was run

The same checks on each host, over Cloudflare OS's real API, offline, on a scripted model.

| Check | workerd | CellB, Node | CellB, Chromium |
|---|---|---|---|
| Sign-up, model settings, workspace | pass | pass | pass |
| Chat turn; the agent's code runs in a Dynamic Worker | pass | pass | pass |
| Access and AI Gateway stand-ins | pass | pass | not run |
| App from the Docs blueprint, filled by the agent, exported to Markdown | pass | pass | pass ¹ ² |
| Export to PDF and HTML (Browser Run) | not run | pass, with a Chrome beside it | no: needs a browser endpoint |
| Workspace, chat and app kept after a restart | not run | pass | pass ¹ ² |
| Its frontend: home page, a chat typed in the UI, the app's own page | not run ³ | not run ³ | pass ¹ ² |
| A deep link opened or reloaded (`/workspace/<id>`) | not run | not run | 404; passes with ⁴ |
| Connectors Context Library and Scheduled Tasks, called by the agent | pass, separate Workers | pass with ⁵, one script | pass with ¹ ² ⁵, one script |

¹ `node:zlib` shim. ² Cells in IndexedDB (`bucket: { idb, node }`). ³ Passed in #608 on the 2026-12-05 revision.
⁴ Lab fix of cellb.dev#648. ⁵ Lab fix of cellb.dev#649.

In the tab, the backend is 9.3 MB of JavaScript (unminified) and starts in about 1 s once its files are loaded; a chat
turn with code took 0.2 to 0.3 s.

**Not run:** a real model provider, the 19 other connectors, a schedule that fires, several tabs or users at once, load,
Firefox, and `workerd serve` without wrangler.

## Gaps, all in CellB

| Issue | Where | What happens | Workaround |
|---|---|---|---|
| statewalker/cellb.dev#646 | browser | An app's data is lost when its code changes: its database is named after the code's id | IndexedDB bucket |
| statewalker/cellb.dev#647 | browser | `node:zlib` throws, so blueprints do not install and no app can be created | a shim on `pako` |
| statewalker/cellb.dev#648 | browser | Opening or reloading a deep link answers 404 | none without changing CellB |
| statewalker/cellb.dev#649 | all | A binding to the project's own entrypoint has no `ctx.exports`, so bundled connectors fail | one-line fix, tried |
| statewalker/cellb.dev#650 | all | `nodejs_als` alone does not provide `node:async_hooks`; 11 of 21 connectors use it | `nodejs_compat` |
| statewalker/cellb.dev#651 | all | Stubs may not cross between separate Workers, which connectors need. Deliberate in the fragment host: a decision | one script |

**Limits of a tab (inference).** Calls to a model provider follow the browser's CORS rules, so most providers need a proxy.
OAuth connectors and webhooks need a public URL. PDF export needs a browser endpoint the tab can reach. The data belongs
to one browser profile, so sharing with other people is out.

## What Cloudflare OS needs from its host

The list a fragment declaration would carry (#1040; the design is #1049's). From the `wrangler.jsonc` files, `env.d.ts`,
`run-dev-server.ts` and the router. "Required" is what the runs above used.

| Kind | Required | Optional |
|---|---|---|
| Workers | `workshop-backend` | `router` (one origin for backend, frontend and connectors); one per connector (21); `pdf-renderer` (for Google) |
| Durable Objects | 7 SQLite classes, declared by migrations only and reached through `ctx.exports`: `UserDurableObject`, `OverseerDurableObject`, `AdminSettings`, `PendingLogin`, `UserDirectoryDurableObject`, `AdminAuditDurableObject`, `FeedbackReportsDurableObject`. Facets of loaded code | 1 to 12 more per connector |
| Worker Loader | `LOADER` (the agent's code and every app) | |
| KV | `BLUEPRINTS`, `AVATARS`, `URL_IDS` | `CONTEXT_COLLECTIONS` (Context Library) |
| R2 | `BLUEPRINT_CONTENT`, `FEEDBACK_IMAGES` | |
| Services | none | `GATEKEEPER_<NAME>` → the connector's `GatekeeperVendor` entrypoint; the Context Library's also has `props: { sharingDomain }` |
| Other bindings | `CF_VERSION_METADATA` | `BROWSER` (PDF, screenshots), `WORKERS_AI`, a connector's `AI`, `FLAGS`, analytics and error reporting |
| Compatibility | date 2026-09-04; `nodejs_compat`, `allow_irrevocable_stub_storage`, `global_fetch_strictly_public` | `nodejs_als` (connectors) |
| Variables | `ADMINS`, `PUBLIC_BASE_URL` (the URL users open) | `CF_ACCESS_ISS` and `CF_ACCESS_AUD`; `CF_AI_GATEWAY*`; `AUTH_GATEKEEPERS`, `DISABLE_PASSWORD_AUTH`; limits and retention; `BASE_URL` on each connector, its public address (`<origin>/gatekeeper/<name>`; the two connectors run here did without it) |
| Secrets | **none** (users' model keys are stored in their own object) | `CF_AI_GATEWAY_API_TOKEN`; `CLIENT_ID` and `CLIENT_SECRET` for each of 14 connectors; web push keys |
| Routes | the origin's **root**: `/api` (WebSocket) and `/api/*`, `/blueprint-screenshot/*`; every other path is the frontend | `/gatekeeper/<name>/*` (OAuth returns, webhooks) |
| Assets | `workshop-frontend/dist` (10 MB, 287 files), single-page-application fallback, Worker first on the API routes | |
| Authentication | its own: passwords, or a Cloudflare Access JWT per request (`cf-access-jwt-assertion`) | sign-in through a connector |
| Outgoing network | the model provider | each connector's service |

What this asks of the declaration **(inference)**:

- **Several Workers that share stubs**, one of them the entry, not a single bundle.
- **Durable Object classes from migrations**, without a `durable_objects` binding.
- **A root path or a host name of its own.** The frontend's files and routes are absolute, so a path prefix is not enough.
- **A value only the host knows** (`PUBLIC_BASE_URL`), and optional parts that are off until their secrets are set.
- **Access as the way in:** a host that signs a JWT for its user replaces the login without changing the application.

## Update, 2026-12-23: the gaps are closed

The six gaps are fixed on cellb.dev's `main`, not yet released (0.30.0 still has the gaps): #646 and #647 by statewalker/cellb.dev#669, #651
by statewalker/cellb.dev#670; #648, #649 and #650 were already fixed there by statewalker/cellb.dev#520. Checked again on builds of these changes:

- **In a tab**, with the default OPFS storage and no shim or patch, everything above passes, the two connectors bundled into the
  backend's script included, and a deep link reloads.
- **On Node**, the two connectors run as Workers of their own, as fragments of one host or as projects loaded side by side.
  This needed one more fix, in #670: a facet of another Worker's class had its parent's `ctx.exports`.
- The host now has to allow private addresses (`network`) for a model on the same machine, as CellB's `fetch` reaches public
  addresses only.

Connectors as Workers of their own were not run in a tab.

## Recommendation

1. Fix cellb.dev#646 first: it loses data, and affects any application that updates loaded code in a tab.
2. Then #647, #648, #649 and #650, which are small. With them, Cloudflare OS runs in a tab unchanged, without connectors.
3. Decide #651 with #1040: applications made of several Workers need it.
4. Move `examples/cloudflare-os` in cellb.dev to this revision and add the browser run to it.

## Sources

- Cloudflare OS: `README.md`, `scripts/run-dev-server.ts`, every `packages/*/wrangler.jsonc`, `packages/router/src/index.ts`,
  `packages/workshop-backend/src/{env.d.ts,server.ts,overseer.ts,git-codec.ts}`, `packages/workshop-shared/src/api.ts`,
  `packages/gatekeeper-{context,scheduler}/src`.
- CellB: `packages/cellb/README.md`, `docs/{browser-host,gaps}.md`, `src/isolate/{browser,isolate-worker,node-entry}.ts`,
  `src/project/{wrangler,service-bindings,browser-bundle}.ts`, `src/bindings/assets.ts`; `examples/cloudflare-os`.
