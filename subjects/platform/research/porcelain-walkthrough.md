# The porcelain layer, walked through: from an application's definition to removing a plug-in

> **Revised by** [porcelain-runtime-consolidation](porcelain-runtime-consolidation.md) (2026-12-11): views have no adapters of their own; adapter keys build on `shared-adapters`; every aspect activates as `init(ctx)`.

A design walkthrough for
[Platform API review: where the porcelain layer sits and which services the workspace owns](https://github.com/statewalker/statewalker-root/issues/703)
(map [#699](https://github.com/statewalker/statewalker-root/issues/699)), 2026-12-10. It follows the
human's layering of 2026-12-10 and the answers to Q1–Q15 on #703 ([grilling record](https://github.com/statewalker/statewalker-root/issues/703#issuecomment-7619391106); Q16 open). Names follow today's proposed
naming ([ADR proposal](../adr/2026-12-10-platform-naming-and-layout.md)); #712 may rename them, and
the shapes stay. Code is a sketch of the intended API, not the current one: manifest shapes and
command ids follow what the kernel accepts today (`fragment.jsonc`, `fragment.client.jsonc`,
`<fragment-id>/<command>`); `activate(ctx)` and the adapter tokens are proposed.

## 1. The layers

| Layer | Package | Knows about | Holds |
|---|---|---|---|
| **1. Notions** | `@statewalker/workspace.core` (library) | nothing else on the platform | the types *Workspace*, *Project*, *Resource*, *Adapter*, the adapter registry, workspace URIs and their resolving |
| **2. The platform's workspace** | `@statewalker/system.workspace` (core fragment) | layer 1, the kernel, the other core fragments | *the* workspace of the signed-in user; the `workspace-adapters`, `project-adapters` and `resource-adapters` extension points; the platform's own adapters (commands, settings, vault, l10n, access) |
| **3. Domain fragments** | `@statewalker/fragment-files`, `@statewalker/fragment-markdown`, a third-party plug-in… | layers 1 and 2, and the public part of the fragments they require | domain adapters (files, Markdown, tables), domain commands, views, and extension points of their own |

Three rules hold the layers apart:

1. **Layer 1 has no dependency** on the kernel, the core fragments, React or any storage. A test, a
   Node script or another platform can build a workspace from it alone.
2. **A fragment's public part is its package's `.` export**: types, adapter tokens and command
   references, with no side effects and no React. Other fragments import it to *talk to* the
   fragment. Its `./client` (and `./server`) export is the implementation, which only the kernel
   loads.
3. **Fragments meet at run time only through the porcelain**: adapters looked up on a workspace, a
   project or a resource, and commands called by id. Never by importing another fragment's
   implementation.

## 2. Layer 1: the notions (`workspace.core`)

### Adapter tokens

An adapter is looked up by a **token**: a string id carrying a TypeScript type. A token rather than
a class, because two fragments loaded as separate bundles would otherwise hold two copies of the
same class, and the lookup would miss.

```ts
// workspace.core: adapters
export interface AdapterToken<T> {
  readonly id: string; // "<fragment-id>/<name>", unique across the platform
  readonly __type?: T; // phantom: carries T for the compiler only
}

export function defineAdapter<T>(id: string): AdapterToken<T> {
  return Object.freeze({ id }) as AdapterToken<T>;
}

export interface Adaptable {
  /** The adapter, or undefined when nobody provides it for this object. */
  getAdapter<T>(token: AdapterToken<T>): Promise<T | undefined>;
  /** The adapter, or an error naming the token. */
  requireAdapter<T>(token: AdapterToken<T>): Promise<T>;
  /** Which adapters this object offers now (for "Open With", agents, debugging). */
  listAdapters(): readonly AdapterInfo[];
}
```

### Workspace, Project, Resource

```ts
// workspace.core: the three handles. All of them are Adaptable.
export interface Workspace extends Adaptable {
  readonly uri: WorkspaceUri; // workspace://john-smith
  readonly user: UserRef; // who this workspace is for
  projects(): AsyncIterable<Project>;
  getProject(name: string): Promise<Project | undefined>;
  /** Resolve any workspace URI: a project, a resource, or a view of a resource. */
  resolve(uri: string): Promise<Project | Resource | ResourceView | undefined>;
  /** Changes below this workspace, batched (Q15's single delta stream). */
  observe(listener: (delta: WorkspaceDelta) => void): () => void;
}

export interface Project extends Adaptable {
  readonly uri: ProjectUri; // project://notes
  readonly workspace: Workspace;
  readonly natures: readonly string[]; // from the project's record (#706)
  getResource(path: string): Promise<Resource | undefined>;
}

export interface Resource extends Adaptable {
  readonly uri: ResourceUri; // resource://notes/docs/readme.md
  readonly project: Project;
  readonly path: string; // "docs/readme.md"
  /** A typed view of this resource, addressable: resource+markdown://notes/docs/readme.md */
  view(name: string, params?: Record<string, string>): ResourceView;
}

/** An address plus parameters; its adapters are its resource's (see the consolidation note, §1). */
export interface ResourceView extends Adaptable {
  readonly uri: string; // resource+markdown://notes/docs/readme.md
  readonly resource: Resource;
  readonly name: string; // "markdown"
  readonly params: Readonly<Record<string, string>>; // ?w=320&h=320
}
```

### Who provides adapters

Each handle asks a registry of **adapter factories**. Several factories may serve one token, and
the highest priority that accepts the object wins (#702: VS Code's priorities, Eclipse's factories).

```ts
// workspace.core: the registry, independent of how factories get registered
export interface AdapterFactory<T, H extends Adaptable = Adaptable> {
  readonly token: AdapterToken<T>;
  readonly priority?: number; // default 0
  /** Which handles it serves: a MIME type, a path pattern, a nature, or a test. */
  readonly when?: AdapterCondition;
  create(handle: H): T | undefined | Promise<T | undefined>;
}

export interface AdapterRegistry {
  register(level: "workspace" | "project" | "resource", factory: AdapterFactory<unknown>): () => void;
}

export function createWorkspace(options: {
  uri: WorkspaceUri;
  user: UserRef;
  registry: AdapterRegistry;
  roots: ProjectRoots; // where the declared projects are (layer 2 supplies them)
}): Workspace;
```

Layer 1 knows no file system. Even "the bytes of a resource" are an adapter that some layer-3
fragment registers. So a test can run a workspace with in-memory adapters only:

```ts
// a unit test of a Markdown adapter, with nothing but workspace.core
const registry = createAdapterRegistry();
registry.register("resource", { token: Text, create: () => ({ read: async () => "# Hello" }) });
registry.register("resource", markdownFactory); // the factory under test
const ws = createWorkspace({ uri: "workspace://test", user: anonymous, registry, roots: memoryRoots(["notes"]) });
const md = await (await ws.resolve("resource://notes/a.md"))!.requireAdapter(Markdown);
expect((await md.headings())[0].text).toBe("Hello");
```

### URIs

`workspace.core` parses and prints the forms decided in Q12:

```ts
parseWorkspaceUri("resource+image://notes/assets/photo.jpg?w=320&format=png");
// → { kind: "view", view: "image", project: "notes", path: "assets/photo.jpg",
//     params: { w: "320", format: "png" }, workspace: undefined /* short form */ }
toAbsolute("resource://notes/a.md", "workspace://john-smith");
// → "resource://john-smith/notes/a.md" (the full form, for links that leave the workspace)
```

## 3. Layer 2: the platform's workspace (`system.workspace`)

`system.workspace` is the thirteenth core fragment. It is always installed, and activates right
after `system.commands`, `system.profile`, `system.security`, `system.settings` and `system.l10n`,
whose services it fronts.

### Its manifest: three extension points

```jsonc
// fragments/system.workspace/fragment.jsonc
{
  "id": "system.workspace",
  "version": "0.1.0",
  "name": "Workspace",
  "requires": ["system.commands", "system.profile", "system.security", "system.settings", "system.l10n"],
  "aspects": { "client": {}, "server": {} }
}
```

```jsonc
// fragments/system.workspace/fragment.client.jsonc
{
  "extensionPoints": [
    { "id": "workspace-adapters", "schema": "./schemas/adapter-contribution.json" },
    { "id": "project-adapters",   "schema": "./schemas/adapter-contribution.json" },
    { "id": "resource-adapters",  "schema": "./schemas/adapter-contribution.json" }
  ]
}
```

An **adapter contribution** is data plus a lazy reference. The kernel can list it before the
contributing fragment's code is loaded, as Eclipse's `adapters.exsd` does:

```jsonc
{
  "point": "system.workspace/resource-adapters",
  "data": {
    "token": "org.statewalker.fragment-markdown/markdown",
    "view": "markdown",               // also served as resource+markdown://…
    "when": { "mime": ["text/markdown"] },
    "priority": 10
  },
  "reference": { "module": "./index.js", "export": "markdownAdapterFactory" }
}
```

### Its public part: the global workspace and the platform's adapters

```ts
// @statewalker/system.workspace, "." export (types and tokens only, no side effects)
import { defineAdapter, type Workspace } from "@statewalker/workspace.core";

/** The signed-in user's workspace. Resolves once system.workspace is active. */
export declare function getWorkspace(): Promise<Workspace>;

/** Workspace-level adapters system.workspace itself provides, fronting the core fragments (Q3). */
export const Commands = defineAdapter<WorkspaceCommands>("system.workspace/commands");
export const Settings = defineAdapter<ScopedSettings>("system.workspace/settings"); // system.settings
export const Vault    = defineAdapter<ScopedVault>("system.workspace/vault");       // system.profile
export const Access   = defineAdapter<AccessRights>("system.workspace/access");     // system.security
export const L10n     = defineAdapter<Localizer>("system.workspace/l10n");          // system.l10n

/** A command, typed. Fragments export these for their own commands. */
export interface CommandRef<I, O> { readonly id: string; readonly __io?: [I, O] }
export const defineCommand = <I, O>(id: string): CommandRef<I, O> => ({ id }) as CommandRef<I, O>;

export interface WorkspaceCommands {
  call<I, O>(command: CommandRef<I, O>, input: I, options?: { signal?: AbortSignal }): Promise<O>;
  /** Register a handler. Only the fragment that declares the command may. */
  handle<I, O>(command: CommandRef<I, O>, handler: (input: I, ctx: CallContext) => Promise<O>): () => void;
}
```

Settings and the vault are the same adapters at the project level, which the two scopes of Q15
need. A project value overrides the workspace value:

```ts
const settings = await project.requireAdapter(Settings);
await settings.get("org.statewalker.fragment-files/showHidden"); // project value, else workspace value
```

### What it does on activation

```ts
// fragments/system.workspace/client/index.ts (the implementation; only the kernel loads it)
export async function activate(ctx: ActivationContext) {
  const user = await ctx.services.security.currentUser(); // "john-smith"
  const registry = createAdapterRegistry();

  // 1. Its own adapters, fronting the core fragments.
  registry.register("workspace", { token: Commands, create: () => commandsFront(ctx.services.commands) });
  registry.register("workspace", { token: Settings, create: () => settingsFront(ctx.services.settings, "workspace") });
  registry.register("project",   { token: Settings, create: (p) => settingsFront(ctx.services.settings, p.uri) });
  registry.register("workspace", { token: Vault,    create: () => vaultFront(ctx.services.profile) });
  registry.register("workspace", { token: Access,   create: () => accessFront(ctx.services.security, user) });
  registry.register("workspace", { token: L10n,     create: () => l10nFront(ctx.services.l10n) });

  // 2. Every contribution to its three points, now and as fragments come and go.
  const offs = ["workspace", "project", "resource"].map((level) =>
    ctx.extensions.observe(`${level}-adapters`, (contributions) =>
      registry.replace(level, contributions.map(toLazyFactory)) // loads the module on first use
    ),
  );

  // 3. The workspace itself: one per user (Q2), with the projects declared in the profile (Q7).
  const workspace = createWorkspace({ uri: `workspace://${user.handle}`, user, registry, roots: profileRoots(ctx) });
  publishWorkspace(workspace); // getWorkspace() resolves from here on

  return () => { offs.forEach((off) => off()); unpublishWorkspace(); };
}
```

## 4. Layer 3: the files fragment

`fragment-files` gives resources their bytes and their folder structure. It also owns the
explorer, the file commands and the `editors` point. Its storage comes from the resource model
library (URIs to mounts, the mount table, the storage-type contract), which sits under the
porcelain: suggestion 4 of the [naming comparison](platform-naming-alternatives.md).

### Its public part: what other fragments import

```ts
// @statewalker/fragment-files, "." export
import { defineAdapter } from "@statewalker/workspace.core";
import { defineCommand } from "@statewalker/system.workspace";

/** A resource's content. Served for every resource on a mounted storage. */
export interface FileContent {
  stat(): Promise<{ size: number; modified: number; mime: string } | undefined>;
  read(): ReadableStream<Uint8Array>;
  readText(): Promise<string>;
  write(content: ReadableStream<Uint8Array> | string): Promise<void>;
}
export const FileContent = defineAdapter<FileContent>("org.statewalker.fragment-files/content");

/** A folder's entries (a project, or a resource that is a folder). */
export interface Folder {
  list(): AsyncIterable<{ name: string; kind: "file" | "folder"; uri: string }>;
}
export const Folder = defineAdapter<Folder>("org.statewalker.fragment-files/folder");

/** The workspace's mounts (browser storage, S3, peers), at the workspace level. */
export const Mounts = defineAdapter<MountTable>("org.statewalker.fragment-files/mounts");

/** Its commands, typed. The OpenAPI document declares the same ids. */
export const FilesCommands = {
  open:   defineCommand<{ uri: string; editor?: string }, void>("org.statewalker.fragment-files/open"),
  create: defineCommand<{ parent: string; name: string; content?: string }, { uri: string }>("org.statewalker.fragment-files/create"),
  rename: defineCommand<{ uri: string; name: string }, { uri: string }>("org.statewalker.fragment-files/rename"),
  remove: defineCommand<{ uri: string }, void>("org.statewalker.fragment-files/remove"),
};

/** What an editor contributes to the `editors` point, and the view it then receives. */
export interface EditorContribution { id: string; title: string; mime: string[]; priority?: number }
export interface EditorProps { resource: Resource; dirty(value: boolean): void }
```

### Its manifest: contributions to the workspace, and a point of its own

```jsonc
// fragment-files/fragment.client.jsonc (excerpt)
{
  "extensionPoints": [
    { "id": "editors",     "schema": "./schemas/editor.json" },
    { "id": "mount-types", "schema": "./schemas/mount-type.json" }
  ],
  "extensions": [
    { "point": "system.workspace/workspace-adapters",
      "data": { "token": "org.statewalker.fragment-files/mounts" },
      "reference": { "module": "./index.js", "export": "mountsFactory" } },
    { "point": "system.workspace/project-adapters",
      "data": { "token": "org.statewalker.fragment-files/folder" },
      "reference": { "module": "./index.js", "export": "folderFactory" } },
    { "point": "system.workspace/resource-adapters",
      "data": { "token": "org.statewalker.fragment-files/content", "view": "text" },
      "reference": { "module": "./index.js", "export": "contentFactory" } },
    { "point": "system.workbench/views",
      "data": { "id": "explorer", "title": "Explorer", "zone": "left", "icon": "folder" },
      "reference": { "module": "./index.js", "export": "ExplorerView" } }
  ]
}
```

Its commands are declared once in OpenAPI (ADR commands-exposures-and-agents), with an `mcp`
exposure, so an agent can call them too:

```yaml
# fragment-files/commands.openapi.yaml (excerpt)
paths:
  /open:
    post:
      operationId: open # → org.statewalker.fragment-files/open
      x-exposures: [agent, mcp]
      requestBody: { content: { application/json: { schema: { $ref: "#/components/schemas/OpenInput" } } } }
```

### Its implementation: the factories and the command handlers

```ts
// fragment-files/client/index.ts
import { getWorkspace, Commands, Access } from "@statewalker/system.workspace";
import { FileContent, FilesCommands, Mounts } from "../src/index.js"; // its own public part

export const contentFactory: AdapterFactory<FileContent, Resource> = {
  token: FileContent,
  async create(resource) {
    const ws = resource.project.workspace;
    const access = await ws.requireAdapter(Access);
    if (!(await access.can("read", resource.uri))) return undefined; // Q5/#704: invisible, not denied later
    const mounts = await ws.requireAdapter(Mounts);
    return fileContentOn(mounts.locate(resource.uri)); // storage URI stays below the porcelain
  },
};

export async function activate(ctx: ActivationContext) {
  const ws = await getWorkspace();
  const commands = await ws.requireAdapter(Commands);
  const editors = ctx.extensions.get("editors"); // only the owner reads its own point

  const off = [
    commands.handle(FilesCommands.open, async ({ uri, editor }) => {
      const resource = await ws.resolve(uri);
      if (!resource) throw new CommandError("not-found", uri);
      const chosen = editor ?? pickEditor(editors.list(), await mimeOf(resource)); // highest priority
      await commands.call(WorkbenchCommands.openView, { view: chosen.view, input: { uri } });
    }),
    commands.handle(FilesCommands.create, async ({ parent, name, content }) => {
      const folder = await (await ws.resolve(parent))!.requireAdapter(Folder);
      return { uri: await folder.create(name, content ?? "") };
    }),
    // rename, remove …
  ];
  return () => off.forEach((dispose) => dispose());
}
```

## 5. Layer 3: the Markdown fragment, built on the files fragment

`fragment-markdown` **requires** `fragment-files` and **imports its public part**. It enhances it in
three ways:

1. It adds a **view of a resource** (`markdown`: headings, links, the AST) as a resource adapter.
2. It contributes an **editor** to the files fragment's `editors` point.
3. It opens a point of its own, `fence-renderers`, so that *other* fragments can render code
   fences such as ```` ```csv ```` in the preview.

```jsonc
// fragment-markdown/fragment.jsonc
{ "id": "org.statewalker.fragment-markdown", "version": "0.2.0",
  "requires": [{ "id": "org.statewalker.fragment-files", "range": "^0.1.0" }],
  "aspects": { "client": {} } }
```

```jsonc
// fragment-markdown/fragment.client.jsonc (excerpt)
{
  "extensionPoints": [{ "id": "fence-renderers", "schema": "./schemas/fence-renderer.json" }],
  "extensions": [
    { "point": "system.workspace/resource-adapters",
      "data": { "token": "org.statewalker.fragment-markdown/markdown", "view": "markdown",
                "when": { "mime": ["text/markdown"] }, "priority": 10 },
      "reference": { "module": "./index.js", "export": "markdownAdapterFactory" } },
    { "point": "org.statewalker.fragment-files/editors",
      "data": { "id": "markdown", "title": "Markdown Editor", "mime": ["text/markdown"], "priority": 10 },
      "reference": { "module": "./index.js", "export": "MarkdownEditorView" } }
  ]
}
```

```ts
// @statewalker/fragment-markdown, "." export: its public part
export interface MarkdownDocument {
  ast(): Promise<MdRoot>;
  headings(): Promise<{ depth: number; text: string; offset: number }[]>;
  links(): Promise<{ href: string; resolved?: string }[]>; // relative links resolved to resource URIs
}
export const Markdown = defineAdapter<MarkdownDocument>("org.statewalker.fragment-markdown/markdown");
export interface FenceRenderer { lang: string; render(source: string, ctx: { resource: Resource }): Promise<UiNode> }
```

The Markdown adapter is built **on top of** the files fragment's adapter. Adapters compose:

```ts
// fragment-markdown/client/index.ts
import { FileContent } from "@statewalker/fragment-files"; // public part only
import { Markdown } from "../src/index.js";

export const markdownAdapterFactory: AdapterFactory<MarkdownDocument, Resource> = {
  token: Markdown,
  async create(resource) {
    const content = await resource.getAdapter(FileContent);
    if (!content) return undefined; // no bytes, or no access: no Markdown view either
    return cachedByVersion(resource, async () => parseMarkdown(await content.readText()));
  },
};

export function MarkdownEditorView({ resource, dirty }: EditorProps) {
  const doc = useAdapter(resource, Markdown);   // workspace.view.react hooks
  const content = useAdapter(resource, FileContent);
  const fences = useExtensions("fence-renderers"); // its own point, as the owner
  // … CodeMirror on content.readText(); preview renders fences through `fences` …
  const save = (text: string) => content!.write(text).then(() => dirty(false));
}
```

## 6. The scenario, end to end

**John** (`john-smith`) opens the **Files** application in his browser, edits his notes, installs
a third-party **CSV plug-in**, uses it from Markdown, and removes it again.

### 6.1 Declared: the application

The application is a definition with no code (Q9's principle 9). Its baseline lists fragments
with version ranges:

```jsonc
// files.app/application.json
{
  "id": "org.statewalker.apps.files",
  "brand": { "id": "files", "name": "Files" },
  "baseline": [
    { "id": "org.statewalker.fragment-files",    "range": "^0.1.0" },
    { "id": "org.statewalker.fragment-markdown", "range": "^0.2.0" },
    { "id": "org.statewalker.fragment-s3",       "range": "^0.1.0" }
  ],
  "layout": { "zones": { "left": ["org.statewalker.fragment-files/explorer"] } }
}
```

The 13 core fragments, `system.workspace` included, are not listed: the platform brings them.

### 6.2 Resolved: what gets installed

On first start, the application shell:

1. **Reads the definition**, then asks the catalog for the highest archive of each baseline id
   within its range.
2. **Hands the archives to the kernel**, which:
   - validates each manifest;
   - checks `requires` (`fragment-markdown` needs `fragment-files ^0.1.0`, which is present);
   - orders the install: core fragments, then `fragment-files`, then `fragment-markdown` and
     `fragment-s3`;
   - records each install in John's profile.
3. **Asks John's consent** for what the fragments request: `fragment-s3` asks for network access
   to his bucket and a vault entry for its keys.

```ts
// app-shell (browser), at boot
const app = await loadApplication("./application.json");
const archives = await catalog.resolve(app.baseline); // ranges → archives
await kernel.install(archives); // validates, orders by requires, records in the profile
await kernel.start(); // activates core fragments, then the rest
```

### 6.3 Instantiated: activation order

The kernel activates the client aspect of each fragment in dependency order:

| Step | Fragment | What becomes available |
|---|---|---|
| 1 | `system.commands`, `system.profile`, `system.security`, `system.settings`, `system.l10n` | the services `system.workspace` fronts |
| 2 | `system.workspace` | `workspace://john-smith`; the `Commands`, `Settings`, `Vault`, `Access` and `L10n` adapters; the three adapter points |
| 3 | `fragment-files` | `Mounts`, `Folder` and `FileContent` adapters; `open`, `create`, `rename` and `remove` handled; the Explorer view; the `editors` and `mount-types` points |
| 4 | `fragment-s3` | an S3 contribution to `mount-types`; John's bucket appears as a mount |
| 5 | `fragment-markdown` | the `Markdown` resource adapter (`resource+markdown://…`); the Markdown editor in `editors`; its `fence-renderers` point |

Nothing of `fragment-markdown`'s code is loaded yet. Its adapter and editor are known from data
only, and their module loads the first time someone asks for `Markdown` or opens a Markdown file.

### 6.4 Used: John opens and edits a note

The Explorer lists the project `notes` through the `Folder` adapter. John double-clicks
`docs/readme.md`, and the Explorer calls a command rather than opening an editor itself:

```ts
// in the Explorer view (fragment-files)
await commands.call(FilesCommands.open, { uri: "resource://notes/docs/readme.md" });
```

`files/open` resolves the resource and asks the `editors` point. The only contribution for
`text/markdown` is the Markdown editor, at priority 10, so it calls the workbench:

```ts
// inside the files/open handler (fragment-files)
await commands.call(WorkbenchCommands.openView, {
  view: "org.statewalker.fragment-markdown/markdown", // the editor's view
  input: { uri: "resource://notes/docs/readme.md" },
});
```

The workbench loads `fragment-markdown`'s module now, and renders `MarkdownEditorView` with the
resource. The editor reads through two adapters: `FileContent` from the files fragment and
`Markdown` from its own fragment. It saves through `FileContent.write`. The workspace's delta
stream then tells every observer, including the Explorer's "modified" mark and the Markdown cache,
that the resource changed.

The same view is reachable **by URI**, for example from a link in another note, or from an agent:

```ts
const view = await workspace.resolve("resource+markdown://notes/docs/readme.md"); // a ResourceView
const outline = await (await view!.requireAdapter(Markdown)).headings();
```

**An agent** sees the same commands through their `mcp` exposure: `files.open`, `files.create`,
and so on. When John asks the assistant to "add a TODO section to the readme", the agent calls:

```json
{ "tool": "org.statewalker.fragment-files/create",
  "input": { "parent": "resource://notes/docs", "name": "todo.md", "content": "# TODO\n" } }
```

The call runs through the same handler with John's identity, so the `Access` check applies to the
agent exactly as it does to John.

**Access filtering.** The folder `notes/private/` belongs to a shared mount where John only has
read access to `docs/`. For him, `contentFactory` returns `undefined` on `private/…`, so:
- `Folder.list()` skips the folder;
- `workspace.resolve("resource://notes/private/a.md")` resolves, but has no `FileContent`;
- the Markdown adapter, built on `FileContent`, is absent as well.

Every derived view inherits the filtering, because it is built on the one adapter that checks it.

### 6.5 Enhanced: a third-party plug-in joins at run time

A **plug-in** here is simply a fragment that is not in the application's baseline and comes from
a third party. John installs it later from the catalog. The kernel treats it like any other
fragment, with consent.

`com.example.csv` enhances **two** fragments it doesn't own:

1. **Files.** It adds a `table` view of CSV resources, a CSV editor in `editors`, and a command.
2. **Markdown.** It adds a renderer for ```` ```csv ```` fences and for embedded CSV images (an image link to `data.csv`), so a
   Markdown preview shows tables.

```jsonc
// com.example.csv/fragment.jsonc and fragment.client.jsonc (merged here for brevity)
{
  "id": "com.example.csv", "version": "1.0.0",
  "requires": [
    { "id": "org.statewalker.fragment-files",    "range": "^0.1.0" },
    { "id": "org.statewalker.fragment-markdown", "range": "^0.2.0", "optional": true }
  ],
  "extensions": [
    { "point": "system.workspace/resource-adapters",
      "data": { "token": "com.example.csv/table", "view": "com.example.csv.table", "when": { "mime": ["text/csv"] } },
      "reference": { "module": "./index.js", "export": "tableAdapterFactory" } },
    { "point": "org.statewalker.fragment-files/editors",
      "data": { "id": "csv", "title": "Table", "mime": ["text/csv"], "priority": 10 },
      "reference": { "module": "./index.js", "export": "CsvEditorView" } },
    { "point": "org.statewalker.fragment-markdown/fence-renderers",
      "data": { "lang": "csv" },
      "reference": { "module": "./index.js", "export": "csvFenceRenderer" } }
  ]
}
```

Its view name is reverse-DNS (`com.example.csv.table`), as third-party views are (#702, proposal
C). Short names such as `markdown` are kept for the platform's own fragments.

```ts
// com.example.csv/client/index.ts
import { FileContent, FilesCommands } from "@statewalker/fragment-files";
import type { FenceRenderer } from "@statewalker/fragment-markdown";

export const Table = defineAdapter<CsvTable>("com.example.csv/table");

export const tableAdapterFactory = {
  token: Table,
  async create(resource: Resource) {
    const content = await resource.getAdapter(FileContent);
    return content && cachedByVersion(resource, async () => parseCsv(await content.readText()));
  },
};

export const csvFenceRenderer: FenceRenderer = {
  lang: "csv",
  async render(source) { return tableNode(parseCsv(source)); },
};

export async function activate(ctx: ActivationContext) {
  const commands = await (await getWorkspace()).requireAdapter(Commands);
  // A command of its own that *uses* the files fragment's command:
  return commands.handle(CsvCommands.exportMarkdown, async ({ uri }) => {
    const ws = await getWorkspace();
    const table = await (await ws.resolve(uri))!.requireAdapter(Table);
    const { uri: created } = await commands.call(FilesCommands.create, {
      parent: parentOf(uri), name: baseName(uri) + ".md", content: table.toMarkdown(),
    });
    await commands.call(FilesCommands.open, { uri: created }); // opens in the Markdown editor
    return { uri: created };
  });
}
```

What John sees, with nothing restarted:
- **CSV files** in the Explorer now open in the Table editor. The `editors` point changed, and
  `fragment-files` observes it.
- **"Open With"** on a CSV file lists *Table* and *Text*.
- **His readme's preview** renders the ```` ```csv ```` block as a table. `fragment-markdown`
  observes its own `fence-renderers` point and re-renders.
- **"Export as Markdown"** on `data.csv` produces `data.md` and opens it, through
  `com.example.csv/exportMarkdown` → `fragment-files/create` → `fragment-files/open` →
  `system.workbench/openView` → the Markdown editor. Three fragments cooperate, and none imports
  another's implementation.

### 6.6 Upgraded (briefly)

When `fragment-markdown` 0.3.0 arrives in the catalog within the app's range, the kernel
installs it the same way:
- its migrations run on the data it owns;
- its new code loads on the next activation;
- the version of its `fence-renderers` point decides whether the CSV plug-in's renderer still
  fits: D's `…/fence-renderers@v1` from the [naming comparison](platform-naming-alternatives.md).

A renderer for another version is reported, not loaded.

### 6.7 Removed: John uninstalls the plug-in

```ts
await kernel.remove("com.example.csv"); // { withData: false } by default: settings and caches kept
```

The kernel deactivates the plug-in's client aspect and runs its cleanups:

1. **The CSV command handler is disposed.** `commands.list()` no longer has
   `com.example.csv/exportMarkdown`, and agents lose the tool.
2. **Its contributions leave the three points**:
   - `system.workspace` replaces the `resource-adapters` factories, so `Table` is gone and
     `resource+com.example.csv.table://…` no longer resolves;
   - `fragment-files` sees `editors` change: open CSV tabs fall back to the next editor (*Text*),
     and "Open With" drops *Table*;
   - `fragment-markdown` sees `fence-renderers` change: ```` ```csv ```` blocks render as plain
     code again.
3. **Its data stays** in John's profile (ADR fragment-lifecycle: data kept on removal), so
   reinstalling brings his CSV settings back. `{ withData: true }` would delete it.

Removing **`fragment-files`** instead would be refused: `fragment-markdown` requires it. With
`{ cascade: true }` the kernel would remove Markdown and the plug-in first, in reverse order. The
user's files are not "data of the fragment": they live in the mounts, and stay where they are.

## 7. What this asks of the decisions

| Point | Proposed here | Ticket |
|---|---|---|
| Adapter lookup by **string token**, not class | yes: bundles don't share classes | #703 |
| Library `workspace.core` + core fragment `system.workspace` | the human's layering, 2026-12-10 (supersedes Q16's "inside the fragment") | #703, #712 |
| Three adapter points owned by `system.workspace`, contributions lazy | yes | #703, #705 |
| A fragment's `.` export is its public part: types, tokens, command refs; no side effects | yes; a lint rule | #712 |
| Commands typed by exported `CommandRef`s and declared once in OpenAPI | yes | #703 |
| Access checked in the one adapter that reaches storage; every derived view inherits it | yes | #704 |
| Third-party view names reverse-DNS, platform ones short | yes | #705 |
| Versioned extension points (`…@v1`) | at the first breaking change | #712 |
| Activation entry `activate(ctx)` in a client half, returning a cleanup | to add to the kernel's client activator | #703 |
