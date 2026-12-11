# Resource views, adapter keys, and one architecture for the hosted and the IDE-style platform

Follow-up to the [porcelain walkthrough](porcelain-walkthrough.md), answering the human's three
questions of 2026-12-11 on
[Platform API review: where the porcelain layer sits and which services the workspace owns](https://github.com/statewalker/statewalker-root/issues/703).

Sources read:
- `@statewalker/shared-adapters` (statewalker-shared `packages/shared-adapters/src/new-adapter.ts`,
  `get-adapter.ts`).
- `workspace.core`'s `Adaptable` (statewalker-platform
  `packages/workspace.core/src/public/types/adaptable.ts`, `adapters-registry.ts`).
- `backbone.core` (`packages-attic/backbone.core`).
- sandclaw's `chat-mini.app`, which wires an app from `init(ctx)` modules (`apps/chat-mini.app/src/main.tsx`,
  `init-active-model-projection.ts`). It started in statewalker-sandbox.
- Today's kernel activation in `packages/app-shell.browser/src/boot.ts` (around line 923).

## 1. Resource views: you are right, there is no need for view adapters

The walkthrough's registry had a fourth level, `"view"`. That was a mistake. A view needs no
adapters of its own. It is a **named, addressable way to reach one adapter of the resource, with
parameters**. Your implementation is the right one:

```ts
class ResourceViewImpl implements ResourceView {
  constructor(readonly resource: Resource, readonly name: string, readonly params: Params) {}
  getAdapter<T>(token: AdapterToken<T>) { return this.resource.getAdapter(token); }
}
```

What the view adds is only what a bare resource lacks:

1. **An address.** `resource+image://notes/pic.png?w=320` can be put in a link, an `<img src>`, a
   cache key or an agent's answer. A resource plus "call `resize(320)` on its adapter" cannot.
2. **Which adapter, and its arguments.**
   - The contribution to `resource-adapters` names the view (`"view": "image"`), which maps the
     name to a token.
   - The URI's query string holds the arguments.
   - An adapter that serves a view implements one small method for it.

```ts
/** Implemented by an adapter that can be reached as resource+<view>://… */
export interface ViewSource {
  open(params: Readonly<Record<string, string>>): Promise<ViewContent>; // bytes + MIME, or a value
}

// resolving resource+image://notes/pic.png?w=320&format=png
const view = await workspace.resolve(uri); // ResourceView{ resource, name: "image", params }
const source = await view.requireAdapter(viewTokenOf(view.name)); // = resource.requireAdapter(Image)
const content = await source.open(view.params); // the resized PNG
```

**Fix to the walkthrough:**
- The registry has three levels: workspace, project and resource.
- `ResourceView.getAdapter` delegates to its resource.
- "View" is a field of a resource-adapter contribution, not a level.

## 2. Adapter keys: three designs compared

There are already two adapter mechanisms in the code. The walkthrough proposed a third:

| | **A. `shared-adapters`** (`newAdapter`) | **B. `workspace.core` `Adaptable`** | **C. Typed tokens** (walkthrough) |
|---|---|---|---|
| Key | a string, inside a closure | a class (constructor identity) | a string id plus a phantom type, `AdapterToken<T>` |
| Typed access | the returned `get`/`set`/`remove` functions carry `T` | `requireAdapter(Class)` returns the class's type | `requireAdapter(token)` returns `T` |
| Lookup | `getX(context)`: an own property of a plain object, then `context.parent`, `parent.parent`, … | a method on a handle: local cache, then the handle's own registration, then a level factory in the registry, then the class itself | a method on a handle: factories from a registry, by priority and condition |
| Where values live | as properties on the context object itself | in a private map on the handle | in a private map on the handle |
| Default implementation | the `create` callback, cached on the context | the class constructs itself (`new Class(host)`) | a factory contributed by a fragment |
| Inheritance | **yes**, a parent walk (`getParent`) | no: a project and a resource don't fall back to the workspace | no (not designed) |
| Several providers, priority, conditions (MIME type, nature) | no: one value per key | one factory per (level, class) | **yes** |
| Declared in a manifest, code loaded lazily | no | no | **yes** (contributions to `*-adapters` points) |
| Sync or async | sync | sync | async (the walkthrough) |
| Works across separately built bundles | **yes**: a string key | **no**: two copies of a class are two keys | **yes**: a string key |
| Works on any plain object (`ctx = {}`) | **yes** | no: only on `Adaptable` handles | no: only on handles |
| Dependencies | none | `shared-baseclass`, the registry | `workspace.core` |
| Users today | `workspace.core` (`getWorkspace(ctx)`), `platform.core`, sandclaw's wiki, sandbox services | sandclaw's wiki, the 0.9 shell packages | none |

**Pros and cons:**

- **A. `shared-adapters`:**
  - **Pros:** the smallest and most general mechanism. It works on the plain context object that
    `init(ctx)` modules receive. Its parent walk gives scoping for free: a value set on the
    workspace is seen from a project unless the project sets its own, which is exactly Q15's
    settings scopes. String keys survive separate bundles.
  - **Cons:** values are stored as properties of the object, so a key can collide with a real
    property, and the object is mutated. It has one value per key: no priorities, no conditions
    on MIME type or nature. Keys are bare strings by convention, so two modules can pick the same
    one by accident. There's no manifest or lazy loading.
- **B. Class-keyed `Adaptable`:**
  - **Pros:** a class is both the type and the key, and it can construct itself. The ergonomics
    are good inside one bundle (`resource.requireAdapter(TextAdapter)`), and adapters chain
    (`JsonAdapter` uses `TextAdapter`).
  - **Cons:** it **breaks across fragments**. Each fragment is a separately built bundle, and
    unless the class's module is shared through the import map, the provider's `TextAdapter` and
    the consumer's are different keys. It has no inheritance, allows only one factory per (level,
    class), and has no lazy loading.
- **C. Typed tokens:**
  - **Pros:** works across bundles, carries the type, and allows several providers with priorities
    and conditions. It fits the manifest-declared, lazily loaded contributions of the fragment
    model.
  - **Cons:**
    - It's new: neither of the existing mechanisms.
    - Async lookup is awkward in React render and in plain synchronous code.
    - It has no parent walk.
    - A token is one more thing for a fragment to export.

**Proposed consolidation: C's token, built on A's mechanics.** A token is a frozen object with a
unique id and a type. It works both on a plain context (A's style) and on a handle (B's style),
keeps A's parent walk, and adds C's providers:

```ts
// shared-adapters 2 (L0): one definition, usable everywhere
export interface AdapterToken<T> {
  readonly id: string; // "<owner-id>/<name>", unique
  get(host: object, optional?: boolean): T; // own value → registered providers → parent walk
  set(host: object, value: T): void;
  remove(host: object): void;
}
export function defineAdapter<T>(id: string, options?: { create?: (host: object) => T; inherit?: boolean }): AdapterToken<T>;

// values live in a WeakMap<host, Map<id, value>>, not as properties of the host
// providers (priority, condition) are optional: a host may carry a registry that `get` consults

// workspace.core: handles keep their method style on top of it
resource.requireAdapter(FileContent); // ≡ FileContent.get(resource)
Settings.get(project); // project value, else the workspace's: A's parent walk
```

- **Stays sync.** Lazy loading happens at fragment granularity, not per lookup. Asking for a
  token that an inactive fragment contributes is an explicit async step,
  `await host.loadAdapter(token)`: the kernel activates the fragment, its `init` registers the
  provider, and `get` then works synchronously. This keeps React hooks and `init(ctx)` code
  simple.
- **Lives in L0** (statewalker-shared), so libraries outside the platform can define and read
  adapters without depending on `workspace.core`.
- **Replaces B's class keys.** A class can still be the *implementation*; it is just no longer the
  key. `defineAdapter<TextAdapter>("workspace/text", { create: (r) => new TextAdapter(r) })` gives
  B's self-construction back.

## 3. One architecture for both models

### The two models

- **Hosted model (the fragment platform, workerd/CellB).** A fragment is a deployable unit:
  - its **server half** is one Worker or Durable Object per fragment, which owns its data and
    exposes commands over RPC, HTTP and MCP;
  - its **client half** is a web UI over that API.

  The kernel adds what the backbone never had: versioned archives, a catalog, consent, upgrades
  with migrations, routing to a fragment's home, and isolation between fragments.
- **IDE model (backbone).** An application is a dependency-ordered list of modules in **one
  process**, each a default-export `init(ctx)` that returns a cleanup. They share one plain
  context object, and get every global (workspace, commands, settings, logger, platform services)
  from it through adapters. `chat-mini.app` wires seven logic modules and six renderer modules
  this way, and each reads `getWorkspace(ctx).requireAdapter(AiConfig)` and so on.

### They are two different axes

| Question | Answered by |
|---|---|
| **Where** does code run, how is it packaged, versioned, isolated and routed? | the hosted model: fragment, aspects, kernel, hosts |
| **How** do the pieces running in one process find each other and compose? | the IDE model: `init(ctx)`, one context, adapters |

The hosted model has processes but no in-process composition: today each core fragment is
hard-wired into `app-shell.browser`'s boot (`if (fragment.id === SYSTEM_PROFILE_ID) return
system.activate(context)` …), and domain fragments reach the platform through a module-global
singleton (`client.core`'s `installClient`). The IDE model has composition but only one process,
with no versions, consent or isolation. Each lacks what the other has.

### The consolidated architecture

**Every aspect of every fragment activates like a backbone module:** a default-export
`init(ctx)` that returns a cleanup, called in dependency order with one context. The kernel is
the backbone's resolver and activator, grown up: it resolves the manifest's `requires`, the
catalog's versions and consent, instead of `package.json` workspace dependencies. It then loads
**the entry of the aspect that matches the current runtime** and calls it.

```ts
// any fragment, any aspect: client/index.ts, server/index.ts, agent/index.ts
export default function init(ctx: Context): Cleanup | void {
  const ws = getWorkspace(ctx); // the porcelain, from the context
  const commands = Commands.get(ws);
  return commands.handle(FilesCommands.create, async (input) => { /* … */ });
}
```

**One context hierarchy, the same in every process, with lookups that walk up:**

```
host context      (one per process: a browser tab, a fragment's Durable Object, a Node host)
│   runtime services: logger, clock, storage bindings, the command bus, the kernel, host services
└── workspace     (one per user: workspace://john-smith)
    │   settings, vault, access, l10n, commands (with the user's identity bound)
    └── project   (project://notes)
        │   natures, builders, indexes, history, project-scoped settings
        └── resource  (resource://notes/docs/readme.md)
                content, typed views (markdown, image, …)
```

- **Token lookups walk up the tree.** `Settings.get(resource)` finds the project's value, else the
  workspace's. `Logger.get(resource)` finds the host's logger. This is `shared-adapters`' parent
  walk, applied to the porcelain's handles.
- **The host context is what backbone called `ctx`.** The workspace is its child for one user.
  In a browser tab there is one user, so one workspace. In a fragment's Durable Object, the route
  table gives one home per fragment per user (ADR route-table-and-discovery), so it is also one
  workspace per instance.
- **`client.core` stops being a module-global singleton.** It becomes a set of tokens read from
  the context: `HostServices.get(ctx)`, `Dialogs.get(ctx)`. Core fragments stop being hard-wired
  in the shell's boot: each becomes an ordinary `init(ctx)` that sets its tokens on the host
  context or the workspace. Only the kernel and the context root stay in the shell.

**Adapters inside a process, commands across processes.** This boundary is what the IDE model
never had to face:

- **An adapter is a live object.** It is used only by code in the same process.
- **A command is a cloneable call** (ADR fragment-host-and-routing: cloneable-only contracts). It
  is what crosses between a client and its server half, between two fragments' Durable Objects,
  and out to agents (MCP) and HTTP.
- **A fragment's public part exports both.** Its tokens are for code in the same process; its
  `CommandRef`s are for anyone, anywhere.
- **When the provider of an adapter runs elsewhere, the local adapter is a proxy over its
  commands.** For example, in the browser, `FileContent.get(resource)` for a file on S3 is a
  small client that calls `fragment-s3`'s server-half commands. The consumer's code is identical
  either way.

```ts
// fragment-files' client init: where the storage is, decides which provider is set
export default function init(ctx: Context) {
  const ws = getWorkspace(ctx);
  return ResourceAdapters.get(ws).provide(FileContent, (resource) =>
    isLocalMount(resource) ? localContent(resource) // OPFS, in this tab
                           : remoteContent(resource, Commands.get(ws)), // the server half, by commands
  );
}
```

**Placement decides which `init` runs where, not the code's shape.** A browser-only app (OPFS,
like today's files demo) runs everything in the tab: the "server" adapters are local. A
CellB/workerd deployment moves the same fragment's storage-facing aspect into its Durable
Object, and the client gets proxies. The runtime-portability ADR's placement routes already name
this choice. The porcelain and the fragments' code don't change.

### What was missing

1. **The in-process composition model was dropped** when the kernel replaced the backbone. It
   explains the hard-wired core fragments and the global client singleton. Restoring `init(ctx)`
   per aspect, with adapters on a context, is the "IDE half" of the platform.
2. **The process boundary needs an explicit rule:** adapters within a process, commands between
   processes, and proxies to bridge them. Without it, an IDE-style design leaks live objects
   across Workers, and a hosted design forces everything through RPC even inside one tab.
3. **Identity binds where the context tree has a workspace.** That is in each process, not only in
   the browser. A Durable Object serving John builds `workspace://john-smith` from the request's
   identity, and the same access checks run there (#704).
4. **The kernel must lazily activate a fragment when its token is first asked for.**
   `loadAdapter(token)` activates the contributing fragment, its `init` provides the adapter, and
   lookups stay synchronous afterwards. The manifest's contribution data (`"token": …`) says which
   fragment to activate.
5. **Two adapter mechanisms already exist, and neither is the one the walkthrough proposed.**
   Section 2's consolidation keeps `shared-adapters` as the base, rather than adding a third.

## Decisions this asks for (on #703)

| # | Proposal |
|---|---|
| D1 | A resource view is an address plus parameters; adapters stay on the resource. Three registry levels. |
| D2 | One adapter mechanism: typed string tokens built on `shared-adapters` (L0), with a parent walk, sync lookup, optional providers with priority and condition, values in a `WeakMap`; class keys retire. |
| D3 | Every aspect of a fragment (client, server, agent, Node) activates as `export default init(ctx) → cleanup`, in dependency order, through the kernel. |
| D4 | One context hierarchy per process: host → workspace → project → resource; lookups walk up. |
| D5 | Adapters within a process, commands across processes; a remote provider appears locally as a proxy adapter over its commands. |
| D6 | `client.core` becomes tokens on the context; core fragments become ordinary `init(ctx)` modules instead of hard-wired branches in the shell. |
| D7 | The kernel activates a fragment on the first `loadAdapter` of a token it contributes. |
