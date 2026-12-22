# Cloudflare OS and camelAI compared: strengths, weaknesses and use cases

Research for `statewalker/statewalker-root#1050`, 2026-12-22. Read here, not run:
[Cloudflare OS](https://github.com/cloudflare/cloudflare-os) (Apache-2.0) at `d66b51e94d156ef4bbf97de4027060563e2c2e8e`
(2026-12-21) and [camelAI](https://github.com/qaml-ai/camelAI) (MIT) at `9af7ab6e4363155edf066d3408bc0956b3a7a61a`
(2026-12-18). Paths marked *cfos:* and *camel:* are in those repositories. **(inference)** marks this note's own
reasoning. The runs are other tickets' work: #1048 (camelAI on CellB and workerd) and #1051 (Cloudflare OS in a tab,
and today's version on Node and workerd); their results are under "What each needs from its host".

## Short answer

Both are open-source, chat-first workspaces on Workers and Durable Objects, where an agent built on pi writes small
applications that run as Dynamic Workers. They differ in what the application is for:

- **Cloudflare OS is an office suite whose documents are programs.** Each document ("gadget") is a private sandboxed
  app, shared with named colleagues. Its strength is **control over what agents and apps may touch**.
- **camelAI is an app builder for teams.** An app is a normal web project with npm packages, a build and a URL that
  can be public. Its strength is **what you can build and connect**: databases, notebooks, chat channels, custom domains.

| Choose | When |
|---|---|
| **Cloudflare OS** | Many non-technical people work on sensitive company data, and what an agent does outside must be reviewable |
| **camelAI** | A small team wants real web apps, dashboards and data analysis, published to users outside the team |
| **Neither, as a base for the platform** | Both are complete products with their own users, storage and shell. Borrow parts (last section) |

## Side by side

| | Cloudflare OS | camelAI |
|---|---|---|
| **Made for** | A company's whole staff; it began as Cloudflare's internal tool | Teams without engineers, and developers who want apps built for them |
| **What the agent makes** | A gadget: `client.js` in a sandboxed iframe and one Durable Object class in `server.js`. No HTML file, and the client imports no npm package but `capnweb` (*cfos: workshop-backend/src/agent.ts*) | A project from one of six templates (CRUD, dashboard, AI chat, notebook report…), mostly React Router and shadcn/ui, with npm packages and a build (*camel: sandbox/skills/developing-software/SKILL.md*) |
| **Ready-made content** | Documents, sheets and slides as bundled blueprints | Templates only |
| **Where an app is seen** | Inside the workspace, by people with an account | At its own URL: private to the workspace, or public; custom domains |
| **Sharing** | Live multi-user gadgets; build, use or view-only grants; blueprints copy the code without the data | By workspace membership. A viewer role exists in the types but is not available yet (*camel: src/lib/org-roles.ts*) |
| **Agent loop** | In the workspace's own Durable Object, on pi | In a separate service, CamelRun, also on pi; the app serves its tools over MCP |
| **How the agent acts** | Code Mode (JavaScript in a fresh isolate) and file tools. No shell or Python in this repository | Code Mode and file tools, plus Linux containers for builds, Python notebooks and SQL. No general shell |
| **Models** | Anthropic, OpenAI, Google, Workers AI, Ollama | Anthropic, OpenAI, OpenRouter, Bedrock, custom endpoints |
| **Connections** | About 20 gatekeepers (Google, Microsoft 365, GitHub, GitLab, Slack read-only, Notion, any MCP server…) | About 50 entries: SQL databases, warehouses and SaaS, plus remote MCP and generic HTTP |
| **Default access** | None. A person introduces each resource to each agent or gadget | Every connection of the workspace, for its agents and, by default, its deployed apps |
| **Writes to outside services** | In a chat, by default: queued for a person to approve later, singly or in bulk, simulated where the gatekeeper can. A chat in Auto mode applies most kinds itself. A gadget or hook running outside a chat writes at once, as the workspace's owner ² | Allowed by each connection's settings. Imported API operations start read-only. No approval queue for the workspace agent's writes found; an agent inside a deployed app can require approval per tool |
| **Reach from outside** | Web UI, inbound email, schedules | Web UI, Slack, Discord, Telegram, email, schedules, workflows without a model |
| **Internet from generated code** | Server: GET and HEAD to public sites. Client: none | Server: any public address; private addresses blocked |
| **Running it yourself** | On your Cloudflare account (hosted wizard or starter repository). Local mode for trials. A production workerd setup is "coming soon" | One x86-64 Linux machine with Docker Compose, supported and versioned. No documented route to your own Cloudflare account |
| **Hosted offer** | Waitlist | Yes: a free plan with your own model key, paid from $10 a month |
| **Maturity** | "Early access"; version 2 is a rewrite; two frontends side by side | In production; fast-moving, with recent runtime migrations |
| **Project health** ¹ | 1,316 commits by 40 authors since 2025-07; 142 in the last month. Takes only small outside patches | 3,656 commits by 12 authors since 2025-12; 331 in the last month |

¹ Counted with `git log` on each default branch; a rewrite or import can hide earlier history.
² Held for review if the workspace has read restricted data, or if someone allowed only to use the gadget has it open
(*cfos: workshop-backend/src/overseer.ts*, `#stagedRun`; `ChatMode` in *workshop-shared/src/api.ts*).

## Cloudflare OS

**Strengths**

- **The most complete permission model of the two.** Access is by introduction, credentials stay in the gatekeeper, and
  every read and action is logged (*cfos: README.md*).
- **Approval need not stop the agent.** In a chat, many gatekeepers simulate the result of a write, so the agent continues and the
  person decides later. Some writes can't be simulated, such as SQL on Supabase.
- **Sharing does not leak by accident.** A person who opens a live shared gadget must be able to read what the gadget
  read, with their own account (*cfos: docs/observers.md*). View-only snapshots are a deliberate exception.
- **Every app is also an API.** Client and server talk Cap'n Web, so an agent can call any gadget without extra work.
- **Few moving parts.** No containers and no separate agent service.

**Weaknesses**

- **Gadgets are small by design.** No npm in the client, no public URL, one Durable Object class. It does not produce a
  website for customers.
- **No data-analysis environment.** No Python, no notebook, no direct database connection except Supabase and
  BigQuery (read-only SQL).
- **Approval covers chats, not running apps.** Once a gadget is connected to a service, its writes normally apply without
  asking, and agents started by a gadget run in Auto mode.
- **Tied to very new runtime features:** facets (including cloning them), persistent stubs, `ctx.exports`. Any other
  host has to follow workerd closely.
- **Production self-hosting outside Cloudflare is not documented yet.**
- **Each integration needs its own OAuth application**, and a rich one is large: the Google gatekeeper is the biggest
  package in the repository.

**Fits**

- Company-wide assistant over mail, documents, calendars and tickets, where the security team must approve the design.
- Personal and team tools made on demand: trackers, planning boards, slide decks, issue dashboards.
- Agents that prepare many changes (issues, document edits) for one person to approve in bulk.
- Shared live documents that carry their own logic.

## camelAI

**Strengths**

- **Real applications.** React, npm, server rendering, SQLite, versions and rollback, custom domains, per-app secrets.
- **Real data work.** SQL against many databases and warehouses, Parquet exports, Python notebooks.
- **Agents inside the apps.** A deployed app gets a CamelRun binding, so it can offer its own agent chat.
- **It meets people where they are:** Slack, Discord, Telegram and email start agent turns.
- **A supported on-premise install**, with single sign-on, backup, upgrade and rollback (*camel: SELF_HOSTING.md*).

**Weaknesses**

- **Broad default access.** An agent can use every connection in its workspace, and a write to an outside service is not
  held for approval. `CONNECTIONS_BINDING_ENABLED=false` removes connections from deployed apps, not from agents.
- **Heavy to run.** Self-hosting is at least ten images, among them the agent service with its own Postgres, and needs 4
  processors and 8 GB. The app container holds the Docker socket, which its own guide calls equivalent to root.
- **Builds, notebooks and SQL need Linux containers**, so a host without them loses the main features.
- **Two generations of the agent service:** the hosted product uses CamelRun v2, self-hosting still
  runs v1, whose source CamelRun's repository no longer holds (#1048).
- **A hosted business in one repository:** billing, credits, quotas and marketing attribution are mixed with the product,
  and the Cloudflare configuration names the company's own account.
- **Small team:** two authors made about 95% of the commits.

**Fits**

- Internal tools and customer portals that must live at their own address.
- Dashboards and reports over a company's databases.
- Bots in Slack or Discord that work with a team's data.
- An on-premise AI app builder on one machine, for a trusted team.

## What each needs from its host

From each project's configuration. #1048 and #1051 own the complete lists.

| | Cloudflare OS | camelAI |
|---|---|---|
| Durable Objects | 7 SQLite classes reached through `ctx.exports`, plus facets per gadget and gatekeeper | 15 bound classes, plus facets for deployed apps |
| Other bindings | KV, R2, Worker Loader, Browser Run, one service binding per gatekeeper | KV, R2, D1, Queues, Workflows, Worker Loader, Images, Browser Run, AI, Artifacts, email, Analytics Engine |
| Containers | None | Three (build, analysis, SQL) |
| Other services | A model endpoint | CamelRun, a model endpoint, a dispatcher Worker for deployed apps |
| Frontend | A static single-page app that talks Cap'n Web over one WebSocket | React Router, rendered on the server; the chat reads CamelRun |

**On our hosts:**

| | Cloudflare OS (#1051) | camelAI (#1048) |
|---|---|---|
| workerd | Runs unchanged, under Wrangler's test harness | Workspace, chat and the agent's file tools pass. A deploy dry run failed: its container image was not available |
| CellB in Node | Runs unchanged; the two connectors tried need bundling into the backend and a small fix (statewalker/cellb.dev#649) | The same passes, with a small wrapper for two bindings. The deploy dry run gave no answer in 25 s, waiting for the container |
| CellB in Chromium | Backend, frontend, agent and an app run in one tab and survive a reload, with two workarounds (statewalker/cellb.dev#646, statewalker/cellb.dev#647). Connectors as in Node; PDF export needs an outside browser | The same passes, camelAI and CamelRun together, with workarounds for four CellB gaps (statewalker/cellb.dev#652 to #655). Deploy not run |

- The Cloudflare OS runs used the same commit as this note, CellB 0.30.0 and a scripted model, offline. Not run: a real
  model provider, the other 19 connectors, several users, load, and a workerd server without Wrangler. Details:
  `subjects/runtimes/research/cloudflare-os-in-a-tab.md` (#1053).
- The camelAI runs used the same commit as this note, with CamelRun, a scripted model and the local sign-in bypass. On every
  host, CamelRun's fixed address had to be replaced in camelAI's build. **Building, publishing and serving apps, its main
  purpose, was not shown on any host.** Not run either: notebooks, automations, a real sign-in. Details:
  `subjects/runtimes/research/camelai-on-cellb.md` (#1055).
- **(inference)** Cloudflare OS is the easier one to host on CellB: no containers, fewer services, a static frontend.
  On CellB, camelAI gives its workspace and chat, but not its app publishing, which needs containers and a dispatcher.

## What it means for the platform

**(inference)** throughout. The platform already has its own shell, access rules, files and agent engine
(statewalker-ai), and overlaps with both products there. Neither replaces it.

| Worth borrowing | From | Where it would help |
|---|---|---|
| Queued writes with simulated results, approved later in bulk | Cloudflare OS | `system.agents`: today a call that needs approval ends the turn as `waiting` (ADR `2026-12-19-platform-ai-on-statewalker-ai`) |
| Access by introduction: one resource, to one agent | Cloudflare OS | The rules for agents and outside tokens |
| Checking a viewer's own rights to what a shared view has read | Cloudflare OS | Shared resource views over outside data |
| Blueprints: share the code, not the data, and offer updates as a merge | Cloudflare OS | Fragments and applications in the store |
| App templates with written guidance for the agent | camelAI | Agents that write fragments |
| Chat channels that start agent turns | camelAI | An integration fragment for Slack, Discord or Telegram |
| Versioned one-machine install with health checks, backup and rollback | camelAI | SandClaw's on-premise package |

Cloudflare OS is the closer relative: gadget, gatekeeper and blueprint sit near our fragment instance, integration
fragment and store entry. It is the better source of design ideas. camelAI is the better reference for what users expect
from an app builder. Turning either into a fragment is #1049.

## Sources

- Cloudflare OS: `README.md`, `AGENTS.md`, `docs/{sharing,observers,blueprints,public-server,unified-fetch}.md`,
  `packages/workshop-backend/{cloudflare.config.ts,src/agent.ts,src/ai-models.ts,src/overseer.ts}`,
  `packages/workshop-shared/src/api.ts`, the gatekeepers' READMEs;
  [cloudflare-os-starter](https://github.com/cloudflare/cloudflare-os-starter);
  [announcement](https://blog.cloudflare.com/cloudflare-os/) and
  [managed offer](https://blog.cloudflare.com/managed-cloudflare-os/).
- camelAI: `README.md`, `AGENTS.md`, `SELF_HOSTING.md`, `infra/selfhost/README.md`, `SECURITY_REVIEW.md`,
  `wrangler.jsonc`, `src/lib/{integration-registry,billing-plans,org-roles}.ts`,
  `workers/main/src/{connections-runtime,app-viewer-access,confirmed-destructive-action}.ts`,
  `workers/dispatcher/src/dynamic/outbound-gate.ts`; [camelai.com](https://camelai.com).
