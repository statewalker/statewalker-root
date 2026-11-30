# Which visitor-statistics tools fit static project sites served from the httpeers host, and what does each cost in privacy, consent, hosting and integration?

Research for `statewalker/statewalker-root#479`, 2026-11-30. It feeds
[statewalker-root#478](https://github.com/statewalker/statewalker-root/issues/478) (what search
metadata, page tags and statistics every site gets). Statements marked **(inference)** are this
note's own reasoning; **(verified)** marks what was measured or run in this session, not only read.
No analytics server was started. This is not legal advice: the consent findings quote the regulators
and say where they leave room.

Sources read:
- httpeers at `333faa4` (2026-11-29): `deploy/docker-compose.yml`, `deploy/Caddyfile`,
  `apps/sites/README.md`; the open issue
  [statewalker/httpeers#184](https://github.com/statewalker/httpeers/issues/184) (`_headers`);
- the tools' repositories at their latest tags: [plausible/analytics](https://github.com/plausible/analytics)
  `v3.2.2` (`8ace1f3`, 2026-11-23) and [plausible/community-edition](https://github.com/plausible/community-edition)
  `v3.2.2`; [umami-software/umami](https://github.com/umami-software/umami) `v3.5.0` (`d3c62a8`,
  2026-11-11); [matomo-org/matomo](https://github.com/matomo-org/matomo) `6.0.0` (`b9c4e36`,
  2026-11-23); [arp242/goatcounter](https://github.com/arp242/goatcounter) `v2.7.0` (`7e91d8a`,
  2025-12-15); [electerious/Ackee](https://github.com/electerious/Ackee) `v3.7.1` (`7004370`,
  2026-10-23); [allinurl/goaccess](https://github.com/allinurl/goaccess) `v1.12` (2026-09-15);
- the vendors' documentation and pricing pages, fetched 2026-11-30 (linked where used);
- the regulators: CNIL, [Cookies : solutions pour les outils de mesure d'audience](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies-solutions-pour-les-outils-de-mesure-daudience)
  (updated 2025-07-04); EDPB, [Guidelines 2/2023 on the technical scope of Art. 5(3) ePrivacy
  Directive](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-22023-technical-scope-art-53-eprivacy-directive_en),
  version 2.0, adopted 2024-10-07;
- Astro: `@astrojs/sitemap` 3.7.6 (2026-11-18) and `@astrojs/starlight` 0.43.2 (2026-11-26), the
  published `dist/` files on unpkg.

## Answer

- **Default: self-hosted Umami** (MIT, `v3.5.0`) on the httpeers server, one container plus
  PostgreSQL, behind an exact Caddy name such as `stats.httpeers.net` **(inference: the name is a
  proposal)**. It sets no cookies and derives a per-site visitor hash with a rotating salt, so
  nothing links a visitor across sites; its events carry properties
  (`data-umami-event="demo-launch" data-umami-event-demo="…"`), which is what measuring interest in
  prototypes needs; it filters bots, restricts counting to listed hostnames, and has a REST API. Its
  script is 4.2 KB gzipped **(verified)**. `_headers` needs only
  `script-src` and `connect-src` for that one host.
- **No consent banner under the CNIL's exemption** for any of the cookieless, self-hosted tools,
  used only for the publisher's own aggregate statistics, with the use stated in a privacy notice.
  The EDPB reads Art. 5(3) as covering any script that makes the browser send data, cookie or not,
  so outside France the exemption depends on national law (§2). **GA4 needs a banner** everywhere:
  it sets `_ga` cookies for two years and Google reuses the data, which the CNIL names as outside
  the exemption.
- **Lighter alternative: GoatCounter** (EUPL-1.2): one Go binary on SQLite, 3.3 KB gzipped script,
  free hosted service for small sites. Its events are only named paths, with no properties.
  **Plausible** has the best goals and reports, but Community Edition needs ClickHouse and about
  2 GB of RAM. The hosted plan costs $9/month for one site, $19/month for up to 10 sites.
  **Matomo** is the heaviest (PHP, MySQL, 22 KB gzipped script). **Ackee** needs MongoDB, which
  nothing else on the server uses.
- **Server logs as a script-free baseline:** Caddy writes no access logs today (no `log`
  directive). Turning them on for the site blocks, with `ip_mask`, gives GoAccess (MIT) or
  GoatCounter's log import every request, including visitors without JavaScript and crawlers. That
  needs no `_headers` entry and no banner, but records no events.
- **Previews:** the generator should emit no script for a preview build (`pr-<n>-<site>`). Umami's
  `data-domains` or Plausible's hostname allowlist catch what slips through **(inference)**.
- **SEO basics:** Starlight writes the description, canonical URL (when `site` is set), Open Graph
  and `twitter:card` tags, and adds `@astrojs/sitemap` (`sitemap-index.xml` plus
  `<link rel="sitemap">`). Neither writes `robots.txt` (§5).

## 1. What the httpeers host gives today

- The server runs Caddy, the relay, RustFS, the `sites` app and a STUN server
  (`deploy/docker-compose.yml`). No database container runs. An analytics service would bring its
  own (PostgreSQL for Umami; PostgreSQL and ClickHouse for Plausible; MySQL for Matomo; MongoDB for
  Ackee; none for GoatCounter on SQLite). The server's size is recorded in no repository (as
  `project-site-hosting.md` found), so whether 2 GB spare RAM exists for ClickHouse is unknown.
- The `sites` app is read-only: every method but `GET`, `HEAD` and allowed `OPTIONS` is 405
  (`apps/sites/README.md`). A collect endpoint cannot live in a site; it needs its own Caddy block,
  e.g. `stats.httpeers.net { reverse_proxy umami:3000 }`, which the `*.httpeers.net` wildcard
  certificate already covers **(inference)**.
- No site sets `Content-Security-Policy` today. The app sets only CORS and `Cache-Control`.
  Per-site headers come from `_headers` once
  [httpeers#184](https://github.com/statewalker/httpeers/issues/184) is merged (open on
  2026-11-30). Until then a site without CSP needs no entry at all.
- `deploy/Caddyfile` has no `log` directive in any site block. Caddy's `log` directive "enables
  and configures HTTP request logging (also known as access logs)"
  ([docs](https://caddyserver.com/docs/caddyfile/directives/log)), so no access log exists to
  analyse **(verified by reading the file)**.

## 2. Consent under GDPR and ePrivacy

- **Art. 5(3) ePrivacy reaches beyond cookies.** EDPB Guidelines 2/2023 v2.0, §33: access occurs
  when the entity distributes "JavaScript code, where the accessing entity instructs the browser of
  the user to send asynchronous requests with the targeted information. Such access clearly falls
  within the scope of Article 5(3)". §3.1 treats tracking pixels and tracking links the same way.
  So "no cookies" alone does not settle consent. What settles it is a national exemption for
  strictly necessary access.
- **The CNIL's exemption** (art. 82 loi Informatique et Libertés, page updated 2025-07-04): audience
  trackers are exempt from consent when they are used "pour une finalité strictement limitée à la
  seule mesure de l'audience … pour le compte exclusif de l'éditeur" and produce "des données
  statistiques anonymes uniquement". They must not lead to cross-referencing with other
  processing, pass non-anonymous data to third parties, or follow a person across sites ("Toute
  solution utilisant un même identifiant à travers plusieurs sites … est exclue"). The CNIL also
  recommends telling users, for example in the privacy policy, keeping tracker lifetime to 13
  months, not extended on new visits, and data to 25 months at most. Offers whose provider "réutilise
  les données pour son propre compte" fall outside the exemption.
- **Fit (inference):** self-hosted Umami, Plausible, GoatCounter, Ackee and cookieless Matomo store
  nothing on the device, keep per-site identifiers that rotate within a day or a month, and stay on
  our server. They fit every CNIL condition. One Umami instance for every site does not link
  visitors across sites, because the session id hashes the website id
  (`uuid(sourceId, ip, userAgent, sessionSalt, …)`, `src/lib/collection-session.ts`).
- **Other member states (inference, not verified):** Germany's TDDDG §25 has no analytics-specific
  exemption, only "unbedingt erforderlich", and its regulators have read it narrowly. A banner-free
  setup is a defensible but not settled position there. Server-log analytics never touches the
  terminal and stays outside Art. 5(3). It then needs only a GDPR basis (legitimate interest) for
  logging IP addresses, which `ip_mask` reduces.
- **GA4:** sets `_ga` ("Used to distinguish users", 2 years) and `_ga_<container-id>` (2 years), and
  more cookies once linked to Google Ads
  ([cookie usage](https://developers.google.com/analytics/devguides/collection/ga4/cookie-usage)).
  It fails the CNIL's "pour le compte exclusif de l'éditeur" condition unless data sharing is turned
  off, and the CNIL's own page excludes offers whose provider reuses data. So a consent banner (and
  Consent Mode) goes with GA4 **(inference from the CNIL page)**.

## 3. The tools

| | GA4 | Plausible | Umami | Matomo | GoatCounter | Ackee | GoAccess (logs) |
|---|---|---|---|---|---|---|---|
| License | proprietary | AGPL-3.0 (tracker MIT) | MIT | GPL-3.0 | EUPL-1.2, modified appendix | MIT | MIT |
| Self-host stack | — | Elixir; PostgreSQL 16 + ClickHouse 24.12; SSE 4.2/NEON CPU, 2 GB RAM recommended | Node 20.19+; PostgreSQL 12.14+ | PHP 8.1+; MySQL/MariaDB | one Go binary; SQLite or PostgreSQL | Node; MongoDB | C binary; reads log files |
| Hosted price (2026-11-30) | free (360 paid) | $9/mo 1 site, $14/mo 3 sites, $19/mo 10 sites (10k pageviews) | free 100k events, 1 site; $20/mo 1M events, 20 sites | €22/mo 50k hits | free, donation-supported, "personal website or small-to-medium business" | none (self-host only) | — |
| Cookies | `_ga`, `_ga_*`, 2 years | none | none (localStorage only for the opt-out flag `umami.disabled`) | by default yes; none with `disableCookies` | none (localStorage only for the opt-out flag `skipgc`) | none | none |
| Banner (§2) | yes | no under CNIL | no under CNIL | no when cookieless and configured per CNIL | no under CNIL | no under CNIL | no |
| Script, gzipped **(verified)** | 156 KB (`gtag/js`) | 1.3 KB (`script.js`), 1.9 KB with outbound links and tagged events | 4.2 KB | 22 KB (`matomo.js` at 6.0.0) | 3.3 KB (`count.js`) | 8.3 KB (`ackee-tracker` 5.1.3) | 0 |
| Custom events | yes, with parameters | goals; custom events with props; outbound links, downloads, forms automatic | `data-umami-event` with `data-umami-event-*` props, `umami.track()` | events (category, action, name, value), goals, automatic outlinks | event = a named path (`data-goatcounter-click`, `count({event: true})`), no props | "actions" with a key and value | none |
| Export / API | Data API, BigQuery (1M events/day standard) | Stats API, CSV; raw ClickHouse when self-hosted | REST API; database | Reporting API, raw MySQL | JSON API, CSV export | GraphQL API | HTML, JSON, CSV reports |
| Bots | known bots excluded, cannot be turned off | UA list, data-centre IP ranges, pattern detection | `isbot` on the user agent, server side | device detector (inference) | `zgo.at/isbot` | — | `--ignore-crawlers`, crawler classes |

Notes on the table:

- **GA4.** CSP for Analytics without Ads features: `script-src-elem https://www.googletagmanager.com`;
  `img-src https://www.googletagmanager.com https://*.google-analytics.com`;
  `connect-src https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com`
  ([Google's CSP guide](https://developers.google.com/tag-platform/security/guides/csp), updated
  2026-11-10). With Ads features it adds every `*.google.<TLD>` individually, `*.g.doubleclick.net`
  and a `frame-src`. Event-level retention is 2 or 14 months on standard properties
  ([data retention](https://support.google.com/analytics/answer/7667196)). Bots: "traffic from known
  bots and spiders is automatically excluded … you cannot disable known bot traffic exclusion"
  ([support](https://support.google.com/analytics/answer/9888366)). Plausible's
  [comparison page](https://plausible.io/lightweight-web-analytics) says 135 KB gzipped. This
  session measured 156 KB for `gtag/js?id=G-…`.
- **Plausible.** Licence and CE versus Cloud: `README.md` at `v3.2.2`. CE lacks "marketing funnels,
  ecommerce revenue goals, SSO and sites API". CE requirements: the community-edition
  `README.md` and `compose.yml` at `v3.2.2`. Prices: [plausible.io](https://plausible.io/#pricing).
  The page localizes its currency, and Starter includes "goals and custom events". Events: CSS
  classes `plausible-event-name=…` or a JS call
  ([custom events](https://plausible.io/docs/custom-event-goals)), and outbound links and file
  downloads in site settings ([script extensions](https://plausible.io/docs/script-extensions)).
  Previews: Shields, Hostnames, an allowlist that drops other hostnames before counting
  ([excluding](https://plausible.io/docs/excluding)). The script turns itself off on `localhost`.
  CSP: "add plausible.io to the allowed domains list" for Cloud, or the CE host, in `script-src` and
  `connect-src` **(inference for the directive names)**. Bots:
  [bot filtering](https://plausible.io/docs/bot-traffic-filtering).
- **Umami.** Requirements: `README.md`. Compose: `ghcr.io/umami-software/umami:latest` with
  `postgres:15-alpine` (`docker-compose.yml`). Tracker options are read from `data-*` attributes
  (`src/tracker/index.ts`): `website-id`, `host-url`, `domains` (count only these hosts),
  `exclude-search`, `exclude-hash`, `do-not-track`, `tag`, `before-send`. Bot check:
  `if (!process.env.DISABLE_BOT_CHECK && isbot(userAgent))` (`src/app/api/send/route.ts`).
  `TRACKER_SCRIPT_NAME` and `COLLECT_API_ENDPOINT` rename the script and the endpoint
  (`next.config.ts`), which makes blocklists less likely to match **(inference)**. Cloud prices:
  [umami.is/pricing](https://umami.is/pricing). The Cloud script sends to `gateway.umami.is`
  **(verified in the served script)**. Self-hosted CSP:
  `script-src https://stats.httpeers.net; connect-src https://stats.httpeers.net` **(inference)**.
- **Matomo.** GPL-3.0 (`LICENSE`); PHP `>=8.1.0` (`composer.json` at `6.0.0`). Cookieless with
  `_paq.push(["disableCookies"])`
  ([JavaScript guide](https://developer.matomo.org/guides/tracking-javascript-guide)). Matomo
  documents a CNIL-exemption configuration
  ([FAQ](https://matomo.org/faq/how-to/how-do-i-configure-matomo-without-tracking-consent-for-french-visitors-cnil-exemption/)).
  Cloud from €22/month for 50,000 hits ([pricing](https://matomo.org/pricing/)). CSP: its host in
  `script-src`, `connect-src` and `img-src` (image fallback) **(inference)**.
- **GoatCounter.** Licence: `LICENSE` at `v2.7.0`. Single binary, SQLite by default, PostgreSQL
  optional, and it imports "logfiles of nginx, Apache, Caddy, CloudFront" (`README.md`). Sessions:
  a hash of site, user agent and IP is kept in memory for 8 hours, and "the IP address and
  User-Agent are never stored to the database or disk" ([sessions](https://www.goatcounter.com/help/sessions)).
  Events: [events](https://www.goatcounter.com/help/events) ("The path doubles as the event name").
  Skipping pages: `data-goatcounter-settings='{"no_onload": true}'`
  ([skip-path](https://www.goatcounter.com/help/skip-path)). CSP: `script-src https://gc.zgo.at`
  and `connect-src https://MYCODE.goatcounter.com/count`, or the self-hosted host
  ([CSP](https://www.goatcounter.com/help/csp)). Releases are slower: `v2.7.0` is the newest tag,
  from 2025-12-15.
- **Ackee.** "Lightweight Node.js and MongoDB architecture", "No cookies", events, GraphQL API
  (`README.md` at `v3.7.1`). The Ackee server must send CORS headers that allow one origin per
  response ("The `Access-Control-Allow-Origin` header only allows one domain",
  `docs/CORS headers.md`), which is awkward for many sites.
- **GoAccess.** Reads "Caddy's JSON Structured format", writes HTML (real-time over a WebSocket),
  JSON and CSV, classifies AI and search crawlers, and has `--anonymize-ip`, `--ignore-crawlers` and
  `--keep-last` (`README.md`, `goaccess.1` at `v1.12`). Caddy's `log` directive writes JSON when
  not on a terminal and can mask IPs with the `ip_mask` filter
  ([docs](https://caddyserver.com/docs/caddyfile/directives/log)). Logs count every file request,
  not page views. Assets and range requests need filtering, and there are no client-side events
  **(inference)**.

## 4. Fitting the prototype-interest goals

- **Demo launches, snippet copies, npm and GitHub clicks** are named events with a property such as
  the demo or package name. Umami (`data-umami-event-*`) and Plausible (props) report them per
  property. Matomo does too, through category, action and name. GoatCounter and Ackee need the name
  to encode everything (`ext-npm-<pkg>`) **(inference from their event models)**.
- **Declared once, in the preset or the site registry (inference):** the generator adds the script
  tag and the `_headers` CSP entries only for a production build of a registered hostname. A site
  component adds `data-umami-event` attributes to the demo button, the copy button and outbound
  links, so pages do not hand-write tracking.
- **Who sees the numbers:** Umami has users and teams and share links per website, Plausible has
  shared links, and GoatCounter can make a dashboard public (vendors' feature lists, not checked
  in detail).

## 5. SEO basics from Astro and Starlight

- **`@astrojs/sitemap` 3.7.6:** without `site` in `astro.config` it warns "requires the `site`
  astro.config option. Skipping." With it, it writes `sitemap-index.xml` and chunks
  (`filenameBase: "sitemap"`, 45,000 entries each), and `filter` excludes pages
  (`dist/index.js`, `dist/config-defaults.js`). It writes no `robots.txt`.
- **Starlight 0.43.2** adds the sitemap integration itself when none is configured, with its i18n
  locales (`dist/index.js`, `dist/integrations/sitemap.js`). Each page's head gets `<title>` as
  `title | site title`, `rel="canonical"` and `og:url` when `site` is set, `meta description` and
  `og:description` from the page or site description, `og:title`, `og:type`, `og:locale`,
  `og:site_name`, `twitter:card`, two `generator` metas, the favicon, `hreflang` alternates on
  multilingual sites, and `<link rel="sitemap" href="/sitemap-index.xml">` (`dist/utils/head.js`).
  The `head` option adds or overrides tags, deduplicating canonical and sitemap links.
- **Not given (inference from the same files):** `robots.txt`, `og:image` and social card images,
  JSON-LD, and `noindex` for previews. A preview build can send `X-Robots-Tag: noindex` from
  `_headers` and leave `site`'s canonical pointing at production. Both belong to #478.

## Open

- The server's spare RAM and disk are unrecorded. Umami plus PostgreSQL is modest. Plausible's
  ClickHouse wants about 2 GB.
- Whether to turn on Caddy access logs at all (retention, IP masking, disk) is a server decision
  for httpeers, independent of the script choice.
- The German position on cookieless analytics without consent was not checked against a regulator's
  text in this session.
- Ad blockers drop some share of script-based counts. The size of that share was not measured.
  Logs give an upper bound.
- Plausible's newer per-site script (`pa-….js`) was not measured. The 1.3 KB figure is the legacy
  `script.js`.
