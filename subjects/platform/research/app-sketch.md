# An application on the platform, end to end: Notes with files, markdown and tasks

A design sketch asked for by the human on 2026-12-11, for the spec
[statewalker-root#732](https://github.com/statewalker/statewalker-root/issues/732). It takes the
scenario of [app-runtime-scenario](app-runtime-scenario.md) (three fragments: files, markdown and
tasks) and shows it as one application on today's decisions and code:
- how fragments are declared, published and resolved;
- how they are activated in an app runtime;
- how they use the workspace, its projects and resources;
- how they define adapters and commands;
- what happens at each step of the app runtime's life.

The terms are those of `GLOSSARY.md`, "Platform": Application, Feature (platform), App runtime,
Runtime configuration, Fragment instance, Host, Home, Profile, Principal, Access list. Workspace,
Project and Resource are the porcelain's names (#703, Q1), not the root glossary's repository
terms.

**Snippets are sketches, not working code.** Where a name exists in code, the snippet uses it as it
is; the status column of each snippet says which.

| Mark | Meaning |
|---|---|
| **merged** | on statewalker-platform `main`: commit `20529bd` (statewalker-platform#167, for #733) and commit `6addc8c` (statewalker-platform#169, for #734), both merged on 2026-12-11 |
| **decided** | in an accepted ADR or a grilling answer, not built yet |
| **planned** | a ticket of spec #732 (or another named ticket) builds it |
| **proposed** | written in research or in the proposed naming ADR, not decided |
| **open** | no source decides it; the place where it will be decided is named |
| **sketch** | this note's illustration only: no source names it |

## Sources

Newest first. Where they disagree, the newer one wins: decisions over research, and research over
code that is still to change.

- ADR [app-runtimes-and-fragment-instances](../adr/2026-12-11-app-runtimes-and-fragment-instances.md)
  (accepted 2026-12-11), with the grilling answers on
  [#718](https://github.com/statewalker/statewalker-root/issues/718) (terms),
  [#719](https://github.com/statewalker/statewalker-root/issues/719) (wiring),
  [#721](https://github.com/statewalker/statewalker-root/issues/721) (stored format, features),
  [#722](https://github.com/statewalker/statewalker-root/issues/722) (identity and access) and
  [#723](https://github.com/statewalker/statewalker-root/issues/723) (the ADR).
- The spec [#732](https://github.com/statewalker/statewalker-root/issues/732) and its tickets
  #733 and #734 (closed) and #735–#742 (open), as of 2026-12-11.
- The porcelain grilling record on
  [#703](https://github.com/statewalker/statewalker-root/issues/703#issuecomment-7619391106)
  (Q1–Q15 answered, Q16 open), revised by #718 Q3.
- Research: [app-runtime-scenario](app-runtime-scenario.md) (and its `scenario.mjs`),
  [do-active-runtime-prototypes](do-active-runtime-prototypes.md) (the prototype branch
  `prototype/do-active-runtime`, `prototypes/do-active-runtime/src/`),
  [porcelain-runtime-consolidation](porcelain-runtime-consolidation.md) (D1–D7, proposed) and
  [porcelain-walkthrough](porcelain-walkthrough.md) (revised by the consolidation).
- The **proposed** naming ADR
  [platform-naming-and-layout](../adr/2026-12-10-platform-naming-and-layout.md), to be decided on
  [#712](https://github.com/statewalker/statewalker-root/issues/712). Every name below that comes
  only from it is marked **proposed**.
- Code, statewalker-platform `main` at `6addc8c`: `packages/kernel.core` (`app-runtime.ts`,
  `runtime-configuration.ts`, `feature.ts`, `resolver.ts`, `runtime-records.ts`, `manifest.ts`),
  `packages/workspace.core`, `packages/client.core`, `fragments/system.*`, `apps/template`,
  `apps/files`, `apps/notes`; and what statewalker-platform#169 merged for #734
  (`packages/kernel.core/src/app-runtime-object.ts`, `runtime-settings.ts`, `tests/app-runtime-*.ts`,
  `packages/workspace.core/src/public/types/adaptable.ts`, `adapters-registry.ts`).
- `@statewalker/webrun-files-composite` 0.12.0 (webrun-files `main`): `GuardedFilesApi`,
  `FilteredFilesApi`, `FileGuard`.

## 1. The application and its parts

**Notes** is an application: a code-free template made of one top-level feature plus a brand and a
default layout (ADR point 3). An app runtime created from it is `john-smith/notes`.

```
Application  org.statewalker.app.notes             feature.jsonc with a brand → an application
├── Feature  org.statewalker.feature-files          includes the files and markdown fragments
│   ├── Fragment org.statewalker.fragment-files      resources' content, project folders, file commands
│   └── Fragment org.statewalker.fragment-markdown   a Markdown view of *.md resources, built on files
└── (added later by the user) Feature org.statewalker.feature-tasks
    └── Fragment org.statewalker.fragment-tasks      open tasks per project and per workspace, a counter in its instance

Core fragments (system code, `system.` prefix, always there; not listed in features)
  system.commands  system.security  system.settings  system.l10n  system.profile
  system.workbench system.agents    system.tasks     …
  system.workspace (planned: the platform's workspace and its adapter points)
```

| Part | Kind | Where its code runs | Its own data | Status |
|---|---|---|---|---|
| `org.statewalker.app.notes` | application (top-level feature) | nowhere: code-free | none | **sketch** (the id is the one in #721's example) |
| `org.statewalker.feature-files`, `-feature-tasks` | features | nowhere: code-free | none | **sketch** (ids as in #721's example) |
| `org.statewalker.fragment-files` | fragment | in process, in every process that builds a Workspace | none: it reads the app runtime's mounts | exists as `apps/files/fragments/files` (client only, browser storage); moves to `statewalker-fragment-files` in **planned** #631 |
| `org.statewalker.fragment-markdown` | fragment, `requires` files | in process | none | exists as `apps/files/fragments/markdown` (client only); its move is **planned** in #632 |
| `org.statewalker.fragment-tasks` | fragment, `requires` files and markdown | in process, plus its **fragment instance** | a "completed" counter | **sketch**: the scenario's third fragment, a test fixture (`org.example.fragment-tasks`) in statewalker-platform#169. Its name collides with the glossary's **Task** and with `system.tasks` (the task queue); the name is **open**, kept here only to match the scenario |
| `system.workspace` | core fragment | in process | none | **decided** as a package name (#703 Q14), not built; whether its code lives in it or in a library it wraps is **open** (#703 Q16) |
| `system.commands`, `system.security`, `system.settings`, `system.l10n`, `system.profile` | core fragments | in process | the profile (on the host) | **merged** (private) |

Two decisions shape the whole sketch:

1. **One app runtime defines one workspace** (#718 Q3, ADR point 1): `john-smith/notes` is a
   Durable Object holding the runtime configuration, and the workspace's id is the app runtime's
   id. The user's default app runtime is `workspace://john-smith` (#703, update of 2026-12-11).
2. **A fragment has up to three parts** (#719 point 1, ADR point 5): a manifest (snapshotted in the
   runtime configuration), an in-process module whose `init(ctx)` gets a per-fragment context, and
   an optional fragment instance (its server half, one Durable Object per app runtime).

## 2. Roles

| Role | What it does | What it never does | Where it is decided / built |
|---|---|---|---|
| **Host** and its **catalog** | Holds every fragment and feature version available there. Resolves an app runtime's fragments at create, upgrade and install, and writes `resolved`. Instantiates the app runtime DO class. Owns every link to a fragment instance: creates it on the first call, rebuilds it after any error. Routes `/runtimes/<user>/<name>/…` and nothing else from outside. | Stores stubs, `RpcTarget`s or callbacks across requests; lets anything outside reach a fragment instance. | ADR points 2, 5, 7, 9; host tickets #735 (CellB Node), #737 (workerd), #738 (CellB browser, Bun), #742 (Cloudflare) |
| **App runtime** (the kernel's DO) | Stores the runtime configuration. On wake: loads it, builds the authoritative Workspace, registers lazy stand-ins from the snapshots, activates eager fragments. Gives each fragment a per-fragment context. Serves attach, commands and events. Holds the access list and enforces path rules on its storage. Runs the lifecycle. | Passes itself to fragments; keeps fragment data of its own beyond the files on its mounts. | ADR point 1; class **merged** (#734, `AppRuntime` in `@statewalker/kernel.core/runtime`); inside a DO **planned** (#735) |
| **Per-fragment context** (`ctx`) | A thin facade over the app runtime for one fragment: the workspace, adapter and command registration, extensions, events, settings and l10n scoped to the fragment, and `ctx.call` to its own instance only. Records every registration and undoes them on deactivation. Applies the principal's filter. | Reaches another fragment's instance; outlives the fragment's activation. | #719 point 2; **merged** (`FragmentContext`, #734) |
| **Fragment modules** | *In-process module* (`init(ctx)`): registers adapter factories and command handlers. *Server half*: the fragment instance's class, served through `serveFragment`. *Client half*: views and client-side adapters (local or proxies over commands) in the browser's own Workspace. | Import another fragment's implementation (only its public part: tokens and command ids). | #719 points 1–4; `serveFragment` **planned** (#735, #736); client contexts **planned** (#739) |
| **Fragment instance** | One DO per (app runtime, fragment), `<app runtime>/<fragment id>`: that fragment's data for that app runtime only. Answers calls that carry the envelope and cloneable values. Checks URIs in derived results with `access/check`. | Is routable from outside; calls another instance unless that fragment is in its `requires`. | ADR point 2; **planned** (#735, #736) |
| **Browser client** | Attaches at `/runtimes/<user>/<name>/` with a token, gets the manifests' snapshot, builds its own Workspace from the same tokens, calls commands over HTTP, gets events over a hibernatable WebSocket. | Boots fragments itself (today's `app-shell` boot and `installClient` go). | #719 point 8; **planned** (#739) |
| **Agents** | Act for a user under a narrowed (delegated) Biscuit token; reach commands through their exposures (ADR commands-exposures-and-agents). | Act with more rights than the user. | #722 point 6; **planned** (#740). Agents as clients of an app runtime beyond delegated tokens: **open** (ADR, Consequences) |
| **Principal** | A user or a team, a public-key identity, proven by a Biscuit token scoped to one app runtime; has a role in the access list (owner, editor, viewer). A local, single-user CellB takes the profile's key implicitly. | Is copied into app runtimes as a team membership list. | #722 points 1–3; **planned** (#740) |

## 3. Declare

### 3.1 Fragment manifests

A fragment is a `fragment.jsonc` plus one aspect file per aspect (`fragment.client.jsonc`,
`fragment.server.jsonc` beside the server's `wrangler.jsonc`, `fragment.agent.jsonc`). The manifest
schema and the aspect files are **merged** (`kernel.core`, `manifest.ts`); `requires` maps ids to
semver ranges, `engines.platform` is required.

```jsonc
// fragment-tasks/fragment.jsonc                                         merged schema; sketch content
{
  "$schema": "./node_modules/@statewalker/kernel.core/schemas/fragment.v1.schema.json",
  "id": "org.statewalker.fragment-tasks",
  "version": "0.3.0",
  "name": "Tasks",
  "engines": { "platform": "^0.1.0" },
  "requires": {
    "org.statewalker.fragment-files": "^0.4.0",
    "org.statewalker.fragment-markdown": "^0.2.0"
  },
  "bindings": ["durable-objects"],
  "aspects": { "client": {}, "server": {} }  // server: its fragment instance
}
```

`fragment-files` and `fragment-markdown` have the same shape without `server` (today's
`apps/files/fragments/markdown/fragment.jsonc` is exactly that, at `0.1.0`).

**Contributions.** The decided rule is that adapters are contributed declaratively, on the points
`workspace-adapters`, `project-adapters` and `resource-adapters`, matched by MIME type or path with
a priority (#703 Q6), and that commands are declared once in OpenAPI on the `commands` point (ADR
commands-exposures-and-agents; today's `fragment.client.jsonc` files do this).

```jsonc
// fragment-markdown/fragment.client.jsonc (excerpt)       commands point: merged; adapter point: decided (#703 Q6), not built
{
  "$schema": "./node_modules/@statewalker/kernel.core/schemas/fragment-aspect.v1.schema.json",
  "extensions": [
    { "point": "system.workspace/resource-adapters",
      "data": { "token": "org.statewalker.fragment-markdown/Markdown", "when": { "name": "*.md" } } },
    { "point": "commands",
      "data": { "operation": { "operationId": "outline", "summary": "The headings of a Markdown file" } },
      "reference": { "module": "./index.js", "export": "outline" } },
    { "point": "settings",
      "data": { "title": "Markdown", "schema": { "type": "object", "properties": {
        "lineWrap": { "type": "boolean", "default": true, "scope": "app-runtime" } } } } }
  ]
}
```

- A command's id is `<fragment-id>/<operationId>`: `org.statewalker.fragment-markdown/outline`
  (**merged** convention; menus already name `org.statewalker.hello/greet`).
- A setting declares its scope (`profile`, `app-runtime` or `project`) in the fragment's manifest
  (ADR point 4). In `kernel.core/runtime` (**merged**, #734) the scope is a `scope` field beside
  `default` in the `settings` extension's schema; an undeclared one is `app-runtime`.
- **The contribution snapshot.** The runtime configuration stores, per fragment,
  `snapshot: { commands, adapters, extensions }` (**merged** schema). Today `catalogFragmentOf`
  fills only `extensions` (every aspect file's extensions, tagged with their aspect); `commands` and
  `adapters` stay empty "until manifests declare them" (#733's closing comment). The app runtime of #734
  (**merged**) reads them as `{ "id": … }` and `{ "token", "level", "when": { "name": glob } }`.
  **Open:** how the manifests' `commands` and `*-adapters` extensions map into those two lists, and
  the full condition language (`mime`, nature, priority); #734 and #705 on map #699.

### 3.2 Features and the application

A feature is a `feature.jsonc` (**merged**, `kernel.core/feature.ts`): `includes` (fragments and
features, each with a range and maybe `optional`), `requires` (needed but not included), and
`settings` defaults keyed `<fragment-id>/<key>`. **There is no separate `application.json`:** an
application is a feature with a `brand` (and a default `layout`); `isApplication(feature)` tests
for it.

```jsonc
// feature-files/feature.jsonc                                            merged schema; sketch content
{
  "$schema": "https://statewalker.dev/schemas/feature.v1.schema.json",
  "id": "org.statewalker.feature-files",
  "version": "0.4.0",
  "includes": [
    { "fragment": "org.statewalker.fragment-files", "range": "^0.4.0" },
    { "fragment": "org.statewalker.fragment-markdown", "range": "^0.2.0" }
  ],
  "settings": { "org.statewalker.fragment-files/showHidden": false }
}
```

```jsonc
// feature-tasks/feature.jsonc
{
  "$schema": "https://statewalker.dev/schemas/feature.v1.schema.json",
  "id": "org.statewalker.feature-tasks",
  "version": "0.3.0",
  "includes": [{ "fragment": "org.statewalker.fragment-tasks", "range": "^0.3.0" }],
  "requires": [{ "feature": "org.statewalker.feature-files", "range": "^0.4.0" }]
}
```

```jsonc
// app-notes/feature.jsonc: the application                                   merged schema; sketch content
{
  "$schema": "https://statewalker.dev/schemas/feature.v1.schema.json",
  "id": "org.statewalker.app.notes",
  "version": "1.2.0",
  "includes": [{ "feature": "org.statewalker.feature-files", "range": "^0.4.0" }],
  "settings": { "org.statewalker.fragment-markdown/lineWrap": false },
  "brand": { "name": "Notes", "icon": "./icon.svg" },
  "layout": { "left": ["org.statewalker.fragment-files/explorer"] }
}
```

The `$schema` must end with `feature.v1.schema.json`: the kernel reads the version from the file
name (`readFeatureManifest`).

### 3.3 Public parts: adapter tokens and command ids

Fragments meet only through the porcelain: adapters looked up on Workspace / Project / Resource,
and commands called by id, never by importing another fragment's implementation (#703 Q5;
walkthrough §1). A fragment's public part exports its adapter tokens and command ids.

The token mechanism is not settled:
- **merged** (#734, statewalker-platform#169): `workspace.core` keeps class-keyed adapters and adds
  **id-named tokens**, abstract classes with a static `adapterId` (`<fragment-id>/<name>`), so an
  app runtime can register a stand-in under the id from data alone (`adapterIdOf`);
- **proposed** (D2 of [porcelain-runtime-consolidation](porcelain-runtime-consolidation.md), open
  on #703): one typed token built on `@statewalker/shared-adapters`, with a parent walk.

The snippets use #734's form, the only one in code.

```ts
// @statewalker/fragment-files, "." export (its public part)              merged token form (#734)
export abstract class FileContent {
  static readonly adapterId = "org.statewalker.fragment-files/FileContent";
  abstract read(): Promise<string>;
  abstract write(text: string): Promise<void>;
}
export abstract class Folder {
  static readonly adapterId = "org.statewalker.fragment-files/Folder";
  abstract list(): Promise<string[]>; // paths of the project's files
}
export const FilesCommands = {
  read: "org.statewalker.fragment-files/read",
  write: "org.statewalker.fragment-files/write",
} as const;

// @statewalker/fragment-markdown
export abstract class Markdown {
  static readonly adapterId = "org.statewalker.fragment-markdown/Markdown";
  abstract outline(): Promise<string[]>;
  abstract tasks(): Promise<{ text: string; done: boolean }[]>;
}

// @statewalker/fragment-tasks
export abstract class ProjectTasks {
  static readonly adapterId = "org.statewalker.fragment-tasks/ProjectTasks";
  abstract open(): Promise<{ text: string; path: string }[]>;
}
export abstract class WorkspaceTasks {
  static readonly adapterId = "org.statewalker.fragment-tasks/WorkspaceTasks";
  abstract open(): Promise<{ text: string; path: string }[]>;
  abstract completedCount(): Promise<number>;
}
```

### 3.4 In-process modules: `init(ctx)`

Each module's `init(ctx)` registers adapter factories and command handlers through its
per-fragment context and may return a cleanup (#719 point 2). The `FragmentContext` and
`FragmentModule` types below are **merged** (#734,
`@statewalker/kernel.core/runtime`):

```ts
// kernel.core/src/app-runtime-object.ts (excerpt)                                   merged (#734)
export interface FragmentModule {
  init(ctx: FragmentContext): void | Cleanup | Promise<void | Cleanup>;
}
export interface FragmentContext {
  readonly fragment: { readonly id: string; readonly version: string };
  readonly appRuntime: string;                       // "<user>/<name>"
  readonly workspace: Workspace;                     // the authoritative one
  readonly adapters: { register<T>(level: AdapterLevel, token: AdapterCtor<T>, factory: (host: any) => T | null): () => void };
  readonly commands: {
    register(id: string, handler: CommandHandler): () => void;
    call(id: string, input?: unknown): Promise<unknown>; // activates the command's fragment when needed
  };
  extensions(point: string): readonly RuntimeExtension[];
  readonly events: { on(type: string, listener: (payload: unknown) => void): () => void; emit(type: string, payload?: unknown): void };
  readonly settings: { get<T = unknown>(key: string, options?: { project?: string | Project }): Promise<T | undefined> };
  readonly l10n: { readonly locale?: string; readonly fallback?: string };
  call<T = unknown>(method: string, ...args: unknown[]): Promise<T>; // its own fragment instance only
}
```

The three modules, written against it. They follow #734's test fixtures (`tests/app-runtime-fixtures.ts`) (which reproduce the
scenario), with the real command-id convention:

```ts
// fragment-files/index.ts: the in-process module                                  sketch on #734's API
import { readText, writeText } from "@statewalker/webrun-files";
import { FileContent, Folder, FilesCommands } from "./public.js";

export default {
  init(ctx) {
    const { workspace } = ctx; // built over the app runtime's FilesApi (its mounts)
    ctx.adapters.register("resource", FileContent, (res) => ({
      read: () => readText(workspace.files, res.path),
      write: async (text) => {
        await writeText(workspace.files, res.path, text);
        ctx.events.emit("resource-changed", { path: res.path }); // pushed to attached clients (#735, #739)
      },
    }));
    ctx.adapters.register("project", Folder, (project) => ({
      list: async () => {
        const paths: string[] = [];
        for await (const info of workspace.files.list(project.path, { recursive: true }))
          if (info.kind === "file" && !info.path.includes("/.project/")) paths.push(info.path);
        return paths.sort();
      },
    }));
    ctx.commands.register(FilesCommands.read, async ({ path }) =>
      (await workspace.getResource(path))!.requireAdapter(FileContent).read());
    ctx.commands.register(FilesCommands.write, async ({ path, text }) =>
      (await workspace.getResource(path, true))!.requireAdapter(FileContent).write(text));
    // No cleanup needed: the context undoes every registration on deactivation.
  },
} satisfies FragmentModule;
```

```ts
// fragment-markdown/index.ts: composition in process, on another fragment's adapter
import { FileContent } from "@statewalker/fragment-files"; // public part only
import { Markdown } from "./public.js";

export default {
  init(ctx) {
    ctx.adapters.register("resource", Markdown, (res) => {
      if (!res.path.endsWith(".md")) return null;        // "not applicable": cached, lookup returns null
      const content = res.requireAdapter(FileContent);   // files' adapter, same Workspace, same process
      const lines = async () => (await content.read()).split("\n");
      return {
        outline: async () => (await lines()).filter((l) => l.startsWith("#")).map((l) => l.replace(/^#+\s*/, "")),
        tasks: async () => (await lines()).map((l) => l.match(/^- \[( |x)\] (.*)$/)).filter(Boolean)
          .map(([, done, text]) => ({ text, done: done === "x" })),
      };
    });
    ctx.commands.register("org.statewalker.fragment-markdown/outline", async ({ path }) =>
      (await ctx.workspace.getResource(path))!.requireAdapter(Markdown).outline());
  },
} satisfies FragmentModule;
```

```ts
// fragment-tasks/index.ts: a project and a workspace adapter, a command chain, its own instance
import { FilesCommands, Folder } from "@statewalker/fragment-files";
import { Markdown } from "@statewalker/fragment-markdown";
import { ProjectTasks, WorkspaceTasks } from "./public.js";

export default {
  init(ctx) {
    const { workspace } = ctx;
    const openIn = async (project) => {
      const open = [];
      for (const path of await project.requireAdapter(Folder).list()) {
        const md = (await workspace.getResource(path))?.getAdapter(Markdown); // null for logo.png
        if (md) for (const t of await md.tasks()) if (!t.done) open.push({ text: t.text, path });
      }
      return open;
    };
    ctx.adapters.register("project", ProjectTasks, (project) => ({ open: () => openIn(project) }));
    ctx.adapters.register("workspace", WorkspaceTasks, (ws) => ({
      open: async () => (await Promise.all((await ws.getProjects()).map(openIn))).flat(),
      completedCount: () => ctx.call<number>("completed"),       // its own fragment instance
    }));
    ctx.commands.register("org.statewalker.fragment-tasks/complete", async ({ path, text }) => {
      const before = (await ctx.commands.call(FilesCommands.read, { path })) as string;      // via commands,
      await ctx.commands.call(FilesCommands.write, {                                          // not imports
        path, text: before.replace(`- [ ] ${text}`, `- [x] ${text}`) });
      await ctx.call("increment");
      const project = await workspace.getProject(path.split("/").filter(Boolean)[0]);
      return (await project?.requireAdapter(ProjectTasks).open())?.length;
    });
  },
} satisfies FragmentModule;
```

Two rules show here:
- **Adapters within a process, commands across processes** (D5, built into #719 point 4).
  Markdown reads through files' `FileContent` in the same Workspace; its fragment instance (if it
  had one) would get text, never a link to the files instance.
- **`getAdapter` stays synchronous** (#719 point 9). It returns the adapter, a stand-in, or `null`
  (`workspace.core`'s `Adaptable` returns `null` where the scenario used `undefined`). Only adapter methods
  are async.

### 3.5 The server half: `serveFragment`

The tasks fragment keeps its counter in its fragment instance. Every server half is served by one
platform helper, `serveFragment(FragmentClass)` "or the like" (ADR point 2, #723 Q4): the
fragment's Worker entrypoint receives the instance name and the envelope
`{ principal, appRuntime, role }` from the host, resolves `getByName(<app runtime>/<fragment id>)`
and passes only cloneable values. **Planned** in #735 (one fragment) and #736 (all). Its package,
its exact signature and how the envelope reaches a method are **open** (#735).

```js
// fragment-tasks/server/index.js                                                      sketch (#735)
import { DurableObject } from "cloudflare:workers";
import { serveFragment } from "@statewalker/<package open>"; // the platform helper

export class TasksInstance extends DurableObject {
  // One object per app runtime: "john-smith/notes/org.statewalker.fragment-tasks".
  async increment(envelope) {
    if (envelope.role === "viewer") throw new Error("read only");
    const n = ((await this.ctx.storage.get("completed")) ?? 0) + 1;
    await this.ctx.storage.put("completed", n);
    return n;                                    // cloneable values only
  }
  async completed() {
    return (await this.ctx.storage.get("completed")) ?? 0;
  }
}

// The Worker entrypoint the host calls through a service binding: no fetch route from outside,
// no getByName(<fragment id>) of its own (today's apps/template/fragments/hello/server/index.js
// shows the boilerplate this removes).
export default serveFragment(TasksInstance);
```

```jsonc
// fragment-tasks/wrangler.jsonc: unchanged in kind (ADR fragments-with-wrangler-server-halves)
{
  "name": "org-statewalker-fragment-tasks",
  "main": "server/index.js",
  "compatibility_date": "2025-06-01",
  "durable_objects": { "bindings": [{ "name": "FRAGMENT", "class_name": "TasksInstance" }] },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["TasksInstance"] }]
}
```

What the helper generates is close to the prototype's `FragmentApi` (branch
`prototype/do-active-runtime`, `src/worker.js`), which already took the instance name as an
argument:

```js
// prototype/do-active-runtime: src/worker.js (excerpt)                          prototype code
export class FragmentApi extends WorkerEntrypoint {
  invoke(instance, method, args) {
    return this.env.INSTANCE.getByName(instance).invoke(method, args);
  }
}
```

Instance-to-instance calls are allowed only along `requires` (#719 point 7). Tasks may call the
files or markdown instance by name; files may not call tasks.

### 3.6 The client half

The browser builds its own Workspace from the same manifests and tokens (#719 point 3). A client
adapter is local where its data is in the browser (UI state, rendering, caches) and a proxy over
the app runtime's commands where its data lives there (#719 point 4). Client halves get
per-fragment contexts instead of today's `installClient` singleton (`client.core`) and the
per-id activation branches of `app-shell.browser`'s boot (**planned**, #739). The client context's
shape is **open** (#739); this sketch assumes it mirrors the server one.

```ts
// fragment-files/client/index.ts                                     sketch: client context of #739
import { FileContent, FilesCommands } from "../public.js";

export default {
  init(ctx) {
    // Same token as in the app runtime; here a proxy over the app runtime's commands.
    ctx.adapters.register("resource", FileContent, (res) => ({
      read: () => ctx.commands.call(FilesCommands.read, { path: res.path }),
      write: (text) => ctx.commands.call(FilesCommands.write, { path: res.path, text }),
    }));
    // Views keep their place on the workbench's `views` point (fragment.client.jsonc), as today.
  },
};
```

Markdown's client module can register the same `Markdown` factory as its in-process module: it
composes over the client's `FileContent` proxy, so the outline is computed in the tab and only
text crosses the wire.

## 4. Publish to the catalog

A host's catalog holds every version of every feature and fragment available there (ADR point 3;
glossary, Host). In code it is a `RuntimeCatalog` (**merged**):

```ts
// kernel.core/src/resolver.ts (excerpt)                                                       merged
export interface CatalogFragment {
  readonly manifest: FragmentManifest;
  readonly activation?: FragmentActivation;   // "eager" when the fragment opted in; "lazy" by default
  readonly snapshot?: ContributionSnapshot;   // its contributions, as its manifests declare them
}
export interface RuntimeCatalog {
  readonly features: readonly FeatureManifest[];
  readonly fragments: readonly CatalogFragment[];
}
export function catalogFragmentOf(files: FragmentFiles): CatalogFragment; // from an archive's root files
```

```ts
// A host filling its catalog                                                                 sketch
const catalog: RuntimeCatalog = {
  features: [appNotes, featureFiles, featureTasks].map((text) => readFeatureManifest(text)),
  fragments: archives.map((files) => catalogFragmentOf(files)), // fragment.jsonc, fragment.client.jsonc, …
};
```

- Releases reach npm only through CI (root `CLAUDE.md`, "Rules"); fragment archives are
  content-hashed (`fragment-build.*`, `archiveHash`).
- **Open:** how a host's catalog is filled and updated (from npm, from an archive store, per host
  operator), and how the workerd `.capnp` is generated from it (**planned**, #737).

## 5. Create an app runtime

The user creates `john-smith/notes` from the application. The host resolves the application and the
user's overlay against its catalog and stores the result (ADR point 4; #721 Q1–Q14).
`createAppRuntime` and `resolveRuntime` are **merged**:

```ts
// kernel.core/src/app-runtime.ts                                                              merged
export async function createAppRuntime(
  storage: RuntimeStorage,
  options: { id: string; application?: { id: string; range?: string }; overlay?: RuntimeOverlay; catalog: RuntimeCatalog },
): Promise<RuntimeConfiguration>;
```

```ts
// The host, in the new app runtime's DO                                                      sketch
await createAppRuntime(ctx.storage, {
  id: "john-smith/notes",
  application: { id: "org.statewalker.app.notes" },          // the highest version by default
  overlay: {
    mounts: [{ name: "work", type: "s3", config: { bucket: "acme-work" }, secret: "vault:s3/acme" }],
    projects: [{ name: "notes", root: "mount://local/notes/" }, { name: "work", root: "mount://work/" }],
  },
  catalog,
});
```

It is refused, with nothing stored, when the app runtime already exists, when a secret is not a
`vault:` reference (`RuntimeConfigurationError`), or when resolution fails
(`RuntimeResolutionError` with `code` `conflict` | `missing` | `excluded` and the clashing `paths`).

The **runtime configuration** it stores (key `runtime-configuration`, JSON Schema
`runtimeConfigurationSchemaV1`, `formatVersion: 1`, unknown fields kept):

```jsonc
{
  "$schema": "https://statewalker.dev/schemas/runtime-configuration/1.json",
  "formatVersion": 1,
  "id": "john-smith/notes",
  "application": { "id": "org.statewalker.app.notes", "version": "1.2.0" },   // a reference, never a copy
  "overlay": {                                                                 // the user's changes
    "features":  { "add": [], "exclude": [] },
    "fragments": { "add": [], "exclude": [] },
    "mounts":   [{ "name": "work", "type": "s3", "config": { "bucket": "acme-work" }, "secret": "vault:s3/acme" }],
    "projects": [{ "name": "notes", "root": "mount://local/notes/" }, { "name": "work", "root": "mount://work/" }],
    "settings": {},
    "l10n": { "locale": "fr", "fallback": "en" },
    "access": { "members": [], "rules": [] },                                  // shape: #740
    "consent": {}
  },
  "resolved": {                                                                // host-written
    "features": [
      { "id": "org.statewalker.app.notes", "version": "1.2.0", "via": [], "requiredBy": [] },
      { "id": "org.statewalker.feature-files", "version": "0.4.0", "via": ["org.statewalker.app.notes"], "requiredBy": [] }
    ],
    "fragments": [
      { "id": "org.statewalker.fragment-files", "version": "0.4.2", "placement": "process", "activation": "lazy",
        "via": ["org.statewalker.feature-files"], "requiredBy": [],
        "snapshot": {
          "commands": [{ "id": "org.statewalker.fragment-files/read" }, { "id": "org.statewalker.fragment-files/write" }],
          "adapters": [{ "token": "org.statewalker.fragment-files/FileContent", "level": "resource" },
                       { "token": "org.statewalker.fragment-files/Folder", "level": "project" }],
          "extensions": [] } },
      { "id": "org.statewalker.fragment-markdown", "version": "0.2.1", "placement": "process", "activation": "lazy",
        "via": ["org.statewalker.feature-files"], "requiredBy": [],
        "snapshot": {
          "commands": [{ "id": "org.statewalker.fragment-markdown/outline" }],
          "adapters": [{ "token": "org.statewalker.fragment-markdown/Markdown", "level": "resource", "when": { "name": "*.md" } }],
          "extensions": [ /* its settings page, views, menus … each tagged with its aspect */ ] } }
    ],
    "settings": { "org.statewalker.fragment-files/showHidden": false,
                  "org.statewalker.fragment-markdown/lineWrap": false },     // features' defaults, the application winning
    "installed": { /* the kernel's record per fragment: version, archive, enabled */ }
  }
}
```

- `placement` is `instance` (it has a fragment instance) or `process` (it runs only in the app
  runtime's process): both are in the **merged** schema. `activation` is `lazy` or `eager`.
- Derivable values, such as instance names (`john-smith/notes/org.statewalker.fragment-tasks`),
  are not stored (#721 Q3).
- Projects are listed as roots only; their details stay in `.project/` on the mount (#721 Q9). The
  `mount://` form of `root` is the spec's example; the URI forms (`workspace://`, `project://`,
  `resource://`, `resource+<view>://`) are decided in #703 Q8 and Q12, while `workspace.core`
  still addresses resources by path (`/notes/readme.md`). Mapping one onto the other is **open**
  (#705, #707 on map #699).
- The kernel's install records now live in `resolved.installed` / `resolved.migrations`
  (`createRuntimeRecords`, **merged**); the profile keeps personal settings, layouts, identity keys
  and the vault (#733).

## 6. A client attaches

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser client (app-shell)
  participant H as Host (routing)
  participant R as App runtime DO<br/>john-smith/notes
  B->>H: GET /runtimes/john-smith/notes/attach<br/>Authorization: Biscuit token (scoped to the app runtime)
  H->>R: forward (idFromName("john-smith/notes"))
  R->>R: wake if asleep (§7)
  R->>R: verify the token once, principal = john-smith,<br/>role = owner (access list)
  R-->>B: fragments' snapshot: [{ id, version, snapshot }]
  B->>B: build its own Workspace: load each client module,<br/>init(ctx) with the same tokens (local or proxy adapters)
  B->>H: open WebSocket /runtimes/john-smith/notes/events
  H->>R: hibernatable WebSocket, bound to the principal
  Note over B,R: commands: HTTP POST /runtimes/john-smith/notes/…<br/>events: pushed over the WebSocket
```

- The route `/runtimes/<user>/<name>/…` is the only outside route; fragment instances are not
  routable (ADR point 7). It will be implemented by the platform's ingress Worker (**planned** in
  #735), the same on every host, once
  cellb.dev#447 (**in progress**) removes CellB's host-side routes, including 0.25.0's
  `/runtimes/` route from cellb.dev#443; the app runtime DO behind it is **planned** in #735; the
  client side in #739.
- The token is verified once, at attach, and the principal is bound to the connection (#722
  point 3). A purely local, single-user CellB takes the profile's key implicitly.
- What a client receives at attach is **merged** in #734: `attach()` returns a
  `RuntimeSession` (no identity yet) with the `fragments` snapshot, and, for a client in the same
  process, the authoritative `workspace`, `call` and `on`. The exact paths under `/runtimes/…`
  and the wire format of attach, commands and events are **open** (#735, #739).
- Whether the WebSocket survives the app runtime's sleep, and several tabs or devices on one
  active app runtime, are **open** (ADR, Consequences).

## 7. Wake: lazy stand-ins, eager opt-in

An app runtime wakes on its first request after creation or sleep: a client attaches, an alarm
fires, or an agent calls (ADR point 1). The wake is **merged** in #734 (`AppRuntime.#build`):

1. Load the runtime configuration (`loadRuntimeConfiguration`: migrated forward, validated).
2. Build the authoritative Workspace over the app runtime's files (`new Workspace().setFileSystem(files, id)`).
   The spec routes this through `system.workspace` (**planned**, not in #734's code).
3. For every resolved fragment, register **stand-ins** from its snapshot: a command entry per
   command id, and an adapter factory per adapter token that returns a `Proxy` whose methods
   activate the fragment on first call. No fragment code is loaded and no instance is called.
4. Activate the fragments whose `activation` is `eager` (call their `init(ctx)`).

```mermaid
sequenceDiagram
  autonumber
  participant Rt as Runtime (workerd / CellB / Cloudflare)
  participant R as App runtime DO
  participant S as DO storage
  participant W as Workspace (workspace.core)
  participant E as Eager fragment's module
  Rt->>R: first request after sleep (attach, alarm, agent)
  R->>S: get("runtime-configuration")
  S-->>R: document (formatVersion 1)
  R->>W: new Workspace().setFileSystem(files, "john-smith/notes").open()
  loop each fragment in resolved.fragments
    R->>W: register stand-ins from snapshot<br/>(commands, adapter tokens by level and condition)
  end
  opt activation = "eager"
    R->>E: host.loadModule(id, version) → init(ctx)
    E->>W: ctx.adapters.register / ctx.commands.register
  end
  Note over R,W: no fragment instance is called at wake
```

```ts
// What a host gives the app runtime (kernel.core/runtime)                               merged (#734)
export interface AppRuntimeHost {
  loadModule(id: string, version: string): FragmentModule | Promise<FragmentModule>;
  connect(name: string): InstanceLink | Promise<InstanceLink>;   // a NEW link, asked for on first call and after any error
  readonly profile?: { getSetting(key: string): unknown | Promise<unknown> };
}
export interface InstanceLink { call(method: string, args: readonly unknown[]): Promise<unknown> }

const runtime = new AppRuntime({ id: "john-smith/notes", storage, files, host });
```

```ts
// A host's connect() on workerd or Cloudflare: a service binding to the fragment's Worker   sketch (#735, #742)
connect: (name) => ({
  call: (method, args) =>
    env[serviceBindingOf(fragmentIdOf(name))].invoke(name, envelope, method, args), // cloneable only
}),
```

The prototype measured why lazy is the default: an eager wake made one call per fragment and woke
every instance; the lazy wake made none and took 0–1 ms on every runtime
([do-active-runtime-prototypes](do-active-runtime-prototypes.md)).

## 8. Use

### 8.1 Adapter lookups on Workspace, Project and Resource

```ts
// In the app runtime, or in a test through attach()                                 merged (#734)
const { workspace } = await runtime.attach();
const readme = await workspace.getResource("/notes/readme.md");
await readme!.requireAdapter(Markdown).outline();                         // ["Notes", "Today"]
(await workspace.getResource("/notes/logo.png"))!.getAdapter(Markdown);   // null: the condition *.md fails
(await workspace.getProject("notes"))!.getAdapter(ProjectTasks);      // null before tasks is installed
await workspace.requireAdapter(WorkspaceTasks).completedCount();     // after install; before it, throws "No adapter registered"
```

What happens on the first lookup of `Markdown` after a wake:

```mermaid
sequenceDiagram
  autonumber
  participant C as Caller (command handler, agent, attached client)
  participant Res as Resource /notes/readme.md
  participant Reg as AdaptersRegistry
  participant R as App runtime
  participant M as markdown module
  participant F as files module
  C->>Res: getAdapter(Markdown)  (synchronous)
  Res->>Reg: getFactory("resource", "…fragment-markdown/Markdown")
  Reg-->>Res: stand-in factory (condition *.md holds)
  Res-->>C: Proxy (stand-in)
  C->>Res: await proxy.outline()
  Res->>R: activate markdown
  R->>M: host.loadModule → init(ctx)
  M->>Reg: register real Markdown factory (replaces the stand-in, bumps the revision)
  R->>R: refresh the stored snapshot if markdown registered less than it names
  Res->>M: build the real adapter for this resource
  M->>Res: requireAdapter(FileContent)
  Res-->>M: files' stand-in Proxy
  M->>F: content.read() activates files → init(ctx)
  F-->>M: text
  M-->>C: ["Notes", "Today"]
```

### 8.2 A command chain across fragments

`fragment-tasks/complete` reads and writes through files' commands, not through imports, and
bumps the counter in its own instance:

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser client
  participant R as App runtime
  participant T as tasks module
  participant F as files module
  participant TI as Fragment instance<br/>john-smith/notes/…fragment-tasks
  participant WS as Other attached clients
  B->>R: POST /runtimes/john-smith/notes/… { command: "org.statewalker.fragment-tasks/complete",<br/>input: { path: "/notes/readme.md", text: "buy milk" } }
  R->>R: command entry is a stand-in → activate tasks
  R->>T: handler(input)
  T->>R: ctx.commands.call("…fragment-files/read", { path })
  R->>F: handler (activating files if needed)
  F-->>T: text
  T->>R: ctx.commands.call("…fragment-files/write", { path, text })
  R->>F: handler → FileContent.write → storage
  F->>R: ctx.events.emit("resource-changed", { path })
  R-->>WS: event over the WebSocket
  T->>R: ctx.call("increment")
  R->>R: host link for the instance name (new on first call, rebuilt after an error)
  R->>TI: invoke(name, envelope, "increment", [])  (cloneable values)
  TI-->>T: 1
  T-->>B: 1 (open tasks left in the project)
```

- `ctx.commands.call` reaches any command of the app runtime and activates its fragment when
  needed (#734). Who may call which command, beyond the principal's role, is the command model's
  (ADR commands-exposures-and-agents); a per-fragment allow-list for command calls is not
  specified (**open**).
- A command whose contribution an upgrade removed fails with `ContributionRemoved` and unregisters
  itself (§10).

### 8.3 In-process composition

Markdown over files, and tasks over both, are composed in the app runtime's process: each
module builds its adapters from other fragments' adapters in the same Workspace. Instances
exchange data, never links (#719 point 4). The same factories can run in the browser's Workspace,
where files' `FileContent` is a proxy over commands (§3.6).

### 8.4 A call into a fragment instance

`ctx.call(method, ...args)` reaches only the fragment's own instance, `<app runtime>/<fragment id>`
(#734's context refuses it for a fragment whose `placement` is `process`). The host owns the link: made on
the first call, dropped after any error and made again on the next call, never stored (#719
point 5). Every call carries the envelope `{ principal, appRuntime, role }` (#722 point 3); #734's code
has no identity yet, so its `InstanceLink.call(method, args)` carries none (**planned**, #740).

```mermaid
sequenceDiagram
  autonumber
  participant T as tasks module (ctx)
  participant R as App runtime
  participant H as Host (connect)
  participant EP as tasks Worker entrypoint<br/>(serveFragment)
  participant TI as TasksInstance DO
  T->>R: ctx.call("completed")
  alt no link cached
    R->>H: connect("john-smith/notes/org.statewalker.fragment-tasks")
    H-->>R: InstanceLink (service binding)
  end
  R->>EP: invoke(name, envelope, "completed", [])
  EP->>TI: getByName(name).completed(envelope)
  Note over TI: wakes if asleep, its storage survived
  TI-->>R: 1
  alt the call threw (eviction, abort)
    R->>R: drop the link, the next call connects anew
  end
  R-->>T: 1
```

### 8.5 Events back to the client

`ctx.events.emit(type, payload)` reaches listeners in the app runtime (#734). Attached clients get
events over the hibernatable WebSocket (#719 point 8; **planned** #735, #739). In the scenario a
`resource-changed` event dropped cached adapters; `workspace.core`'s `Adaptable` now drops an adapter when
its token's registration changes (`revisionOf`), and content changes reach clients as events.
**Open:** the event types the platform defines (`resource-changed`, workspace deltas) and their
batching (#703 Q15's "single delta stream" was the walkthrough's; not decided).

### 8.6 Access filtering

Decided on #722 and **planned** in #740:

- The access list in the overlay gives each principal a role: owner, editor or viewer.
- Path rules (principal or role → read, write, hidden, on path patterns) sit in the overlay's
  `access` section and in a project's `.project/access.json`.
- They are enforced in the **storage layer** of the app runtime that holds the data: its composite
  `FilesApi` is wrapped per request with `@statewalker/webrun-files-composite`'s
  `GuardedFilesApi` / `FilteredFilesApi`. Hidden paths are then missing from listings, searches
  and every derived view, because those read through `FileContent`.
- A fragment instance that holds data derived from resources checks the URIs in its results with
  one batched `access/check(principal, uris)` call to its app runtime; the app runtime also drops
  from results any URI the principal can't read.

```ts
// The app runtime, per request: the principal's view of its files              sketch on webrun-files-composite 0.12.0
import { FilteredFilesApi, GuardedFilesApi } from "@statewalker/webrun-files-composite";

function filesFor(files: FilesApi, envelope: Envelope, rules: PathRules): FilesApi {
  const visible = new FilteredFilesApi(files, (path) => !rules.hidden(envelope, path));  // PathFilter
  return new GuardedFilesApi(visible, [
    { operations: ["write", "mkdir", "remove", "move", "copy"],
      check: (path) => envelope.role !== "viewer" && rules.canWrite(envelope, path),     // FileGuard
      message: "Write denied" },
  ]);
}
```

**Open:** the form of path rules (the `rules` array of the overlay's `access` section is untyped
in the merged schema), and how one authoritative Workspace serves several principals at once
(one filtered `FilesApi` per request, but adapters cached per handle). Both belong to #740.

## 9. Install a feature at runtime: tasks enhances projects and the workspace

The user adds `feature-tasks`. Install is an overlay edit, a re-resolution and a save (#721 Q13–Q14;
ADR point 4: resolution runs at create, upgrade and install only). **Planned** in #741; the
operation's name and entry point are **open**.

```ts
// sketch of #741, on merged functions
const config = await loadRuntimeConfiguration(storage);
const overlay = { ...config.overlay,
  features: { ...config.overlay.features,
    add: [...(config.overlay.features?.add ?? []), { id: "org.statewalker.feature-tasks", range: "^0.3" }] } };
const { application, features, fragments, settings } = resolveRuntime(catalog, {
  application: config.application, overlay });          // feature-files is already there; nothing is added for `requires`
await saveRuntimeConfiguration(storage, { ...config, overlay, resolved: { ...config.resolved, features, fragments, settings } });
// then: register tasks' stand-ins in the awake app runtime; clients get the new snapshot
```

After it:
- `ProjectTasks` appears on every project and `WorkspaceTasks` on the workspace. They are built on
  files' `Folder` and markdown's `Markdown`; neither of those fragments changed (the scenario's
  "enhancement").
- Only the owner may install (#722 point 1).
- Consent for the new fragment (Allow, Ask, Block) is asked and stored per app runtime (#722
  point 7).
- How an awake app runtime and its attached clients pick up the new `resolved` section without a
  sleep is **open** (#741, #739).

## 10. Sleep, wake and upgrade

**Sleep.** The runtime evicts the idle app runtime; its in-memory state goes (Workspace,
registrations, links) and its storage stays. Each fragment instance sleeps on its own and keeps its
storage. `AppRuntime.sleep()` drops the in-memory state; the next request wakes it as in §7, and the
tasks counter is read back from the instance.

**Upgrade** is a transition, not a state: the user accepts a newer application or fragment
version, never forced (ADR point 1; #718 Q2). The host recomputes template ⊕ overlay (the overlay
wins), then each changed fragment is activated once to replace its snapshot (#721 Q8; #719
point 6). Instances migrate their data on their next activation.

**Snapshot drift.** Suppose `fragment-files` 0.5.0 drops the `Folder` adapter. Until files is
activated again, the stored snapshot still names it:

```ts
// merged (#734): the stand-in finds no real factory after activation
const folder = project.requireAdapter(Folder);   // still a stand-in from the old snapshot
await folder.list();                             // throws ContributionRemoved("org.statewalker.fragment-files",
                                                 //   "org.statewalker.fragment-files/Folder")
project.getAdapter(Folder);                      // null from now on: the stand-in unregistered itself
// and the stored snapshot drops the entry (#refreshSnapshot)
```

In #734's code the refresh runs after every activation, not only the first after an upgrade. Whether
tasks, which `requires` files `^0.4.0`, may be resolved against files 0.5.0 is the resolver's
range check (it would fail with `conflict`).

## 11. Remove a fragment or a feature

Excluding a feature in the overlay drops everything it brought in that nothing else includes;
fragments that were only "required by" go when nothing needs them; removal is refused while a
fragment is still required (#721 Q13–Q14; **planned** #741). The scenario showed it: removing
markdown is refused while tasks requires it; once tasks is removed, `WorkspaceTasks` is `null`
again and markdown keeps working.

On deactivation the context undoes every registration and runs the cleanup; its contributions
become stand-ins again (#734, `deactivate`). **Open:** what happens to a removed fragment's
instance and its storage within a live app runtime (the kernel's `remove(…, { withData })` calls
the host's `removeData` today; #741 names only the app runtime's removal).

## 12. Export or remove the app runtime

- **Export** (#721 Q7; **planned** #741): the runtime configuration document plus an optional data
  bundle: the owned mounts, and each instance's data through its optional `export` / `import`
  commands. No secret values: only `vault:` references. **Import** creates a new id.
- **Move** to another home goes through export and import (ADR point 7).
- **Remove** (#722 point 8; **planned** #741): an owner only. The app runtime enters the
  **removed** state: hidden, not routable, restorable by an owner for 30 days by default (a host's
  policy can shorten it). An alarm then deletes its fragment instances and their storage. An export
  is offered before removal.

## 13. Packages

"Published" is npm, checked 2026-12-11. Links point at `main` unless the row says otherwise.

| Package | Repository and folder | Exists today | Published | Role in the sketch |
|---|---|---|---|---|
| `@statewalker/kernel.core` | [statewalker-platform `packages/kernel.core`](https://github.com/statewalker/statewalker-platform/tree/main/packages/kernel.core) | yes: manifests, features, resolver, runtime configuration (#167) | no, private; publishing the kernel family is [#644](https://github.com/statewalker/statewalker-root/issues/644) | catalog, resolution, `createAppRuntime`, the stored document |
| `@statewalker/kernel.core/runtime` (entry) | [statewalker-platform `packages/kernel.core/src/runtime.ts`](https://github.com/statewalker/statewalker-platform/blob/main/packages/kernel.core/src/runtime.ts) | yes: [statewalker-platform#169](https://github.com/statewalker/statewalker-platform/pull/169) for [#734](https://github.com/statewalker/statewalker-root/issues/734) | no, private (#644) | `AppRuntime`, `FragmentContext`, stand-ins, `ContributionRemoved` |
| `@statewalker/workspace.core` | [statewalker-platform `packages/workspace.core`](https://github.com/statewalker/statewalker-platform/tree/main/packages/workspace.core) | yes; id-named tokens merged (#734), not yet released | yes, 0.9.0 | Workspace, Project, Resource, `AdaptersRegistry` |
| `@statewalker/system.workspace` | statewalker-platform `fragments/system.workspace` | no: decided as a name (#703 Q14), library or fragment split open (#703 Q16) | no | the platform's workspace and its `*-adapters` points |
| `@statewalker/system.commands`, `system.security`, `system.settings`, `system.l10n`, `system.profile`, `system.agents`, `system.tasks` | [statewalker-platform `fragments/`](https://github.com/statewalker/statewalker-platform/tree/main/fragments) | yes | no, private | the core fragments the workspace fronts |
| `@statewalker/client.core` | [statewalker-platform `packages/client.core`](https://github.com/statewalker/statewalker-platform/tree/main/packages/client.core) | yes (`installClient` singleton) | no, private | becomes per-fragment client contexts ([#739](https://github.com/statewalker/statewalker-root/issues/739)) |
| `@statewalker/app-shell.browser`, `app-shell.node` | [statewalker-platform `packages/app-shell.browser`](https://github.com/statewalker/statewalker-platform/tree/main/packages/app-shell.browser), [`app-shell.node`](https://github.com/statewalker/statewalker-platform/tree/main/packages/app-shell.node) | yes (boot fragments themselves) | no, private | attach instead of boot ([#739](https://github.com/statewalker/statewalker-root/issues/739)) |
| `@statewalker/host-cloudflare.core` | [statewalker-platform `packages/host-cloudflare.core`](https://github.com/statewalker/statewalker-platform/tree/main/packages/host-cloudflare.core) | yes (a Worker per fragment) | no, private | the app runtime Worker with service bindings ([#742](https://github.com/statewalker/statewalker-root/issues/742)) |
| `serveFragment` (package open) | open | no: [#735](https://github.com/statewalker/statewalker-root/issues/735), [#736](https://github.com/statewalker/statewalker-root/issues/736) | no | every server half's entrypoint |
| `@statewalker/files.core` | [statewalker-platform `packages/files.core`](https://github.com/statewalker/statewalker-platform/tree/main/packages/files.core) | yes | no; publishing is [#626](https://github.com/statewalker/statewalker-root/issues/626) | the resource model under the porcelain (mounts, mount types; #703 Q11) |
| `@statewalker/fragment-files` | today [statewalker-platform `apps/files/fragments/files`](https://github.com/statewalker/statewalker-platform/tree/main/apps/files/fragments/files) (a folder, no package); planned repository `statewalker-fragment-files` ([#631](https://github.com/statewalker/statewalker-root/issues/631)) | as a folder | no | `FileContent`, `Folder`, file commands |
| `@statewalker/fragment-markdown` | today [statewalker-platform `apps/files/fragments/markdown`](https://github.com/statewalker/statewalker-platform/tree/main/apps/files/fragments/markdown); moves in [#632](https://github.com/statewalker/statewalker-root/issues/632) | as a folder | no | `Markdown` on `*.md` |
| `@statewalker/fragment-tasks` | none | no: this sketch and #734's test fixture only; no ticket | no | `ProjectTasks`, `WorkspaceTasks`, its instance |
| `@statewalker/webrun-files` | [webrun-files `packages/webrun-files`](https://github.com/statewalker/webrun-files/tree/main/packages/webrun-files) | yes | yes, 0.12.0 | `FilesApi`, `readText`, `writeText` |
| `@statewalker/webrun-files-composite` | [webrun-files `packages/webrun-files-composite`](https://github.com/statewalker/webrun-files/tree/main/packages/webrun-files-composite) | yes | yes, 0.12.0 | `GuardedFilesApi`, `FilteredFilesApi` for path rules |
| `@statewalker/webrun-files-mem` | [webrun-files `packages/webrun-files-mem`](https://github.com/statewalker/webrun-files/tree/main/packages/webrun-files-mem) | yes | yes, 0.12.0 | in-memory files in the seam-1 harness |
| `@statewalker/shared-adapters` | [statewalker-shared `packages/shared-adapters`](https://github.com/statewalker/statewalker-shared/tree/main/packages/shared-adapters) | yes | yes, 0.1.4 | the base of D2's proposed tokens (open on #703) |
| `@statewalker/webrun-biscuit` | [webrun-capabilities `packages/webrun-biscuit`](https://github.com/statewalker/webrun-capabilities/tree/main/packages/webrun-biscuit) | yes | yes, 0.3.1 | Biscuit tokens for principals and agents ([#740](https://github.com/statewalker/statewalker-root/issues/740)) |
| `@statewalker/cellb` | [cellb.dev `packages/cellb`](https://github.com/statewalker/cellb.dev/tree/main/packages/cellb) | yes; host-side routes removed in favour of an ingress Worker in [cellb.dev#447](https://github.com/statewalker/cellb.dev/issues/447) (in progress) | yes, 0.25.0 | the CellB host in the browser and on Node or Bun |

The proposed naming ADR (#712) keeps these names; it adds kinds and folders (integration fragments
in their own `statewalker-fragment-<name>` repositories, applications as `{name}.app` under
`apps/`). The fragment package rule itself (`@statewalker/fragment-<name>`, id
`org.statewalker.fragment-<name>`) is already decided by the platform ADR
[platform-project-and-fragment-repositories](../adr/2026-11-19-platform-project-and-fragment-repositories.md).
How an application's `feature.jsonc` is packaged (an `apps/<name>` package, a catalog entry) is
**open** (#712).

## 14. What is decided, merged, in progress and open

**Decided** (ADR [app-runtimes-and-fragment-instances](../adr/2026-12-11-app-runtimes-and-fragment-instances.md)
and the grillings it rests on):
- app runtime, its states and its name `<user>/<name>`; one workspace per app runtime (points 1,
  #718);
- fragment instances `<app runtime>/<fragment id>`, reached only by the host through
  `serveFragment` (point 2, #723 Q4);
- applications and features as code-free catalog entries (point 3, #721 Q10–Q15);
- the runtime configuration with overlay and `resolved`, resolution at create, upgrade and install
  only, setting scopes and precedence (point 4, #721);
- the wiring: per-fragment contexts, lazy stand-ins with eager opt-in, one Workspace per process,
  adapters in process and commands across, host-owned links, `requires`-only instance calls,
  `ContributionRemoved`, synchronous `getAdapter` (point 5, #719);
- identity and access: principals, Biscuit tokens verified at attach, the envelope, owner / editor
  / viewer, path rules in the storage layer, `access/check`, narrowed agent tokens, consent per app
  runtime, the 30-day removal window (point 6, #722);
- routing at `/runtimes/<user>/<name>/…`, homes and the route table per app runtime, move through
  export and import (point 7); the supported runtimes (point 8); no data migration (point 10);
- the porcelain's names, its URIs, declarative adapter points and setting scopes (#703 Q1–Q15,
  with Q2 and Q13 revised by #718 Q3).

**Merged:** the runtime configuration, `feature.jsonc`, `resolveRuntime`, `createAppRuntime`, and
the install records in `resolved` (#733, statewalker-platform#167).

Also **merged** (#734, statewalker-platform#169): `AppRuntime` with wake, sleep, per-fragment
contexts, stand-ins, `ContributionRemoved`, setting precedence; id-named adapter tokens in
`workspace.core`.

**In progress** (update, 2026-12-11): CellB's hosts stop routing URL paths and pass every request
to an ingress Worker (cellb.dev#447, pull request cellb.dev#448, open; it supersedes the 0.25.0
route of cellb.dev#443). The CellB Node tracer (#735) is claimed and blocked by cellb.dev#447 for
its CI job.

**Planned:** `serveFragment`, the platform's ingress Worker (the same on every host) and the CellB
Node tracer (#735); every server half moved (#736); workerd (#737); CellB browser and Bun (#738);
client attach (#739); identity and access (#740); lifecycle operations (#741); Cloudflare (#742).

**Open**, and where each is decided:

| Open point | Where |
|---|---|
| How manifests declare the snapshot's `commands` and `adapters`, and the adapter condition language (MIME type, nature, priority) | #734; #705 on map #699 |
| The adapter token mechanism: #734's class with `adapterId`, or D2's `shared-adapters` token; `null` or `undefined` for "not applicable" | #703 (D2) |
| Whether the porcelain's code lives in `system.workspace` or in a library it wraps; D1–D7 | #703 (Q16, D1–D7) |
| Package names and layout (the proposed naming ADR) | #712 |
| `serveFragment`'s package, signature, and how the envelope reaches a method | #735 |
| The client context's shape and how client modules are loaded at attach | #739 |
| Attach, command and event wire formats; the event types and their batching | #735, #739 |
| Path-rule form; serving several principals from one authoritative Workspace | #740 |
| Install, remove and upgrade entry points; picking up a new `resolved` while awake; a removed fragment's instance data | #741 |
| URI forms (`resource://…`) against `workspace.core`'s paths | #705, #707 on map #699 |
| The `fragment-tasks` name (it collides with the glossary's Task and `system.tasks`) | not filed; whoever builds such a fragment |
| How a host's catalog is filled and updated | not filed; #737 for workerd's generated `.capnp` |
| Fragment URLs, `.well-known` discovery and peer exposure under an app runtime | ADR, Consequences (map #715, "Not yet specified") |
| Agents as clients of an app runtime beyond delegated tokens | ADR, Consequences |
| A client's WebSocket across the app runtime's sleep; several tabs or devices on one app runtime | ADR, Consequences |
| Data shared across a user's app runtimes beyond the profile; upgrading a fragment used by several active app runtimes; the cost of many sleeping app runtimes; a browser-only CellB holding the app runtime in the tab | ADR, Consequences |
