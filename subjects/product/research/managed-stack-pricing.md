# How do comparable offers price managed services and on-premise editions?

Research for [statewalker-root#459](https://github.com/statewalker/statewalker-root/issues/459),
feeding the pricing decision in [#196](https://github.com/statewalker/statewalker-root/issues/196)
on the map [Monetization](https://github.com/statewalker/statewalker-root/issues/193). Context:
[ADR blocks-sandclaw-and-managed-services](../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md)
(SandClaw sells managed S3, git, relays, AI access, OpenTelemetry dashboards and identity, and
on-premise packages of the same). Billing providers are out of scope (#199).

## Question

> "Collect how comparable offers price and package managed services and on-premise editions:
> Supabase, Coolify, Gitea Cloud / GitLab, Grafana Cloud, Tailscale, Zitadel / Auth0, Hugging
> Face, RustFS / MinIO commercial, and others worth naming. Facts: what is free, units (seat,
> instance, usage), price points, on-premise licence and support terms, and how each converts
> open-source users."

**Method, 2026-12-03.** Every figure comes from the vendor's own pricing page, plan comparison,
licence file, docs or announcement post, all accessed 2026-12-03 (numbered under **Sources**).
Prices are USD and monthly unless stated. Several pages are partly JavaScript-rendered or say
"contact sales"; where no price is published this note says so. Figures from third parties are
marked **(third-party)**. Statements marked **(inference)** are this note's own reasoning.
Pricing pages change often; re-check before quoting a number externally.

---

## 1. Headline

- **The free self-hosted edition is almost always the full product or close to it; money comes
  from running it for you and from enterprise controls.** Coolify, Supabase, Gitea, Grafana OSS,
  Keycloak, Zitadel, SigNoz CE and Headscale are free to self-host; only GitLab (EE source under a
  proprietary licence) and MinIO (community edition abandoned) gate the core self-hosted product.
  Gitea, Grafana and NetBird keep SSO, audit and permissions in paid self-hosted enterprise
  editions (open core).
- **Units follow the cost driver of the service.** Seats for collaboration tools (GitLab $29,
  Gitea Enterprise $9.5, Tailscale $8/$18, NetBird €6/€12, Hugging Face Team $20); active users
  for identity (Auth0 MAU, Zitadel DAU); data volume for storage and observability (R2
  $0.015/GB-month, Grafana $6.50 per 1k series and per-GB logs, SigNoz $0.30/GB); servers for
  Coolify ($3 each); hours of hardware for AI (HF endpoints $0.03–$5+/h); a fee on top of
  pass-through tokens for model routing (OpenRouter 5.5%).
- **Entry paid tiers cluster at $5–$49/month for self-serve,** with a usage allowance built in
  (Coolify $5, HF PRO $9, Grafana Pro $19 incl. free-tier quotas, Supabase Pro $25 incl. $10
  compute, Auth0 Essentials $35, SigNoz $49 incl. $49 usage). Team/business tiers jump to
  $100–$800/month (Zitadel Pro $100, Supabase Team $599, Auth0 Professional B2B $800); enterprise is "contact sales" with
  published floors where given (Grafana $25k/yr, SigNoz $4k/month).
- **The universal enterprise gate is SSO/SAML + audit logs + SCIM + compliance + support SLA.**
  Gitea, GitLab, Grafana, Supabase, Tailscale, NetBird, HF, Auth0 and SigNoz all reserve some of
  these for paid tiers. Security/compliance features are the GitLab Ultimate wedge.
- **On-premise is sold as an annual, sales-led licence plus support,** priced per seat (GitLab,
  Gitea) or per capacity (MinIO AIStor, per usable TiB) or by quote (Grafana Enterprise, Zitadel,
  SigNoz, Auth0 Private Cloud, Red Hat build of Keycloak). Support tiers are defined by response
  time (MinIO <5 days vs <4 hours; Gitea priority/emergency phone).
- **Licence moves since 2021 go toward copyleft, not away from open source**: Grafana, Loki, Tempo
  to AGPLv3 (2021), Zitadel to AGPLv3 with a commercial licence (2025), Forgejo to GPLv3+ (2024).
  The counter-examples are telling: Hugging Face's TGI went to a no-managed-service licence and
  reverted to Apache 2.0 within a year; MinIO went AGPL then stripped and archived the community
  edition (2025–2026), and RustFS markets itself as the Apache 2.0 replacement.
- **Generous free tiers bound by "hobby" limits convert individuals:** Supabase pauses idle free
  projects after a week; Tailscale's free plan is non-commercial; GitLab Free caps at 5 users per
  private group; Grafana Free caps retention at 14 days; Auth0 and Zitadel cap active users.

---

## 2. Summary table

| Vendor | Open-source licence | Free tier (hosted) | Paid unit | Entry paid price | On-prem / enterprise terms |
|---|---|---|---|---|---|
| Supabase | Apache 2.0 [2] | 2 projects, 50k MAU, 500 MB DB, paused after 1 week idle [1] | org plan + usage (MAU, GB, compute) | Pro $25/mo [1] | Self-host free, community support only [3]; Enterprise custom |
| Coolify | Apache 2.0 [5] | self-host "free forever", all features [4] | connected server | Cloud $5/mo incl. 2 servers, +$3/server [4] | no enterprise edition; Cloud = hosted control plane |
| Gitea | MIT [6] | self-host free; Cloud 30-day trial [7] | user/month | Enterprise $9.5/user/mo (list $19 struck), 1-yr commit [6] | Enterprise: SAML SSO, audit logs, SLA support [6] |
| GitLab | MIT (CE) + proprietary `ee/` [9][10] | 5 users/private group, 400 CI min, 10 GiB/project [8] | user/month, annual | Premium $29/user/mo annual [8] | Self-Managed same tiers; EE production use needs subscription [10] |
| Grafana | AGPLv3 (Grafana, Loki, Tempo) [12][13] | 10k series, 50 GB logs/traces/profiles, 3 users, 14 days [11] | platform fee + series, GB, active user | Pro $19/mo + usage [11] | Enterprise from $25k/yr commit [11]; self-managed Enterprise via sales [14] |
| Tailscale | BSD-3 clients; closed coordination server [16][17] | Personal: 6 users, non-commercial [15] | seat (user/month) | Standard $8/user/mo [15] | Enterprise custom, MSA, invoice [15]; Headscale independent [18] |
| Zitadel | AGPLv3 since v3 (2025) [20][21] | 100 DAU, all security features [19] | daily active users | Pro $100/mo, 25k DAU [19] | Enterprise: cloud or self-hosted, commercial licence, custom SLA [19][20] |
| Auth0 | proprietary | 25,000 MAU [22] | MAU tier | Essentials B2C $35/mo, B2B $150/mo (500 MAU) [22] | Private Cloud (single-tenant, Okta-run) on Enterprise [23][24]; no self-host |
| Hugging Face | libraries Apache 2.0; TGI Apache 2.0 again [26] | Hub, CPU Spaces, ZeroGPU [25] | user/month; hardware/hour; TB/month | PRO $9/mo; Team $20/user/mo [25] | Enterprise: "custom" on the enterprise page, "$500 /month per user" on the pricing page (contradictory) [25] |
| MinIO | AGPLv3, repo archived [29] | AIStor Free: single node, no redistribution [28] | usable TiB, term licence | not published [28] | Enterprise Lite (<400 TiB) / Enterprise, 24/7, <4 h SLA [28] |
| RustFS | Apache 2.0 [31] | all (self-host) | — | no commercial offer published [31] | none published |

Others (section 4): Cloudflare R2, Forgejo/Codeberg, Keycloak, NetBird, SigNoz, OpenRouter.

---

## 3. Vendors

### Supabase (managed Postgres backend)

- **Free:** $0; 50,000 MAU, 500 MB database, 5 GB egress, 1 GB file storage; max 2 active
  projects, paused after 1 week of inactivity; community support; 1-day logs [1].
- **Units:** per organisation plan plus usage. Overage: $0.00325/MAU, $0.125/GB disk, $0.09/GB
  egress, $0.0213/GB storage; extra projects from $10/month; compute billed per instance with a
  $10/month credit covering one Micro instance [1].
- **Price points:** Pro from $25/month (100k MAU, 8 GB DB, 250 GB egress, 100 GB storage, email
  support, 7-day backups); Team from $599/month (SOC 2/ISO 27001, 28-day audit logs, priority
  support with SLAs, HIPAA add-on); Enterprise custom (24/7, uptime SLAs, TAM) [1]. SAML SSO is an
  add-on: 50 MAU included, then $0.015/MAU [1].
- **On-prem:** Apache 2.0 [2]; self-hosted via Docker or CLI, "community-supported", no paid
  self-host support tier described; missing in self-host: branching, managed backups/PITR,
  analytics and vector buckets, ETL, Management API, multiple projects [3].
- **Conversion:** idle-pause and 2-project cap push active hobby projects to Pro; compliance
  (SOC 2, HIPAA), SSO and longer audit/log retention push companies to Team. Self-host lacks the
  operational features (backups, PITR, branching), so hosted is the convenience upgrade.

### Coolify (self-hostable PaaS)

- **Free:** self-hosted is "free forever", all features, community Discord support [4];
  "Nothing is locked behind a paywall" [5].
- **Units:** connected servers. Cloud $5/month includes 2 servers, each extra $3/month; customer
  brings its own servers, Coolify runs the control plane; annual billing 20% off [4].
- **On-prem:** Apache 2.0 [5]; no enterprise edition or paid support tier published [4].
- **Conversion:** pure hosted convenience (no ops for the control plane, tested updates, limited
  email support) plus sponsorship (GitHub Sponsors tiers) [4][5]. No feature gating at all.

### Gitea (git forge) and Gitea Cloud

- **Free:** self-hosted Gitea, MIT, unlimited users and repositories, Actions CI, packages;
  community support [6].
- **Units:** user/month. Enterprise shows **$9.5/user/month with $19 struck through**, "1-year
  commitment required with online payment"; add/remove users any time; 30-day trial; non-profit
  and small-company discounts [6].
- **Gitea Cloud:** single-tenant managed instance in a chosen region, 30-day trial, "flexible
  pricing plans" — **no Cloud price is published** on the product or pricing page [6][7]. A
  third-party estimate ($3/user/month) exists but is unverified and conflicts; not used.
- **On-prem / support:** Enterprise adds SAML SSO, audit logs, Kubernetes autoscaling runners;
  support: priority email/online with SLA, priority security notifications, install/upgrade
  assistance, emergency phone/remote [6].
- **Conversion:** classic open core with a thin enterprise layer (SSO, audit) plus support; the
  OSS core is complete enough that support and compliance are the reason to pay.

### GitLab (DevSecOps platform)

- **Free:** GitLab.com: 5 users per top-level private group, 400 compute minutes/month,
  10 GiB/project; Self-Managed Free with own storage and runners [8].
- **Units:** user/month, billed annually; add-ons: compute minutes $10 per 1,000 (one-time),
  storage $5/month per 10 GiB (annual), Enterprise Agile Planning $15/user/month; AI via GitLab
  Credits at $1/credit list (Premium gets 8, Ultimate 16 promotional credits/user/month) [8].
- **Price points:** Premium $29/user/month (10,000 compute minutes); Ultimate custom (50,000
  minutes, security testing, vulnerability management, compliance); Dedicated (single-tenant,
  managed, data residency, BYOK) custom [8].
- **On-prem licence:** repository is MIT except `ee/` [9]; the EE licence allows development and
  testing without a subscription, but production use requires "a valid GitLab Enterprise Edition
  subscription for the correct number of user seats"; redistribution forbidden [10]. Same tier
  prices for SaaS and Self-Managed [8].
- **Conversion:** seat cap on free private groups; feature gating by buyer (team planning and
  advanced CI in Premium; security, compliance and governance in Ultimate) [8]; Dedicated for
  regulated buyers who want managed but isolated.

### Grafana Cloud (observability, LGTM stack)

- **Free:** 10k active metric series, 50 GB each of logs, traces and profiles per month, 14-day
  retention, 3 active visualisation users, community support [11].
- **Units:** Pro = $19/month platform fee + usage: metrics from $6.50 per 1k series; logs, traces,
  profiles from $0.05/GB processing + $0.40/GB write + $0.10/GB retained; visualisation users
  from $8/active user, Enterprise plugins from $55/user, IRM and Assistant from $20/active user;
  Pro includes the free-tier quotas, 13-month metrics / 30-day logs retention, 8x5 email support;
  automatic volume discounts [11].
- **Enterprise:** "Starts at $25,000/year spend commit"; metrics down to $3 per 1k series;
  custom retention; Public, Federal or Bring-Your-Own-Cloud deployment [11].
- **On-prem licence:** Grafana, Loki, Tempo relicensed Apache 2.0 → AGPLv3 on 2021-04-20/21;
  plugins, agents and some libraries stay Apache [12][13]. Grafana Enterprise (self-managed) adds
  data source permissions, reporting, SAML, auditing and 24x7 support; licence via sales, no
  price published [14].
- **Conversion:** a free tier large enough for real small workloads, then pay-as-you-grow usage
  with a small platform fee; enterprise auth/permissions/reporting plugins and support for
  self-managed shops; AGPL keeps clouds from reselling the stack without sharing changes [12].

### Tailscale (mesh VPN) and Headscale

- **Free:** Personal, $0, up to 6 users, unlimited user devices, **non-commercial use only** [15].
- **Units:** seats (a user takes a seat on first login or device authentication); tagged
  resources: 50 free then $1/month each; ephemeral nodes metered in minutes [15].
- **Price points:** Standard $8/user/month (SCIM, MDM, posture, user roles); Premium
  $18/user/month (JIT access, SSH, flow logs, log streaming, regional routing); Enterprise custom
  (MSA, invoice, solutions engineer) [15]. Annual prices not shown.
- **Open source:** the client daemon and CLI are BSD-3-Clause; GUIs on closed platforms and the
  **coordination server are closed source**; DERP relay code is open [16][17].
- **Headscale:** independent BSD-3 reimplementation of the coordination server for a single
  tailnet, aimed at self-hosters; one maintainer is a Tailscale employee; Tailscale says it does
  not set its direction and does not support it [16][18].
- **Conversion:** bottom-up — free for personal use, the non-commercial clause plus team features
  (SCIM, posture, logs) convert workplaces; the closed control plane is the hosted value, and
  tolerating Headscale keeps self-hosters inside the client ecosystem (inference).

### Zitadel (identity, OIDC/SAML)

- **Free:** $0, 100 daily active users, unlimited users and organisations, 3 identity providers,
  all security features, EU/US/CH/AU data residency [19].
- **Units:** daily active users (not MAU) [19]. No overage price published.
- **Price points:** Pro $100/month with 25,000 DAU, custom domain, 1-hour response SLO, uptime
  guarantee; Enterprise custom (cloud or self-hosted, commercial licence, TAM, 99.99% uptime) [19].
- **On-prem licence:** changed Apache 2.0 → **AGPLv3** with v3.0 (announced 2025-03-13, effective
  2025-03-31) for core, console and login; APIs, SDKs, Helm chart, Terraform stay Apache 2.0;
  older versions keep Apache; a commercial licence is offered for those who cannot use AGPL [20].
  The repository is AGPL-3.0 with directory exceptions and offers paid self-hosted support [21].
- **Conversion:** hosted free tier for prototypes; AGPL + commercial licence ("dual licence") for
  companies embedding or reselling; support and SLAs for self-hosters [19][20][21].

### Auth0 (identity, proprietary, Okta)

- **Free:** up to 25,000 MAU; 1 enterprise connection, 5 organisations, 1 custom domain [22].
- **Units:** MAU tiers, paid plans start at 500 MAU; yearly = 11 × monthly [22].
- **Price points (500 MAU):** Essentials B2C $35/month, B2B $150/month; Professional B2C $240,
  B2B $800/month; Enterprise "contact us". B2B Essentials includes 3 SSO connections, $100/month
  each beyond; Enterprise MFA a $100/month add-on on B2B Essentials [22].
- **On-prem:** no self-hosted edition. Private Cloud is a dedicated, Okta-operated single-tenant
  instance on AWS or Azure, sold as an Enterprise add-on; customers get no root access [23][24]
  (from the vendor's docs and terms found via search; the private-cloud marketing page returned
  404).
- **Conversion:** large free MAU allowance, then price jumps tied to B2B features (enterprise SSO
  connections, organisations, MFA); no OSS path.

### Hugging Face (model hub, compute)

- **Free:** Hub hosting, CPU Basic Spaces (2 vCPU, 16 GB), ZeroGPU quota [25].
- **Units:** user/month for accounts; hardware/hour for Spaces and Inference Endpoints;
  TB/month for storage; credits for Inference Providers [25].
- **Price points:** PRO $9/month (more storage, $2 inference credits, 8× ZeroGPU); Team
  $20/user/month (SSO SAML/OIDC, storage regions, audit logs, resource groups); Enterprise
  rendered as **"$500 /month per user"** on the pricing page [25] while the enterprise page says
  "Custom pricing", invoice, annual commitment (huggingface.co/enterprise, accessed 2026-12-03) —
  contradictory, treat as sales-led.
- **Compute:** Inference Endpoints from $0.03/h (1 vCPU CPU), T4 $0.50/h, L4 $0.80/h, L40S
  $1.80/h, A100 80 GB $2.50/h, H200 $5.00/h; Spaces T4 small $0.40/h, A10G small $1.00/h, A100
  large $2.50/h. Storage $12 public / $18 private per TB/month, down to $8/$12 above 500 TB [25].
- **Licence move:** TGI moved to HFOIL 1.0 (forbidding paid hosted services) at v1.0 in 2023, and
  reverted to Apache 2.0 in v2.0.0 (April 2024) [26][27].
- **Conversion:** individuals pay for quota and priority (PRO); organisations pay for SSO, audit,
  regions (Team/Enterprise); everyone pays per hour for compute. The open libraries are the
  funnel.

### MinIO (S3 object storage) — AIStor

- **Free:** AIStor Free: full feature set, **single node only**, "Redistribution is prohibited",
  community Slack [28].
- **Units:** usable (not raw) capacity, term-based licence; volume discounts [28].
- **Price points:** **not published**; Enterprise Lite (<400 TiB) and Enterprise by quote; 60-day
  trials [28].
- **Support:** Enterprise Lite: SUBNET subscription, optional direct-to-engineer with "<5 day SLA";
  Enterprise: 24/7/365 direct-to-engineer, "<4 hour SLA", panic button [28].
- **Community edition:** AGPLv3; README: "no longer maintained", source only, no pre-compiled
  binaries; repository archived 2026-04-25 [29]. Earlier steps (third-party dates): admin
  console features and LDAP/OIDC login removed from the community UI in May 2025 [30];
  binaries/images stopped October 2025 and "maintenance mode" December 2025 (secondary sources
  only, not confirmed on a vendor page).
- **Conversion:** progressive removal of the free path (UI, binaries, maintenance) forcing users
  to AIStor or elsewhere; capacity-based enterprise pricing.

### RustFS (S3 object storage)

- **Licence:** Apache 2.0, contrasted explicitly with AGPL in the README [31].
- **Commercial:** none published; business contact email; community support via GitHub and
  Discord [31].
- **Status:** releases around 1.0.x; features marked "Available" or "Preview" (e.g. S3 Tables,
  MinIO on-disk compatibility in Preview) [31]. No overall GA statement.
- **Conversion:** none yet; positioned to absorb MinIO community users (inference).

---

## 4. Others worth naming

| Offer | Relevance to SandClaw | Licence | Free | Paid unit and price | On-prem / gating |
|---|---|---|---|---|---|
| **Cloudflare R2** | price floor for managed S3 | proprietary | 10 GB-month, 1M Class A, 10M Class B ops/month; egress free [32] | $0.015/GB-month standard, $0.01 IA; Class A $4.50/M, Class B $0.36/M [32] | none |
| **Forgejo / Codeberg** | Gitea fork; non-profit git hosting | GPLv3+ since v9.0 (2024-08-22), MIT before [33] | Codeberg: free for FOSS projects, "We don't charge users money" [34] | donations, e.V. membership [34] | no commercial edition |
| **Keycloak / Red Hat build** | OSS identity alternative | Apache 2.0 [36]; CNCF incubating [35] | all (self-host) | Red Hat build: support via Red Hat subscription; packaging not stated on the product page [37] | production and development support for supported configs [37] |
| **NetBird** | Tailscale-like relay/mesh, open control plane | (not checked) | 5 users, 100 machines [38] | Team €6/user/mo, Business €12/user/mo; extra machines €0.50; billed only for active users/machines [38] | self-hosted under a Self-Hosted EULA, no price shown [38] |
| **SigNoz** | OTel-native dashboards | (not checked) | Community Edition self-hosted, free [39] | Teams from $49/mo incl. $49 usage; logs/traces $0.30/GB (15 d), metrics $0.10/M samples; no per-user or per-host fee [39] | Enterprise cloud from $4,000/mo; self-hosted enterprise support; SAML/OIDC SSO and RBAC gated to Teams+ [39] |
| **OpenRouter** | margin model for AI access | proprietary | 25+ free models, 50 req/day [40] | provider list price passed through, 5.5% fee on credit purchases (8% Business); BYOK free to $25k/mo then 5% [40] | Enterprise contract, discounted fees [40] |

---

## 5. Patterns

**Packaging**
- Three-or-four-tier ladder everywhere: Free → self-serve (card) → team/business (compliance,
  SSO) → Enterprise (contract, SLA, private or self-hosted deployment).
- Managed "dedicated/single-tenant" is a separate enterprise SKU: GitLab Dedicated, Auth0 Private
  Cloud, Gitea Cloud's per-customer instance, Grafana BYOC [7][8][11][23].
- Self-hosted support is the on-prem product: Gitea, GitLab, Grafana, MinIO, Zitadel, SigNoz,
  Red Hat Keycloak sell licence + response-time SLA, mostly annual and sales-led.

**Units**
- Seats where value scales with people (forge, mesh VPN, hub accounts): $6–$29/user/month.
- Active users where it scales with end users (identity): free up to 100 DAU (Zitadel) or 25k MAU
  (Auth0, Supabase 50k).
- Volume where it scales with data (storage, telemetry): per GB, per series, per million ops,
  with a small platform fee or minimum (Grafana $19, SigNoz $49).
- Instances/servers or hours where it scales with machines (Coolify, HF endpoints).
- Pass-through + percentage for resold third-party capacity (OpenRouter; GitLab credits).

**Gating**
- SSO/SAML, SCIM, audit logs, RBAC, compliance attestations (SOC 2, HIPAA, BAA), retention length
  and support SLA are the recurring paid features; core functionality is free.
- Hobby limits on free hosted tiers: inactivity pause (Supabase), non-commercial (Tailscale),
  user caps (GitLab 5, Tailscale 6, NetBird 5, Grafana 3), short retention (14 days, 1 day logs).

**Licence moves**
- Toward copyleft to stop cloud resale while staying OSI-approved: Grafana/Loki/Tempo AGPL (2021),
  Zitadel AGPL + commercial licence (2025), Forgejo GPLv3+ (2024, for contributor reasons)
  [12][20][33].
- Restrictive moves cost trust: TGI's no-hosting licence reverted within a year [26][27]; MinIO's
  community edition was hollowed out and archived, and an Apache 2.0 competitor (RustFS) positions
  against it [29][31].
- Permissive projects monetise by hosting alone (Coolify, Supabase, Gitea's core): Apache/MIT
  gives no protection against resellers, and none of them gates the self-hosted product much.

---

## 6. What this suggests for SandClaw (inference)

Facts for #196 to weigh, not decisions.

- **SandClaw is mostly a reseller-operator of other projects' software** (RustFS, Gitea/GitLab,
  Grafana/SigNoz-class OTel, Zitadel/Keycloak). Its margin must come from operation and
  pre-configuration, as Coolify's and Supabase's hosted tiers do, because the software is free
  to everyone else too.
- **Upstream licences constrain each service.** Gitea (MIT), RustFS (Apache), Keycloak (Apache)
  and Headscale (BSD) can be run and modified as a service freely. Grafana/Loki/Tempo and Zitadel
  are AGPLv3: running modified versions as a service obliges publishing the changes; Zitadel also
  sells a commercial licence. GitLab EE in production needs a GitLab subscription per seat;
  GitLab CE is MIT. MinIO is effectively closed for new deployments; AIStor Free forbids
  redistribution, which rules it out for on-prem packages.
- **Price anchors per service** (entry self-serve): S3 ~$0.015/GB-month with free egress (R2 floor,
  which SandClaw does not want to compete with on hosting per the ADR); git $9.5–$29/user/month or
  a flat per-instance price (Gitea Cloud's is unpublished); mesh/relay $6–$18/user/month with a
  5–6 user free tier; OTel $19–$49/month platform fee plus per-GB usage; identity free to 100 DAU
  or 25k MAU, then $35–$100/month; AI access as pass-through tokens plus ~5–8%.
- **The two-layer structure resembles Tailscale's and Coolify's**: free, open client (SandClaw
  apps in the browser, near-zero cost to serve) and a paid managed server side. A free hosted tier
  sized for hobby use, with a commercial-use or team-size trigger, is the common conversion lever.
- **On-premise packages, as sold by others, are annual subscriptions of support + enterprise
  features**, priced per seat or per capacity and quoted by sales. With mostly permissive or
  AGPL upstreams, SandClaw's on-prem value would be its configuration, integration and support
  rather than gated code.
- **Bundling is rare among the comparables** (each sells one service); a bundle of storage + git
  + identity + telemetry for one app would be a differentiator but has no direct price
  comparable here.

---

## Sources

All accessed 2026-12-03.

1. Supabase, Pricing — https://supabase.com/pricing
2. Supabase repository (LICENSE: Apache-2.0) — https://github.com/supabase/supabase
3. Supabase docs, Self-Hosting — https://supabase.com/docs/guides/self-hosting
4. Coolify, Pricing — https://coolify.io/pricing/
5. Coolify repository (Apache-2.0, README) — https://github.com/coollabsio/coolify
6. Gitea, Pricing — https://about.gitea.com/pricing/
7. Gitea, Gitea Cloud — https://about.gitea.com/products/cloud/
8. GitLab, Pricing — https://about.gitlab.com/pricing/
9. GitLab repository LICENSE — https://gitlab.com/gitlab-org/gitlab/-/raw/master/LICENSE
10. GitLab Enterprise Edition licence — https://gitlab.com/gitlab-org/gitlab/-/raw/master/ee/LICENSE
11. Grafana Labs, Pricing — https://grafana.com/pricing/
12. Grafana Labs blog, "Grafana, Loki, and Tempo will be relicensed to AGPLv3" (2021-04) — https://grafana.com/blog/2021/04/20/grafana-loki-tempo-relicensing-to-agplv3/
13. Grafana repository (AGPL-3.0-only) — https://github.com/grafana/grafana
14. Grafana docs, Grafana Enterprise — https://grafana.com/docs/grafana/latest/introduction/grafana-enterprise/
15. Tailscale, Pricing — https://tailscale.com/pricing
16. Tailscale, Open source — https://tailscale.com/opensource
17. Tailscale repository (BSD-3-Clause) — https://github.com/tailscale/tailscale
18. Headscale repository — https://github.com/juanfont/headscale
19. Zitadel, Pricing — https://zitadel.com/pricing
20. Zitadel blog, Apache 2.0 to AGPL 3.0 (2025-03-13) — https://zitadel.com/blog/apache-to-agpl
21. Zitadel repository (AGPL-3.0, LICENSING.md) — https://github.com/zitadel/zitadel
22. Auth0, Pricing — https://auth0.com/pricing
23. Auth0 docs, Private Cloud on AWS (via search result) — https://auth0.com/docs/private-saas-deployment
24. Okta, Auth0 Platform Private Cloud Terms (2024-06, via search result) — https://www.okta.com/content/dam/okta---digital/en_us/legal/auth0-platform-private-cloud-terms-2024-06.pdf
25. Hugging Face, Pricing — https://huggingface.co/pricing (and Enterprise Hub — https://huggingface.co/enterprise)
26. huggingface/text-generation-inference, "Revert license to Apache 2.0 (#1714)" — https://github.com/huggingface/text-generation-inference/commit/ff42d33e9944832a19171967d2edd6c292bdb2d6
27. huggingface/text-generation-inference, issue #726 "v1.0+ new license: HFOIL 1.0" — https://github.com/huggingface/text-generation-inference/issues/726
28. MinIO, AIStor Pricing — https://www.min.io/pricing
29. MinIO repository (README, archived 2026-04-25) — https://github.com/minio/minio
30. Blocks & Files (third-party), "MinIO removes management features from basic community edition" (2025-06-19) — https://blocksandfiles.com/2025/06/19/minio-removes-management-features-from-basic-community-edition-object-storage-code/
31. RustFS repository (Apache-2.0, README) — https://github.com/rustfs/rustfs
32. Cloudflare docs, R2 pricing — https://developers.cloudflare.com/r2/pricing/
33. Forgejo, "Forgejo v9.0 will be GPL" (2024-08-22) — https://forgejo.org/2024-08-gpl/
34. Codeberg — https://codeberg.org/
35. Keycloak — https://www.keycloak.org/
36. Keycloak repository (Apache-2.0) — https://github.com/keycloak/keycloak
37. Red Hat, Red Hat build of Keycloak — https://access.redhat.com/products/red-hat-build-keycloak/
38. NetBird, Pricing — https://netbird.io/pricing
39. SigNoz, Pricing — https://signoz.io/pricing/
40. OpenRouter, Pricing — https://openrouter.ai/pricing
