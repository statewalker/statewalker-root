# How many calls cross fragments in the ported applications?

Research for the "one facet per fragment" exploration (plan D of the fragment-vs-plugin
authoring note, [statewalker-root#956](https://github.com/statewalker/statewalker-root/pull/956), revisited 2026-12-20): the app
runtime is a Durable Object, each fragment a dynamic facet holding all its code, and the runtime
registers each fragment's adapters as RPC proxies and routes every call between fragments. Every
such call becomes an async RPC hop through the runtime, carrying only cloneable values. This note
counts those calls in statewalker-platform at `797cc42` (2026-12-20), per application.

## Method

- **Static:** every `require`/`get`/`has`/`all`/`view` of a token another fragment provides, and
  every `scope.runtime.run` of another fragment's command, in the server halves of the 37
  fragments (`src/`, client halves left out: they are already on the page). A token's provider is
  the fragment that `provide`s or `command`s it (`FileSelection` is declared by system.files but
  provided by system.explorer). Runtime tokens (`Vault`, `Access`, `Settings`, `Views`, …) are
  counted apart.
- **Dynamic:** a throwaway probe (not committed) wrapped every adapter `create` in
  `Adaptable.getById` and in resource views, and `RuntimeCell.run`, in a Proxy that counts each
  method call, its caller (the first `fragments/<id>/src/` frame on the stack), whether it returns
  a promise, its payload size (JSON) and whether its arguments and result pass `structuredClone`.
  Then each application's whole vitest suite ran on the in-process host (all 262 tests passed with
  the probe in). These are test-suite counts, not one user's session: read them as proportions.
- **Not counted:** view-type `load`/actions the view hub calls (coarse, already judged a good fit),
  and calls made from inside a library (isomorphic-git, the indexer) after an `await`: they have no
  fragment frame and land in the "unattributed" column. In file-sync that column is mostly git's
  FilesApi traffic, so git → files is undercounted about 4×.

## Static call sites

185 cross-fragment call sites in the server halves (19 more are `has` guards), plus 150 sites
calling the runtime's own API:

| Kind | Sites | Tokens |
|---|---|---|
| Services every fragment uses | 83 | `L10n` (48: `translator`, `menus`), `Workbench` (35: `focus`, `ask`, `notify`, `onActive`) |
| system.files | 51 | `FileContent` 18, `ProjectFiles` 15, `ProjectChanges` 9, `FileSelection` 3, `ReadFile`/`StatFile`/`OpenResource`/`EditorsFor` commands, the `Editor` view |
| Feature to feature | 33 | file-sync → git (16 command runs), wiki → search (4), chat → assistant (`RunTurn`, `TurnStreams`), assistant/chat/wiki/fsm-process → agents (`Agents`, `Model`), git → file-sync (`GitMesh`), notes-export → notes, preview → build |

Per application (server-half sites whose provider is in the app):

| App | Fragments | Cross sites | of which L10n/Workbench | Runtime-API sites |
|---|---|---|---|---|
| assistant | 7 | 10 | 8 | 25 |
| chat | 12 | 87 | 45 | 77 |
| code-studio | 18 | 123 | 59 | 107 |
| file-sync | 8 | 69 | 36 | 69 |
| files | 10 | 66 | 46 | 66 |
| notes | 8 | 59 | 45 | 64 |
| peershare | 5 | 42 | 34 | 60 |
| processes | 4 | 10 | 10 | 29 |
| sandbox | 5 | 27 | 27 | 44 |

## Calls at run time

| App | Fragment → fragment | L10n/Workbench | → system.files | Feature ↔ feature | Not cloneable | Sync today | Fragment → runtime API | Unattributed |
|---|---|---|---|---|---|---|---|---|
| notes | 897 | 619 | 239 | 39 | 507 | 140 | 2,329 | 173 |
| files | 759 | 501 | 177 | 81 | 384 | 150 | 10,155 | 2,257 |
| chat | 587 | 136 | 364 | 87 | 302 | 193 | 1,159 | 271 |
| code-studio | 303 | 48 | 252 | 3 | 110 | 89 | 2,171 | 705 |
| file-sync | 785 | 0 | 769 | 16 | 201 | 200 | 10,763 | 3,121 |
| processes | 4,885 | 4,885 | 0 | 0 | 3,408 | 757 | 12,691 | 152 |
| assistant | 29 | 26 | 0 | 3 | 18 | 0 | 66 | 54 |
| peershare | 21 | 21 | 0 | 0 | 21 | 0 | 78 | 25 |
| sandbox | 1 | 1 | 0 | 0 | 1 | 0 | 15 | 14 |
| **all** | **8,267** | **6,237 (75%)** | **1,801 (22%)** | **229 (3%)** | **4,952** | **1,529** | **39,427** | **6,772** |

Lookups (`require`/`get`) are not in these columns: with a manifest, the runtime answers them
without waking a facet.

## The hot paths

1. **L10n on every view load.** Each view's `load` calls `L10n.translator(ns)` (returns a
   function: not cloneable) and the explorer and workbench call `L10n.menus(...)` (3 to 8 KB per
   call, 1.1 MB across the notes and files suites). In processes, fsm-process calls `translator`
   2,666 times: once per view reload. As RPC this is a hop per view load and per reload, and the
   translator must become data (the message table, cached in the facet).
2. **FilesApi handed out as an object.** `ProjectFiles.files` and `FileContent.files` give callers a
   live `FilesApi`; git, build, search, wiki, typescript, explorer and agents run whole libraries
   over it. git → files: 737 attributed calls plus about 3,000 unattributed in file-sync
   (`stats`, `read`, `exists`, `mkdir` per object); search → files: 304 in chat (`list`, `stats`,
   `read` per file it indexes). `files.list` returns an async iterator (each entry would be a hop
   unless batched). This traffic **already pays one RPC hop today**: every FilesApi method is
   `vault.fill` plus `f.server.rpc` to the files fragment's instance (`system.files/src/adapters.ts`),
   which is why the files and file-sync suites show 6,710 and 10,665 `Vault.fill` calls. With git in
   its own facet the same call takes two hops (git facet → runtime → files facet), and `vault.fill`
   a third unless the secrets move into the files facet.
3. **Explorer listing:** per folder shown, `files.list` (and `stats` on some entries), `L10n.menus`
   twice and `translator`, and `EditorsFor` per "Open with". About 150 calls per suite.
4. **Opening a note:** markdown's Outline, Html view and editor each read `FileContent.text()`
   (memoized per resource version), so one or two hops per open, and the whole text copied each
   time (39 bytes in tests, a file's size in life).
5. **Fragment → runtime API is the bigger number:** 39,427 calls (`Vault.fill`, `Access.assert` per
   file command, `Settings.get` per translation, `Views.open/reload/list`). In the facet model each
   one is a facet → runtime hop too, unless the runtime hands that state to the facet.

The feature-to-feature calls the model was designed around are few and coarse: file-sync's git
commands per sync, wiki → search per query or reindex, chat → assistant per turn, notes-export →
notes per export. They fit RPC as they are.

## Values that cannot cross

4,952 of the 8,267 calls failed `structuredClone` on an argument or a result. By surface:

- **Functions returned:** `L10n.translator` (about 4,200 calls), `Workbench.onActive` (returns an
  unsubscribe).
- **Callbacks passed in:** `ProjectChanges.subscribe(batch => …)` (build, doc-versions, git, preview,
  search, wiki), `TurnStreams.listen(stream, …, onEvents)`, `Jobs.onChange`. These need `RpcTarget`
  callbacks with a lifetime to dispose.
- **Live objects:** `ProjectFiles.files`/`FileContent.files` (a FilesApi), `ProjectFiles.as(caller)`
  (another FilesApi), `files.list` (an async iterator).
- **Sync today:** 1,529 calls return a plain value: `files.list` (the iterator), `Workbench.focus`,
  `ProjectChanges.version`, the explorer's `reveal`/`moved`/`removed`, `L10n.menus`' callers and
  every lookup. All become promises.

## What it suggests

- Three fragments carry 97% of the traffic: system.l10n, system.workbench and system.files. They are
  services of the runtime more than features; placed in the runtime (the "write once, place
  anywhere" variant), or turned into data a facet caches (texts, menus), they leave about 230
  feature-to-feature calls per full test run, all coarse.
- system.files must hand out a FilesApi a facet can call directly (an `RpcTarget` the runtime owns
  can be passed to a facet, unlike a dynamic worker's entrypoint), or the libraries that walk files
  (git, the indexer, the builders) pay two hops per file operation.
- The fragment → runtime API needs the same treatment: settings, access checks and the vault read
  per call today, about five times the cross-fragment traffic.
