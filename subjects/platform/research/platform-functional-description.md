# Platform specification, consolidated (v2.0 draft)

**Date:** 2026-12-13, status updated 2026-12-14 · **Replaces:** the platform specification v1.1
(written before the prototype; it and its plan stay in the human's notes archive, 2026-12-13,
and are cited here by section only) · **Ticket:** #747

**Built from:**
- the v1.1 specification;
- the prototype `prototypes/platform-model` in statewalker-platform, branch
  `prototype/platform-model` (its `NOTES.md` records each step; N0–N3 are built, up to
  `2e19a23`);
- the platform ADRs in [`subjects/platform/adr/`](../adr/).

`NOTES.md` numbers two sections 20: "One edge, a closed client surface" (N0) and "The explorer by
keys…" (a later merge). They are cited here by title where it matters.

**How to read it.** Each section gives the rule (what the platform does). Where the prototype
built it, the section describes how the prototype does it, with its file paths, and marks a verdict:

| Mark | Meaning |
|---|---|
| **[built]** | The prototype implements it, and the approach is clean: keep it. |
| **[fix T*n*]** | The prototype implements it, but not cleanly. The section states the clean approach, and §17 lists the fix. |
| **[next N*n*]** | Not built. It is a next step (§18), with acceptance criteria. |
| **[deferred]** | Not built and not planned yet (§19). |
| **[changed]** | The prototype took a different approach from v1.1, and this spec adopts it. The reason is given. |

The paths below are relative to `prototypes/platform-model/` in statewalker-platform. The
prototype's own records are `README.md`, `ARCHITECTURE.md` and `NOTES.md` (§n there is cited as
"NOTES §n").

---

## 0. Principles

1. **A working platform at every step.** Each step adds a working layer on top of the platform as
   it is. Each step is a prototype with an acceptance list, tests, and a short decisions-and-lessons
   note (negative results included).
2. **One model, every host.** The same code runs in process (Node), on workerd, on CellB on Node,
   and on CellB in a browser tab. A feature that works on only some of these hosts says so.
3. **Everything a fragment offers is a command or an adapter.** Every feature can therefore be
   reached by a person (menus, keys, buttons), by the JSON API and by agents (MCP, step N2).
4. **Late binding through contracts.** Fragments depend on contracts (typed tokens), never on each
   other's code.
5. **Assemble, then commit.** A configuration is stored only if it assembles. A bad install can
   never leave a runtime that fails on every wake.
6. **Simplest thing that holds.** Isolation, versioning and dynamic loading come when a measured
   need appears (§19), not before.

## 1. Terms

| This spec | v1.1 | Prototype code | Is |
|---|---|---|---|
| **Profile** | `UserProfileDO` | `ProfileDO`, `src/cells/profile-cell.ts` | One Durable Object per user: settings, the user's mounts, the sealed vault |
| **App runtime** | `ApplicationDO` | `AppRuntimeDO`, `src/cells/runtime-cell.ts` | One Durable Object per `<user>/<name>`: one workspace, its registry, the view hub |
| **Fragment** | plugin | `defineFragment`, `fragments/<name>/` | A unit of functionality: contributions plus an optional server half and client half |
| **Fragment instance** | `PluginServerDO` / facet | `FragmentDO`, `src/cells/fragment-cell.ts` | One Durable Object per (app runtime, fragment): the server half and its own storage |
| **Application** | — | `apps/*.ts` | A code-free template: fragments, branding, setting defaults |
| **Catalog** | Artifact Store | `apps/catalog.ts`, `src/model/catalog.ts` | What a host can run |
| **Subscriber** | browser client, CLI, agent | `ClientStub`, `src/views/subscriber.ts` | One connection to a runtime's view hub |
| **Workspace / Project / Resource** | Runtime Workspace | `src/model/workspace.ts` | The handles that adapters attach to, addressed by URI |

## 2. Architecture and execution model

```
 page / agent / CLI ──HTTP + WebSocket──▶ Worker gateway (src/hosts/worker.ts)
                                            │  (N1: authenticates, routes only to runtime entry points)
                                            ▼
                      ┌──────────────── App runtime DO  <user>/<name> ───────────────────┐
                      │ registry (adapters, commands, view types, menus, settings, texts) │
                      │ workspace://…  project://…  resource://…                          │
                      │ view hub (shared-views) ─ A2UI surfaces to every subscriber       │
                      │ fragments' contribution code runs HERE, in one realm              │
                      └───────┬──────────────────────────┬───────────────────────────────┘
                              │ f.server.<method>(…)     │ settings, mounts, sealed vault
                              ▼                          ▼
                  Fragment instance DO              Profile DO  <user>
                  <runtime>/<fragment>
                  own SQLite; FilesApi backends
```

- **[built]** The three Durable Object roles run unchanged on four hosts
  (`node scripts/run.ts node|workerd|cellb|browser`, every scenario step passing).
- **[built]** **Fragments are trusted and share the app runtime's realm.** Their contributions
  (adapters, commands, view types) run in the app runtime's process. A fragment reaches only its own
  instance (`f.server`). Calls between fragments are in-process method calls on adapters that the
  registry chose. This follows ADR `2026-11-21-fragment-host-and-routing` ("fragments share the
  host's realm because they are trusted").
- **[changed]** v1.1 routed every call between plugins centrally through the `ApplicationDO`, with
  a Biscuit check on each call. Inside one realm such a check gives no isolation: any fragment code
  could reach around it. So:
  - the **security boundary is the app runtime's edge**: who may run which command, open or act
    on which view, read or write which resource (§12);
  - **between trusted fragments**, the mediation is the registry: late binding by token, priority
    and `requires`;
  - **untrusted fragments**, when they are needed, run in their own isolate behind an RPC proxy,
    and that proxy is where per-call capabilities apply ([deferred], §19).
- **[built]** Fragment instances are **standalone DOs, one per (app runtime, fragment)**, as ADR
  `2026-12-11-app-runtimes-and-fragment-instances` decides. Facets and the Worker Loader are not
  used for now (#720). v1.1's §3 (facets compared with standalone DOs) is [deferred] (§19).

### 2.1 Core invariants

1. **Vault isolation.** A secret is stored only sealed, in the profile. A configuration holds only
   `vault:<key>` references. The plaintext exists only in the memory of the app runtime (and of the
   fragment instance that uses it) after a client unsealed it, never in storage, and is never sent
   back to clients. **[fix T3]**
2. **One edge.** Clients (pages, agents, CLIs, peers) reach the platform only through the app
   runtime's entry points (§5.4). The profile and the fragment instances have no public route.
   **[fix T1, T2]**
3. **Least privilege, monotonic attenuation.** Each request carries a Biscuit token. Delegating it
   (to an agent, a peer, a shared user) only narrows it. **[built N1]**
4. **Discoverable before activation.** Contributions are data in the registry, so menus, commands,
   settings and texts exist before any fragment instance wakes. Instances wake on first use.
   **[built]**
5. **Assemble, then commit** (principle 5). **[built]**

## 3. Domain model: workspace, projects, resources and adapters

### 3.1 Handles and URIs [built]

`src/model/workspace.ts`, `src/model/adaptable.ts`.

- One app runtime is one **workspace**. It holds **projects**, and projects hold **resources**.
  All three are `Adaptable` handles, and **everything a handle can do comes from adapters**. The
  handles know nothing about storage, Durable Objects or Workers. The workspace holds no `FilesApi`.
- **URIs:** `workspace://alice/notes`, `project://notes`, `resource://notes/docs/a.md`. A view of a
  resource is `resource+<view>://notes/a.md?w=256` (`resource+editor://…`, `resource+thumb://…`).
  `workspace.resolve(uri)` returns the handle or the view.
- **A project** is a declaration `{ name, title?, mountPoint?, ...options }`. The workspace does not
  read the options; each fragment reads its own (the files fragment reads `files`, its storage
  spec). The `name` is the identity and never changes. `mountPoint` may have several segments
  (`cloud/team`).
- **Invalidation:** `resource.changed()` bumps a version, and `resource.memo(key, fn)` recomputes
  when the version moved. Every view that `watches` the URI reloads.
- **A resource's MIME type** today comes from a fixed table of extensions in `workspace.ts`.
  **[fix T15]**: the files fragment provides the type (from `stats`, or a table that fragments
  contribute), so a fragment that adds a format can add its type too.

### 3.2 Adapters [built]

`src/model/{tokens,registry,adaptable}.ts`; ARCHITECTURE.md.

- **A token is a string id with a phantom type**: `adapterToken<T>(id)`, `commandToken<A, R>(id)`,
  `viewToken<R>(id)`. At run time it is `{ kind, id }`, so it survives separate bundles, RPC and
  JSON. `test/token-types.ts` holds a failing example of every check, and `tsc` must reject them.
- **A provider is data plus one factory:** `provide(token, { level, mime?, priority?, view?,
  create })`. `create` returns the adapter, or `undefined` to decline.
- **Lookup is synchronous.** `handle.get(token)`:
  1. collects the matching providers (same level and id, matching MIME), best priority first;
  2. returns the first adapter that `create` gives;
  3. otherwise asks the parent (resource → project → workspace);
  4. caches the answer (misses too) until `registry.revision` changes.

  Anything slow or remote is an async method of the adapter.
- **A view is an adapter with `view: <token>`.** The best provider for the MIME type wins:
  markdown → `markdown/editor`, `image/*` → `image/viewer`, PDF → `pdf/viewer`, anything else →
  `files/text-editor` at priority −10. "Open with" lists the alternatives (`resource.list()`).
- **Adapters replace runtime extension points** (v1.1 §4.2). Static UI slots (menus, settings
  groups, texts) are contributions (§4.2).

### 3.3 Settings [built, fix T9, T16]

`runtime-cell.ts` `#runtimeAdapters`, `src/model/runtime-api.ts`.

- **The chain, weakest first:** fragment default < application < user (profile) < workspace (app
  runtime) < project. It is implemented as two providers of `runtime/settings`, at workspace and
  project level. `resolve(key)` returns `{ value, from }`, `set(key, value, scope)` writes (where
  `null` resets), and `inspect(key)` gives the value in every scope. Keys are
  `<fragment-id>/<key>`.
- **The user's preferences are settings in the user scope** (`org.example.l10n/locale`,
  `org.example.workbench/theme`), so they follow the user to every runtime.
- **[fix T16]** Each setting declares its scope, as ADR `2026-12-11` requires: a `profile`-scoped
  setting (language, theme) skips the project and workspace scopes. Today any setting can be set in
  any scope.
- **[fix T9]** Today every `resolve` makes a DO RPC to the profile. Instead, the runtime caches the
  profile's settings, refreshes them when a connection opens (as it already does for mounts), and
  updates them on its own `set`.

## 4. Fragments and applications

### 4.1 The fragment format [built]

`src/model/fragment.ts`; ARCHITECTURE.md "A fragment is one object".

```ts
export default defineFragment({
  id: "org.example.markdown", version: "1.0.0", title: "Markdown",
  settings: { theme: "plain" },          // defaults; full key "<id>/<key>"
  requires: [FileContent],               // contracts it uses, by token
  server,                                // defineServer({...}): runs in its fragment instance
  client: { source: "client.ts", components: ["PdfViewer"] },  // optional page half
  assets: ["icon.svg"],                  // files under assets/, served beside the page
  contributes: (f) => [provide(...), command(...), viewType(...), menu(...), setting(...), messages(...)],
});
```

- **One folder per fragment, split by kind:**

  | File | Holds | Who may import it |
  |---|---|---|
  | `api.ts` | the contract: tokens, the interfaces they name, types its halves share | anyone |
  | `index.ts` | `defineFragment` | the catalog only |
  | `server.ts` | the server half | its own folder |
  | `adapters.ts`, `views.ts`, `commands.ts` | contributions, as functions of `f` | its own folder |
  | `client.ts` | the page half | built for the page |

- **A fragment imports only other fragments' `api.ts`.** `test/architecture.test.ts` enforces this.
  As packages, the rule becomes one `exports` entry (`"./api"`).
- `f.server` is a typed proxy of the fragment's own server half (cloneable arguments). `f.setting`
  accepts only the fragment's own keys.
- **Languages are sidecar fragments**, `<id>.<locale>` (`defineSidecar({ of, locale, messages,
  assets })`). A runtime loads the sidecars of its fragments without naming them, and excluding one
  drops that language (§9).

### 4.2 Contribution kinds [built, fix T8]

Today the core knows seven kinds: `adapter`, `command`, `viewType`, `menu`, `setting`,
`settingsGroup` and `messages`. Each one has its own array and methods in `Registry` and a branch
in `contribute`.

**The clean approach.** The core knows three kinds: adapters, commands and view types (what the
runtime itself executes). Every other kind is a **contribution point**, a typed token owned by a
fragment or by the runtime: `pointToken<MenuItem>("workbench/menus")`. Any fragment contributes to
it with `contribution(Point, item)`. The registry keeps the items by point and `source`, removes
them with the fragment, and the owner reads them (`registry.items(Point)`).
- Menus belong to the workbench, texts and assets to l10n, settings and settings groups to the
  runtime.
- A new kind (status-bar items, agent context, project natures) then needs no change to the core.
- This is v1.1's "contribution slots", without a separate mechanism.
- Validation that runs at contribution time (a setting needs a default) becomes the point's own
  check.

### 4.3 Applications, catalog and the runtime configuration [built, deferred parts]

- **An application is data:** `{ id, version, title, fragments, branding, settings }`
  (`apps/files.ts`, `apps/notes.ts`).
- **The runtime configuration**, stored in the app runtime's DO:
  `{ id, owner, application: { id, version }, overlay: { add, exclude }, projects }`.
  `install`/`remove` edit the overlay.
- **The user's mounts** (projects on storages outside the runtime: S3, a folder, a browser's
  storage) are stored in the profile, setting `runtime/mounts`, and every runtime of the user mounts
  them. The runtime's own `sqlite` projects stay in its configuration. *(Uncommitted prototype
  work.)*
- **[deferred]** The rest of ADR `2026-12-11`: features (an application as a top-level feature
  with version ranges), the `resolved` section, the JSON Schema with `formatVersion` and its
  migrations, version resolution.

### 4.4 Lifecycle [built]

`runtime-cell.ts` `create`, `install`, `remove`, `#assemble`, `#commit`.

1. **Assemble:**
   1. a new `Registry` and `Workspace`, with the runtime's own adapters (`Settings`, `Views`,
      `Vault`, `PageFiles`);
   2. `contribute()` for each fragment, which refuses a taken command id or view type, or a setting
      without a default;
   3. `checkRequires()`, which refuses a set in which a `requires` token has no provider.
2. **Commit:** save the configuration, swap in the registry, prune the view objects of removed
   types, and reload every open view (texts and menus may have changed).
3. **On every wake**, the runtime assembles from the stored configuration. Contribution code runs
   in microseconds, and instances are not touched.

- **Removal keeps the instance's data** (ADR `2026-11-20-fragment-lifecycle` §4). **[built T4,
  statewalker/statewalker-platform#282]** `remove(id, { deleteData: true })` purges the instances
  of what was named (the fragment, or a feature's own includes), never a fragment that leaves only
  as no longer required; it also deletes the data of a fragment removed earlier. The confirmation
  is the caller's: no Fragments view asks yet (#831, N4c).
- **[deferred]** v1.1 §2.1–2.2: content-addressed artifacts, integrity digests, signatures, and the
  `active`/`deprecated`/`revoked` status. They matter once fragment code comes from outside the
  host's bundle (§19). Today the catalog is the Worker's bundle, so its integrity is the
  deployment's.

## 5. Commands, menus, dialogs and the client surface

### 5.1 Commands [built]

- `command(Token, run, title)`: `run({ workspace, runtime }, args)` gets JSON and returns JSON.
  Commands sit in the same registry as adapters, so removing a fragment removes both. A command
  runs another one with `scope.runtime.run(Token, args)`, typed by the token.
- **Every value a command would ask a person for is also an argument** (`name`, `confirm: false`,
  `onClash`, `op`, `editor`), so an API caller or an agent never has to answer a dialog.
- **With no `uri`, a command acts on the selection** of the view last used (explorer or file panel).
- The files commands (`fragments/explorer/api.ts`, `fragments/files/api.ts`) are apps/files' set:
  open, open-with, read, write, stat, list, new-file, new-folder, rename, move, delete, duplicate,
  copy, cut, paste, copy-to, move-to, drop, refresh, reveal, properties, mount, unmount, and
  others. `copy-to` and `move-to` stream across projects, so S3 ↔ SQLite ↔ a local folder work like
  a copy within one storage.
- **[fix T14]** One command running another has no depth guard. A depth limit (`LOOP_DETECTED`,
  v1.1 §10.2) is cheap and enough. Cycles between fragments in one realm need nothing else.

### 5.2 Menus and `when` [built]

- `menu(Token, { menu, title, group?, when?, key?, args?, icon? })`: an item names a command
  token, so it cannot name a command that does not exist. Menus: `file`, `edit`, `view`, `help`
  (the menu bar), `explorer/title`, `explorer/context`, `settings`. A menu shows only the items
  whose command exists.
- **`when` is data:** a list of the entry kinds a context menu shows the item for (`file`,
  `directory`, `mount`). The page filters by the clicked row's kind. This stays deliberately
  smaller than VS Code's expression language: there is no expression evaluator, and the condition
  can be listed and explained. When more is needed, `when` becomes an object with more keys
  (`{ kind, mime }`), still data.
- Items, menu titles and settings are translated from keys derived from the contribution (§9), so
  they need no code.

### 5.3 Dialogs and notifications [built, fix T12]

- `workspace.require(Workbench).ask({ title, inputs, choices })` queues a dialog on the
  `workbench` view object. Every connection shows it, the first answer resolves it, and an agent
  answers it the same way a page does.
- `notify(level, message)`. A command run from a menu that fails becomes an error notification.
- An action that may ask runs its command detached, so the view's action queue is not blocked.
- **[fix T12]** Pending dialogs live in memory, so a sleep loses them, and the waiting command with
  them. The clean rule: a sleep interrupts a waiting command. On wake, the runtime drops the stale
  dialogs from the `workbench` object and notifies "interrupted". Dialogs are not persisted
  (commands cannot resume across a sleep; ADR `2026-12-10-fully-persistent-process-runs` is the
  path for work that must).

### 5.4 The client surface [fix T1, T2]

Today the Worker serves `POST /api/<runtime|fragment|profile>/<method>`, and each DO's
`call(method, args)` runs **any method of its cell**. So:
- anyone who can reach the Worker can call any profile's `dump`, `vaultDelete` or `setSetting`, or
  any fragment instance's server method, without going through the runtime;
- the page and the client halves call any adapter method directly:
  `call(uri, FileContent.id, "writeBase64", …)` (`fragments/explorer/client.ts`,
  `fragments/pdf/client.ts`, `fragments/markdown/client.ts`).

**The clean approach: one edge, a closed set of entry points, all on the app runtime:**

| Entry point | Transport | What it does |
|---|---|---|
| `run(command, args)` | `POST /runtime/<name>/commands/<id>` | runs a command; the JSON API and agents use it |
| view connection | `GET /runtime/<name>/ws` (WebSocket) | A2UI surfaces, `setData` writes and actions (§6) |
| resource content | `GET`/`PUT /runtime/<name>/resources/<project>/<path>` | streamed bytes for client halves (download, upload, the PDF viewer); replaces `call(…, "base64")` |
| page services | `GET /runtime/<name>/ws/page` (WebSocket) | what only a page holds: its storages (§10.3) and the vault's unsealing (§11) |
| `describe`, `commands` | `GET /runtime/<name>/…` | read-only metadata |
| admin | `create`, `install`, `remove`, `addProject` | owner-only, as commands of a system fragment, so they get the same checks and exposures |

- **The profile and the fragment instances have no public route.** They are reached only through
  DO bindings from the app runtime.
- **Each DO class has an explicit RPC interface** (typed methods), not reflection over its cell.
- The generic `call(uri, adapter, method, args)` and `open(viewUri)` disappear from the public
  surface. A capability a client needs becomes a command (with its exposures, §13) or the content
  endpoint. This also removes base64 over JSON (ARCHITECTURE.md "the JSON API cannot carry bytes").

This is a prerequisite of N1: authorization then covers a small, closed set of operations instead
of every adapter method.

## 6. UI: view objects over A2UI

`src/views/runtime-views.ts`, `src/views/shared-views/` (copied from statewalker-shared at
`9dc9573`); NOTES §11–§13. ADRs `ui-objects-and-shared-views`, `a2ui-profile-the-one-wire`.

### 6.1 One view hub per app runtime [built, changed]

- **The app runtime is the view hub.** View types are contributions:
  `viewType({ type, fields, data, load, components, actions, watches })`.
- **[changed]** v1.1 gave each plugin its own `ViewHub` in its `PluginServerDO`. The prototype
  keeps one hub in the runtime, because the runtime already holds the workspace, the registry and
  the fragments' code. Loads and actions are therefore calls in one process, an editor composes
  adapters of several fragments, and one connection per subscriber carries every surface. A
  fragment instance holds only its own data.
- **The object model:**
  - `fields` are written by subscribers (drafts, the last writer wins);
  - `data` is written by the app only (`continuous` fields that the hub's access policy refuses to
    subscribers);
  - `load(view, scope)` computes the data from `params`: on open, on restore, after each action,
    and when a watched resource changes;
  - what `load` or an action changed is written back field by field (`hub.write` by `app`), so
    every connection gets only `updateDataModel` at those paths.
- **Fragments publish** through the runtime's `Views` adapter: `open(ref)`, `reload`, `update`,
  `close`, `list`, `get`. An editor is a ref, `{ id: "editor:<uri>", type, params: { uri } }`:
  one editor per resource, shared by every connection.
- **Snapshot:** refs and subscriber fields (kv `views`). After a wake, objects reopen through
  `load`, with drafts on top.
- **Reconnect:** the client's `hello` names the surfaces it keeps. It gets `updateComponents` and
  the data model back (no `createSurface`), `deleteSurface` for the gone ones, and its pending
  writes are sent again with their call ids.
- **Wire:** shared-views' own `serve` and `ClientStub`, so versions at `/meta/version`, run
  statuses at `/meta/actions/<event>`, refusals and the pending layer come with them.

**Fixes and open points:**
- **[fix T11]** Connections are standard WebSockets (`accept()`), which keep the runtime in memory
  while anyone watches. Use hibernatable sockets (`ctx.acceptWebSocket`): the runtime sleeps
  between frames and restores its hub on the next one. Keep the socket on the app runtime, never on
  an instance (v1.1 §10.2).
- **[fix T13]** web_core accepts only UAX #31 ids, so the adapter rewrites `.` to `_` in every
  component id and reference. Fragments should emit valid ids, and the rewrite should go.
- The `#hubNow` workaround (a view's `load` that reads `Views` while the hub restores that very
  view) is a re-entrancy symptom. Keep it, but restore without awaiting from inside `load`;
  T11 touches this code anyway.
- **[deferred]** Per-connection UI state (selection, open folders): today everything on an object
  is shared. It becomes a question once runtimes are shared by several users (N1, §12.4).
- **[deferred]** Versioned fields with first-writer-wins (`base`, stale check): the copied
  shared-views has them, and nothing here needs them yet.

### 6.2 The renderer [built]

`web/app.tsx`, `web/components.tsx`, `web/workbench.tsx`, `web/shared-views-react/` (copied),
`web/ui/` (shadcn/ui, copied).

- React 19, `@a2ui/web_core` (strict validation), shadcn/ui (new-york, Tailwind v4, no Radix),
  and DockView 8 panels themed from the same CSS tokens. Dark mode is the `.dark` class. Below
  768 px, one surface at a time.
- **The catalog, as built:**
  - A2UI basic: `Text`, `Column`, `Row`, `Card`, `Button`, `TextField`;
  - app types: `Heading`, `Divider`, `Image`, `TreeRow`, `Toolbar`, `FilePanel`, `FilesTree`;
  - the chrome: `Workbench` (the menu bar, dialogs, toasts, keys) and `SettingsDialog`.
- **The page holds no application code, no language and no preference.** It draws what the hub
  sends. The `workbench` object carries `locale`, `texts` (the page's own `page.*` keys) and
  `theme`.
- v1.1's list (Tabs, Accordion, Dialog, Drawer, Sheet, Table, Tree, Select, Switch, Checkbox, …)
  is added **when a fragment needs it**, each with its JSON schema over A2UI's common types.
  Dialogs and menus stay part of the workbench component, not A2UI components.

### 6.3 Client halves: custom components [built, fix T6]

`fragments/pdf/` (EmbedPDF), `fragments/explorer/client.ts` (FileTransfer), NOTES §8.

- A fragment declares `client: { source, components }`. `scripts/build.ts` builds it to
  `build/fragments/<id>.js`, and the page imports every module that `clientModules()` lists, before
  the first surface. `activate(renderer)` defines components by name. The contract (props, the
  component's name) is in the fragment's `api.ts`.
- **Client halves are trusted page code** (same realm as the page). They reach content by URI
  through the runtime, never directly: after T2, through the content endpoint.
- **[fix T6]** The module list is read once, at page start, so installing or removing a fragment
  changes the page's components only after a reload. The `workbench` object should carry the list,
  so the page loads new modules and unregisters removed components when it changes.

## 7. Drag and drop [built, deferred: Dragology]

- **Built:** HTML5 drag and drop in the file panels and the tree. A drop runs `files/drop
  { source, target, op? }`, which asks Copy or Move when `op` is absent. Since synthetic mouse drags
  never trigger HTML5 drag-and-drop events, the runs check drops through the command and a dispatched `DragEvent`.
- **The rule from v1.1 §7 holds:** speculate on the client, commit with one action or command, and
  reconcile through the data model. The prototype is that rule with no speculation.
- **[deferred]** Dragology, the shared client drag model (`/workspace/drag`, drop-zone bounds) and
  diagram views come with the first fragment that needs spatial dragging.

## 8. Branding [fix T7]

- An application declares `branding: { title, accent }`, but nothing reads it.
- **The clean approach:** `branding` (`title`, `logo` as an asset, `favicon`, theme tokens as CSS
  variables) is application data, and the user may override parts of it in the profile.
  - The `workbench` object carries the resolved branding, as it carries `theme` and `locale`.
  - The page applies it to the document: the title, the favicon, and the tokens on `:root`.
  - Logos and favicons are fragment or application assets, so sidecars can replace them per
    language.

## 9. Languages (i18n and l10n) [built, changed]

`fragments/l10n/`, `fragments/<name>.<locale>/`; NOTES §15.

- **[changed]** v1.1 resolved bundles on the client. **The runtime translates**, because view
  objects are shared by every connection, so they speak the runtime owner's language (a setting in
  the user scope). The page holds no language.
- **Bundles are contributions** (`messages(locale, texts, namespace?)`), with the English inline at
  each use as the fallback.
- **Resolution:** for each locale of the chain (`fr-CA`, `fr`, then `en`), the namespace's own
  bundles (the fragment's and its sidecars'), then the language packs'; then the inline English.
- **Formatting:** values by `Intl`, plural forms by `Intl.PluralRules` (`items.one`, `items.few`).
- **Keys derived from contributions:** `menus.<menu>.<command>`, `settings.<key>.title`,
  `settingsGroups.<id>.title`, `page.*`.
- **Assets per language:** a sidecar's file replaces the main fragment's of the same name
  (`L10n.asset`).
- **The default is English, not the browser's language.** Choosing a language is the user's act.
- **Kept in English:** errors from the storages, commands' API titles, MIME type names.
- **Limit, accepted:** two people sharing one runtime see one language (§12.4).

## 10. Files

### 10.1 FilesApi everywhere [built, fix T10]

`fragments/files/`, `src/storage/files-backends.ts`; NOTES §6, §10.

- **Every storage is a `@statewalker/webrun-files` `FilesApi`.** Files are adapters of the files
  fragment:
  - `ProjectFiles` (project level): the real FilesApi, a `webrun-files-rpc` client;
  - `FileContent` (resource level): `text`, `bytes`, `write`, `remove` and `exists`, built from
    webrun-files utilities. `write` calls `resource.changed()`.
- **The files instance serves the storages:** one server method, `rpc(spec, method, args)`,
  answers through `newFilesRpcServer({ fs })` per open FilesApi. `Uint8Array` chunks cross DO RPC
  on every host.
- **[fix T10]** The measured cost: a first read of a small file takes 7 calls to the instance
  (`exists`, `openRead`, four read-ahead `readChunk`, `closeRead`), and a write takes 3. Each one is
  a DO RPC. Add a small-file fast path: the open call returns the content when it fits in one
  chunk, in webrun-files-rpc itself, so every FilesApi user gains.
- **[deferred]** Changes from outside the runtime (another runtime, a sync, a program on a mounted
  folder): `changed()` is local. Version reads by `stats().lastModified`, or a watcher in the files
  fragment, belong there.

### 10.2 Backends registered by the host [built]

| Backend | Hosts | FilesApi |
|---|---|---|
| `sqlite` | all | `SqliteFilesApi` in the files instance's DO SQLite (`tablePrefix` per project, blocks under DO's 2 MB row limit) |
| `node` | CellB on Node, in process | `NodeFilesApi` |
| `opfs`, `local` | CellB in a browser tab | `BrowserFilesApi` (OPFS, or a picked folder whose handle is kept in IndexedDB) |
| `s3` | all | `S3FilesApi` on `@aws-sdk/client-s3` (browser build; a DOMParser stand-in where there is none) |
| `page-opfs`, `page-local` | any host, through a connected page | §10.3 |

Registering a backend is host code (`src/hosts/entry-*.ts`), not fragment code. `describe().backends`
tells the explorer what it can mount.

### 10.3 Storages a page holds [built]

`src/storage/page-files.ts`, `web/page-storages.ts`.

- A browser's OPFS and the folders a person picked exist only in that browser, while the runtime
  may run anywhere. So **the page serves them**: a page connection carries webrun-files-rpc calls
  as JSON frames (`{ id, spec, method, args }`, bytes as `{ $bytes: base64 }`), with a 30 s timeout.
  With no page connected, the calls fail at once and the explorer shows why.
- A picked folder needs permission again after a reload: File > Grant Folder Access Again (a user
  gesture).
- This is v1.1 §9.2 (`attachLocalFilesRpc`), done as a connection rather than an RPC target.
  **[fix T1]** folds it into the page-services connection of §5.4. The vault's unsealing uses the
  same connection (§11).

### 10.4 Errors [fix T5]

Errors are message strings today. **The clean approach:** a `PlatformError` with a `code`, kept
across RPC, the JSON API and notifications: `NOT_FOUND`, `EXISTS`, `PERMISSION_REQUIRED` (a page
must re-grant), `MOUNT_OFFLINE` (no page connected), `VAULT_LOCKED`, `CAPABILITY_DENIED`,
`LOOP_DETECTED`, `CONFLICT`. The explorer and agents branch on the code, not on text.

## 11. Profile and vault [fix T3]

`src/cells/profile-cell.ts`, `src/vault/vault-client.ts`, `runtime-cell.ts` `Vault`; NOTES §4.

- **The profile** holds settings (user scope), the user's mounts and the sealed vault: a header
  (salt, wrapped data key) and sealed entries, with AES-GCM data keys wrapped by a PBKDF2 key, as
  in system.profile. Nothing on the server can read a secret.
- **Unsealing is a page service.** The runtime asks a connected page, which holds the password, to
  seal or unseal. An unsealed secret stays in the runtime's memory until it sleeps. `Vault.put(key,
  value)` returns `vault:<key>`, and `Vault.fill(value)` replaces every reference in a structure.
  *(Uncommitted.)*
- **[fix T3]** S3 does not use the vault yet: the secret key is in the storage spec, which now
  sits in the profile's `runtime/mounts` setting in plain text.
  - The clean path: `s3/add` and `s3/edit` call `Vault.put`, and the mount keeps `vault:<key>`.
  - The files fragment's adapter calls `Vault.fill(spec)` before it opens the storage, so the
    filled spec travels to the instance in memory only.
  - `describe` and every answer keep the references.
  - A test checks that `profile.dump()` and the runtime's kv contain no secret.
- **Limit, accepted for now:** with no page connected (an agent alone, an alarm), the vault is
  locked, and storages that need a secret fail with `VAULT_LOCKED`. Passkeys or a device key are
  other ways to unwrap (open question Q3).

## 12. Authentication and authorization [built N1]

Built on 2026-12-13 (prototype NOTES §21, commit `8d5097e` on `prototype/platform-model`), with Q1 and Q2
answered by the defaults: a development issuer (`POST /auth/dev-login`), the root key held by the
Worker gateway as bindings. Deviations: the operation is the method's name (`describe`, `run`,
`read-content`, `view`, `storage`, …) with a `needs(level)` fact beside it; a command's `class`
and `exposed` come from its token (`commandToken(id, { access, expose })`); a reader cannot run
any view action (`AccessPolicy.canRun`); revocation and the console audit sink are not built (the
audit is an in-memory ring read by a debug method).

### 12.1 Principals and tokens

- **Authentication happens at the gateway.** A person signs in (the mechanism is open, Q1; the
  prototype uses a development issuer), and the gateway mints a Biscuit **session token** with the
  host's root key (a secret binding of the Worker):
  `user("alice"); session({id}); check if time($t), $t < {expiry};`.
- **Delegation is attenuation, done by the holder** (`@statewalker/webrun-biscuit`, pure
  TypeScript, works in Workers, DOs and browsers):
  - **for an agent:** `check if runtime("alice/files"); check if operation("run"),
    command($c), agent_exposed($c);` plus an expiry;
  - **for another user on a shared runtime:** the owner grants
    `right("bob", "alice/files", "read")` as a fact in the runtime's access list (stored in the
    configuration overlay, ADR `2026-12-11` §4). It is not a token;
  - **for a peer** (N3): an attenuated token checked by HTTPeers.
- Values always go in as Datalog parameters (the `datalog` template), never spliced into the text.

### 12.2 Where the checks happen

| Point | Check |
|---|---|
| Gateway (Worker `fetch`, WebSocket upgrade) | the token is authentic (`verify(rootPublicKey)`), and the route is one of §5.4's entry points |
| App runtime entry points (§5.4) | the **authorizer**, with facts the server injects: `runtime(name)`, `owner(user)`, `operation("run"\|"view"\|"write"\|"action"\|"read-content"\|"write-content"\|"admin")`, `command(id)`, `resource(uri)`, `time(now)`, plus the access list. Deny by default. |
| A view connection | authorized once at connect, for `operation("view")`. Each write and action is checked against the same verified token, kept for the connection. The hub's `access` policy (`canSee`, `canWrite`) is fed from it, and non-writable fields are marked `readOnly`. |
| Inside the runtime | no per-adapter checks: fragments are trusted and share the realm (§2) |
| Profile, fragment instances | unreachable from outside (T1). Only the runtime calls them, through bindings, and the runtime passes the principal (`appRuntime`, `user`) as data for logs. |

Revocation: a token carries a session id. The gateway refuses the ids that the profile lists as
revoked, and tokens are short-lived (refreshed by the page).

### 12.3 Audit

Every authorized or denied entry-point call writes one structured log line: correlation id, user,
runtime, operation, command or resource, decision. No secrets and no raw tokens (v1.1 §10.2).

### 12.4 Shared runtimes

A runtime shared with another user shows that user the same objects, the same drafts and the same
language (§9). That is accepted for N1. Per-connection state (§6.1) and per-user views are
decided if a shared runtime needs them.

### 12.5 N1 acceptance

1. Without a token, every route but sign-in answers 401. With a forged or expired token, 401.
2. Alice's token cannot open, run anything on or connect to `bob/notes`. Bob, given `read` on
   `alice/files`, can connect and see the explorer but cannot write a field or run a write
   command (refusal `not-writable` / `CAPABILITY_DENIED`).
3. An agent token attenuated to `agent`-exposed read commands can run `files/read` and cannot run
   `files/delete`. The agent cannot widen it: an attempt to append a block with fewer checks still
   fails the original checks.
4. `/api/profile/*` and `/api/fragment/*` no longer exist (T1). The page works only through §5.4.
5. Audit lines exist for each allowed and denied call, and contain no token.
6. The scenario runs on all four hosts with a development issuer. Everything verifies, attenuates
   and authorizes in the Worker and in the tab, with no WASM.

## 13. Agents over commands, MCP [built N2]

Built on 2026-12-13 (prototype NOTES §22, commit `2b61bc2`). Deviations: the endpoint is
`POST /mcp/<user>/<name>` (stateless Streamable HTTP, JSON replies); exposures are a list on the
token (`commandToken(id, { access, expose: ["agent", "mcp"], input })`) with the level apart, not
the ADR's object; the schema is JSON Schema written on the token (no Zod); `Workbench.ask` was not
"unavailable" before (it waited): it now fails at once when the hub has no connection. Tested
with the official MCP SDK client; Claude Code itself was not run.

Following ADR `2026-11-21-commands-exposures-and-agents`:

- **Exposures are part of the command contribution:**
  `command(Token, run, { title, exposures: { agent: "read"|"write"|"admin", mcp?: true, http?: true } })`.
  Commands are internal by default.
- **The catalogue is derived from the registry, never stored:**
  - `commands()` gives each command's id, title (translated), JSON Schema of input and output, and
    exposures;
  - the schemas come from the token: `commandToken<A, R>(id, { input, output })` with Zod or JSON
    Schema, so the type and the schema are one declaration.
- **MCP endpoint per runtime:** `/runtime/<name>/mcp`. Its tools are the `mcp`-exposed commands
  (named `<fragment-id>/<command>`, made provider-safe). A call is a `run` under the agent's token
  (§12).
- **Humans are tools.** A command that asks (`Workbench.ask`) shows its dialog to the connected
  pages. With none connected, the call fails with "unavailable", and the agent passes the answer as
  an argument (§5.1). This already works (scenario step 14).
- **Agents as subscribers.** An agent may also connect to the view hub and read surfaces
  (`surfaceText`, `resolveSurface`), as the scenario's "agent" does.

**N2 acceptance:**
1. An MCP client (Claude Code) lists the tools of `alice/files` and runs `files/list`,
   `files/read`, `files/write` and `files/new-file` through MCP. A page connected meanwhile shows
   the new file.
2. A command without `mcp` exposure is absent from the list, and calling it by name is refused.
3. Every tool has an input schema derived from its token, and a call with wrong arguments is
   refused before `run`.
4. `files/delete` without `confirm` from an agent with no page connected fails "unavailable";
   with `confirm: false` it runs.
5. Tool calls carry the agent's attenuated token, and the N1 checks apply.

## 14. HTTPeers as the communication layer [built N3]

Built on 2026-12-13 (prototype NOTES §23, commit `2e19a23`), with Q5 taken as the default:
only HTTP data crosses (the API, the content route, MCP), not the view WebSocket. HTTPeers'
`withAccess` checks mesh membership; the proven peer becomes the authorizer's `peer(id)` fact; a
grant is the owner's token narrowed with `check if peer("…")`. Deviations: revoked ids live in
the runtime's configuration (`revoke(token)`), not the profile; both peers ran in one process
over MessageChannel links, not two machines over libp2p; a Worker host is not a peer yet.

Following ADR `2026-11-21-fragment-host-and-routing` §3:

- A runtime's entry points (§5.4) become reachable across peers under
  `/peers/{peerId}/runtime/<name>/…`. Only HTTP data crosses.
- A peer's access is a Biscuit token granted per runtime (or per command set) and checked by
  HTTPeers, then by the runtime's authorizer (§12.2).
- This is not yet designed. To decide before N3 (Q5): whether the view connection (a WebSocket)
  crosses HTTPeers, or peers use commands and MCP only.

**N3 acceptance** (to be refined when N2 is done):
1. A second machine, as a peer, runs `files/list` on `alice/files` through HTTPeers with a granted
   token, and is refused without it.
2. Revoking the grant stops the next call.

## 15. Failure modes and observability

| Case | Rule | Status |
|---|---|---|
| DO eviction | Rebuild from the stored configuration; reopen views from the snapshot; contributions re-run | **[built]** (scenario steps 9 and 13) |
| A view that cannot reload (a refused S3 key) | Log it, keep what it showed, never crash the runtime | **[built]** |
| A pending dialog across a sleep | The command is interrupted, and the dialog is dropped with a notification | **[fix T12]** |
| Calls between fragments loop | Depth limit on nested `run` → `LOOP_DETECTED` | **[fix T14]** |
| Capability denied | Deny by default, `CAPABILITY_DENIED`, audit line | **[built N1]** |
| Storage offline or unpermitted | `MOUNT_OFFLINE`, `PERMISSION_REQUIRED`, shown under the storage's root | **[fix T5]** (text today) |
| A runtime kept in memory by watchers | Hibernatable sockets | **[fix T11]** |
| Alarms | On the app runtime only (when needed, for jobs; ADR `2026-11-23-commands-tasks-and-jobs`) | **[deferred]** |

## 16. What v1.1 asked for, and where it is now

| v1.1 | Here |
|---|---|
| §1.1 roles | §1, §2 [built] |
| §1.3 invariants | §2.1 (vault: T3; one edge: T1, T2, N1) |
| §2.1 registry, manifests, artifact store | §4 [built: format, catalog]; integrity, revocation [deferred] |
| §2.2–2.3 install, remove | §4.4 [built]; purge T4; live client components T6 |
| §3 facets and standalone DOs | §2 standalone DOs [built]; facets [deferred] |
| §4.1 declarative commands, menus, `when`, lazy | §5 [built]; contributions are data, instances lazy |
| §4.2 adapters instead of extension points | §3.2 [built]; contribution points T8 |
| §5 Biscuit and Datalog | §12 [built N1], changed: boundary checks, not per-adapter |
| §6.1 shared-views | §6.1 [built, changed]: one hub per runtime |
| §6.2 shadcn renderer | §6.2 [built]; more components on demand |
| §6.3 custom components | §6.3 [built]; T6 |
| §7 cross-component DnD, Dragology | §7 [built: HTML5 + command]; Dragology [deferred] |
| §8 i18n | §9 [built, changed]: the runtime translates |
| §8 branding | §8 T7 |
| §9 FilesApi, files-rpc, local mounts | §10 [built]; T5, T10 |
| §10.1 RPC contracts | §5.4: entry points; per-DO interfaces in T1 |
| §10.2 failure modes | §15 |

## 17. TODO: prototype fixes

Ordered by what the next steps need. T1–T3 come before N1.

| # | Fix | Where | Done when |
|---|---|---|---|
| **T1** ✅ | One edge: remove the public `/api/profile/*` and `/api/fragment/*` routes. Give each DO class an explicit typed RPC interface instead of `Cell.call` reflection. Merge the page's storage socket and the vault unsealing into one page-services connection. | `src/hosts/worker.ts`, `src/cells/*`, `src/storage/page-files.ts`, `web/platform.ts` | the page and the scenario work through §5.4's entry points only; a test shows `dump` is unreachable over HTTP |
| **T2** ✅ | Client halves stop calling adapters: add the resource content endpoint (streamed `GET`/`PUT`), and remove `call(uri, adapter, method)` and `open(viewUri)` from the public surface | `runtime-cell.ts`, `fragments/{pdf,explorer,markdown}/client.ts` | upload, download and the PDF viewer work by URL; no base64 over JSON |
| **T3** ✅ | Finish and commit the vault work: S3 secrets via `Vault.put`, `vault:` references in mounts, `Vault.fill` before opening a storage, `VAULT_LOCKED` when no page can unseal | `fragments/s3/commands.ts`, `fragments/files/adapters.ts`, `runtime-cell.ts` | a test: no secret in `profile.dump()` or the runtime's kv; scenario step 15 passes |
| T4 | `remove(id, { deleteData })` deletes the instance's storage after a confirmation | `runtime-cell.ts`, `fragment-cell.ts` | **built** (statewalker/statewalker-platform#282): data kept by default; deleted on request (test) |
| T5 | `PlatformError` with codes, kept across RPC, the JSON API and notifications | `src/model/`, files backends, explorer | the explorer and tests branch on codes |
| T6 | Live client halves: the `workbench` object carries the module list, and the page loads and unregisters on change | `runtime-cell.ts` `clientModules`, `web/app.tsx` | installing pdf without a reload opens a PDF in the viewer |
| T7 | Branding: resolved application branding (+ profile overrides) on the `workbench` object, applied by the page | `apps/*.ts`, `fragments/workbench/`, `web/` | title, favicon and accent change per application |
| T8 | Contribution points: the core keeps adapters, commands and view types; menus, settings and texts become points owned by workbench, runtime and l10n | `src/model/{fragment,registry}.ts` | adding a new kind needs no change to `src/model` |
| T9 | Cache the profile's settings in the runtime, refreshed when a connection opens and on `set` | `runtime-cell.ts` `#runtimeAdapters` | resolving a setting makes no profile RPC after the first |
| T10 | Small-file fast path in webrun-files-rpc (content returned by the open call) | webrun-files (upstream), `fragments/files/` | a first small read is 1–2 instance calls |
| T11 | Hibernatable WebSockets for view and page connections | `src/hosts/worker.ts`, `runtime-cell.ts` `serve` | a watched runtime can be evicted, and the next frame restores it |
| T12 | On wake, drop stale dialogs and notify "interrupted" | `fragments/workbench/` | test: a sleep during a dialog leaves no dialog and one notification |
| T13 | Fragments emit UAX #31 component ids; remove the `.`→`_` rewrite | `fragments/*/views.ts`, `runtime-views.ts` | no rewriting code |
| T14 | Depth limit on nested `runtime.run` → `LOOP_DETECTED` | `runtime-cell.ts` | test with a command that runs itself |
| T15 | MIME types from the files fragment (or a contributed table), not a fixed table in the workspace | `src/model/workspace.ts`, `fragments/files/` | a fragment adds a type without touching `src/model` |
| T16 | Settings declare their scope; `profile`-scoped settings skip workspace and project | `src/model/fragment.ts`, settings adapter | the language cannot be set in the workspace scope |

## 18. Next steps

1. **N0: cleanups that N1 builds on:** T1, T2, T3. **Done 2026-12-13** on branch
   `prototype/platform-model-edge` (`4134949`, prototype NOTES "§20. One edge, a closed client
   surface"). T3 had already landed in
   `10ab67c` (NOTES §17); N0 added the check that no disk holds a key in clear. Differences from
   §5.4 as written:
   - the JSON API keeps `POST /api/runtime/<method> { name, args }`: a closed list of methods
     (`src/cells/rpc.ts`) closes the edge, so the `/runtime/<name>/…` URL shape was not needed;
   - the content route is `GET`/`PUT /api/runtime/content?name=&uri=`, whole bytes (not streamed);
   - the page's storage connection (`/ws/storage/<name>`) already carried the vault, so it is the
     page-services connection;
   - inspection the scenario needs (adapters, disks) is on debug routes, off unless `DEBUG_API`
     is "1".
2. **N1: authentication and authorization** (§12), on webrun-biscuit, at the edge. **Done
   2026-12-13** (`8d5097e`, prototype NOTES §21); deviations in §12's header.
3. **N2: agents over commands, MCP** (§13). **Done 2026-12-13** (`2b61bc2`, prototype NOTES §22).
4. **N3: HTTPeers** (§14), after Q5 is decided. **Done 2026-12-13** (`2e19a23`, prototype NOTES §23),
   Q5 taken as "HTTP data only".

T4–T16 are taken when they block something, or alongside a step that touches the same code
(for example T11 with N1's connection checks, T5 with N1's `CAPABILITY_DENIED`). Each step follows
v1.1's plan: a prototype on the platform as it is, an acceptance list (above), tests first, and a
decisions-and-lessons note added to the prototype's NOTES.md.

## 19. Deferred

- **Untrusted fragments:** their own isolate (Worker Loader or a separate Worker), adapters reached
  through RPC proxies, per-call capability checks at that proxy, the instance as a facet. They come
  together, when a third-party fragment is wanted. v1.1 §3 (facets: isolated SQLite, `abort` and
  `delete`, no alarms, nesting depth 4) applies then.
- **Fragment artifacts:** a content-addressed store, integrity, signatures, `revoked`/`deprecated`,
  version resolution, features, consent screens, migrations (ADRs `2026-11-20-fragment-lifecycle`,
  `2026-12-11`).
- **Dragology** and diagram views (§7).
- **Natures, builders, VCS** as project-level providers with a `nature` condition beside `mime`.
- **Per-connection UI state** and versioned fields (§6.1).
- **Changes from outside the runtime** (§10.1).
- **A client-side workspace** built from the same provider data (root#739).

## 20. Open questions

- **Q1.** How does a person sign in (passkeys, OIDC, a magic link)? N1 starts with a development
  issuer either way. *(N1 built the development issuer; the real mechanism stays open.)*
- **Q2.** Who holds the root signing key: the Worker gateway (a secret binding), or the profile per
  user? The proposal is the gateway, since the profile is per user and the key is per host.
  *(Taken for N1: the gateway's bindings `AUTH_SECRET_KEY` / `AUTH_PUBLIC_KEY`.)*
- **Q3.** Should the vault be unlockable without a page (passkeys, a device key, a key wrapped for
  the server), so that agents and alarms reach storages that need secrets?
- **Q4.** Can CellB host facets and hibernatable sockets the way workerd does? This decides T11 on
  CellB, and the deferred isolate tier.
- **Q5.** Does the view connection cross HTTPeers, or do peers use commands and MCP only?
  *(Taken for N3: commands and MCP only; reopen if a remote page must watch a runtime.)*
