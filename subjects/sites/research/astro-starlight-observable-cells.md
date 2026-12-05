# Can Astro + Starlight with Observable cells build every statewalker site, content separate from design?

Research of 2026-12-05, asked by the human in a session, which led to
[ADR 2026-12-05 astro-starlight-observable-cells](../adr/2026-12-05-astro-starlight-observable-cells.md).

**Sources:**
- a working prototype, kept in statewalker-knowledge `protos/site-astro/` (statewalker/statewalker-knowledge#75), with its README and screenshots;
- Starlight's own docs, read from `withastro/starlight` `main` at `08257ec` (2026-12-04);
  `starlight.astro.build` is not reachable from the cloud sandbox;
- the installed `@astrojs/starlight` 0.43.2, `astro` 7.4.14 and `@observablehq/notebook-kit` 2.12.0 sources;
- cellb.dev `9eac948` and webrun-vcs `main` as content.

Everything was measured on Node 22.23 in the cloud sandbox and checked in Chromium (Playwright).
Statements marked **(inference)** are this note's own reasoning, not a source's.

## Question

Which native stack builds every statewalker site (cellb.dev, vcs, httpeers, FSM, the hub, …) as
fast as possible to write, build and debug, with:
- Starlight's site builder: designs, themes, i18n;
- content strictly separate from design, so designs, themes and layouts can change;
- Observable cells in the Markdown, run in the page as dynamic blocks, importing npm packages and
  local TS/TSX/JS files?

And can that stack run isomorphically (in a browser tab or a cellb.dev container), which
[ADR 2026-11-30](../adr/2026-11-30-isomorphic-site-generator.md) required?

## Answer

**Yes for the native stack.** One kit (an Astro project plus three small packages) builds any
site folder with any design.
- It builds cellb.dev's whole site: 138 pages, 89 of them generated, in 6 to 14 s.
- On every page, the Observable cells run in Chromium with no console errors and no requests
  outside the site.
- All 88 conformance pages run their project on CellB in the tab: 73 give exactly the recorded
  answers, and the other 15 are the documented known differences.
- `dev` is ready in 1.8 s, and an edit shows in 0.3 to 0.7 s.

**Not isomorphic yet.**
- Astro 7 + Starlight builds unchanged in unkernel (Linux compiled to WebAssembly), even with a
  FilesApi as its only filesystem, but 20 to 40 times slower.
- It does not build in Lifo, where Rolldown cannot load.

## The stack

```
<project>/site/                       ← content only: no Astro, no design
  site.json                           title, repo, nav, locales, default design, repository files, redirects, generators
  content/**/*.md                     pages; ```js cell fences and ${…} run in the page
  content/<lang>/**/*.md              translations (a missing page falls back to the default language)
  i18n/<lang>.json                    the site's UI strings (optional)
  lib/*.ts, *.tsx                     the site's own code that cells import, and its generators
  package.json                        the npm packages cells import
  design/                             the site's own design (decided 2026-12-05; in the prototype, designs/<name>)

kit: `sw-site dev|build|preview <site> [--design <name>]`
  the one Astro project (astro.config + content.config), rooted at the kit; SITE_DIR names the site folder
  site-base           content → Starlight: sidebar, locales, front-matter kinds, repository Markdown loader, generators
  observable-cells    ```js cell → notebook-kit cells bundled by Vite
  a design            a Starlight plugin: CSS tokens, component and layout overrides, code theme
```

A site never imports a design, and a design never reads content. The site names its default
design, and `--design` overrides it. The prototype's designs are:
- `classic`: indigo, its own footer;
- `paper`: serif and warm, its own hero, no theme switch;
- `wide`: a layout design, with no right-hand table of contents, the outline inline and 64rem
  content;
- `cellb`: cellb.dev's look, taken from `apps/website`: tokens, logo, version badge, top
  navigation, hero, footer columns.

## What was checked

| Requirement | How | Checked |
|---|---|---|
| Starlight site builder | the kit's Astro project; `SITE_DIR` points at the site folder | cellb (3 pages) ~3 s, vcs (49 pages, 15 package READMEs, 2 languages) ~5 s, cellb.dev (138 pages) 6–14 s |
| Content separate from design | `site.json` + Markdown with neutral front matter (`kind: landing`, `tagline`, `cta`); site-base maps it to Starlight | the same content in four designs; identical page text |
| Designs and layouts | a design sets `customCss`, `components`, `expressiveCode` | four designs above |
| i18n | `site.json` `locales` → Starlight `locales`; UI strings from the site folder | a French page, the language picker, fallback notices, French UI strings |
| Observable cells | ```` ```js cell ````, ```` ```ts cell ````, ```` ```tsx cell ```` (`echo` shows the code, `hidden` hides the output), `${expr}` in prose | inputs drive dependent cells; a React counter; no console errors |
| npm packages in cells | `import * as d3 from "npm:d3"` or `"d3"`, resolved by Vite | d3, `@statewalker/cellb`, `@sqlite.org/sqlite-wasm` bundled, no CDN |
| Local code in cells | relative imports, or a site alias (`@site/lib/…`); `.ts/.tsx/.js/.jsx` compiled by Vite | the repository's own counter Worker run on CellB in the page |
| Repository files in place | `site.json` `files` (path → page) and `sources` (globs) | cellb.dev's 41 repository docs, webrun-vcs's READMEs |
| Generated pages | `site.json` `generators`: a module writes Markdown, data, files to serve and sidebar entries before the build | 88 conformance pages and their index in 17 ms; three sidebar groups with "differs" badges |
| Offline | notebook-kit's stdlib imports `https://esm.sh/<pkg>`; a Vite transform maps each to the installed package | no request outside the site |

## Speed (native)

| Action | Time |
|---|---|
| `dev` ready | 1.8 s |
| first page with all cells run (cold) | 3.2 s |
| edit a local module → the open page shows it | 0.26 s |
| edit a cell in the `.md` | 0.55 s |
| edit prose in the `.md` | 0.73 s |
| build cellb.dev (138 pages, Pagefind, sitemap) | 6–14 s |
| run all 88 conformance pages in Chromium (6 lanes) | 73 s (`cron` alone waits a minute) |

## How the cells work

1. **Markdown → one module per page.** A Sätteri mdast plugin (Astro 7's default Markdown
   processor) does three things:
   - replaces each `cell` fence with a placeholder;
   - replaces each `${expr}` in text with an inline span;
   - compiles the sources with notebook-kit's `transpileJavaScript`/`transpileTypeScript`, which is
     Observable's own semantics: declarations become outputs, unbound names inputs, and
     `display`/`view` work.

   Each page's module is written to the site's cache folder.
2. **Vite bundles it.** A virtual module maps pages to lazy imports, and a boot script (Starlight's
   `MarkdownContent` override) loads the page's module. Packages and local files are chunked and
   hashed like any module, with HMR in dev.
3. **The runtime is notebook-kit's** (`NotebookRuntime`, `define`). The cells of a page share one
   reactive namespace.

Opt-in by `cell` is deliberate. Project docs are full of static `js` examples, which stay static.

## Pitfalls (handled in the prototype)

1. **Astro 7's Markdown processor is Sätteri** (Rust), not unified. Plugins go on
   `markdown.processor.options.mdastPlugins`; `markdown.remarkPlugins` needs
   `@astrojs/markdown-remark`.
2. **Starlight's transforms (asides, heading anchors) run only inside `markdown.processedDirs`**,
   by default its own `src/content/docs`. Every content folder (the site's, the generated one,
   the repository) must be listed, or `:::caution` renders as plain paragraphs.
3. **The content cache holds the design.** Rendered Markdown, with the design's code-theme CSS in
   it, is cached by content digest, so a second design served pages pointing at the first one's
   stylesheet. Fix: one `cacheDir` per design. In dev Astro keeps the store in `<root>/.astro/`
   whatever `cacheDir` says, so the cells integration drops it when the site, the design or the
   generated modules change.
4. **Dev pre-bundling bypasses plugins, and Vite's dev server never resolves `https://` imports.**
   So notebook-kit is excluded from `optimizeDeps`, and esm.sh URLs are rewritten by a transform,
   not `resolveId`.
5. **Rooting Astro at the site folder breaks its virtual modules** (`astro:content` unresolved).
   The kit stays the root.
6. **Several `glob()` loaders can't share one collection.** `glob` deletes every entry it did not
   load, so each source gets a store view holding only its own ids.
7. **Only a cell that is one expression displays its value** (notebook-kit's rule); others call
   `display(…)`.
8. **Workers started by cells** need `vite.worker.format: "es"`. Repository files Vite compiles
   read the nearest `tsconfig.json`, so the documented checkout needs its dependencies installed.
9. Starlight keys `i18n` entries by their path: UI strings kept in the site folder need a loader
   that sets ids only. Front matter is YAML, so a tagline with `: ` needs quotes.

## Every site on it

| Site | Needs ([inventory](project-sites-inventory.md)) | On this stack |
|---|---|---|
| cellb.dev | guides, ~40 repository files, glossary, 88 conformance pages, demos | built here: repository files in place, conformance pages from a generator, examples as cells |
| vcs.statewalker.com | guides, 15 package READMEs, examples, the Observable docs site | built here (49 pages, 2 languages); the Observable docs become cells on the same site |
| httpeers.com | READMEs, security model, examples that throw through `expect` | cells running the examples; the check command makes them tests |
| statewalker.com (hub) | one landing page, a directory, the root glossary | `kind: landing` + a generator reading `repos.json` |
| FSM, Dots, blog | Observable pages running `@statewalker/fsm*` | the same cell syntax as their Observable Framework pages (`${…}`, `view`, `display`) |
| API reference | none today | [api-reference-generation](api-reference-generation.md); a Starlight TypeDoc plugin exists **(not checked)** |

## What is left before it is a kit

1. A check command: build, open every page in Chromium, fail on a cell error or a console error
   (the prototype's `scripts/` hold its core).
2. An inline `${…}` scanner that allows `}` inside the expression (cellb.dev's notebooks scanner).
3. Source maps from cells to the Markdown, and type checking of `ts` cells
   ([notebook-cell-transpile-and-source-maps](notebook-cell-transpile-and-source-maps.md)).
4. Package resolution outside a workspace. The prototype hoists everything into one
   `node_modules`. Installed by `pnpm dlx`, the kit's and the site's React must be one copy.
5. The kit's design contract (never override `MarkdownContent`, which boots the cells), the
   standard's outputs (SEO, `_headers`, CSP, statistics), the API reference, data files
   (`FileAttachment`).

## Isomorphic builds (for the later reconsideration)

**Lifo** (cellb.dev containers, `@lifo-sh/core` 0.10.37): **no.**
- `npm install` works.
- Astro's CLI refuses Lifo's reported Node 22.14.
- Lifo's ESM loader mistranslates `export * as`.
- Vite 8's Rolldown cannot load: no native addons, no `node:wasi` for the wasm32-wasi binding.
  `@rolldown/browser` fails on top-level `await` under Lifo's loader, and Lifo has no `Worker`.

**Wasmer edgejs**: needs JSPI (Node 24+ or Chromium 137+), so it could not be tried. Observable
Framework already fails there.

**unkernel** (`unkernel` 0.3.0, Linux 7.3 as WebAssembly, Debian 13 aarch64, Node 24): **yes,
unchanged.**
- `npm install` takes 306 s, native arm64 binaries included.
- `astro build` with Pagefind takes 131 s, 20 to 40 times native.
- A FilesApi mounted over 9p as the only storage (`filesApiFs`: `stats`, `list`, `read`, `write`,
  `move`, with modes kept beside it) costs 15% on the install and nothing on the build.
  - It needs `npm install --no-bin-links`: no symlinks.
  - It must keep the modes the guest sets, or Pagefind's binary cannot start.
- A cellb `ContainerEngine` over unkernel was sketched.
- Its kernel is GPL; the SDK is MIT.

So an in-tab or in-container build is possible today only through a full Linux in WebAssembly,
at minutes per build, not seconds.
