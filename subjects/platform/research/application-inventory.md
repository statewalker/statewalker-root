# Which applications does the ecosystem have, and how do they move onto the platform?

Research for `statewalker/statewalker-root#761`. Read on 2026-12-14. Repositories and commits
read: statewalker-platform `66c5ca0` (its `apps/`, `apps/platform-model/` with `ARCHITECTURE.md`,
`README.md`, `NOTES.md`, `apps/*.ts`), sandclaw `01a2196`, httpeers `2a83ddf`,
statewalker-shell-theia `720dd78`, statewalker-sandbox `8d4ee59`, cellb.dev `89e32d8`,
statewalker-fsm `90f8002`, webrun-vcs `0907d3c7`, webrun-sites `ceaf02c`, statewalker-knowledge
`d84223c`, statewalker-db `f98f18b`, statewalker-ai `e6b55d8`, statewalker-shell-react `a621be2`,
and this repository at `48ab893` (`docs/projects.md`, `repos.json`, `subjects/subjects.json`,
`docs/refactoring/README.md`, the ADRs named below, the open tickets). Two sources could not be
read: **statewalker-sites** (private, the clone asks for credentials) and **`sandclaw-ai`** (the
clone of `sandclaw-ai/sandclaw` asks for credentials, and the session cannot list the
organisation's repositories). "Last change" is `git log -1 --format=%cs -- <path>` in each clone;
many recent dates are dependency bumps, noted where they hide an older last real change.

The goal comes from the ADR
[prototype-is-the-platform](../adr/2026-12-14-prototype-is-the-platform.md): `apps/platform-model`
is the platform's code base, and the ecosystem's applications move onto it as fragment apps
(an application is plain data, `{ id, version, title, fragments, branding, settings }`, in
`apps/platform-model/apps/*.ts`, run as app runtimes on Node, workerd, CellB and CellB in
Chromium). The four groups proposed are **platform demo** (statewalker-platform `apps/`),
**product** (SandClaw, ADR
[blocks-sandclaw-and-managed-services](../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md);
promotion on the map #193), **library example** (stays in its project) and **archive**. External
candidates to port are listed separately in [apps-to-port](apps-to-port.md) and are not repeated
here. This note proposes; #762 decides.

## What the prototype offers today

The yardstick for "already has an equivalent" and for the gaps below, from
`apps/platform-model/README.md` and `NOTES.md`:

- **Has:** the registry of adapters and commands with typed tokens; Workspace / Project /
  Resource handles; fragments with server halves as Durable Objects; a catalog of two
  applications, `notesApp` (files, l10n, workbench, markdown, explorer, pdf) and `filesApp` (the
  same plus portable-text, image, s3); fragments installed and removed while a runtime runs;
  profile, settings by scope and the vault; storages per host (`sqlite`, `node`, OPFS, a picked
  folder, S3); the UI as view objects sent as A2UI to a React page (DockView, shadcn, phone
  width, dark mode); four languages; the edge with Biscuit tokens and an authorizer in the
  runtime; commands declaring `access` and `expose` (agent, mcp); an MCP server per runtime
  (`src/hosts/mcp.ts`); the edge across HTTPeers (`src/hosts/peers.ts`).
- **Does not have** (`NOTES.md`, "Open, not answered here", plus what is absent from `src/`):
  - versioned fragment archives, upgrades and migrations (`src/model/catalog.ts`: "In the real
    platform the catalog is versioned archives"; here everything is bundled, one version each);
  - identity reaching handles (#704);
  - client attach (#739);
  - natures, builders and history as project-level providers (#706);
  - changes made outside the runtime (a watcher on mounted folders);
  - dialogs that survive a sleep;
  - server halves working with a secret while no page of the user is connected;
  - agent sessions on a model, an Allow/Ask/Block policy with approvals, agent plugins **(inference: no
    such code in `src/` or `fragments/`; "agent" there means a second view connection or an MCP
    client)**;
  - untrusted-code sandboxes (no iframe or broker code found);
  - tasks or host jobs (no alarm code found);
  - Move between hosts;
  - `wrangler dev` and `celld dev` launches (it runs workerd directly and CellB).

## 1. Inventory

Columns: what it shows; stack; last change (state); platform features it needs; the prototype's
equivalent; proposed group, with the reason. "Infrastructure" marks deployables that are not
user applications and are not candidates for a fragment app.

### statewalker-platform (`apps/`, subject platform)

| App | What it shows | Stack | Last change | Needs | Prototype equivalent | Proposed group |
|---|---|---|---|---|---|---|
| `apps/notes` | The shell and fragment lifecycle: workbench chrome, settings, en/fr, brand light/dark, three device modes, A2UI surfaces, host services, vault (password or passkey); `notes-export` installed, upgraded, removed live; server halves on CellB (browser, Node), `wrangler dev`, `celld dev`; discovery, HTTP and MCP endpoints, Move, tasks and host jobs; fragments `notes`, `notes-export`, `surfaces`, `jobs-demo`, `lunora-todos` | React; kernel family packages; app-shell; CellB | 2026-12-12, active | server halves, vault, archives and upgrades, tasks/jobs, Move, MCP, discovery, device modes | `notesApp` (`apps/platform-model/apps/notes.ts`) has the same name but covers only notes as files with a Markdown editor and PDF; the lifecycle features are not there | **Platform demo**: it is the demo of the shell and lifecycle; it migrates by rebuilding its fragments on the model, the gaps above being what it needs |
| `apps/template` | The smallest app: a brand and one fragment, `hello` (a view, a `greet` command, a server half counting greetings in SQLite) | app-shell, CellB | 2026-12-11, active | a server half, an app definition, the launch configurations | none: no `hello` fragment, and no "copy this folder" path, since `apps/platform-model` is outside the pnpm workspace | **Platform demo**: the starting point for new apps; it needs a way to start an app on the model, which depends on the split (#759) |
| `apps/files` | The Theia prototype rebuilt from fragments: Explorer over storages, editors by MIME (text, Markdown, PortableText, image), workbench chrome, S3 with keys in the vault | React, kernel family, app-shell, CellB | 2026-12-09, active | storages, editors, vault, S3 server half | **Yes**: `filesApp` (`apps/files.ts`), "at par with apps/files" (`README.md`, NOTES §16), with PDF and four languages more | **Platform demo**, replaced by the prototype's `filesApp`; the current folder is then archived (see §4). #621's fragment split (`fragment-files`, editors, `fragment-s3`) applies to the prototype's fragments |
| `apps/assistant` | Agent sessions on a fake model, tools only from agent-exposed commands, Allow/Ask/Block, approvals and `ask-user`, a server half's own surface (`tally`), agent plugins (`planner`), a model proxy holding the provider key | React, kernel family (`system.agents`, `system.security`), CellB | 2026-12-08, active | agents, policy and approvals, vault secrets delivered to a server half, A2UI from server halves | none (no agent sessions in the prototype) | **Platform demo**: it is the agents demo; the platform needs agents anyway, for chat-mini and for the harness link |
| `apps/sandbox` | Untrusted code in an iframe on a random origin with its own CellB, reaching the system only through a broker; grant (one folder, commands, proxied network) shown and empty by default | kernel, CellB, `system.security` | 2026-12-11, active | sandboxing, capability grants | none | **Platform demo**: ADR `2026-11-19-code-kinds-and-trust` puts untrusted code in sandboxes; Biscuit attenuation in the prototype is the natural grant format **(inference)** |
| `apps/platform-model` | The platform itself, with its three app definitions (`apps/notes.ts`, `apps/files.ts`) and the host's catalog (`apps/catalog.ts`) | React page, shadcn, DockView, Rolldown, CellB, workerd | 2026-12-14, active | (the provider) | (itself) | Not an application: the code base. `catalog.ts` is the host's list of what it runs, not an app |

### sandclaw (subject product; moves to `sandclaw-ai`, ADR blocks-sandclaw)

| App | What it shows | Stack | Last change | Needs | Prototype equivalent | Proposed group |
|---|---|---|---|---|---|---|
| `apps/chat-mini.app` (+ `chat-mini.chat`, `chat-mini.chat-react`, `packages/app-shell`) | A browser chat with an AI agent (remote providers or local in-browser models), a file explorer, viewers (Markdown, image, PDF, video), and self-indexing wikis (each top-level folder) the agent searches | React, Vite, AI SDK, `ai-agent*`, `ai-local-models*`, the statewalker-shell-react stack (`shell.*`, `workspace.*`, `explorer.*`, `mime.*`), `wiki.core`, sandclaw's private `app-shell` | 2026-11-15; the chat libraries and app-shell 2026-10-05 | agents and models, files and storages, viewers, search/indexing (wiki), vault for keys | partial: the files, explorer and viewers are in `filesApp`; no chat, agents, wiki | **Product** (SandClaw's "LLM chat" and "wiki" prototypes in the ADR). On the platform it becomes `filesApp`'s fragments plus a chat fragment and a wiki fragment. Its current shell (statewalker-shell-react, to be archived by #245) has no future, so it moves or stays frozen **(inference)** |
| `apps/wiki-viewer.app` | Server-rendered viewer of wiki reports and live wiki questions with citations, opening cited sources (PDF at a page) | HonoX, React islands, `wiki.core`, Node FilesApi | 2026-10-05, stale | files, search, a server (Node) | none | **Product**, folded into the wiki fragment as its views (a server half for live queries); the standalone HonoX app is then an archive candidate |
| `apps/ui-protos.app` | A Storybook of SandClaw screen variants with design notes | React, shadcn, Storybook, `file-mounts.core`, `file-panels.core` | 2026-10-13, stale | none (static) | not applicable (design studies) | **Archive**, or kept as a design reference in `sandclaw-ai`. It is not an application; its explorer and panel designs are now in the prototype's explorer (open question, §3) |
| `apps/peershare.app` (+ `peershare.share`, `peershare.share-react`) | Share a local HTTP service with invited peers: Sharer hub page and Guest viewer, each service in its own session origin | React, `httpeers-share`, `webrun-http-browser`, the session-shell client | 2026-11-14 (libraries 2026-11-16) | peers (HTTPeers), invitations (Biscuit), session origins | partial: the edge across HTTPeers (NOTES §23), not sharing or invitations | **Product** (named in the ADR). Whether it becomes a fragment app or stays a standalone page is open (§3) |
| `apps/peershare.help` | PeerShare's help site (Astro), at peershare.httpeers.net/help | Astro | 2026-11-15 | none | not applicable | Goes with PeerShare; a site, not an app |

### httpeers (subject network)

| App | What it shows | Stack | Last change | Needs | Prototype equivalent | Proposed group |
|---|---|---|---|---|---|---|
| `apps/llm-chat` | A chat for any OpenAI-compatible API; `mesh.html` configures it from the mesh hub's `openapi.json` | React, assistant-ui, httpeers member/join | 2026-10-05, stale | a model endpoint, peers | none | **Library example** for `mesh.html` (mesh service discovery), its chat part superseded by assistant and chat-mini **(inference)**; archive if httpeers' docs already cover discovery |
| `apps/demos` | Four pages forming one mesh: hub (invitations as QR), images (provider), app (consumer, opens a peer's app in a session origin), proxy | httpeers libraries, Vite | 2026-11-26 | peers | not applicable | **Library example**: the deployed demonstration of the libraries |
| `apps/session-shell` | The static shell of every `{name}.p.httpeers.net` session origin | ServiceWorker, `webrun-http-browser` | 2026-12-08 | none | not applicable | Infrastructure, stays |
| `apps/relay`, `apps/hub`, `apps/sites`, `apps/appliance-prepare` | libp2p circuit relay; Node hub daemon with admin UI ("local door"), LLM module; static-site host for `*.httpeers.net`; LLM appliance configuration tool | Node, Hono, libp2p | 2026-11-26, 2026-12-08, 2026-12-01, 2026-10-05 | none | not applicable | Infrastructure, stays. Relays and hubs are listed as **managed services** in the SandClaw ADR, so the hub's admin UI is a candidate for a SandClaw console later **(inference)** |

### statewalker-shell-theia (subject platform)

| App | What it shows | Stack | Last change | Needs | Prototype equivalent | Proposed group |
|---|---|---|---|---|---|---|
| `app` (+ 12 `packages/theia-*`) | Browser-only Theia 1.76 over FilesApi mounts (browser, memory, folders, S3), vault, Markdown with preview and outline, image and PDF viewers, file panels; mesh membership (join, peers, invitations), an outside-origin proxy, a chat with the mesh's LLM | Eclipse Theia, shadcn, httpeers | `app` 2026-11-16, `packages` 2026-11-15; every later commit is a lockfile bump (#70–#74) | storages, editors, vault, peers, chat | **Yes** for the files part: `apps/files` is "the browser-only Theia prototype rebuilt from fragments", and `filesApp` is at par with `apps/files`. No equivalent of the mesh, proxy and chat packages | **Archive** once its unique features are covered or recorded (§4) |
| `protos/p1`–`p7` | One question each about browser-only Theia (p6: a VS Code extension) | Theia | 2026-11-15 (p2 2026-09-25) | none | not applicable | Archive with the repository |

### statewalker-sandbox (subject process; being dissolved, `docs/refactoring/README.md` phase 2)

None of these is a user application of the platform. Each already has a destination in the
refactoring plan; the proposal only adds whether the platform should take something from it.

| App | What it shows | Last change | Refactoring plan destination | Proposed group |
|---|---|---|---|---|
| `notes-demo` | React notes served without a bundler by `webrun-modules-build` | 2026-10-05, stale | `webrun-sites/examples/` | **Library example** (of no-bundle serving, not of notes); a third "notes" next to two platform ones |
| `fm-protos` | File-manager ladder (21 rungs) | 2026-11-15 | `sandclaw/protos/` | **Archive**: superseded by the prototype's explorer and the files commands **(inference)** |
| `mvc-blueprint-00`…`03` | MVC blueprint TODO apps | 2026-11-15 (03: 2026-10-05) | `statewalker-shell-react/examples/blueprints/` | **Archive**: superseded by the platform model; their destination (shell-react) is itself to be archived (#245) |
| `byok-config-prototype` | Throwaway UI for editing an LLM connections file | 2026-10-05, stale | `statewalker-shell-react/protos/` | **Archive**: the model proxy's secrets in the vault and settings (apps/assistant) replace it; same destination problem as above |
| `pdf-portabletext-prototype` | In-browser PDF to PortableText, with a corpus | 2026-11-14 | `statewalker-search/protos/` | **Library example**; the prototype's `pdf` and `portable-text` fragments make "PDF to Portable Text" a natural fragment later (the ADR's "PDF tools") **(inference)** |
| `html-pdf-cdp` | Print HTML to PDF over CDP (Kitesurf or any browser) | 2026-11-14 | not listed | Library example (cellb.dev); a "print to PDF" server half candidate |
| `tesseract-do` | Tesseract OCR in Durable Objects on wrangler, cellb, celld | 2026-11-16 | not listed (cellb.dev has `examples/tesseract-ocr`) | Library example; duplicate of cellb.dev's example, archive the sandbox copy |
| `kitesurf-cellb` | Cloudflare's Kitesurf Worker on CellB in Node | 2026-11-27 | `cellb.dev/examples/kitesurf` | Library example |
| `openai-proxy.app` | OpenAI v1 proxy in front of llama.cpp | 2026-10-05, stale | `statewalker-ai/apps/` | Infrastructure (the AI appliance); overlaps httpeers' LLM appliance |
| `peershare-protos`, `peershare-ui-protos` | PeerShare ladder and UI Storybook | 2026-11-16, 2026-10-30 | next to the PeerShare apps | Go with PeerShare to `sandclaw-ai` (protos) |
| `httpeers-stack`, `httpeers-protos`, `httpeers-lib-protos`, `httpeers-shell-protos` | Reference deployment and ladders of httpeers | 2026-11-15, 2026-10-05, 2026-11-16, 2026-10-06 | `httpeers/protos/` or delete | Library examples / archive, as the plan says |
| `vcs-protos` | webrun-vcs / webrun-sync feasibility (X0–X18) | 2026-11-16 | `webrun-vcs/protos/` | Library example (protos) |

### cellb.dev (subject cellb)

| App | What it shows | Stack | Last change | Needs | Prototype equivalent | Proposed group |
|---|---|---|---|---|---|---|
| `apps/sandbox` | A full-stack app from a local folder (`wrangler.jsonc` + an HTML app) built and run in the tab on CellB; Publish to a hub; live at sandbox.cellb.dev | Astro, shadcn, CellB, webrun-bundler/builder/modules, Astro builder, notebooks, webrun-vcs, httpeers | 2026-12-09, active | storages (local folder, OPFS), builders, VCS history, peers, a code editor | none (the prototype has no builders: #706) | **Product** candidate (SandClaw's "code studio"; `subjects/product/research/monetization-strategy.md` once proposed it as the single product), or it stays CellB's showcase. Not the same thing as statewalker-platform's `apps/sandbox` despite the name |
| `apps/sandbox-hub` | The sandbox mesh's hub (identity, invitations, relay reservation, runs published builds) and a bridge giving a desktop agent the sandbox's MCP endpoint | Node, CellB, httpeers | 2026-12-06 | peers, MCP | partial: MCP and peers edges | Infrastructure of the sandbox; follows its decision |
| `examples/*` (agents, astro-in-browser, cloudflare-os, emdash, fake-openai, flue, landing, lunora, platform-astro, platform-demos, tesseract-ocr) | Third-party workloads on CellB | various | 2026-11-11 to 2026-12-11 | none | `apps/notes`' `lunora-todos` fragment wraps one of them | **Library examples**; EmDash, Astro and others are the ADR's second showcase site, not SandClaw apps |

### statewalker-fsm (subject platform)

| App | What it shows | Stack | Last change | Needs | Prototype equivalent | Proposed group |
|---|---|---|---|---|---|---|
| `apps/fsm-process-explorer` | Browse the process library, start runs from generated forms, answer their requests (#667) | React, `fsm-process.core`/`.view.react`, `shared-views`, engine in a page Worker with OPFS | 2026-12-11, active | storage, a server half per run (DO), A2UI-like surfaces, HITL | none | **Library example** now; the **fragment** of #645 (after the engine's release #669) makes it a platform demo or part of one. Its `shared-views` surfaces are the same family the prototype copied, so the fit is close **(inference)** |
| `apps/fsm-process-debugger` | Debugger panels over a run (flame chart, run tree, state chart, history, watches, breakpoints, console) (#668) | as above | 2026-12-11, active | as above, plus panels per tab | none | Same as the explorer |

### Other library demos (stay in their projects)

| App | What it shows | Last change | Proposed group |
|---|---|---|---|
| webrun-vcs `apps/examples/01`–`11` | The API step by step | 2026-12-03 | Library example |
| webrun-vcs `apps/demos/*` (11) | browser-vcs-app, offline-first-pwa, webrtc/livekit/vcs-webrtc P2P sync, versioned-documents, http-server-scratch, LFS and Xet transfers, git-workflow-complete, git-cli-sandbox | 2026-12-01 for most (a docs sync, #781); versioned-documents 2026-10-05; livekit-p2p-sync and xet-transfer 2026-11-15 | Library examples. `versioned-documents` (DOCX/ODF decomposition) is the ADR's "office-document versioning" prototype: a **product** candidate once the platform has project history (#706) **(inference)**. `git-cli-sandbox` is stale (webrun-vcs `CLAUDE.md`: "stale — ignore its test failures"): archive |
| webrun-sites `apps/*` (6) | document-index-example, livekit-demo, p2p-demo, site-builder-demo, site-builder-jspm-demo, site-builder-tsx-spike | 2026-11-12 / 2026-11-15; site-builder-demo and tsx-spike 2026-10-05 | Library examples; the two stale ones are archive candidates |
| statewalker-knowledge `apps/demo` | Builds and serves the notebooks in `./notebooks` | 2026-10-05 | Library example (#518 already removes the project's prototypes) |
| statewalker-db `apps/sqlite-search-demo` | SQLite FTS5 + vector search in the browser, with `@sqlite.org/sqlite-wasm` directly | 2026-11-15 | Library example; it does not use the project's own drivers, so it shows little of statewalker-db **(inference)** |
| statewalker-ai `apps/workbench` | The harness's terminal in a page, the harness on CellB in the tab | 2026-11-22 | Library example (the harness's first client); the platform's agents should reach this harness rather than a second agent runtime (open question, §3) |

### Duplicates

- **Files**: statewalker-platform `apps/files`, the prototype's `filesApp`, statewalker-shell-theia
  `app` (the origin of both), the explorer and viewers inside sandclaw's `chat-mini.app`, plus the
  design studies in sandclaw `ui-protos.app` and statewalker-sandbox `fm-protos`. One should
  remain: `filesApp`.
- **Notes**: statewalker-platform `apps/notes` (the lifecycle demo), the prototype's `notesApp`
  (files with a Markdown editor), statewalker-sandbox `notes-demo` (no-bundle serving). Same name,
  three different subjects.
- **Chat with a model**: sandclaw `chat-mini.app`, httpeers `llm-chat`, shell-theia's
  `theia-llm-chat`, statewalker-platform `apps/assistant` (agents), statewalker-ai `apps/workbench`
  (harness terminal), cellb.dev `examples/agents`.
- **Sandbox**: statewalker-platform `apps/sandbox` (untrusted code behind a broker) and cellb.dev
  `apps/sandbox` (a CodeSandbox-like runner). Different things under one word.
- **Wiki**: inside `chat-mini.app` and as `wiki-viewer.app`.
- **OCR on Durable Objects**: statewalker-sandbox `tesseract-do` and cellb.dev
  `examples/tesseract-ocr`.

## 2. Proposed migration order

#763 proposes files and notes, then template, then assistant and sandbox. This inventory agrees
and extends it. Each step lists what the platform lacks for it today.

1. **Files** (statewalker-platform `apps/files` → the prototype's `filesApp`). The prototype is
   already at par, so the migration is mostly removal of the old app and moving #621's split
   onto the prototype's fragments. Gaps:
   - versioned archives and version ranges in the catalog (today one bundled version each);
   - a tested migration of stored data when the ids are renamed (#756, #757: the old app has
     users' files in OPFS under the old ids);
   - files changed outside the runtime (watcher on mounted folders, NOTES "Open");
   - the phone layout (#635).
2. **Notes** (statewalker-platform `apps/notes`). The prototype's `notesApp` covers only its
   content; the demo's point is the lifecycle. Gaps:
   - fragment archives, consent on install, upgrades with server-half migrations;
   - tasks and host jobs (`jobs-demo`);
   - Move between hosts;
   - `wrangler dev` and `celld dev` launches;
   - device modes with layouts per mode;
   - a passkey for the vault;
   - discovery and the HTTP endpoints (MCP exists);
   - a third-party Worker as a server half (`lunora-todos`).

   Each gap is a step of the platform anyway (ADR decision 1: the prototype grows into the
   product), so notes is the demo that tracks them. Splitting it in two is an option **(inference)**: a small
   notes app on `notesApp` now, and the lifecycle features added to it as the platform gains
   them.
3. **Template**. A `hello` fragment with a server half counting greetings is small on the model.
   What is missing is the way to start an app: the prototype sits outside the pnpm workspace with
   its own lockfile, its apps are entries in `apps/*.ts` and `apps/catalog.ts`, and "copy this
   folder" has nothing to copy until the module split (#759) gives packages to depend on. So the
   template follows the first steps of the split, or is first written as "add an
   `Application` and a fragment folder to `apps/platform-model`" **(inference)**.
4. **Assistant**. Needed anyway, by chat-mini and by #645 (the FSM engine's agent adapters).
   Gaps:
   - agent sessions;
   - a policy with Allow/Ask/Block and approvals reaching any connection (the authorizer and
     `expose: agent` are there);
   - `ask-user` as an A2UI surface;
   - agent plugins carried by fragments;
   - a secret delivered to a server half when no page is connected (NOTES "Open");
   - the link to the statewalker-ai harness, not a second agent runtime (to decide).
5. **Sandbox** (statewalker-platform). Gaps:
   - an iframe on a random origin with its own CellB;
   - a broker over a `MessagePort`;
   - grants expressed in the prototype's Biscuit model (attenuation exists for peers, NOTES §23);
   - a page showing the grant.

   cellb.dev's sandbox and the code-studio product need it later.
6. **Then the products and fragments the platform needs anyway**, in the order #193 promotes
   them:
   - **chat and wiki** (from chat-mini.app and wiki-viewer.app): needs step 4, plus a wiki
     fragment with indexing (statewalker-search, `wiki.core`) and local models;
   - **PeerShare**: needs sharing and invitations over the HTTPeers edge;
   - **the FSM engine fragment** (#645): after #669, as explorer and debugger panels, each with
     its own A2UI connection;
   - **cellb.dev's sandbox / code studio**: needs builders and project history (#706);
   - **versioned documents**: needs project history (#706).

**Whether migration waits for the split** (#762 asks it): steps 1 and 2 work inside
`apps/platform-model` without the split; step 3 depends on it **(inference)**.

## 3. Products and demos

Proposed for SandClaw (`sandclaw-ai`):
- chat-mini.app (LLM chat, wiki);
- wiki-viewer.app, folded into the wiki fragment;
- PeerShare: peershare.app, its libraries, its help site, its protos;
- possibly cellb.dev's sandbox and webrun-vcs' versioned-documents.

These are the ADR's "SandClaw's own browser prototypes": office-document versioning, PDF tools,
a code studio, LLM chat, search, a wiki. Mapped to what exists:
- office-document versioning: versioned-documents;
- PDF tools: the `pdf` and `portable-text` fragments, pdf-portabletext-prototype, html-pdf-cdp;
- a code studio: cellb.dev's sandbox, shell-theia;
- LLM chat: chat-mini, llm-chat, assistant;
- search: document-index-example, sqlite-search-demo, the wiki's search;
- a wiki: chat-mini's wiki, wiki-viewer.

Proposed as platform demos: notes, template, files, assistant, sandbox (statewalker-platform
`apps/`), later an FSM engine demo.

Open questions for the human (#762):
- Is the files app a demo only, or also a SandClaw product (a file manager over S3, which the ADR
  lists as a managed service)? It is the one app already at par on the platform.
- Does chat-mini move to `sandclaw-ai` as it is (frozen on the statewalker-shell-react stack that
  #245 retires) and get rebuilt there on the platform, or is it rebuilt first and moved after?
- Does PeerShare become a fragment app (the Sharer as a fragment, the Guest view as an A2UI
  surface), or stay a standalone page using published httpeers packages? Its session-origin
  isolation may not fit one app runtime's page **(inference)**.
- Should the platform's agents be the statewalker-ai harness's sessions, so assistant, chat-mini
  and the FSM engine share one agent runtime?
- Is cellb.dev's sandbox a CellB showcase (blocks site) or a SandClaw product (prototypes site)?
- Does `ui-protos.app` move to `sandclaw-ai` as a design reference, or is it archived?
- Is `notes` split into a small notes app and a lifecycle demo, or kept as one demo?

For #193 (promotion map): which of the prototypes above go on the prototypes showcase site first,
which signals promote them (#458), and therefore which of step 6's migrations comes first. Both
blocking facts belong there: SandClaw apps "use only published `@statewalker/*` packages" (ADR
decision 1), so a product app on the platform waits for the platform's first published packages
from the split (#759); and the `sandclaw-ai` organisation could not be read from this session.

## 4. Archive candidates

Evidence is the last change in each clone and what supersedes it. Each is a proposal; archiving a
repository is the human's command.

- **statewalker-shell-theia** (the whole repository). Superseded by statewalker-platform
  `apps/files` ("the browser-only Theia prototype rebuilt from fragments") and by the prototype's
  `filesApp` (at par with `apps/files`). Its last change to `app` is 2026-11-16 and to `packages/`
  2026-11-15; everything since is lockfile bumps (#70–#74). Before archiving, record what only it
  has: mesh membership, invitations, the outside-origin proxy, the mesh LLM chat, and p6's VS Code
  extension question (relevant to #560).
- **statewalker-platform `apps/files`** once step 1 lands (the prototype's `filesApp` replaces
  it).
- **sandclaw `ui-protos.app`** (2026-10-13), unless kept as a design reference.
- **sandclaw `wiki-viewer.app`** (2026-10-05) once its views are in the wiki fragment.
- **httpeers `llm-chat`** (2026-10-05), superseded by assistant and chat-mini, unless `mesh.html`
  is kept as an httpeers example.
- **statewalker-sandbox**:
  - `fm-protos` and `mvc-blueprint-00`…`03`: superseded by the platform model and its explorer;
    their planned destination statewalker-shell-react is itself being archived (#245);
  - `byok-config-prototype` (2026-10-05, marked "THROWAWAY PROTOTYPE"): replaced by the vault and
    the model proxy's settings;
  - `tesseract-do`: duplicate of cellb.dev `examples/tesseract-ocr`;
  - `notes-demo` (2026-10-05): if webrun-sites does not want it as an example.
- **webrun-vcs `apps/demos/git-cli-sandbox`**: marked stale in webrun-vcs `CLAUDE.md`.
- **webrun-sites `apps/site-builder-demo`, `apps/site-builder-tsx-spike`**: last real change
  2026-10-05 (README refresh), a spike by name.
