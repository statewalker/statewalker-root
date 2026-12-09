# How long does publishing a new version of a project site take, and where does the time go?

Measured for `statewalker/statewalker-root#600`, 2026-12-07, from the GitHub Actions runs of each
site's `site.yml` (the reusable `statewalker/statewalker-ci/.github/workflows/site.yml`) on `main`.
**(verified)** marks what was measured from run and job timestamps or timed locally; everything
else is this note's reading of them.

## What is measured

From the push to `main` (a merged pull request) until the publish job ends, with the site
uploaded and answering. Only runs whose publish job uploaded count: before the publishing keys
existed, `site.yml` built, checked and skipped the upload (`no SITES_S3_* secrets`). The pull
request's own CI before the merge is not counted, nor the host's cache: `apps/sites` of httpeers
serves a site's files and `_headers` from a 60 s cache, so a visitor may see the old version for
up to a minute after the job ends.

## Results (verified)

| Site | Pages | Uploading runs | Merge to live | Waiting for a runner | Build and check job | Publish job |
|---|---|---|---|---|---|---|
| cellb.dev | 395 | 4 (2026-12-07) | 4.7–7.8 min | 3–4 s | 3.8–6.8 min | 0.75–2.3 min |
| vcs.statewalker.com | 40 | 5 (2026-12-06/07) | 1.8–2.2 min | 3–4 s | 1.2–1.8 min | 0.3–0.5 min |

The latest cellb.dev run (31b63a8, kit 0.3.0): 7.8 min, of which the build job 6.8 min and the
publish job 0.85 min (rclone install 10 s, upload 36 s).

## Where the build job's time goes (verified)

| Step | cellb.dev (31b63a8) | vcs (ac413c0) |
|---|---|---|
| Checkout, pnpm, Node, project install | ~20 s | ~20 s |
| Install the kit (npm 20 s, Chromium's system packages ~16 s, browser download ~7 s) | 48 s | 45 s |
| Build and check (`sw-site check`) | 327 s | 34 s |

The check dominates cellb.dev: every page opens in Chromium, runs its cells (the conformance pages
run real Workers), then, from kit 0.3.0, axe-core in light and dark and the 360 px width check.
Kit 0.3.0's accessibility checks took cellb.dev's step from about 160 s (build jobs of 213–233 s before it, less about 68 s of setup) to 327 s.

Locally (4 cores, the same build, kit at 0.3.1 source): build 31 s; check without accessibility
134 s; with it 238 s at 4 pages at once; 182 s at 8; 187 s at 12; 183 s at 16.

## What changed after these measurements

- `sw-site check` opens two pages per core, at least four (statewalker/statewalker-knowledge#110):
  8 on GitHub's 4-core runners; locally that saved 56 s on cellb.dev (238 s to 182 s), so CI should
  save about as much (to re-measure).
- `site.yml` caches the published kit and its Chromium by exact version (statewalker/statewalker-ci#25). Measured on that pull request's own site job
  **(verified)**: the first run of kit 0.3.1 installed in 57 s and saved the cache; the re-run
  restored it and took 16 s in all (resolve 1 s, restore 5 s, install 10 s: Chromium's system
  packages only), about 40 s less on every run after the first one of a kit release.

## Re-measured on cellb.dev (1135319, kit 0.3.2, both changes in)

The publish after statewalker/cellb.dev#383 (395 pages): run created to live site 6.2 min (it
was 4.7–7.8). Build job 296 s, of which install the kit 12 s (from the cache; was 48 s) and build
and check 253 s (was 327 s at 4 pages at once): together about 110 s less. Publish job 67 s
(publish 46 s, statistics check 3 s).

Re-measure with the same method (job `started_at`/`completed_at`, run `created_at`) after these
land, and add the other sites (httpeers.com, fsm.statewalker.com, statewalker.com) once they publish.
