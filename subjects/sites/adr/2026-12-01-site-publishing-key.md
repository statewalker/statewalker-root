# The central build publishes with two scoped RustFS keys held in GitHub environments; keyless later

**Status**: accepted, 2026-12-01. Decided in
[statewalker-sites central build](https://github.com/statewalker/statewalker-root/issues/511), a
ticket of the spec [the project site standard](https://github.com/statewalker/statewalker-root/issues/490)
(user stories 51 and 54), from the research [keyless-deploys](../research/keyless-deploys.md).

## Context

Every project site is built in statewalker-sites and published to the httpeers static-site host:
one prefix of the `sites` bucket per host name, on RustFS at `s3.httpeers.net`, served by the
`sites` app. Projects hold no publishing secret (user story 51). Three ways were open (user story
54, research §2 to §4):

- **Keyless**: GitHub's OIDC token exchanged through RustFS's `AssumeRoleWithWebIdentity`, policy
  `gh-repo-<repository_id>`. The server pins `rustfs/rustfs:v1.0.0-rc.5`, which cannot register
  GitHub as a provider; `1.0.x` can. The upgrade's effect on the stored sites was not researched,
  and the exchange, the policy mapping and the `jwt:sub` condition were never run end to end.
- **A token-exchange endpoint** beside the `sites` app: it works on rc.5, but it is code we own
  that holds RustFS credentials allowed to mint sessions for any prefix.
- **Keys**, as httpeers and cellb.dev publish today: a RustFS user whose policy reaches only its
  prefixes, its pair in GitHub secrets (`setup-publish-secrets.sh`).

With the build central, only one repository publishes, so "per-site keys" become the keys of
statewalker-sites. The build runs the code of every site (`site.config.ts`, data loaders) and of
every demo, and the site generator splits `fetch` (the only command that reads a repository
token) from the builds (statewalker-root#500).

## Decision

1. **Two RustFS keys, each in a GitHub environment of statewalker-sites**, the same secret names
   in both (`SITES_S3_ACCESS_KEY_ID`, `SITES_S3_SECRET_ACCESS_KEY`):
   - `sites-publish`, deployment branch `main` only: the live key. Its policy
     (`scripts/policy.mjs publish`) lists every domain and demo domain of `sites.json` and nothing
     else (not `p.httpeers.net`, not the `s.` shells, not another tenant's prefix). It is
     re-applied when `sites.json` gains a domain, in that site's onboarding.
   - `sites-preview`, any branch: the preview key, for statewalker-sites pull requests. Its
     policy (`scripts/policy.mjs preview`) reaches `pr-*.httpeers.net` only. A pull request runs
     its own version of the workflows, so it could use any key its run can reach; the environment's
     branch rule keeps the live key out of it, and this key's policy keeps a preview off every live
     site.
2. **Only the publish jobs see a key.** A site's run is separate jobs: *fetch* (the site's own
   `SITES_*_TOKEN` repository secrets, no site code, clones handed over as an artifact), *build*
   and *demos* (no secret, no environment, only that site's clones), *publish* (the environment's
   key, no site code: it checks the built folder and runs rclone). A token or key is never in the
   environment of a process that runs site or demo code, so `/proc/<pid>/environ` and a parent's
   environment hold none. Checkouts never persist the job's GitHub token.
3. **Publishing only on success.** The publish job needs the build job; it publishes only a
   folder with `build.json` and `index.html`, a preview only if marked `noindex` three ways, a live
   site never if it is. A failed build publishes nothing: the host keeps the last version. A demo
   folder is published only from the runner's passing builds.
4. **Keyless is the next step, not this one.** Once RustFS runs `1.0.x` (a separate httpeers
   ticket: the upgrade, then the end-to-end checks the research lists as open), the publish jobs
   change one step: an OIDC token exchanged for a session of policy `gh-repo-<id of
   statewalker-sites>`, conditioned on `jwt:sub` (`...:environment:sites-publish` for the live
   prefixes, `...:environment:sites-preview` for `pr-*`: a job with an environment gets
   `repo:ORG/REPO:environment:NAME` as its `sub`), and the two secrets go away. Only the publish jobs
   then get `id-token: write`.

## Prerequisite (open)

Environments with secrets and deployment branch rules, and branch protection, exist for a
**private** repository only on GitHub Pro, Team or Enterprise. statewalker-sites is private and its
organization's plan does not offer them (its rulesets API answers "upgrade to GitHub Pro"). Until
one of these holds, the decision above cannot be configured and the keys must not be given to the
central build (as repository secrets every pull request run would hold the live key):
the organization's plan offers environments and branch protection to private repositories, or the
central build runs from a public repository, or the keys are replaced by a mechanism that does not
need environments (a token-exchange endpoint, or keyless after the RustFS upgrade). The human
chooses (statewalker-root#511).

## Consequences

- No new server code and no RustFS upgrade before the pilot; the blast radius is written down:
  whoever runs a workflow on `main` of statewalker-sites can rewrite the listed sites; whoever
  opens a pull request there can write previews.
- Adding a site is a pull request to `sites.json` plus re-applying the live key's policy (the
  human; the site's `Waiting on human:` checklist says so).
- The keys are long-lived until keyless: rotate by re-running the setup (a new secret key, both
  places at once), and on any suspicion.
- Projects keep one secret, the dispatch token that sends `site-rebuild` to statewalker-sites
  (`repository_dispatch` needs write access to its contents). Write access to contents can also push
  to `main`, whose run holds the live key, so while `main` is unprotected the dispatch token can
  publish every live site: give it to projects only once `main` is protected, or send dispatches
  through a GitHub App limited to them. The daily rebuild covers a project without it.
