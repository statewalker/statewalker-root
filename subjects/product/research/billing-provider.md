# Which billing provider fits subscriptions plus metered usage?

Research for the map [Monetization](https://github.com/statewalker/statewalker-root/issues/193),
ticket [#199](https://github.com/statewalker/statewalker-root/issues/199), 2026-12-03. Sources:
the provider pages listed under **Sources**, all read on 2026-12-03. Every fact cites the page
that owns it as [n]. Statements marked **(inference)** are this note's own reasoning. Prices are
the public list prices on the day of reading; they change often.

## Question

Compare billing providers for a small team selling subscriptions plus metered usage worldwide:
Stripe (Billing, metered prices, Tax), Paddle and Lemon Squeezy (merchant of record, VAT handled),
and others worth naming. Facts: fees, metered-billing support, tax and VAT handling, payout
countries, how usage is reported from a Worker or Durable Object, and lock-in.

The seller is SandClaw (ADR
[blocks-sandclaw-and-managed-services](../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md)):
managed services (storage, git servers, relays, AI model access, dashboards, identity) billed as
subscriptions plus usage (storage GB, AI tokens, requests), and on-premise packages. The services
run mostly on Cloudflare Workers and Durable Objects.

---

## Headline

- **Lemon Squeezy is out.** It closed new store sign-ups on 2026-11-16 and stops processing all
  transactions, renewals included, on 2027-03-31; Stripe points its sellers to Stripe Managed
  Payments [32][33][34]. The earlier unmerged claim that it "stopped new sales on 2026-11-10 and is
  shutting down" is half right: the shutdown is real, but the date was 2026-11-16, and it closed
  *new sign-ups*, not sales; existing stores keep selling until 2027-03-31 [33][34].
- **Use a merchant of record (MoR) first** **(inference)**. A small team selling digital services
  worldwide otherwise has to register, file and remit VAT/GST itself in every country where it
  crosses a threshold: Stripe Tax calculates and monitors, but the seller registers and files;
  Stripe files only in the US, and for some registrations in Ireland and Canada, with partners
  elsewhere [10][11]. An MoR registers, files and remits for you [16][23][39], for roughly 2–4
  points more per transaction than Stripe Billing plus Tax (fee table below).
- **Recommended order among MoRs, for subscriptions plus metered usage:**
  1. **Stripe Managed Payments**, *if a sandbox test shows that a meter-based price works on a
     Managed Payments Checkout subscription.* Its docs neither confirm nor exclude metered prices.
     They exclude invoice items, one-off invoices and subscriptions created outside Checkout or
     Payment Links [13]. It is Stripe's MoR: 3.5% on top of Stripe's processing fees [1], tax handled
     in more than 80 countries [16], sellers based in 37 countries [15]. Its draw is that it keeps
     Stripe's object model (Customer, Subscription, Meter), and Stripe's meter API is the strongest
     of the lot [6][8]. It is also where Stripe sends the Lemon Squeezy sellers [33].
  2. **Polar**, if metered prices fail that test or SandClaw's entity is outside Managed Payments'
     countries. It is an MoR built on Stripe, with native metering billed in arrears, credits, and
     batch ingestion with an idempotency key [38][42][43]. It pays out to 118 countries [40]. It
     is a young company, and Lemon Squeezy shows what that risk looks like **(inference)**.
  3. **Paddle** is the mature MoR (5% + 50¢, sellers from almost anywhere [23][24]). Its native
     usage billing is an early-access beta, prepaid allowances only, with no billing in arrears
     [26]. Metered billing in arrears means computing usage yourself and posting one-time charges
     to the subscription [26][27].
- **When the answer changes:**
  - *Move to Stripe Billing + Stripe Tax (SandClaw as the merchant)* once the MoR premium on
    revenue costs more than handling registrations and filings (accountant, OSS return, partner
    fees), or once enterprise contracts need custom invoices, one-off invoices or usage billed by
    invoice. Managed Payments does not support those [13] **(inference on the threshold)**.
  - *Use Metronome on top of Stripe* (a Stripe product, 0.8% of billing volume + $0.04 per 1,000
    events [1][22]) only when you need real-time credit burn-down, commits or dimensional pricing.
    Stripe now recommends it for new usage-based integrations, but basic Billing Meters remain fully
    supported [3][4]. It is not documented as working with Managed Payments; its compatibility
    table lists Invoicing, Tax, Payments and Checkout, and it creates invoices through the Invoicing
    API [5] **(inference: likely incompatible with Managed Payments, which bars one-off invoices
    [13])**.
  - *On-premise packages sold with human support* do not qualify for Managed Payments. It sells
    only fully automated digital products, and excludes professional services "such as … tech
    support" [15]. Downloadable software qualifies [15]. Support contracts would need Stripe
    Billing + Tax or another MoR **(inference)**.

---

## Comparison

| | Stripe Billing + Tax | Stripe Managed Payments | Paddle | Polar | Lemon Squeezy |
| --- | --- | --- | --- | --- | --- |
| Merchant of record | No, SandClaw is [13] | Yes, Stripe/Link [13][14] | Yes [23] | Yes [39] | Yes; shutting down 2027-03-31 [32] |
| Headline fee (US card) | 2.9% + 30¢, +0.7% Billing, +0.5% Tax (no-code) [1] | 3.5% on top of processing fees [1] | 5% + 50¢, no monthly fee [23] | 5% + 50¢ (free plan) down to 3.4% + 30¢ ($400/mo) [38] | 5% + 50¢ [32] |
| International / FX | +1.5% intl card, +1% conversion [1] | as Stripe Payments [1] **(inference)** | none listed [23] | +1.5% non-US cards; fee on tax-inclusive total [38] | not listed |
| Metered billing | Billing Meters, billed in arrears; credits reconciled at invoice time; Metronome for real-time [3][4] | Not documented either way; test it [13] | Beta: prepaid allowances, sum only, no arrears [26] | Meters (count, sum, avg, min, max), arrears, credits [42] | Usage records, arrears, sum/latest/max [37] |
| Tax/VAT | SandClaw registers and files; Stripe calculates [10][11] | Stripe registers, files, remits in 80+ countries [16] | Paddle collects, files [23] | Polar registers, files, pays [39] | handled by LS [32] |
| Seller countries | 51 [12] | 37 (US, CA, 31 European, AU, HK, JP, SG) [15] | anywhere except a sanctions list [24] | payouts to 118 countries [40] | closed to new sellers [33] |
| Usage API from a Worker | `POST /v1/billing/meter_events`, 1,000/s; v2 stream 10,000/s, 100 per request [6][8] | same API, if metered prices work | `POST /usage-events`, one event per request (beta) [26] | `POST /v1/events/ingest`, batched [43] | n/a |
| Card data on exit | PAN export to a PCI Level 1 processor [19] | Link-saved cards excluded from export [19] | vault-to-vault transfer within 2 weeks [30] | not documented | Card subscriptions migrate to Managed Payments or another provider [34] |

Illustrative cost of one 20 USD monthly charge, US card, no tax registration fees **(inference,
arithmetic from the rates above)**:

| Provider | Fee | International card |
| --- | --- | --- |
| Stripe Billing + Tax (no-code) | 4.1% + 0.30 = 1.12 | 5.6% + 0.30 = 1.42 |
| Stripe Managed Payments | 2.9% + 0.30 + 3.5% = 1.58; 1.72 if the 0.7% Billing fee also applies (not stated) | 1.88 (2.02 with the Billing fee) |
| Paddle | 5% + 0.50 = 1.50 | 1.50 |
| Polar (Starter) | 5% + 0.50 = 1.50 | 1.80 |

---

## Stripe Billing, metered prices, Stripe Tax

**Fees.** Cards: 2.9% + 30¢; international cards +1.5%; currency conversion +1% [1]. Billing,
pay as you go: 0.7% of Billing volume [1]. Stripe Tax Basic: 0.5% per transaction where you are
registered (no-code), or $0.50 per transaction through the API; Tax Complete from $90/month on a
one-year contract [1]. Disputes: $15 [1]. Standard payouts are free [1].

**Metered billing.** Basic usage-based billing uses Meters: you send meter events, a meter
aggregates them over the billing period, and the subscription's usage-based price is invoiced at
the end of the period [3]. Billing credits exist, but they reconcile only at invoice time, so
customers can exceed their balance during the cycle [4]. For new integrations Stripe now
recommends **Metronome**, "Stripe's primary usage-based billing platform" [2][3]. It handles real-time
metering, prepaid credit burn-down, commits and dimensional pricing, then passes finalized charges
to Stripe [3][4][5]. Basic Billing Meters remain "fully supported" [4]. Metronome Starter costs
$0.04 per 1,000 ingest events plus 0.8% of billing volume [1][22]. Metronome does not support
Connect, Adaptive Pricing or Workflows, and needs custom work for Checkout [4][5].

**Event limits.** 1,000 meter-event calls per second per account in live mode, separate from the
global rate limit, and one concurrent call per customer per meter [6]. Timestamps can be up to 35
days in the past and 5 minutes in the future [6][7]. At most 10,000 unique dimension combinations
per meter per hour, and 100 per customer [6]. The v2 meter event stream takes up to 10,000 events
per second (200,000 with sales) [6][8].

**Tax.** Stripe Tax calculates tax, monitors thresholds and helps with registration [10]. "You
must file and remit the tax you collect for every location where you're registered" [11]. Stripe
files automatically in the US, and for non-Union OSS registrations in Ireland and simplified
GST/HST in Canada; elsewhere it works through partners (Taxually, Marosa, Hands-off Sales Tax).
Global filing is a private preview [11].

**Seller countries.** 51 countries and regions, including all EU states, the UK, US, Canada,
Japan, Singapore, Australia, Brazil and Mexico, with India and Indonesia in preview [12].

**Merchant of record.** No: "Your business" is the merchant [13].

## Stripe Managed Payments

**What it is.** Stripe's merchant of record for digital products (SaaS, software, digital
content), sold through Checkout or Payment Links. Stripe handles sales tax, VAT and GST, fraud,
disputes and transaction-level support [13][14].

**Fees.** 3.5% per successful transaction, on top of Payments fees [1]. Lemon Squeezy sellers who
migrate pay a promotional 1.5% through 2027-12-01 [35]. Disputes received still cost the dispute
fee; Stripe pays the evidence fee when it counters [14].

**Tax.** In covered countries Stripe calculates, collects, registers, files and remits, and issues
tax invoices: "No action is required from you" [16]. Covered: more than 80 countries, including
all EU states, the UK, US, Canada, Australia, Japan, India and others [16]. The exceptions are
domestic sales in Japan and domestic B2B sales in Singapore; in uncovered countries the seller
stays responsible, using Stripe Tax at no calculation fee [16].

**Seller countries.** 37 business locations: US, CA; AT, BE, BG, CH, CY, CZ, DE, DK, EE, ES, FI,
FR, GB, GR, HR, HU, IE, IT, LI, LT, LU, LV, MT, NL, NO, PL, PT, RO, SE, SI, SK; AU, HK, JP, SG.
Access is subject to an eligibility review [15]. Buyers can come from more than 195 countries,
except a short restricted list (China, Russia, Iran and others) [15].

**Products.** Digital products only, with eligible tax codes. These include SaaS, IaaS, PaaS,
AI-as-a-service, website hosting and downloadable software [15]. Excluded: physical goods,
professional services ("consulting, marketing, design, development, or tech support"), and
anything that is not fully automated [15].

**Subscriptions and metering.** Subscriptions are "Available with Billing" [13]. Unsupported:
Connect; invoice items attached to a Managed Payments subscription; one-off invoices on a customer
or outside the billing period; creating a subscription outside Checkout or Payment Links;
third-party tax integrations [13]. Only new subscriptions bought through a Managed Payments
Checkout Session can use it; existing subscriptions cannot be switched [18]. **No page read for
this note says whether meter-based (usage) prices work on a Managed Payments subscription**
[13][17][18]. This has to be tested in a sandbox before choosing it.

**Customer relationship.** The customer sees Link as the merchant ("Sold through Link"); card
statements read `LINK.COM* [descriptor]`; receipts and some subscription emails come from Link,
whatever your email settings say [14]. Link support handles refunds; Stripe may refund within 60
days, and may refund without your approval if you do not answer within 48 hours [14]. A customer's
data-deletion request cancels their Managed Payments subscriptions [14]. Custom domains are not
supported on its checkout [14].

## Paddle

**Fees.** 5% + 50¢ per checkout transaction, no monthly fees; products under $10 need custom
pricing [23]. Payouts are monthly, by wire or Payoneer, with a minimum threshold of $100/£100/€100.
Certain countries may pay a $15 SWIFT fee [25].

**Merchant of record and tax.** Paddle is the MoR. It collects the applicable tax, tracks filing
deadlines and submits returns [23].

**Seller countries.** "Paddle works with software businesses anywhere in the world" except a list
of unsupported and sanctioned countries (for example Cuba, Iran, North Korea, Russia, Belarus,
Venezuela) [24].

**Metered billing.** Native usage-based billing is "in early access (beta)", by application [26];
the marketing page offers a waitlist [29]. It provides prepaid allowances per billing period,
drawn down by meters that only sum; overage is recorded "but doesn't bill for it"; there are no
top-ups, no usage reports, and allowances cannot be used on prices with a trial [26]. For billing
in arrears, Paddle suggests a third-party usage platform billed through Paddle one-time charges
[26]. A one-time charge is `POST /subscriptions/{id}/charge` with catalog prices that have no
billing cycle. With `effective_from: next_billing_period` it rides on the next renewal; no
proration applies [27]. Chargeable subscription updates are limited to 20 per hour and 100 per 24
hours [28].

## Polar

**Fees.** Starter: free plan, 5% + 50¢. Pro: $20/month, 3.8% + 40¢. Growth: $100/month, 3.6% +
35¢. Scale: $400/month, 3.4% + 30¢. Cards issued outside the US cost +1.5%. Fees are charged on
the tax-inclusive total; disputes cost $15 [38]. Payouts: 0.25% + $0.25 per payout, cross-border
0–1.25%, and $2 for an account with no payout in the previous 30 days. Withdrawals are manual, at
most once per 24 hours [41]. (Its public pricing page `polar.sh/pricing` returned 404; the docs
fee page was used.)

**Merchant of record and tax.** Polar collects sales tax and VAT with Stripe Tax, registers, files
and pays; "You keep the direct relationship with your customers" [39].

**Seller countries.** Payouts go through Stripe Connect Express to 118 countries, including all EU
states and India, but not Brazil [40].

**Metered billing.** Events are immutable raw facts; meters filter them and aggregate by count,
sum, average, minimum or maximum. Metered prices bill in arrears on the next order; meter credits
are drawn down first [42]. Ingestion: `POST /v1/events/ingest` takes a list of events; set
`external_id` as the idempotency key; an invalid event rejects the whole request (422) [43].
**Events count in the billing period in which Polar receives them, not by their `timestamp`**
[43]. No rate limits are published on the pages read [43].

## Lemon Squeezy

**Status.** "Lemon Squeezy is no longer accepting new sign-ups and will shut down on March 31,
2027" [32]. The goodbye post of 2026-11-16 closed new store sign-ups that day [33]. Migration
tooling to Stripe Managed Payments opened on 2026-12-02; Lemon Squeezy recommends starting by
mid-January 2027, and offers no extensions [34]. The earlier "2026 update" post (2026-01-28)
already pointed to Managed Payments [36]. Most card subscriptions migrate without customers
re-entering card details. PayPal subscriptions cannot migrate; storefronts, digital fulfillment and
affiliates are not carried over. Sellers outside Managed Payments' countries must move to another
provider, and only card subscriptions can go there [34]. It had usage-based billing in arrears with
sum, latest and max aggregation [37], and charged 5% + 50¢ [32]. Not a candidate.

## Others worth naming

- **Creem** (MoR): 3.9% + 40¢, no monthly fee, and the pricing page says "No international card
  fees". Payouts run on the 1st and 15th [44]. Usage-based billing: meters (count, sum, average,
  min, max, unique), `POST /v1/events/ingest` with up to 100 events per request, idempotent on
  `event_id`. Only the `prepaid` settlement mode is documented; billing in arrears is not [45].
  Seller countries are not stated on the pages read.
- **Dodo Payments** (MoR): 4% + 40¢, +1.5% outside the US, +0.5% on subscriptions and usage-based
  billing; metering included [46]. The payout table and the FAQ contradict each other on payout fees
  [46]. Merchant eligibility depends on the country that issued the verifying ID, about 177
  countries, including the EU, US, India and Brazil [47].
- **Billing engines, not MoRs** (they sit on a processor such as Stripe; tax stays with you):
  **Metronome** (Stripe-owned, above) [22]; **Lago**, AGPLv3 self-hosted free, cloud 0.7% after
  the first $100k billed, with Stripe, Adyen and GoCardless integrations [48]; **Chargebee**,
  usage-based billing on its Flow plan, which shows "$0 + 0.80%", with 40+ gateways [50];
  **OpenMeter**, now "part of Kong" as Konnect Metering & Billing, no public prices [49]. They only
  matter on the Stripe Billing + Tax path, and only if Stripe's own meters fall short
  **(inference)**. Orb was not checked.

---

## Reporting usage from a Worker or Durable Object

Every candidate API is plain HTTPS with JSON or form bodies, so a Worker can call it with `fetch`
and a secret key; no SDK is required **(inference)**. Stripe's official Node SDK has run on Workers
since 2021, using `Stripe.createFetchHttpClient()` and, for webhooks, `createSubtleCryptoProvider()`
with `constructEventAsync` [20]. Its current README does not mention Workers [21]. Paddle's Node
SDK README does not mention Workers either [31].

Call shapes (described, not implemented):

- **Stripe v1:** `POST https://api.stripe.com/v1/billing/meter_events`, form-encoded: `event_name`,
  `payload[stripe_customer_id]`, `payload[value]` (decimals allowed), optional `timestamp`, and
  `identifier`, which Stripe keeps unique "within a rolling period of at least 24 hours" [6][7].
  The `Idempotency-Key` header also works (up to 255 characters, pruned after at least 24 hours)
  [9]. Limits: 1,000 calls/s per account, one concurrent call per customer per meter; on 429,
  back off exponentially [6]. Processing is asynchronous: errors arrive later as
  `v1.billing.meter.error_report_triggered` events, not in the response [6]. Report usage before
  the period's invoice finalizes. A late event can be accepted and still miss the invoice [6].
- **Stripe v2 stream:** create a meter event session (token valid 15 minutes), then
  `POST https://meter-events.stripe.com/v2/billing/meter_event_stream` with up to 100 events per
  request, 10,000 requests/s [6][8].
- **Paddle (beta):** `POST /usage-events`, one event per request (batching is rejected);
  deduplicated on `event_key` + `occurred_at`; returns 202 with a per-event status [26]. The
  platform limit is 240 requests per minute per IP address [28]. Arrears overage goes through
  `POST /subscriptions/{id}/charge` [27].
- **Polar:** `POST /v1/events/ingest`, batched, idempotent on `external_id`, attributed to the
  period it is *received* in [43].
- **Creem:** `POST /v1/events/ingest`, up to 100 events, idempotent on `event_id` [45].

Stripe itself recommends pre-aggregating usage when volumes approach the limits: "accumulate usage
across multiple actions and send a single aggregated event periodically" [6]. On Workers this maps
onto a Durable Object **(inference)**:

- one Durable Object per customer (or per customer and meter) adds up usage in its storage. That
  matches Stripe's limit of one concurrent call per customer per meter [6];
- an alarm flushes the totals every few minutes. Alarms run at least once and retry up to 6 times
  with exponential backoff, and each object holds one alarm at a time [51]. A flush can therefore
  run twice, so each flushed window carries a deterministic identifier, such as customer, meter and
  window start, used as Stripe's `identifier`, Polar's `external_id` or Creem's `event_id`
  [7][43][45];
- flush well before period end. Stripe drops usage that arrives after the invoice finalizes [6].
  Polar counts usage in the period it is received [43], so a late flush shifts usage into the next
  bill;
- gauges such as stored GB need an aggregation that is not a sum, or periodic GB-hour samples that
  are summed. Polar offers average and max [42], Metronome max [5]. Which formula fits is a pricing
  question for #196.

## Lock-in

- **Stripe (merchant = SandClaw).** Stripe exports card numbers, customer emails and metadata as an
  encrypted file to another PCI DSS Level 1 processor on request. It does not export payment
  history or subscriptions; those come from the API or Dashboard, which stay readable while the
  account is open [19]. Card details saved with Link are excluded [19]. Lock-in is therefore the
  billing logic (meters, prices, subscription state), not the cards **(inference)**.
- **Stripe Managed Payments.** The customer's authorization covers Managed Payments only; charging
  the same payment method outside it needs separate consent [17][18]. Customers manage orders and
  card updates on Link, the default payment method cannot be changed through the API [14], and
  Link-saved cards are not exportable [19]. Moving these subscriptions to Stripe Billing + Tax later
  would mean asking customers to re-consent, and possibly to re-enter cards **(inference)**. That
  is the main cost of starting there.
- **Paddle.** Paddle transfers saved payment details to a new provider's PCI-compliant vault
  "within 2 weeks" after security checks; subscriber data is exported from the dashboard [30].
  As MoR, Paddle is the seller of record to the buyer **(inference from MoR role [23])**.
- **Polar.** Its MoR page says you keep the direct customer relationship [39]. No card-export
  procedure was found on the pages read. Ingested events cannot be changed or deleted [42].
- **Lemon Squeezy** shows the platform risk of a small MoR: about four and a half months between
  closing sign-ups and stopping renewals [33][34]. Keep the subscription state and usage ledger in
  SandClaw's own storage, so that a forced move is a re-import and not a reconstruction
  **(inference)**.
- **Usage data** is the part SandClaw can keep portable regardless of provider: when Durable
  Objects aggregate usage before flushing, the ledger exists on SandClaw's side first
  **(inference)**.

## What this does not decide

- **Prices, tiers, free allowances and which meters to bill**: #196.
- **Accounts, identity, entitlements and quota enforcement**, and how billing state maps to them.
- **SandClaw's legal entity and its country.** That decides Managed Payments eligibility [15] and
  which tax registrations apply on the non-MoR path.
- **The implementation** of the metering Durable Object and the webhook handlers; this note only
  describes call shapes.
- **On-premise package licensing and support contracts**, beyond noting that Managed Payments
  excludes human-delivered services [15].
- **The sandbox test** of meter-based prices on a Managed Payments subscription, which decides
  between options 1 and 2 in the Headline. It belongs in its own ticket.

---

## Sources

All read 2026-12-03.

1. Stripe pricing: https://stripe.com/pricing
2. Stripe, Usage-based billing (Metronome landing): https://docs.stripe.com/billing/usage-based
3. Stripe, How usage-based billing works: https://docs.stripe.com/billing/subscriptions/usage-based/how-it-works
4. Stripe, Compare basic usage-based billing and Metronome: https://docs.stripe.com/billing/subscriptions/usage-based/compare-metronome
5. Stripe, How Metronome works with Stripe: https://docs.stripe.com/billing/how-metronome-works-with-stripe
6. Stripe, Record usage for billing with the API: https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api
7. Stripe API, Create a billing meter event: https://docs.stripe.com/api/billing/meter-event/create
8. Stripe API v2, Meter event stream: https://docs.stripe.com/api/v2/billing/meter-event-stream/create
9. Stripe API, Idempotent requests: https://docs.stripe.com/api/idempotent_requests
10. Stripe Tax: https://docs.stripe.com/tax
11. Stripe Tax, File and remit: https://docs.stripe.com/tax/filing
12. Stripe global availability: https://stripe.com/global
13. Stripe, Managed Payments: https://docs.stripe.com/payments/managed-payments
14. Stripe, How Managed Payments works: https://docs.stripe.com/payments/managed-payments/how-it-works
15. Stripe, Managed Payments eligibility: https://docs.stripe.com/payments/managed-payments/eligibility
16. Stripe, Managed Payments tax compliance: https://docs.stripe.com/payments/managed-payments/tax-compliance
17. Stripe, Build a Checkout integration with Managed Payments: https://docs.stripe.com/payments/managed-payments/set-up
18. Stripe, Update a Checkout integration to use Managed Payments: https://docs.stripe.com/payments/managed-payments/update-checkout
19. Stripe, Request a payment data export: https://docs.stripe.com/get-started/data-migrations/pan-export
20. Cloudflare blog, Announcing native support for Stripe's JavaScript SDK in Cloudflare Workers (2021-11-19): https://blog.cloudflare.com/announcing-stripe-support-in-workers/
21. stripe-node README: https://github.com/stripe/stripe-node
22. Metronome pricing: https://metronome.com/pricing
23. Paddle pricing: https://www.paddle.com/pricing
24. Paddle, Which countries are supported: https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle
25. Paddle, When and how do I get paid: https://www.paddle.com/help/manage/get-paid/when-and-how-do-i-get-paid
26. Paddle, Set up usage-based billing: https://developer.paddle.com/build/usage-based-billing/
27. Paddle, Bill for one-time charges: https://developer.paddle.com/build/subscriptions/bill-add-one-time-charge/
28. Paddle API, Rate limiting: https://developer.paddle.com/api-reference/about/rate-limiting
29. Paddle, Metered billing: https://www.paddle.com/billing/metered-billing
30. Paddle, Subscription migration process: https://www.paddle.com/seller-guides/subscription-migration
31. Paddle Node SDK README: https://github.com/PaddleHQ/paddle-node-sdk
32. Lemon Squeezy home page: https://www.lemonsqueezy.com/
33. Lemon Squeezy, Saying goodbye to Lemon Squeezy (2026-11-16): https://www.lemonsqueezy.com/blog/saying-goodbye-to-lemon-squeezy
34. Lemon Squeezy, Migration: Lemon Squeezy is winding down: https://docs.lemonsqueezy.com/migration
35. Lemon Squeezy, Wind-down FAQs: https://docs.lemonsqueezy.com/migration/faq
36. Lemon Squeezy, 2026 update (2026-01-28): https://www.lemonsqueezy.com/blog/2026-update
37. Lemon Squeezy, Usage-based billing: https://docs.lemonsqueezy.com/help/products/usage-based-billing
38. Polar, Fees: https://polar.sh/docs/merchant-of-record/fees
39. Polar, Merchant of Record: https://polar.sh/docs/merchant-of-record/introduction
40. Polar, Supported countries: https://polar.sh/docs/merchant-of-record/supported-countries
41. Polar, Balance and payouts: https://polar.sh/docs/features/finance/payouts
42. Polar, Usage-based billing: https://polar.sh/docs/features/usage-based-billing/introduction
43. Polar, Send events: https://polar.sh/docs/features/usage-based-billing/event-ingestion
44. Creem pricing: https://www.creem.io/pricing
45. Creem, Usage-based billing: https://docs.creem.io/features/usage-based-billing
46. Dodo Payments pricing: https://dodopayments.com/pricing
47. Dodo Payments, Countries eligible for merchant acceptance: https://docs.dodopayments.com/miscellaneous/accepted-countries-and-territories
48. Lago pricing: https://www.getlago.com/pricing
49. OpenMeter pricing: https://openmeter.io/pricing
50. Chargebee pricing: https://www.chargebee.com/pricing/
51. Cloudflare, Durable Objects alarms: https://developers.cloudflare.com/durable-objects/api/alarms/

Not reachable: `https://polar.sh/pricing` returned 404 (the fee figures come from [38]). Not
checked: Orb, FastSpring, and Stripe's Managed Payments marketing page.
