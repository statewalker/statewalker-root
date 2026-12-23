# Can CamelRun run on CellB (browser, Node) and workerd, and how could the platform use it?

Research for `statewalker/statewalker-root#1045`, 2026-12-22. Read and run: [CamelRun](https://github.com/qaml-ai/run)
(MIT) at `d781d273a680089336f0313880bb8614bf7fb1f3` (2026-12-21); `@statewalker/cellb` 0.30.0 from npm; the workerd
CamelRun pins (2026-11-03); Node 24.24 for CellB; Chrome 159. The scripts are in
[`camelrun-on-cellb/`](camelrun-on-cellb/README.md). **(inference)** marks this note's own reasoning; **(read)** marks
what CamelRun's or our documents say and was not run here.

**Since this check** (2026-12-23): gap 1 is fixed in CellB (statewalker/cellb.dev#655, in the release after 0.30.0), so
the workaround is no longer needed there, and option A is the example of statewalker/cellb.dev#661. Its tests
are the maintained form of the scripts here.

## Short answer

- **It runs on all three.** CamelRun's own self-host bundle runs unchanged on workerd and on CellB in Node, where its
  smoke test passes (without `bash`, below). In Chromium it runs on CellB with one three-line workaround.
- **The one missing piece is the shell.** CamelRun's `bash` needs a real Linux container (FUSE, overlayfs), which CellB
  does not have. On Node, CamelRun's external `camelfsd` daemon gives a working `bash`, without isolation. In a
  browser there is no `bash`; file tools and JavaScript code mode work.
- **In the platform: host it as an application, don't adopt it as the agent engine.** It overlaps almost entirely with
  statewalker-ai, which the platform has already chosen. It is a good test workload for #1040 (app fragments that
  contain existing Workers applications).

## What CamelRun is

A hosted and self-hostable service for durable agents: one Worker (Hono), about ten SQLite Durable Object classes (one
per tenant, one per agent, one per repository), R2, Queues, and Cloudflare Containers for the shell. The agent loop is
pi (`pi-durable`, `pi-ai`, `pi-codemode` ^1.10). It offers its own `/v2` API, and facades for Claude Managed Agents and
the OpenAI Agents API: its README reports 162 of 200 and 107 of 107 of the vendors' SDK tests passing **(read)**.
`v2/self-host` replaces Workers AI, Browser Run, R2 and Workflows where a runtime lacks them, and has configs for plain
workerd and for celld. The celld config is what CellB loaded here. The bundle is 7.3 MB minified (2.1 MB gzipped).

## What was run

The same checks on each host, offline, on CamelRun's mock model and on a scripted OpenAI-compatible model.

| Check | workerd | CellB, Node | CellB, Chromium |
|---|---|---|---|
| CamelRun's `self-host/smoke.ts`, without `bash` | pass | pass | not run (needs a server URL) |
| Agent run, six agents at once, SSE events, WebSocket open | pass | pass | pass ¹ |
| R2 media write and read | pass (its R2 shim) | pass (CellB's R2) | pass |
| Code mode (JavaScript in QuickJS) | pass | pass | pass ¹ |
| File tools on a versioned workspace | pass (`camelfsd`) | pass (`camelfsd`, and CamelRun's own Durable Object storage) | pass ¹ (Durable Object storage) |
| `bash` | pass with external `camelfsd` | pass with external `camelfsd` | **no**: `ctx.container is not bound` |
| A model over HTTP (chat completions, streamed) | pass | pass | pass ¹ |
| `@anthropic-ai/sdk` 1.14.0, Managed Agents session, streamed | pass | pass | pass ¹ |
| One-shot schedule (an alarm) | pass | pass | pass ¹ |
| History kept after a restart | not run | pass | pass ¹ (OPFS) |
| Beside another Worker, under a path prefix (`createFragmentHost`) | – | pass, `bash` included | not run |

¹ With the workaround of gap 1. Without it, every check that creates an agent fails.

**Not run:** `bash` in CamelRun's own container on workerd (no Docker daemon here; its docs say it works **(read)**),
voice, channels, webhooks, browser tools, workflows, a real model provider, several tabs, load.

## Gaps

1. **Chromium refuses `additionalData: undefined`** in `crypto.subtle.encrypt` and `decrypt` ("Not a BufferSource").
   workerd and Node accept it. CamelRun passes it when it seals a secret, so creating an agent fails. CellB could drop
   the undefined field in browsers, to answer as workerd does; CamelRun could leave it out. Either is a few lines.
   Chromium refuses every optional algorithm member given as `undefined`, not this one only: AES-GCM's `tagLength`,
   RSA-OAEP's `label` and HMAC's `length` too. The CellB fix covers them all.
2. **No Linux container on CellB.** CellB's engines (Wasmer, Lifo) do not run a Linux image, and CamelRun's needs FUSE
   and `SYS_ADMIN`. Options **(inference)**: keep the external daemon on Node (trusted use only: commands run on the
   host); or put CamelRun's documented `camelfsd` HTTP contract (`v2/docs/CAMELFS_CONTRACT.md`) in front of a CellB
   container, which would give a smaller shell, in browsers too. The second is real work: that contract also covers
   repositories, commits and leases.
3. **`enhanced_error_serialization`** is reported unsupported by CellB. Nothing here failed because of it.
4. **Limits of a tab (inference).** Calls to a model provider follow the browser's CORS rules. The admin and vault
   secrets sit in the page's own files, so this fits one person's own agents, not several tenants.
5. **Local model URLs** (`http://`) are accepted only with `CAMELFS_BACKEND=http`; otherwise CamelRun requires `https`.

## How it could fit the platform

| Option | What it takes **(inference)** | Verdict |
|---|---|---|
| **A. An example in cellb.dev**, CamelRun unchanged at a pinned commit, on Node and in a tab | Days: the scripts here are most of it; gap 1 fixed in CellB | **Do first.** A demanding real workload for CellB, and a demo |
| **B. An application managed by a fragment** (#1040): CamelRun runs beside the platform, a fragment configures it and shows its agents | Waits on #1040's decisions: own Durable Object classes, routes and tokens. CellB's multi-project host already runs it beside another Worker, once its service bindings to itself name the fragment id | **Use as #1040's agent workload**, next to Matrix and EmDash |
| **C. A launcher fragment**, as `org.statewalker.matrix` does for Matrix: a view on a CamelRun running elsewhere | Days | Only if someone wants CamelRun in the workbench before #1040 |
| **D. Its agents call the platform** over the platform's MCP endpoint | Tokens for outside agents (ADR `2026-12-19-tokens-for-external-agents`); MCP versions of the two not compared | Comes with that ADR; nothing specific to CamelRun |
| **E. Replace statewalker-ai with it** | Reverses ADR `2026-12-19-platform-ai-on-statewalker-ai`. CamelRun has its own tenants, keys, billing and file store, where the platform needs its own members, files and rules. It is on pi ^1.10; statewalker-ai pins ~1.4 | **No** |

Worth borrowing, whatever the option (MIT):

- **The Claude Managed Agents facade** (`/anthropic`), which the Anthropic SDK drove on all three hosts. It is a worked
  example for #1044's question about offering an Anthropic-compatible API.
- **QuickJS code mode** (`pi-codemode`), which needs neither Worker Loader nor a container and runs in a tab.

## Recommendation

1. Fix gap 1 in CellB (done, above).
2. Add `examples/camelrun` to cellb.dev (option A), without `bash` in the browser (statewalker/cellb.dev#661).
3. Name CamelRun as a workload in #1040 (option B). Keep statewalker-ai as the platform's agent engine.
4. Leave the shell (gap 2) until someone needs it in a tab.

## Sources

- CamelRun: `README.md`, `docs/operations/{self-host,architecture}.md`, `v2/self-host/*`, `v2/docs/CAMELFS_CONTRACT.md`,
  `v2/worker/src/{crypto.ts,camelfs/container-do.ts}`, `v2/camelfsd/Dockerfile.cf-container`; <https://camelai.com/run>.
- CellB: `README.md`, `packages/cellb/README.md`, `packages/cellb/docs/{browser-host,services/containers}.md`.
- Platform: the ADRs named above, [matrix-on-the-platform](../../platform/research/matrix-on-the-platform.md),
  [statewalker-ai-embedding](../../platform/research/statewalker-ai-embedding.md).
