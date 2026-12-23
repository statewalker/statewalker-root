# Library package names: family first, `{family}.{domain}[.{aspect}]`

**Status**: accepted, 2026-12-14. Decided by the human on
[statewalker-root#712](https://github.com/statewalker/statewalker-root/issues/712) during the
module split ([statewalker-root#759](https://github.com/statewalker/statewalker-root/issues/759)).
It amends [platform-naming-and-layout](2026-12-10-platform-naming-and-layout.md) (§2, the
repository-wide rule and its aspects) and
[fragment-and-key-naming](2026-12-14-fragment-and-key-naming.md) (rule 7, the libraries a fragment
wraps), and replaces the "Package names" rule of the root `CLAUDE.md` for the platform's libraries.

## Context

The rule so far was `@statewalker/{domain}.{aspect}[.{modifier}]` (`kernel.core`,
`settings.view.react`). Fragments were already named family first (`system.<name>`,
`fragment.<name>`), and the infrastructure libraries by a family prefix (`webrun-*`, `shared-*`,
`vcs-*`). The split of the prototype ([prototype-is-the-platform](2026-12-14-prototype-is-the-platform.md))
creates the platform's libraries anew, none of them published yet, so their names cost nothing to
choose now. The human asked to put a `core` segment at the beginning of the names. The agent
first read that as the aspect first (`core.kernel`, `view.react.settings`), which scatters a
feature's packages across the list; the human then proposed `core.kernel`, `core.kernel.view`,
`core.kernel.view-shadcn`, `core.a2ui.view-react`: a family first, the domain second and the
aspect last, which keeps them together.

## Decision

1. **Grammar:** `@statewalker/{family}.{domain}[.{aspect}]`, at most three segments, each found by
   its position:
   - `{family}` says which set of packages it belongs to. The platform's libraries are `core`.
   - `{domain}` is a hyphenated slug, as before (`app-runtime`, `runtime-storage`).
   - `{aspect}` is one segment from a fixed list, its words joined by hyphens:

     | Aspect | Holds | Example |
     |---|---|---|
     | (none) | headless logic: no React, runs in browsers, Node and Workers | `core.kernel` |
     | `view` | what a renderer needs, still without React (view models, contracts); only when a domain has enough of it, else it stays in the plain package | `core.a2ui.view` |
     | `view-react`, `view-shadcn` | a renderer | `core.a2ui.view-react`, `core.ui.view-shadcn` |
     | `browser`, `node`, `workerd` | the platform-specific half | `core.kernel.node` |

     A new aspect is added to this list by amending this decision.
2. **`core` covers every library the platform ships,** the runtime (kernel, access, a2ui,
   app-runtime, storage, vault) and the feature libraries alike (`core.files`, `core.settings`,
   `core.workspace`), so the project has one grammar. A fragment package and the library it wraps
   may share a domain: `system.l10n` is the fragment (manifest, contributions, its keys),
   `core.l10n` the code without fragment wiring.
3. **Families in npm's flat namespace:** `core.*` platform libraries, `system.*` core fragments,
   `fragment.*` our other fragments (`core.*` and `system.*` from statewalker-platform, `fragment.*`
   from statewalker-platform or a `statewalker-fragment-<name>` repository). The infrastructure
   families keep their hyphenated prefixes (`webrun-*`, `shared-*`, `vcs-*`, `httpeers-*`,
   `indexer-*`). Applications stay private (`apps/<name>`).
4. **Folders:** the folder is the name without `@statewalker/`: `packages/core.kernel`,
   `packages-react/core.ui.view-shadcn` (whether `packages-react/` stays a separate folder is left
   to [statewalker-root#712](https://github.com/statewalker/statewalker-root/issues/712)).
5. **Other projects** (statewalker-ai, sandclaw, statewalker-knowledge and the rest) keep the
   `{domain}.{aspect}[.{modifier}]` rule until they next release a library, and then choose a
   family of their own under this grammar, recorded by amending this decision.
6. **Migration:**
   - packages that are not published are named by this grammar from now on: `access.core` becomes
     `core.access`, and the split continues with `core.kernel`;
   - a published package keeps its name until its next real release, which publishes it under the
     new name and deprecates the old one, through CI; a new name's very first version is the one
     publish `docs/process/README.md` §4 leaves to a human, every later one goes through CI;
   - packages the old line retires
     ([statewalker-root#760](https://github.com/statewalker/statewalker-root/issues/760)) are
     never renamed.

## Consequences

- A feature's packages sort together (`core.kernel`, `core.kernel.node`, `core.kernel.view-react`),
  and the families group the npm listing by what each package is.
- For a while the project holds two grammars: unpublished and new packages under this one,
  published ones under the old one until their next release.
- A package's kind is checked by position: no `core.*` package without an aspect, or with `view`,
  may import React (a lint rule for later).

## Amendment, 2026-12-15: statewalker-fsm chooses the family `fsm`

Decided by the human on
[statewalker-fsm#363](https://github.com/statewalker/statewalker-fsm/issues/363) (option 1), worked
in [statewalker-fsm#393](https://github.com/statewalker/statewalker-fsm/issues/393). statewalker-fsm
is the first project after the platform to leave the old rule (§5): its libraries are family
**`fsm`**, named by this grammar.

- **Renamed before their first publish** (all at 0.0.0, never on npm), so nothing is deprecated:

  | Was | Now | Folder |
  |---|---|---|
  | `@statewalker/fsm-process.core` | `@statewalker/fsm.process` | `packages/fsm.process` |
  | `@statewalker/fsm-process.view.react` | `@statewalker/fsm.process.view-shadcn` | `packages/fsm.process.view-shadcn` |

  Domain `process`; the views take aspect `view-shadcn`, since they render on shadcn/ui.
- **The published packages keep their names** (`@statewalker/fsm`, `fsm-viewer`, `fsm-charts`,
  `fsm-validator`) until their own next real release, as §6 says; that release publishes them
  under `fsm.*` names and deprecates the old ones. `@statewalker/fsm`, the runtime, is frozen
  for now (statewalker-root#687), so it is not renamed with this change.
- **The two other unpublished packages** are renamed with them, each its own domain since `lsp`
  and `dap` are not aspects in §1 (the human's decision on statewalker-fsm#393, option 1; the
  aspect list stays as it is):

  | Was | Now | Folder |
  |---|---|---|
  | `@statewalker/fsm-process.lsp` | `@statewalker/fsm.process-lsp` | `packages/fsm.process-lsp` |
  | `@statewalker/fsm-process.dap` | `@statewalker/fsm.process-dap` | `packages/fsm.process-dap` |

  Their bins keep their names (`fsm-process-lsp`, `fsm-process-dap`).
- **Applications stay private** and keep their folder names (`apps/fsm-process-explorer`,
  `apps/fsm-process-debugger`, `apps/fsm-process-vscode`).

## Amendment, 2026-12-17: the `devkit` family for tooling

Decided by the human on [statewalker-root#836](https://github.com/statewalker/statewalker-root/issues/836)
("yes to devkit"), from [minimal-core](2026-12-17-minimal-core.md)'s open point. §2 no longer
holds for tooling: **`devkit`** is the family of the platform's build and development tooling,
which no application loads at run time (`@statewalker/devkit.app-shell.node`, renamed from the
unpublished `core.app-shell.node` by statewalker/statewalker-platform#293). `core` stays the
family of every library the platform ships for applications to load; the core itself is the
subset minimal-core lists.

## Amendment, 2026-12-22: the core names before the first publish

By [package-names-and-boundaries](2026-12-22-package-names-and-boundaries.md) (#952): `core.kernel` is `core.sdk`, `devkit.app-shell.node` is `devkit.app.node`, and `core.shell.browser` may use React although its aspect is `browser`, outside its `src/connection` and `src/vault`. The grammar and the aspects are unchanged.
