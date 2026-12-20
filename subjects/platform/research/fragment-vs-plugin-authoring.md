# Writing a plugin and writing a fragment: what is the same, what differs, what to simplify

**Question** (asked by Mikhail, 2026-12-19): compare building a plugin for VS Code and other
dynamically extensible platforms (Obsidian, Figma, Eclipse, JetBrains) with building a functionally
identical fragment for the StateWalker Platform. What is the same, what differs, what could be
simplified, reduced or made clearer, and what is missing? Propose alternative plans of
simplification that keep every function, weigh them, and recommend one.

**Read at:** statewalker-platform `main` 8ebb385 (2026-12-19): `fragments/org.statewalker.hello`
(the template fragment), `fragments/org.statewalker.markdown` and its `.l10n` sidecar,
`packages/core.kernel/src/fragment.ts`, `apps/template`. The facts about the other platforms come
from [plugin-platforms-compared](plugin-platforms-compared.md) (#891, sources read 2026-12-18) and
are cited by its source keys; that note compares the *architectures*, this one compares the
*author's work*.

## Short answer

- **The shape is the same.** A namespaced unit declares commands, menus, keys, settings and views;
  commands are the seam that people, other units and agents call; contributions go away when the
  unit is removed; translations ship as bundles beside the code.
- **The fragment asks the author to think about more places.** A plugin's code runs in one place
  (Obsidian, Eclipse, IntelliJ) or two (VS Code's extension host plus a webview, Figma's sandbox plus
  an iframe). Hello's code runs in **four**: the runtime half (commands, view types, adapters, in the
  app runtime), the server half (its instance, a Durable Object, which owns the kv), the client half
  (the page) and a Workflow. Saving a counter, one line in VS Code (`context.globalState.update`),
  is a command in the runtime half calling `f.server.greet` over RPC into a `defineServer` method.
- **The fragment gives more for that cost:** one command declaration reaches people, the JSON API,
  HTTP, MCP and agents, with access levels checked by the runtime; state survives sleep and moves
  with the app; jobs are durable; the same code runs in the browser, Node, workerd and Cloudflare.
  No plugin platform studied has durable state per unit, durable jobs or access per command.
- **Most of the extra effort is not essential.** It comes from repeated declarations (a command in
  `api.ts`, again in `commands.ts`, again in `menus`), a separate package per translation sidecar,
  five config files per fragment, a client half needed just to name a tab, validation the schema
  cannot express, and copying a folder by hand instead of a scaffolder.
- **Missing next to plugins:** a manifest readable without running code, lazy activation,
  distribution of third-party fragments without rebuilding the app (a registry, versions, migrations:
  #842), a scaffolder, a fast edit-reload loop, `when`-style enablement, and a declared kernel
  version range.
- **Recommendation:** do plan **A** (tooling and packaging, no API change) now, plan **B** (one
  declaration per thing, kv from the runtime half) as the next kernel change, plan **C** (a manifest
  generated from the fragment) when third-party distribution starts, and **not** plan D (one place
  for all fragment code). Details and the pros and cons are in §5 and §6.
- **Contracts and validators (§8, added 2026-12-20):** write `input`, `output` and `errors` with a
  validation library, but ship only the JSON Schema it generates: the library is a build-time tool,
  the kernel validates JSON Schema, so no fragment carries a library at run time. Valibot as the
  documented default; zod, TypeBox and ArkType work too.

## 1. The reference feature

The same feature on every platform, which is exactly what `org.statewalker.hello` does:

1. A **Hello view** with a name field, a Greet button and the count of greetings.
2. A **`greet` command**: from a menu item, the view's button, and as an **agent tool**.
3. A **setting**, the greeting word ("Hello").
4. A **persistent count** of greetings and the last name.
5. **Translations** of every text.
6. A **greeting later**: wait N seconds, then greet once, even if the host restarts.
7. **Tests** that drive it through its host.

## 2. The steps, platform by platform

| Step | VS Code | Obsidian | Figma | Eclipse | IntelliJ | **Fragment** |
|---|---|---|---|---|---|---|
| Start | `yo code` generator | clone the sample plugin | Figma's plugin template | PDE wizard | Gradle plugin template | copy `fragments/org.statewalker.hello`, rename the package and `ID`, edit the README (agent skill `create-fragment`, no CLI) |
| Manifest | `package.json` `contributes` (static) | `manifest.json` (id, version, minAppVersion) | `manifest.json` | `plugin.xml` + `MANIFEST.MF` | `plugin.xml` | none: `defineFragment({...})` in `index.ts`, contributions computed by `contributes(f)` at run time |
| Command | `contributes.commands` + `commands.registerCommand` | `this.addCommand` | `figma.command` / menu in manifest | `org.eclipse.ui.commands` + handler class | `AnAction` + `<actions>` | `commandToken` in `api.ts` (id, schema, access, expose) + `command(token, run, title)` in `commands.ts` |
| Menu, key | `contributes.menus`, `keybindings` | command `hotkeys` | manifest `menu` | `org.eclipse.ui.menus`, bindings | `<add-to-group>`, `<keyboard-shortcut>` | `menu(token, { menu, title, group, icon, key })` |
| Setting | `contributes.configuration` (JSON Schema) | `PluginSettingTab` + `loadData`/`saveData` | `clientStorage` | preference page + store | `Configurable` + `PersistentStateComponent` | `settings` defaults + `settingsGroup` + `setting(...)`, read with `f.setting(scope, key)` |
| Persistent state | `context.globalState` | `saveData` (a JSON file) | `clientStorage` / plugin data on nodes | preference store / workspace files | `PersistentStateComponent` (XML) | `defineServer({ greet: ({ kv }, …) })` in the fragment's instance, called from the runtime half as `f.server.greet(…)` |
| View | webview panel: HTML + CSP + `postMessage` | `ItemView` drawing the DOM | `figma.showUI(html)` iframe + `postMessage` | SWT `ViewPart` | Swing tool window | `viewType({ type, data, fields, load, components, actions })` built from A2UI builders in the runtime half, opened with `Views.open`, plus a client half to name the tab and set its icon |
| Translations | `package.nls.<lang>.json` + `l10n/bundle.l10n.<lang>.json`, same package | none built in | none built in | `plugin_<lang>.properties` / NLS | `*Bundle_<lang>.properties` | `t("key", "English default")` inline, other languages in a separate **sidecar package** `<id>.l10n` |
| Agent tool | `contributes.languageModelTools` + `lm.registerTool` (a second declaration) | none built in | none | none | `McpToolset` + `@McpTool` (a second declaration) | `expose: ["agent", "mcp"]` on the command token: nothing else |
| Later, durable | none (a `setTimeout` dies with the window) | none | none | Jobs API, not durable | coroutines, not durable | a Workflow class in `bindings.workflows`, started with `ctx.jobs.start`, followed by `system.jobs` |
| Access checks | none (Workspace Trust only, checked by hand) | none | none | none | none | `access: "read" \| "write"` per command, checked by the runtime |
| Tests | `@vscode/test-electron` launches an editor | none built in | none built in | PDE JUnit plug-in tests | `BasePlatformTestCase` | `testApplication([l10n, workbench, hello])`, in-process, plus a scenario on every host |
| Ship it | `vsce publish` to the Marketplace; users install it | community list; users install | Figma Community | update site / p2 | JetBrains Marketplace | add to the app's `package.json`, import it and its sidecar in `catalog.ts`, list its `ID` in `application.ts`, rebuild the app; a fragment in the catalog but not in the app is *offered* and the owner installs it at run time |

**Size, as measured.** Hello is 544 lines of TypeScript (374 in `src/`, 7 files; 170 in 3 test
files) plus 136 lines of package and build config (5 files) and a 91-line README with generated
sections. A functionally equal VS Code extension without the durable job and the access checks
would be about one `package.json` of 80 lines (manifest included) and 120 to 150 lines of code with
the webview's HTML. **The line counts are close; the count of ideas is not:** hello uses about
eighteen platform concepts (`ID` and keys, `commandToken`, `command`, `menu`, `setting`,
`settingsGroup`, `defineServer` and its `kv`, `FragmentLink` with `server`, `for(caller)` and
`setting`, `requires`, `Views`, `viewType` with `data`/`fields`/`load`/`actions`, the A2UI builders
with `bind`/`act`, the client half's `renderer.surface`, `L10n` translators, `bindings.workflows`,
`WorkflowEntrypoint`, `ctx.jobs`, `scope.runtime.run`, `access`/`expose`, sidecars). The VS Code
extension uses about ten (manifest, `activate`, `ExtensionContext`, `registerCommand`, `globalState`,
`getConfiguration`, webview with `postMessage`, `l10n.t`, `lm.registerTool`, disposables).

## 3. What is the same

- **A namespaced unit with declared contributions:** commands, menus, keys, settings, views. Ids
  are reverse-domain like Eclipse's (`org.statewalker.hello/greet`).
- **Commands are the universal seam.** VS Code routes commands across hosts with serializable
  arguments [vsc-remote]; the platform does the same through the runtime, and every view action,
  menu item and agent call is a command.
- **Settings declared with a schema** and shown in a generated dialog (VS Code `configuration`,
  the platform's `setting`).
- **Cleanup by registration, not by hand.** Obsidian's `register*` frees what was registered on
  unload [ob-component]; a fragment's contributions all come from `contributes`, so removing it
  removes them, and its instance's data stays.
- **Code split by side once client and server are apart.** VS Code (`extensionKind`, webviews),
  Figma (sandbox and iframe), IntelliJ Split Mode (shared, frontend and backend modules) [ij-split]:
  each asks the author to put code on a side, as the fragment does.
- **Translations as bundles with a default language in the code** (VS Code `l10n.t` and the
  fragment's `t(key, default)`).
- **A test harness that runs the unit in its host.**

## 4. What differs, and whether it has to

| Difference | Why it is so | Essential? |
|---|---|---|
| **Four places for code** (runtime half, server half, client half, Workflow) | The runtime half runs in the app runtime with the workspace; the instance owns state and wakes only for its own data (the markdown adapters run in the runtime "so the markdown instance wakes only for its own data"); the page draws; a Workflow survives restarts | The split is essential for heavy fragments. For the common case (a little state, no heavy work) the author should not have to write a server half just to keep a counter: see plan B |
| **No static manifest:** contributions are a function of `f` | Contributions close over the link `f` (handlers call `f.server`) | Not essential. The docs generator (`pnpm run docs`) already extracts the static part; it could emit a manifest too (plan C) |
| **A command is declared three times:** token in `api.ts`, handler in `commands.ts`, menu in `menus()` (title given twice) | `api.ts` is the public contract other fragments import without the implementation | The token in `api.ts` is worth keeping. The handler, title and menu item can be one declaration (plan B) |
| **Validation the schema cannot say:** hello checks the name's length and the wait's range by hand ("the kernel's schema has no lengths") | The kernel's `JsonSchema` subset | Not essential: support `minLength`, `maxLength`, `minimum`, `maximum`, `pattern`, and agents see the limits too |
| **UI is A2UI built on the server**, plus a client half for the tab's title and icon | One view object shared by every connection and by agents; pages draw it | The model is essential and a real strength (only Visual Studio's Remote UI comes close [vs-remoteui]). The client half just for a title and icon is not: `viewType` can carry `title` and `icon` |
| **A sidecar is a package of its own** (52-line `package.json` for 13 lines of texts) | A translator can release apart from the fragment | The separate *release* is useful; a separate *package per fragment in this repository* is not. The packaging ADR (2026-12-19) already ships default texts as a `./l10n` entry for publishing |
| **Five config files per fragment** (`package.json` 71 lines, `tsconfig`, `tsdown`, `vitest`, README) | Every fragment is a workspace package | Mostly not essential: shared presets (`extends`, a default `tsdown`/`vitest` config from the devkit) bring it to `package.json` + README |
| **Adding to an app is three edits and a rebuild** | Fragments are bundled with the app's Worker, like Theia's build-time extensions [theia-ext] | Essential today (code is bundled per host); the edits can be one command (`sw add fragment`) |
| **`f.for(scope.caller).server…`** to act as the caller | The instance checks the principal itself | Essential for access, but error-prone: an author who forgets `for` acts as the runtime. A default that passes the caller would be safer |
| **More than any plugin platform:** access per command, MCP/HTTP/agent exposure from one flag, durable state, durable jobs, isomorphic hosts | The platform's purpose | Essential; keep |

## 5. What is missing next to plugins

1. **A manifest readable without running code.** VS Code, Eclipse, IntelliJ and Office read it to
   show a unit before loading it, to lazy-load, and for marketplace listings [vsc-contrib],
   [ecl-registry]. The platform needs it for a consent screen ("this fragment adds these commands,
   asks for these rights"), for listing offered fragments, and for #842.
2. **Lazy activation.** Every installed fragment's `contributes` runs when the workspace is
   assembled. Instances are lazy already; the runtime half is not. Matters once apps hold dozens of
   fragments.
3. **Distribution without a rebuild.** Plugins install from a marketplace into a running product.
   A fragment must be in the app's bundle. The Worker Loader binding (`bindings.loader`) is the
   natural path to load a fragment's server half from an archive at run time; #842 covers
   versions and migrations.
4. **A scaffolder.** `yo code`, the IntelliJ template and Figma's template create a working unit in
   one command. Here it is copy, then rename in about ten places (the agent skill does it for agents,
   not for people).
5. **A fast edit-reload loop**, like VS Code's F5 Extension Development Host or Obsidian's
   hot-reload plugin. Check what `apps/template/scripts/run.ts` gives today; a fragment-level
   `dev` that runs the fragment's test application with a page and reloads on change would match.
6. **Enablement conditions.** VS Code's `when` clauses and context keys enable or hide commands by
   state. Menu `when` here only knows file, folder and mount, or the surface in front.
7. **A kernel version range** like `engines.vscode` or Obsidian's `minAppVersion`. A fragment does
   not say which kernel it was built for; this matters as soon as fragments publish apart from the
   platform.
8. **Declarative input limits** (see §4).
9. **Extension points of a fragment's own** were found missing by #891 too; tokens cover most of it
   (a fragment `provide`s, another `requires`), so this is the least urgent.

## 6. Plans of simplification that keep every function

### Plan A: tooling and packaging only (no API change)

- A scaffolder: `pnpm sw new fragment <id>` (and `sw add fragment <id> --app <app>` for the three
  app edits), driven by the same template the agent skill uses.
- Shared presets: `tsconfig` extends one base, `tsdown` and `vitest` take a devkit default, so a
  fragment folder is `package.json`, `README.md`, `src/`, `tests/`.
- Translations in the fragment's package, as a `./l10n` entry with one file per language
  (`l10n/de.json`); the sidecar *kind* stays for translators who release apart.
- Full input limits in the kernel's JSON Schema subset.
- `viewType` takes `title` and `icon`, so a fragment with only A2UI views needs no client half.

**Pros:** cheap, low risk, nothing in the kernel's model changes; removes most of the files and
much of the copy-and-rename; the `./l10n` entry is already decided for publishing.
**Cons:** the number of ideas an author meets barely changes; the four places for code stay.

### Plan B: one declaration per thing, and kv without a server half (kernel API change)

- **One command declaration.** `command(Greet, run, { title, menu: { menu: "view", group, key,
  icon } })`: the title once, the menu item beside its handler. The token stays in `api.ts` as the
  public contract.
- **State from the runtime half.** `f.kv` (and `f.for(caller).kv`): a typed proxy to the fragment
  instance's kv, so a fragment that only keeps a few values writes no `defineServer`. The server
  half remains for work that must run in the instance (SQL, alarms, emitting events, a Worker
  Loader).
- **The caller by default.** Inside a command, `f.server` acts as `scope.caller`; acting as the
  runtime becomes the explicit choice (`f.asRuntime().server`).
- **Jobs without a class for the simple case.** `job(name, async (step, params) => …)` beside the
  command that starts it, turned into the `WorkflowEntrypoint` by the kernel; the class form stays
  for full control.
- Plan A's items included.

**Pros:** hello shrinks from seven source files to about four (`api.ts`, `index.ts`, `commands.ts`,
`views.ts`) and from eighteen concepts to about twelve; the common case reads like a VS Code
command handler while keeping access, exposure, durability and every host; the caller-by-default
change removes a class of access bugs.
**Cons:** a kernel API change across about 35 fragments (mechanical, but large); `f.kv` hides an RPC
behind what looks local, so authors may write chatty code (each `get` a round trip unless batched;
it needs a `transaction`/batch form); two ways to do jobs and state to document.

### Plan C: a manifest generated from the fragment (build step)

- The build writes `fragment.json` from `defineFragment`: id, version, kernel range, title,
  commands (id, title, schema, access, expose), menus, keys, settings, view types, `requires`,
  bindings, assets, locales. `pnpm run docs` already extracts most of this for the README.
- The runtime reads manifests to list offered fragments, show a consent screen, and (later)
  register contributions lazily, loading a fragment's runtime half on its first command or view.
- The archive of #842 carries the manifest; the Worker Loader loads the server half from it.

**Pros:** what every plugin platform has, without a second hand-written source of truth; the base
for distribution, consent and lazy loading.
**Cons:** a second artifact to keep in step (tests must check the manifest equals the fragment);
lazy runtime halves change when `start` runs; worth it only when third-party fragments or very
large apps come.

### Plan D: one place for all of a fragment's code (rejected)

- Run commands, view types and adapters inside the fragment's own instance; the runtime only routes.
  The runtime half and server half become one.

**Pros:** the simplest model to explain ("your fragment is one Durable Object"); no `f.server`.
**Cons:** every adapter call between fragments becomes RPC and wakes an instance (the markdown
outline adapters were put in the runtime precisely to avoid that); the view hub and the workspace
would have to be reachable from every instance; a rewrite of `core.app-runtime` and every fragment;
loses the cheap shared workspace. It trades the author's one-time learning for permanent latency and
cost.

## 7. Does it make sense, and what to do

| | A | B | C | D |
|---|---|---|---|---|
| Functions kept | all | all | all | all, slower |
| Cost | small | medium (kernel + mechanical migration) | medium | very large |
| Risk | low | medium (RPC hidden behind `f.kv`) | low to medium | high |
| What the author gains | fewer files, no hand renaming | fewer ideas, less repetition, safer access | nothing directly; distribution, consent, laziness | one place, but a slower platform |
| When | now | next kernel change, before the first publish freezes the API | with #842 | no |

**Simplifying makes sense**, because the platform's real advantages (one command for every
caller, access, durable state and jobs, every host) do not depend on the repetition and packaging
that make a fragment heavier to write than a plugin. Cost should be spent where it buys reach:

1. **Plan A now.** It removes most of the friction an author meets first, and part of it (the
   `./l10n` entry) is already decided.
2. **Plan B before the first publish of the core set** (statewalker-root#947), since changing
   `command`, `FragmentLink` and jobs after 0.1.0 is a breaking change for every outside fragment.
   Do the caller-by-default change even if the rest waits: it is a correctness fix.
3. **Plan C together with #842**, when there is someone to distribute to.
4. **Keep the four places, but make three of them optional.** A simple fragment should be
   `api.ts` + `index.ts` + commands + views, with a server half, a client half and a Workflow only
   when it needs them. That is the clearest single message for the site's "write a fragment" page.

## 8. Contracts written with a validation library (added 2026-12-20)

**Question** (Mikhail, 2026-12-20): write a command's input, output and errors with a validation
library (zod, Valibot, TypeBox or another), and generate the JSON Schemas (types, limits,
descriptions) and the content of `api.js` / `api.json` from those validators. Also: how can the
library be loaded once, like a peer dependency, so that it is not bundled into and loaded with
every fragment?

**Spike:** `Greet`'s input (`name`, 1 to 100 characters), output (`message`, `count` ≥ 1) and one
error (`name-length`, with `max`) written in each library, then each library's JSON Schema output,
its validation error, the minified gzipped size of that code alone (esbuild, `--platform=neutral`),
and a run in workerd 1.20261217.1 (`compatibilityDate` 2025-09-01) through `fetch`. Versions: zod 4.6.7,
Valibot 1.6.0 with `@valibot/to-json-schema` 1.8.1, TypeBox (`typebox`) 1.4.10, ArkType 3.0.11,
`@cfworker/json-schema` for comparison. Run on 2026-12-20; the files were scratch, not committed.

### 8.1 What the kernel has today

`packages/core.kernel/src/json-schema.ts` is a 49-line "PROTOTYPE" subset: `type`, `description`,
`properties`, `required`, `additionalProperties: false`, `enum`, `items`. A command token declares
only `input`; there is **no output schema and no error schema**. Errors are `throw new Error(text)`.
So the OpenAPI document has untyped responses, MCP tools have no `outputSchema`, and hello checks
lengths and ranges by hand (§4).

### 8.2 The libraries, measured

| | zod 4 (`zod`) | zod 4 (`zod/mini`) | Valibot 1 | TypeBox 1 | ArkType 3 |
|---|---|---|---|---|---|
| JSON Schema from the validator | `z.toJSONSchema(s)`; `io: "input" \| "output"`; targets 2020-12, 07, 04, OpenAPI 3.0 [zod-js] | same | `toJsonSchema(s)` from `@valibot/to-json-schema` (a separate package; default target draft-07, set `target`) | none needed: **a TypeBox schema is a JSON Schema object** | `t.toJsonSchema()`, targets 2020-12 and 07 [ark-22] |
| Standard Schema (`~standard.validate`) | yes | yes | yes | no | yes |
| Standard JSON Schema (`~standard.jsonSchema.input/output`) [std] | yes, built in | yes | through a wrapper, `toStandardJsonSchema(s)` [std-vs] | no [std-vs] | yes, built in [ark-22] |
| `minLength`, `maximum`, `description` in the output | yes (adds `maximum: 2^53-1` to every `z.int()`) | yes | yes | yes, written directly | yes |
| Size, the spike's code, gzipped | **92.6 KB** (the `z` namespace does not tree-shake) | **12.0 KB** | **5.1 KB** with JSON Schema output; **1.4 KB** validation only | **41.9 KB** with `Compile` | **129.4 KB** |
| Runs in workerd (no `eval`) | yes | yes | yes | yes (its JIT falls back to dynamic checks in Workers [tbx]) | yes |
| Gotchas seen | none | API differs from `zod` | two packages; draft-07 by default | not Standard JSON Schema; not Standard Schema | `.describe()` replaces the error message ("must be Who to greet") |
| Accepted by the MCP TypeScript SDK v2 as a tool's `inputSchema`/`outputSchema` [mcp-sdk] | as is | as is | with the wrapper | — (plain JSON Schema through `fromJsonSchema`) | as is |

For comparison, a standalone JSON Schema validator that runs in workerd, `@cfworker/json-schema`,
is **6.5 KB** gzipped and checks every keyword these libraries emit.

All four produce the same JSON Schema for `Greet` (same keywords, same limits, same descriptions);
they differ in size, in how they attach descriptions and in how much they add.

### 8.3 What a contract declares

```ts
// api.ts, written by the author (Valibot shown; any Standard JSON Schema library works)
import * as v from "valibot";
import { commandToken } from "@statewalker/core.kernel";

export const ID = "org.statewalker.hello";
const Name = v.pipe(v.string(), v.minLength(1), v.maxLength(100), v.description("Who to greet"));

export const Greet = commandToken(`${ID}/greet`, {
  expose: ["agent", "mcp"],
  input: v.strictObject({ name: Name }),
  output: v.object({ message: v.string(), count: v.pipe(v.number(), v.integer(), v.minValue(1)) }),
  errors: {
    "name-length": v.pipe(v.object({ max: v.number() }), v.description("The name is empty or too long")),
  },
});
// Greet's argument and result types are inferred: no generic parameters to keep in step.
```

The handler throws a declared error with `fail(Greet, "name-length", { max: 100 })`; the runtime
answers `{ error: { code, message, data } }` with `message` translated from the fragment's
`error.name-length` text. From the same token:

- **OpenAPI**: request body = input, `200` = output, `4xx` = `oneOf` the errors;
- **MCP**: `inputSchema`, `outputSchema` with `structuredContent`, and an error result
  (`isError`) that carries `{ code, data }`;
- **agents**: the same schemas as tool definitions; the limits reach the model, so it stops sending
  empty names;
- **`api.json`** (plan C's manifest, the commands part): id, title, access, expose and the three
  schemas, written by the build, never by hand.

Refinements a library can run but JSON Schema can't say (`.refine()`, transforms, dates) stay out
of contracts: what an agent or an HTTP client sees must be what is checked. Each library throws or
falls back on them when it converts (zod `unrepresentable`, ArkType `fallback`), so the build
fails early.

### 8.4 Loading the library once, not once per fragment

What other platforms do: a VS Code, Obsidian or Figma plugin bundles every library it uses, and
only the host's own API module (`vscode`, `obsidian`) is provided; two extensions using zod carry
two copies. OSGi (Eclipse) shares a library as a bundle that others import by package and version
range. IntelliJ gives each plugin its own class loader, sharing only the platform's libraries.

Where duplication can happen here:

- **Fragments compiled into an app (today).** The app's build (Rolldown, `devkit.app-shell.node`)
  makes one module graph per host, so a library that every fragment imports at the same version is
  already in the bundle **once**. A `peerDependencies` range in each fragment's `package.json` keeps
  pnpm from installing two versions. Nothing else is needed.
- **Fragments loaded at run time** ([runtime-loaded-fragments](runtime-loaded-fragments.md), root
  PR #957): each archive is built alone with every bare import external, resolved against the
  host's **shared modules** (an import map in the page, named modules in a workerd Worker Loader,
  a resolve hook on Node). A validation library can be one of them, or it can be needed only at
  build time.

Four ways, each keeping every function:

| | How | Bytes per fragment at run time | Who picks the library | Cost |
|---|---|---|---|---|
| **S1. Peer dependency, bundled by the app** | `peerDependencies: { "valibot": "^1" }`; the app's build dedupes | 0 extra (one copy per app) | the platform (one library) | nothing; does not cover run-time loading |
| **S2. Shared module of the host** | the host release ships the library as a shared module (import map, workerd module, Node hook); fragments keep it external and declare the range; the manifest lists it, and the host refuses an archive whose range it can't meet | 0 extra; one copy per isolate (runtime facet, page) | the platform, by host release | a library upgrade is a host release; a new library needs a page reload (the import map is fixed at load) |
| **S3. Re-exported by the kernel** | `@statewalker/core.kernel/schema` re-exports the library's builders; the kernel is already shared | 0 extra | the kernel | the library's API becomes the kernel's API: its major versions are the kernel's breaking changes |
| **S4. Build time only** | the library is a `devDependency`; the build evaluates `api.ts` and writes `api.json` and an `api.js` holding plain JSON Schema, plus `api.d.ts` with the inferred types; at run time the kernel checks JSON Schema with its own validator | **0** library bytes; the kernel's validator once (≈ 6.5 KB if it is `@cfworker/json-schema`, less if the kernel's own grows the needed keywords) | **each fragment**, any Standard JSON Schema library, or TypeBox, or plain JSON Schema | a build step that runs `api.ts`; tests run against the source (the kernel accepts a Standard JSON Schema object in tests and development, converting it once) |

S4 also answers the first question best. The JSON Schema is the contract; the library is only how
the author writes it. What runs is what agents, MCP and OpenAPI see, on every host, and a
fragment's server half (its own isolate) carries no validator at all, since commands and adapters
validate in the runtime.

### 8.5 Recommendation

1. **Contracts are JSON Schema at run time; libraries are an authoring tool (S4).** The kernel
   takes a Standard JSON Schema object or plain JSON Schema for `input`, `output` and each entry of
   `errors`; the build turns `api.ts` into plain JSON (`api.js`, `api.json`) and inferred types
   (`api.d.ts`). The kernel's validator grows to the keywords the libraries emit (or takes
   `@cfworker/json-schema`).
2. **Document one library, allow any.** Valibot for the docs and the `create-fragment` skill (the
   smallest, every keyword, Standard JSON Schema through its wrapper); zod 4 equally welcome (the
   one agents write best, built-in Standard JSON Schema). TypeBox works with no conversion; ArkType
   works but is the heaviest and its `.describe()` changes error messages.
3. **Until S4's build step exists, S1:** pick Valibot, a `peerDependency` of the fragments that use
   it, deduplicated by the app's build. Only S2 if run-time loading arrives before S4's build step.
4. **Errors join the contract:** `errors` on the token, `fail(token, code, data)` in the handler,
   translated by `error.<code>`, in OpenAPI and MCP.
5. This is item "full JSON Schema limits" and item "what `api.ts` must export" of
   [statewalker-root#960](https://github.com/statewalker/statewalker-root/issues/960); decide it
   there.

### Sources for §8

- [zod-js] Zod, JSON Schema: https://zod.dev/json-schema (read 2026-12-20)
- [std] Standard Schema and Standard JSON Schema: https://github.com/standard-schema/standard-schema
- [std-vs] "Standard JSON Schema vs JSON Schema": https://dev.to/dzakh/standard-json-schema-vs-json-schema-54fc
- [ark-22] Announcing ArkType 2.2: https://arktype.io/docs/blog/2.2
- [tbx] TypeBox 1.4 README: https://cdn.jsdelivr.net/npm/typebox@1.4.7/readme.md
- [mcp-sdk] MCP TypeScript SDK v2, schema libraries: https://ts.sdk.modelcontextprotocol.io/v2/advanced/schema-libraries

## Checks left open

- What the app's dev loop (`apps/template/scripts/run.ts`) gives a fragment author today, against
  VS Code's F5 host.
- Whether the runtime halves of all fragments share one isolate (as read from `core.app-runtime`),
  which bounds what isolation a third-party fragment gets before a Worker Loader runs it.
- The cost of `f.kv` per call on each host, before plan B commits to it.
