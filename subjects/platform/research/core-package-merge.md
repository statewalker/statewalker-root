# One core package or many: merging the environment-neutral `core.*` packages

**Question** ([statewalker-root#854](https://github.com/statewalker/statewalker-root/issues/854),
question 1): what are the pros and cons of merging statewalker-platform's environment-neutral
`core.*` packages into one core package, and keeping only the environment-specific parts (browser,
node, workerd) in separate packages outside it? Ground each claim in the code: the dependency graph,
bundle sizes for the workerd and browser builds, the boundary tests, the `api.ts` import rules,
release and versioning, CI time, and consumers in other projects. Give options and a recommendation.

**Read at:** statewalker-platform `main` 6f1e40a (2026-12-17), webrun-views `main` 76becb5. The
numbers are from a local build (`pnpm install && pnpm run build`, Node 22, TypeScript 7), and the
bundle sizes are from [`core-package-merge/bundle-experiment.mjs`](core-package-merge/bundle-experiment.mjs),
which reproduces them. The companion note on question 2 is
[fragment-ui-delivery](fragment-ui-delivery.md).

**What changed since the ticket was written.** The ticket lists `core.a2ui`, `core.runtime-storage`
and `core.vault`. None of them is a package any more. `core.a2ui` was merged into `core.kernel`
(`./a2ui`, `./client`) by #851 ([platform-module-design](platform-module-design.md) §1). The
other two were removed by [minimal-core](../adr/2026-12-17-minimal-core.md) (Consequences). The
question therefore applies to fewer packages than it names. #851's merge is the precedent for this
note, and its deletion test is reused here.

## Short answer

- **Only four core packages are environment-neutral:** `core.kernel`, `core.access`,
  `core.app-runtime` and `core.edge`. Together they hold 6,523 lines. None of them imports `node:`
  or `cloudflare:`. Every other core package is a host (`core.host.node`, `core.host.workerd`,
  `core.host.browser`), the page (`core.page.browser`) or React (`core.workbench.view-shadcn`,
  `ui.view.shadcn`), so the "environment-specific packages outside the core" are already separate.
  The question is really whether to merge these four.
- **For fragments, one core package already exists.** It is `core.kernel`: 166 of the 169 core
  imports in fragments' `src/` go to it, and of the 24 `api.ts` files, 21 import from it and 3 import no
  core package; none imports another. The other
  three packages are imported by hosts, applications and tests, plus three lines in three fragments.
- **A merge gains little.** Nothing outside statewalker-platform imports any `core.*` package:
  they are all `private`, at version 0.0.0, and unpublished. The Worker already contains all four in
  full. CI and test time would change by seconds.
- **A merge loses the only layering check the four have.** Today a package can import only what
  its `package.json` lists, so `core.kernel` cannot reach the runtime. Inside one package, a new test
  would have to enforce that.
- **A merge has one real bundle hazard, measured below.** Through one merged `.` entry, a fragment's
  `api.ts` grows from 85 B to 20 KB minified (7.9 KB gzipped). The cause is one module with a side
  effect at load (`core.app-runtime`'s `files-backends.ts` registers the SQLite backend). The same
  mechanism already costs every page about 20 KB today, because `core.page.browser` imports route
  helpers from `core.app-runtime`'s root.
- **Recommendation: keep the four packages (option A), and fix the side effect.** Revisit option C
  (two packages, a fragment SDK and a runtime) when #644 decides what the platform publishes. That
  is when separate packages start to cost a first publish and a trusted publisher each.

## 1. The packages, by environment

| Package | Lines (src) | Entries | Environment | Platform dependencies |
|---|---|---|---|---|
| `core.kernel` | 2,483 | `.`, `./views`, `./a2ui`, `./client` | neutral | none (webrun-views, webrun-files) |
| `core.access` | 425 | `.` | neutral | none (webrun-biscuit) |
| `core.app-runtime` | 3,046 | `.`, `./page`, `./testing` | neutral | kernel, access (db-sqlite-do, webrun-files-sqlite, -rpc, webrun-views) |
| `core.edge` | 569 | `.` | neutral | app-runtime, access |
| `core.host.node` | 194 | `.`, `./backends` | Node (webrun-files-node) | kernel, access, app-runtime, edge |
| `core.host.workerd` | 360 | `.`, `./worker` | workerd (`cloudflare:workers`) | kernel, access, app-runtime, edge |
| `core.host.browser` | 242 | `.`, `./backends`, `./worker` | browser (CellB, OPFS, sqlite-wasm) | access, app-runtime |
| `core.page.browser` | 785 | `.`, `./vault` | browser page | kernel, access, app-runtime, host.browser |
| `core.workbench.view-shadcn` | 2,004 | `.` | browser, React | kernel, page.browser, host.browser, `system.workbench` |
| `ui.view.shadcn` | 2,169 | `.`, `./styles` | browser, React | none |
| `core.edge-peers` (feature library, not core) | 86 | `.` | neutral | none (httpeers-*) |
| `devkit.app-shell.node` (tooling) | 601 | `.` | Node | app-runtime, host.workerd, kernel |

The neutral four form a small DAG with no cycles: `kernel` and `access` at the bottom,
`app-runtime` on both, and `edge` on `app-runtime` and `access`:

```mermaid
flowchart BT
  kernel[core.kernel<br/>. ./views ./a2ui ./client]
  access[core.access]
  rt[core.app-runtime<br/>. ./page ./testing]
  edge[core.edge]
  rt --> kernel
  rt --> access
  edge --> rt
  edge --> access
  subgraph env[environment-specific, already separate]
    hn[core.host.node]
    hw[core.host.workerd]
    hb[core.host.browser]
    pb[core.page.browser]
    wb[core.workbench.view-shadcn]
    ui[ui.view.shadcn]
  end
  hn --> edge
  hw --> edge
  hb --> rt
  pb --> rt
  pb --> hb
  wb --> pb
  wb --> ui
  frag[22 fragments' src/] -->|166 of 169 imports| kernel
  frag -.->|system.files: AuthError| access
  frag -.->|system.s3: registerFilesBackend| rt
```

The boundaries hold only because each package can import just what its `package.json` lists.
`core.kernel` lists neither `core.access` nor `core.app-runtime`, so the kernel cannot reach the
runtime. No test checks this inside a package. The repository's tests check the core list, a core
package's dependencies on fragments, and hosts importing other hosts (`tests/architecture.test.ts`,
rules `core-deps` and `core-imports`). They do not check which *entry* of a package imports which.

## 2. Who imports what

**Fragments' server halves (`fragments/*/src`)** import the core 169 times:

| Import | Count |
|---|---|
| `@statewalker/core.kernel` | 135 |
| `@statewalker/core.kernel/a2ui` | 17 |
| `@statewalker/core.kernel/views` | 9 |
| `@statewalker/core.kernel/client` | 5 |
| `@statewalker/core.access` | 1: `system.files/src/ops.ts`, `AuthError` |
| `@statewalker/core.app-runtime` | 1: `system.s3/src/backend.ts`, `registerFilesBackend` |
| `@statewalker/core.edge-peers` | 1: `system.peers/src/host.ts` (a feature library) |

**`api.ts` files.** Of the 24, 21 import from `@statewalker/core.kernel` and 3 (`org.statewalker.pdf`,
`.planner`, `.portable-text`) import no core package; none imports another core package. They take `commandToken`,
`adapterToken`, `viewToken` and types (`JsonSchema`, `Rendition`, `FilesSpec`). Besides the kernel
they import `@statewalker/webrun-files` (types), other fragments' `/api`, and their own files. The
rule "an `api.ts` takes only tokens and types from `core.kernel`" is a convention. The architecture
test checks only that `api.ts` exports `ID` and is the `./api` entry (rule `api`), not what it
imports.

**Fragments' client halves (`fragments/*/client`)** import `core.kernel/client` (10),
`ui.view.shadcn` (8), `core.workbench.view-shadcn` (7 client halves: six for `runOn` and `useModel`
only; `system.explorer` also for `dragProps`, `useCoarse`, `useContextMenu`, `useDrop`, `useNarrow`, `useT`),
`core.page.browser` (3) and `core.host.browser` (2). The last two are all in `system.explorer`,
filed as statewalker/statewalker-platform#309.

**Applications** (`apps/*`, tests included) import `core.host.node` (33),
`core.app-runtime/testing` (19), `core.kernel` (15), `core.access` (9),
`core.app-runtime/page` (6), `core.page.browser/vault` (5), and a few others.

So `core.access`, `core.app-runtime` and `core.edge` are imported by the hosts, the page, the
applications and three lines of fragments. A fragment author already writes against one package.

## 3. Bundles: what a merge would change

### The Worker and the page today

From the template application (`apps/template`), the bytes each package renders into the
minified bundle:

| Package | Worker (`entry-workerd.ts`, 247 KB minified) | Page (`web/main.tsx`, 1.65 MB minified) |
|---|---|---|
| `core.app-runtime` | 80.0 KB (14.8%) | 4.8 KB |
| `core.kernel` | 37.4 KB (6.9%) | 21.5 KB |
| `core.edge` | 14.7 KB (2.7%) | — |
| `core.access` | 11.5 KB (2.1%) | 0.3 KB |
| `core.host.workerd` / `core.page.browser` | 3.7 KB | 18.8 KB |
| the largest others | @noble/curves 22%, webrun-biscuit 19%, webrun-views 10% | dockview-core 22%, @a2ui/web_core 19%, react-dom 15% |

The Worker already contains all four neutral packages in full (26.5% of its bytes), so merging
them cannot shrink or grow it. The page takes about 27 KB of the four, mostly the kernel, and is
dominated by its UI libraries. With the entries kept, a merge would leave both bundles as they are:
bundlers work on modules, not packages.

### The hazard: one `.` entry with a side effect

`core.app-runtime` lists `src/index.ts` and `src/files-backends.ts` as `sideEffects`. The reason
is `registerFilesBackend("sqlite", …)`, which runs when the module loads and pulls in
`webrun-files-sqlite` and `db-sqlite`. A merged package with one `.` entry that re-exports all four
packages keeps that side effect for every importer. The experiment bundles the same code through a
merged `.` entry and through today's separate packages:

| Entry (minified, browser) | Separate packages | Through a merged `.` | Merged, every module side-effect free |
|---|---|---|---|
| a fragment's `api.ts` (`commandToken`) | 85 B | 20,187 B (7,900 B gzip) | 85 B |
| a small fragment (`defineFragment`, a view type, three builders) | 3,005 B | 23,127 B (9,049 B gzip) | 3,005 B |

So a merge is neutral for bundles only if one of two things holds:

- each former package keeps its own entry, so fragments import `@statewalker/core/kernel`, never a
  `.` that re-exports everything;
- or the SQLite registration stops being a side effect: the hosts register it explicitly, as they
  already register their own backends from `./backends`.

**The same mechanism costs the page today.** `core.page.browser/src/platform.ts` imports
`apiPath`, `connectionPath`, `contentPath` and `socketPort` from `@statewalker/core.app-runtime`.
`core.app-runtime/page` exports the same helpers. From the root, the import costs 21,057 B
minified; from `./page`, 957 B. That is why `webrun-files-sqlite` (29 KB rendered) is in every
page bundle. The fix is one import line, or the explicit registration above. It is a defect of the
current layout, independent of the merge; for the human to file
([fragment-ui-delivery](fragment-ui-delivery.md) §8 lists it with the other findings).

## 4. Tests, the architecture test, CI time

- **Per package, locally:** vitest runs in 1.0 to 1.8 s (kernel 61 tests, access 17, app-runtime
  13, edge 28). `tsc --noEmit` (TypeScript 7) takes about 0.5 s each. A merge would save three vitest
  start-ups (about 3 s) and three typecheck start-ups (about 1.5 s).
- **CI:** the `ci` job (statewalker-ci's shared `library` workflow) runs `pnpm -r` build,
  typecheck and test across the workspace in one job. The long jobs are the six-host
  `platform-model` matrix (Node, workerd, CellB, Bun, browser, Cloudflare). They run the scenario,
  not the packages' tests, so a merge does not change them. CI time is not a reason either way.
- **The architecture test** (`tests/architecture.test.ts`) checks per module: layout, name,
  fields, scripts, exports (each entry a `tsdown` entry), barrel, README template, `core-list`,
  `core-deps`, `core-imports`, `core-keys`. A merge changes the `CORE` list in
  `scripts/repo-map.mjs` (ADR minimal-core decision 1), the README map, `docs/modules.md`
  (`tests/modules-doc.test.ts`) and `tests/retired.test.ts` (the old names never reused).
  `core-deps` loses its meaning inside the merged package, so an entry-level rule is needed
  ("`./kernel` imports no other entry; `./access` none; `./runtime` only kernel and access; `./edge`
  only runtime and access"). That is about 30 lines of test, the same pattern as `core-imports`.

## 5. Release and versioning

- **Today nothing in the core is published.** Every `core.*` package is `private: true` at 0.0.0.
  `ui.view.shadcn` (0.1.5) is the only published core package, under its old name until its next
  release (library-package-families §6). `release-coverage.test.ts` and the `pack` job publish only
  non-private packages. So today a merge saves no release work.
- **When the core is published** (#644: "Publish the platform packages a fragment repository
  builds and tests against", waiting on the human), each new package name costs:
  - a first version published by hand with 2FA (`docs/process/README.md` §4);
  - a trusted publisher set up on npmjs.com;
  - a deprecation when it is renamed or retired (#837).

  Four neutral packages cost four of each; one merged package costs one.
- **Versioning.** `release-changesets.mjs` writes a minor (0.x) for every package whose dependency
  moved to a new breaking line. A breaking kernel change therefore releases `core.kernel`,
  `core.app-runtime`, `core.edge` and every host anyway. With separate packages, a fragment
  repository must keep four or more version ranges aligned. With one package it keeps one, but
  every edge or runtime change also moves the version that fragment authors see. The `api-diff`
  check compares each public package's types with npm's latest, so one package gives one larger API
  diff.

## 6. Consumers in other projects

- `search/code` for `"@statewalker/core."` across the organization, statewalker-platform and
  statewalker-root excluded, finds **0** files. No other project imports a `core.*` package; none
  can, since none is published.
- `ui.view.shadcn` is the exception. statewalker-fsm (`fsm.process.view-shadcn`) and
  statewalker-shell-react (to be archived, #245) use it. It is React, so it is not part of this
  merge.
- The first outside consumers will be the fragment repositories:
  - `statewalker-platform-fragments`, for the FSM fragment (#791, blocked by #644 and #712);
  - the editors' repository (#632).

  What they need is the kernel: §2's import counts for in-repository fragments.

## 7. The ADRs a merge touches

- **[library-package-families](../adr/2026-12-14-library-package-families.md) §1:** the grammar
  is `{family}.{domain}[.{aspect}]`, with a domain required. `@statewalker/core` has no domain. A
  full merge needs one of two amendments:
  - allow the bare family (`@statewalker/core`, and its halves as `core.node`, `core.workerd`,
    `core.browser`, which have no domain either);
  - or name a domain (`core.platform`).

  The ADR's own examples, `core.kernel.node` and `core.kernel.view-react`, assume a domain per
  feature.
- **[minimal-core](../adr/2026-12-17-minimal-core.md) decision 1:** the core list (ten packages)
  changes, by amendment, as #851 did for `core.a2ui`.
- **[fragment-and-key-naming](../adr/2026-12-14-fragment-and-key-naming.md):** unchanged. Fragment
  packages and ids do not move. Only the `import` lines of `api.ts` change.
- **[porcelain-layer](../adr/2026-12-16-porcelain-layer.md):** it names "the library
  `core.kernel`" as the porcelain. A merge keeps that as an entry (`./kernel`), so the ADR's name
  needs one amendment.

## 8. Options

| | A. Status quo, four packages | B. Full merge, `@statewalker/core` | C. Two: the fragment SDK and the runtime | D. Everything into `core.kernel` |
|---|---|---|---|---|
| Packages | `core.kernel`, `core.access`, `core.app-runtime`, `core.edge` | one, with entries `./kernel` (`.`?), `./a2ui`, `./client`, `./views`, `./access`, `./runtime`, `./runtime/page`, `./runtime/testing`, `./edge` | `core.kernel` as it is; `core.app-runtime` absorbs `core.edge` (`./edge`) and `core.access` (`./access`) | one, keeping the name `core.kernel` |
| Hosts, page, React | unchanged | unchanged (renamed only if the grammar changes) | unchanged | unchanged |
| Fragments' imports | unchanged | `core.kernel` → `core/kernel` (about 170 lines, mechanical) | `core.access` → `core.app-runtime/access` (one line in `system.files`) | unchanged for 166 of 169 |
| Layering | by `package.json` | a new entry-level test | by `package.json` between the two; the entry-level test inside the runtime | a new entry-level test; the kernel no longer stops the runtime from leaking into fragments |
| Bundle hazard (§3) | only the page's import (fix it) | real if `.` re-exports everything | none for fragments (they never import the runtime) | real, and in the very package fragments import |
| First publishes and publishers (#644) | 4 | 1 | 2 | 1 |
| ADR changes | none | families §1 (bare family), minimal-core 1, porcelain-layer | minimal-core 1 (ten packages to eight) | minimal-core 1, porcelain-layer (the kernel is no longer the porcelain alone) |
| Deletion test (#851's) | `core.access` and `core.edge` are deep (an authorizer behind about 15 functions; routing, two-step auth and MCP behind `edge()`); their callers would not get simpler | passes nothing new: depth is a module's, not a package's | passes: `core.edge` has two users (both hosts), both already depend on the runtime; `core.access` is used by the runtime, the hosts, the page and `system.files` | fails: fragments would depend on a package that carries cells, RPC, SQLite and HTTP |

**Pros of merging (B or D):**

- one name to learn and one version line for outside fragment repositories;
- one first publish and one trusted publisher;
- one README instead of four;
- no version skew between kernel and runtime in a consumer's lockfile.

**Cons of merging:**

- the layering checked today by `package.json` needs a new test;
- the side-effect hazard has to be designed out before the merge (§3);
- the naming grammar needs an amendment (B);
- fragments would depend on a package carrying the runtime's dependencies (db-sqlite-do,
  webrun-files-sqlite, -rpc), as a declared `dependency` that every fragment repository installs
  even when the bundle drops it;
- every runtime change moves the version fragment authors depend on.

**C's trade-off:** it follows the actual seam, between what a fragment is written against (the
kernel) and what runs fragments (the runtime, its edge and its access checks). It halves the
publish work and needs no grammar change. It costs one more package boundary, inside the runtime,
to check by test.

## Recommendation

1. **Now: option A, keep the four packages.** Nothing is published, nobody outside the repository
   consumes them, and CI and bundle sizes do not move. A merge would trade a layering check that
   costs nothing for one that needs a new test. For fragment authors the core is already one package
   (`core.kernel`).
2. **Fix the side effect anyway**, since it costs every page about 20 KB today: `core.page.browser`
   imports its route helpers from `core.app-runtime/page`, and the SQLite backend is registered by the
   hosts rather than at module load.
3. **When #644 decides to publish the core for fragment repositories, take option C.** Publish
   `core.kernel` as the fragment SDK, and one runtime package for the hosts and applications. Leave B
   and D out: B needs a grammar amendment for little gain over C, and D puts the runtime into the
   package fragments depend on.
4. **Optional, with any option:** a test that holds `api.ts` to tokens and types from
   `core.kernel` (the convention the ticket names, not checked today, §2).

## For the human

Waiting on human: one decision.

- **Q1. Which option?** A now and C at publication (recommended), A for good, B, C now, or D. With
  A, the side-effect fix is a statewalker-platform bug ticket. With C, the follow-ups are:
  - a statewalker-platform pull request (merge `core.edge` and `core.access` into
    `core.app-runtime` as `./edge` and `./access`, an entry-level layering test, `CORE` and the
    README map);
  - an amendment of minimal-core decision 1.
