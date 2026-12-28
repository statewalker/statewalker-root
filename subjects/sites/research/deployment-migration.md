# How can every deployed site and service move to a new environment?

Inventory and strategy for [statewalker-root#1117](https://github.com/statewalker/statewalker-root/issues/1117),
2026-12-28. The human's request: everything reproducible in a new environment, with a new S3
service, from the DNS records to the automatic deployment, with CI/CD that adapts to a new
deployment easily.

**What this is based on.** The repositories, at httpeers `ec72388`, statewalker-ci `8af2af7`,
statewalker-knowledge `d62efaa`, cellb.dev `1ebb86a`, statewalker-platform `62e4132`,
statewalker-fsm `bd872a9`, webrun-vcs `a9d8fae`, sandclaw `062e48a`, statewalker-sites `5699fbe`;
the tickets named below; the vendors' docs; and a read-only look at the live server, the DNS
records, Cloudflare and the GitHub settings on 2026-12-28. What that look could not reach is under
[Still to check](#still-to-check). **(inference)** marks this note's
own reasoning. This repository is public, so no secret, and no server detail that isn't already
public, belongs here.

## Decided by the human (2026-12-28)

- **Automatic backups come first** ([#1120](https://github.com/statewalker/statewalker-root/issues/1120)).
- **Nothing migrates now.** What is wanted is a system ready to move every site and service to
  another place or cloud when needed.
- **Every domain name, and the settings of the statistics and the applications, are easy to
  replace.** An environment under other names is a first-class case, not only a rehearsal. This
  replaces the earlier view of this note, that keeping the names is the case to build for.
- The recommendations of [section 9](#9-decisions-for-the-human) are accepted. Money, and any
  change to the server or the DNS, still need the human's go-ahead each time.

## What exists now (2026-12-28)

Built and tested in CI, **not installed on the live server**. Sections 4 to 7 are the plan these came
from; where they differ, the READMEs linked here are right.

| Piece | Where |
|---|---|
| Every name and public setting in one file; the Caddyfile, settings and GitHub variables come from it | httpeers [`deploy/env`](https://github.com/statewalker/httpeers/tree/main/deploy/env) |
| The DNS records at Gandi and Cloudflare, previewed and applied, mail left alone | the same, `dns.sh` (httpeers#246) |
| A server prepared by one script; the edge, Umami and backup stacks deployed by commit | httpeers [`deploy/server`](https://github.com/statewalker/httpeers/tree/main/deploy/server) |
| The daily encrypted backup | httpeers [`deploy/backup`](https://github.com/statewalker/httpeers/tree/main/deploy/backup) |
| A whole server back from its backup with one command, under other names if wanted | httpeers `deploy/server/restore.sh` (httpeers#246) |
| The sites in any S3 service by settings; the live bucket copied to another service and compared, tested to stable RustFS 1.0.7 | httpeers `deploy/backup`, `restore copy-sites`; steps in its `deploy/README.md` (httpeers#249) |
| A site's limited publishing keys, for another environment's storage and names | [`tools/site-keys.mjs`](../../../tools/site-keys.mjs), `--variables`; RustFS only so far |
| Sites published to another server or to several, under other names, by GitHub variables | statewalker-ci, README "Where sites are published" |

Names inside the pages are replaced when a site is published (`SITES_DOMAINS`), so there is no
separate setting for the preview zone.

## Answer

- **The design is already portable; the operation is not.** Every site is a folder of files in one
  S3 bucket, named after its host. One small server (`httpeers-sites`) serves them all, and
  containers from pinned images do the rest. But the server was put together by hand, following
  runbooks: the compose file, the Caddyfile, Umami, the DNS records, the keys and the deploy
  scripts are all copied or typed by a person. Nothing can rebuild it in one command, and nothing
  has ever tested that it can be rebuilt.
- **Most of the content can be rebuilt from git. Five things cannot:** the relay's key, Umami's
  database, the LLM hub's data, the `.env` files, and the sites that were published by hand.
  The docs describe no off-machine backup for them yet (#509 waits for one). **Backing them up is the first step, migration or
  not.**
- **CI/CD is close.** Eight site workflows go through two shared workflows of
  statewalker-ci, so making those two read their target from GitHub variables moves those sites
  with no change in their projects. The rest carry the address themselves and must switch to the
  shared workflows.
- **The strategy:** describe an environment in one file, generate everything from it (DNS records,
  Caddyfile, keys, Umami websites, GitHub variables), publish to the old and the new environment
  at the same time, check the new one before any DNS change, then switch DNS zone by zone, with the
  old server forwarding late visitors to the new one.

## 1. What is deployed

### Sites (static files in the `sites` bucket)

| Host | Published by | From git? |
|---|---|---|
| `httpeers.com` | httpeers `site.yml` | yes |
| `cellb.dev` | cellb.dev `site.yml` | yes |
| `vcs.statewalker.com` | webrun-vcs `site.yml` | yes |
| `platform.statewalker.com` | statewalker-platform `site.yml` | yes |
| `fsm.statewalker.com` | statewalker-fsm `site.yml` | yes |
| `statewalker.com` (hub, blog, Dots) | statewalker-sites `hub.yml` | yes |
| `peershare.httpeers.net`, `peershare-demo.httpeers.net` | sandclaw `peershare-site.yml`, `peershare-demo-site.yml` | yes |
| `sandbox.cellb.dev` | cellb.dev `sandbox.yml`, with its own rclone step | yes |
| `examples`, `emdash`, `astro`, `containers` `.cellb.dev`, and the four `cellb-*.httpeers.net` redirects | cellb.dev `examples-publish.yml`, started by hand | yes |
| `pr-<n>-<name>.httpeers.net` | `site.yml`, one per open pull request | yes, temporary |
| `p.httpeers.net` (session shell of every `*.p.httpeers.net`) | **by hand**, httpeers `apps/session-shell/scripts/deploy.mjs` | only after a manual build |
| `s.httpeers.net` (PeerShare's session shell, every `*.s.httpeers.net`) | **by hand**, `rclone` (sandclaw `apps/peershare.app/README.md`) | only after a manual build |
| `hub`, `images`, `app`, `proxy`, `photo`, `photo-guest`, `album`, `album-guest` `.httpeers.net` | **by hand**, httpeers `apps/demos/scripts/deploy.mjs` | only after a manual build |
| `llm-chat.httpeers.net` | **by hand**, no script found | only after a manual build |
| `img.httpeers.net`, `test.httpeers.net` and a few more old folders | in the bucket, but no repository read here publishes them; the list is in the project's private notes | **unknown: keep or delete?** (decision 7) |

Redirect-only names, answered by Caddy: `www.httpeers.com`, `httpeers.org`, `www.httpeers.org`,
`www.cellb.dev`, `vcs.statewalker.org`, `cellb.httpeers.net`, and `www`, `blog`, `dots` and
`webrun` `.statewalker.com` (merged in [httpeers#236](https://github.com/statewalker/httpeers/pull/236)).

### Dynamic services (httpeers `deploy/`)

| Service | Where | State that must move | Deployed by |
|---|---|---|---|
| Caddy (TLS, routing) | edge stack | certificates (can be issued again; copying them avoids a gap) | **by hand**; the image is built by CI |
| `sites` | edge stack | none | CI; pinned by commit with rollback once `deploy/server/` is set up |
| `relay` (`relay.httpeers.net`) | edge stack | **its key: the identity every client pins** | CI, as `sites` |
| `rustfs` (`s3.httpeers.net`) | edge stack | the bucket, and its users and policies | **by hand** |
| `stun` (`stun.httpeers.net`) | edge stack | none | **by hand** |
| Umami + PostgreSQL (`stats.statewalker.com`) | own stack | **the database** and `UMAMI_APP_SECRET` | **by hand** |
| LLM appliance: hub, LiteLLM, PostgreSQL, Traefik (no public port) | own stack | **the hub's identity and members, LiteLLM's keys and its salt key** | CI, after a manual install |

The platform's applications have `wrangler.jsonc` files, but no workflow deploys any of them. The
Cloudflare deployments of #984 (one Worker) and #1106 (light container) are measurements that
haven't run yet. When one becomes a real service, it joins the description in §4 as a second kind
of target.

### DNS and certificates

Each zone also carries mail records, which must survive any change of provider.

| Zone | Provider | Records | Certificates |
|---|---|---|---|
| `httpeers.net` | Gandi | `@`, `*`, `*.p`, `*.s` to the server | wildcards over DNS-01, with a Gandi token |
| `cellb.dev` | Gandi | apex, `www`, wildcard | wildcard over DNS-01, with a second Gandi token |
| `httpeers.com`, `httpeers.org` | Gandi | `@`, `www` | HTTP-01 |
| `statewalker.org` | Gandi | `vcs` | HTTP-01 |
| `statewalker.net` | Cloudflare | `@`, `www` and a wildcard, to the old Pages site; mail records. No repository or ticket covers it (decision 7) | Cloudflare's own |
| `statewalker.com` | Cloudflare | `vcs`, `platform`, `stats` to the server (DNS only); since 2026-12-28 also `@`, `www`, `fsm`, `webrun`, `blog`, `dots` (§2); mail records | HTTP-01 on the server |

Two expiry dates can break things silently: the Gandi tokens (certificates stop renewing) and the
Cloudflare token (2027-03-04, [#509](https://github.com/statewalker/statewalker-root/issues/509)).

### GitHub settings that name the environment

| Setting | Where |
|---|---|
| secrets `SITES_S3_ACCESS_KEY_ID`, `SITES_S3_SECRET_ACCESS_KEY` in environments `site-publish` and `site-preview` | each project with a kit site |
| secrets `HTTPEERS_S3_ACCESS_KEY_ID`, `HTTPEERS_S3_SECRET_ACCESS_KEY` (the older form) | cellb.dev, sandclaw |
| secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH`, `DEPLOY_SSH_KEY` or `EDGE_DEPLOY_SSH_KEY`, `LLM_DEPLOY_SSH_KEY` | httpeers |
| variables `DEPLOY_ENABLED`, `EDGE_DEPLOY_FORCED`, `LLM_DEPLOY_ENABLED`, `DEPLOY_KNOWN_HOSTS` | httpeers |
| secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, variable `DEPLOY_ENABLED` | read by statewalker-sites' old deploy workflows, but not set: those workflows deploy nothing, and can go (#577) |

## 2. A first move, made on 2026-12-28

`fsm.statewalker.com` and `statewalker.com` left Cloudflare Pages for the server
([#575](https://github.com/statewalker/statewalker-root/issues/575),
[#576](https://github.com/statewalker/statewalker-root/issues/576)). The session that
made the change reported it done on #1117. **Before**: both were proxied CNAMEs to `*.pages.dev`
projects, `blog` and `dots` had no record, and the new sites were already in the bucket. **After**: `@`, `www`, `fsm`, `webrun`, `blog` and `dots` are DNS-only
A records to the server, and Cloudflare keeps only the zone. The way back is to restore the old
records, so the Pages projects stay until the new sites have been checked. The tickets speak of
*Workers* to retire, but the live sites are three *Pages* projects (`statewalker-site`,
`statewalker-site-fsm`, `statewalker-site-webrun`), and the first also serves `statewalker.net`:
#577 must follow that list.

It is a small rehearsal of this strategy: publish first, route second, DNS last.

## 3. What ties everything to today's environment

| Tie | Where | Fix |
|---|---|---|
| **The S3 endpoint** `s3.httpeers.net` | default of statewalker-ci `site.yml` and `publish-site.yml`; written out in cellb.dev `sandbox.yml`, `examples-publish.yml` and `setup-publish-secrets.sh`, statewalker-sites `_site.yml` and `site.yml`, `tools/site-keys.mjs` here | read from a GitHub variable (§5) |
| **RustFS as the only S3** | `S3_ENDPOINT: http://rustfs:9000` is fixed in the compose file, which also doesn't pass `S3_REGION`; keys are made with RustFS's own admin client | the sites server already accepts any endpoint and region: pass them through, and put key creation behind a provider (§6) |
| **The preview zone** `httpeers.net` | statewalker-ci `site.yml`, `tools/lib/site-keys.mjs` | variable |
| **The server's address and user** | `tools/lib/site-keys.mjs`, cellb.dev `setup-publish-secrets.sh`, httpeers docs | the environment file |
| **Gandi** | the ingress image has only Gandi's DNS module; tokens per zone | build in the modules we may need; or delegate the ACME challenge |
| **Host names in the Caddyfile** | one block per site, edited by hand | generate it |
| **The statistics host** | default in `@statewalker/site-astro` (`standard.ts`), and each site's Umami id in its `site.json` | a setting (#1124); restoring the database keeps the ids |
| **The relay, STUN and session zone** `relay.`, `stun.`, `*.p.httpeers.net` | constants in httpeers' libraries and apps, cellb.dev `sandbox-hub`, sandclaw `build-site.mjs`, `apps/session-shell/src/policy.ts` | settings, with today's names as defaults (#1124) |
| **A build step that installs rclone from the internet** with `curl \| sudo bash` | statewalker-ci's two workflows | pin it, so an old commit still publishes |

**The names must be replaceable** (the human's decision above): each one is written in the
environment file, and everything that uses it is generated from there or built with it. A move
under the same names stays the cheaper of the two, because the page addresses, the statistics, the
relay's address and the S3 endpoint then follow the DNS records.

**What has no automation today:** creating the server, the firewall, the external volumes, copying
the compose file and the Caddyfile, installing `deploy.sh` and its SSH key, starting Umami and
creating its websites, every DNS record, the Gandi tokens, every site key, and publishing the
sites marked "by hand".

## 4. One description per environment

An **environment** is one file of public facts and one set of secrets. Everything else is
generated from it or read from it.

```jsonc
// environments/production.json (illustrative)
{
  "server":  { "address": "…", "user": "…", "path": "…" },
  "storage": { "provider": "rustfs", "endpoint": "https://s3.httpeers.net", "region": "us-east-1", "bucket": "sites" },
  "zones":   { "httpeers.net": "gandi", "cellb.dev": "gandi", "statewalker.com": "cloudflare" },
  "previews": "httpeers.net",
  "sites": [
    { "host": "vcs.statewalker.com", "repo": "statewalker/webrun-vcs", "workflow": "site.yml",
      "redirects": ["vcs.statewalker.org"], "preview": "vcs" }
  ]
}
```

One command, `env.mjs`, with `plan` (print what would change), `apply` and `check`, turns it into:

| Output | How |
|---|---|
| DNS records | [DNSControl](https://github.com/DNSControl/dnscontrol), which supports both Gandi and Cloudflare (and other providers, so a new one is a changed line) and shows a preview before it writes |
| The Caddyfile | generated; validated and reloaded by the forced-command script, as `deploy relay` and `deploy sites` are today |
| The storage, its bucket, and a key per site | `tools/site-keys.mjs`, reading the environment instead of constants |
| Umami's websites | Umami's API, only for a site the restored database doesn't have |
| GitHub variables and secrets of every project | `gh`, as `site-keys.mjs` already does |
| The list of sites to publish again | starts each site's workflow |

This isn't the central build that ADR
[per-project-site-deploys](../adr/2026-12-04-per-project-site-deploys.md) removed: each project
still builds and publishes its own site. The file only lists which hosts exist and who publishes
them, which today is known only to the Caddyfile and to people.

**The server** becomes: a fresh Linux machine, one idempotent `bootstrap.sh` (Docker, firewall,
volumes, the deploy user with its forced-command key), then `deploy edge <commit>`. The LLM
appliance already works this way: its compose files travel inside its image, pinned by commit.
Doing the same for the edge and Umami stacks ends the copying by hand. With one server,
Ansible or Terraform would add a tool without removing a step **(inference)**.

**Where it lives (decision 1):** the generic code and an example environment stay public in
httpeers `deploy/`. The real environment files, with secrets encrypted by
[SOPS](https://github.com/getsops/sops) and an `age` key that only the human holds, go to a
private repository.

## 5. CI/CD that follows the environment

1. **Two shared workflows read their target from variables.** In statewalker-ci's `site.yml` and
   `publish-site.yml`, the defaults of `endpoint`, `bucket` and the preview zone, and new inputs
   for the region and the rclone provider, become `${{ vars.SITES_… || '<today's value>' }}`.
   GitHub allows `vars` in the defaults of a reusable workflow's inputs
   ([contexts reference](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)).
   With no variable set, nothing changes. A new endpoint is then one organization variable and not
   an edit in each project.
2. **Publishing to several environments at once.** A variable, `SITES_TARGETS`, lists the GitHub
   environments to publish to, by default `["site-publish"]`. The publish job runs once per entry
   (`strategy` can read `vars` too), and each environment holds its own endpoint and keys. During a
   migration the list is `["site-publish", "site-publish-next"]`: every merge updates both
   servers, so the copy never falls behind and the way back stays open.
3. **The check after publishing can name a server.** Today it opens `https://<domain>/`, which
   before the DNS change answers from the *old* server. With an address in the environment it uses
   `curl --resolve`, and so really checks the new one. (The first
   runs of #575 and #576 were expected to fail their last check for this reason.)
4. **Move the workflows that don't use the shared ones:** cellb.dev's `sandbox.yml` and
   `examples-publish.yml` to `publish-site.yml`, and the `HTTPEERS_S3_*` secrets to the
   per-environment ones. Remove statewalker-sites' unused central build (`_site.yml`, `site.yml`,
   `sites.yml`, `sites.json`).
5. **Give the hand-published sites a workflow:** the two session shells (`relay.html` last), the
   eight demos and `llm-chat`.
6. **Server deploys** already read their host and keys from secrets. A second GitHub environment
   beside `production` gives the new server the same workflow.

Two limits to test first, in statewalker-ci's self-test:

- A private repository on GitHub's Free plan cannot read organization variables
  ([docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)),
  so the private statewalker-sites may need its own copy, which `env.mjs` can write.
- Variables of a GitHub *environment* exist only once the job has started
  ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/variables)). They can
  be used in steps, but not in input defaults or to build the matrix.

## 6. A new S3 service

The sites server, rclone and the backups only need the S3 protocol. What differs between services
is how a key is limited to one site's folder:

| Service | A key per site | Note |
|---|---|---|
| RustFS (today, `1.0.0-rc.5`) | user + policy, as now | 1.0 is stable since September 2026. Whether a release candidate's data folder can be opened by 1.0 is not documented in what was read, so **copy the objects over S3 instead of moving the volume** |
| AWS S3, MinIO-like servers | the same policy documents | needs a provider for the user commands |
| Services whose keys cover a whole bucket | one bucket per site, or one shared key | the sites server reads one bucket today, so it would need a change. Check the chosen service's current rules first |

So: a small provider interface in `site-keys.mjs` (create the bucket, create a limited key, test
it), with RustFS first and a second one when a service is chosen. Moving the data is
`rclone sync old:sites new:sites --checksum`, repeatable while the old one still serves, followed
by `rclone check`. RustFS 1.0.x also allows **deploys without stored keys**
([keyless-deploys](keyless-deploys.md)): then a new environment needs no site secret in GitHub at
all. It is the best end state, but not a condition for moving.

## 7. The migration, step by step

**Before anything (useful even without a migration)**
1. Back up off the machine, encrypted, daily: the relay's key, Umami's dumps, the LLM appliance's
   data, every `.env`, the bucket and Caddy's certificates. Then **restore the backup once**
   somewhere else: a backup nobody has restored is not known to work.

**Prepare the new environment**

2. Write its environment file. Create the server and run `bootstrap.sh`.
3. Bring up storage, sites, Caddy, STUN and Umami with `deploy edge`. The DNS-01 wildcard
   certificates can be issued before the DNS change; copy the others from the old server, since
   HTTP-01 works only after it.
4. Create the bucket and keys, copy the bucket, restore a first Umami dump.
5. Give each storage an address of its own that no DNS switch moves: `s3-next.httpeers.net` for the
   new one and `s3-old.httpeers.net` for the old one, each an explicit record and a Caddy route on
   its server. Point the old target at `s3-old` first. Otherwise its publishing breaks the moment
   `s3.httpeers.net` moves, and the old server stops being a way back.
6. Add the new target to `SITES_TARGETS` and publish everything once.
7. **Check without DNS:** for every host in the file, compare each page of the old and the new
   server with `--resolve` (status, redirects, headers, content), and check the certificates.
   Nothing proceeds until the difference is empty.

**Switch**

8. A day ahead, lower the TTL of every record to 300 seconds, and give `relay` an explicit record:
   today the zone's wildcard answers for it, so it could not move alone.
9. Move the names that only serve files, in groups, checking each: one project site, then the other
   `statewalker.com` sites **except `stats`**, then `cellb.dev` and `httpeers.com`.
10. Move the services with state one at a time, **each before its own DNS record changes**: stop the
    old one, take the last copy, start and check the new one, make the old Caddy forward that name
    to the new server, then change the record. Visitors whose DNS is still cached reach the right
    place, and nothing is written to the old copy.
    - **Umami (`stats`):** a few minutes without counting. The sites themselves are not affected.
      The restore replaces the whole database, so it must never run after visits have reached the
      new one.
    - **Relay:** the same key must not run on both servers at once, or peers end up on different
      relays and don't find each other **(inference)**. Peers reconnect after the restart.
    - **LLM appliance:** no DNS and no forward, because members reach it over the mesh. Stop, copy,
      start.
11. Last, the rest of `httpeers.net`: its wildcards (demos, sessions, previews), `s3` and STUN. In
    the same step, give `site-preview` the new endpoint and key, and publish the open previews again.

**Finish**

12. After a few days: remove the old target from `SITES_TARGETS`, take a last backup, revoke every
    old key and token, restore the TTLs, remove `s3-old`, then delete the old server.

**The way back**, possible until step 12:
- **Sites:** restore the old DNS records. The files there are current, because CI kept publishing
  to `s3-old`. If `httpeers.net` had moved, give `site-preview` its old endpoint and key again.
- **Umami, the relay and the LLM appliance**, each: stop the new one, copy its state back, remove
  the old Caddy's forward where there is one, start the old one, and only then restore its DNS
  record. If the new server is lost, use its last off-machine backup, so the backups of step 1 must
  run on the new server from its first day.

**Under other domain names** the same steps apply, with three additions: the sites and applications
are built with the environment's names (relay, STUN, session zone, statistics host); the folders
in the bucket, which are host names, are renamed; and the domains in Umami's website list change.

## 8. How we know it works

- **In CI, on every change to `deploy/`:** start the whole environment from the example file with
  Docker Compose and a local certificate authority, publish a small site to it, and check pages,
  redirects, statistics script and a site key that cannot write to another site's folder.
- **`env.mjs check production`, weekly:** compare the live DNS records, Caddyfile, compose file and
  hosts with the committed description, and report expiring tokens. This finds the hand-made
  changes that would be lost in a move.
- **One rehearsal on a temporary server** before the real move, from an empty machine, timed. The
  target: under an hour of a person's attention **(inference, to be measured)**.

## 9. Decisions for the human

All seven recommendations were accepted on 2026-12-28. For the backups (5) the
human chose Cloudflare R2. Still open: who creates the private repository (1).

| # | Question | Recommendation |
|---|---|---|
| 1 | Where do the environment files and secrets live? | The code in public httpeers `deploy/`; the real values in a new private repository, with secrets encrypted by SOPS and `age` |
| 2 | Which S3 service in the new environment? | Self-hosted RustFS, moved up to stable 1.0.x, with the provider interface ready for a managed service |
| 3 | Do the DNS zones move to one provider? | Not now. Describe both in DNSControl first; moving a zone is then a small change |
| 4 | Who applies DNS changes? | CI shows the preview on the pull request; a person applies it |
| 5 | Where do the off-machine backups go? | An S3 bucket at a provider other than the server's. This also closes what #509 waits for |
| 6 | Is a temporary rehearsal server fine (a few days of a small machine)? | Yes |
| 7 | What happens to the old folders no repository publishes, and to `statewalker.net`? | Copy the folders once and don't automate them; redirect `statewalker.net` to `statewalker.com` |

## 10. The work, in order

Filed as sub-issues of [#1117](https://github.com/statewalker/statewalker-root/issues/1117), which
shows their state and what blocks what.

| # | Work | Ticket |
|---|---|---|
| A | Off-machine backups of the state, and one tested restore | #1120 |
| B | statewalker-ci: target from variables, several targets, `--resolve` check, pinned rclone | #1121 |
| C | Every publishing workflow on the shared ones; workflows for the hand-published sites | #1122 |
| D | The environment file and `env.mjs`: Caddyfile, keys, GitHub variables | #1123 |
| J | No domain name of ours built into an application or a library | #1124 |
| E | DNS as code, imported from the live zones with no change | #1125 |
| F | `bootstrap.sh`, and the edge and Umami stacks deployed by commit | #1126 |
| K | Every version of the sites, and our repositories, as git bundles ([git-archives-in-s3](git-archives-in-s3.md)) | #1131 |
| G | S3 provider interface; RustFS 1.0.x; region and endpoint passed through | #1127 |
| H | The CI test of a whole environment, under other names, and the weekly drift check | #1128 |
| I | Rehearsal on a temporary server, then the runbook corrected from it. Not now | #1129 |

## Still to check

- The five zones at Gandi, record by record, mail included, before DNS is described as code. Only
  public lookups were made.
- What the server's provider and its own scheduled jobs already back up.
- Whether the live Caddyfile equals httpeers `main` again, now that httpeers#236 went live with the
  DNS change of §2.
- The organization's GitHub plan (§5's first limit).
