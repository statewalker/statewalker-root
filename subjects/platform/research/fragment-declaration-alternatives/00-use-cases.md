# Fragment declaration: the use cases any declaration mechanism must support

**Status**: research input, 2026-12-21. The shared inventory for the exploration of alternative ways
to declare StateWalker platform fragments (this folder). Every alternative is checked against this
list: an alternative that drops a use case below must say so and say where it goes instead.

Sources: ADRs [fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md) (the
current API, "the ADR" below), [generic-fragment-do-and-run-time-loaded-code](../../adr/2026-12-20-generic-fragment-do-and-run-time-loaded-code.md)
("the loading ADR"), [keyed-fragment-instances](../../adr/2026-12-19-keyed-fragment-instances.md),
[resource-views](../../adr/2026-12-16-resource-views.md),
[commands-exposures-and-agents](../../adr/2026-11-21-commands-exposures-and-agents.md),
[jobs-as-workflows](../../adr/2026-12-18-jobs-as-workflows.md),
[fragment-lifecycle](../../adr/2026-11-20-fragment-lifecycle.md),
[fragment-manifest-and-extension-points](../../adr/2026-11-18-fragment-manifest-and-extension-points.md);
research [fragment-declaration-api-prototype](../fragment-declaration-api-prototype.md),
[plugin-platforms-compared](../plugin-platforms-compared.md),
[platform-api-surface](../platform-api-surface.md); code of `statewalker-platform` on `main`
(kernel `packages/core.kernel/src/`, runtime `packages/core.app-runtime/src/`, `fragments/*`).
Paths below are relative to `statewalker-platform` unless they start with `adr/` or `research/`.

## 1. Identity, version, package

- **U1 — Stable id.** A reverse-domain id that never changes, from which every key is built
  (`<id>/<local>`). Today: `export const ID = "org.statewalker.hello"` in `fragments/*/src/api.ts`;
  `defineFragment({ id: ID, ... })` in `index.ts`; `contract.test.ts` asserts `fragment.id === api.ID`.
- **U2 — Version, from one source.** ADR point 11: "the version comes from `package.json` alone".
  Today it is still duplicated: `version: "1.0.0"` in `org.statewalker.hello/src/index.ts` while
  `package.json` says `"version": "0.0.0"`.
- **U3 — Package naming mirrors the id.** `@statewalker/fragment.hello` for `org.statewalker.hello`,
  `@statewalker/system.<name>` for core fragments; entries `.`, `./api`, `./client`, `./l10n`
  (`org.statewalker.hello/package.json` `exports`; 25 fragments export `./l10n`).
- **U4 — Title, assets, default path rules.** `title: "Hello"`; `assets: ["frame.html"]`
  (sandbox, 6 fragments), served at `fragments/<id>/assets/<file>` and named as `"asset:<file>"`
  in icons; `rules: [...]` (default path rules that only narrow, `org.statewalker.git/src/index.ts`,
  2 fragments).
- **U5 — Dependencies by token.** `requires: [L10n, Views]` (34 of 36 fragments): what other
  fragments (or the runtime) must provide; the runtime brings in the catalog fragment that provides
  a missing token and refuses removal while something requires it
  (`core.app-runtime/src/runtime-cell.ts` header, lifecycle).

## 2. The public contract (`api.ts`)

- **U6 — `api.ts` is evaluable at build time into `api.json`/`api.js`/`api.d.ts`.** It imports
  only the kernel's declaration API and (build-time) a schema library, never implementation code
  (ADR point 11, S4 of point 7). Hello's `contract.test.ts`: "its tokens are plain data: api.json
  is them as JSON" (`JSON.parse(JSON.stringify(value))` equals the token).
- **U7 — Command tokens.** `commandToken(\`${ID}/greet\`, { title, access, expose, http, input,
  output, errors })` (`core.kernel/src/tokens.ts` `CommandDeclaration`). Types inferred from the
  schemas, no generic parameters (ADR point 6). 26 fragments declare command tokens; only hello is on
  the new form, the rest use the deprecated `commandToken<A, R>(id, { access, expose, input })`
  (`org.statewalker.notes/src/api.ts`: `commandToken<{ text: string }, Note>(\`${ID}/add\`, ...)`).
- **U8 — Schemas: plain JSON Schema at run time, any Standard JSON Schema library at authoring
  time.** Valibot in the docs (`json(v.strictObject({ name: Name }))` with
  `toStandardJsonSchema as json`); refinements JSON Schema cannot express fail the build (ADR
  points 7–9). Limits live in the schema (`v.maxLength(MAX_NAME)`), descriptions on every input
  property and error (`contractProblems`, `core.kernel/src/contract.ts`).
- **U9 — Declared errors.** `errors: { "not-found": json(v.pipe(v.object({ job: v.string() }),
  v.description('No greeting job "{job}"'))) }` (hello `GreetingJob`); `description` is the default
  message with `{field}` placeholders. Plus the runtime's own `invalid-input` (400) and `internal`
  (500); declared errors are 422 `oneOf` (ADR amendment).
- **U10 — Adapter tokens, types only.** `adapterToken<GreeterApi>(\`${ID}/greeter\`)` with a
  TypeScript interface; no schema, values need not be cloneable (ADR point 12). 17 fragments.
- **U11 — Change tokens, types only.** `changeToken<Greetings>(\`${ID}/greetings-changed\`)`
  (hello; `tokens.ts` `ChangeToken`). Payload cloneable. 1 fragment so far.
- **U12 — View tokens and view-type ids.** `viewToken<R>(id)` for resource views (`Text`, `Html`,
  `Editor`); view-type ids and object names as constants (`HELLO_TYPE = \`${ID}/hello\``,
  `HELLO_VIEW = "hello"`); client component names (`NOTES_VIEW`, `GIT_PANEL`).
- **U13 — Public constants.** `MAX_NAME = 100`, `MAX_WAIT = 3600` (hello), shared by schemas,
  handlers and tests; well-known menu ids (`STATUSBAR`, `ACTIVITYBAR` in
  `system.workbench/src/api.ts`).
- **U14 — Consumers compile against `api.ts` alone.** Other fragments import tokens from
  `@statewalker/<pkg>/api` (`import { L10n } from "@statewalker/system.l10n/api"`) and never the
  implementation; `api.d.ts` gives types without the schema library (ADR amendment S4).

## 3. Commands

- **U15 — One declaration per command: handler + title + menu items.** `command(Token, run, {
  title?, menu })` (`fragment.ts` `command`); `menu` is one item or a list, each item's title
  defaults to the command's (ADR amendment point 1). Notes' `ShowNotes` sits in 3 menus (view,
  status bar, activity bar), each with its own title (`notes/src/commands.ts` `menus()`).
- **U16 — Menu item fields.** `menu, group, when, align, key, args, icon, page
  ("upload"|"download"|"copy"), destructive` (`fragment.ts` `MenuItem`). 42 `key:` bindings
  (`system.explorer/src/menus.ts`: `key: "Alt+N"`), 9 `page:` actions.
- **U17 — Menu items for another fragment's commands and other fragments' menus.**
  `menu(token, item)` stays for items of other fragments' commands; a menu id may be another
  fragment's (`menu: "system.explorer/context"` in `doc-versions/src/views.ts`; `STATUSBAR`).
- **U18 — Access levels.** `access: "read" | "write" | "admin"` on the token (23 fragments);
  enforced at the runtime entry (`withCaller` → `Access.run`).
- **U19 — Exposures.** `expose: ["agent", "mcp"]` (49 tokens), `["agent"]` (9); `http: { method,
  path }` exposes to the JSON API at `<prefix>/http/<id>/<path>` (`tokens.ts` `HttpRoute`, no
  fragment uses it yet); `task` is in the ADR (commands-tasks-and-jobs) but not in code. A command
  with no `expose` is for people and views only (hello `ShowHello`).
- **U20 — Handler context.** `run(ctx, args)` with `ctx.get(Token)` (adapters as the caller),
  `ctx.t(key, english, params)`, `ctx.runtime.run(Token, args)` (nested commands),
  `ctx.workspace`, `ctx.caller`, `ctx.ask` (in-band questions to MCP clients) (`fragment.ts` `Ctx`,
  `CommandScope`).
- **U21 — `fail(Token, code, data)`.** Typed by the token's `errors`; `data` checked; message
  translated from `error.<code>` (hello `GreetingJob`; 2 fragments).
- **U22 — Input, output and nested-failure checks in the runtime.** The app runtime validates input
  (`invalid-input` with `data.problems`), output (`internal` if it does not fit) and maps a nested
  command's declared code only if the outer token declares it compatibly
  (`core.app-runtime/src/command-checks.ts`; ADR amendment findings 7, 10, 11). Validation never in
  a server part.
- **U23 — Commands that need a page.** Dialogs through `Workbench.ask` and notifications with
  actions that run another command (`notes/src/commands.ts` `NewNote`: asks for the text when
  absent, Undo runs `RemoveNote`); a caller with no page passes the argument instead.

## 4. Adapters

- **U24 — The fragment's own gateway, declared once.** `adapter(Token, (f) => impl)` with
  `f.server` (acting as the caller), `f.instance(key).server`, `f.asRuntime()`, `f.setting(key)`,
  `f.publish(change, payload)` (`fragment.ts` `AdapterLink`). Only hello uses it; the other
  fragments use `provide(X, { level: "workspace", create: () => ({ list: () => f.server.list() }) })`
  (notes) with `f.server` acting as the runtime.
- **U25 — In process, non-cloneable values.** Adapters stay in the runtime half; 60 % of
  cross-fragment calls carry values that cannot be cloned (ADR point 2): `FilesApi`, handles,
  streams, `resource.memo` (`markdown/src/views.ts`), `Builder.pipeline` functions
  (`build-bundle/src/index.ts`).
- **U26 — Act as the caller across fragments.** The kernel creates an adapter per caller
  (`create(handle, { caller })`); another fragment's adapter reached from a command acts as that
  command's caller (ADR amendment, finding 2). Unmigrated code uses `workspace.require(Token)`
  (27 fragments) and acts as the runtime; `f.for(caller).server` (4 fragments) is the old explicit
  form.
- **U27 — `requires` resolution and lazy stand-ins.** An adapter of another fragment is reached by
  token; the app-runtimes ADR point 5 links an instance only on its first call (lazy stand-in). Today
  the runtime re-runs every `contributes` at each wake, "no stored contribution snapshots, no
  stand-ins" (`runtime-cell.ts` header) — the loading ADR (point 3) needs them back.
- **U28 — Client-side adapters.** A client module may contribute adapters on the page's Workspace
  with the same tokens, working locally or over commands (`proxyCommand`):
  `markdown/src/client.ts` `contributes(link)` provides `Outline` on `text/markdown` resources
  (`client-half.ts` `ClientModule.contributes`, "only adapters").

## 5. `provide()` on handles and extension points

- **U29 — Levels.** `provide(Token, { level: "workspace" | "mount" | "project" | "resource",
  create(handle) })`, `create` may decline with `undefined` (`fragment.ts` `ProvideOptions`).
  `system.files/src/adapters.ts`: `ProjectFiles` at `level: "mount"`, `FileContent`/`Content` at
  resource level. 27 fragments call `provide`, 8 at resource level.
- **U30 — MIME and extension matching, priority, title.** `mime: ["text/markdown"]`,
  `extensions: [".md", ".markdown"]`, `priority: -10`, `title: "Text Editor"` translated as
  `providers.<id>` (`system.files/src/views.ts` `TextEditor`, markdown `EditorView`).
- **U31 — Extension points with many providers.** One token, many fragments' providers, read by
  the owner through `ws.registry.match(ws, Token.id)` (4 sites): `Builder` and `Nature`
  (`org.statewalker.build/src/builds.ts` `specs()`, contributed by build-bundle, build-modules,
  build-notebooks, build-astro), `NoteActions` (notes), `AgentRunHooks` (assistant). The owner
  checks the contributor (`spec.id` must be `p.source` or under it).
- **U32 — Storage backends.** A fragment mounts a new kind of storage with a module-level side
  effect, `registerFilesBackend("s3", async (spec) => ...)` (`system.s3/src/backend.ts`), not a
  contribution.

## 6. Resource views

- **U33 — Views as adapters.** `provide(HtmlView, { level: "resource", mime, view: Html, cache:
  true, create: (resource) => ({ open: async (params, context) => ... }) })`; `View<R>.open(params,
  ctx)` with `ViewContext.open(view, params)` for chains (`tokens.ts` `View`, `ViewContext`;
  resource-views ADR 1–3). 10 fragments declare `view:`, 3 `cache: true`.
- **U34 — Well-known view names and `needs`.** `text`, `html`, `thumb`, `meta`, `editor`
  (`fragment.ts` `WELL_KNOWN_VIEWS`); an editor declares the views it reads (`needs: [Text]`,
  resource-views ADR 6) — supported by the kernel, unused by fragments today.
- **U35 — Editors chosen per resource.** `view: Editor` providers ranked by priority (system.files'
  `TextEditor` at -10 vs markdown's editor), opened as an editor ref (`editorRef(EDITOR, uri)`).

## 7. A2UI views

- **U36 — View types.** `viewType({ type, title, icon, on, fields, data, load, components,
  actions, watches })` (`fragment.ts` `ViewDeclaration`, hello's Hello view). 27 fragments, 51
  view types (fsm-process 7, explorer 5).
- **U37 — Title and icon on the view type** so an A2UI-only fragment needs no client half (ADR
  point 5), translated as `views.<local name>`; the hub sends them with the surface.
- **U38 — Reload on typed changes.** `on: [GreetingsChanged]` replaces `Views.list` +
  `Views.reload` by hand (13 fragments still reload by hand). `watches: (object, uri) => ...`
  reloads when a resource changes (`system.files/src/views.ts`).
- **U39 — `load` acts as the runtime, actions as the connection's caller** (ADR amendment point 3);
  actions run commands (`ctx.runtime.run(Greet, { name })`).
- **U40 — Components.** A2UI builders (`column`, `row`, `field`, `text`, `act`, `bind`) from
  `@statewalker/core.kernel/a2ui`, or a named client component (`{ id: "body", component:
  CODE_EDITOR, ... }`).
- **U41 — View objects opened by commands.** `ctx.get(Views).open({ id, type, params })` from a
  Show command with a menu item; per-member objects (`dialogsView(user)`); layout zones come from
  the client half or the application (`LayoutView.zone`).

## 8. The client half

- **U42 — React (or DOM) components.** `client: { source: "../client/client.tsx", components:
  ["NoteEditor"] }` and `activate(renderer)` with `renderer.component("NoteEditor", NoteEditor)` or
  `renderer.define(name, render, props)` (`client-half.ts` `ClientRenderer`). 26 fragments declare
  a client half: 16 in `client/*.tsx` (React, shadcn kit), 10 as `src/client.ts`.
- **U43 — Surface info.** `renderer.surface({ match, title, shortTitle, icon, zone, width, group,
  home })` (`client-half.ts` `SurfaceInfo`): zones (`side`, `aside`, `settings`), groups of panels
  (fsm-process's debugger). Hello's whole `client.ts` (13 lines) only gives a title and an icon —
  the case ADR point 5 removes.
- **U44 — Extra page entries and client start.** `client.entries` (a page an iframe loads, sandbox)
  and `ClientModule.start(context)` (the explorer opens itself).
- **U45 — When a client half is needed:** a component A2UI cannot express (editors, CodeMirror,
  PDF, Mermaid, dockview panels), client-side adapters (U28), page-only work (pickers); never for
  commands, menus or views (`ClientModule` doc: "commands, views and menus live in the runtime").

## 9. Settings

- **U46 — Defaults, typed.** `settings: { greeting: "Hello" }` with `Settings` type;
  `f.setting(ctx.workspace, "greeting")` resolves project > mount > workspace > application >
  fragment default (`FragmentLink.setting`); application defaults `"<id>/<key>"`
  (`catalog.ts` `Application.settings`).
- **U47 — Settings dialog entries.** `setting({ key, group, title, description, type: "boolean" |
  "string" | "choice", choices (static or a function of the workspace), order, was })`
  (`fragment.ts` `SettingSpec`; notes' `was: ["copyButtons"]` is a rename migration).
- **U48 — Settings groups shared across fragments** with an optional embedded view
  (`settingsGroup({ id, title, order, view })`); 12 fragments.

## 10. Localisation

- **U49 — English inline, keys namespaced by fragment.** `ctx.t("view.name", "Your name")`
  (hello; 1 fragment) or `workspace.require(L10n).translator(ID)` (24 fragments); derived keys:
  `views.<local>`, `error.<code>`, `providers.<id>`, `settings.<key>.choices.<value>`.
- **U50 — Sidecars.** `defineSidecar({ of: NOTES, locales: { fr } })` in `src/l10n/index.ts`, one
  JSON per locale, exported as `./l10n` (25 fragments); single-locale sidecars
  `<id>.l10n-<locale>`; language packs translating others' keys; per-locale assets.

## 11. The server part

- **U51 — `defineServer(methods, { workflows })`.** Plain methods `(ctx, ...args)` called through
  RPC (`Remote<S>`), arguments and results cloneable (21 fragments). Reserved methods: `alarm`
  (`ALARM`), `fetch` (forwarded HTTP, fsm-process, system.agents), `export`/`import` (runtime
  export with data, `system.files/src/server.ts`).
- **U52 — Storage.** `ctx.kv` and `ctx.storage` (SQLite tables of its own: search's FTS5 index,
  `org.statewalker.search/src/server.ts`), survive sleep, purged with the instance.
- **U53 — Host services in `ServerContext`.** `files(spec)`, `watch(spec, onChange)`,
  `access.check(uris)`, `alarm.set/delete`, `emit(event)`, `ask(op, args)`, `envelope`,
  `appRuntime` (`fragment.ts` `ServerContext`).
- **U54 — Announce changes from the server part.** `emit(changed(GreetingsChanged, payload))`
  (hello), republished by the runtime half to the views declaring it (ADR amendment point 12).
  Plain events heard by `f.on(listener)` in the runtime half (fsm-process `requests.ts`, 9
  fragments emit).
- **U55 — Workflows declared by the server part.** `workflow<P, typeof methods>(async ({ payload,
  step, server, job }) => ...)` (hello, short form) or a `WorkflowEntrypoint` class named in
  `bindings: { workflows: [{ name, class }] }` (build, notes-export, wiki: deprecated form).
  Started as jobs of the caller's (`ctx.jobs.start(name, { title, params })`), followed through
  `ctx.workflows[name].get(id).status()`; listed and cancelled by system.jobs.
- **U56 — Runtime steps for jobs.** `steps: { begin(scope, params), task(...) }` in the runtime half
  (`org.statewalker.build/src/index.ts`): a Workflow step calls `this.env.runtime(name, ...)` and the
  runtime runs it as the job's starter.
- **U57 — Runtime-half lifecycle hook.** `start(scope, f)` returns a stop function, runs at each
  assembly (fsm-process starts jobs, requests and agents; system.jobs).

## 12. Keyed instances

- **U58 — Keyed instances of the fragment's own server part.** `ctx.instances.get(key)`,
  `.main`, `.keys()`, `.delete(key)` from server methods (`fragment.ts` `ServerInstances`); the
  runtime half's `f.instance(key).server` (`AdapterLink.instance`). Name
  `<app runtime>/<fragment id>:<key>`, key registry in the main instance, purge walks it
  (`instances.ts`, keyed-instances ADR 1–3).
- **U59 — Spawning per-calculation DOs.** fsm-process puts each run in its own instance
  (`runs.ts` `placeRun`, `runInstance(ctx, run) = ctx.instances.get(run)`, `eachRun` fan-out), one
  alarm per instance (`server.ts` `alarm`). Only fsm-process uses it today.

## 13. Host bindings

- **U60 — `bindings.loader`.** A Worker Loader for code the fragment evaluates
  (`org.statewalker.build-astro`: `bindings: { loader: true }`), a forwarding stub under the loading
  ADR (point 7).
- **U61 — `bindings.objects` for host-release fragments.** `system.agents`: `bindings: { objects:
  OBJECT_NAMES.map((name) => ({ name, module: "@statewalker/system.agents/objects", export })) }`,
  calling back through `f.answer(handler)` (registered inside `contributes`). Cannot be loaded at
  run time; ships in the host release (loading ADR point 7).
- **U62 — Only declared bindings reach the facet** (loading ADR point 2): the manifest must name
  them without running code.

## 14. Dynamic loading and catalogs

- **U63 — Each half built alone.** Server, runtime and client modules, every bare import external,
  a content hash per half; code ids `<id>@<server hash>` and `runtime@<repository version>` (loading
  ADR points 2, 3, 5). Today all halves live in one package entry (`index.ts` imports `server.ts`
  for its `typeof server` and passes `server` to `defineFragment`), so a split needs the build to
  separate them.
- **U64 — Small shared modules.** Only the kernel's declaration API and types are shared; the cost
  is about 6 MB per distinct code on workerd, mostly the 646 KiB shared map (loading ADR, point 8).
  A declaration API that needs a big runtime library in every half multiplies that cost.
- **U65 — Known without loading code (the catalog).** For a dynamic catalog and before activation
  the platform must read: id, version, title, requires, provides (adapter/extension tokens,
  levels, MIME), command tokens with schemas and exposures (agent tool lists, MCP `tools`,
  OpenAPI: `runtime-cell.ts` `tools()`, `openapi()`), menu items and keys, view types' title and
  icon, settings and groups, bindings, assets, client components. Today this needs running
  `contributes(f)` with a fake link (`scripts/module-docs.ts` `contributionsOf`); the ADR's S4 step
  gives `api.json` for tokens only, the manifest of #963 is still open.
- **U66 — Install, upgrade, remove into a running runtime.** Repository version changes, no host
  rebuild (loading ADR 5); one version per id per host; consent screen with missing dependencies;
  features bringing fragments (`catalog.ts` `Feature`).

## 15. Lifecycle

- **U67 — States and lazy activation.** installed / enabled / resolved / active per aspect
  (lifecycle ADR 1, 6); client half on activation events, server part on its first request
  (manifest ADR 8). Today every runtime half is assembled on each wake.
- **U68 — Upgrades migrate forward.** Deactivate → swap archive → DO class and data migrations →
  activate (lifecycle ADR 3; loading ADR: migrations run before new code serves). No fragment
  declares data migrations yet; setting renames use `was`.
- **U69 — Removal keeps data by default**, "remove with data" separate; repair while running;
  extension references raise `ExtensionUnavailable` after the contributor leaves (lifecycle 4, 7, 8).
- **U70 — Sidecars and overlays.** A sidecar loads with its main fragment unless excluded
  (`Fragment.sidecarOf`); applications compose fragments and features (`apps/*`, 10 apps).

## 16. Docs, tests, access

- **U71 — Generated docs.** `pnpm run docs` (`scripts/module-docs.ts`) writes each README's
  "Provides" table: commands, views, menu items and keys, settings, adapters, path rules, halves,
  required tokens — read from the definition without running the instance;
  `tests/module-docs.test.ts` fails when stale.
- **U72 — Contract tests.** `contractProblems(api)` is empty: title, output, descriptions
  (`core.kernel/src/contract.ts`); 31 fragments have `tests/contract.test.ts`.
- **U73 — App tests.** `testApplication([l10n, workbench, hello], { owner: "alice" })`, `app.run`,
  `app.sleep()`, `Subscriber` on a connection (`hello/tests/app.test.ts`); 18 `app.test.ts`, 183
  test files over 36 fragments; client tests in `tests/client.test.tsx`; cross-host scenarios
  (`run-on-hosts` skill).
- **U74 — Caller rules.** Commands and adapter methods act as `scope.caller`; acting as the runtime
  is explicit (`f.asRuntime()`); a view's `load` acts as the runtime; a runtime step acts as the
  job's starter; `ServerContext.access.check` filters derived data; tokens never leave server side
  (`CommandScope.caller` doc).

## 17. Numbers

**Fragments:** 36 under `fragments/` (8 `system.*`, 28 `org.statewalker.*`, five of them the build
family). Totals: `api.ts` 3,564 lines (largest system.files 421, git 262, fsm-process 252),
`index.ts` 2,032 lines.

**Hello's declaration** (`fragments/org.statewalker.hello/src/`, lines with comments):
`api.ts` 125, `index.ts` 147, `server.ts` 65, `client.ts` 13 — 350 in all; 259 code lines per the
prototype research (294 before the new API), 5 commands, 1 adapter, 1 change, 1 view type, 1
setting, 1 Workflow. Plus `package.json` (73 lines), `tsconfig.json`, `tsdown.config.ts`,
`vitest.config.ts`, 4 test files.

**Feature usage** (fragments using a feature, by grep over `fragments/*/src`, approximate):

| Feature | Fragments | Feature | Fragments |
|---|---|---|---|
| command tokens / `command(...)` | 26 | `provide(...)` | 27 |
| new-form token (`output:`) | 6 | `provide` at resource/mount level | 8 / 1 |
| declared `errors` / `fail(...)` | 1 / 2 | resource views (`view:`) | 10 |
| `expose` agent / mcp / http | 18 / 14 / 0 | extension points read (`registry.match`) | 4 |
| `access:` levels | 23 | `viewType(...)` | 27 |
| `menu(...)` apart (old) / `menu:` in command | 21 / 1 | client half (React `.tsx` / `.ts`) | 16 / 10 |
| `adapter(...)` (new) / `ctx.get` | 1 / ~1 | `defineServer` | 21 |
| `workspace.require` (old) | 27 | Workflows (short form / class) | 1 / 3 |
| `f.for(caller)` | 4 | `ctx.jobs` / jobs start | 5 |
| settings (`setting`) / groups | 13 / 12 | keyed instances | 1 (fsm-process) |
| l10n sidecars (`defineSidecar`) | 25 | `bindings` (loader / workflows / objects) | 1 / 3 / 1 |
| `changeToken` / `on:` | 1 | `start` / `steps` | ~4 / 1 |
| `emit(...)` from server | 9 | `assets` / `rules` | 6 / 2 |

**Per-fragment matrix** (commands = command tokens, provide = `provide` calls, res = resource or
mount level, views = `viewType`, client = React/ts, srv = `defineServer`, wf = Workflows, keyed,
bindings, set = settings, new = on the new API):

| Fragment | cmds | provide | res | views | client | srv | wf | keyed | bindings | set | new |
|---|---|---|---|---|---|---|---|---|---|---|---|
| system.files | 35 | 12 | x | 2 | ts | x | | | | x | |
| system.explorer | 10 | 2 | | 5 | React | | | | | x | |
| system.workbench | 9 | 1 | | 3 | | | | | | x | |
| system.jobs | 5 | 0 | | 2 | React | | | | | | |
| system.agents | 3 | 2 | | 0 | | x | | | objects | x | |
| system.l10n / peers / s3 | 0 / 3 / 6 | 2 / 1 / 0 | | 0 / 0 / 1 | – / – / ts | – / x / – | | | | | |
| org.statewalker.hello | 5 | 0 | | 1 | ts | x | x | | | x | x |
| org.statewalker.notes | 6 | 1 | | 1 | React | x | | | | x | |
| org.statewalker.notes-export | 4 | 1 | | 1 | ts | x | x | | workflows | | |
| org.statewalker.fsm-process | 15 | 1 | | 7 | React | x | | x | | x | |
| org.statewalker.git | 19 | 2 | | 1 | React | x | | | | x | |
| org.statewalker.build | 5 | 1 | | 1 | React | x | x | | workflows | | |
| build-astro / -bundle / -modules / -notebooks | 0 | 2 each | | 0 | | astro only | | | loader (astro) | | |
| org.statewalker.wiki | 10 | 1 | | 1 | React | x | x | | workflows | | |
| org.statewalker.markdown | 3 | 5 | x | 1 | ts | x | | | | x | |
| image / pdf / javascript / typescript / portable-text | 0–5 | 1–4 | x | 0–1 | mostly React | | | | | | |
| assistant / chat / doc-versions / file-sync / peershare / search / sandbox / tally / todos / preview / planner | 0–11 | 0–2 | doc-versions | 0–2 | mixed | most | | | | some | |

## 18. Pain points of the current API (grounded in the code)

1. **Two APIs side by side.** Only hello is on the ADR's form; 25 fragments still use deprecated
   `commandToken<A, R>`, `command(Token, run, "Title")`, separate `menu(...)`, `provide` for their
   own gateway, `workspace.require` (27 fragments) acting as the runtime, and Views reload by hand
   (13). `fragment.ts` carries both (`@deprecated` on `FragmentLink.server`, `for`, `instance`,
   the string-title `command` overload, `bindings.workflows`).
2. **The id is written many times.** Every key is `\`${ID}/...\`` by hand: hello's `api.ts` has 8
   such literals (5 commands, adapter, change, view type) plus `settingsGroup({ id: \`${ID}/hello\` })`
   and `group: \`${ID}/hello\`` in `index.ts`. `checkKeys` enforces at run time what the
   declaration could make impossible.
3. **Version written twice** (`version: "1.0.0"` in `index.ts` vs `package.json` `0.0.0`) despite
   ADR point 11.
4. **Command still at two sites, and four places when it has a view action.** Token in `api.ts`,
   `command(...)` in `index.ts`; the view's action re-runs it by token (`ctx.runtime.run(Greet,
   ...)`) and error text is re-derived in the view (`(e: Error) => e.message`).
5. **The adapter is pure forwarding boilerplate.** Hello's `Greeter` adapter is four lines that
   repeat the server method names (`greet: (name) => server.greet(name)`) and the `GreeterApi`
   interface (13 lines in `api.ts`) re-types what `server.ts`'s methods already type; it needs two
   type arguments, `adapter<GreeterApi, typeof server>` (prototype finding 12).
6. **Schema wrapping ceremony.** Every schema is wrapped (`json(v.strictObject(...))`), needs two
   peer packages (`valibot`, `@valibot/to-json-schema`), and `v.InferOutput` aliases are exported
   to type the adapter (prototype finding 9).
7. **`index.ts` imports `server.ts`.** `defineFragment({ server })` and `typeof server` tie the
   runtime half to the server module, while the loading ADR needs each half built alone (U63).
8. **`contributes` is a function, so nothing is known without running it.** Docs run it with a
   Proxy link (`module-docs.ts` `contributionsOf`); `system.agents` registers `f.answer(answers)`
   as a side effect inside `contributes`; dynamic `choices` are functions. The catalog (U65) cannot
   be read from static data today.
9. **Registration outside the declaration.** `registerFilesBackend("s3", ...)` is a module side
   effect; extension points are read by `ws.registry.match(ws, Builder.id)` with the owner
   re-checking ownership by hand (`builds.ts` `specs()`), instead of a declared point with a schema
   (manifest ADR 3–4).
10. **Many ways to reach the server part.** `f.server`, `f.for(caller).server`,
    `f.instance(key).server`, `AdapterLink.server`, `asRuntime()`, `ctx.instances.get` (server side),
    `f.on` / `f.answer` / `ctx.emit` / `ctx.ask` — 10 related concepts for one RPC seam.
11. **Workflows in two forms.** Short `workflow(fn)` in `defineServer` (hello) vs
    `WorkflowEntrypoint` classes in `bindings.workflows` (build, notes-export, wiki), plus runtime
    `steps` for runtime-half work (build).
12. **A client half for metadata.** Hello's `client.ts` exists only for a tab title and icon
    (fixed by ADR point 5, still present in hello and 9 other `src/client.ts` halves).
13. **Concept count barely falls.** 18 → 15 concepts in hello and 17 → 16 in notes under the new API
    (research/fragment-declaration-api-prototype.md "Counts"): it trades implicit rules for explicit
    ones, and the package scaffolding (four config files, `exports` with three entries,
    `peerDependencies`) is untouched.
