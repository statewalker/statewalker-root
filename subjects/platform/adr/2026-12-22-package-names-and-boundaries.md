# The core packages' names and boundaries: `core.sdk`, `core.host`, `core.shell`

**Status**: accepted, 2026-12-22. Decided by the human while preparing the first publish
([statewalker-root#952](https://github.com/statewalker/statewalker-root/issues/952)). It amends
[library-package-families](2026-12-14-library-package-families.md) (the examples, and which
packages may use React), [porcelain-layer](2026-12-16-porcelain-layer.md) (decision 1, the
porcelain's package), [minimal-core](2026-12-17-minimal-core.md) (decision 1's list) and
[packaging-and-first-publish](2026-12-19-packaging-and-first-publish.md) (decisions 2, 4, 6 and 8).

## Context

Every downstream project will import these names, and a published name costs a deprecation to
change. Before the first publish they cost nothing. Three things were wrong with them:

- "Kernel" inside "core" says the same thing twice, and "app runtime" names a concept of the
  glossary, not what the package is for.
- 12 fragments depended on the runtime, most of them only for the `AuthError` class. Access and the
  registry of files backends need no Durable Object, yet lived beside code that does.
- The page was two packages, one of which was used almost only by the other.

## Decision

1. **The names say who a package is for.**

   | Package | What it is | Was |
   |---|---|---|
   | `core.sdk` | what fragments are written against | `core.kernel`, with access and the files registry of `core.app-runtime` |
   | `core.host` | what every host shares; not a host by itself | the rest of `core.app-runtime` |
   | `core.host.node`, `.workerd`, `.browser` | where the platform runs | unchanged |
   | `core.shell.browser` | where people see it: the page | `core.page.browser` and `core.workbench.view-shadcn` |
   | `core.ui.view-shadcn` | the shadcn/ui kit | unchanged |
   | `devkit.app.node` | builds, serves and tests applications, on Node | `devkit.app-shell.node` |

   `core.edge-peers` is no longer a package: it is `system.peers`' `./mesh` and `./mesh/libp2p`.
2. **What needs no Durable Object, Worker or page belongs to `core.sdk`**, access and the files
   registry included. A fragment's `src/` depends on `core.sdk` and never on `core.host`.
3. **Folders keep the seams that packages kept.** Inside a package, a folder with an entry of its
   own reaches the others only where a test allows it: `core.sdk`'s `src/access` and `src/files`,
   `core.host`'s `src/edge`, `core.shell.browser`'s `src/shell`, `src/connection` and `src/vault`.
   Only `core.sdk/access/tokens` loads the token library.
4. **`core.shell.browser` may use React**, a named exception to the rule that only `view-*`
   packages do. Its `src/connection` and `src/vault` stay without React. The name says where the
   shell runs, as `core.host.browser` does; it leaves room for another shell, such as
   `core.shell.tui`. That one needs `tui` added to the aspects, and a plain `core.shell` is created
   only when a second shell has something to share.
5. **Entry names are as frozen as package names.** A built fragment archive imports
   `@statewalker/core.sdk/…` by name and its host supplies the module, so an entry that is renamed
   breaks archives already built. The entries at the first publish are:
   - `core.sdk`: `.`, `./schema`, `./views`, `./a2ui`, `./client`, `./access`, `./access/tokens`,
     `./access/peer`, `./files`;
   - `core.host`: `.`, `./edge`, `./page`, `./facet`, `./testing`;
   - `core.shell.browser`: `.`, `./connection`, `./vault`, `./styles.css`.
6. **The first publish is 15 packages**: the seven core packages and `devkit.app.node`, one
   `fixed` group at 0.1.0, and the `system.*` fragments except `system.peers`.

## Considered options

Four schemes were compared: by role (this one), by reader (`sdk.fragment`, `sdk.app`), by
environment and by layer. By reader puts what a fragment author and an application author need in
one package each, so an application for one host installs the others too. Also considered:

- **`core.app-model`** for `core.sdk`: the glossary uses "application" for a template.
- **Everything in one package with the runtime**: every fragment would install SQLite, the HTTP
  runtime and token cryptography, and follow each runtime change's version.
- **The UI kit inside the shell**: statewalker-fsm uses the kit alone, and would install the dock
  and the workbench with it.
- **`core.client.*`** for the shell: "client" already means a fragment's browser half.
- **`core.shell.view-shadcn`**: needs no exception for React, but names a UI library, which can
  change while the shell stays.
- **A portable devkit now**: building could run elsewhere, starting hosts and browsers could not.
  `devkit.app` stays free for a portable half.

## Consequences

- Older ADRs, research and handoffs keep the names of their day; the table above translates them.
- "Kernel" stays in the glossary as the concept; it is no longer a package's name.
- Ten modules of `core.sdk` still import each other's types (types only, no run-time cycle).
  Untangling them changes no name, so it can follow the first publish.
- The code is statewalker/statewalker-platform#576.
