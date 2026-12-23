# Can camelAI run on CellB (browser, Node) and workerd, and what does it need from its host?

Research for `statewalker/statewalker-root#1048`, 2026-12-22. Read and run:
[camelAI](https://github.com/qaml-ai/camelAI) (MIT) at `9af7ab6e4363155edf066d3408bc0956b3a7a61a` (2026-12-18), with
[CamelRun](https://github.com/statewalker/statewalker-root/pull/1046) at `d781d273` as its agent runtime; `@statewalker/cellb` 0.30.0; workerd 2026-09-30 (the
one camelAI pins); Node 24 (22 for the restart check); Chrome 159. The scripts are in [`camelai-on-cellb/`](camelai-on-cellb/README.md).
**(read)** marks what the code or its docs say and was not run; **(inference)** marks this note's reasoning.

## Short answer

- **The workspace and the agent run on all three hosts**: the UI, chat turns, and the agent's file tools on projects, R2
  and workspace files. In a tab, camelAI and CamelRun ran side by side on CellB.
- **None of them runs it untouched.** Everywhere, one URL in camelAI's build has to change. CellB on Node also needs a
  small wrapper for two bindings. The tab needs that plus workarounds for four CellB gaps, now filed.
- **Building and publishing apps, camelAI's main purpose, was not shown to work on any host.** It needs a Linux
  container, whose image could not be built here, and on CellB the Worker that serves the published apps was left out.
- **Nothing was tested with a real model or a real sign-in**: a scripted model, and camelAI's local sign-in bypass.

## What was run

| Check | workerd | CellB, Node | CellB, Chromium |
|---|---|---|---|
| Starts, `/api/selfhost/health` answers | pass | pass, loaded in 1.3 s, about 200 MB | pass, about 6 s with CamelRun |
| UI loads and hydrates | pass | pass ¹ | pass ² |
| Two chat turns through CamelRun, streamed | pass | pass, with CamelRun on workerd and on CellB | pass ² |
| Agent creates a project, writes and reads project, R2 and workspace files | pass | pass, both ways | pass ² |
| Chat history after a restart | pass | pass | pass ² (browser restarted) |
| D1 migrations | pass, by camelAI's script | pass, by CellB at load | pass, by a route the wrapper adds |
| Deploy a project (dry run) | **fail**: no container image | **no answer in 25 s**, waiting for the container | not run |

¹ On an empty store the first page answered 500 once; see gap 6. ² With the workarounds of gaps 2 to 5.

**Not run:** the dispatcher on CellB (published apps), containers (builds, notebooks, database queries), Browser
Rendering, Images, email, queues, automations (Workflows and Worker Loader), Slack, Discord and Telegram, real OAuth,
several users or tabs, load. On workerd the dispatcher was configured but not exercised.

## Gaps

CellB's:

1. **[cellb.dev#656](https://github.com/statewalker/cellb.dev/issues/656)**, both hosts: a build with an `.assetsignore` file,
   which the Cloudflare Vite plugin writes, does not load. Deleted here.
2. **[#652](https://github.com/statewalker/cellb.dev/issues/652)**, browser: `node:os` has no `constants`, so the build fails.
3. **[#653](https://github.com/statewalker/cellb.dev/issues/653)**, browser: `keep_names: false` is ignored, so an inline
   script in the page fails with `__name is not defined`.
4. **[#654](https://github.com/statewalker/cellb.dev/issues/654)**, browser: requests reach the Worker without `Origin`, so
   camelAI refuses every write from its own page with 403.
5. **[#655](https://github.com/statewalker/cellb.dev/issues/655)**, browser: `additionalData: undefined`, found with CamelRun.

camelAI's:

6. **A race on first sign-in** with the local bypass: two parallel calls each create the default workspace. CellB's timing
   made one fail (`A workspace named "Default Workspace" already exists`, 500, gone on reload). On workerd both
   succeeded and left two default workspaces.
7. **CamelRun's address is fixed** in the code (`https://run.camelai.com/v2`, `runtime-api.ts`). `prepare.mjs`
   replaces it in the build. The self-host path camelAI documents uses the older v1 runtime **(read)**, whose source
   CamelRun's repository no longer holds.

Neither's, but it decides what is possible: **no Linux container on CellB**, so no `bun install`, build or notebook there
**(inference)**. Published apps would also need the dispatcher, whose `ORG` and `USER` bindings point at Durable Objects of
the main Worker (`script_name`), which CellB does not provide. camelAI's self-host build already replaces the dispatch
namespace with Worker Loader **(read)**.

## What camelAI needs from its host

For the fragment declaration of #1040 and #1049. From the self-host build's `wrangler.json` and generated workerd config.

| Kind | What | In the CellB run |
|---|---|---|
| Worker | `chiridion-app`, `nodejs_compat`, date 2026-03-24, already bundled (18 MB server, 14 MB client) | wrapped |
| Durable Objects (SQLite) | `CHAT_THREAD`, `USER`, `SIGNUP`, `ORG`, `EMAIL_HANDLE`, `CUSTOM_DOMAIN_HOST`, `TELEGRAM_REGISTRY`, `SLACK_TEAM_REGISTRY`, `WORKSPACE`, `WORKSPACE_CRON`, `WORKER_LOGS`, `WORKSPACE_FS` | yes |
| Durable Objects with containers | `ANALYSIS_SANDBOX`, `PROJECT_BUILD_SANDBOX`, `DB_QUERY_SANDBOX` | classes only |
| D1 | `APP_DB`, 4 migrations | yes |
| KV | `EMAIL_TO_USER`, `APP_KV`, `SESSIONS` | yes |
| R2 | `R2_BUCKET`, `BACKUP_BUCKET`, `WAREHOUSE_EXPORT_BUCKET` | yes |
| Queues | `APP_SCREENSHOT_QUEUE`, `SLACK_EVENTS_QUEUE`; five consumers, dead letters included | bound, not exercised |
| Workflow, Worker Loader | `DETERMINISTIC_AUTOMATION_WORKFLOWS`, `CODE_MODE_LOADER` | bound, not exercised |
| Assets | `ASSETS`, the `client` folder | yes, without `.assetsignore` |
| Services | `WORKER_SELF_REFERENCE`; `DISPATCHER`, `DISCORD_BRIDGE` (other Workers) | the first only |
| `AI`, `ARTIFACTS` | camelAI's own self-host modules stand in for both (`infra/selfhost/*-binding.worker.js`) | added to `env` by the wrapper |
| `IMAGES`, `BROWSER`, `EMAIL`, `ERROR_ANALYTICS`, `OBSERVABILITY_EVENTS` | | left out |
| Secrets, random | `TOKEN_SIGNING_SECRET`, `INTEGRATION_SECRET_KEY`, `ADMIN_API_KEY`, `DO_RPC_CAPABILITY_KEY`, `LOCAL_ARTIFACTS_SECRET` | set by hand |
| Secrets from CamelRun | `AGENT_RUNTIME_V2_TENANT`, `AGENT_RUNTIME_V2_API_TOKEN`, `AGENT_RUNTIME_V2_EVENTS_WEBHOOK_SECRET`: made by creating a tenant and a webhook there | set by script |
| Values | `WORKER_BASE_URL` (its public address), `LOCAL_ARTIFACTS_BASE_URL`, `LOCAL_APP_VANITY_DOMAIN`, `LOCAL_APP_IFRAME_DOMAIN`, `SELFHOST_AI_*` (provider, key, base URL, model) | set by hand |
| Sign-in | `LOCAL_AUTH_BYPASS=1` here; a real install needs its own sign-in settings | bypass only |
| Routes | The origin's root (`/chat`, `/api/*`, `/assets/*`), so no path prefix; a wildcard host for published apps | root only |
| Side services | CamelRun; a git server for project files (`local-artifacts-server.mjs`) | CamelRun on CellB; the git server on Node, for the tab too |

Two things a declaration must be able to say, beyond a list of bindings:

- **Applications depend on each other, both ways.** camelAI calls CamelRun. CamelRun calls back at `/mcp/agent/v2` (tools)
  and `/agent-runtime/events/v2` (webhook), so each needs the other's address, and three of camelAI's secrets exist only
  once CamelRun is up.
- **A binding may be filled by a module of the application**, as `AI` and `ARTIFACTS` are here.

## Recommendation

1. Fix #652 to #655 in CellB; #656 is a choice. They are general, not about camelAI.
2. Use camelAI on CellB as a demanding test workload and a demo of the workspace and chat. Do not promise app publishing
   until there is an answer for the build container and the dispatcher.
3. For #1040, start with a smaller application. camelAI brings a second application, a git server and containers.
4. Ask camelAI's maintainers for a setting for CamelRun's address, if we go further.

## Sources

- camelAI: `wrangler.jsonc`, `workers/dispatcher/wrangler*.jsonc`, `scripts/selfhost-*.mjs`, `infra/selfhost/`,
  `workers/main/src/{agent-runtime/runtime-api.ts,browser-request-security.ts,routes/agent-mcp.ts}`.
- CellB: `packages/cellb/docs/services/static-assets.md`, `packages/cellb/src/project/browser-bundle.ts`.
