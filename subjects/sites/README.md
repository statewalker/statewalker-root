# Sites and notebooks

Observable notebooks built to static sites, the site kit, and every statewalker project site.

Subject id `sites`. Root issues carry the label `subject:sites`. The ecosystem's map of subjects is [`GLOSSARY-MAP.md`](../../GLOSSARY-MAP.md).

## Where it stands

Nothing here records state: state lives in GitHub issues and in the handoff notes. Get it with:

```bash
node tools/status.mjs sites
```

The output lists, for this subject:

- the plans (maps and specs);
- the frontier, the tickets an agent can start now;
- what waits on the human;
- the live handoff notes, and each project's open pull requests and bugs.

## Entry points (2026-12-28)

- **Top priority** (the human, 2026-12-28): [statewalker-root#1117](https://github.com/statewalker/statewalker-root/issues/1117), every deployed site and service reproducible in a new environment, with a new S3 service: DNS, storage, server, CI/CD. Inventory, strategy, the human's decisions and the order of the work: [deployment-migration](research/deployment-migration.md).
- Spec [statewalker-root#564](https://github.com/statewalker/statewalker-root/issues/564): every site on Astro + Starlight with Observable cells, each with its own design (`/implement-spec statewalker-root#564`; the kit tickets first, then the cellb.dev pilot, then the other sites). Decided in [ADR 2026-12-05](adr/2026-12-05-astro-starlight-observable-cells.md).
- Prototype, the reference the kit copies from: `protos/site-astro/` on statewalker/statewalker-knowledge#75 (open, branch `ccr-cf7a488e-tbzyv7`; not on `main` until it merges). It builds cellb.dev with its 88 conformance pages and the vcs docs.
- Spec [statewalker-root#490](https://github.com/statewalker/statewalker-root/issues/490) keeps Umami (#509), the deploy keys (#511) and the removal of the prototypes (#518); its rollout tickets are superseded by #564. Its isomorphic kit (`@statewalker/site-generator` family, published) is paused, to be reconsidered later.
- Paused with the isomorphic kit, kept as its record: statewalker/statewalker-knowledge#72 (book-like navigation and shadcn/ui tokens, design and code locations in its body) and #73 (Starlight parity table).
- The notebook work runs in cellb.dev's tracker. Its handoff note is in `runtimes`, cellb.dev's subject.

## Projects

| Project | Layer | What it holds |
|---|---|---|
| [statewalker-knowledge](https://github.com/statewalker/statewalker-knowledge) | L3 | Observable notebooks on a FilesApi, built to static sites |
| [webrun-sites](https://github.com/statewalker/webrun-sites) | L2 | Incremental build engine, module resolution and serving, site builder |
| [statewalker-sites](https://github.com/statewalker/statewalker-sites) | app | Private: documentation sites and blog (Cloudflare Workers) |

Each project keeps its own `CLAUDE.md`, `GLOSSARY.md`, `docs/adr/` and issue tracker. A decision or term that concerns one project alone goes there, not here (`docs/agents/domain.md`).

## Decisions

Decisions that span several of this subject's projects. Name each file `adr/YYYY-MM-DD-<slug>.md`, and append its line here, newest last.

- [2026-11-25 site-kit-and-site-placement](adr/2026-11-25-site-kit-and-site-placement.md): the site kit is six published packages in statewalker-knowledge (notebook-build, notebook-pages, notebook-typecheck, site-kit, site-checks, site-api-reference); site content stays in each project's `site/`, checked in project CI; one site build, hub and deploy in statewalker-sites; cellb.dev keeps only the `NotebookSite` host.
- [2026-11-29 generic-site-generator](adr/2026-11-29-generic-site-generator.md): one generic `site-generator` (library and CLI, statewalker-knowledge) builds any site from the `site/` folder in its repository (configuration, data, pages, a local theme override and components, no `package.json`); themes are npm packages; statewalker's rules are the `site-preset`; project CI runs `site-checks` by `dlx`; statewalker-sites keeps only the site registry, the workflows and the deploys. Supersedes points 3 and 5 of the 2026-11-25 ADR.
- [2026-11-30 isomorphic-site-generator](adr/2026-11-30-isomorphic-site-generator.md): the generator's core is isomorphic (FilesApi in and out, Node and browser hosts); the sites list is `sites.json` read by URI; sources come from webrun-vcs bare clones as read-only FilesApi; Astro is dropped for React rendering, `webrun-bundler` and an isomorphic `webrun-tailwind`; demos build in a Node-only runner. Supersedes point 2 of the 2026-11-29 ADR and amends points 1, 3 and 8; also records the hub (statewalker.com, in statewalker-sites).
- [2026-12-04 per-project-site-deploys](adr/2026-12-04-per-project-site-deploys.md): each project builds and publishes its own site with the published kit (`pnpm dlx`, major range) through a reusable statewalker-ci workflow and its own scoped keys in GitHub environments; no `sites.json` or central build; statewalker-sites keeps the hub and the blog. Supersedes the central build in the three ADRs above.
- [2026-12-05 astro-starlight-observable-cells](adr/2026-12-05-astro-starlight-observable-cells.md): every site is built by a published Astro + Starlight kit (`sw-site`); a site folder holds content only (`site.json`, Markdown, `lib/`, `i18n/`), with opt-in Observable cells (notebook-kit) and page generators; each site has its own design in `site/design/`; the isomorphic kit is paused, to be reconsidered later; deploys stay as on 2026-12-04. Supersedes points 1 and 3 to 7 of the 2026-11-30 ADR, points 1 and 3 to 7 of the 2026-11-29 ADR (the eight packages, `site-preset`, `site-checks`) and points 1, 3 and 4 of the 2026-11-25 ADR.

## Research

One cited note per question, `research/<slug>.md`, linked from the ticket that asked it.

- [astro-starlight-observable-cells](research/astro-starlight-observable-cells.md): Can Astro + Starlight with Observable cells build every statewalker site, content separate from design (and isomorphically)?
- [api-reference-generation](research/api-reference-generation.md): Which tool generates API reference pages from TypeScript exports?
- [git-archives-in-s3](research/git-archives-in-s3.md): Can git archive the sites, and can git repositories live in S3?
- [deployment-migration](research/deployment-migration.md): How can every deployed site and service move to a new environment, with a new S3 service?
- [incremental-build-pregel-and-parallelism](research/incremental-build-pregel-and-parallelism.md): Should webrun-builder converge to Pregel, and how can its build steps run in parallel?
- [keyless-deploys](research/keyless-deploys.md): Can the httpeers server's RustFS give GitHub Actions keyless deploys through web-identity STS?
- [notebook-cell-transpile-and-source-maps](research/notebook-cell-transpile-and-source-maps.md): Can webrun-modules compile notebook cells, and how do source maps reach the Markdown?
- [notebook-cell-validation](research/notebook-cell-validation.md): What can validate notebook cells at build time, other than the TypeScript 5 compiler API?
- [notebook-site-pipeline](research/notebook-site-pipeline.md): How far are notebook-build and cellb.dev's notebooks theme from a static site build in CI?
- [platform-site-review](research/platform-site-review.md): What stops a developer from understanding and using the platform through its docs and site, and what was fixed? (procedure: [`docs/process/site-review.md`](../../docs/process/site-review.md))
- [project-site-hosting](research/project-site-hosting.md): What are the hosting options for every project site and its demos?
- [project-sites-inventory](research/project-sites-inventory.md): What do the statewalker sites look like today?
- [site-analytics](research/site-analytics.md): Which visitor-statistics tools fit static project sites on the httpeers host?
- [site-deploy-times](research/site-deploy-times.md): How long does publishing a new version of a project site take, and where does the time go?
- [vcs-in-page-git-examples](research/vcs-in-page-git-examples.md): How do vcs.statewalker.com's pages run the main git scenario (commit, branch, merge, clone, push) in the page?

## Handoffs

- [`handoffs/`](handoffs/README.md): the notes of work still in progress. The last line for a ticket in its index is that ticket's current note.
- [`handoffs.archive/`](handoffs.archive/README.md): the notes of finished work, and notes replaced by newer ones.

The rules for writing and archiving notes are in [`docs/process/handoffs.md`](../../docs/process/handoffs.md).
