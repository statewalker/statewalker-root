# How do vcs.statewalker.com's pages run the main git scenario in the page?

Research of 2026-12-06, asked by the human for
[statewalker-root#573](https://github.com/statewalker/statewalker-root/issues/573) (the vcs site on
the kit of [ADR 2026-12-05](../adr/2026-12-05-astro-starlight-observable-cells.md)).

**Sources:**
- webrun-vcs `main` at `1eefbd3` (2026-12-04): its `CLAUDE.md`, `apps/examples/02-porcelain-commands`
  and `04-branching-merging`, `apps/demos/browser-vcs-app`, and today's Astro site in `site/`
  (`3f19842`): `site/src/examples/*.ts`, `site/src/playground/`, `site/scripts/check-examples.mjs`;
- the published packages, the same versions as `main`: `@statewalker/vcs-commands` 0.19.0,
  `vcs-core` 0.17.0, `vcs-utils` 0.14.0, `vcs-transport` 0.19.0, `vcs-transport-httpeers` 0.16.0
  (all MIT; the httpeers transport was read, not run);
- the kit: statewalker-knowledge `main` at `668aa98` (`packages/site-astro`, Astro 7.4.14, which
  resolves Vite 8.4.1) and the prototype `protos/site-astro/sites/vcs` on
  statewalker/statewalker-knowledge#75 at `f4a3e19`;
- `@observablehq/notebook-kit` 2.12.0, the kit's cell runtime.

Everything was run on Node 22.23 and in Playwright's Chromium in the cloud sandbox, against the
npm packages (not the workspace sources). The throwaway prototype (a Vite page per question) is not
kept: the snippets below are what it proved. Statements marked **(inference)** are this note's own
reasoning, not a measurement.

## Question

How do the vcs site's pages let a visitor run git's main scenario in the page (init, add, commit,
branch, switch, merge with a conflict, log, diff, status, and clone, fetch, push against a remote),
with no server? Which packages, which bundle, how fast, how cells present it, which remotes, and
what can go wrong?

## Answer

**It works today, with the published packages, in a plain tab.**
- `Git.init().setFilesApi(createInMemoryFilesApi()).setWorktree(true)` gives a real repository
  (a `.git` directory in git's layout) in memory. The whole scenario runs on it in about
  **160 ms in Chromium**, with git's own text for `status`, `diff` and `log --graph`.
- The commit ids are the native git's for the same content, author and dates (checked:
  `a0c2499` both ways), so a page can fix the dates and quote ids that every visitor sees.
- Bundled by Vite 8.4.1 (the kit's Vite) with no Node built-ins and no configuration. The cost is
  the bundle: **0.83 MB brotli, 1.05 MB gzip, 3.4 MB minified** before the first command runs,
  plus 0.16 MB gzip loaded on the first clone, fetch or push.
- Remotes: **a real host is out of reach from the page** (GitHub and GitLab send no CORS headers).
  Two in-page remotes work: a second repository on the same FilesApi (a local path), and a
  repository served over **smart HTTP inside the page** (the served fetch handler as the HTTP
  connector's `fetchImpl`), which shows a `https://` clone and push with their real requests.
- Cells: one helper module in the site's `lib/` (`git-demo.ts`), one cell per step, each step
  run on a **fork** of the previous step's repository, so re-running or editing a cell never
  changes another cell's state. Checked with notebook-kit's runtime in Chromium.
- **The kit needs nothing new.** No Worker, OPFS or IndexedDB is needed. The one kit concern is the
  CSP of #569: without `'wasm-unsafe-eval'`, SHA-1 falls back to JavaScript and runs at half speed.

## 1. The scenario

Today's site (`site/src/examples/`) already runs five examples in the page behind a Run button,
and a playground (`site/src/playground/`). The examples are quick-start, branching-merging,
object-model, git-directory and fetch-push. `scripts/check-examples.mjs` presses each Run button in
Chromium. The cell pages should cover the same ground as one story, step by step:

| Step | Commands | What the page shows |
|---|---|---|
| 1. A repository | `Git.init()` on an in-memory FilesApi, `setInitialBranch("main")` | the `.git` tree (HEAD, config, refs) |
| 2. First commit | write files, `add(".")`, `commit` | `log`, the worktree, `status` (clean) |
| 3. A change | write, `status().callText()`, `diff().callText()` | git's own status and patch text |
| 4. Branches | `branchCreate().setName("feature")`, `checkout().setName("feature")`, commit; back to `main`, commit on the same line | `log --graph --oneline --all` with two tips |
| 5. Merge, a conflict | `merge().include("feature")` → `conflicting` | the conflict markers, `status`'s "both modified" |
| 6. Resolve | write the file, `add`, `commit` | the merge commit in the graph |
| 7. A remote | `clone` the repository, commit in the clone, `push`, then `fetch` | both graphs, `origin/main` moving |

Every step was run in that order, in Node and in Chromium. The texts are git's, for example step 5:

```
On branch main
Unmerged paths:
  (use "git restore --staged <file>..." to unstage)
  (use "git add <file>..." to mark resolution)
	both modified:   greet.txt
```

Two API facts for the implementer:
- `Git.init()` needs `setWorktree(true)`, or `add` fails with "Working tree iterator not
  available".
- Without a host environment there is no `user.name`. Pass `setAuthorIdent`/`setCommitterIdent`
  with a fixed `timestamp` to get stable ids. A pushed-to repository with its branch checked out
  refuses the push, as git does (`receive.denyCurrentBranch`), so push to another branch or to a
  repository on another branch.

Use the FilesApi-backed repository (`Git.init().setFilesApi(...)`, as today's git-directory
example does with `createGitFilesBackend`), not the memory working copy of the porcelain examples
(`createMemoryWorkingCopy`). Only the former has a `.git` directory to show, and local clone, fetch
and push work between two such repositories on one FilesApi. Clone, fetch and push were not tried
on the memory working copy.

## 2. Packages, bundle, speed

**Imports**: `Git` from `@statewalker/vcs-commands`; `createInMemoryFilesApi` from
`@statewalker/vcs-utils/files` (not the package root, which does not export it). For the in-page
HTTP remote, also `createServedFetchHandler`, `createBasePathResolver` and `createDefaultTransports`
from `@statewalker/vcs-transport`, and `servedRepositoryOf` from vcs-commands.
`webrun-files-mem` is not needed.

**Bundle** (Vite 8.4.1, `build.target: "es2022"`, no plugins, no `optimizeDeps`):

| | minified | gzip | brotli |
|---|---|---|---|
| loaded with the first `import` of `Git` | 3.38 MB | 1.05 MB | 0.83 MB |
| loaded on first use (local and remote transports, fsck, maintenance, credential helper) | 0.48 MB | 0.16 MB | 0.14 MB |

There are no `node:*` imports, `require` calls or `process.env` reads in the bundle. The `Git`
facade imports every command, so tree-shaking cannot shrink it: a page with one `commit` pays for
the whole facade.

**Speed in Chromium** (`vite preview`, three cold loads, local network):

| | Time |
|---|---|
| import of the bundle (download, parse, evaluate) | 110–126 ms |
| `init` | 8–11 ms |
| two files, `add`, first commit | 24–36 ms |
| branch + switch | 8–10 ms |
| conflicting merge | 12–13 ms |
| local clone | 17–19 ms |
| commit in the clone + push | 35–44 ms |
| fetch | 7–8 ms |
| **whole scenario** | **153–185 ms** |
| on a 1.6 Mbit/s, 150 ms link (CDP throttling) | import 5.9–6.2 s, scenario unchanged |

Node gives the same order (203 ms for the scenario with push and fetch). A bigger repository,
200 files of 4 KB: `add` + `commit` take 85 ms and `status` 13 ms.

**So the bundle must load late (inference):** on a slow link the first git cell waits 6 s. A page
should import the helper with a dynamic `import()` in the first git cell, or behind a Run button
as the current site does, and never in the page's boot script. Vite splits a dynamic import into
its own chunk. Whether notebook-kit's transpiled imports, which become `import()` in the cell body,
stay out of the kit's boot chunk is for #566 to confirm.

## 3. Cells

notebook-kit's cells are plain JavaScript: `const x = await …` declares an output. Cells that read
it re-run when it changes, and an assignment to another cell's name is an error. A repository
that every cell mutates would break that model. A cell re-run (an edit in dev, an input) would
apply its commands a second time to a repository the later cells already changed. Hence the
**fork per step**: each step copies the previous step's FilesApi (worktree and `.git`), runs its
commands on the copy, and returns `{ repo, output, snapshot }`. A step's result is then a pure
function of the previous step, and re-running any cell is safe. Copying a demo repository takes
milliseconds; a fork would only cost more on a large one.

Checked in Chromium: eight cells transpiled by notebook-kit 2.12.0's `transpileJavaScript` and run
by its `define`. Three step cells end in the conflicting merge, plus a cell that displays the merge
status. The last cell rendered 255 ms after navigation, with no console errors. The page source (four of its eight cells):

````md
```js cell hidden
import {step, render} from "../lib/git-demo.ts";
```

```js cell
const first = await step(null, "init, add, commit", async (r) => {
  await r.write("greet.txt", "hello\n");
  await r.git.add().addFilepattern(".").call();
  return r.commit("Initial commit");
});
```

```js cell
render(first)
```

```js cell
// a step between them, `const branches = await step(first, …)`, makes the two branches
const merged = await step(branches, "merge: a conflict", (r) =>
  r.git.merge().include("feature").call());
```
````

What the vcs site keeps in `site/lib/` (the kit's `lib/` for local TS), about 100 lines:
- `git-demo.ts`:
  - `createRepo()`: an in-memory FilesApi, `Git.init()` with `main` and a worktree.
  - `step(prev, label, fn)`: fork, run, snapshot.
  - `repo.write`/`read`.
  - `repo.commit(message)`: a fixed author, dates one minute apart from 2026-01-01, so the ids are
    stable.
  - `repo.fork()`.
  - `repo.snapshot()`: the worktree files, `status().callText()` and
    `log().all().callText({ graph: true, oneline: true, decorate: "short" })`.
- `render(step)`: the snapshot as DOM, in three panes (the graph, the status, the files). A
  conflict is visible as markers in the file. The `.git` tree and the index (`ls-files -s`) are
  worth a fourth pane on the object-model page.
- `remote.ts` (section 4): `servedRemote(repo)`, which returns `{ url, transports }`.

**The kit needs nothing.** The helper is ordinary local TS, and the packages go in the site's
`package.json`.
- No Worker: the longest step measured is 44 ms on the main thread.
- No persistence: a demo starts fresh on each load, and fixed ids depend on it. OPFS would work
  without new code if a page ever wanted persistence: `webrun-files-browser`'s `BrowserFilesApi`
  takes any `FileSystemDirectoryHandle`, as `apps/demos/browser-vcs-app` does
  **(inference, not run)**.

The existing playground (`site/src/playground/`) is an interactive app rather than a sequence of
steps. It can stay one: a single cell that mounts it.

## 4. Remotes

| Remote | Works from the page? | Evidence |
|---|---|---|
| GitHub over smart HTTP | **no** | `info/refs?service=git-upload-pack` answers 200 with no `Access-Control-Allow-Origin`; the `OPTIONS` preflight of `git-upload-pack` answers 403 |
| GitLab over smart HTTP | **no** | 200 without `Access-Control-Allow-Origin` on both |
| Codeberg | not checked | the sandbox's proxy refuses the host |
| a second repository on the same FilesApi (`clone().setURI("/repo")`) | **yes** | clone 17–27 ms, push 35–56 ms, fetch 7–8 ms; `origin/main`, `origin/HEAD` set as git does |
| a repository served over smart HTTP in the page | **yes** | clone 47 ms in Chromium, push to a new branch `ok`; the requests are git's (`GET …/info/refs?service=git-upload-pack`, two `POST …/git-upload-pack`, then the same for `git-receive-pack`), and none leaves the page |
| a `MessageChannel` between two repositories | yes | today's fetch-push example (`serveOverPort` / `fetchOverDuplex`) |

The in-page HTTP remote, as run:

```ts
const handler = createServedFetchHandler({
  enableReceivePack: true,
  resolveRepository: createBasePathResolver({
    files, basePath: "/srv", exportAll: true,
    openRepository: async (gitDir) => {
      const opened = await origin.workingCopy.worktree.openRepository(gitDir);
      return opened && servedRepositoryOf(opened);
    },
  }),
});
const git = Git.fromWorkingCopy(local.workingCopy, {
  transports: createDefaultTransports({ fetchImpl: handler }),
});
await git.clone().setURI("https://git.example/demo/.git").call();
```

A page can show the request log beside the graphs, so the transport page shows the protocol live.
Cloning a real public repository would need a CORS proxy, a third-party service (as
isomorphic-git's users run) or one of ours. That is a hosting decision, not needed for the
scenario, so it is left out.

**httpeers** (`@statewalker/vcs-transport-httpeers`): `meshGitFetch`/`meshGitPush` and
`servePeerConnection` carry git between the peers of an httpeers mesh over a webrun `Duplex`. A
page could fetch from another visitor's tab or from a hub peer. That needs a hub, membership
tokens and a signalling path, so it suits a later "sync between two tabs" demo, not the main
scenario **(inference, not run)**.

## 5. Risks

| Risk | Finding | What to do |
|---|---|---|
| Bundle size | 0.83 MB brotli before the first command; 6 s on a slow link | load it from the first git cell or a Run button, never in boot; note the size in #573's acceptance (a budget per page) |
| Vite version | Vite 6.4.6 (Rollup) breaks the dist's lazy imports: Rolldown emits `(await import(chunk).then(n => n.r))`, and Vite 6's dynamic-import tree-shaking rewrites the destructured import so `.then(n => n.r)` reads a missing property. Every push then logs `after-push task failed … MaintenanceRunCommand … undefined`, and the other lazy paths (fsck, credential helper, remote transport) would fail the same way. Vite 7.3.8 and 8.4.1 are fine | the kit's Astro 7 resolves Vite 8: nothing to do for the site. Fixed in statewalker/webrun-vcs#864 (issue statewalker/webrun-vcs#863): no destructured `await import()` in vcs-commands' sources, and a test that builds the package and scans its chunks with Vite 6's own pattern. Released in the first `@statewalker/vcs-commands` patch after 0.19.0 (version pull request statewalker/webrun-vcs#867); 0.19.0 and earlier still break under Vite 5/6 |
| SHA-1 speed and CSP | object ids use SHA-1 with collision detection (sha1dc), compiled to WebAssembly at load. 396 MB/s with WebAssembly. Under a CSP without `'wasm-unsafe-eval'` it falls back to JavaScript: 192 MB/s, add+commit of 200 files 121 ms instead of 85 ms, with no error. `crypto.subtle` (1,143 MB/s) has no collision detection and is not used for ids | ask #569 for `script-src 'self' 'wasm-unsafe-eval'` on pages with cells; either way it works |
| Browser APIs | only Web Streams, `TextEncoder`, WebAssembly (optional), `MessageChannel` (transports) and `fetch` are used; nothing failed in Chromium. Firefox and Safari were not run | run #573's page check in WebKit and Firefox once (Playwright has both) |
| Main-thread work | at most 44 ms per step on a small repository | no Worker unless a page imports a large repository |
| Licensing | every `@statewalker/*` package in the bundle is MIT; notebook-kit and `@observablehq/runtime` are ISC; `jszip` (today's git-directory example) is `MIT OR GPL-3.0-or-later` | nothing |
| Determinism | ids match native git only with fixed author, committer and dates; the default date is the clock | `repo.commit` sets them (section 3) |

## For #573

- Port today's five examples and the playground to cell pages on the steps of section 1, through
  `site/lib/git-demo.ts`. Keep `check-examples.mjs`'s idea: a Playwright check that every git
  cell of the built site renders without errors. That is `sw-site check`'s job if #568 covers
  cells, else a test of the site's own.
- Load the git bundle from the first git cell, not at boot.
- Remotes: the local path and the in-page smart-HTTP remote; no real host.
- The kit (#566, #569): nothing new, but confirm that cell `import()`s stay lazy, and allow
  `'wasm-unsafe-eval'` in the CSP of cell pages.

## Follow-up (2026-12-06)

The port is statewalker/webrun-vcs#865: `site-next/` in webrun-vcs, beside the Astro `site/`
until #573's switch. It passes `sw-site check` with 9 pages and 0 problems, and its helpers are
tested against native git. It found two bugs, both worked around in `site-next/lib/`:

- statewalker/webrun-vcs#866: the working copy `Git.init()` returns over a FilesApi keeps its
  config in memory. A clone's `origin` never reaches `.git/config`, so a reopened copy has no
  remote. `site-next/lib/git-demo.ts` opens repositories through `createGitFilesBackend` and
  `openGitLinkedWorktrees(...).openCurrent()` instead.
- statewalker/statewalker-knowledge#81: the kit's esm.sh rewrite writes back a bare specifier
  that Vite then resolves from notebook-kit's folder. A site that installs `jszip` fails to
  build. `site-next/lib/zip.ts` writes a stored zip itself.

A cell's `${…}` in prose must not hold a string literal: the Markdown typographer curls its
quotes before it runs.
