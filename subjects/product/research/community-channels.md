# How do Cloudflare, celld and the Astro ecosystem accept community runtimes and integrations?

Research for `statewalker/statewalker-root#200`. Sources read on 2026-12-03. Statements marked
**(inference)** are this note's own reasoning, not a source's claim. The moves that use these
channels are in [monetization-strategy.md §5](monetization-strategy.md#5-partners-competitors-and-their-audiences-as-channels)
[42]; this note gives the entry requirements and audiences behind them and does not repeat the moves.

## Question

Which partner and community channels exist for a community runtime or integration around
Cloudflare Workers, celld, Flue, EmDash, Astro and the VS Code editors, and what do they require?
For each channel: what it is, its entry requirements (eligibility, process, licence, CLA/DCO,
namespace verification, publisher agreement, review) and its audience.

## Short answer

- **celld does not take pull requests.** Patches go by email (`git format-patch`) to Ryan Dahl,
  and sending one assigns its rights to Deno Land Inc. celld is Apache-2.0 and still lives at
  `denoland/celld` [1][2]. Its compatibility bar is written down: an unsupported feature must fail
  at deploy or first use; one that silently does not work is a defect [3].
- **workerd takes pull requests, after an issue.** Non-trivial changes need a "feature proposal"
  issue or a discussion first; non-standard APIs face "an extremely high bar" [5]. The
  workerd–celld merge was announced on 2026-10-09 with no governance or contribution policy yet;
  "more announcements" were promised [4].
- **Cloudflare's business programmes are for companies.** Workers Launchpad (VC network, cohorts)
  last announced a cohort in September 2025 and said cohort #7 applications were open [8][9].
  Cloudflare for Startups gives $10k–$350k in credits to funded, incorporated, for-profit startups
  [10]. The Technology Partner Program has an "Apply" button and no published criteria [11].
- **Cloudflare's open channels are its docs and templates repositories.** Anyone can open a pull
  request; a Cloudflare member reviews and merges [13][14]. Templates have strict `package.json`
  and README rules, and only the Cloudflare team turns on a dashboard listing [12].
- **Flue takes no pull requests.** Ideas go to GitHub Discussions as an RFC-shaped feature
  request; pull requests are closed and converted [16][18]. Flue has two build targets,
  Cloudflare and Node [17][19]. Integrations ship as "blueprints" from a Flue-run registry with
  no documented submission path [21].
- **EmDash has a real plug-in registry.** It is built on AT Protocol: the author publishes from
  an Atmosphere account to their own PDS. The manifest must name a `license` and a security
  contact. Only sandboxed plug-ins qualify, at most 256 KB, with no Node built-ins. A listing
  appears only after approval [27][28][29].
- **Astro's integrations directory is automatic.** Any npm package with the keyword
  `astro-integration`, `astro-component` or `withastro` is picked up weekly; `astro-adapter`
  files it under Adapters [31][32]. Docs guides for third-party services are selective: a stub
  first, for services that are "popular and actively maintained" or approved by the team [33].
- **Open VSX needs an Eclipse account and a signed Publisher Agreement.** Verified namespace
  ownership is a public GitHub issue; every upload is scanned for secrets, typosquatting and
  known-bad files [35][36][37]. It serves Cursor, Windsurf, VSCodium, Kiro, Antigravity and Ona
  [37].
- **The VS Code Marketplace needs a Microsoft-account publisher and Azure DevOps auth.** Global
  PATs were retired on 2026-12-01, so the recommended route is Trusted Publishing from GitHub
  Actions [38]. The verified badge needs a domain at least six months old and an extension listed
  for six months [38]. Packages are malware-scanned and run in a sandbox before they go live [40].

## 1. celld (Deno team, now inside Cloudflare)

**What it is.** A self-hosted daemon that runs a Workers application (Workers, Durable Objects,
KV, Queues, D1, R2, Workflows, Cron, static assets) from the existing `wrangler.json`. It stores
long-term state in an S3, GCS or Azure bucket [1].

**Entry requirements.**
- "Pull requests are disabled." Contributions are a `git format-patch` attachment emailed to
  `ry@deno.com`; the README asks contributors to understand the code and keep patches focused
  [1].
- CLA by act of sending: you certify the right to submit and "assign to Deno Land Inc. all rights
  in the patch that you can assign". Where rights cannot be assigned, you grant a perpetual,
  sublicensable licence "to use, modify, combine, relicense" the patch [1].
- Licence Apache-2.0 [2]. The repository and container image are still under `denoland` [1].
- Compatibility bar: the compatibility page lists only differences from the linked Cloudflare
  APIs, with status Yes / Partial / Experimental / No per service and API. "celld rejects an
  unsupported configuration or API at deployment or first use. An unsupported feature that does
  not cause an error is a defect." [3] Workers AI, Vectorize, Hyperdrive, Browser Rendering and
  Email Workers are "No" [3].
- Merge with workerd: Ryan Dahl and Bert Belder will lead making "workerd self-hosting a
  first-class supported way", "merging code and ideas from celld back into workerd". The
  announcement says nothing about governance, licences or contribution policy [4].

**Audience.** Teams that want Workers apps on their own machines; Cloudflare's runtime team.

**Fit for us (inference).** A conformance corpus cannot land as a pull request. The routes are an
emailed patch, which signs over rights to Deno Land Inc. (fine for test scenarios we are willing
to give away), or a public gap report written against the compatibility page's own "defect" rule.
Wait for the merged project's policy before investing in a large contribution.

## 2. workerd (Cloudflare)

**What it is.** The open-source core of Cloudflare Workers; main-branch changes reach production
"typically within a week or two" [5].

**Entry requirements.**
- Questions go to Discussions. Non-trivial changes need an issue labelled "feature proposal" or a
  discussion before code; Cloudflare may ask for a design doc [5].
- "We set an extremely high bar for new APIs that are not defined by standards." Standards-defined
  APIs are "an easier decision" [5].
- Review rules: KJ style guide, small commits, no fixup commits, tested code, heavy commenting [5].
- Licence Apache-2.0 [6]. CONTRIBUTING mentions no CLA or DCO [5].

**Audience.** Cloudflare's Workers team, and through it every Workers user.

**Fit for us (inference).** Only relevant when CellB finds a workerd behaviour gap worth fixing
upstream; not a listing channel.

## 3. Cloudflare business programmes

**Workers Launchpad.** For startups "Building on Cloudflare's Developer Platform", backed by VC
firms pledging "more than $2 billion towards Workers-based startups" [7]. It started with 26 VC
firms and had taken 145 startups from 23 countries by September 2025. Participants got bootcamp
sessions, Solutions Architecture design help, VC introductions and a Discord community. The
September 2025 post welcomed cohort #6 and said cohort #7 applications were open, with no
deadline given [8]. No later Launchpad post exists on the blog tag [9]. The programme page gives no
eligibility criteria, terms or equity conditions [7]; the main application page
(`cloudflare.com/lp/workers-launchpad`) refused automated access.

**Cloudflare for Startups.** Credits valid one year: $10k (bootstrapped, under $1M raised), $100k
(under $5M, funded by an affiliated partner), $350k ($5M+, affiliated partner, with account
manager and architect office hours). Eligibility: incorporated within 10 years, funded within the
last 12 months up to Series B, a live website, a public LinkedIn/X/GitHub presence, a for-profit
business with a matching business email, first-time applicants only. Review takes up to 48 hours
[10].

**Technology Partner Program.** For companies that build integrations with Cloudflare, grouped by
solution area (Developer Services among them). Partners get co-marketing to "mutual customers and
prospects" and a Tech Partner Directory entry. The page publishes no tiers, criteria, agreement
or fees, only an "Apply" button [11].

**Audience.** Cloudflare's startup, sales and partner teams; VC partners (Launchpad).

**Fit for us (inference).** All three need a company. StateWalker publishes open-source blocks
with no commercial entity, so these channels belong to SandClaw once it is incorporated and, for
credits, funded. Launchpad's 2026 status must be checked by hand before planning on it.

## 4. Cloudflare docs and templates (open repositories)

**cloudflare-docs.** "Anyone, including those who are not part of the Cloudflare organization,
can contribute": issue, quick edit or fork. A Cloudflare member reviews and merges or closes with
reasons; CODEOWNERS sets the reviewers; pull requests labelled `more-information-needed` close
after 14 days without a reply [14]. Content is CC BY 4.0 and code is MIT; the licence grants no
trademark rights [13]. No CLA or DCO is mentioned [13][14]. No published policy covers
third-party framework guides; EmDash has one [42], but how it got there is not documented.

**cloudflare/templates.** Welcomes templates that "demonstrate the full-stack capabilities of the
Workers platform", especially ones combining several bindings. Opening an issue first is
recommended. Requirements: a kebab-case `name` ending in `-template`, a one-line `description`, a
README with getting-started steps and a `dash-content` block, and a lockfile. CI enforces them.
The dashboard listing (`cloudflare.publish`) and its preview images are set only by Cloudflare
staff [12].

**Audience.** Every Workers developer reading developers.cloudflare.com or the dashboard's
template gallery.

**Fit for us (inference).** A template must deploy to Cloudflare, so a "CellB local preview"
template does not fit the gallery. A docs pull request (for example "run this locally in a
browser tab") is possible but reviewed by product owners at their discretion.

## 5. Flue (withastro/flue)

**What it is.** A TypeScript agent-harness framework, Apache-2.0 [15][22]. Applications build
with Vite and "deploy to Node.js or Cloudflare Workers from the same source" [17]. The docs list
two targets, Cloudflare and Node [19]. The Ecosystem pages list 10 deploy guides (AWS, Docker,
Fly.io, Railway, Render, SST and others), 10 sandboxes, 8 databases, 17 channels and 4 tooling
entries [20]. The Cloudflare target lives in `@flue/vite` [17].

**How a new target or integration is proposed.**
- Only two contribution types are accepted: bug reports (issues) and feature requests
  (Discussions). "Pull Requests will be automatically closed and converted into one of those two
  approved contribution types." Exceptions are at the lead maintainer's discretion [16].
- A feature request uses an RFC template: Summary, Background & Motivation, Goals, Example [18].
- The project runs as a "surgical team": a lead maintainer makes the design decisions [16].
- Integrations are "blueprints": Markdown guides that `flue add` fetches at run time from
  `flueframework.com/cli/blueprints/`, of kind `sandbox`, `database`, `channel` or `tooling`. The
  docs do not say who may publish one [21].
- Flue uses Discussions, not `withastro/roadmap` (inference from [16][18]).

**Audience.** Developers building autonomous agents, deploying on Node or Cloudflare.

**Fit for us (inference).** CellB runs Flue's Cloudflare output unchanged, so it does not need to
be a new target. The realistic channel is an RFC Discussion proposing a sandbox or deploy listing
("run a Flue agent in a browser tab"). Whether it is accepted is the maintainer's call.

## 6. EmDash (emdash-cms/emdash)

**What it is.** A full-stack TypeScript CMS built as an Astro integration. It runs on Cloudflare
(D1, R2, Workers) or Node with SQLite, and sandboxes plug-ins in Worker isolates or a `workerd`
child process [23]. Licence MIT, copyright Cloudflare Inc. [25]. A Project Lead (Matt Kane) and
five maintainers govern it in public [26].

**Plug-in registry.**
- The catalogue of sandboxed plug-ins, browsable at plugins.emdashcms.com and installable from
  the admin. The default aggregator is registry.emdashcms.com; a site can pick another [28].
- Identity: an Atmosphere (AT Protocol) account. Releases are written to the author's own PDS;
  the manifest pins the account's DID as `publisher`. The public name is `@handle/slug` [28][29].
- Manifest requirements: `slug`, `publisher`, `license`, an author and a security contact are
  required; `emdash-plugin validate` checks them [29].
- Bundle limits: 256 KB decompressed, 128 KB per file, 20 files; `backend.js` must not import
  Node built-ins; capabilities must be known and `network:request` must match `allowedHosts`.
  Native (non-sandboxed) plug-ins cannot use the registry and go through npm [29].
- Review: "unapproved package metadata remains absent from aggregator responses and the public
  plugin site". A labeler runs checks the docs do not list. Optional build provenance comes
  through a GitHub Actions release service [29]. Installs verify checksum, name, version and
  permissions [28]. The registry is experimental under RFC 0001 [29].
- Removal works by deleting the package profile record; an `unpublish` command is an accepted
  plan [27].

**Docs and deployment listings.** Deployment docs cover Cloudflare and Node.js only [30].
Documentation pull requests may be opened directly, but "drive-by changes" are refused unless
the author uses EmDash, maintains a relevant upstream integration, or has prior maintainer
approval. Features need an accepted feature plan or RFC first, and AI use must be disclosed [24].

**Audience.** WordPress migrants and Astro developers building content sites; plug-in authors.

**Fit for us (inference).** A git-backed content-history plug-in fits the registry only if it is
sandboxed, small and Node-free; webrun-vcs would have to fit the 256 KB bundle or ship as a
native npm plug-in outside the registry. A "run EmDash in your browser" docs page needs a
maintainer's prior approval or a feature plan.

## 7. Astro integrations, themes and docs guides

**Integrations directory.** Automatic. A weekly job searches npm, adds new packages, updates
existing ones and removes deprecated ones; a JSON file holds manual overrides such as icons [31].
Listing keywords: `astro-component`, `astro-integration` or `withastro`. Category keywords
include `astro-adapter` (Adapters), `astro-loader` (Content Loaders), `devtools`/`dev-toolbar`
and `tooling`/`utils`. `name`, `description`, `repository` and `homepage` come from
`package.json`; changes and avatars are requested by issue [32]. No review or licence rule is
stated [31][32].

**Themes catalogue.** Submitted through the Astro Developer Portal after signing in with GitHub;
the catalogue syncs daily [31][34]. Review criteria are not published [34].

**Docs third-party guides (deploy, CMS, backend).** "We have to be selective." Start with an
English-only stub page of links; full-guide pull requests without a stub or approval are refused.
Stubs are for services that are "popular and actively maintained, or has been approved by the
Astro team"; newer services are told to document themselves or open a docs discussion [33].

**Audience.** Astro developers browsing astro.build and docs.astro.build.

**Fit for us (inference).** An npm keyword gets any `@statewalker/*` Astro integration listed at
no cost. A deploy guide for a browser runtime would not meet the "popular" bar today; a docs
discussion is the entry point.

## 8. Open VSX (Eclipse Foundation)

**What it is.** The vendor-neutral extension registry, over 300 million downloads a month, more
than 10,000 extensions from over 6,500 publishers. It is used by Amazon Kiro, Google
Antigravity, Cursor, IBM Bob, VSCodium, Windsurf and Ona (formerly Gitpod) [37].

**Entry requirements.**
- An eclipse.org account with the GitHub username filled in, linked from the open-vsx.org
  profile; sign the Publisher Agreement there (separate from the Eclipse Contributor Agreement)
  [35].
- Package with `vsce`; create the namespace (the `publisher` field) with `ovsx create-namespace`;
  publish with an access token [35].
- Verified ownership: creating a namespace does not make you its owner. Unverified extensions
  carry a warning. Ownership is requested as a public issue labelled `namespace` on
  `EclipseFdn/open-vsx.org`, with a justification. The requester must have logged in and signed
  the agreement. An extension on both registries must come from "the same person or org" [35][36].
- No general licence requirement; open-source extensions can ask for auto-publishing from the
  VS Code Marketplace [35].
- Every upload is checked for secrets, blocklisted file hashes, namespace similarity and
  Marketplace name clashes; suspicious uploads are quarantined for admin review [35][37].

**Audience.** Users of VS Code forks and AI editors that cannot use Microsoft's Marketplace, and
Theia-based tools.

**Fit for us (inference).** Free and quick. Claim the `statewalker` namespace early, because the
claim is a public, manual step.

## 9. VS Code Marketplace (Microsoft)

**Entry requirements.**
- Create a publisher at the Marketplace management page with a Microsoft account; the ID cannot
  change. Authentication runs through Azure DevOps [38].
- Auth: Trusted Publishing (OIDC) from GitHub Actions, or Azure Pipelines with Entra ID, is
  recommended. "On December 1, 2026, global Personal Access Tokens (PATs) in Azure DevOps are
  retired." [38]
- `vsce` refuses SVG icons, non-HTTPS images and user-provided SVGs in README/CHANGELOG; a
  LICENSE file is recommended, not required [38].
- Verified publisher: an extension listed for at least 6 months, a domain registered at least 6
  months that you control (DNS TXT, HTTPS, HEAD returns 200, not a subdomain). Review takes up
  to 5 business days [38].
- Every package is malware-scanned and run in a sandboxed VM before it goes public; since VS
  Code 1.97 users confirm trust in a new third-party publisher [40].
- Terms: offerings are "intended for use only with In-Scope Products and Services" (Microsoft's
  and its affiliates'); publishers are bound by the Publisher Agreement [41].
- Web extensions: a `browser` entry in `package.json`, one bundled file, no Node APIs, files
  through `vscode.workspace.fs`, network through `fetch` with CORS. They run in vscode.dev,
  github.dev, Codespaces and desktop; `vsce` tags them automatically [39].

**Audience.** VS Code desktop and vscode.dev/github.dev users.

**Fit for us (inference).** webrun-vcs as a web extension matches the browser rules, since it is
pure TypeScript with no Node APIs. Its git transport would need CORS-enabled remotes or a proxy.
Start the six-month clock for the verified badge with the first listing.

## Summary

| Channel | Entry requirements | Audience | Cost / effort |
| --- | --- | --- | --- |
| celld patches | Emailed `format-patch`; rights assigned to Deno Land Inc.; Apache-2.0 [1][2] | Self-hosters; Deno/Cloudflare runtime team | Low per patch; no PR review loop |
| workerd | Feature-proposal issue first; high bar for non-standard APIs [5] | Cloudflare Workers team | High (C++/KJ, design docs) |
| Workers Launchpad | Startup building on Workers; criteria unpublished; 2026 status unverified [7][8] | Cloudflare + VC network | Needs a company; cohort cadence |
| Cloudflare for Startups | Incorporated ≤10 y, funded ≤12 mo, for-profit, first time [10] | Cloudflare startup team | Application, 48 h review |
| Tech Partner Program | "Apply"; no published criteria [11] | Cloudflare sales/partners, joint customers | Unknown |
| cloudflare-docs / templates | Open PR, Cloudflare review; template `package.json`/README rules; staff-only listing flag [12][14] | All Workers developers | Medium; discretionary |
| Flue | Issues or RFC Discussions only; PRs auto-closed [16][18] | Agent builders on Node/Cloudflare | Low to propose; acceptance uncertain |
| EmDash plug-in registry | Atmosphere account; manifest `license` + security contact; sandboxed, ≤256 KB, no Node built-ins; approval [29] | EmDash site owners | Medium; experimental registry |
| EmDash docs | Docs PR, but no drive-by; feature plan for features [24] | EmDash users | Medium |
| Astro integrations | npm keyword; weekly sync [32] | Astro developers | Near zero |
| Astro docs guides | Stub first; "popular" or team-approved [33] | Astro developers | Low to try; selective |
| Open VSX | Eclipse account, Publisher Agreement, namespace claim by issue, upload scanning [35][36] | VS Code forks, AI editors | Low |
| VS Code Marketplace | Microsoft publisher, Trusted Publishing/Entra, scanning; verified needs 6 mo + domain [38][40] | VS Code, vscode.dev | Low; badge after 6 months |

## Gaps

- **Workers Launchpad 2026 status and terms.** The programme page (`cloudflare.com/lp/workers-launchpad`)
  returned a bot challenge. The latest evidence is the September 2025 post saying cohort #7 was
  open [8]; whether a cohort ran or is open in 2026, and its eligibility and equity terms, are not
  verified.
- **celld issues and conformance contributions.** GitHub's web and API were not reachable for
  `denoland/celld`, so whether issues and discussions are enabled, and any issue templates, are not
  verified. No celld statement on test-corpus contributions was found.
- **workerd–celld merged governance.** No post after 2026-10-09 on the merged project's licence,
  CLA or contribution route was found [4].
- **workerd CLA.** CONTRIBUTING mentions none; whether a CLA bot runs on pull requests is not
  verified.
- **Cloudflare framework guides and the partner programme.** No policy was found on how a
  third-party framework gets a page under `developers.cloudflare.com/workers/framework-guides/`.
  The Technology Partner Program's criteria and agreement are not public.
- **Flue blueprint registry.** Who maintains it and how a third-party blueprint is submitted are
  not documented [21].
- **EmDash registry approval checks.** The labeler's checks, and any accepted-licence list, are not
  listed in the docs [29]; RFC 0001 was not read.
- **Astro themes portal criteria** were not visible without signing in [34].
- **Open VSX namespace evidence.** The public guidelines do not say what evidence (organization
  membership, domain) proves ownership [36]. Publisher Agreement text was not read.
- **VS Code Marketplace Terms.** Read through a NuGet-hosted copy dated January 2025 [41]; the
  full Publisher Agreement was not read.

## Sources

1. denoland/celld README, https://raw.githubusercontent.com/denoland/celld/main/README.md (repository https://github.com/denoland/celld), accessed 2026-12-03.
2. denoland/celld LICENSE, https://raw.githubusercontent.com/denoland/celld/main/LICENSE, accessed 2026-12-03.
3. celld, "Cloudflare compatibility", https://raw.githubusercontent.com/denoland/celld/main/docs/cloudflare-compat.md, accessed 2026-12-03.
4. Cloudflare blog, "Deno is joining Cloudflare" (2026-10-09), https://blog.cloudflare.com/deno-joins-cloudflare/, accessed 2026-12-03.
5. cloudflare/workerd CONTRIBUTING.md, https://raw.githubusercontent.com/cloudflare/workerd/main/CONTRIBUTING.md, accessed 2026-12-03.
6. cloudflare/workerd LICENSE, https://raw.githubusercontent.com/cloudflare/workerd/main/LICENSE, accessed 2026-12-03.
7. Cloudflare, Workers Launchpad Program, https://www.cloudflare.com/startups/workers-launchpad, accessed 2026-12-03.
8. Cloudflare blog, "A lookback at Workers Launchpad and a warm welcome to cohort #6" (2025-09-22), https://blog.cloudflare.com/workers-launchpad-006/, accessed 2026-12-03.
9. Cloudflare blog, tag "Workers Launchpad", https://blog.cloudflare.com/tag/workers-launchpad/, accessed 2026-12-03.
10. Cloudflare for Startups, https://www.cloudflare.com/forstartups/, accessed 2026-12-03.
11. Cloudflare Technology Partners, https://www.cloudflare.com/partners/technology-partners/, accessed 2026-12-03.
12. cloudflare/templates CONTRIBUTING.md, https://raw.githubusercontent.com/cloudflare/templates/main/CONTRIBUTING.md, accessed 2026-12-03.
13. cloudflare/cloudflare-docs README.md and CONTRIBUTING.md, https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/README.md, accessed 2026-12-03.
14. Cloudflare Style Guide, "Contributions", https://developers.cloudflare.com/style-guide/contributions/, accessed 2026-12-03.
15. withastro/flue README.md, https://raw.githubusercontent.com/withastro/flue/main/README.md, accessed 2026-12-03.
16. withastro/flue CONTRIBUTING.md, https://raw.githubusercontent.com/withastro/flue/main/CONTRIBUTING.md, accessed 2026-12-03.
17. withastro/flue AGENTS.md, https://raw.githubusercontent.com/withastro/flue/main/AGENTS.md, accessed 2026-12-03.
18. withastro/flue feature-request discussion template and issue config, https://raw.githubusercontent.com/withastro/flue/main/.github/DISCUSSION_TEMPLATE/feature-request.yml, accessed 2026-12-03.
19. Flue docs, "Cloudflare target", https://flueframework.com/docs/guide/cloudflare-target/, accessed 2026-12-03.
20. Flue docs, "Ecosystem", https://flueframework.com/docs/ecosystem/, accessed 2026-12-03.
21. Flue docs, "flue add", https://flueframework.com/docs/cli/add/, accessed 2026-12-03.
22. withastro/flue LICENSE, https://raw.githubusercontent.com/withastro/flue/main/LICENSE, accessed 2026-12-03.
23. emdash-cms/emdash README.md, https://raw.githubusercontent.com/emdash-cms/emdash/main/README.md, accessed 2026-12-03.
24. emdash-cms/emdash CONTRIBUTING.md, https://raw.githubusercontent.com/emdash-cms/emdash/main/CONTRIBUTING.md, accessed 2026-12-03.
25. emdash-cms/emdash LICENSE, https://raw.githubusercontent.com/emdash-cms/emdash/main/LICENSE, accessed 2026-12-03.
26. emdash-cms/emdash GOVERNANCE.md, https://raw.githubusercontent.com/emdash-cms/emdash/main/GOVERNANCE.md, accessed 2026-12-03.
27. EmDash proposal, "Unpublish a plugin from the registry", https://raw.githubusercontent.com/emdash-cms/emdash/main/proposals/plugin-unpublish.md, accessed 2026-12-03.
28. EmDash docs, "Plugin Registry", https://docs.emdashcms.com/plugins/registry/, accessed 2026-12-03.
29. EmDash docs, "Bundling & Publishing", https://docs.emdashcms.com/plugins/creating-plugins/publishing/, accessed 2026-12-03.
30. EmDash docs index, https://docs.emdashcms.com/llms.txt, accessed 2026-12-03.
31. withastro/astro.build README.md, https://raw.githubusercontent.com/withastro/astro.build/main/README.md, accessed 2026-12-03.
32. Astro docs, "Publish to NPM" (integrations library), https://docs.astro.build/en/reference/publish-to-npm/, accessed 2026-12-03.
33. Astro Docs contributor guide, "New third-party guide", https://contribute.docs.astro.build/guides/new-third-party-guide/, accessed 2026-12-03.
34. Astro Developer Portal, https://portal.astro.build/, accessed 2026-12-03.
35. Open VSX wiki, "Publishing Extensions", https://github.com/EclipseFdn/open-vsx.org/wiki/Publishing-Extensions, accessed 2026-12-03.
36. Open VSX wiki, "Guidelines on Namespace Requests", https://github.com/EclipseFdn/open-vsx.org/wiki/Guidelines-on-Namespace-Requests, accessed 2026-12-03.
37. Eclipse Foundation newsroom, "Open VSX Registry surpasses 300 million monthly downloads" (2026-03-03), https://newsroom.eclipse.org/node/43620, accessed 2026-12-03.
38. VS Code docs, "Publishing Extensions", https://code.visualstudio.com/api/working-with-extensions/publishing-extension, accessed 2026-12-03.
39. VS Code docs, "Web Extensions", https://code.visualstudio.com/api/extension-guides/web-extensions, accessed 2026-12-03.
40. VS Code docs, "Extension runtime security", https://code.visualstudio.com/docs/configure/extensions/extension-runtime-security, accessed 2026-12-03.
41. Microsoft Visual Studio Marketplace and NuGet.org Terms of Use (January 2025), https://www-1.nuget.org/policies/Terms, accessed 2026-12-03.
42. Internal: `subjects/product/research/monetization-strategy.md` §5 and its Sources (EmDash framework guide at https://developers.cloudflare.com/workers/framework-guides/web-apps/emdash/), read 2026-12-03.
