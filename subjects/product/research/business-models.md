# StateWalker business models

Research for the map [Monetization](https://github.com/statewalker/statewalker-root/issues/193), 2026-12-25. The technical side is in [technical-differentiation](technical-differentiation.md).
Recommendations, prices and thresholds are proposals, not decisions.

**Recommendation:** sell finished applications and on-premise subscriptions first, then add integrators, then paid fragments. Open a public marketplace last. StateWalker itself stays free, because its MIT licence means there is no platform licence to sell.

The marketplace is a reason to choose the platform before it is a source of income. At a 15% commission, SandClaw earns as much from one €7,500 on-premise contract as from €50,000 of sales by other publishers.

The private document assistant stays the first offer. Everything here comes after it or is built from it.

## Ways to commercialize the platform

Seven models fit StateWalker, and they need different things to exist first. The verdicts are this document’s judgement.

| Model | What the customer pays for | Ready today? | Verdict |
| --- | --- | --- | --- |
| Managed application | A working tool, run for them | Close; gaps are in the [plan](https://claude.ai/artifact/U2VNsGduRUhjbDhWSofjPZ) | **First** |
| On-premise subscription | Installation, updates, support, company controls | Runs on a customer’s server; no company sign-in, audit log or install guide found | **First**, same product |
| Integrators | Their client’s application, built from fragments; SandClaw is paid for support and updates | The platform can be used today; there is no partner contract or training | **Second** |
| Commercial fragments sold by SandClaw | A connector, a professional pack, a compliance feature | Can be installed at run time; no licence or payment handling | **Third** |
| Embedding in other vendors’ software | Support, a stable version, sponsored features | White-label branding is [decided](../../platform/adr/2026-12-19-rtl-and-white-labelling.md) | **When asked**, as a service contract |
| Marketplace open to all publishers | A commission on others’ sales | Trust, signing and payment are missing | **Last** |
| Metered services (models, storage, relays) | Consumption | Partly designed | **Inside the offers**, at cost |

### What on-premise is worth

The plan’s €7,500 a year for up to 50 people is €12.50 per person a month. That sits at the low end of comparable self-hosted products. The figures below are calculated from public prices.

| Self-hosted product | Cost for 50 people, per year | Basis |
| --- | --- | --- |
| [ONLYOFFICE Docs](https://www.componentsource.com/product/onlyoffice-docs-enterprise-with-nextcloud-connector/prices) | $1,617 | 50 simultaneous connections, one server, reseller price |
| [Nextcloud Standard](https://nextcloud.com/Pricing/) | €7,129 | €71.29 per user, 100 users minimum |
| SandClaw, proposed | €7,500 | Flat, up to 50 people |
| [Metabase Pro](https://www.metabase.com/pricing.md) | $11,410 | $6,210 with 10 users, then $130 per user |
| [Penpot Enterprise](https://penpot.app/pricing/self-host) | $15,000 | $25 per member a month |
| [Odoo Custom](https://www.odoo.com/pricing-plan) | $28,020 | $46.70 per user a month, first-year price, hosting extra |

Three of these, Nextcloud, Metabase and Penpot, also have a free self-hosted version. Customers pay for company sign-in, permissions, audit logs, long-term maintenance and someone to call. **Company sign-in and the audit log are missing from SandClaw today, so they are the first features to build for paying on-premise customers.**

## What rich applications do

For the vendors below, the published prices point to the application, not the marketplace, as the main business. They sell seats, subscriptions or consumption, and extensions make the product harder to leave.

| Family | How it earns | Apply | Do differently |
| --- | --- | --- | --- |
| **Design:** Figma | Seats by role: [€16 to €90 a month for a full seat, €3 to €5 to collaborate](https://help.figma.com/hc/en-us/articles/27468498501527), viewers free. [AI credits capped per seat](https://www.figma.com/blog/updates-to-ai-credits-in-figma/) since March 2026 | Free viewers, so every shared document introduces the product | Let customers bring their own model instead of selling credits |
| **Creative suite:** Adobe | [About 96% of revenue is subscriptions](https://www.adobe.com/cc-shared/assets/investor-relations/pdfs/11606202/c5y6yteraf.pdf). [Creative Cloud Pro for teams costs $99.99 a month](https://www.adobe.com/creativecloud/business-plans.html) for 20+ applications | One subscription covering several applications | Sell one job at a time; a small catalogue cannot win on breadth |
| **Office:** Microsoft 365, Nextcloud, ONLYOFFICE | A price per user, [raised in July 2026](https://www.microsoft.com/en-us/licensing/news/2026-M365-Packaging-Pricing-Updates) (Business Standard from $12.50 to $14). European vendors sell self-hosting with support | Yearly support subscription per organisation | Work on the customer’s Office files; do not try to replace Office |
| **Maps:** Mapbox, Google Maps, Felt | Consumption: [Mapbox is free to 50,000 web map loads a month, then $5 per 1,000](https://www.mapbox.com/pricing/). Google added [fixed plans from $100 a month](https://mapsplatform.google.com/resources/blog/announcing-google-maps-platform-subscriptions-lower-costs-with-predictable-pricing/). [Felt](https://www.felt.com/pricing) sells plans with seats, and self-hosting on Enterprise | Meter only what costs money to provide, with a fixed plan on top | Never meter work done on the customer’s own machine |
| **Data analysis:** Tableau, Metabase, Grafana | [Tableau Server by role, $15 to $115 a month](https://www.tableau.com/pricing/server). Its cloud is adding [shared capacity that covers people and AI agents](https://www.tableau.com/blog/tableau-agentic-analytics-pricing-updates). Metabase and Grafana have a free open core | Free open core, paid company controls | Price by organisation from the start, since agents use the same commands as people |
| **Business applications:** Odoo | Per user, plus [paid modules](https://apps.odoo.com/apps/faq) and [partners who earn 10 to 20% on Enterprise subscriptions](https://www.odoo.com/documentation/master/legal/terms/partnership.html) | The whole structure: applications, on-premise, partners, then modules | Let paid modules run in the managed version too; Odoo’s hosted version refuses those that contain code |

**Odoo is the closest model to follow.** It combines an open core, on-premise installation, integrators and a store of paid modules. Figma and Adobe are useful for pricing and packaging, but they depend on owning the file format and the cloud, which StateWalker deliberately does not.

## What should be different

StateWalker’s technical choices change four commercial rules.

- **Free users cost almost nothing.** The applications run in the user’s browser, so the free version can be complete. A trial does not need limits on time or storage.
- **The customer can leave, and that is a selling point.** Files stay in the customer’s own folders and the code is open. This removes lock-in as a source of revenue, so renewals must be earned with updates and support.
- **The same fragment runs in a browser, on a server and in the cloud.** One price should cover all of them. Moving from managed to on-premise should not mean buying again.
- **Agents are users too.** People and AI agents call the same commands, so a price per person will undercount use. A price per organisation, in size bands, avoids the problem.

One consequence is uncomfortable: anyone may host or resell the MIT code. What SandClaw can keep for itself is the brand, the customer relationship, operations tooling, signed and tested releases, and any new commercial fragments.

## The fragment marketplace

A useful first marketplace is a catalogue of SandClaw’s own paid fragments plus a few invited publishers. Grafana took a similar route: a pilot in April 2026, then [general availability in October with more than 30 reviewed partner plugins](https://grafana.com/blog/grafana-marketplace).

### What could sell

The strongest candidates save a company work it would otherwise pay a consultant for. These are hypotheses to test with pilot customers.

- **Connectors** to accounting, document management and business systems. Much of Grafana’s marketplace is this.
- **Professional packs** for one trade: document types, processes and prepared questions for accountants or engineering offices.
- **Company controls:** sign-in, audit, retention rules.
- **Specialised viewers,** such as CAD drawings or maps.

General tools such as Markdown, PDF or notes should stay free. They make the platform worth building on.

### What others charge publishers

| Marketplace | Commission | Worth noting |
| --- | --- | --- |
| [Microsoft](https://learn.microsoft.com/da-dk/azure/marketplace/marketplace-faq-publisher-guide) | 3% | Earns from the platform underneath |
| [Adobe Creative Cloud](https://developer.adobe.com/uxp/guides/how-to/distribution/adobe-marketplace/) | 10% | Payment and EU VAT handled by FastSpring |
| [JetBrains](https://plugins.jetbrains.com/docs/marketplace/revenue-sharing-and-fees.html) | 15% | Can change, but never above 25% |
| [Figma](https://help.figma.com/hc/en-us/articles/12067637274519-About-selling-Community-resources) | 15% | Not approving new sellers of paid files |
| [Atlassian](https://www.atlassian.com/blog/developer/extended-timelines-for-marketplace-revenue-share-changes) | 17%, or 25% on its older app framework | [0% up to $1M lifetime revenue](https://www.atlassian.com/blog/developer/updates-to-marketplace-revenue-share-2026) for eligible apps on the new one |
| [Odoo](https://apps.odoo.com/apps/faq) | 30% | The publisher must fix faults |

**Proposal:** 0% for the first invited publishers for a year, then 15% with payment costs included. The commission should cover review and payment, not carry the business.

### What the platform allows, and what is missing

Distribution is the part that already works. Fragments are packed as archives and [installed, upgraded and removed while the application runs](https://github.com/statewalker/statewalker-platform/blob/main/docs/reference/run-time-loading.md). The MIT licence also permits closed-source fragments. QGIS developers, by contrast, have [debated in 2024 how to pay plugin authors](https://lists.osgeo.org/pipermail/qgis-developer/2024-February/066472.html) under the GPL.

| Missing piece | State today | Needed for |
| --- | --- | --- |
| Trust | An installed fragment can [read the application’s files and act as its users](https://github.com/statewalker/statewalker-platform/blob/main/docs/reference/run-time-loading.md) | Any outside publisher |
| Signatures and publisher identity | [Signing is chosen, isolation is not specified](https://github.com/statewalker/statewalker-root/issues/959) | Any outside publisher |
| Stable interface | The core package is at version 0.0.0 in the repository | Any paid fragment |
| Licence and payment | None; a paid marketplace is [outside the current technical plan](https://github.com/statewalker/statewalker-root/issues/959) | Any paid fragment; invoices by hand are enough at first |
| Support rules | None | Outside publishers |

Copy protection is not worth building. The host is open source and part of each fragment runs in the browser, so a determined user could bypass it. Sell signed updates, compatibility and support, which a copied fragment does not receive.

## Order of steps

Each step opens when the one before it has produced evidence. The thresholds are proposals.

1. **Sell the document assistant,** managed or on-premise, as planned. The decision date in the plan is March 26, 2027.
2. **Strengthen on-premise** once three pilots have paid: company sign-in, audit log, a tested installation and update procedure.
3. **Sign two integrators** when customers ask for work SandClaw should not do itself. They build for their own clients and pay for support and tested releases.
4. **Sell SandClaw’s own fragments** when two customers ask for the same connector or pack. Invoice by hand.
5. **Invite three to five publishers** when three SandClaw fragments have sold and an integrator wants to sell its own. Signatures, isolation and support rules must exist by then.
6. **Open the marketplace to everyone** only if invited publishers renew and earn enough to stay.

### Decisions to take

- [ ] **May SandClaw sell closed-source fragments?** The [November decision](../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md) describes open applications, with revenue from managed services and on-premise packages. Paid fragments would add a third source. Recommended: yes, for company controls and professional packs only.
- [ ] **Who owns the SandClaw name and signs contracts?** This is still open in the plan, and integrators and publishers will need the answer.

## Sources

Prices and terms are linked where they are used and were read on December 25, 2026. Many came from stored copies of the pages, some about two months old, and a few with no date. Check a price on the live page before quoting it. Currencies are left as published.

The state of the platform was read from its code and documentation on the same day; nothing was run. Earlier research this builds on:

- [Monetization strategy](monetization-strategy.md), which covers developer tools such as StackBlitz, Tailscale and Obsidian
- [Billing providers](billing-provider.md)
- [Code kinds and trust](../../../docs/adr/2026-11-19-code-kinds-and-trust.md)
