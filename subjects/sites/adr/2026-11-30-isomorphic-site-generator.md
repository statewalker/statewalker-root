# The site generator is isomorphic: FilesApi in and out, React rendering, sources from webrun-vcs

**Status**: accepted, 2026-11-30; `sites.json` and the central build superseded by [2026-12-04 per-project-site-deploys](2026-12-04-per-project-site-deploys.md); points 1 and 3 to 7 superseded by [2026-12-05 astro-starlight-observable-cells](2026-12-05-astro-starlight-observable-cells.md) (paused, to be reconsidered later). Decided in
[What does the hub site statewalker.com hold, and where does its site/ folder live?](https://github.com/statewalker/statewalker-root/issues/473),
on the map [Project sites: one standard for every statewalker site](https://github.com/statewalker/statewalker-root/issues/232).
Supersedes point 2 of [2026-11-29 generic-site-generator](2026-11-29-generic-site-generator.md)
(the fixed Astro stack) and amends three others:
- point 1: the `git clone` source adapter is replaced; the package, its CLI and publishing as a
  separate step stand;
- point 3: data loaders no longer run in Node and the generator no longer supplies Astro; the
  `site/` contents and "no `package.json`" stand;
- point 8: the registry is still a reviewed file in statewalker-sites, now `sites.json` read by URI
  with richer entries; the rebuild triggers, the recorded commit and "no version switching" stand.

Its other points stand.

## Context

The 2026-11-29 decision kept Astro and ran the generator in Node. The prototype
([Prototype: the generic site generator builds and verifies a site from a repository's site/ folder](https://github.com/statewalker/statewalker-root/issues/480))
built the fixture site that way. While deciding the hub, the human asked for more:
- the generator takes a URI to a list of sites;
- it reads sources as FilesApi instances, preferably from webrun-vcs bare clones;
- it has no Node-specific dependencies, so it runs in a browser tab as well as in Node and writes to a FilesApi.

The only isomorphic Astro builder (cellb.dev's `cellb-astro-builder`) has four drawbacks: it is
private, tied to `cellb-platform-core`, outputs a server Worker rather than static pages, and needs
about 2 GB for a large site. The isomorphic, published pieces are `webrun-bundler` (esbuild-wasm),
`webrun-modules` (npm registry source), `webrun-builder`, `notebook-build` and webrun-vcs's
transport and FilesApi store.

## Decision

1. **The core is isomorphic.** It reads every source and writes every output through FilesApi,
   imports no `node:*` module, and is tested in Node and in Chromium. Thin hosts wire it up: a Node
   CLI (`NodeFilesApi`, output folder) and a browser host (OPFS or in-memory FilesApi, for previews).
2. **The sites list is a JSON file read by URI** (a path or an `https://` URL): `sites.json` in
   statewalker-sites. Each entry has `name`, `repo` (git URL or local path), `ref`, `path`,
   `domain`, demo domains and optional `sources`. Commands: `build-all <uri>`, `build <uri> --site
   <name>`. JSON, so a list fetched by URI runs no code.
3. **Sources are FilesApi from webrun-vcs.**
   - Each repository is a local bare clone, fetched incrementally (`vcs-commands`, smart HTTP, no
     native-git fallback, no LFS).
   - A commit is exposed as a read-only FilesApi, a new adapter in webrun-vcs. The site generator
     then depends on webrun-vcs, so statewalker-knowledge moves from L3 to L4 and webrun-vcs
     releases first.
   - An entry's extra `sources` (other repositories) are mounted under `sources/<name>/`.
   - A local-path entry reads the workflow's checkout with no token. A private remote gets a read
     token that only the fetcher uses.
4. **Astro is dropped.** The stack is React, Tailwind, shadcn/ui and notebook pages.
   - The theme is an npm package of React components (`Layout`, navigation, table of contents,
     shadcn `ui/*`) plus a token stylesheet, rendered to static HTML with `react-dom/server`. Its
     interactive parts ship as small client scripts.
   - A site overrides tokens and adds its own components. Overriding the theme's common layouts
     (`Layout`, navigation) per site is allowed later, not in the kit's first release (the human,
     2026-11-30).
   - Page models come from `notebook-build`, and each page gets a cell module of notebook-kit
     `define()` calls.
5. **Bundling** uses `webrun-bundler`. npm packages come from `webrun-modules`' registry source,
   cached in a FilesApi package store. Workspace packages and `@site` resolve through the site's
   FilesApi.
6. **Tailwind** compiles through `webrun-tailwind`, made isomorphic, with a mode that keeps only
   the classes found in the generated HTML, the theme and the site's components.
7. **Data loaders** read only the site's FilesApi and `fetch`. A loader that needs Node belongs in
   the project's CI and writes a data file into `site/data/`.
8. **The hub** (statewalker.com) is also the showcase site for the blocks. Its `site/` folder
   lives in statewalker-sites (a local-path entry). It holds:
   - a home page with what StateWalker is and the layer map;
   - a project directory generated by a data loader (subject, layer, description, link to the
     site or else the README);
   - the root glossary, rendered whole;
   - a short guide on how the blocks fit together;
   - links to the blog (a separate site) and to SandClaw, with no offer content.

   Its search covers its own pages only. It reads statewalker-root as an extra source. To feed
   the directory, `repos.json` in statewalker-root becomes `{url, description}` per project.
9. **Demos** build in a separate Node-only package (`site-generator demos`), which checks the
   project out to disk, installs, builds and tests.

## Considered options

- **Keep Astro through `cellb-astro-builder`**: it would need publishing, cutting loose from
  cellb.dev's platform, prerendering and Markdown collections, and it costs gigabytes of memory.
  The pages use no Astro islands or integrations.
- **A Node-only generator**: simpler, but no browser preview and no reuse in browser-hosted tools.
- **The registry in `repos.json` in statewalker-root**: proposed and replaced by the URI-read list,
  which keeps the generator independent of any one organisation's files.
- **Native `git clone`**: works only in Node and checks out files to disk.

## Consequences

- A prototype of this engine ([Prototype: the isomorphic build (React rendering, webrun-bundler, Tailwind) from a FilesApi, in Node and a browser tab](https://github.com/statewalker/statewalker-root/issues/484))
  must pass the existing 76 browser checks, once building in Node and once building in a tab,
  before the spec is written.
- The Astro prototype in statewalker-knowledge stays the reference for page models, snippets, cells,
  outputs and checks. Its Astro and Vite parts are not carried over.
- webrun-sites gets an issue for an isomorphic `webrun-tailwind`, and webrun-vcs one for the
  commit-as-FilesApi adapter. Both are filed by the spec.
