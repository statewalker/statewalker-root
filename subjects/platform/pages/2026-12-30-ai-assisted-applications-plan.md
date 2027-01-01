# AI-assisted applications on the platform: plan

> Dec 30, 2026. Kept copy of [the live page](https://claude.ai/artifact/KvQd5EoNKHcyPRN5ZDQ8gq), taken 2027-01-01.

Most of what NotebookLM, DeepWiki and LLM wikis need already exists as fragments. The largest gap is one shared idea: a chosen set of documents that a chat, an answer and a written page all rest on. This plan adds it as one new fragment, and builds the three applications on it.

## The three applications, and what we have for them

|  | What it does | What we have | What is missing |
| --- | --- | --- | --- |
| **NotebookLM** (now Gemini Notebook) | A chat that rests on the documents you chose, with citations; reports, quizzes, mind maps and slides made from them | Search, reading of Office files and PDF, chat, cited answers from a folder | Choosing the documents, a summary of each, adding a web page, the outputs, opening a citation at its place |
| **DeepWiki** | A wiki written from a code repository, with diagrams and links to the code; other agents ask it over MCP | A written wiki whose every sentence is checked against its source, git, MCP | Code read by functions and classes, diagrams, citations of lines at a commit |
| **LLM wiki** | Documents go in, the model keeps an interlinked wiki; good answers are filed back; it is checked for contradictions and gaps | The same written wiki, contradictions, pages that follow their files; [#1180](https://github.com/statewalker/statewalker-root/issues/1180) adds notebooks, charts and filed answers | New topics from new documents, a log, a check for orphan pages and missing links |

The three are one shape: chosen documents, an index, a model, and results that cite the documents and stay up to date. So they share fragments, and differ in their layout and recipes.

## How agents work today

- **Commands** are the agent’s tools, under Allow, Ask or Block for each member. With more than 20, the agent finds them by searching.
- **MCP** works in one direction: outside agents use our commands. Ours can’t use an outside server yet, although statewalker-ai already has the gateway for it.
- **Shell**: it is already there. Every turn has a `bash` tool over the project’s files, run inside the runtime and not on a machine. It doesn’t know our commands or indexes, and to it a Word file is only bytes. I read this in the code and its tests, and did not try it with a real model.
- **Search** finds by words, parts of words, meaning and pattern, with no outside service. The agent gets no strategy for using it.
- **Editors**: an agent reads every format, and changes only text.

| Format | A person | An agent today | Planned |
| --- | --- | --- | --- |
| Markdown, text, code, notebooks | edits | reads, writes; editing a part comes with [#1174](https://github.com/statewalker/statewalker-root/issues/1174) |  |
| Word | edits | reads | changes words, lists, tables; makes a new one ([#1193](https://github.com/statewalker/statewalker-root/issues/1193)) |
| Excel, CSV | reads | reads | sets cells and formulas, adds rows ([#1194](https://github.com/statewalker/statewalker-root/issues/1194)) |
| PowerPoint | reads | reads | changes a slide’s words ([#1194](https://github.com/statewalker/statewalker-root/issues/1194)) |
| PDF | reads | reads, with scans recognized | stays read only; a citation opens at its page ([platform#321](https://github.com/statewalker/statewalker-platform/issues/321)) |

## What to add

**A strategy for search and summaries** ([#1188](https://github.com/statewalker/statewalker-root/issues/1188), [#1189](https://github.com/statewalker/statewalker-root/issues/1189)). An agent goes from cheap to costly, and stops as soon as it can answer:

1. What is there: names and summaries of the documents.
2. Where it is: one search by words and meaning, short extracts only.
3. What it says: the sections found, with their neighbours.
4. Exact names or numbers: a pattern.
5. A second search with other words, at most three in all.
6. A whole document, only when it is short.

Summaries are made by a fast model when a file changes, kept by its content, and never cited as a source. Each part is kept only if it improves a measure: about 40 fixed questions, with the share of right sections found and the tokens read. The code that rewrites a question and reorders results already exists in statewalker-search, unpublished; the measure decides whether we use it.

**Two models and a limit** ([#1186](https://github.com/statewalker/statewalker-root/issues/1186), [#1187](https://github.com/statewalker/statewalker-root/issues/1187)). Today there is one model, answers are short, and nothing records the cost. Reading a folder needs a fast model and a monthly limit.

**Our commands in the shell** ([#1190](https://github.com/statewalker/statewalker-root/issues/1190)). `search … | jq … | grep …` in one step, instead of one request to the model for each call. It starts with a prototype and a measure. A shell on the real machine is left out: it exists only on a Node host, and no access rule holds there.

**Outside MCP servers** ([#1191](https://github.com/statewalker/statewalker-root/issues/1191)) and **skills** ([#1192](https://github.com/statewalker/statewalker-root/issues/1192)), which our code declares today and never uses.

**Collections** ([#1195](https://github.com/statewalker/statewalker-root/issues/1195)), the one new fragment. A collection is a small file that names documents. A chat that rests on it can’t read anything else, by its rights and not by an instruction.

**The model for users’ own code** ([#1201](https://github.com/statewalker/statewalker-root/issues/1201)). A script or a notebook asks the owner’s model, with a permission and a limit. This is what lets someone write their own AI application here.

## Cloudflare OS and Cloudflare’s agent APIs

We need neither as a base, and should take ideas from both.

|  | What it is | Use for us |
| --- | --- | --- |
| **Agents SDK** (`agents`, MIT) | Durable runs, sub-agents and sessions on Durable Objects | We have it already: Flue 2, under statewalker-ai, runs on it |
| **Think** (`@cloudflare/think`) | A complete chat agent on that SDK and Vercel’s AI SDK, marked experimental | No: it would be a second agent stack beside Flue and pi |
| **Code Mode** (`@cloudflare/codemode`) | The model writes a script that calls the tools, run in an isolate | The idea, compared in the shell prototype. Our scripts are close to it |
| **Cloudflare OS** (Apache-2.0) | A whole workspace: agents, small apps, guarded connections. Early access | Ideas: changes gathered and approved together, and access given one resource at a time. We already [compared it](https://github.com/statewalker/statewalker-root/blob/main/subjects/platform/research/cloudflare-os-and-camelai-compared.md) on December 22 |

Flue 3 moves to pi’s own durable engine and is still a beta. It has a draft pull request in statewalker-ai, and nothing in this plan waits for it.

## How it fits together

![Four applications rest on one new fragment, collections (The layers · blue is new)](2026-12-30-ai-assisted-applications-plan/01-four-applications-rest-on-one-new.webp)

An application is a list of fragments with a layout, so each of the four is little work once the fragments under it are there.

## The work, in order

The spec is [#1185](https://github.com/statewalker/statewalker-root/issues/1185). Tickets in one step can be worked side by side.

| Step | Tickets | Waits for |
| --- | --- | --- |
| 1. The base | Two models [#1186](https://github.com/statewalker/statewalker-root/issues/1186), search strategy and its measure [#1188](https://github.com/statewalker/statewalker-root/issues/1188), shell prototype [#1190](https://github.com/statewalker/statewalker-root/issues/1190), Word changes [#1193](https://github.com/statewalker/statewalker-root/issues/1193), outside MCP servers [#1191](https://github.com/statewalker/statewalker-root/issues/1191) | nothing |
| 2. Collections | Spending limit [#1187](https://github.com/statewalker/statewalker-root/issues/1187), collections [#1195](https://github.com/statewalker/statewalker-root/issues/1195), Excel and slides [#1194](https://github.com/statewalker/statewalker-root/issues/1194), skills [#1192](https://github.com/statewalker/statewalker-root/issues/1192) | step 1, and pull requests of the scripts, the LLM wiki and the Code studio agents |
| 3. Research application | Summaries [#1189](https://github.com/statewalker/statewalker-root/issues/1189), web pages and e-books [#1196](https://github.com/statewalker/statewalker-root/issues/1196), outputs [#1197](https://github.com/statewalker/statewalker-root/issues/1197), the application [#1198](https://github.com/statewalker/statewalker-root/issues/1198) | step 2, filed answers [#1183](https://github.com/statewalker/statewalker-root/issues/1183) |
| 4. The others | Wiki of a repository [#1199](https://github.com/statewalker/statewalker-root/issues/1199), a wiki that is kept [#1200](https://github.com/statewalker/statewalker-root/issues/1200), the model in scripts [#1201](https://github.com/statewalker/statewalker-root/issues/1201) | step 2, the LLM wiki |

The research application comes first because the others reuse what it needs. The wiki of a repository needs less and could go before it.

Left out for now: audio and video overviews (they need a speech provider), generated pictures, Python, and a shell on a real machine.

## Existing plans and issues

The LLM wiki ([#1180](https://github.com/statewalker/statewalker-root/issues/1180)) and the agents in Code studio ([#1171](https://github.com/statewalker/statewalker-root/issues/1171)) keep their tickets, and point to this plan. Both threads know where the work meets.

| Issue | What changed |
| --- | --- |
| [platform#322](https://github.com/statewalker/statewalker-platform/issues/322), summaries and longer queries of the wiki | Search by meaning exists now; the rest moved to #1188 and #1189 |
| [platform#321](https://github.com/statewalker/statewalker-platform/issues/321), PDF citations by page | Half done; what is left covers every viewer |
| [platform#320](https://github.com/statewalker/statewalker-platform/issues/320), models in the browser | Rewritten for statewalker-ai, after #1186 |
| [platform#388](https://github.com/statewalker/statewalker-platform/issues/388), limiting a chat | Now the base of collections |
| [platform#390](https://github.com/statewalker/statewalker-platform/issues/390) and [#391](https://github.com/statewalker/statewalker-platform/issues/391), gaps with cellb.dev | Split among newer tickets; what remains is named |
| [platform#490](https://github.com/statewalker/statewalker-platform/issues/490), approvals and Stop | One of three points is done |
| [platform#457](https://github.com/statewalker/statewalker-platform/issues/457), the wiki’s indexing | Closed: the code it describes is gone |
| [#868](https://github.com/statewalker/statewalker-root/issues/868), [#870](https://github.com/statewalker/statewalker-root/issues/870), retiring older chat apps | No longer blocked |

## Sources

Our side is read from the code of statewalker-platform, statewalker-ai and statewalker-search on December 30; nothing was run for this plan.

- NotebookLM: [sources](https://support.google.com/gemininotebook/answer/16215270?hl=en), [limits](https://support.google.com/notebooklm/answer/16213268?hl=en), [new outputs in March 2026](https://workspaceupdates.googleblog.com/2026/03/new-ways-to-customize-and-interact-with-your-content-in-NotebookLM.html)
- DeepWiki: [how it works](https://docs.devin.ai/work-with-devin/deepwiki.md), [its MCP server](https://docs.devin.ai/work-with-devin/deepwiki-mcp.md)
- LLM wiki: [Karpathy’s description](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- Cloudflare: [Cloudflare OS](https://github.com/cloudflare/cloudflare-os), [Project Think](https://blog.cloudflare.com/project-think/), [Think’s documentation](https://github.com/cloudflare/agents/blob/main/docs/think/index.md)
- Flue on the Agents SDK: [our note on Flue](https://github.com/statewalker/statewalker-root/blob/main/subjects/platform/research/flue-and-queues.md)
