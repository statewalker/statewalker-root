# Scripts in a project: what three trials showed

Research for `statewalker/statewalker-root#1146`, 2026-12-29: the three questions that the spec
`statewalker/statewalker-root#1143` left open. Run on one Linux machine (Node 22), with
statewalker-platform `31cd7c7`, CellB 0.32.0, workerd 1.20261217.1 and wrangler 4.173.1. Everything
below was run, unless it says "read" or "(inference)". The code is in
[scripts-trials/](scripts-trials/README.md).

## Answers

1. **The path through a fragment works on every host tried.** One keyed instance loads the script
   and hands it functions; a second keyed instance holds its rows. Rows and logs were right, `fetch`
   was refused as asked, and the rows were there after a restart.
2. **A script that never yields can be ended on CellB only, and only after two small changes to the
   platform.** On workerd it stops the whole server.
3. **Save to run takes about 0.3 s on workerd, 0.7 s on CellB in Node and 0.8 s in a tab**, for a
   bundle of 739 KB (zod). The first build adds about a second.
4. Found on the way: **on CellB in Node a script can read the server's files and its environment.**
   CellB documents this; the spec said it too weakly.

## The path

| Host | The fragment | First run | Next runs |
|---|---|---|---|
| CellB in Node | installed at run time | 70 ms | 19 ms |
| CellB in a tab (Chromium) | installed at run time | 148 ms | 14 ms |
| workerd | installed at run time | 26 ms | 2 ms |
| Cloudflare, `wrangler dev` | compiled in | 18 ms | 4 ms |

The times are the server part's own, for a script that makes a table, writes a row and reads it back.
A blob of 1 MB went there and back unchanged on all four. The functions for files, commands and
variables were not tried; they are functions passed in the same way.
Not run: a real Cloudflare account, a fragment installed at run time under `wrangler dev`, Bun,
Firefox and Safari.

## Ending a script

Three scripts: one whose promise never settles, one with `while (true) {}`, one that takes memory
without end.

| Host | Never settles | Endless loop | Memory |
|---|---|---|---|
| CellB in Node, as it is | ended by the time limit | the run is given up, the thread goes on, and that version stays stuck | ended by the host |
| CellB in Node, changed | same | **ended**; other instances answer meanwhile (15 ms), and the version loads anew | ended by the host |
| CellB in a tab, as it is | ended by the time limit | **the tab's whole host stops** | not reached |
| CellB in a tab, changed | same | **ended**; other instances answer meanwhile (106 ms) | the tab crashes |
| workerd | refused by workerd at once (6 ms) | **the whole server stops**, until it is restarted | not reached |
| Cloudflare, `wrangler dev` | as workerd | as workerd | not run |

The two changes, in [platform.patch](scripts-trials/platform.patch):

- **`dispose` of a loaded Worker is not passed on to a fragment installed at run time.**
  `LoaderForward` forwards calls only, so such a fragment cannot end what it loaded. It concerns
  `fragment.pdf` and `fragment.ocr` too, which count on it.
- **In a tab, loaded Workers run in the realm of the host itself**, since
  `core.host.browser` starts CellB without `isolateScript`. Any code that does not yield stops the
  tab's host. With CellB's isolate worker the trial passed. An application whose runtime is itself
  loaded (`runtimeSupervisor`) was not tried with it.

On Cloudflare itself, `limits: { cpuMs }` makes a Worker over its limit throw at once
([read](https://developers.cloudflare.com/dynamic-workers/usage/limits/)). A self-run workerd does not
apply it; platform#736 found the same with PDFs, and the docs say since then that a self-run
workerd is for trusted files.

**A count of steps, for workerd.** A small transform adds a counter to every loop and most functions of
the bundle, which throws past 200 million. On workerd it ended `while (true) {}` and `for (;;);` after
0.23 s, and the server went on. A loop of 100 million turns took 427 ms in place of 354 on workerd,
594 in place of 467 on CellB. It does not see a regular expression that never ends (that still stopped
workerd), nor other built-ins that take long. It guards against mistakes, not against ill will.
The trial's transform leaves out arrow functions, and was not run on a bundle with packages. Its count is
of the loaded Worker, not of a run: a Worker that stays loaded reaches the limit after enough healthy
runs. The real one has to start again at each run, also when two runs overlap.

## Save to run

Median of five saves after the first. The build is esbuild-wasm, always measured in Node, also for the
tab's line.

| Host | Build | First run of the version | Later runs |
|---|---|---|---|
| CellB in Node | 311 ms | 345 ms | 23 ms |
| CellB in a tab | 339 ms | 445 ms | 71 ms |
| workerd | 277 ms | 33 ms | 13 ms |
| Cloudflare, `wrangler dev` | 304 ms | 42 ms | 20 ms |

These times include the test's way in: the edge, the runtime, and for the tab the page. The first save
took 1.1 to 1.7 s to build. The trial had zod on disk: fetching a package from the registry comes on
top, once.

## What a script can reach by itself

A script with no grant and `globalOutbound: null` looked around:

| Host | Files | Environment |
|---|---|---|
| CellB in Node | `node:fs` lists the server's own root folder | the server's `process.env`, all 243 variables of the test machine |
| CellB in a tab | the origin's private files, where the tab's data lives, with or without an isolate; also `Worker`, `indexedDB`, `XMLHttpRequest` | empty |
| workerd, and `wrangler dev` | three entries of its own virtual folder | empty |

`fetch` was refused on all of them. CellB's
[security page](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/docs/security.md)
says that a loaded Worker is isolated from the project, not from the host. So a grant is a real limit on
workerd, and on Cloudflare (inference: only its local server was tried), and on CellB only a guard against mistakes: whoever can write a script there
can read the keys the server signs sessions with, if they are in its environment or on its disk
(inference).

## What changes in the spec

- Scripts are **off on a CellB server in Node until its operator turns them on**, with the reason
  said. They are on in a tab, on workerd and on Cloudflare. A process of its own per script project
  would lift this; it is not planned here.
- On a self-run workerd the builder adds the count of steps, and the docs keep the rule that such a
  server is for people one trusts.
- The two changes to the platform come before the runner.
- Bundles are built by esbuild-wasm on every save; nothing faster is needed.
