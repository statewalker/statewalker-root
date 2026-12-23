# Can Cloudflare OS run locally and offline, on workerd and on CellB?

Research for `statewalker/statewalker-root#608`. Sources read on 2026-12-07: the Cloudflare OS
repository (`github.com/cloudflare/cloudflare-os`, Apache-2.0) at
`2b51c1983aec2d6cf31822b8d540130f38c9aaf3` (2026-12-05), CellB 0.21.1 and 0.22.0
(`statewalker/cellb.dev`; 0.22.0 re-run on 2026-12-08), and statewalker-ai's scripted model
(`packages/ai-conformance/src/model.ts`). The runs are this note's own experiments, from the
example `examples/cloudflare-os` in statewalker/cellb.dev (statewalker/cellb.dev#389). Statements marked **(inference)** are
this note's own reasoning, not a source's claim or a run's output.

> Continued on 2026-12-22 by [cloudflare-os-in-a-tab](cloudflare-os-in-a-tab.md): a newer revision, a browser tab, the
> connectors, and the configuration the application needs.

## Question

Can Cloudflare OS (its backend "workshop-backend", router and gatekeepers) run on workerd and on
CellB, with a fake LLM endpoint, offline? How can Cloudflare Access and AI Gateway be replaced
locally? Which other Cloudflare services does a local install miss?

## Short answer

- **On workerd it runs, offline, today.** Cloudflare OS ships a local mode, `pnpm run-local`
  (`scripts/run-local.ts` → `wrangler dev` over the backend, the router, every gatekeeper and the
  PDF renderer). With a model added as provider `ollama` and an `apiUrl` pointing at the scripted
  model, a chat turn runs end to end: sign-up, a workspace, the agent's `executeCode` in a Dynamic
  Worker (Worker Loader), and the model's answer to the tool result. No Cloudflare login is needed.
- **Cloudflare Access needs no Cloudflare:** the backend checks one header,
  `cf-access-jwt-assertion`, against `${CF_ACCESS_ISS}/cdn-cgi/access/certs`
  (`packages/workshop-backend/src/access.ts`). A local issuer (an RS256 key and its JWKS) and a
  reverse proxy that signs a JWT per request replace it; a run signed in as the JWT's email.
  Without `CF_ACCESS_AUD`, the backend uses its own password accounts, so Access is optional.
- **AI Gateway is optional too.** Without `CF_AI_GATEWAY`, each model runs "direct" with its own
  `apiUrl` and key (`getModelDirect` in `ai-models.ts`). With it, the URLs are fixed in code
  (`https://gateway.ai.cloudflare.com/v1/{account}/{gateway}/…`, and the cost read from
  `api.cloudflare.com/…/ai-gateway/gateways/{gateway}/logs/{id}`), so a stand-in has to answer
  those hosts. That needs Worker `fetch` to be hooked. It was run only through wrangler's
  `createTestHarness` (Miniflare; the runner Cloudflare OS's own integration tests use), where a run
  on workerd sent three calls through the stand-in (the title model and two agent steps). It does
  not apply under `pnpm run-local` (`wrangler dev` sends Worker subrequests from workerd straight to
  the network): there, run the models direct. On CellB on Node the hook works too (below).
- **On CellB 0.22.0 a chat turn runs, with no workaround** (CellB 0.21.1 stops at the first
  workspace; the fixes are statewalker/cellb.dev#391, statewalker/cellb.dev#392 and statewalker/cellb.dev#394). The backend's Wrangler
  bundle loads with `loadProject`: sign-up, model settings, the admin's bundled-blueprint
  install, a workspace, and a chat turn whose `executeCode` runs in a Dynamic Worker. With
  `--access --gateway`, an Access user's turn sends three calls through the gateway stand-in. The
  real frontend runs the same turn in a browser. Browser Run and persistent stubs are still
  missing (below).
- **The other services a local install misses** are the optional ones: the Workers AI binding
  (remote only), Email Routing (the email gatekeeper), public webhooks (GitHub, Google Pub/Sub),
  each gatekeeper's OAuth app, and production telemetry. Each has a local answer or degrades
  cleanly; the table below lists them.

## Findings

### What Cloudflare OS binds

From every `wrangler.jsonc` (generated from `cloudflare.config.ts`) and `run-dev-server.ts`:

| Worker | Bindings |
|---|---|
| `workshop-backend` | Durable Objects through `ctx.exports` only (6 SQLite classes declared by migrations, no `durable_objects` binding); KV `BLUEPRINTS`, `AVATARS`; R2 `BLUEPRINT_CONTENT`; Worker Loader `LOADER`; Browser Run `BROWSER`; `version_metadata`; static assets (the frontend, in `run-local`); one service binding per gatekeeper, entrypoint `GatekeeperVendor`, with `props`; `WORKERS_AI` (optional, `--use-workers-ai-binding`, remote) |
| `router` | the backend (service), static assets |
| gatekeepers (22) | Durable Objects; KV (`gatekeeper-context`); Workers AI `AI` (google, microsoft, websearch: `toMarkdown()`); the PDF renderer (google) |
| `gatekeeper-email` | Email Workers: an `email()` handler for inbound mail (marked not installable by the release manifest) |

The backend's code also reads production-only bindings when present: a rate limiter
(`FRONTEND_ERROR_RATE_LIMITER`), a Pipeline (`PRODUCT_ANALYTICS`), Analytics Engine datasets
(`observability/src/metrics.ts`), error reporters, and a web-push service
(`NOTIFICATION_SERVICE_URL`). Each is optional (`?` in `env.d.ts`).

### Models and the fake endpoint

A user's model is an `AiModelConfig` (`workshop-shared/src/api.ts`): `provider`, `model`,
`apiToken`, `apiUrl`, `extraHeaders`. Provider `ollama` speaks OpenAI chat completions at
`${apiUrl}/v1` and sends no key when `apiToken` is empty. statewalker-ai's scripted model answers
there unchanged: a prompt `CALL executeCode {"code": …}` makes the agent run the code, and the
model then answers `RESULT: <tool output>`. Cloudflare OS's own tests script the model differently
(provider `cloudflare`, intercepting Workers AI's REST URL; `integration-tests/src/mock-model.ts`).

### Cloudflare Access

`CF_ACCESS_AUD` switches the deployment to Access: password sign-up and login are refused, `/api`
requires a same-origin `Origin` header and a valid JWT, and `authenticateFromCfAccess()` maps the
JWT's `email` to the user's Durable Object (`server.ts`). The JWKS is fetched with the global
`fetch`. `wrangler dev` lets Workers reach loopback, so `CF_ACCESS_ISS=http://127.0.0.1:<port>`
works there (`cloudflare.config.ts` says the same of `global_fetch_strictly_public`: wrangler dev
"reconfigures its global outbound to permit fetching from any address"; stand-alone workerd
blocks private addresses). `run-dev-server.ts` does not pass `CF_ACCESS_*`, so for
`pnpm run-local` they go in `packages/workshop-backend/.dev.vars`.

### AI Gateway

`CF_AI_GATEWAY` turns on gateway mode (`ai-gateway.ts`): every provider, Workers AI included, then
goes through `gateway.ai.cloudflare.com` with `cf-aig-authorization` and `cf-aig-metadata`, over
HTTPS with `CF_AI_GATEWAY_API_TOKEN` or over the `WORKERS_AI` binding. The backend reads
`cf-aig-log-id` from each answer and then the call's cost from the logs API
(`getAiGatewayLogCost`). The stand-in answers the OpenAI-format routes (`workers-ai/v1`, `compat`)
from the scripted model; Anthropic, OpenAI Responses and Google routes would need those wire
formats. The billing flow (`ENABLE_CLOUDFLARE_LIMITS`, `docs/ai-gateway-billing.md`) also calls
`api.cloudflare.com` for accounts and balances through the Cloudflare gatekeeper's OAuth token; it
is off by default.

### Services a local install misses

| Service | Used for | Locally |
|---|---|---|
| Cloudflare Access | SSO in front of the deployment | optional; the stand-in (issuer + proxy) |
| AI Gateway | routing, keys, cost per call | optional; direct models, or the stand-in where `fetch` is hooked |
| Workers AI binding (`WORKERS_AI`, gatekeepers' `AI`) | gateway transport; `toMarkdown()` in webFetch, Google Drive and SharePoint content | remote only in wrangler dev (`--use-workers-ai-binding` needs a login); without it webFetch's document conversion is unavailable. CellB's `ai` binding serves chat and embeddings from an OpenAI endpoint; `toMarkdown()` and `gateway()` throw |
| Browser Run (`BROWSER`) | PDF exports, screenshots | wrangler dev starts a local Chrome; CellB has none (reported in `unsupported`) |
| Email Routing (`gatekeeper-email`) | mailboxes for gadgets | no inbound mail locally; **(inference)** wrangler dev's local email trigger could feed the `email()` handler |
| OAuth apps of 14 gatekeepers | connecting GitHub, Google, Slack, … | a real app per vendor, or fakes (the repository has GitHub and Google fakes for its tests) |
| Public webhooks (`WEBHOOK_ORIGIN`, Google Pub/Sub) | GitHub and Gmail/Chat hooks | need a public URL; off without the variables |
| `Request.cf` (`workers.cloudflare.com/cf.json`) | request metadata in wrangler | wrangler falls back to a placeholder |
| Update check (`CLOUDFLARE_OS_DEPLOYMENT`) | "a new release is out" | off unless set |
| Analytics Engine, Pipelines, rate limiter, error reporting, web push | production telemetry and notifications | optional; absent locally |

### CellB

The CellB runner bundles the backend with Wrangler (`wrangler deploy --dry-run`; the backend's
build runs capnweb-validate and imports text modules) and loads the bundle with `loadProject`. In
order:

Each gap below was filed in statewalker/cellb.dev and fixed in 0.22.0, unless it says otherwise.

1. **`cloudflare:workers` lacked names workerd exports** (statewalker/cellb.dev#385): `RpcStub`,
   `restore`, `tracing` (imported by Cloudflare OS), and `ServiceStub`, `RpcPromise`,
   `RpcProperty` (looked up by capnweb to pass workerd's native stubs; without them its
   `typeForRpc` throws). `tracing`'s spans record nothing on CellB.
2. **`ctx.exports.<Class>` was a namespace only for classes with a `durable_objects` binding**
   (statewalker/cellb.dev#386), where workerd makes one for every migrated class. Cloudflare OS
   declares no binding.
3. **Stubs over Durable Object RPC** (statewalker/cellb.dev#387). Three gaps stopped the run at
   the first workspace:
   - A function or `RpcTarget` passed over RPC arrived as itself. The Overseer's `openWorkspace`
     calls `notifyClosed.dup()` on it.
   - CellB's stubs lacked workerd's `RpcStub.prototype`, by which capnweb passes the workspace to
     the browser as a stub; a callable `RpcTarget` (capnweb's stubs) and another RPC system's stub
     passed as an argument needed the same, with a dup of its own.
   - A Worker Loader trace had no `event.rpcMethod`, by which code mode finds the output of
     `run()`.
4. **Bindings and flags** (statewalker/cellb.dev#388): `version_metadata` is supported (a new id
   per load); `allow_irrevocable_stub_storage` and `global_fetch_strictly_public` are accepted, the
   second not enforced. **Still missing:** Browser Run (`browser`, reported unsupported), and
   persistent stubs (`ctx.restore()`, which gadget hooks use; statewalker/cellb.dev#393).
5. **Not reached:** the gatekeepers. They are separate Workers bound by entrypoint with `props`,
   and their API returns `RpcTarget`s; CellB binds other scripts only inside a fragment host, whose
   contracts refuse functions and stubs **(inference: a gatekeeper would need a binding that keeps
   stubs within one process)**.

## Sources

- Cloudflare OS: `README.md`, `scripts/run-local.ts`, `scripts/run-dev-server.ts`,
  `cloudflare.config.ts`, `packages/workshop-backend/{cloudflare.config.ts,src/access.ts,src/server.ts,src/ai-gateway.ts,src/ai-models.ts,src/env.d.ts,src/agent.ts,src/overseer.ts}`,
  `packages/integration-tests/{README.md,src/harness.ts,src/mock-model.ts,src/rpc-client.ts}`,
  `docs/{admin-access,ai-gateway-billing,public-server}.md`, `packages/gatekeeper-email/README.md`.
- CellB: `README.md`, `packages/cellb/{README.md,docs/gaps.md,src/core/runtime.ts,src/core/handles.ts,src/project/cloudflare-workers.ts}`.
- statewalker-ai: `packages/ai-conformance/src/model.ts`.
- The runs: `examples/cloudflare-os` in statewalker/cellb.dev (its README lists the commands).
