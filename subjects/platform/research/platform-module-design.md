# Platform module design: what can be merged, simplified or deleted

**Question** ([statewalker-root#851](https://github.com/statewalker/statewalker-root/issues/851),
the human's words): for each package, fragment and application of statewalker-platform:

1. can it be removed, or merged with something else, without losing functionality?
2. how can it be simplified, possibly after a merge?
3. what happens if it is removed completely, and how would its functionality be kept without it?

**Read at:** statewalker-platform `main` 74db676 (after #305). The attic is out of scope: #760
deletes it (statewalker/statewalker-platform#306). The module map, with what each module provides
and who uses it (read from the imports), is the platform's
[`docs/modules.md`](https://github.com/statewalker/statewalker-platform/blob/main/docs/modules.md).

**Vocabulary** (the `codebase-design` skill): a *module* has an *interface* (everything a caller
must know) and an *implementation*. A module is *deep* when its interface is small for the
behaviour behind it. *Leverage* is what callers gain from that depth; *locality* is what
maintainers gain. A *seam* is where an interface lives, and an *adapter* fills a seam. One adapter
means the seam is hypothetical; two mean it is real. The *deletion test* asks: delete the module;
does complexity vanish (it was a pass-through), or reappear across its callers (it earned its
keep)?

**Bounds.** [ADR minimal-core](../adr/2026-12-17-minimal-core.md): the core is a fixed list, and
a merge that changes the list amends the ADR. No core package depends on a fragment (the
renderer and the page's runtime may name `system.workbench`). React lives only in
`packages-react/` and in fragments' `client/`. #834 (fragment URLs, discovery, peer exposure)
is open and is the human's; `core.edge-peers` moves with it, and nothing here pre-empts it.

## Short answer

- **Merge `core.a2ui` into `core.kernel`** as two entries, `./a2ui` (the message builders and
  the shared `Editor` view) and `./client` (the client half's contract, with `draftText`). The deletion test says
  the package boundary is pure overhead. Every one of its 18 users already depends on the kernel,
  a2ui depends on nothing but the kernel and webrun-views, and its client contract extends the
  kernel's `RuntimeLink`, so one contract is split over two packages. The three independent
  designs (§3) all reached this. The core list drops from 11 packages to 10, and the ADR is
  amended.
- **Move the CellB browser host into `core.host.browser`.** Each application carries a
  111-line copy (`web/cellb-host.ts`), and the copies differ only in two names. The node and
  workerd hosts take one call each (`localHost(catalog)`, `runtimeWorker(catalog)`); the browser
  host becomes `serveBrowserHost({ name })` in `core.host.browser/worker`. This deepens a
  package that is shallow today (68 lines) and takes per-application code out of the
  applications.
- **`core.edge`: keep it, and make `mcp` internal.** The deletion test shows it is deep: about
  230 lines behind one function, which would reappear in two hosts and in `core.edge-peers`. Its
  `Env` seam has two real adapters: Durable Object namespaces, and the in-process host's stand-ins.
  Merging it into `core.app-runtime` would gain little locality and would make a deep module part
  of a larger interface. `mcp` has no caller outside the package.
- **Everything else stays as a module**, each passing the deletion test. The fragments are the
  platform's unit of installation, and each carries a feature no other module has.
- **The 22 translation sidecars** are the shallowest modules: a 7-line `index.ts` and a
  `messages.json` in a package of five files. ADR fragment-and-key-naming point 10 already allows
  one multi-locale sidecar per fragment (`<id>.l10n`), which would take them from 22 to 8. That
  changes what a user installs per language, so it goes to the human (§4).

## 1. Libraries

| Module | Deletion test | 1. Remove or merge? | 2. Simplify | 3. Deleted completely: what happens, how is it kept |
|---|---|---|---|---|
| `core.kernel` (2,053 lines; 49 users) | Every fragment and core package would lose its model. Deep: the fragment format and the porcelain behind a few verbs (`defineFragment`, tokens, `Workspace`). | No. It is the module the others are written against. It **absorbs `core.a2ui`** (below). | `attachWorkspace` and the client types move with the client contract to `./client` once a second client uses them. Unused exports are mostly types; none is dead code. | Impossible without rewriting every fragment. |
| `core.a2ui` (305 lines; 19 users) | Delete the package and nothing gets more complex: its code moves unchanged into kernel entries, and each user drops one dependency. The builders (`messages.ts`, 68 lines) are thin wrappers over webrun-views' `ui`. | **Merge into `core.kernel`** as `./a2ui` and `./client`. | One dependency per fragment. One client contract (today `ClientContext` in a2ui extends `RuntimeLink` in the kernel). The architecture test can then hold `client/` to `./client`. | Kept by the merge. Without the kernel, fragments would build A2UI with webrun-views' `ui` directly and lose the platform's call shapes (`button` bound to a command token, the `Editor` view). |
| `core.access` (449 lines; 9 users) | Deep: Biscuit tokens, attenuation, the authorizer, path rules, all behind about 15 functions. Delete it and the authorizer reappears in the edge and the runtime. | No. The rights enforced on every call, and the rule that a later token block never adds rights, belong in one place. | Its `Level` and `Access` types against the kernel's `CommandAccess` and `ResourceAccess` (review §2) are already one home. Nothing to do. | Every call is unauthorized. Not possible without it. |
| `core.app-runtime` (2,691 lines; 9 users) | The deepest module: cells, RPC, view hub, runtime-provided adapters, kv, backends registry. | No. Merging `core.edge` into it was weighed and rejected (`core.edge` row). | The socket admission (verify, then `admit`, then connect) is written twice, in `core.host.node` (`connectWith`) and `core.host.workerd` (`worker.ts`). It belongs in one `acceptConnection` here: a follow-up. The route helpers (`apiPath`, `contentPath`, `connectionOf`) describe the edge's wire and could move to the edge; a follow-up. | The platform has no runtime. |
| `core.edge` (255 lines; 2 users) | Deep: routing, the two-step authentication (401 at the edge, then 403 in the runtime), MCP's JSON-RPC and the debug routes, behind `edge(request, env, peer?)`. Delete it and all of that reappears in two hosts, and `core.edge-peers` loses its handler. | Merging into `core.app-runtime` (one design) adds locality for the route helpers but puts HTTP and MCP into every importer of the runtime. The other two designs keep it. **Keep it.** | **`mcp` becomes internal**: nobody outside the package calls it. Later: the route vocabulary in one place (`routes`, shared with the page), which would remove the page's rebuilding of paths. | The hosts would each re-implement the edge. |
| `core.edge-peers` (110 lines; 1 user, in tests) | Shallow but complete. Its only user is `apps/platform-model/test/peers.test.ts`. | Frozen: by the human's decision on #836 it becomes the library of a `system.peers` fragment once #834 decides peer exposure. Not touched. | — | HTTPeers access would be lost; `peers.test.ts` would go with it. #834 decides. |
| `core.host.node` (218 lines; 2 apps) | Deep: `localHost(catalog)` is a whole app runtime in one call. | No. It is a host seam (runtime-portability), one adapter per runtime. | Shares the socket admission with `core.host.workerd` (the `core.app-runtime` follow-up). | Tests and development servers would need workerd. |
| `core.host.workerd` (391 lines; 2 apps, devkit) | Deep: `runtimeWorker(catalog)` and `cloudflareConfig(catalog)`. | No. | The same follow-up as `core.host.node`. | No Worker host; CellB, workerd and Cloudflare are lost. |
| `core.host.browser` (68 lines; 3 modules, 2 apps) | **Shallow**: one IndexedDB store and two backends. Its real depth, the CellB worker host, is copied in each application (`web/cellb-host.ts`, 111 lines × 2, differing only in `pool` and `filesDir`). The page's half of the same wire protocol is in `core.page.browser` (`platform.ts` `workerTransport`). | No; **deepen it**. It takes `serveBrowserHost({ name })` as its `./worker` entry, so each application's `web/cellb-host.ts` becomes one call, as on Node and workerd. | Later: both ends of the tab protocol in one file. The picked folders' IndexedDB name (`platform-model-handles`) and the OPFS prefix (`pm-`) are fixed, so two applications on one origin share their picked folders. That is filed as a follow-up: the name must reach the page and the worker alike. | Each application would carry the worker host and the backends itself. That is the copy being removed. |
| `core.page.browser` (808 lines; 2 modules) | Deep (the vault alone is 369 lines behind six functions), but its interface is module-level state that `configurePage` mutates. | No. The page's runtime without React is the ADR's line between page and renderer. | A `createPage(...)` object instead of globals would make the page testable in Node against `localHost` (the ports-and-adapters design). That changes every client half and the renderer: a follow-up. The explorer's client half imports `run` and `folderHandles` directly rather than through its `ClientContext`; that belongs to the same follow-up. | No page. |
| `core.workbench.view-shadcn` (1,987 lines; 2 apps, 3 client halves) | Deep: `startPage(options)` draws everything. | No. | Already narrowed by #284 (the review's steps 6 to 8). | No UI. |
| `ui.view.shadcn` (published) | A kit: its interface is its components. | No. The human's rule is shadcn/ui through one kit. | Rename at its next release (review §4). | Every client half would vendor shadcn. |
| `devkit.app-shell.node` (557 lines; tooling) | Deep: `appBuilder` hides Rolldown, the CellB bundling and the Cloudflare layout. | No. | With `serveBrowserHost` in the host package, the build could bundle a default `web/cellb-host.ts` when an application has none. That is a follow-up once a third application exists. | Every application would write its own build. |

## 2. Fragments and applications

A fragment is the unit a user installs, so the deletion test is about **functionality**: deleting
a fragment removes a feature unless another module carries it.

| Module | 1. Remove or merge? | 2. Simplify | 3. Deleted completely |
|---|---|---|---|
| `system.l10n` | No. It is the only provider of `L10n`, and 13 fragments require it. Merging it into `system.workbench` would force every fragment that translates (`system.files`, `org.statewalker.*`) to require the workbench. | — | No fragment translates; English only. |
| `system.workbench` | No. It is the `Workbench` adapter (dialogs, notifications), and the renderer draws its surfaces. | — | No dialogs or settings; the page has nothing to draw. |
| `system.files` | No. It is the storage behind resources and every files command, and 7 fragments require it. | `locate` and `kindOf` live once, in `system.files/api` (review §2, done). | No files and no editors. |
| `system.explorer` | No. Merging it into `system.files` would pull a tree UI into applications without one: notes-only, and the assistant. | Its client half should reach the page through `ClientContext` (the `core.page.browser` follow-up). | No file tree; files stay reachable by command and by agents. |
| `system.s3` | No. It is optional storage, and decision 2 of minimal-core already moved its backend in. | — | No S3 mounts; the other backends remain. |
| `org.statewalker.hello` | No. It is the template's fragment, to copy. | — | The template has nothing to show. |
| `org.statewalker.notes` / `.notes-export` | No. `notes-export` exists to show the `NoteActions` extension point from a second fragment. Merging it would remove the example the point needs. | — | Notes and their export are lost. |
| `org.statewalker.markdown` / `.portable-text` | No. These are two editors for one MIME type, and the user picks between them (`system.files/markdown-editor`). That is the platform's case of editors as alternatives. | — | One Markdown editor fewer each. |
| `org.statewalker.image` / `.javascript` / `.pdf` | No. Each is a view provider for its MIME types. | — | Those resources show as text or bytes. |
| `org.statewalker.assistant` / `.model-proxy` | Keep apart. The proxy holds the vault key; the assistant must never reach it (#847's security line). | — | No agents. |
| `org.statewalker.planner` / `.todos` / `.tally` | No. They are the assistant application's examples of an agent plugin, an agent context, and a fragment agents cannot reach. | — | The assistant application loses its demonstrations. |
| `org.statewalker.sandbox` | No. | — | No untrusted code. |
| `org.statewalker.fsm-process` | No. It is a stand-in that waits for `fsm-process.core` (#785). | — | The FSM explorer's surfaces are gone until #785. |
| Sidecars (22) | They could be **merged per host** into one multi-locale sidecar `<id>.l10n` (ADR naming point 10 allows it), 22 to 8 packages. | Each is five files around one JSON file. | Without them the application is English only. Their texts would live in the host fragment (`messages(locale, …)`), which would lose shipping a translation apart. |
| `apps/platform-model` | Not now. It holds four applications (Files, Notes, Assistant, Sandbox) and the platform's scenario on five hosts. Splitting it per application is #762 step 6, in [APP] sessions after this ticket. | `web/cellb-host.ts` becomes one call. | The platform loses its end-to-end proof on every host. |
| `apps/template` | No. | `web/cellb-host.ts` becomes one call, so a copied application has nothing to rename there. | Nothing shows how to start an application. |

## 3. Design it twice: the three interfaces most in question

Three sub-agents designed the interfaces of the browser side, the edge, and the kernel with
A2UI, each with fresh context and its own constraint: a minimal interface, the most common caller
made trivial, and ports and adapters.

**The browser side.** All three move the worker host into `core.host.browser` as one call:
`browserHost(app)`, `serveBrowserHost({ app })`, or `serveCellbTab({ app })`. All three found the
same three facts:

- the tab protocol is written twice: `platform.ts` on the page and `cellb-host.ts` in the worker;
- the picked folders' store and the OPFS prefix carry `platform-model` names;
- the explorer's client half bypasses its `ClientContext`.

They differ in how far the page changes. The minimal design wraps the page in one `PageRuntime`
object with `folders`. The common-caller design adds `openPage`. The ports design adds an
`EdgeLink` port with four real adapters (server, tab, in-process and HTTPeers), so the page can be
tested in Node. **Chosen:** the worker host now, `serveBrowserHost({ name })`, which all three
share. The page object and the `EdgeLink` port are follow-ups. They change the page's interface
for every client half, and `EdgeLink` meets the HTTPeers questions that #834 has not settled.

**The edge.** The three designs split:

- *merge it into `core.app-runtime/edge`*, with a `routes` table (common caller);
- *keep it*, with `routes` and a shared `admitSocket`, and `mcp` made internal (minimal);
- *keep it* behind a `CellPort`, with `acceptConnection` in the runtime (ports).

The deletion test favours keeping it: the module is deep, its `Env` seam has two real adapters,
and two of the three designs keep it. **Chosen:** keep it, and make `mcp` internal now. The shared
socket admission (`admitSocket` or `acceptConnection`) and the `routes` table are follow-ups. They
touch the cells' `admit` and the page's transports, which the page follow-up also changes.

**The kernel and A2UI.** All three merge `core.a2ui` into `core.kernel`. The entry names differ:

- one entry `.` (common caller);
- `./views` and `./client` (minimal);
- `./a2ui` and `./client` (ports).

**Chosen:** `./a2ui` (the message builders, the shared `Editor` view) and `./client`
(the client half's contract, with `draftText`). This keeps `.` free of view-drawing names. It does not overload
`./views`, whose `View` (a view object) is already distinguished from `.`'s `View` (an adapter
that opens). And each entry matches one caller: a fragment's views, or its client half.

## 4. For the human

- **Sidecars, one package per fragment rather than per language?** Recommended: yes, as
  `<id>.l10n` (ADR naming point 10). That is 22 packages to 8, and every translation of a fragment
  sits in one place. The cost: a user installs all of a fragment's languages or none, and a
  single-locale sidecar from a third party still overrides one (point 10's precedence). Asked on
  #851 as `Waiting on human`. Nothing else waits on it.

## 5. The transformations, in order

Each is one commit of one statewalker-platform pull request, red then green, rebase-merged:

1. `docs/modules.md`: the module map as it is, linked from the README.
2. `core.host.browser/worker`: `serveBrowserHost({ name })` takes the CellB worker host. The two
   applications' `web/cellb-host.ts` become one call each.
3. `core.a2ui` merged into `core.kernel` as `./a2ui` and `./client`. Every importer, the core
   list (`scripts/repo-map.mjs`), the architecture test, `retired.test.ts`, and the READMEs change
   with it. The ADR minimal-core is amended in the root.
4. `core.edge`: `mcp` internal.
5. `docs/modules.md` updated to the result.

Done in statewalker/statewalker-platform#311.

**Follow-ups** (filed in statewalker-platform):

- picked folders and OPFS prefixes named per application (statewalker/statewalker-platform#307);
- socket admission once, in `core.app-runtime` (#308);
- the page as an object rather than globals, with the explorer through its `ClientContext` (#309);
- the edge's routes in one table (#310).
