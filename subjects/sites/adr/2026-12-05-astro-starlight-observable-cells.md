# Sites are built with Astro + Starlight and Observable cells; each site has its own design

**Status**: accepted, 2026-12-05. Decided by the human in a session, after the prototype in
statewalker-knowledge `protos/site-astro/` built cellb.dev's whole site and ran its 88 conformance
pages in the browser (statewalker/statewalker-knowledge#75; [research](../research/astro-starlight-observable-cells.md)).

**What it replaces:**
- Supersedes points 1 and 3 to 7 of
  [2026-11-30 isomorphic-site-generator](2026-11-30-isomorphic-site-generator.md): the isomorphic
  core, React rendering, `webrun-bundler`/`webrun-tailwind` and the `notebook-build` pages.
- Supersedes points 1 and 3 to 7 of
  [2026-11-29 generic-site-generator](2026-11-29-generic-site-generator.md), and its list of eight
  kit packages: the generator as designed, the `site/` folder's contents, `site.config.ts`, themes
  as npm packages, the `site-preset` rules and project CI running `site-checks`. The kit is now one
  package, `@statewalker/site-astro`, and `sw-site check` replaces `site-checks`. Statewalker's
  own rules (glossary lint, root-term links) are not carried over; a later ticket adds them to
  `check` if wanted.
- Supersedes points 1, 3 and 4 of [2026-11-25 site-kit-and-site-placement](2026-11-25-site-kit-and-site-placement.md):
  the six-package split, one shared look, and project CI running `site-checks` and
  `notebook-typecheck` (now `sw-site check`).

**What it keeps:** the deploys of
[2026-12-04 per-project-site-deploys](2026-12-04-per-project-site-deploys.md), except the build
command; and the rest of the standard in spec
[statewalker-root#490](https://github.com/statewalker/statewalker-root/issues/490) (statistics,
`_headers`, the hub, the domains).

**Later:** the isomorphic approach is paused, not rejected, and will be reconsidered later (see
Consequences).

## Context

The kit of the 2026-11-30 decision was built and published:
- `@statewalker/site-generator` and its family;
- cellb.dev's `site/` folder, 283 pages, built by it;
- the reusable `site.yml` workflow.

Its rendering, bundler and Tailwind are our own, so every Starlight feature a documentation site
expects is ours to write and maintain: search, i18n, asides, sidebars, themes, accessibility.

The human asked for the stack that is fastest to write, build and debug, with:
- Starlight's site builder;
- content strictly separate from design;
- Observable cells in the Markdown.

The prototype answered with Astro 7 + Starlight 0.43 and notebook-kit's cells:
- cellb.dev's 138 pages build in 6 to 14 s;
- edits show in under a second;
- the cells import npm packages and the repository's TS/TSX code;
- every conformance example runs on CellB in the tab.

It does not build isomorphically: only a full Linux in WebAssembly (unkernel) runs it, at minutes
per build.

## Decision

1. **Engine: Astro + Starlight**, behind a published kit with a CLI
   (`sw-site dev|build|check|preview <site>`). The kit is the one Astro project; a site folder is
   its input, never an Astro project itself. It lives in statewalker-knowledge and is installed by
   `pnpm dlx` (major range), so project lockfiles carry no site toolchain.

2. **A site folder holds content only**: `<project>/site/`.
   - `site.json`: title, nav, locales, repository files rendered in place, redirects, generators.
   - `content/**/*.md`, with `content/<lang>/` for translations.
   - `i18n/<lang>.json`: the site's UI strings.
   - `lib/`: the site's own code, which cells import, and its generators.
   - `package.json` for the npm packages cells import.

   Page generators are modules named in `site.json` that write pages, data, files to serve and sidebar
   entries before the build (cellb.dev's conformance pages, the hub's directory, API reference).

3. **Observable cells in Markdown, opt-in.**
   - ```` ```js cell ````, ```` ```ts cell ```` and ```` ```tsx cell ```` fences, and `${…}` in
     prose, run in the page with Observable's semantics: notebook-kit's transpiler and runtime.
   - Vite bundles each page's cells with their npm and local imports. No CDN.
   - Every other fence stays static code.

4. **Each site has its own design and layouts**, kept in its repository beside the content
   (`<project>/site/design/`).
   - A design is a Starlight plugin: CSS tokens, component and layout overrides, code theme.
   - A design never reads content, and content never imports a design.
   - The kit ships one base design that a site may start from or use as is.
   - No shared look is imposed across sites.

5. **The previous kit is paused.**
   - The published `site-generator` family stays on npm, unchanged and not developed.
   - Sites move off it one by one.
   - Its ideas (isomorphic builds from a FilesApi, sources from webrun-vcs) will be reconsidered
     later, against this kit.

6. **Deploys stay as decided on 2026-12-04**: each project builds and publishes its own site
   through the reusable `site.yml` workflow. Only its build command changes to the new kit.

## Considered options

- **Keep the isomorphic kit.** It is already published and in production for cellb.dev, but
  Starlight's features would have to be rebuilt by hand, and it is slower to change.
- **Plain Astro without Starlight.** It gives more freedom, but every documentation feature would
  have to be written again.
- **Observable Framework**, which runs the FSM, Dots and blog sites. It has cells but no
  documentation features, no i18n, and is moving to notebook-kit itself.
- **Every fence live**, as today's `site/` pages are: it breaks the projects' static examples.
- **Designs as shared npm packages**: the drift of one shared look across sites is exactly what
  the human asked to avoid. A per-site design kept beside its content is simpler.

## Consequences

- New spec [statewalker-root#564](https://github.com/statewalker/statewalker-root/issues/564) builds and publishes every site on the new kit, one ticket per site:
  cellb.dev, vcs, httpeers, FSM, the hub, and the blog and dots.
- In spec #490:
  - the rollout tickets are closed as superseded;
  - Umami (#509), the `site.yml` keys (#511) and the removal of the prototypes (#518) stay.
- cellb.dev's `site/` is converted to the new format.
- The prototype stays in statewalker-knowledge until the kit ships, then it is removed with the
  others.
- An isomorphic build (in a tab or a cellb.dev container) is a later question. It is open on
  unkernel or a WebAssembly Rolldown that runs under Lifo
  ([research](../research/astro-starlight-observable-cells.md), "Isomorphic builds").
