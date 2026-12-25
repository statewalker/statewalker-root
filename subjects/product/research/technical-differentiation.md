# StateWalker: technical differences and what they are worth

Research for the map [Monetization](https://github.com/statewalker/statewalker-root/issues/193), 2026-12-25. The business models are compared in [business-models](business-models.md).
Recommendations, prices and thresholds are proposals, not decisions.

No single feature sets StateWalker apart. The combination does: one application, extended by fragments that share the same files and access rules, that runs unchanged in a browser tab, on a customer’s server or in the cloud. That supports selling on-premise now. It does not yet support an open marketplace, because an installed fragment is trusted with everything in the workspace.

## What is technically different

Five differences matter outside engineering. The last column says how rare each one is among the products compared below.

| Difference | What the code does today | Who else has it |
| --- | --- | --- |
| **Same application on every host** | One codebase runs in a browser tab, on a server and on Cloudflare ([hosts](https://github.com/statewalker/statewalker-platform/blob/main/site/content/runs-everywhere.md)) | Rare. Most products are cloud-only or server-only |
| **Features share one context** | Search, chat, git and viewers work on the same files under the same access rules. A new fragment needs no export or integration | Common inside one vendor’s suite, rare across independent authors |
| **One command for people, programs and agents** | A command is written once and appears as a button, an HTTP route and an agent tool. 18 of the 43 fragments already offer commands to agents | Partly. Others usually declare agent tools separately |
| **An agent never exceeds its user** | Agents act under the user’s narrowed rights. By default reads are allowed, writes ask, administration is blocked ([policy](https://github.com/statewalker/statewalker-platform/blob/main/fragments/org.statewalker.assistant/README.md)) | Figma and Cloudflare OS have comparable limits |
| **Files stay ordinary files** | It works on a local folder, a server directory or an S3 bucket, and keeps history in standard git | Obsidian for notes, QGIS and other desktop tools. Rare in browser products |

## Beside rich applications

These products win on the depth of one tool: a canvas, a photo engine, a spreadsheet. StateWalker cannot match that depth and should not be sold as a replacement. Its opening is the work around the files: finding, asking, versioning, approving, and doing it where the files already are.

| Product | Where it runs | Extensions and agents | What its users value that StateWalker lacks |
| --- | --- | --- | --- |
| **Figma** | Figma’s cloud. Enterprise customers can [keep file content in a region](https://help.figma.com/hc/en-us/articles/15643274574871-Enable-localized-file-hosting), but not comments, plugins or AI chats | [Sandboxed plugins](https://developers.figma.com/docs/plugins/how-plugins-run); agents [write to the canvas](https://developers.figma.com/docs/figma-mcp-server/write-to-canvas) within [the user’s rights](https://www.figma.com/blog/how-we-secure-figmas-multiplayer-agent-platform/) | Live co-editing, a canvas, a large community |
| **Adobe Creative Cloud** | Desktop applications on local files | Outside agents will edit native files on the user’s machine; [private beta early 2027](https://thenextweb.com/news/adobe-mcp-integrations-photoshop-premiere-ai-agents) | Professional editing engines |
| **Microsoft Office** | Windows, Mac, iPad and web | Add-ins are web apps their [publisher must host](https://learn.microsoft.com/en-us/office/dev/add-ins/overview/office-add-ins); Copilot agents that use them are [in preview](https://learn.microsoft.com/office/dev/add-ins/design/agent-and-add-in-overview) | Full document fidelity. StateWalker edits Word files, and only displays Excel and PowerPoint |
| **Notion** | Notion’s cloud, with [pages kept offline](https://9to5mac.com/2025/08/20/notion-offline-mode/) | Shared agents have their own rights, so people [may reach information they could not open themselves](https://www.notion.com/help/custom-agents-security-features) | A polished editor and databases |
| **Maps: QGIS, Felt, CARTO** | [Desktop for QGIS, browser and cloud for the others](https://geolibre.app/comparison) | QGIS has thousands of plugins; CARTO offers agents over the customer’s own warehouse | Map engines and spatial analysis. StateWalker has none |
| **Data tools: Tableau, Power BI** | Vendor cloud or the customer’s server (Tableau Server, Power BI Report Server) | Tableau’s agent access is [read-only, Power BI’s can change models](https://www.gooddata.ai/resources/mcp-in-analytics-vendor-capabilities-and-architectural-differences/) (January 2026) | Data engines, connectors, governed metrics |

**Agent access is becoming standard.** Figma has it, Microsoft is previewing it and Adobe has announced it. “Works with AI agents” will not distinguish StateWalker for long. “The agent works on your files, on your machine, across all your tools” still can.

## Beside the closest platforms

Cloudflare OS is the nearest competitor and the one to watch. It is open source, has had about 40 contributors, and aims at the same buyer: a company that wants agents and small applications under its own control.

| Platform | What it shares with StateWalker | Where it is ahead | Where StateWalker is ahead |
| --- | --- | --- | --- |
| **[Cloudflare OS](https://github.com/cloudflare/cloudflare-os)** (August 2026) | Agents, small applications, the same underlying technology | Each application is sandboxed. Agent writes queue for later approval. About 20 connectors | Works on local folders and Office files. Built to run on the customer’s own server; their production setup outside Cloudflare is marked “[coming soon](https://raw.githubusercontent.com/cloudflare/cloudflare-os/main/README.md)” |
| **Nextcloud** | Files, applications and an [assistant with agent access](https://docs.nextcloud.com/server/33/admin_manual/ai/app_context_agent.html) on the customer’s server | Mature, with [published prices](https://nextcloud.com/Pricing/) of €53 to €205 per user a year | Starts in a browser with no server |
| **Obsidian** | Local files extended by plugins | A large plugin community and a simple product | Access rules, several users, agent limits. Obsidian [cannot restrict what a plugin does](https://obsidian.md/help/plugin-security) |
| **VS Code, Theia** | An application assembled from extensions | Marketplace, signing, tools for authors, a stable API ([your own comparison](https://github.com/statewalker/statewalker-platform/blob/main/site/content/compared.md)) | Each fragment has its own storage; one command serves people and agents |
| **Sandstorm** (2014–2017) | Self-hosted applications with platform-level access control | [Stronger isolation](https://sandstorm.io/how-it-works): one container per document | Starts in a browser, and includes AI agents |

**Sandstorm is the warning.** It had a comparable vision and strong security, and its founder reported that “[almost no one has purchased Sandstorm for Work, despite hundreds of trials](https://sandstorm.io/news/2017-02-06-sandstorm-returning-to-community-roots)”. He blamed an immature product and underestimated enterprise sales. The same person, Kenton Varda, [announced Cloudflare OS](https://x.com/KentonVarda/status/2084990333721415721).

## What buyers perceive

Buyers do not perceive fragments, Durable Objects or isomorphism. They perceive a result, and some differences have no visible result at all. The ratings are my judgment, to be tested in the pilots.

| Technical difference | What a customer notices | Commercial weight |
| --- | --- | --- |
| **Same application on every host** | “I tried it in five minutes, and the same thing now runs on our server” | High: shortens the trial and makes on-premise a normal option |
| **Files stay ordinary files** | “Nothing was uploaded, and we can leave whenever we want” | High for confidential documents, low elsewhere |
| **Agent limits and approvals** | “The assistant cannot open what I cannot, and asks before it changes anything” | High for the person who signs, invisible to daily users |
| **Features share one context** | “I did not have to connect five tools” | Medium: felt after weeks of use, hard to show in a demo |
| **One command for all callers** | Nothing | Low for customers; it lowers your cost of adding features |

“Nothing was uploaded” is only true with a local model. With a hosted model, the passages used for an answer are sent to it, and the offer must say so.

**Control over data opens the door but does not raise the price.** Bitkom surveyed 603 German companies with 20 or more employees in 2026 ([Cloud Report](https://www.bitkom.org/sites/main/files/2026-09/bitkom-study-report-cloud-report-2026-en.pdf)):

- 95% call trust in security, data protection and compliance essential when choosing a cloud provider.
- 37% would accept some drawback in exchange for a cloud kept in Germany and protected from foreign authorities.
- 14% would accept missing features, and 12% a price 10 to 20% higher.

So “your data stays with you” gets SandClaw onto the shortlist. The application then has to win on the quality of its answers, at a normal market price.

## Impact on commercialization

The technology favours on-premise and a free browser version first, with an open marketplace last.

| Way to sell | What the technology gives | What blocks it today | Verdict |
| --- | --- | --- | --- |
| **Free browser application** | It runs on the user’s own device, so a free user costs almost nothing to serve | People need their own model key or a local model | Use as the trial |
| **On-premise** | The customer tries and installs the same code | Chat, the base of the first offer, passes its tests on servers but lacks the Team view for shared use ([#695](https://github.com/statewalker/statewalker-platform/issues/695)). Installation and backup guides are missing ([#696](https://github.com/statewalker/statewalker-platform/issues/696)) | Sell first |
| **Managed service** | The same code again, one instance per customer | Operations have to be built; little sets it apart from other hosted assistants | Offer to customers who do not want a server |
| **Curated catalogue** (your fragments and chosen partners’) | Fragments can be [installed while an application runs](https://github.com/statewalker/statewalker-platform/blob/main/docs/reference/run-time-loading.md) | No catalogue; no licence or payment check found in the code | Second step, sold by contract |
| **Open marketplace** | The packaging format exists, with a content hash per part | An installed fragment can read all files and act as the people using it. There is no publisher signature or review, and the interfaces are still changing | Not yet |

**The marketplace limit is a design decision, not a bug.** The [November decision](../../../docs/adr/2026-11-19-code-kinds-and-trust.md) treats every installed fragment as trusted and sends untrusted code to a separate sandbox. This suits a catalogue you control. Selling strangers’ fragments would need one of two changes:

- **Review and sign** every fragment, as an app store does. This costs people’s time.
- **Sell sandboxed applications** rather than fragments. This is safer, but they lose the shared context that makes fragments valuable.

**Paid fragments are also easy to copy.** The part that runs in the browser is delivered to the user, and the platform is MIT-licensed. Charge for updates, support, hosted parts and the right to use, not for secrecy.

### What to say, and what to avoid

- **Say:** “An assistant for your firm’s documents. Try it in your browser on one folder, then run the same application on your own server.”
- **Avoid:** “an alternative to Figma, Office or Notion”. It invites a comparison StateWalker loses.
- **Avoid:** “an AI platform with agents”. Cloudflare OS says the same, for free.

### What would strengthen the difference

1. Let a whole firm share one Chat on its own server, with a rehearsed installation ([#695](https://github.com/statewalker/statewalker-platform/issues/695), [#696](https://github.com/statewalker/statewalker-platform/issues/696)). This is the central promise, and shared use is the part still missing.
2. Answer from PDF and Office files, which the first offer depends on ([#321](https://github.com/statewalker/statewalker-platform/issues/321), [#693](https://github.com/statewalker/statewalker-platform/issues/693)).
3. Let agents queue changes for one later approval, as Cloudflare OS does. Buyers can see and understand this feature.
4. Leave third-party isolation until a partner asks to sell a fragment.

## Sources and checks

- **Run for this document, on [commit a8e8031](https://github.com/statewalker/statewalker-platform/commit/a8e8031ba592f09a8fde33e962ca119fd4cbad9c):** the template application passed its full scenario on Node, workerd, CellB and in a browser. The tests of the assistant, agents and sandbox fragments passed. So did Chat’s, which run its agent sessions on workerd and CellB with a scripted model. No real model, no real customer documents and no Cloudflare deployment were tried.
- **Read, not run:** everything else about StateWalker, from its code and documentation.
- **External pages** are linked where used and were read on December 25, 2026, some as stored copies. The announcement on X was seen in search results only. The maps comparison is published by GeoLibre and the data-tools comparison by GoodData, both competitors in their field.
- **The Cloudflare OS strengths** come from your [December 22 comparison](../../platform/research/cloudflare-os-and-camelai-compared.md).
- **The products compared** are my selection, since none were named: the rich applications from your request and the platforms closest to the code.
- **The Bitkom survey** covers Germany and cloud services. No equivalent for France, or for firms of 10 to 20 people, was looked for.
