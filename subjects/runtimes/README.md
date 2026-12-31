# Durable Objects runtimes

CellB (isomorphic Durable Objects runtime, in Node and in a browser tab), CellD, and running other engines on them.

Subject id `runtimes`. Root issues carry the label `subject:runtimes`. The ecosystem's map of subjects is [`GLOSSARY-MAP.md`](../../GLOSSARY-MAP.md).

## Where it stands

Nothing here records state: state lives in GitHub issues and in the handoff notes. Get it with:

```bash
node tools/status.mjs runtimes
```

The output lists, for this subject:

- the plans (maps and specs);
- the frontier, the tickets an agent can start now;
- what waits on the human;
- the live handoff notes, and each project's open pull requests and bugs.

## Entry points (2026-12-04)

- There is no map yet. The open questions are root issues with no plan: #189 and #278. Their next step is triage (`/triage`), or a map (`/wayfinder`) once they form one destination.
- CellB's own bugs and features live in cellb.dev's tracker.
- **workerd is CellB's reference from 2026-12-03** (the human's direction, recorded on cellb.dev#331). celld 0.6.3 is stalled and still the recorded judge of most conformance scenarios; CellB answers as the real `workerd serve` in 37 of the 71 scenarios it runs (P73, `packages/cellb/conformance/workerd-serve-differs.ts` lists the rest, most where CellB follows celld). The next steps are tickets in cellb.dev: cellb.dev#331 (move the judge to workerd, with an ADR), cellb.dev#274 (answer as workerd where the two disagree; it waits on the ADR of which areas follow workerd), cellb.dev#275 (where the celld/workerd choice lives). The cellb.dev home page's comparison table reads these numbers from the goldens at build time.
- **Kitesurf on CellB.** [Kitesurf](https://github.com/cloudflare/kitesurf), Cloudflare's browser-engine Worker, runs unchanged on CellB 0.12.0 or later. It runs in Node and in a browser tab, and prints PDFs with CDP `Page.printToPDF`. The app is `statewalker-sandbox/apps/kitesurf-cellb` (its README has the run steps). What's left: #460 (where the app goes when the sandbox is dissolved) and cellb.dev#262 (Firefox and Safari). The finished work is in the archived note [2026-11-27.kitesurf-on-cellb](handoffs.archive/2026-11-27.kitesurf-on-cellb.md).

## Projects

| Project | Layer | What it holds |
|---|---|---|
| [cellb.dev](https://github.com/statewalker/cellb.dev) | L3 | cellb: isomorphic Durable Objects runtime; platform packages, examples, site (after statewalker-knowledge) |

Each project keeps its own `CLAUDE.md`, `GLOSSARY.md`, `docs/adr/` and issue tracker. A decision or term that concerns one project alone goes there, not here (`docs/agents/domain.md`).

## Decisions

Decisions that span several of this subject's projects. Name each file `adr/YYYY-MM-DD-<slug>.md`, and append its line here, newest last.

- [2026-11-27 unkernel-not-integrated-now](adr/2026-11-27-unkernel-not-integrated-now.md): unkernel (Linux in wasm) is not integrated now (workerd stalls, young upstream, cost); Docker (OCI) images on it, with a data-only FilesApi, are the option to revisit.
- [2026-12-31 one-active-place](adr/2026-12-31-one-active-place.md): a moved application is active in one place; CellB moves objects, the platform moves applications; each object carries the history of its moves, and changed copies are not merged.

## Research

One cited note per question, `research/<slug>.md`, linked from the ticket that asked it.

- [almostnode-on-do-runtimes](research/almostnode-on-do-runtimes.md): Does almostnode run on CellD and workerd?
- [camelai-on-cellb](research/camelai-on-cellb.md): Can camelAI run on CellB (browser, Node) and workerd? What runs, the gaps, and the host configuration it needs
- [camelrun-on-cellb](research/camelrun-on-cellb.md): Can CamelRun (camelAI's durable agent runtime) run on CellB and workerd, and how could the platform use it? It runs on all three; no `bash` in a browser; host it, don't adopt it as the engine
- [cellb-performance-and-logs](research/cellb-performance-and-logs.md): CellB under load against workerd, what limits it (fsyncs on the event loop, async_hooks, OPFS calls), measured fixes, and how celld keeps logs in the bucket as Parquet
- [cellb-frame-nodes](research/cellb-frame-nodes.md): Can CellB spread Durable Objects over more workers, frames and threads, with the host's FilesApi as their store?
- [cloudflare-os-local](research/cloudflare-os-local.md): Can Cloudflare OS run locally and offline, on workerd and on CellB? Access and AI Gateway stand-ins, the services a local install misses, CellB's gaps
- [cloudflare-os-in-a-tab](research/cloudflare-os-in-a-tab.md): Cloudflare OS on CellB in a browser tab, and today's version on Node and workerd: CellB's gaps, the connectors, and the configuration it needs from its host
- [in-browser-sandboxes](research/in-browser-sandboxes.md): Sandboxes that run in the browser: a survey
- [moving-running-applications](research/moving-running-applications.md): Can a running application, or a part of it, move between a browser tab, a server and the cloud, and back? Yes, tried with Notes; what CellB and the platform lack, the design and the order of work
- [orange](research/orange.md): What Orange (OpenOrange, by Rivet) is, and how it relates to cellb, celld and Workers: no bucket interop; its Durable Object migrator is the reusable part
- [unkernel-evaluation-procedure](research/unkernel-evaluation-procedure.md): unkernel as a container for cellb, celld and workerd: procedure, results, conclusion
- [unkernel-oci-images-js-python](research/unkernel-oci-images-js-python.md): unkernel for JS and Python: Docker images, resources, and Wasmer or QuickJS?
- [unkernel-on-cellb-and-workerd](research/unkernel-on-cellb-and-workerd.md): Can unkernel be a container for cellb, celld and workerd, with FilesApi mounts?

## Handoffs

- [`handoffs/`](handoffs/README.md): the notes of work still in progress. The last line for a ticket in its index is that ticket's current note.
- [`handoffs.archive/`](handoffs.archive/README.md): the notes of finished work, and notes replaced by newer ones.

The rules for writing and archiving notes are in [`docs/process/handoffs.md`](../../docs/process/handoffs.md).
