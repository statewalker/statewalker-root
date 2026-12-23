# The minimal core: what every application needs and no fragment can provide

**Status**: accepted, 2026-12-17. Asked by the human on
[statewalker-root#836](https://github.com/statewalker/statewalker-root/issues/836) ("the core part
of the platform should be minimal - all others parts should be defined as fragments"); the
boundary below is the review's answer,
[platform-review](../research/platform-review.md), read at statewalker-platform `890c4f2`.
Two points are left to the human (Open, below). It amends
[fragment-and-key-naming](2026-12-14-fragment-and-key-naming.md) (a fragment package's entries),
narrows how [library-package-families](2026-12-14-library-package-families.md) §2 is used without
changing it (the core is a subset of the `core` family, decision 1), and applies
[porcelain-layer](2026-12-16-porcelain-layer.md) decision 11 (the runtime-provided adapters stay in
the app runtime).

## Context

After the split of `apps/platform-model` (#759) the platform has 15 `core.*` packages. Some are
what every application runs; others carry one fragment's code (S3 storage, the code editor), the
page's code (the vault's crypto), tooling (the app build) or an optional transport (HTTPeers). The
`core` family name ([library-package-families](2026-12-14-library-package-families.md)) says
which project ships a library, not whether every application needs it, so the name alone does
not keep the core small.

## Decision

1. **The core is a fixed list, a subset of the `core` family.** The family still names every
   library the platform ships (library-package-families §2); the core is the part of it every
   application loads. Each package on the list is justified by "every application needs it and no
   fragment can provide it":
   - `core.kernel`: the porcelain and the fragment format;
   - `core.access`: the rights enforced on every call;
   - `core.a2ui`: how a fragment describes its views and its client half;
   - `core.app-runtime`: the cells, RPC, the view hub, the runtime-provided adapters (settings,
     vault store, access, page files), the kv store and the files-backend registry;
   - `core.edge`: the HTTP and MCP entry;
   - `core.host.node`, `core.host.workerd`, `core.host.browser`: one host seam per runtime;
   - `core.page.browser`: the page's runtime without React (boot, transports, page storages,
     the vault agent and its crypto);
   - `core.workbench.view-shadcn`: the page's renderer (dock, chrome, dialogs) on
     webrun-views-react;
   - `ui.view.shadcn` (`core.ui.view-shadcn` at its next release): the shadcn/ui kit.

   A package joins the list only by amending this decision.
2. **Everything else is a fragment, an entry of the fragment that owns it, or a declared feature
   library.** A library used by one fragment, or by fragments that already depend on its owner,
   is an entry of the owner's package, not a `core.*` package: S3 storage is
   `@statewalker/system.s3/backend`, the code editor `@statewalker/system.files/code-editor`. A
   `core.*` library outside the core list (a feature library, `core.l10n` beside `system.l10n` in
   library-package-families §2) exists only when it has users beyond one fragment and that
   fragment's dependants, and the architecture test lists it as a feature library with that
   reason. A storage backend is enabled by the application's host entries importing it (as they
   import `core.host.node/backends` and `core.host.browser/backends`); a host package never
   imports a backend of another runtime or of a fragment (no S3 in a host).
3. **A core package never depends on a fragment** (`system.*`, `fragment.*`), and never names a
   fragment's keys, titles, icons or menu items: fragments contribute them. A fragment's views
   are drawn by its own client half, registered into the page's webrun-views-react registry
   (one React tree), not by the page and not by a `createRoot` of its own.
4. **The renderer uses shadcn/ui** through `ui.view.shadcn` for every component shadcn provides
   (menu bar, toasts, dialogs, tabs, selects, checkboxes); a hand-made one is a defect.
5. **One structure and one description**, checked by an architecture test at the repository's
   root (`tests/architecture.test.ts`): the layouts of a core package and of a fragment, the
   `package.json` fields and scripts, each export's source and build entry, the README template
   (Provides, Requires, Use, Test), the core list, the declared feature libraries and decision 3, the key shapes of
   [fragment-and-key-naming](2026-12-14-fragment-and-key-naming.md) for every kind of key. Rules
   not yet met are listed in the test as exceptions that may only shrink. The layouts and the
   template are in the review, §3.2 to §3.4.

## Open points, decided 2026-12-17

The human on #836: "yes to devkit and edge-peers".
- **Tooling's family:** `devkit`. `core.app-shell.node` is `@statewalker/devkit.app-shell.node`
  (library-package-families, amendment of 2026-12-17; statewalker/statewalker-platform#293).
- **`core.edge-peers`:** not core. Once #834 decides peer exposure under an app runtime, it
  becomes the library a `system.peers` fragment depends on; until then it stays as it is, the
  architecture test's one remaining exception.

## Considered options

- **Keep the `core.*` family as the core:** rejected; it covers feature libraries by
  library-package-families §2, so it cannot say what every application needs.
- **Make `core.*` exactly the core list** (feature libraries in another family): would amend
  library-package-families §2, a decision of the human's; not taken here.
- **One `core.*` library per fragment** (`core.storage-s3` beside `system.s3`): the families ADR
  allows it (`core.l10n` beside `system.l10n`), but it doubles the packages for no second user;
  kept only as a declared feature library with users outside its fragment's dependants
  (decision 2).
- **Move settings and the vault store into fragments:** rejected; porcelain-layer decision 11
  makes them adapters the app runtime provides. The vault's UI and crypto leave the runtime with
  the page.

## Consequences

- `core.storage-s3`, `core.code-editor.browser`, `core.vault` and `core.runtime-storage` go;
  `core.page.browser` is new; the explorer's, files' and settings' views move into their
  fragments' `client/`. The order is the review's §5.
- The internal demo migrations (#763) build on the narrowed page and the fragment client halves.

## Amendment to fragment-and-key-naming, 2026-12-17

A fragment package may export library entries beside `.`, `./api` and `./client`, each named for
what it offers (`./backend`, `./code-editor`), when that code belongs to the fragment and other
packages load it.

## Amendment, 2026-12-17: the renderer draws the workbench; client halves bring the rest

Worked in statewalker/statewalker-platform#284 (steps 6 to 8 of the review):

- **The page may name one fragment, `system.workbench`**, whose own surfaces it draws (the
  chrome, the settings dialog) and whose notifications report its page items: the renderer and
  `core.page.browser`. Decision 3 holds for every other fragment, and the architecture test lists
  this one exception by name (`RENDERS`) and checks that no core package's code names another
  fragment's key (a menu item says itself that it is `destructive`).
- **Client halves bring their views to the page:** core.a2ui's client contract gains
  `component()` (a component of the page's renderer, React for the platform's page),
  `surface()` (a surface's title, icon and zone: `main`, `side`, `aside`, `settings`, and the
  home view), `pageItems()` (menu items only a page runs) and `start()`. The explorer's views
  are its client half's; the page names no other fragment's views, keys or items.
- **The page's runtime is `core.page.browser`** (transports, page storages, page actions, the
  vault's client half, its `./vault` entry needing WebCrypto only); the vault's protocol types
  are the kernel's.
- **An application's page options** carry what the page used to assume: `onCreate` (a new
  runtime's first data), `homeProject` and `brand`; its storage backends beyond the hosts' own
  are its `src/hosts/backends.ts`.

## Amendment, 2026-12-17: `core.a2ui` is part of `core.kernel`

From the module design analysis of statewalker-root#851
([platform-module-design](../research/platform-module-design.md) §1 and §3): the package boundary
between `core.a2ui` and `core.kernel` failed the deletion test. Every user of `core.a2ui` already
depended on the kernel, `core.a2ui` depended on nothing else of the platform, and the client half's
contract was split between the two (`ClientContext` in `core.a2ui` extended the kernel's
`RuntimeLink`). Decision 1's list becomes ten packages:

- `core.kernel`: the porcelain and the fragment format (`.`), the view-object types (`./views`),
  how a fragment describes its views (`./a2ui`: the A2UI message builders and the shared `Editor`
  view), and the contract of a fragment's client half, with `draftText` (`./client`);
- `core.a2ui` is no longer a package. It was private and never published, and
  `tests/retired.test.ts` keeps its name unused.

The earlier amendment's "core.a2ui's client contract" is now `core.kernel/client`.

## Amendment, 2026-12-19: eight core packages

By [packaging-and-first-publish](2026-12-19-packaging-and-first-publish.md) (#712, #854 option C): `core.access` and `core.edge` merge into `core.app-runtime` (`./access`, `./edge`), and `ui.view.shadcn` is `core.ui.view-shadcn` from its next release. Decision 1's list is `core.kernel`, `core.app-runtime`, `core.host.node`, `core.host.workerd`, `core.host.browser`, `core.page.browser`, `core.workbench.view-shadcn`, `core.ui.view-shadcn`.

## Amendment, 2026-12-22: seven core packages

By [package-names-and-boundaries](2026-12-22-package-names-and-boundaries.md) (#952): decision 1's list is `core.sdk`, `core.host`, `core.host.node`, `core.host.workerd`, `core.host.browser`, `core.shell.browser`, `core.ui.view-shadcn`. `core.edge-peers` is `system.peers`' `./mesh`.
