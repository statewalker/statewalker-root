# One generic site generator builds every site from the `site/` folder in its repository

**Status**: accepted, 2026-11-29; point 2 superseded, points 1, 3 and 8 amended, by
[2026-11-30 isomorphic-site-generator](2026-11-30-isomorphic-site-generator.md); point 8 superseded by [2026-12-04 per-project-site-deploys](2026-12-04-per-project-site-deploys.md); points 1 and 3 to 7, and the eight-package list, superseded by [2026-12-05 astro-starlight-observable-cells](2026-12-05-astro-starlight-observable-cells.md). Decided in
[Should one generic site generator build every site from the site/ folder in its Git repository?](https://github.com/statewalker/statewalker-root/issues/469),
on the map [Project sites: one standard for every statewalker site](https://github.com/statewalker/statewalker-root/issues/232).
Supersedes points 3 and 5 of [2026-11-25 site-kit-and-site-placement](2026-11-25-site-kit-and-site-placement.md),
and its Consequences that a site's look or build needs statewalker-sites and that the Astro apps move
their build there; extends its points 1 and 4 (the kit's packages, what a `site/` folder holds). Its
other points stand.

## Context

The earlier decision gave a site only a shadcn preset and its pages, let the kit own every
component, and put a statewalker-specific build of every site in statewalker-sites. The human asked
instead for each site to be self-describing (configuration, theme, data, Markdown content and its
own components in its `site/` folder) and built by one central application that is generic: it
takes Git repositories with a site configuration and knows nothing about statewalker. Nothing that
exists today does this: cellb.dev's private `NotebookSite` takes uploaded sources and a theme (a
whole Astro project) and exports a static ZIP; `notebook-build` makes standalone pages; webrun-sites
holds a build engine and serving, not a Markdown site generator; the httpeers `sites` host only
serves files.

## Decision

1. **`@statewalker/site-generator`**, a new published package in statewalker-knowledge, library
   and CLI, built on `notebook-build`, `notebook-pages` and `site-kit`. Its core takes a local
   directory holding a `site/` folder and outputs a static site plus `_headers`; it knows nothing
   about statewalker. A source adapter turns a repository and a ref into that directory
   (`git clone --depth 1` first; webrun-vcs or archives later; a token for private repositories).
   Publishing is a separate step. A service wrapper may come later (cellb.dev's `NotebookSite` is
   a candidate host; its idea of page models handed to a theme is kept, not its code); the
   generator does not change for it.
2. **The stack stays fixed**: Astro, Tailwind, shadcn/ui and notebook pages. "Generic" is about the
   inputs, not the engine.
3. **A `site/` folder** holds `site.config.ts` (`defineSite()`), notebook pages, `data/` (static
   files and build-time data loaders, run by the generator), an optional local theme override and
   optional `components/`. It has **no `package.json`**: its components import only the site
   theme, the theme's peers (React, the shadcn components it re-exports) and the project's
   workspace packages. The generator supplies the theme and Astro at build time, so project
   lockfiles carry no site toolchain.
4. **`site.config.ts` is the one description of a site**: table of contents, theme package and
   preset, local override, components, data, the repository files it renders (README, GLOSSARY,
   CHANGELOG), the packages with an API reference, demos.
5. **Site themes are npm packages** named by the configuration; `site-kit`'s theme is the default.
   Shared components live in the theme and are never copied; only site-specific ones are local.
6. **Statewalker's rules are a preset**, `@statewalker/site-preset` in statewalker-knowledge
   (required sections, glossary lint against the root glossary, root-term links, the default theme
   preset). A statewalker site names it in `defineSite()`; another site does not.
7. **Project CI** runs `pnpm dlx @statewalker/site-checks@<pinned> check site/`, not a dependency
   and without Astro. The generator runs the same `site-checks` before it builds.
8. **The site registry** is a reviewed file in statewalker-sites, outside the generator: one entry
   per site (repository, path, domain). One site is one repository and one path; the hub is one
   more site. Each build takes the default branch head and records the commit in the output; a
   project's merge dispatches a rebuild to statewalker-sites, and a scheduled rebuild-all runs too.
   No version switching.

The kit is now eight packages: `notebook-build`, `notebook-pages`, `notebook-typecheck`,
`site-kit`, `site-checks`, `site-api-reference`, `site-generator`, `site-preset`.

## Considered options

- **Generic only across statewalker projects**: simpler checks, but the generator would carry our
  rules and could not build anyone else's site.
- **Engine-agnostic** (a site picks Astro or Observable Framework): every theme, check and
  component would exist once per engine.
- **The whole theme copied into each `site/`**: the drift the three Astro sites already showed.
- **`site/` as a workspace package**: real type resolution, but the project's lockfile carries the
  theme's tree, Astro included, the cost the earlier decision rejected.
- **Grow `NotebookSite` into the generator**: it has the sources/theme/export shape, but it is
  private, tied to cellb platform packages and released after statewalker-knowledge.

## Consequences

- statewalker-sites holds the registry, the workflows that run the generator and publish, and no
  site-specific build code.
- A site that needs a component beyond the theme's peers contributes it to the theme.
- A `site-generator init` command, writing a minimal `site/` folder, is an optional spec ticket.
- Offering the generator as a hosted service to others is a product question, raised on the
  SandClaw map ([statewalker-root#193](https://github.com/statewalker/statewalker-root/issues/193)).
