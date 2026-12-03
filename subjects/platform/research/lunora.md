# Can Lunora apps run on cellb, and can our fragments run inside Lunora (or the reverse)?

Research for `statewalker/statewalker-root#281`. Sources read on 2026-12-03. Statements marked
**(inference)** are this note's own reasoning, not a source's claim.

- **Lunora:** the shallow clone `repos/lunora` (anolilab/lunora) at commit `3742718` (2026-12-02),
  cited as `L/<path>#L<n>`, where `L` is
  `https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/`. npm
  metadata was read with `npm view`. The GitHub API for anolilab/lunora was not used, so issue and
  commit activity is unknown beyond what npm and the clone show.
- **Ours:** `repos/statewalker-platform` at `3dfae74` (2026-12-03) and `repos/cellb.dev` at
  `b595990` (2026-12-03), cited by path on `main`
  (`https://github.com/statewalker/<repo>/blob/main/<path>`); the platform ADRs in
  [`../adr/`](../adr/); the text of #279 and #281 (read-only).
- The ticket asks for `docs/research/lunora.md`; the note is placed by subject instead
  (`subjects/platform/research/`).

## Question

How could application platforms like Lunora be used with cellb, and can our fragments (#215: each a
wrangler project anchored on a fragment Durable Object, with its UI, commands and server half) work
inside them?

1. What is Lunora: app model, runtime targets, extension APIs, storage, auth, license, maturity?
2. Can Lunora or its apps run on cellb (Node, browser) or celld? What is missing?
3. Can a fragment be packaged as a Lunora app or plugin: an edge adapter, or a change to the
   fragment contract?
4. The reverse: can a Lunora app run as a fragment in our workbench?
5. What does Lunora mean for #279 (the platform on any Workers / DO runtime)?
6. Recommendation and follow-ups.

## Short answer

- **Lunora is a backend framework, not an application platform.** It is "Convex-style DX" on the
  developer's own Cloudflare account: typed queries, mutations and actions, compiled with the app's
  schema into **one Worker** whose state lives in a `ShardDO` Durable Object. Add-ons are npm
  packages, build-time "components" and copy-in "registry items". It has no runtime install, no
  manifest a host reads, no consent, and no UI contribution model. Apache-2.0, alpha, published
  continuously since June 2026, one maintainer.
- **The "celld" in `@lunora/platform-celld` is denoland/celld, the same celld that cellb follows.**
  It does not import anything from statewalker: it reuses Lunora's own Cloudflare adapters under a
  celld capability matrix, rated against celld v0.6.1. cellb is not mentioned anywhere in Lunora,
  and Lunora nowhere in our repositories.
- **Lunora apps on cellb: probably yes, untested.** A Lunora app built for `target: "celld"` is a
  plain wrangler project using only bindings that cellb implements (DO SQL, alarms, hibernatable
  WebSockets with tags, D1, KV, R2, Queues, Workflows, cron, Worker Loader). Lunora's own Node host
  (`better-sqlite3`, `ws`) is irrelevant to cellb. What is missing is a run: nobody has loaded a
  Lunora worker in cellb. Lunora's browser-hosted backend is "demand-gated"; cellb in a browser
  would give it one for free (inference).
- **Our fragments in Lunora: not worth it.** Five of the seven fragment concepts have no Lunora
  equivalent at runtime. Putting a fragment in Lunora means rewriting its server half as Lunora
  procedures and dropping its client half: a rewrite, not an adapter or a contract change.
- **A Lunora app as a fragment: an edge adapter, no contract change.** A generated `fragment.jsonc`,
  a small `FRAGMENT` Durable Object that hands requests to Lunora's Worker handler, and a client
  view that uses `@lunora/react` with the base URL `/fragments/{id}`. Lunora's client keeps a path
  prefix in its base URL, and cellb's fragment host strips the prefix before the DO sees it.
- **For #279, Lunora is a source of ideas, not another host.** Its capability matrix (native /
  emulated / unsupported per host, undeclared counts as refused, gated at build time) and its host
  conformance suite are what #279's inventory and test matrix need. It does not change #279's scope.
- **Recommendation:** do not adopt Lunora; do not package fragments for it. Run one cheap
  prototype in the reverse direction (a Lunora example app on cellb, then as a fragment), mainly as
  a third-party compatibility workload for cellb. Borrow the capability-matrix shape for #279.

---

## 1. What Lunora is

### 1.1 Product and app model

- **What it says it is:** "Type-safe, real-time backend on your own Cloudflare account. Vite-first"
  ([L/README.md#L5](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L5)). "Lunora gives you Convex-style DX on infrastructure you
  control … In production, Lunora deploys them as Cloudflare Workers: Durable Objects hold
  real-time state, D1 handles SQL, R2 stores blobs, and Queues run jobs"
  ([L/README.md#L38](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L38)).
- **An app** is a Vite (or Rspack, or standalone) project with a `lunora/` folder: `schema.ts`
  (tables), function files (`query`, `mutation`, `action` builders with validators) and generated
  `_generated/` code; the frontend is the project's own SPA using framework hooks
  ([L/README.md#L55-L104](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L55-L104)). `lunora init` scaffolds it from templates
  (Next, Nuxt, SvelteKit, Astro, TanStack Start, …) ([L/README.md#L106](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L106)).
- **Packaging and running:** the server half is one standard `wrangler.jsonc` Worker. The todo
  example binds two DO classes, `ShardDO` and `AdminRevocationDO`, with SQLite migrations
  ([L/examples/todo-app/wrangler.jsonc#L7-L15](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/examples/todo-app/wrangler.jsonc#L7-L15)); its
  entry hands the `SHARD` binding to `createWorker` from `lunorash/runtime`
  ([L/examples/todo-app/src/server/index.ts#L12-L33](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/examples/todo-app/src/server/index.ts#L12-L33)).
  The Worker parses RPC, does auth and routing, and upgrades WebSockets to `ShardDO` via
  `idFromName(key)` ([L/README.md#L182-L200](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L182-L200)). `lunora dev` runs it on
  workerd through `@cloudflare/vite-plugin` ([L/README.md#L40](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L40)); `lunora deploy`
  ships it to the user's Cloudflare account. There is no install step into a running host.
- **One DO by default, sharding opt-in:** "Every app starts on a single Durable Object. When one
  tenant needs its own, add `.shardBy(key)`" ([L/README.md#L116](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L116)).
- **Wire protocol:** one Worker origin; `POST /_lunora/rpc`, `POST /_lunora/rpc-batch`,
  `GET /_lunora/ws` for live subscriptions ([L/protocol/README.md#L26-L32](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/protocol/README.md#L26-L32);
  the paths are constants in [L/packages/runtime/src/create-worker.ts#L2094-L2096](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/runtime/src/create-worker.ts#L2094-L2096)).
  Codegen also writes an OpenAPI document of the procedures, with paths such as
  `/_lunora/rpc#todos:add` ([L/examples/todo-app/lunora/_generated/openapi.json](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/examples/todo-app/lunora/_generated/openapi.json)).

### 1.2 Runtime targets

| Target | Status (Lunora's own words) | Source |
|---|---|---|
| Cloudflare Workers and DOs | Production | [L/README.md#L130-L134](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L130-L134) |
| Node (`@lunora/platform-node`) | "Dev and test … Not a production target"; a "spike" over `better-sqlite3` and `ws` | [L/packages/platform-node/README.md#L3](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-node/README.md#L3), [L/packages/platform-node/package.json#L73-L75](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-node/package.json#L73-L75) |
| celld (`@lunora/platform-celld`) | Experimental, self-hosting | [L/README.md#L134](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L134) |
| Browser / device (in-process engine) | "demand-gated — phase 1 DONE; phases 2–4 wait for a real user need"; today a Node-only test helper | [L/plans/453-embedded-runtime.md#L4-L13](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/plans/453-embedded-runtime.md#L4-L13), [L/ROADMAP.md#L93-L95](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/ROADMAP.md#L93-L95) |

**The platform abstraction.** The reactive engine (`@lunora/shard-engine`) talks to host contracts
in `@lunora/platform`, not to Cloudflare ([L/README.md#L126](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L126)): `ShardHost`,
`SocketHost`, `ShardDirectory`, `SchedulerHost` and a `PlatformCapabilities` matrix
([L/packages/platform/README.md#L7-L15](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/README.md#L7-L15)). The matrix rates each
feature `native`, `emulated` or `unsupported` per host, and codegen is "the only gating consumer":
an unsupported feature, or one missing from the matrix ("the fail-closed arm"), is a build
diagnostic ([L/packages/platform/src/capabilities/types.ts#L8-L14](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/src/capabilities/types.ts#L8-L14)).
A conformance suite (`@lunora/platform/conformance`) runs against each host
([L/packages/platform-node/README.md#L15](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-node/README.md#L15)).
`ShardHost` makes "at most one LIVE instance per shard key" a host requirement
([L/packages/platform/src/shard-host.ts#L122-L133](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/src/shard-host.ts#L122-L133)).

### 1.3 The `celld` in `platform-celld` (key finding)

- It is **denoland/celld**: "A [celld](https://github.com/denoland/celld) implementation of the
  `@lunora/platform` host contracts. celld is a self-hosted, distributed Durable Objects daemon"
  ([L/packages/platform-celld/README.md#L3](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L3); also the
  source comment [L/packages/platform-celld/src/celld-platform.ts#L4-L11](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/src/celld-platform.ts#L4-L11)).
  cellb's README names the same project as the one it follows
  ([cellb.dev/README.md](https://github.com/statewalker/cellb.dev/blob/main/README.md), "What cellb
  does, next to celld").
- **What it imports:** only `@lunora/platform` `^1.0.0-alpha.81` and `@lunora/platform-cloudflare`
  `^1.0.0-alpha.125`; the package itself is `1.0.0-alpha.44`
  ([L/packages/platform-celld/package.json#L3](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/package.json#L3),
  [#L57-L60](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/package.json#L57-L60)). No `@statewalker/*` package, and no
  celld library: celld is a binary on `PATH` that runs the Wrangler bundle
  ([L/packages/platform-celld/README.md#L39](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L39)).
- **How:** "Because celld implements the Workers/Durable Object API itself … this package does not
  reimplement the adapters. It recomposes `@lunora/platform-cloudflare`'s adapters under celld's
  honest capability matrix" ([L/packages/platform-celld/README.md#L5](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L5)).
  The code is two functions that return the Cloudflare composition with `CELLD_CAPABILITIES` and
  without the secret-value host
  ([L/packages/platform-celld/src/celld-platform.ts#L23-L36](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/src/celld-platform.ts#L23-L36)).
- **Version and checks:** ratings track celld v0.6.1; `native` covers sharded state, local SQL,
  alarms, D1, KV, R2, Queues, Workflows, cron, WebSocket hibernation and Containers; Workers AI,
  Vectorize, Secrets Store and others are unsupported and refused by codegen
  ([L/packages/platform-celld/README.md#L16-L24](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L16-L24)).
  `test:celld` runs the platform and engine TCK inside a live celld cell: 75 tests pass, 8 skip,
  plus a two-node fleet with takeover
  ([L/packages/platform-celld/README.md#L79-L83](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L79-L83)).
- **Secrets on celld:** "celld has no secret store"; `vars` are written in plaintext into the fleet
  bucket, and `ctx.secrets` is refused for this target
  ([L/packages/platform-celld/README.md#L45-L47](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L45-L47)).
- **Neither side knows the other:** a search of the Lunora clone finds no "cellb", and a search of
  statewalker-platform and cellb.dev finds no "lunora".

### 1.4 Extension APIs

None is a runtime plug-in system; all are composed at build time into one Worker.

- **Add-on packages:** auth, mail, storage, scheduling, queues, workflows, agents, payments, flags,
  … "ship as `@lunora/*` packages or as items you copy in with `lunora registry add`"
  ([L/README.md#L118](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L118)).
- **Components:** "a backend feature shipped as an npm package: its own tables, its own functions,
  and (optionally) something it adds to `ctx`", installed with one `.extend(...)` call and a
  re-export; tables are prefixed so they cannot collide
  ([L/apps/docs/src/content/docs/concepts/components.mdx#L6-L55](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/components.mdx#L6-L55)).
- **Registry items:** a `registry.json` with `files`, `deps`, `requires`, `bindings` (edits to
  `wrangler.jsonc`), `envVars` (with `secret: true`) and `entrypointReexports`; `lunora registry add`
  writes them into the project, with `--dry-run` and `--diff`
  ([L/apps/docs/src/content/docs/concepts/registry-items.mdx#L10-L68](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/registry-items.mdx#L10-L68)).
- **Modules:** metadata only: "They change no `api.*` path and nothing at runtime, and the whole app
  still deploys as one Worker" ([L/apps/docs/src/content/docs/concepts/modules.mdx#L11-L28](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/modules.mdx#L11-L28)).
- **Agent tooling:** a Claude Code / Codex plugin with skills and a `lunora verify` hook
  ([L/plugins/lunora/README.md](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/plugins/lunora/README.md)); `@lunora/mcp` exposes a deployed app's
  functions and tables to MCP clients, read-only by default, writes only with
  `LUNORA_MCP_ALLOW_WRITES` ([L/apps/docs/src/content/docs/concepts/ai-tooling.mdx#L189-L211](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/ai-tooling.mdx#L189-L211)).
- **REST:** default-closed, per procedure, `.expose({ rest: true })`, described by the generated
  OpenAPI 3.1 document ([L/apps/docs/src/content/docs/concepts/rest-api.mdx#L3-L14](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/rest-api.mdx#L3-L14), [#L267](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/rest-api.mdx#L267)).
- **UI:** framework adapters (React, Vue, Solid, Svelte, Angular, React Native) and generated
  non-JS SDKs ([L/README.md#L124](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L124)). Studio, the admin console, "ships as a React
  component library … or compose individual panels behind a `<LunoraProvider>`"
  ([L/packages/studio/README.md#L37](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/studio/README.md#L37)). No shell, views or menus
  for third-party code.

### 1.5 Storage, auth, secrets

- **Storage:** per-DO SQLite is the primary state, reached only through typed procedures; no
  ad-hoc SQL across datasets ([L/apps/docs/src/content/docs/non-goals.mdx#L16-L28](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/non-goals.mdx#L16-L28));
  `.global()` tables in D1; R2, KV, Queues as bindings
  ([L/README.md#L114](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L114)). Cross-shard writes are not atomic
  ([L/apps/docs/src/content/docs/non-goals.mdx#L58-L83](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/non-goals.mdx#L58-L83)).
- **Auth:** `@lunora/auth` wraps better-auth (passkeys, magic links, OTP, 2FA, OAuth)
  ([L/README.md#L120](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L120)); row-level security in procedures. It is a multi-user
  SaaS backend model.
- **Secrets:** `vars` in `wrangler.jsonc` and `wrangler secret put` secrets, both read from `env`
  ([L/apps/docs/src/content/docs/concepts/environment-variables.mdx#L18-L24](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/environment-variables.mdx#L18-L24)).
  A separate `SecretValueHost` holds one human-supplied value for one claimant (agents), with no
  `get` or `list` ([L/packages/platform/src/secret-value-host.ts#L1-L36](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/src/secret-value-host.ts#L1-L36)).

### 1.6 License, maturity, activity

- **License:** Apache-2.0 for the framework; the hosted Lunora Cloud in `apps/cloud/` is
  FSL-1.1-Apache-2.0 ([L/NOTICE](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/NOTICE), [L/README.md#L359-L361](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L359-L361)).
  Apache-2.0 can be used from MIT projects if its NOTICE is kept (inference).
- **Maturity:** "Lunora is in alpha, and the APIs will break … Just don't build a production system
  on it yet" ([L/README.md#L341-L345](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L341-L345)). `platform-celld` and `platform-node`
  are on the experimental tier with no SemVer promise
  ([L/packages/platform-celld/README.md#L89-L91](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L89-L91)).
- **Activity (npm):** `lunorash` created 2026-06-19, `1.0.0-alpha.483` the latest, last published
  2026-12-01; `@lunora/platform-celld` created 2026-09-29, `alpha.44`, last published 2026-11-22.
  The HEAD commit references pull request #1812 (inference: well over a thousand issues and pull
  requests in six months). One maintainer, with commercial support through Anolilab
  ([L/README.md#L355](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L355)). Contributor count and issue activity: **unknown** (shallow
  clone, no GitHub API); `git log` on a full clone or the repository's insights page would settle it.

### 1.7 Comparison

Lunora's own table compares it with Convex, Firebase and plain Cloudflare: Convex is managed SaaS
with more built in; Lunora runs on the user's account and scales past one DO with `.shardBy()`
([L/README.md#L153-L163](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L153-L163)). No other platform was read for this note. The
platforms the ticket names for comparison, Orange (#277) and the comparison site (#278), are
researched in their own tickets.

| | Lunora | Our fragment platform |
|---|---|---|
| Unit | one app = one Worker, composed at build time | fragment = manifest + optional server (wrangler), client, agent halves |
| Install | `lunora deploy` by the developer | installed by the user while the host runs, with consent |
| Users | many users per deployment, auth + RLS | one principal per device; Biscuit grants for agents and peers |
| UI | the app's own SPA | contributions to one shared workbench (views, commands, menus) |
| Hosts | Cloudflare (prod), Node (dev), celld (experimental) | cellb browser, cellb Node, wrangler; Cloudflare and celld planned |

## 2. Lunora on cellb or celld

**celld:** supported by Lunora itself, experimental (§1.3).

**cellb:** never tried. What the sources show:

- **What a Lunora celld build needs.** A wrangler project (the CLI writes a projection,
  `.celld.wrangler.json`, without the Cloudflare-only keys
  ([L/packages/platform-celld/README.md#L38](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L38))) using
  `state.storage.sql`, alarms, hibernatable WebSockets with `getTags`, `blockConcurrencyWhile`,
  `idFromName` and RPC stubs ([L/packages/platform-celld/README.md#L5](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L5)),
  plus D1, KV, R2, Queues, Workflows, cron, Worker Loader and service bindings when the app uses
  them ([L/packages/platform/src/capabilities/celld.ts#L36-L214](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/src/capabilities/celld.ts#L36-L214)).
  The todo example needs only two SQLite DO classes and `nodejs_compat`
  ([L/examples/todo-app/wrangler.jsonc#L5-L15](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/examples/todo-app/wrangler.jsonc#L5-L15)).
- **What cellb provides.** Workers, DOs, KV, Queues, D1, R2, Workflows, cron, assets, Worker Loader
  and hibernatable WebSockets, in Node and in browsers, with celld's storage format
  ([cellb.dev/README.md](https://github.com/statewalker/cellb.dev/blob/main/README.md), feature
  table); `getTags` ([cellb.dev/packages/cellb/src/core/state.ts](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/src/core/state.ts), line 106);
  `nodejs_compat` in browsers and `sqlite-vec` for the `sqlite_vec` flag
  ([cellb.dev/packages/cellb/README.md](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/README.md), "Dependencies, and why").
  On Node, `loadProject` takes a folder with `wrangler.json(c)` and bundles `main` with esbuild; a
  browser loads a folder written by `cellb build` (same README, "One project loader").
- **What cellb lacks or does differently** ([cellb.dev/packages/cellb/docs/gaps.md](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/docs/gaps.md)):
  containers (Lunora rates them native on celld); `script_name` DO bindings; service bindings to
  other scripts outside a fragment host; `renamed_classes`. A Lunora app that uses containers or
  `ctx.services` would not run on a single cellb project.
- **Where cellb may do better than celld for Lunora (inference):** cellb has a Workers AI binding to
  an OpenAI-compatible endpoint, which Lunora's celld matrix lacks (`agents` unsupported because "a
  generated agent's loop has no model to call",
  [L/packages/platform/src/capabilities/celld.ts#L38-L41](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/src/capabilities/celld.ts#L38-L41));
  and cellb passes workerd's hibernation test that celld fails (gaps.md).
- **Browser:** Lunora's own browser runtime is not shipped (§1.2). Its Node host uses
  `better-sqlite3` and `ws`, which do not run in a browser, but cellb does not need it: cellb runs
  the Workers build. A Lunora backend in a browser tab would come from cellb, not from Lunora
  (inference).

**Missing, so unknown:** whether the Lunora runtime bundle loads in cellb at all (Vite virtual
entries, `nodejs_compat` modules it imports, `AsyncLocalStorage` in browsers); whether D1 on cellb
(Miniflare's simulator) passes Lunora's D1 calls (sessions, bookmarks, fts5); whether Lunora's
platform TCK passes on cellb. One run settles all three: build `examples/todo-app` for
`target: "celld"`, load it in cellb on Node and in Chromium, and run the TCK worker that
`test:celld` uses ([L/packages/platform-celld/README.md#L79](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L79)).

## 3. Our fragments in Lunora

The fragment side, with `notes` as the example: manifest
([statewalker-platform/apps/notes/fragments/notes/fragment.jsonc](https://github.com/statewalker/statewalker-platform/blob/main/apps/notes/fragments/notes/fragment.jsonc)),
client aspect with a view, commands as OpenAPI operations, menus, settings, l10n
([…/notes/fragment.client.jsonc](https://github.com/statewalker/statewalker-platform/blob/main/apps/notes/fragments/notes/fragment.client.jsonc)),
server half with one `FRAGMENT` DO
([…/notes/wrangler.jsonc](https://github.com/statewalker/statewalker-platform/blob/main/apps/notes/fragments/notes/wrangler.jsonc),
[…/notes/server/index.js](https://github.com/statewalker/statewalker-platform/blob/main/apps/notes/fragments/notes/server/index.js)).

| Fragment concept | Fragment side | Lunora equivalent | Verdict |
|---|---|---|---|
| Manifest | `fragment.jsonc` (id, version, `engines.platform`, bindings, aspects) and `fragment.<aspect>.jsonc` with extension points and extensions ([ADR](../adr/2026-11-18-fragment-manifest-and-extension-points.md)); validated by `kernel.core` | None read by a runtime. Closest: a registry item's `registry.json` (`requires`, `bindings`, `envVars`), applied to source at build time ([registry-items.mdx#L56-L68](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/registry-items.mdx#L56-L68)); a component's `defineComponent` in code ([components.mdx#L49-L55](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/components.mdx#L49-L55)) | **No equivalent** (registry items are a build-time analogue) |
| Consent | `system.fragments` inspects an archive and shows a `ConsentSummary` (bindings, requires, secrets, exposures) before every install ([system.fragments/README.md#L33](https://github.com/statewalker/statewalker-platform/blob/main/fragments/system.fragments/README.md)) | None: the developer adds code; `registry add --dry-run / --diff` is a developer preview ([registry-items.mdx#L24-L28](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/registry-items.mdx#L24-L28)) | **No equivalent** |
| Secrets (#265) | Declared on `system.profile`'s `secrets` point; vault in the profile; the host gives the server half its own values as `vars` ([system.profile/README.md](https://github.com/statewalker/statewalker-platform/blob/main/fragments/system.profile/README.md), "Fragments' secrets"; [apps/notes/src/fragment-servers.ts](https://github.com/statewalker/statewalker-platform/blob/main/apps/notes/src/fragment-servers.ts), lines 196–202) | `vars` and Wrangler secrets, read from `env` ([environment-variables.mdx#L18-L24](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/environment-variables.mdx#L18-L24)); registry `envVars` with `secret: true`; none on celld ([platform-celld README#L45](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L45)) | **Direct at the binding** (both read `env`); declaring them needs an **adapter** (generate `secrets` extensions from a list) |
| Commands | OpenAPI operations on the `commands` point, opt-in `agent` / `http` / `mcp` exposures, one catalogue at `.well-known/openapi.json` ([ADR](../adr/2026-11-21-commands-exposures-and-agents.md)) | Procedures (query / mutation / action) with validators; generated OpenAPI 3.1; REST opt-in per procedure (`.expose({ rest: true })`); MCP read-only by default ([rest-api.mdx#L3-L14](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/rest-api.mdx#L3-L14), [ai-tooling.mdx#L209-L211](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/apps/docs/src/content/docs/concepts/ai-tooling.mdx#L209-L211)) | **Adapter**: the models are close (OpenAPI, default-closed exposures); a generator could turn Lunora's `openapi.json` into command extensions that call `/_lunora/rpc` |
| Views (shell) | `views`, `menus`, `keybindings`, `statusbar`, `activitybar`, `settings`, `l10n` points; client module loaded lazily into the workbench | None. The app owns its whole SPA; Studio panels are React components for Lunora's own admin ([studio README#L37](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/studio/README.md#L37)) | **No equivalent** |
| Fragment DO | One DO at `idFromName(<fragment-id>)`, the entry point and lifecycle anchor ([ADR](../adr/2026-11-21-fragment-host-and-routing.md), decision 2) | `ShardDO` at `idFromName(shard key)`, one per app by default ([README#L116](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L116)); but the entry point is the Worker's `fetch` (`createWorker`), not a DO ([todo-app/src/server/index.ts#L27-L33](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/examples/todo-app/src/server/index.ts#L27-L33)) | **Adapter** in the reverse direction (§4); for fragment → Lunora, the notes DO would have to become Lunora procedures: **no equivalent** |
| Routes `/fragments/{id}/` | The host strips the prefix and sends `/<path>` to the fragment DO ([ADR](../adr/2026-11-21-fragment-host-and-routing.md), decision 3; [cellb README](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/README.md), "the fragment host") | Fixed absolute paths `/_lunora/*`, auth at `/api/auth` ([create-worker.ts#L2094-L2096](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/runtime/src/create-worker.ts#L2094-L2096), [#L2326](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/runtime/src/create-worker.ts#L2326)); the client joins its paths onto any base URL, prefix included ([client-urls.ts#L16-L20](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/client/src/client-urls.ts#L16-L20)) | **Direct** for a Lunora app behind our router (prefix stripped by the host, kept by the client); fragments inside Lunora: n/a |

**Conclusion.** Packaging a fragment as a Lunora app or plugin needs neither an edge adapter nor a
fragment-contract change; it needs a rewrite. Lunora has no runtime that loads foreign units, no
client contribution model and no install flow, so a fragment would lose its manifest, consent,
views and lifecycle, and its server half would be re-expressed as Lunora procedures inside someone
else's Worker. That is not worth doing.

## 4. The reverse: a Lunora app as a fragment

This looks feasible with an **edge adapter** and no change to the fragment contract (inference from
the sources; untested):

1. **Server half.** A Lunora app is already a wrangler project. cellb's fragment host loads a source
   folder and sends `/fragments/{id}/{path}` to the DO bound as `FRAGMENT` (or the only DO binding,
   or `{ entry }`) at `idFromName(id)`, with the path `/{path}`; it refuses built folders
   ([cellb README](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/README.md),
   "Many projects side by side";
   [fragment-host.ts](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/src/project/fragment-host.ts), lines 266–293).
   A Lunora app has two DO bindings and its entry is the Worker, so the adapter adds one small
   `FRAGMENT` DO class to the app whose `fetch` runs Lunora's `createWorker(...).fetch(request, env,
   ctx)`. Pointing `{ entry }` at `SHARD` would skip Lunora's RPC parsing and auth, so it would not
   work.
2. **Manifest.** A generated `fragment.jsonc` (id, version, `aspects.server` and `aspects.client`)
   and Worker `name` derived from the id, as the kernel checks.
3. **Client half.** A view whose module renders the app's React tree with `@lunora/react` and a
   `LunoraClient` whose `url` is `/fragments/{id}`: the client keeps the prefix
   (`/fragments/{id}/_lunora/rpc`, `/fragments/{id}/_lunora/ws`). Studio panels could be a second
   view.
4. **Commands (optional).** Command extensions generated from `_generated/openapi.json`, each
   calling `/_lunora/rpc` with the procedure path.
5. **Secrets.** Declared on the `secrets` point; the host's `vars` reach Lunora's `env` unchanged.

**Risks to check in the prototype:**

- every request, WebSocket upgrades included, passes through one wrapper DO before reaching
  `ShardDO`; whether cellb passes a WebSocket response from a stub `fetch` back through another DO
  is unknown;
- Lunora's auth assumes users and cookies on an origin (`/api/auth`, better-auth), while our
  platform has one principal per device; a demo should run without auth (the todo example does,
  [todo-app/src/server/index.ts#L21-L24](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/examples/todo-app/src/server/index.ts#L21-L24));
- Lunora's app ships React and its own copies of shared modules, unlike fragments that use the
  shell's import map (inference);
- alpha churn: Lunora releases several times a day ([L/README.md#L343](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/README.md#L343)).

If the wrapper DO proves unworkable, the fallback is a cellb change: let the fragment host send a
fragment's requests to its Worker `fetch` instead of a DO. That would amend decision 2 of
[fragment-host-and-routing](../adr/2026-11-21-fragment-host-and-routing.md) (the fragment DO as the
lifecycle anchor), so it needs a decision, not just code.

## 5. Fit with the portability goal (#279)

#279 asks for an inventory of which platform features use which runtime capability, a portability
rule (common subset or a port with one adapter per runtime), and an end-to-end test matrix on
Cloudflare or wrangler, celld, and cellb on Node and in a browser.

- **Lunora is not a host to check against.** It is a framework compiled into a Worker; it does not
  run our fragments. Its hosts (Cloudflare, Node, celld) are already on #279's list or not relevant.
- **It is a worked example of what #279 asks for (source of ideas):**
  - a per-host capability matrix with three levels and fail-closed handling of undeclared features
    ([types.ts#L8-L14](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/src/capabilities/types.ts#L8-L14)), maintained by the
    person adding a feature, which fits #279's inventory and our `/.well-known/host.json`
    ([ADR route-table-and-discovery](../adr/2026-11-21-route-table-and-discovery.md), decision 3);
  - small host contracts the engine depends on instead of a provider
    ([L/packages/platform/README.md#L7-L15](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/README.md#L7-L15)), which is #279's
    portability rule;
  - one conformance suite run inside each host, including a live celld fleet
    ([platform-celld README#L79-L83](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform-celld/README.md#L79-L83)), which is #279's
    test matrix;
  - the "at most one live instance per key" requirement written into the host contract
    ([shard-host.ts#L122-L133](https://github.com/anolilab/lunora/blob/3742718c7643fb88478df21c6caf2ee02bc67c9e/packages/platform/src/shard-host.ts#L122-L133)), which our route
    table's one-home rule also relies on.
- **It also shows that celld on its own lacks a secret store** (§1.3), which matters for our
  vault-to-`vars` path when a fragment's home is celld (inference).
- **Scope:** this does not change #279's scope. It suggests a format for its inventory (the
  three-level matrix) and adds, optionally, a Lunora app as an extra cellb workload.

## 6. Recommendation

**Do not adopt Lunora, and do not package fragments for it.** Lunora solves a different problem
(a multi-user SaaS backend on one Cloudflare account, built by a developer) from ours (user-installed
fragments in a local-first workbench). Five of seven fragment concepts have no Lunora equivalent,
and it is alpha with daily breaking releases.

**Worth doing, cheaply:**

1. Use a Lunora example app as a **third-party workload for cellb**: it exercises SQLite DOs,
   hibernatable WebSockets, alarms and D1 in ways our own fragments do not, and Lunora ships a host
   TCK that already runs on celld.
2. Only if (1) passes, the **prototype the ticket asks for**, in the feasible direction: a Lunora
   app as a fragment in the notes workbench (§4).
3. Borrow the **capability-matrix shape** for #279's inventory.

### Proposed follow-ups

1. **cellb.dev: Run a Lunora app and Lunora's host TCK on cellb.**
   - Build `examples/todo-app` from `lunorash@alpha` with `target: "celld"`.
   - On cellb Node (`loadProject`) and in Chromium (`cellb build`): `todos:add` and `todos:list`
     answer over `POST /_lunora/rpc`; a second client subscribed on `/_lunora/ws` receives the new
     list after a mutation; data survives a runtime restart.
   - Run the TCK worker that Lunora's `test:celld` uses; record passes, skips and failures.
   - `project.unsupported` and each failure are listed in the issue; each cellb bug is filed in
     cellb.dev.
2. **statewalker-platform (prototype for statewalker-root#281): A Lunora app as a fragment in
   apps/notes.** Depends on 1.
   - A fragment folder with a generated `fragment.jsonc` and the Lunora app's `wrangler.jsonc`
     plus a `FRAGMENT` wrapper DO that calls `createWorker(...).fetch`.
   - It installs through `system.fragments` (consent shown) and runs on cellb Node and in the
     browser.
   - Its view renders the todo list with `@lunora/react` against `/fragments/{id}`; adding a todo
     in one tab updates a second tab live.
   - One procedure appears as a command generated from `_generated/openapi.json` and can be run
     from the command palette.
   - Disabling the fragment answers 503 without waking a DO; removing it keeps its data, and
     "remove with data" deletes it.
   - The issue records each place the fragment contract or cellb had to change; if none, it says so.
3. **statewalker-root#279 (comment, not a new issue):** propose the three-level capability matrix
   (native / emulated / unsupported, undeclared counts as unsupported) as the format of the
   inventory and of `/.well-known/host.json`, with a link to this note.
4. **cellb.dev, only if 2 shows the wrapper DO cannot carry WebSockets: let the fragment host route
   a fragment to its Worker `fetch`.** It needs a decision first, since it amends decision 2 of
   [fragment-host-and-routing](../adr/2026-11-21-fragment-host-and-routing.md); file the decision
   ticket on statewalker-root.
