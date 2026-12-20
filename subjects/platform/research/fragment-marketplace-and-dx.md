# Fragments from a marketplace, and a better developer experience: where we stand and the plan

**Asked by** Mikhail, 2026-12-20: prepare (or update) the plan for the next steps of fragments:

1. a simplified API and declarations for fragments;
2. fragments loaded at run time from a static repository of fragments (a "marketplace");
3. a self-describing format for a fragment: its API with ids, versions, constants, commands,
   adapters, branding and l10n;
4. how fragments are installed, deployed, updated and removed, by people and by AI agents;
5. a better developer experience: fast builds and rebuilds (the platform's own esbuild-based
   builders, or VoidZero's Rolldown and Vite), hot reload of a fragment on change, easy tests and
   debugging (Vitest), and the other parts of the developer experience still to find.

The plan itself is the Wayfinder map
[Map: fragments from a marketplace, and their developer experience](https://github.com/statewalker/statewalker-root/issues/959)
and its tickets. This note is the background the map points to: what exists, what is already
decided, and why the tickets are cut and ordered as they are. It decides nothing.

**Read at:** statewalker-platform `main` 797cc42 (2026-12-20), statewalker-root `main` 638bc6b.

## 1. What already exists, by area

### Declarations

- A fragment is one `defineFragment({ id, version, title, settings, requires, server, client,
  bindings, contributes: (f) => [...] })` (`packages/core.kernel`). Its public contract is
  `api.ts`: `ID`, command tokens (`commandToken(id, { input, access, expose })`), constants,
  view ids. Hello is 7 source files and 544 lines; a command is declared three times (token,
  handler, menu).
- `fragment-vs-plugin-authoring.md` (root PR #956, open) compares
  this with VS Code, Eclipse, IntelliJ, Obsidian, Figma and Theia, and proposes plans **A**
  (scaffolder, shared presets, l10n in the package, full JSON Schema limits, `viewType` title and
  icon), **B** (one command declaration, `f.kv` from the runtime half, the caller by default,
  `job()` helper) and **C** (a generated `fragment.json`); it rejects **D** (all code in the
  instance).
- Since then Mikhail settled the shape (2026-12-20): the **server part is a Durable Object**
  (persistence, caches; it may be a facet); **adapters are thin, mostly stateless typed gateways**
  to it; **views and commands use only adapters**, never the server; Workflows belong to the
  server part. A typed change channel (`changeToken`, `Workspace.publish`, `ViewType.on`) is
  prototyped in platform draft PR #497. Plan B's `f.kv` and "caller by default" have to be
  re-read against this: the adapter is now the one place a fragment's runtime code reaches its
  state.

### Run-time loading

- `runtime-loaded-fragments.md` (root PR #957, open; prototype platform
  draft PR #496): hello built alone and loaded, installed, upgraded, removed and unloaded **without
  rebuilding the app**, on Node (`import()` + a resolve hook), workerd (supervisor Durable Objects
  running the runtime and the server halves as Worker Loader dynamic workers [cf-dynw] in facets; storage
  survives the new code), CellB (blocked by cellb.dev#500, `facets.abort` keeps the old class) and
  the page (an import map). Install on workerd took 60 to 65 ms; a warm command 10 to 12 ms.
- `facet-per-fragment.md` (same PR): a hop between facets costs about 0.3 ms on
  workerd and 1 ms on CellB. The recommendation: the facet is the unit of trust and placement;
  fragments run in the runtime's facet by default, an untrusted or CPU-heavy one in its own.
- `cross-fragment-calls.md` (root PR #958): 8,267 fragment-to-fragment calls
  in the 9 apps' tests, 60 % of them not cloneable (callbacks, `FilesApi`, iterators). This bounds
  what can cross a facet boundary, and so which fragments can be isolated.
- Workflows are fixed when the host starts; loading one later needs one generic Workflow class,
  as Cloudflare's Dynamic Workflows offer [cf-dynwf].

### The self-describing format

- None today. The ADR [fragment-manifest-and-extension-points](../adr/2026-11-18-fragment-manifest-and-extension-points.md)
  describes `fragment.jsonc` files that no longer exist (#900 asks to supersede it).
- `pnpm run docs` (statewalker-platform `scripts/module-docs.ts`) already reads every fragment and
  writes its commands, views, menus, keys, settings and adapters into its README. That extractor is
  most of a manifest generator.
- The packaging ADR [2026-12-19-packaging-and-first-publish](../adr/2026-12-19-packaging-and-first-publish.md)
  ships default l10n texts as a package's `./l10n` entry and says "no archive until #842".
  [rtl-and-white-labelling](../adr/2026-12-19-rtl-and-white-labelling.md) holds the brand of an
  application, not of a fragment.

### Install, deploy, update, remove

- The runtime installs, upgrades (a newer catalog version over the same overlay) and removes
  (`remove(id, { deleteData })`) at run time, with the owner's consent per fragment
  (`RuntimeApi`, `core.app-runtime/src/runtime-cell.ts`). No enable or disable (#900).
- Open: a Fragments view for people (#844); versions, archives, migrations and rollback (#842);
  signing and verification (#211); tokens for external agents and MCP clients, with capability
  selectors and a consent screen (#932, ADR [tokens-for-external-agents](../adr/2026-12-19-tokens-for-external-agents.md)).
- No lifecycle command is offered to agents: a page reaches install and remove only through the
  runtime's JSON API.

### Developer experience

- **Build.** Each package builds with `tsdown` (Rolldown underneath) into `dist/`; tests and the
  apps read the sources through the `source` export condition. An application is bundled per host
  by `@statewalker/devkit.app-shell.node` on Rolldown (`appBuilder`: workerd, web, Cloudflare).
  The platform also has its own incremental builders, as fragments that build Projects at run time:
  `org.statewalker.build` (webrun-builder), `build-bundle` (esbuild-wasm, every host),
  `build-modules` (per-file transform, no bundler). None builds a fragment for distribution yet.
- **Run.** `apps/template/scripts/run.ts` starts an app on node, workerd, cellb, bun, browser or
  Cloudflare (`wrangler dev`). It has no watch mode: a change means stop, rebuild, start.
- **Test.** Vitest everywhere. `testApplication([...fragments])` (`core.host.node/testing`) runs a
  fragment with what it requires in-process, signed in through the edge; each app has a cross-host
  scenario (`devkit.app-shell.node/hosts`). No browser-mode tests of client halves; no
  `@cloudflare/vitest-pool-workers`.
- **Debug.** Source maps are written; there is no documented way to attach an inspector to workerd
  or a dynamic worker, and no trace of a command's adapter and RPC calls.
- **Scaffold.** Agent skills (`create-fragment`, `add-command`, `add-view`, `add-adapter`,
  `compose-app`, `run-on-hosts`). Map #887 decided on 2026-12-18 "agent skills and `llms.txt`, no MCP
  server and no CLI scaffolder for now"; the DX tickets below may ask to revisit that.
- **Outside.** VoidZero's toolchain moved on: Vite 8 builds on Rolldown [vite8]; Vite+ (dev, build,
  test, lint in one CLI) is stable [viteplus]; Cloudflare's Vite plugin runs Workers and Durable
  Objects in workerd under Vite's dev server [cf-vite]; Vitest 4 has a stable browser mode [vitest4]
  and Cloudflare's Vitest pool runs tests inside workerd [cf-vitest]. Whether they fit a platform
  where fragments are loaded into a running runtime, not bundled into one Worker, is the open
  question, not whether they are good tools.

## 2. How the five asks depend on each other

```
declarations (1) ──► manifest (3) ──► repository + loading (2) ──► lifecycle (4)
       │                  │                     │
       └──────────────────┴───► fragment build ─┴──► dev loop: watch, hot reload (5)
                                                     tests and debugging (5) run in parallel
```

- The **manifest** describes the declarations, so it follows them; but both can be designed
  together, since the manifest mostly lists what `defineFragment` already holds.
- The **repository** stores archives that carry a manifest, so its format follows the manifest's.
- **Lifecycle** (install, update, remove; consent; agents) reads the manifest and fetches from the
  repository.
- **Hot reload** is an upgrade of a fragment in a running runtime from a fresh build: the same path
  as loading from a repository, with a local folder as the repository. Building it on the
  run-time-loading path gives one mechanism, not two.
- **Tests and debugging** depend on nothing above and can start now.
- **Plan B before 0.1.0.** The first publish (#947) freezes `command`, `FragmentLink` and jobs for
  outside authors; any declaration change should land before it, or after it as a 0.2.0 break.

## 3. The questions the map asks

Each is a ticket of the map, named here by its subject:

| Area | Ticket | Type | Can start |
|---|---|---|---|
| Declarations | [Choose the simplified declaration API under the adapters-only shape](https://github.com/statewalker/statewalker-root/issues/960) | grilling | now |
| Declarations | [Rewrite hello and one heavy fragment in the chosen API, and count](https://github.com/statewalker/statewalker-root/issues/961) | prototype | after the API |
| Manifest | [Manifests and registry indexes of plugin platforms and package registries](https://github.com/statewalker/statewalker-root/issues/962) | research | now |
| Manifest | [What a fragment manifest holds, and how it is produced and checked](https://github.com/statewalker/statewalker-root/issues/963) | grilling | after the API and the research |
| Repository | [Static fragment repositories: formats, hosting, integrity, signing](https://github.com/statewalker/statewalker-root/issues/964) | research | now |
| Repository | [The fragment archive and the repository's layout](https://github.com/statewalker/statewalker-root/issues/965) | grilling | after the manifest and the research |
| Repository | [Load a fragment from a static repository on every host](https://github.com/statewalker/statewalker-root/issues/966) | prototype | after the layout |
| Lifecycle | [Install, update and remove, by people and by agents](https://github.com/statewalker/statewalker-root/issues/967) | grilling | after the manifest |
| Lifecycle | [What deploying an app means once fragments load at run time](https://github.com/statewalker/statewalker-root/issues/968) | grilling | after the layout |
| DX | [Build toolchains for fragments and apps: measure and choose](https://github.com/statewalker/statewalker-root/issues/969) | research | now |
| DX | [Edit, rebuild, hot-reload loop for one fragment](https://github.com/statewalker/statewalker-root/issues/970) | prototype | after the toolchain |
| DX | [Testing and debugging fragments on every host](https://github.com/statewalker/statewalker-root/issues/971) | research | now |
| DX | [The developer's entry points: scaffolder, dev command, presets, skills](https://github.com/statewalker/statewalker-root/issues/972) | grilling | after the API |

Existing tickets stay where they are and the map links them: #842 (versions and migrations),
#844 (Fragments view), #211 (signing), #900 (stale manifest ADR), #932 (external agent tokens),
#947 (first publish).

## Sources

- [vite8] Vite 8 announcement: https://vite.dev/blog/announcing-vite8
- [viteplus] InfoQ, Vite+ stable: https://infoq.com/news/2026/10/cloudflare-viteplus-stable
- [cf-vite] Cloudflare Vite plugin: https://developers.cloudflare.com/workers/vite-plugin/
- [vitest4] Vitest 4: https://main.vitest.dev/blog/vitest-4
- [cf-vitest] Workers Vitest integration, Vitest 4 migration: https://developers.cloudflare.com/workers/testing/vitest-integration/migration-guides/migrate-from-vitest-3-to-vitest-4/
- [cf-dynw] Dynamic Workers open beta: https://developers.cloudflare.com/changelog/post/2026-03-24-dynamic-workers-open-beta
- [cf-dynwf] Dynamic Workflows: https://blog.cloudflare.com/dynamic-workflows
