# Each project builds and publishes its own site with the published site kit; no central build

**Status**: accepted, 2026-12-04. Its build command is changed to the new kit by [2026-12-05 astro-starlight-observable-cells](2026-12-05-astro-starlight-observable-cells.md). Decided by the human in
[statewalker-sites central build](https://github.com/statewalker/statewalker-root/issues/511), a
ticket of the spec [the project site standard](https://github.com/statewalker/statewalker-root/issues/490).
Supersedes point 5 of [2026-11-25 site-kit-and-site-placement](2026-11-25-site-kit-and-site-placement.md),
point 8 of [2026-11-29 generic-site-generator](2026-11-29-generic-site-generator.md) and the
`sites.json` part of [2026-11-30 isomorphic-site-generator](2026-11-30-isomorphic-site-generator.md)
point 2; replaces the unmerged ADR of statewalker/statewalker-root#523 (two keys in
statewalker-sites). User stories 38, 40, 45 and 51 of the spec change as below.

## Context

The central build needed one live publishing key in statewalker-sites that pull-request runs cannot
read. statewalker-sites is private on the free plan, where GitHub environments, deployment branch
rules and branch protection don't exist for private repositories. Every project with a site
(httpeers, cellb.dev, webrun-vcs, statewalker-fsm, statewalker-knowledge) is public, where they do.
httpeers and cellb.dev already publish their own sites with per-site RustFS keys
(`setup-publish-secrets.sh`).

## Decision

1. **The kit works like Observable Framework.** `@statewalker/site-generator` is a published CLI;
   a project builds its `site/` folder with `pnpm dlx @statewalker/site-generator@^<major> build`
   and publishes the output itself. There is no `sites.json` and no `build-all` across
   repositories.
2. **One reusable workflow in statewalker-ci** (`site.yml`) runs check, build, demos and publish
   for the calling project. The jobs stay split as in statewalker-root#500's lesson: site and demo
   code never run in a job that holds a key or token.
3. **Keys per project, scoped by a GitHub environment.** Each project holds a live key in an
   environment `site-publish` limited to `main`, whose RustFS policy reaches only that site's
   domains and demo domains, and a preview key in `site-preview` whose policy reaches only
   `pr-*.httpeers.net`. Fork pull requests get no secrets and so no preview. Keyless deploys
   (research [keyless-deploys](../research/keyless-deploys.md)) replace the keys later, one
   project at a time.
4. **When a site is rebuilt:** on push to `main` when `site/` or the packages its cells import
   change, on a weekly schedule, and on demand. The kit is resolved by a major-version range, so a
   minor kit release reaches every site at its next rebuild, with no bump pull request.
5. **statewalker-sites keeps the hub and the blog**, built by the same workflow. Its key is used
   only by a job that runs on push to `main`; with the repository private and without environments,
   its pull-request runs could still read it, a risk accepted because only organization members
   open pull requests there and the key reaches only the hub's and the blog's prefixes. It also
   runs a weekly, keyless job that checks links between the published sites.

## Considered options

- **Central build, keys in statewalker-sites** (statewalker-root#523): needs a paid plan, a public
  build repository, or a token-exchange endpoint, and one key that can rewrite every site.
- **Pinned kit version with bump pull requests**: reproducible, but one pull request per project
  per kit release.

## Consequences

- A leaked key rewrites one site, not all of them.
- A failed build publishes nothing; the host keeps the last version (as before).
- Each new site's onboarding includes creating its RustFS user and the two environments (the
  human's checklist).
- Sites can drift by a minor kit version until their next rebuild; a breaking kit change needs a
  new major and a bump in each project.
- statewalker-sites#37 (the central workflows) is replaced by the reusable workflow; the hub uses it.
