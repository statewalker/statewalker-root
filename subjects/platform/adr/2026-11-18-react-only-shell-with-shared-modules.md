# The shell is React only, with shared modules and per-fragment CSS

**Status**: accepted, 2026-11-18; amended 2026-12-26 by the human to match the platform's code
(below, "Amendment"). Decided in
[Shell chrome: dockview-react with shadcn, or dockview-core with Basecoat?](https://github.com/statewalker/statewalker-root/issues/116),
on the map [statewalker-root#112](https://github.com/statewalker/statewalker-root/issues/112).

## Context

The Drive note "06 Cross-Cutting Comparison and Recommended Shell Direction" (2026-10-02) recommended a framework-neutral shell: dockview-core, Basecoat-styled DOM chrome and a headless kernel, with React as just one panel adapter. Since then:

- `statewalker-shell-react` has shipped `dockview-react`, shadcn and Tailwind v4.
- [Client spec layer](https://github.com/statewalker/statewalker-root/issues/115) decided that hand-written views are plain React and that the A2UI catalog is built on shadcn.
- dockview (8.9.1 today; since 6.4) ships a pointer drag backend with long-press touch support (`dnd/pointer/longPress`, `touchOnly`), so the Drive note's "cannot drag panels by touch" is out of date. The shell's current `dockview-react` ^8.4 already includes it.

Fragments are installed while the platform runs ([fragment-manifest-and-extension-points](2026-11-18-fragment-manifest-and-extension-points.md)), so their client code and CSS arrive after the shell has been built.

## Decision

1. **React is the only view technology inside the shell:** `dockview-react` + shadcn + Tailwind v4, evolved from `statewalker-shell-react`. Anything not written in React runs as an iframe app (`webrun-site-host`). There is no framework-neutral `mount(el)` adapter.
2. **Shared client modules.** The shell provides one instance each of `react`, `react-dom`, `ui.view.shadcn`, `dockview-react` and the platform client API, through an import map. Fragments' client bundles mark them as external. Their versions are part of `engines.platform`, so a fragment built against an incompatible shell is refused at install.
3. **CSS per fragment.** Each fragment ships prebuilt CSS with only the Tailwind utilities it uses, compiled against the shared shadcn tokens and without preflight. Duplicated utility rules across fragments are accepted.

## Considered options

- **dockview-core + Basecoat + React as one adapter** (the Drive recommendation). Rejected: it keeps two view technologies in step for no current user, while every view and catalog component is now React.
- **One stylesheet recompiled in the browser on each install** (`webrun-tailwind`). Rejected: it is heavier, and it needs every fragment's sources at hand.
- **Fragments bundling their own React.** Rejected: separate React instances break hooks and context across fragments.

## Consequences

- A non-React UI, such as a Theia or VS Code view, enters only as an iframe app.
- Upgrading React, shadcn or dockview in the shell is a platform version change that fragments declare against.
- The shell gains shadcn's Menubar, DropdownMenu, ContextMenu, Command and Sonner pieces. They are rendered from extension points that [the core fragments](https://github.com/statewalker/statewalker-root/issues/150) declare.

## Amendment (2026-12-26)

The human accepted Q5 of [statewalker-root#854](https://github.com/statewalker/statewalker-root/issues/854)
([fragment-ui-delivery](../research/fragment-ui-delivery.md) §5): the record follows the code, as
[prototype-is-the-platform](2026-12-14-prototype-is-the-platform.md) decision 2 says. For the
fragments of an application's catalog, each point of the decision now reads:

1. **React stays the shell's view technology, with a plain-DOM path beside it.** A client half
   defines a component with `define` (it returns an HTML element, which the page wraps) or with
   `component` (a React component). This replaces "no framework-neutral `mount(el)` adapter".
2. **One build per application, no import map.** The page and the catalog's client halves are built
   together, and what they share (React included) goes into common chunks, loaded once.
3. **One Tailwind build per application**, instead of prebuilt CSS per fragment.

**Still open: fragments installed while the platform runs.** They are not in the application's
build. Their archive's client half leaves its bare imports to the page
([generic-fragment-do-and-run-time-loaded-code](2026-12-20-generic-fragment-do-and-run-time-loaded-code.md)
point 5), which has no import map today, and it carries no CSS. How the page provides both is part
of [#965](https://github.com/statewalker/statewalker-root/issues/965) (the archive and how a host
resolves bare imports).

**Settled 2026-12-27** by
[fragment-archives-in-git-repositories](2026-12-27-fragment-archives-in-git-repositories.md): for
installed fragments, the page provides a fixed list of shared modules through an import map, and the
archive carries its prebuilt CSS.
