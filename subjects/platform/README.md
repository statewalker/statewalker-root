# Fragment platform

The headless kernel, core fragments, the React shell and the hosts that serve fragments (browser, CellB Node, Workers).

Subject id `platform`. Root issues carry the label `subject:platform`. The ecosystem's map of subjects is [`GLOSSARY-MAP.md`](../../GLOSSARY-MAP.md).

## Where it stands

Nothing here records state: state lives in GitHub issues and in the handoff notes. Get it with:

```bash
node tools/status.mjs platform
```

The output lists, for this subject:

- the plans (maps and specs);
- the frontier, the tickets an agent can start now;
- what waits on the human;
- the live handoff notes, and each project's open pull requests and bugs.

## Entry points (2026-11-27)

- Spec [statewalker-root#215](https://github.com/statewalker/statewalker-root/issues/215), the empty fragment platform, is built ticket by ticket (`/implement-spec`). `status.mjs platform` lists its open tickets in map order.
- [`roadmap.md`](roadmap.md) orders the tasks and jobs work. The [handoff index](handoffs/README.md) holds the latest session state.

## Projects

| Project | Layer | What it holds |
|---|---|---|
| [statewalker-shared](https://github.com/statewalker/statewalker-shared) | L0 | Foundation: adapters, baseclass, commands, ids, logger, registry, slots |
| [webrun-views](https://github.com/statewalker/webrun-views) | L1 | View objects served as A2UI surfaces (the statewalker A2UI profile), and their React renderer |
| [statewalker-fsm](https://github.com/statewalker/statewalker-fsm) | L4 | Hierarchical state machines, validator, charts, viewer |
| [statewalker-platform](https://github.com/statewalker/statewalker-platform) | L4 | The fragment platform: kernel, core fragments, React shell views, demo apps |
| [statewalker-shell-react](https://github.com/statewalker/statewalker-shell-react) | L6 | Integration React views (explorer, mime viewers, workspace, web app, AI settings); the core views moved to statewalker-platform. To be archived (statewalker-root#245) |
| [statewalker-shell-theia](https://github.com/statewalker/statewalker-shell-theia) | app | Browser-only Eclipse Theia shell over a FilesApi |

Each project keeps its own `CLAUDE.md`, `GLOSSARY.md`, `docs/adr/` and issue tracker. A decision or term that concerns one project alone goes there, not here (`docs/agents/domain.md`).

## Decisions

Decisions that span several of this subject's projects. Name each file `adr/YYYY-MM-DD-<slug>.md`, and append its line here, newest last.

- [2026-11-17 fragments-with-wrangler-server-halves](adr/2026-11-17-fragments-with-wrangler-server-halves.md): the fragment is the platform's unit of extension; its optional server half is always a `wrangler.jsonc` project, one Worker per fragment.
- [2026-11-18 fragment-manifest-and-extension-points](adr/2026-11-18-fragment-manifest-and-extension-points.md): `fragment.jsonc` + `wrangler.jsonc` + `fragment.<aspect>.jsonc`; platform-fixed aspects; extension points and extensions per aspect; a minimal kernel with core fragments.
- [2026-11-18 react-only-shell-with-shared-modules](adr/2026-11-18-react-only-shell-with-shared-modules.md): React only inside the shell (iframes for the rest); one shared React/shadcn/dockview through an import map; prebuilt CSS per fragment.
- [2026-11-19 platform-project-and-fragment-repositories](adr/2026-11-19-platform-project-and-fragment-repositories.md): statewalker-kernel becomes statewalker-platform (L4, shell-react merged in); `packages/`, `packages-react/`, `fragments/`, `apps/`; one `statewalker-fragment-<name>` repository per fragment. *Amended 2026-12-19 by packaging-and-first-publish: every fragment stays in statewalker-platform for now; `packages-react/` folds into `packages/`.*
- [2026-11-20 kernel-and-core-fragments](adr/2026-11-20-kernel-and-core-fragments.md): a minimal kernel with no extension points; eleven reserved `system.*` core fragments, including `system.profile` with the vault; extension references are a third channel between fragments.
- [2026-11-20 fragment-lifecycle](adr/2026-11-20-fragment-lifecycle.md): states as membership in keyed slots; one version per host; consented installs; upgrades migrate forward with rollback only before migrations; data kept on removal; no manifest namespace.
- [2026-11-20 a2ui-client-spec-layer](adr/2026-11-20-a2ui-client-spec-layer.md): A2UI 1.0 the only declarative UI layer; catalog components defined once (light definition, lazy view, bindable props, no unions); strict validation; events as a client-side extension; two-way binding for editable state.
- [2026-11-21 fragment-host-and-routing](adr/2026-11-21-fragment-host-and-routing.md): one multi-project fragment host per host; one fragment DO per fragment; `/fragments/{id}/` and `/peers/{peerId}/fragments/{id}/` routing; cloneable-only contracts; unload and upgrade by graceful restart. *Amended by 2026-12-11 app-runtimes-and-fragment-instances (one fragment instance per app runtime and fragment; clients reach app runtimes at `/runtimes/<user>/<name>/`; the direct `/fragments/{id}/` routes withdrawn) and 2026-12-17 runtime-urls-discovery-and-peers (a server half is reached by a forwarded fetch at `/runtimes/<user>/<name>/fragments/<id>/<path>`).*
- [2026-11-21 route-table-and-discovery](adr/2026-11-21-route-table-and-discovery.md): route table in the profile with the ServiceWorker forwarding `/fragments/{id}/`; one home per fragment per user; `.well-known` discovery (openapi.json, host.json, fragment index); explicit Move. *Amended by 2026-12-11 app-runtimes-and-fragment-instances (homes and the route table work per app runtime; Move moves a whole app runtime; no direct `/fragments/{id}/…` calls) and 2026-12-17 runtime-urls-discovery-and-peers (discovery at `/runtimes/<user>/<name>/.well-known/openapi.json` and `/.well-known/host.json`).*
- [2026-11-21 commands-exposures-and-agents](adr/2026-11-21-commands-exposures-and-agents.md): one command model declared in OpenAPI, callable on bus or RPC, with opt-in `agent`, `http` and `mcp` exposures; the catalogue at `.well-known/openapi.json`; humans are tools (`ask-user`).
- [2026-11-23 commands-tasks-and-jobs](adr/2026-11-23-commands-tasks-and-jobs.md): commands and tasks stay two models sharing one execution context (call id, signal, progress); the queue contract moves to L0 `shared-tasks` (`ai-tasks` deprecated); a `task` exposure; `system.tasks` as a twelfth core fragment; JobManager becomes a Node-host processor.
- [2026-12-03 runtime-portability](adr/2026-12-03-runtime-portability.md): platform packages use only what every supported runtime offers (Cloudflare, workerd, CellB on Node and in the browser; celld removed by the 2026-12-11 amendment), or a port with one adapter per runtime (host seam, placement routes, host bindings, host lifecycle), never one runtime's extension; CI runs the server halves on each runtime.
- [2026-12-10 fully-persistent-process-runs](adr/2026-12-10-fully-persistent-process-runs.md): FSM process runs are fully persistent (statewalker-root#687): idempotent handlers over data, a checkpoint at every leaf entry, asks as form data, triggers that observe declared data, persistent exits and recorded jobs; only `@statewalker/fsm-process.core` changes, never `@statewalker/fsm`.
- [2026-12-11 app-runtimes-and-fragment-instances](adr/2026-12-11-app-runtimes-and-fragment-instances.md): one app runtime DO per workspace (`<user>/<name>`) and one fragment instance DO per (app runtime, fragment); applications as top-level features over an overlay; lazy stand-ins with per-fragment contexts; Biscuit principals with an access list; homes per app runtime; CellD leaves the target runtimes. *Amended 2026-12-19 by keyed-fragment-instances.*
- [2026-12-14 prototype-is-the-platform](adr/2026-12-14-prototype-is-the-platform.md): the platform-model prototype (#747) is the platform's code base and evolves into the product; plans, specs and ADRs align to it (the API review's grillings check it, unused packages proposed for retirement).
- [2026-12-14 fragment-and-key-naming](adr/2026-12-14-fragment-and-key-naming.md): reverse-domain ids (`system.<name>` core incl. files, explorer, workbench, l10n, s3; `org.statewalker.<name>`; apps `org.statewalker.app.<name>`), every key `<fragment id>/<local key>`, `api.ts` exports `ID`, packages `@statewalker/system.<name>` / `@statewalker/fragment.<name>`, tool names `.`→`_` `/`→`__`, sidecars `<host>.l10n[-<locale>]` (#756).
- [2026-12-14 library-package-families](adr/2026-12-14-library-package-families.md): library packages are `@statewalker/{family}.{domain}[.{aspect}]`, the platform's family `core` (`core.kernel`, `core.a2ui.view-react`), aspects none/`view`/`view-react`/`view-shadcn`/`browser`/`node`/`workerd`; published names move at their next release (#712). Amended 2026-12-17: tooling is the family `devkit` (`devkit.app-shell.node`, #836). Amended 2026-12-15: statewalker-fsm is family `fsm` (`fsm.process`, `fsm.process.view-shadcn`, `fsm.process-lsp`, `fsm.process-dap`; statewalker-fsm#393).
- [2026-12-15 fsm-process-engine-as-fragment](adr/2026-12-15-fsm-process-engine-as-fragment.md): the FSM process engine is the fragment `org.statewalker.fsm-process`, one engine per app runtime in its fragment instance, each explorer and debugger panel a view type opened per principal, roles by access level, engine requests kept apart from the platform's ask-user (#645; its repository `statewalker-platform-fragments`). *Amended 2026-12-19 by keyed-fragment-instances: one keyed instance per run.*
- [2026-12-16 porcelain-layer](adr/2026-12-16-porcelain-layer.md): the porcelain (Workspace, Project, Resource, resource views, the adapter registry, tokens, `defineFragment`) is the library `core.kernel`, replacing `workspace.core`; three levels, projects declared by the runtime configuration, contributions by `provide()`, eager contributions and lazy instances, runtime-provided settings and vault instead of core fragments, identity off the handles (#703).
- [2026-12-16 access-in-the-porcelain](adr/2026-12-16-access-in-the-porcelain.md): roles owner/editor/viewer for users and teams; path rules in the runtime configuration (runtime-wide and per project declaration); the app runtime enforces at entry, in guarded storage, through the envelope and `access/check`, and over replies; hidden means 404; the access surface is `Access.assert`, `ctx.access.check` and webrun-views `canWrite`/`canRun`; consent per runtime (#704).
- [2026-12-16 resource-views](adr/2026-12-16-resource-views.md): a resource view is found synchronously and opened asynchronously (`open(params, context)`), returning a cloneable `Rendition` (no streams); well-known bare view names, others `<fragment id>.<name>`; chains through the view context, cycles an error; opt-in caching keyed by version and revision; `provideView`; editors declare the views they `needs`, view URIs open read-only (#705; amends porcelain-layer); amended 2026-12-17: `editor` is well-known, and the kernel checks view names.
- [2026-12-17 minimal-core](adr/2026-12-17-minimal-core.md): the core is a fixed list (kernel, access, a2ui, app-runtime, edge, the three hosts, the page's runtime and renderer, the shadcn kit), each needed by every application; everything else is a fragment or an entry of its owning fragment (`system.s3/backend`, `system.files/code-editor`); no core package depends on a fragment; one layout and README template checked by an architecture test (#836); amended 2026-12-17: the renderer may name `system.workbench` alone, client halves bring their views (`component`, `surface`, `pageItems`), the page's runtime is `core.page.browser`; amended 2026-12-17 (#851): `core.a2ui` merged into `core.kernel` (`./a2ui`, `./client`), ten core packages; amended 2026-12-19 (packaging-and-first-publish): eight, `core.app-runtime` absorbs access and edge.
- [2026-12-17 runtime-urls-discovery-and-peers](adr/2026-12-17-runtime-urls-discovery-and-peers.md): one prefix `/runtimes/<user>/<name>/` for an app runtime's api, content, ws, mcp, HTTP commands, forwarded fetch and `.well-known/openapi.json`; `/.well-known/host.json` per host; peers reach a runtime as a whole through a `system.peers` fragment (#834).
- [2026-12-17 projects-natures-builders-and-history](adr/2026-12-17-projects-natures-builders-and-history.md): applications are configurations of fragments, one `apps/<name>/` each; a project is a folder with `.project/manifest.json` in one composite file system (declared projects stay); natures detected by fragments; one change stream; builders, search and `git` are fragments; checkpoints in a hidden repository; access never in `.project/` (#706).
- [2026-12-18 jobs-as-workflows](adr/2026-12-18-jobs-as-workflows.md): a job is a Cloudflare Workflow instance started through the platform; workerd's open-source engine runs on workerd and CellB (CellB vendors it, the Node test host becomes CellB), Cloudflare's own on Cloudflare; fragments declare `bindings.workflows`; the platform adds a job index, per-member Jobs views and notifications, `job.progress`/`job.log`, cooperative cancel; the FSM engine offers the same API on its own records (#843). Supersedes the queue design of 2026-11-23.
- [2026-12-19 surface-data-and-editor-races](adr/2026-12-19-surface-data-and-editor-races.md): values stay whole in stock A2UI, large or binary content by reference, a size guard on the wire; editor text stays a draft with three races closed (unflushed typing wins, compare-and-set app writes, a conflict instead of autosave over an outside write); actions publish mid-run; per-connection state never shared (#213).
- [2026-12-19 rtl-and-white-labelling](adr/2026-12-19-rtl-and-white-labelling.md): `dir` from the locale; logical zones, CSS, icons and keys, checked by a test; Dockview prototyped first; a typed `Application.branding` (title, accent, logo, favicon, tokens, fonts); applications may reword chrome texts but never vault, consent or access texts; no platform names on screen, protocol ids not brandable (#209).
- [2026-12-19 agent-and-ui-protocols](adr/2026-12-19-agent-and-ui-protocols.md): A2UI 1.0 stays the one wire and MCP moves to 2026-07-28; A2A only at the edge through opt-in fragments (`system.a2a` inbound, tasks are jobs, skills are processes and the assistant conversation; `fragment.a2a-client` later); Agent Cards derived per runtime and linked from `host.json`, not replacing `openapi.json`; AG-UI not inside; tokens for external agents by a separate grilling (#903).
- [2026-12-19 tokens-for-external-agents](adr/2026-12-19-tokens-for-external-agents.md): each host an OAuth 2.1 server (code + PKCE, CIMD then DCR, refresh) with a pasted token as fallback; one token per runtime; scopes select commands by id, tag or tag prefix (implicit `fragment.*` and `level.*` tags), fragments tag and applications name groups; admin only by exact id; command surfaces only; grants in the profile (#924).
- [2026-12-19 platform-ai-on-statewalker-ai](adr/2026-12-19-platform-ai-on-statewalker-ai.md): one AI stack, statewalker-ai (Flue, pi), hosted in the platform's own Worker through `system.agents` on every host but plain Node; the runtime's members, files and the owner's vault keys through new harness seams; the platform's Allow/Ask/Block policy gates tool calls (harness modes are presets); commands are in-process host tools; approvals are the harness's durable wait (#926, #929, #930).
- [2026-12-19 packaging-and-first-publish](adr/2026-12-19-packaging-and-first-publish.md): every fragment stays in statewalker-platform (no fragment repositories for now); `packages-react/` folds into `packages/`; eight core packages (`core.app-runtime` absorbs access and edge); first publish = the core set, `devkit.app-shell.node` and the `system.*` fragments but `system.peers`, as one `fixed` 0.1.0 group; default sidecars ship as `./l10n`; no archive until #842; the human runs the first publish from CI's tarballs by a wizard (#712, #644).
- [2026-12-19 keyed-fragment-instances](adr/2026-12-19-keyed-fragment-instances.md): a fragment reaches further instances of itself, `<app runtime>/<fragment id>:<key>`, in the same namespace, from its runtime half and its own instances only; the main instance keeps a key registry that removal, export, import and move walk; the FSM fragment moves each run into its own (#793).

## Research

One cited note per question, `research/<slug>.md`, linked from the ticket that asked it.

- [fragment-do-limits](research/fragment-do-limits.md): How many FragmentDO+facet pairs can workerd, CellB on Node and CellB in the browser start, and how does a cluster over one RustFS bucket spread them (#974)?
- [durable-job-steps](research/durable-job-steps.md): How do durable-execution engines run resumable steps on workerd, Node and a browser tab?
- [flue-and-queues](research/flue-and-queues.md): How does Flue keep long agent sessions running, and can queues dispatch long jobs?
- [workflow-engines-workerd-and-celld](research/workflow-engines-workerd-and-celld.md): How do workerd's and CellD's Workflows engines differ, and which platform hosts can offer Workflows?
- [fragment-do-rpc](research/fragment-do-rpc.md): Can a fragment's capabilities be a named Durable Object called over RPC by other fragments?
- [openapi-mcp-tool-mapping](research/openapi-mcp-tool-mapping.md): How are OpenAPI tool definitions generated and projected to MCP and Flue tools?
- [unified-do-platform](research/unified-do-platform.md): What already exists for a unified fragment platform on CellB, CellD and Workers?
- [apps-to-port](research/apps-to-port.md): Which applications are candidates to port or adapt to the platform (HeyPuter/everything, extend-hq/ui, the storytold Craft apps)?
- [fragment-naming](research/fragment-naming.md): How do Eclipse, Theia, IntelliJ, VS Code and Visual Studio name their plugins, and what follows for fragments?
- [plugin-platforms-compared](research/plugin-platforms-compared.md): How are VS Code, Eclipse, Theia, IntelliJ and others built (units, isolation, RPC, UI, unloading, agents), and how do their patterns map to the platform?
- [application-inventory](research/application-inventory.md): Which applications does the ecosystem have, and how do they move onto the platform?
- [platform-package-inventory](research/platform-package-inventory.md): Which statewalker-platform packages does apps/platform-model replace, and how does it split?
- [lunora](research/lunora.md): Can Lunora (anolilab/lunora) apps run on cellb, and can our fragments run inside Lunora, or Lunora apps as fragments?
- [runtime-capabilities](research/runtime-capabilities.md): Which runtime capabilities does the fragment platform use, and which runtimes lack them?
- [sealed-fragment-secrets](research/sealed-fragment-secrets.md): Can fragment secrets reach server halves on Node, wrangler and celld without being stored in clear?
- [fsm-process-prototypes-inventory](research/fsm-process-prototypes-inventory.md): What do the five FSM process prototypes share, and where do the three engines diverge?
- [durable-workflow-engines](research/durable-workflow-engines.md): How do durable workflow engines handle execution history, replay, versioning, timers and cancellation?
- [debug-protocols-for-fsm-processes](research/debug-protocols-for-fsm-processes.md): Does the Debug Adapter Protocol fit debugging hierarchical processes?
- [debugger-protocols-and-datalog](research/debugger-protocols-and-datalog.md): Should the process engine adopt a standard debugger protocol, and can Datalog serve it?
- [a2ui-for-hitl-input-requests](research/a2ui-for-hitl-input-requests.md): What does A2UI 1.0 cover for HITL input requests?
- [state-data-form-descriptions](research/state-data-form-descriptions.md): What is the best shape for a state's data and its input request?
- [files-app-packaging](research/files-app-packaging.md): How should the files prototype become packaged application fragments?
- [files-on-cellb-workerd](research/files-on-cellb-workerd.md): How can the files app run its storage on CellB and workerd?
- [ui-models-subscribers-a2ui](research/ui-models-subscribers-a2ui.md): What does the latest UI doctrine (view objects, subscribers, A2UI) ask of the files app and the workbench?
- [langgraph-workflows-checkpoints-validation](research/langgraph-workflows-checkpoints-validation.md): How do LangGraph and DeepAgents generate, checkpoint and validate workflows?
- [platform-api-surface](research/platform-api-surface.md): What is statewalker-platform's public API surface, and where does it overlap, contradict the ADRs or go unused? (#700)
- [workspace-api-history](research/workspace-api-history.md): What did the Workspace / Project / Resource API do before the fragment platform, and what can be restored? (#701)
- [workspace-resource-prior-art](research/workspace-resource-prior-art.md): How do established platforms shape a workspace / project / resource layer with adapters? (#702)
- [platform-cleanup-inventory](research/platform-cleanup-inventory.md): What should be cleaned up in statewalker-platform? (#708)
- [platform-package-naming](research/platform-package-naming.md): How are statewalker-platform's packages named and organized, and what would a consistent scheme look like? (#711)
- [platform-naming-alternatives](research/platform-naming-alternatives.md): How would independent designers name and organize the platform's modules? Four proposals, their shared patterns, pros and cons (#712)
- [porcelain-walkthrough](research/porcelain-walkthrough.md): How do applications, fragments and plug-ins declare, resolve, activate, use, enhance and remove each other through the Workspace / Project / Resource porcelain? (#703)
- [porcelain-runtime-consolidation](research/porcelain-runtime-consolidation.md): Do resource views need adapters? How do typed tokens compare with shared-adapters and class keys? How do the hosted (workerd/CellB) and the IDE-style (backbone `init(ctx)`) models become one architecture? (#703)
- [do-topology-runtime-support](research/do-topology-runtime-support.md): What do workerd and CellB offer for many Durable Objects of one class, and for calls between them? (#716)
- [configuration-and-session-prior-art](research/configuration-and-session-prior-art.md): How do VS Code, Che, Theia Cloud, JetBrains and Cloudflare Agents keep a workspace configuration and run it as a session? (#717)
- [do-active-runtime-prototypes](research/do-active-runtime-prototypes.md): Can a runtime configuration DO reactivate its fragments on wake, eagerly, through lazy proxies or as facets, on workerd and CellB? (#720)
- [app-runtime-scenario](research/app-runtime-scenario.md): A runnable simulation of an app runtime that builds a workspace and gives itself to three fragments, which declare and use each other's adapters. (#715, #703)
- [app-sketch](research/app-sketch.md): How does one application (Notes: files, markdown, todos) run on the platform end to end: declare, publish, create an app runtime, attach, wake, use, install, sleep, upgrade, remove, export? What is decided, in progress and open? (#732)
- [platform-model-spike](research/platform-model-spike.md): Can the platform model (profiles, applications, fragments, app runtimes, adaptable Workspace / Project / Resource, storages, A2UI UI) run as one small model on workerd and CellB? (spike #747)
- [platform-functional-description](research/platform-functional-description.md): What the platform does, consolidated from spec v1.1 and the #747 prototype: each rule marked built, to fix (T1–T16), next (N0–N3, now built) or deferred, with acceptance criteria and open questions (#747)
- [biscuit-resource-and-fragment-access](research/biscuit-resource-and-fragment-access.md): How can Biscuit tokens and their Datalog filter access to resources (files, databases, secrets, network) and calls between fragments, in `apps/platform-model`? Facts per resource, where checks run, carrying the caller, filtering listings, cost; options for #740 and #704 (#766)
- [fsm-runs-in-git-history-only](research/fsm-runs-in-git-history-only.md): Can an FSM run keep its files only in git history (a FilesApi writing straight to git objects, a commit per step, no working folder)? Design, cost measured against main with four prototypes, webrun-vcs gaps, and a recommendation (#780)
- [large-run-repositories-in-bounded-memory](research/large-run-repositories-in-bounded-memory.md): How can FSM run repositories grow large without being loaded into memory (128 MB Durable Objects)? Where webrun-vcs streams and the FSM's bundle paths do not, options (streamed bundles, LFS beside the pack, a memory profile, repack, fetch instead of copy), and the pros and cons of a spill buffer (statewalker-fsm#410–#415, webrun-vcs#952–#954)
- [resource-views](research/resource-views.md): How do resources expose typed views of their file (a TS file as text, AST, JavaScript, minified JS, Markdown; a PNG as a smaller JPEG and metadata)? Sync/async and streams, chains, caching and invalidation, contributions, editors that pick views: what the prototype (statewalker/statewalker-platform#239) showed and the recommended answers (#705)
- [platform-review](research/platform-review.md): What does each core package and fragment do, which belong in a minimal core, and what is the one structure and description they follow?
- [platform-module-design](research/platform-module-design.md): For each statewalker-platform package, fragment and app: can it be removed or merged, how is it simplified, what if it is deleted? The deletion test, depth and seams, three designs of the most questioned interfaces, and the transformations chosen (#851)
- [core-package-merge](research/core-package-merge.md): Should the environment-neutral `core.*` packages (kernel, access, app-runtime, edge) merge into one, with only the browser, node and workerd halves apart? Dependency graph, a measured bundle hazard, tests, releases, consumers, four options; recommended: keep four now, a fragment SDK and a runtime when #644 publishes (#854)
- [fragment-ui-delivery](research/fragment-ui-delivery.md): How does a fragment's UI reach the screen (view types, client halves, the view hub, A2UI frames, the page's registry), what does the platform take from webrun-views and webrun-views-react, and what is `packages-react/` now? Diagrams, consolidation points (#854)
- [agent-and-ui-protocols](research/agent-and-ui-protocols.md): Should A2A, AG-UI, A2UI and MCP be integrated with the platform for UI and between agents, and can A2A Agent Cards serve feature discovery? Each protocol mapped onto jobs, access, the one wire and `.well-known` discovery; recommended: A2UI and MCP kept (MCP moved to 2026-07-28), A2A as opt-in adapter fragments with derived per-runtime cards, AG-UI only at the edge (#903)
- [fragment-marketplace-and-dx](research/fragment-marketplace-and-dx.md): Where fragments stand on declarations, a manifest, run-time loading from a static repository, lifecycle and developer experience, and how the map #959 cuts and orders its questions
- [fragment-manifests-and-indexes](research/fragment-manifests-and-indexes.md): What do the manifests and registry indexes of VS Code, Obsidian, Grafana, Chrome, Backstage, Figma, JSR and npm hold, and what should a fragment manifest and repository index copy? A generated `fragment.json` and a JSR-like two-level index proposed (#962)
- [static-fragment-repositories](research/static-fragment-repositories.md): How can a repository of fragments be static files every host reads? JSR's shape: a mutable index, immutable per-version metadata with SRI hashes, content-addressed modules; Ed25519 signatures and TUF-style expiry for #211 (#964)
- [fragment-build-toolchains](research/fragment-build-toolchains.md): Which toolchain builds a fragment alone and rebuilds it fast? Rolldown and native esbuild in 6-117 ms; declarations and inlined libraries are what slow it; esbuild-wasm for in-host builds; Vite's dev server doesn't fit run-time loading (#969)
- [fragment-testing-and-debugging](research/fragment-testing-and-debugging.md): How should a fragment be tested and debugged on every host? What exists, workerd tests on @cloudflare/vitest-plugin (probe passed with facets and the loader), inspectors per host, a platform trace; a ranked build-first list (#971)

## Other knowledge

- [`roadmap.md`](roadmap.md): the plan in prose. The tickets stay the source of truth.
- [statewalker-platform `docs/modules.md`](https://github.com/statewalker/statewalker-platform/blob/main/docs/modules.md): every package, fragment and app of the platform: what it means, provides and requires, its entry points, and who uses it (#851).

## Handoffs

- [`handoffs/`](handoffs/README.md): the notes of work still in progress. The last line for a ticket in its index is that ticket's current note.
- [`handoffs.archive/`](handoffs.archive/README.md): the notes of finished work, and notes replaced by newer ones.

The rules for writing and archiving notes are in [`docs/process/handoffs.md`](../../docs/process/handoffs.md).
