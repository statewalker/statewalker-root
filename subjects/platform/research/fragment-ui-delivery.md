# How fragments deliver their UI: A2UI surfaces, client halves, webrun-views, `packages-react/`

**Question** ([statewalker-root#854](https://github.com/statewalker/statewalker-root/issues/854),
question 2): how does a fragment's UI reach the screen, in detail and from the code? The parts:

- what a fragment declares;
- how A2UI surfaces are built and served;
- how the page renders them;
- where components are defined.

Also: whether and how the platform uses statewalker/webrun-views and webrun-views-react, and why
`packages-react/` still exists (each package there, who uses it, which are leftovers of the retired
line, #760).

**Read at:** statewalker-platform `main` 6f1e40a (2026-12-17), webrun-views `main` 76becb5
(`webrun-views` 0.3.0, `webrun-views-react` 0.5.0). The companion note on question 1 is
[core-package-merge](core-package-merge.md).

## Short answer

- **A fragment's UI is two halves.**
  - The **server half** declares *view types* (`viewType({ type, data, fields, load, components,
    actions })`) in its `contributes`. A view type builds A2UI 1.0 components with
    `core.kernel/a2ui`'s builders and runs in the app runtime, never in the page.
  - The **client half** is optional: a module named by `client: { source, components }`. It runs in
    the page and adds components the A2UI basics lack (an editor, a tree), the tab title, icon and
    zone of its surfaces, and page-only menu items.
- **The runtime serves view objects as surfaces.** Its view hub (`core.app-runtime`'s
  `RuntimeViews`) is webrun-views' `DeclarativeViews`. Every open view object is one A2UI surface,
  served to every subscriber connection (a page, another tab, an agent) by webrun-views' `serve`,
  over a WebSocket through the edge or over a port to the CellB worker in the tab.
- **The page renders them in one React tree.** It is `core.workbench.view-shadcn`'s `startPage`.
  It holds a webrun-views `ClientStub` for the state, mirrors it into `@a2ui/web_core`, and draws
  each surface with webrun-views-react's `ViewsSurface` inside a DockView panel. The component
  registry has three sources:
  - webrun-views-react's ten basic types;
  - the page's own five (`Heading`, `Workbench`, `WorkbenchDialog`, `Toolbar`, `SettingsDialog`);
  - those the client halves add.
- **webrun-views is the platform's whole views layer, not an option beside it.** The platform takes
  from it the hub, the declarative view types, the wire (`serve`, `ClientStub`, `Port`) and the
  `ui` builders. It takes the React renderer (`createRegistry`, `ViewsSurface`, `SurfaceMirror`)
  from webrun-views-react.
- **`packages-react/` holds two packages, not nine.** Both are core:
  - `core.workbench.view-shadcn`, the page;
  - `ui.view.shadcn`, the shadcn/ui kit.

  The other seven the ticket names were deleted on 2026-12-15 and 2026-12-17 (#760, #827). No
  leftover of the retired line remains in the folder. It exists as the React boundary that
  `scripts/check-no-react.mjs` and Biome enforce (`packages/` stays React-free), and whether it
  stays a separate folder is still open on #712.

## 1. The picture

```mermaid
flowchart LR
  subgraph fragment["a fragment (fragments/&lt;id&gt;)"]
    idx["src/index.ts<br/>defineFragment: contributes viewType, commands, menus;<br/>client: { source, components }"]
    views["src/views.ts<br/>viewType: data, load, components(), actions"]
    client["client/client.tsx<br/>activate(renderer): component / define / surface / pageItems"]
  end
  subgraph kernel["core.kernel"]
    a2ui["./a2ui<br/>text, row, column, list, field, button, act, image"]
    vt["./views<br/>ViewType, View, ViewRef"]
    cc["./client<br/>ClientRenderer, ClientModule, SurfaceInfo"]
  end
  subgraph wv["webrun-views (L1)"]
    ui["ui builders"]
    decl["declarative: DeclarativeViews"]
    serve["serve(hub, port)"]
    stub["ClientStub"]
  end
  subgraph rt["core.app-runtime (in the runtime's Durable Object)"]
    hub["RuntimeViews extends DeclarativeViews<br/>Views adapter: open(ref), reload, close"]
  end
  subgraph page["the page (browser)"]
    pb["core.page.browser<br/>connect(): WebSocket or CellB tab port"]
    wb["core.workbench.view-shadcn<br/>startPage, pageRegistry, DockView"]
    wvr["webrun-views-react<br/>SurfaceMirror → @a2ui/web_core → ViewsSurface"]
    kit["ui.view.shadcn"]
  end
  views --> a2ui --> ui
  views --> vt --> decl
  client --> cc
  hub --> decl
  hub --> serve
  serve <-->|"A2UI frames over a Port"| pb
  pb --> stub
  wb --> stub
  wb --> wvr
  wb --> kit
  client -.->|"imported by the page, activate()"| wb
```

## 2. What a fragment declares

`defineFragment` (`core.kernel/src/fragment.ts`) takes, among its fields:

| Field | UI role |
|---|---|
| `contributes: (f) => [...]` with `viewType({...})` | The view types this fragment's objects are made of. Registered by type name in the registry (`registry.addViewType`); a second fragment taking the same type name is refused. |
| `contributes` with `command(...)` and menu items (`{ menu, command, title, group, when, key, icon, args }`) | What the workbench's menu bar, context menus and status bar show. The workbench's own view object reads them, the page draws them. |
| `settings` and `settingsGroup` / `setting` contributions | Drawn by the settings dialog (the workbench's `SettingsDialog` component). |
| `assets: [...]` | Files under `assets/`, copied by the build to `fragments/<id>/assets/` (a declared file missing, or a file not declared, fails the build). A menu icon `asset:<file>` points at one. |
| `client: { source, components, entries? }` | The client half's module (`client/client.tsx` for React, `src/client.ts` for plain DOM), the component type names it defines, and optional extra page modules (`entries`, built to `fragments/<id>/<name>.js`, for example the sandbox's iframe runtime). |

A **view type** (`core.kernel/views`'s `ViewType`, webrun-views' `DeclarativeType` with the
runtime's `CommandScope` as its context) has:

- **`data`:** keys only the app writes;
- **`fields`:** keys subscribers write, such as drafts;
- **`load(object, scope)`:** fills `object.data` from the workspace;
- **`components(view)`:** the A2UI components, as builder calls;
- **`actions`:** named handlers that get `{ object, input, scope }`. Every object also has `close`;
- optionally **`watches`** (reload when a resource changes) and **`autosave`**.

A **client half** (`core.kernel/client`'s `ClientModule`) exports:

- **`activate(renderer)`**, where `renderer` (`ClientRenderer`) offers:
  - `define(name, render, props)`: a plain-DOM component, returning an element or
    `{ element, update, dispose }`;
  - `component(name, Component)`: a React component of the page's registry, given
    webrun-views-react's `ComponentProps`;
  - `surface(info)`: a surface's tab title, short title, icon, zone (`main`, `side`, `aside`,
    `settings`), width and `home`;
  - `pageItems(menu, items)`: menu items only a page can run, such as a folder picker;
- **`contributes(link)`:** adapters on the page's own Workspace, local or proxied to the runtime's
  commands;
- **`start(context)`:** runs once the page shows its runtime (the explorer opens itself).

What each fragment does today:

| Fragment | Client half | Defines |
|---|---|---|
| `system.explorer` | `client/client.tsx` (React) | `FilesTree`, `FilePanel`, `MountsTable` (component); a `file` page item; surfaces |
| `system.files` | `src/client.ts` (DOM) | `CodeEditor` (define, CodeMirror) |
| `system.s3` | `src/client.ts` | surfaces only |
| `org.statewalker.notes` | React | `NoteEditor` (component); surfaces |
| `org.statewalker.notes-export` | `src/client.ts` | surfaces only |
| `org.statewalker.markdown`, `.pdf`, `.portable-text` | DOM / React | `define`: the editor or viewer |
| `org.statewalker.chat`, `.wiki`, `.peershare`, `.fsm-process`, `.sandbox` | React | `component`: their views' bodies; surfaces |
| `system.workbench`, `system.l10n`, `org.statewalker.hello`, `.image`, `.javascript`, `.assistant`, … | none | Their views are basic A2UI only (`image` uses the `Image` type). |

**Example: the notes view** (`fragments/org.statewalker.notes/src/views.ts`). Its components:

```ts
column("root", ["title", "composer", "empty", "withCopy", "withoutCopy", "actions", "status"]),
text("title", bind("/title"), "h4"),
{ id: "composer", component: "NoteEditor" },          // the client half's component
list("withCopy", "note", "/withCopy"),                  // a template per array item
row("note", ["note.text", "note.copy", "note.remove"]),
...act("note.remove", bind("/remove"), "remove", { id: bind("id") }),  // the view's action
```

`load` fills `/title`, `/withCopy`, `/labels` and the rest from the notes, the settings and the
translations. `actions.remove` runs the command `RemoveNote`, which changes the notes, and the
hub reloads the object. The client half (`client/client.tsx`) defines `NoteEditor` (CodeMirror,
from `system.files/code-editor`). It reads the view's model with `useModel` and sends the typed
text with `runOn(client, surfaceId, "add", { text })`.

## 3. How surfaces are built and served

- **Builders.** `core.kernel/a2ui` (`a2ui-messages.ts`) is a thin layer over webrun-views' `ui`. It
  adds three things:
  - `text(id, v, "h1".."h5")` gives the page's `Heading` type;
  - `button(id, label, commandToken, context)` names a command by token, so the context is
    type-checked against its arguments;
  - `act(id, label, action, context)` names an action of the view object.

  Bindings are `{ "@path": "/pointer" }` (webrun-views' `bind`). `a2ui-views.ts` adds the shared
  `Editor` view token (`editor:<uri>` surfaces) and `editorHead`.
- **Opening.** A fragment opens a view with the `Views` adapter (`runtime/views`):
  `open(ref: { id, type, params })` publishes the object, or finds it open. Its id is its surface
  id: `editor:<uri>` for an editor, and a fixed id for a singleton view (the notes view). A view
  opened with `params.user` is one member's alone (`audienceOf`, `canSee`). The other members are
  never sent it, and their writes and actions on it are refused.
- **The hub** (`core.app-runtime/src/runtime-views.ts`, `RuntimeViews extends
  DeclarativeViews<CommandScope>`) runs the declarative types from the registry, looked up live as
  fragments come and go. It adds four things over webrun-views:
  - component ids become UAX #31 identifiers (`head.title` becomes `head_title`, since web_core
    refuses dotted ids);
  - an action runs as the connection that sent it (`withCaller(scope, token)`). If two different
    tokens share one client id, the action is refused;
  - read-only connections (users with `read`) cannot write or act;
  - the open objects' refs and fields are saved to the runtime's kv (`"views"`) and reopened after
    a wake.
- **Serving.** `RuntimeCell.serve(port, as)` (`runtime-cell.ts`) calls `hub.serve`, which is
  webrun-views' `serve(hub, port, …)`, once per subscriber connection. Its frames:

  | Direction | Frame | When |
  |---|---|---|
  | client → server | `hello { clientId, knownSurfaces }` | first, on each connection (a reconnect names the surfaces it holds, which are resumed) |
  | server → client | `createSurface` (with the `sw_views` profile: field policies, actions), `updateComponents`, `updateDataModel "/"` | an object published, or seen for the first time |
  | server → client | `updateDataModel <path>`, then `/meta/version` | a field changed |
  | server → client | `deleteSurface` | an object closed or hidden from this client |
  | client → server | `callAgentFunction setData` → `agentFunctionResponse` | a write to a field (only fields the client may write are in its profile) |
  | client → server | `action { name, context }` → `/meta/actions/<event>` status and `agentFunctionResponse` | a button |

- **Transports.** The page connects with `core.page.browser`'s `connect(runtime, onClose, kind)`.
  A tab running CellB in a worker gets a port to it (`tab.connect`). Otherwise the page opens a
  WebSocket to `connectionPath(kind, runtime)` under `/runtimes/<user>/<name>/` (ADR
  runtime-urls-discovery-and-peers), with the page's token. The edge checks the signature and the
  expiry; the runtime admits the connection by kind (`RuntimeCell.admit`). A `runtime` connection
  (the view hub) and an `events` connection need `read`, and a member with `read` only is served
  read-only. A `storage` connection (the page's storages and the vault) is the owner's (`admin`). A
  view connection is `kind: "runtime"`. The page also opens an `events`
  connection for its attached Workspace and a `storage` one to serve its own storages.

## 4. How the page renders them

```mermaid
sequenceDiagram
  participant P as page (startPage)
  participant R as app runtime (RuntimeCell)
  participant H as view hub (RuntimeViews)
  participant C as client halves (fragments/<id>.js)
  P->>R: rt("describe"), else rt("create") and onCreate
  P->>R: rt("attach")
  R-->>P: AttachSnapshot: providers, projects, clients [{id, module, components}]
  loop each client half
    P->>C: import(new URL(module, BASE))
    C->>P: activate(pageRegistry): component / define / surface / pageItems
  end
  P->>P: attachWorkspace(snapshot, link, halves)
  P->>R: connect(kind "events"): RuntimeEvents → workspace.changed(uri)
  P->>R: connect(kind "runtime"): ClientStub hello
  R->>H: hub.serve(port)
  H-->>P: createSurface / updateComponents / updateDataModel (every visible object)
  P->>P: servePageStorages; createRoot(App)
  P->>R: run(ShowWorkbench): the workbench's object opens, drawn as the header
  loop client halves' start()
    P->>R: e.g. the explorer opens its view
  end
  Note over P: a Button → ClientStub.run → action frame → hub runs the action → updateDataModel
```

The render path for one surface:

1. `ClientStub` (webrun-views) holds each surface's components, data model and profile, with this
   client's pending writes laid over the server's values.
2. `useSurfaceMirror` / `SurfaceMirror` (webrun-views-react) mirrors the stub into
   `@a2ui/web_core`'s `MessageProcessor` (strict validation). Writes and actions go back through the
   stub, never through web_core's own binding.
3. `ViewsSurface` draws the surface with web_core's `NodeResolver` and the page's **registry**.
4. The page places each surface in **DockView** by the `SurfaceInfo` its client half gave
   (`surfaces.ts`). The zones are `main` (editors), `side` (the explorer), `aside`, and `settings`
   (inside the settings dialog). On a phone (below 768 px) one surface shows at a time, chosen in a
   tab strip. Closing a panel runs the object's `close` action for every connection.

The workbench (menu bar, dialogs, notifications, status bar) and the settings dialog are
`system.workbench`'s own view objects. The page draws them through its own component types; that is
the one fragment the page may name (ADR minimal-core, amendment: `RENDERS`).

## 5. Where components are defined

| Where | Types | How |
|---|---|---|
| webrun-views-react `basicComponents` (`components.tsx`, `catalog.ts`) | `Text`, `Column`, `Row`, `Card`, `Button`, `TextField`, `ChoicePicker`, `CheckBox`, `Divider`, `Image` | React, drawn with webrun-views-react's own shadcn-style primitives in `src/ui/` (12 files, 681 lines: button, card, checkbox, field, input, …) |
| core.workbench.view-shadcn `pageRegistry` (`components.tsx`) | `Heading`, `Workbench`, `WorkbenchDialog`, `Toolbar`, `SettingsDialog` | React on `ui.view.shadcn`, each with the JSON schema web_core needs to resolve bindings |
| fragments' client halves, `renderer.component` | `FilesTree`, `FilePanel`, `MountsTable`, `NoteEditor`, chat, wiki, peershare, fsm-process and sandbox views | React components of the same registry, in the same React tree |
| fragments' client halves, `renderer.define` | `CodeEditor`, the Markdown editor, `PdfViewer`, the rich-text editor | plain DOM, wrapped by the page in a React component (`domComponent`), updated in place when the component gives `update` |

**How the code gets to the page.** There is no import map and no per-fragment build at run time.
`devkit.app-shell.node`'s `appBuilder().buildWeb()` makes **one Rolldown build per application**:

- the inputs are `app: web/main.tsx` and one `fragments/<id>` per client half of the application's
  catalog (`webInputs`);
- what they share (React, CodeMirror, Portable Text) goes into `chunks/`, loaded once, so a client
  half renders with the page's own React;
- **one Tailwind build** (`web/styles.css`, with `@source` over every `fragments/*/src` and
  `fragments/*/client`, the page package and webrun-views-react's sources) gives `app.css`.

The runtime lists the client halves for the snapshot (`clientModules()`: `fragments/<id>.js`). For
the template application the page bundle is 1.65 MB minified, mostly dockview-core (22%),
`@a2ui/web_core` (19%) and react-dom (15%) ([core-package-merge](core-package-merge.md) §3).

**This differs from [react-only-shell-with-shared-modules](../adr/2026-11-18-react-only-shell-with-shared-modules.md)**
(2026-11-18) on all three points:

- it chose "no framework-neutral `mount(el)` adapter"; the code has `define`, which is one;
- it chose an import map for shared modules; the code has one build;
- it chose prebuilt CSS per fragment; the code has one Tailwind build per application.

By [prototype-is-the-platform](../adr/2026-12-14-prototype-is-the-platform.md) decision 2, the ADR
is the one to amend, unless the human wants installable fragments built apart. That question
belongs to #644 and #842 (fragment archives and versions).

## 6. webrun-views and webrun-views-react in the platform

Every symbol the platform imports from them (statewalker-platform `packages/`, `packages-react/`,
`fragments/`, `apps/`):

| Package · symbol | Used by | For |
|---|---|---|
| `webrun-views` · `ui`, `bind`, `Bound`, `ButtonVariant`, `DataBinding`, `A2uiComponent`, `ActionFrame`, `ServerFrame` | core.kernel (`./a2ui`) | the A2UI builders and types fragments write views with |
| `webrun-views/declarative` · `DeclarativeType`, `DeclarativeActionContext`, `ViewCopy`, `ViewRef` | core.kernel (`./views`) | the view type contract |
| `webrun-views/declarative` · `DeclarativeViews` | core.app-runtime | the runtime's view hub (`RuntimeViews` extends it) |
| `webrun-views` · `serve`, `Port`, `RunOutcome` | core.app-runtime | serving the hub to each connection |
| `webrun-views` · `ClientStub`, `Port` | core.workbench.view-shadcn; 6 client halves (types) | the page's state of its surfaces |
| `webrun-views-react` · `createRegistry`, `bindable`, `ComponentSchema`, `useClientChanges` | core.workbench.view-shadcn | the page's component registry |
| `webrun-views-react` · `ViewsSurface`, `useSurfaceMirror`, `SurfaceMirror`, `SurfaceCtx` | core.workbench.view-shadcn | drawing surfaces (panels, settings dialog) |
| `webrun-views-react` · `ComponentProps` | core.workbench.view-shadcn; 7 client halves | a registry component's props (`client`, `surfaceId`, `props`, `write`) |

The platform does not use webrun-views' `forms` (`formFromSchema`, …), its `bindings`, or
webrun-views-react's `PanelSurfaces`, `FilePreview` and `Transfers`, beyond what `ViewsSurface`
draws itself.

**Layering.** webrun-views is L1 (its README:
"No engine, platform or renderer"). The platform is L4. The platform pins
`webrun-views ^0.3.0` and `webrun-views-react ^0.5.0` in its catalog. Changes land in
webrun-views first and are released before the platform moves (0.5.0 brought the handler's
failure message and compact borderless buttons; 0.3.0 exported `SurfaceCtx`).

## 7. `packages-react/`: what is there, and what was

**Now** (`packages-react/README.md`, `scripts/repo-map.mjs` `CORE`):

| Package | Published | What | Used by |
|---|---|---|---|
| `@statewalker/core.workbench.view-shadcn` | no (private 0.0.0) | The page: `startPage`, the registry, DockView, the workbench chrome, the settings and vault dialogs; `runOn` and `useModel` | `apps/template`, `apps/platform-model` (`web/main.tsx`); 7 client halves: chat, fsm-process, notes, peershare, sandbox and wiki for `runOn` and `useModel` only; `system.explorer` also for `dragProps`, `useCoarse`, `useContextMenu`, `useDrop`, `useNarrow`, `useT` |
| `@statewalker/ui.view.shadcn` | yes, 0.1.5 (to be `core.ui.view-shadcn` at its next release) | shadcn/ui kit: 26 components (alert-dialog … tooltip, `Icon`, `PointMenu`), `cn`, `./styles` | the page; 8 client halves; the applications' `styles.css`; statewalker-fsm's `fsm.process.view-shadcn`; statewalker-shell-react (to be archived, #245) |

**Then** (git history of `packages-react/*/package.json`):

| Package | Came | Went | Fate |
|---|---|---|---|
| `ui.view.react`, `shell.view.react`, `render.view.react`, `settings.view.react`, `inline.view.react` | from statewalker-shell-react, 2026-11-23 (#41) | to `packages-attic/`, 2026-12-15 (#210); deleted with the attic, 2026-12-17 (#760: R2, the 0.9 shell line) | deleted; npm versions stay, deprecated by #837; names never reused (`tests/retired.test.ts`) |
| `files.view.react` | 2026-12-09 (#159) | deleted 2026-12-17 with `apps/files` (#827, platform #258) | replaced by `system.explorer`'s client half |
| `file-editor.view.react` | 2026-12-08 (#157) | deleted 2026-12-17 (#827, platform #258) | replaced by `system.files`' `CodeEditor` and the editor fragments |
| `ui.view.shadcn` | from statewalker-shell-react, 2026-11-23 (#41) | stays | core |
| `core.workbench.view-shadcn` | 2026-12-17 (#279, the split's S11) | stays | core |

So no leftover of the retired line remains in `packages-react/`. The ticket's list was the state
before 2026-12-15.

**Why the folder still exists:** it is where React may live. `scripts/check-no-react.mjs` (run by
`lint:check`) and Biome's `noRestrictedImports` refuse JSX files, a `jsx` tsconfig option and React
dependencies in `packages/`, and JSX in a fragment's `src/` (its `client/` may use React). The
ADR [library-package-families](../adr/2026-12-14-library-package-families.md) §4 left "whether
`packages-react/` stays a separate folder" to #712. Its Consequences also name the alternative: a
package's kind checked by its name's aspect (no React in a `core.*` package without an aspect or
with `view`). That would let both packages move to `packages/` with a name-based check instead of
a folder-based one.

## 8. What could be consolidated

1. **`runOn` and `useModel` belong upstream.** They are three lines each over `ClientStub`
   (`core.workbench.view-shadcn/src/workbench.tsx`). Six client halves (chat, fsm-process, notes,
   peershare, sandbox, wiki) depend on the page package for them alone. In webrun-views-react (or
   `core.kernel/client`, if typed without React), those six would depend on the renderer only
   through `ComponentProps` and the kit. That is a webrun-views release, then a platform change.
   The seventh, `system.explorer`, also takes the page's interaction hooks (`dragProps`,
   `useCoarse`, `useContextMenu`, `useDrop`, `useNarrow`, `useT`), so it keeps depending on the
   page package unless those move too; its page coupling is statewalker/statewalker-platform#309's.
2. **Two shadcn kits.** webrun-views-react carries its own primitives (`src/ui/`, 12 files) for
   the basic types, while the platform's page and client halves use `ui.view.shadcn` (26
   components). Both are styled by the same shadcn tokens, so they look alike, but a fix lands
   twice. Layering forbids webrun-views (L1) from importing `ui.view.shadcn` (L4). The choices:
   - move the kit down to the webrun-views repository (as `webrun-views-shadcn`, used by both);
   - let the page override the basic types with `ui.view.shadcn` ones in its registry;
   - keep the duplicate.
3. **`packages-react/` as a folder.** With two packages, both core, the folder could go: both
   move to `packages/`, and `check-no-react.mjs` checks by name (`*.view-react`, `*.view-shadcn`,
   and `ui.view.shadcn` until its rename) instead of by folder. This is #712's open point.
4. **The React shell ADR** (§5) is amended to the code: `define` as the plain-DOM path, one
   build per application, one Tailwind build per application.
5. **The page's bundle carries the SQLite files backend** (about 20 KB minified), because
   `core.page.browser` imports route helpers from `core.app-runtime`'s root rather than its `./page`
   entry ([core-package-merge](core-package-merge.md) §3). This one is a defect, not a choice. It
   is cheap to fix, and it belongs in statewalker-platform's tracker.

Already filed, not repeated here: the explorer's client half reaching `core.page.browser` and
`core.host.browser` past its `ClientContext`, and the page as an object rather than globals
(statewalker/statewalker-platform#309).

## For the human

Waiting on human: the choices below. None blocks the platform today.

- **Q2. `runOn` / `useModel` into webrun-views-react?** Recommended: yes (point 1). It needs a
  webrun-views release first.
- **Q3. One shadcn kit?** The options are moving `ui.view.shadcn` down into the webrun-views
  repository, overriding the basic types in the page's registry, or keeping two (point 2).
  Recommended: override in the page's registry now (no cross-repository move), and move the kit
  down only if a second renderer host appears.
- **Q4. `packages-react/` folder (#712's open point)?** Recommended: fold it into `packages/` with
  a name-based React check, together with `ui.view.shadcn`'s rename at its next release (point 3).
- **Q5. The React shell ADR:** amend it to the code (recommended), or keep per-fragment builds as
  the target for installable fragments (#644, #842)?
- **Finding to file:** the page's SQLite backend (point 5), as a statewalker-platform bug, if you
  agree.
