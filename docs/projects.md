# Projects

Inventory of the managed projects as of 2026-11-14 (shallow clones of every `main`). "Libraries"
are published `@statewalker/*` packages; "private" counts apps, examples, prototypes and test kits.
Regenerate the numbers when they drift; the layer order is the part that matters.

## Dependency layers

Computed from the `dependencies` and `peerDependencies` of published packages. Private packages
can reach sideways: cellb.dev's `packages/notebooks` and `apps/sandbox` depend on
statewalker-knowledge, and `apps/sandbox` also on webrun-vcs, so cellb.dev must be released after
both.

```
L0  statewalker-shared · statewalker-db · webrun-wire · webrun-capabilities
L1  webrun-files (→db) · statewalker-search (→db) · webrun-views (→shared)
L2  webrun-sites · webrun-sync · httpeers             (→files, wire)
L3  webrun-vcs (→sync, httpeers) · statewalker-knowledge · cellb.dev (its private packages →knowledge, vcs)
    · statewalker-ai (→files, sites, wire; webrun-biscuit from httpeers)
L4  statewalker-platform (→shared, files, sites, vcs)
    · statewalker-fsm (fsm-process.core →shared, files, wire, vcs)
L5  (none since statewalker-ai's reset)
L6  statewalker-shell-react (→ai, platform)
L7  sandclaw (→shell-react, search, kernel)
──  apps: statewalker-sandbox · statewalker-shell-theia · statewalker-sites · webrun-devtools (published)
```

The project table: each project's layer and what it holds. The "What it holds" column is
`repos.json`'s description, word for word (`tools/check-docs.mjs` compares them), and
`tools/health-dispatch.mjs` takes the layers from it.

| Layer | Project | What it holds |
|---|---|---|
| L0 | statewalker-shared | Foundation: adapters, baseclass, commands, ids, logger, registry, slots |
| L0 | statewalker-db | Database drivers: db-api, DuckDB, PGlite, SQLite (browser, node, DO) |
| L0 | webrun-wire | Request/Response and RPC over byte channels (streams, msgpack, WebRTC, libp2p, ws) |
| L0 | webrun-capabilities | Capabilities and confinement: Biscuit tokens and Datalog (webrun-biscuit); light containers next |
| L1 | webrun-files | FilesApi: node, browser, mem, S3, SQLite, HTTP, RPC, composite |
| L1 | webrun-views | View objects served as A2UI surfaces (the statewalker A2UI profile), and their React renderer |
| L1 | statewalker-search | Indexers: full-text, vector, ngram, chunker, DuckDB/PGlite/SQLite backends |
| L2 | webrun-sites | Incremental build engine, module resolution and serving, site builder |
| L2 | webrun-sync | Content store, transfer, merge, files sync |
| L2 | httpeers | P2P HTTP mesh libraries + deployables (relay, hub, sites, session shell) |
| L3 | webrun-vcs | Git-compatible VCS in TypeScript; examples, demos, benchmarks |
| L3 | statewalker-knowledge | Observable notebooks on a FilesApi, built to static sites |
| L3 | cellb.dev | cellb: isomorphic Durable Objects runtime; platform packages, examples, site (after statewalker-knowledge) |
| L3 | statewalker-ai | The AI harness: environment, access, definitions, sessions, Flue adapter, hosting, OpenAI/UHP projections (spec statewalker-root#111) |
| L4 | statewalker-fsm | Hierarchical state machines, validator, charts, viewer |
| L4 | statewalker-platform | The fragment platform: kernel, core fragments, React shell views, demo apps (renamed from statewalker-kernel) |
| L6 | statewalker-shell-react | Integration React views (explorer, mime viewers, workspace, web app, AI settings); the core views moved to statewalker-platform. To be archived (statewalker-root#245) |
| L7 | sandclaw | Chat and wiki apps; wiki.core, file-mounts.core, file-panels.core (moving to `sandclaw-ai`; CLAUDE.md, "StateWalker and SandClaw") |
| app | statewalker-sandbox | Experimental apps and private prototypes; being dissolved (`docs/refactoring/`) |
| app | statewalker-shell-theia | Browser-only Eclipse Theia shell over a FilesApi |
| app | statewalker-sites | Private: documentation sites and blog (Cloudflare Workers) |
| app | webrun-devtools | Chrome extension for browser automation; publishes `@statewalker/webrun-devtools` |
| infra | statewalker-ci | Shared CI workflows and release-planning scripts (`statewalker/.github` resolves to the same repository) |

## Per project

| Project | Libraries | Private | Private packages, by kind |
|---|---|---|---|
| statewalker-shared | 9 | 0 | |
| webrun-views | 2 | 0 | |
| statewalker-fsm | 6 | 3 | apps: `fsm-process-explorer`, `fsm-process-debugger`; `site` (fsm.statewalker.com); examples inside `packages/fsm/examples` |
| statewalker-db | 9 | 3 | `apps/sqlite-search-demo`, `db-tests`, `tools/consumer-install` |
| webrun-wire | 15 | 1 | `tools/consumer-install`; demo inside `packages/webrun-http-browser/demo` |
| webrun-capabilities | 1 | 0 | |
| webrun-files | 9 | 1 | `webrun-files-tests` |
| statewalker-search | 13 | 2 | `indexer-search`, `indexer-tests` |
| webrun-sites | 7 | 8 | 6 demos/spikes in `apps/`, `webrun-build-lab`, `tools/consumer-install` |
| webrun-sync | 5 | 0 | |
| httpeers | 12 | 9 | apps: relay, hub, sites, session-shell, llm-chat, demos, appliance-prepare; 2 conformance kits |
| webrun-vcs | 15 | 30 | `apps/examples/01–11`, `apps/demos/*` (11), `apps/benchmarks/*` (3), `docs`, `site` (vcs.statewalker.com), 3 test kits |
| statewalker-knowledge | 3 | 1 | `apps/demo` |
| cellb.dev | 1 | 27 | platform packages, `examples/*`, `apps/sandbox`, `apps/sandbox-hub`, `site` |
| statewalker-platform | 17 | 0 | |
| statewalker-ai | 0 | 10 | the harness packages, private skeletons until their tickets (#111); `ai-conformance` |
| statewalker-shell-react | 9 | 0 | |
| sandclaw | 4 | 10 | apps: chat-mini, peershare, wiki-viewer, ui-protos; `app-shell`; chat libraries under `apps/` |
| statewalker-sandbox | 0 | 25 | 18 apps and prototype ladders, 7 packages (`docs/refactoring/`) |
| statewalker-shell-theia | 0 | 28 | `@theia-shell/*`: app, extensions, prototypes p1, p3–p7; plus two unscoped VS Code plugin fixtures under p6 |
| statewalker-sites | 0 | 5 | site, site-fsm, site-webrun, site-dots, blog |
| webrun-devtools | 1 | 0 | the extension itself is the published package `@statewalker/webrun-devtools` |

## Known problems

The refactoring plan (`docs/refactoring/README.md`) turns each of these into work.

- **P1.** Resolved: `cellb.dev` was missing from umbrella's registry and workspace; umbrella is archived
  and this repository's `repos.json` and `tools/ws.mjs` include it.
- **P2.** Resolved: umbrella's combined workspace left out `httpeers`; `tools/ws.mjs new --libraries`
  links the `packages/*` of every cloned project that publishes.
- **P3.** Two packages are named `@statewalker/httpeers-conformance` (sandbox and httpeers). The
  sandbox's `httpeers.core` is an older parallel line of the published `httpeers-core`.
- **P4.** statewalker-sandbox's CI needs a sibling checkout of webrun-wire: not self-contained.
- **P5.** sandclaw keeps libraries under `apps/` (`chat-mini.chat`, `chat-mini.chat-react`), and its
  `peershare.*` apps (httpeers-based) fall outside its stated "chat + wiki" scope.
- **P6.** Overlaps: sandbox `service-rpc` vs `webrun-rpc`; `file-mounts.core` vs
  `webrun-files-composite`; `app-shell` is private but generic.
- **P7.** Five conventions for examples: `apps/examples/NN-*` (webrun-vcs), top-level `examples/`
  (cellb.dev), `apps/*-demo` (webrun-sites), `packages/x/demo` (webrun-wire), `packages/x/examples`
  (statewalker-fsm, and webrun-sites' `packages/webrun-modules/examples`).
- **P8.** `tools/consumer-install` is copied into three projects and has already drifted.
- **P9.** Library docs live in two places: cellb.dev and webrun-vcs keep theirs in-repo; fsm and webrun
  docs live in the private statewalker-sites. Decided: content in each project's `site/`, one build
  in statewalker-sites (`subjects/sites/adr/2026-11-25-site-kit-and-site-placement.md`); not yet moved.
- **P10.** Resolved: umbrella's GitHub description no longer matched its README; umbrella is archived.
