# Building one fragment alone, fast: the toolchains measured

**Ticket:** [Build toolchains for fragments and apps: measure and choose](https://github.com/statewalker/statewalker-root/issues/969),
on the map [#959](https://github.com/statewalker/statewalker-root/issues/959). Background:
[fragment-marketplace-and-dx.md](fragment-marketplace-and-dx.md).

**Read at:** statewalker-platform `main` 797cc42 (2026-12-20); the prototype branch
`claude/project-thread-r76f6u` (`experiments/dynamic-fragments/`).

## Short answer

Any native bundler builds a fragment's archive in well under a second. Measured on hello, notes
and system.files: **Rolldown and native esbuild build all three halves cold in 20–130 ms and
rebuild after an edit in 6–115 ms**, with source maps, one ES module per half and every
`@statewalker/*` import left external. What makes a rebuild slow is not the tool but two choices:

- **Type declarations.** `tsdown` as the packages use it today (unbundled, `dts: true`) takes
  250–300 ms per build and 160–220 ms per watch rebuild; without `dts` it is 37–72 ms and 20–45 ms.
  Declarations belong to publishing, not to the edit loop.
- **What is inlined.** system.files' client half inlines CodeMirror (1 MB), which costs about
  80 ms of every rebuild. With every bare import external it rebuilds in 16–22 ms. The archive's
  external set decides this, and it must be "what the host shares", not "everything bare".

esbuild-wasm, the engine of the platform's own in-host builder `build-bundle`, is 10–20× slower
(cold 0.3–1.8 s, rebuild 60 ms–1 s): fine for builds inside a running host, not the developer's
loop on their machine.

Vite 8's dev server and HMR, and Cloudflare's Vite plugin, are built around **one app (or one
Worker) whose module graph Vite owns**. A StateWalker fragment is instead an archive uploaded into
a runtime that already runs; its reload unit is the fragment, not a module. Vite gives nothing for
the runtime and server halves; it could later give React Fast Refresh to client halves.
**Recommendation for #970:** a small dev watcher on the Rolldown API (the engine of tsdown,
`appBuilder`, the prototype's `build-fragment.mjs` and Vite 8), no declarations, that rebuilds
the archive and upgrades the fragment in the running runtime through the same path as install.

## What "a fragment alone" is today

- **Packages** build with `tsdown` per package (`fragments/*/tsdown.config.ts`): entries `index`,
  `api`, `client` (and `code-editor` for system.files), `unbundle: true` (one output per source
  file), ESM, `dts: true`, source maps. That is a library for other packages, not an archive: its
  relative imports stay files, its npm dependencies stay imports.
- **Applications** bundle per host with `appBuilder` (`packages/devkit.app-shell.node/src/build.ts`,
  Rolldown API): `buildWorkerd()` one module per Worker, `buildWeb()` the page plus each fragment's
  client half as `fragments/<id>.js` sharing `chunks/`, `buildCloudflare()` one Worker per fragment
  with a server half. It resolves packages through their `dist/`, so it needs every dependency
  built first.
- **In-host builders** (fragments building Projects at run time): `org.statewalker.build` runs
  builders incrementally per task over a `FilesApi`; `build-bundle` bundles with esbuild-wasm
  through webrun-bundler (every host); `build-modules` transforms each file alone with sucrase (no
  bundler). None builds a fragment.
- **The prototype** (`experiments/dynamic-fragments/build-fragment.mjs`, 35 lines) builds hello
  alone with Rolldown: the runtime half (`src/index.ts`, which imports the server half and the
  Workflow) and the client half (`src/client.ts`), each one file named by its content hash, every
  bare import external; then it imports the runtime half to read `id` and `version` and writes
  `fragment.json`. Node loaded that archive in 10.2 ms; on workerd, installing it (the facet
  restarts on the new code) took 81 ms. The server half is not built separately: on workerd it runs
  inside the runtime half's module set; `buildCloudflare` generates a separate Worker for it.

## Measurements

**How.** One Linux container, Node 22.23.5, pnpm 10.16.1, `pnpm install` 10 s. Each fragment was
copied to `/tmp/build-research/ws/fragments/<id>` (its `node_modules` symlinked to the
repository's) so edits did not touch the repository. Each tool built three entries as three
single-file ESM bundles: runtime `src/index.ts`, server `src/server.ts`, client `src/client.ts`
(notes has no client), source maps on, `platform: neutral`, `conditions: source, import, browser`,
external `^@statewalker/` (column "sw") or every bare import ("all"). Cold = in a fresh process,
all halves in parallel, after the module import. Incremental = edit `src/api.ts` (imported by
every half), time until all halves are rewritten, median of 7 (5 for tsdown): esbuild through
`context().rebuild()` (no watcher latency), Rolldown through `watch()` (file event to `END`),
tsdown through `tsdown --watch` (file write to its "Rebuilt" line). Versions: rolldown 1.5.0,
esbuild and esbuild-wasm 0.28.2, tsdown 0.23.0 (TypeScript 7 native for `dts`), Vite 8.3.8.
Scripts: `/tmp/build-research/scripts/` (not committed).

Fragments: hello, 7 files; notes, 5; system.files, 15 files and 3,315 lines, its client half
importing CodeMirror.

| Tool | Fragment | External | Cold | Rebuild | Output (runtime / server / client) |
|---|---|---|---|---|---|
| Rolldown | hello | sw | 39 ms | 13 ms | 8.3 / 1.2 / 1.5 KB |
| Rolldown | notes | sw | 20 ms | 8 ms | 10.0 / 0.6 / – KB |
| Rolldown | system.files | sw | 101–115 ms | 103–117 ms | 75 / 3.6 / 1,040 KB |
| Rolldown | system.files | all | 33 ms | 22 ms | 75 / 3.6 / 16 KB |
| esbuild (native) | hello | sw | 24–36 ms | 7 ms | 8.7 / 1.1 / 1.5 KB |
| esbuild (native) | notes | sw | 31 ms | 6 ms | 10.7 / 0.7 / – KB |
| esbuild (native) | system.files | sw | 129–132 ms | 77–96 ms | 74 / 3.5 / 1,140 KB |
| esbuild (native) | system.files | all | 38 ms | 16 ms | 74 / 3.5 / 16 KB |
| esbuild-wasm | hello | sw | 562 ms | 67 ms | same as native |
| esbuild-wasm | notes | sw | 306 ms | 58 ms | |
| esbuild-wasm | system.files | sw | 1,769 ms | 953 ms | |
| esbuild-wasm | system.files | all | 527 ms | 121 ms | |

| tsdown, the package's own config | Fragment | Process wall | Build (its own count) | Watch rebuild |
|---|---|---|---|---|
| with `dts` (as today) | hello | 406 ms | 266 ms | 159 ms |
| with `dts` | notes | 371 ms | 255 ms | 169 ms |
| with `dts` | system.files | 434 ms | 299 ms | 219 ms |
| `--no-dts` | hello | 221 ms | 37 ms | 20 ms |
| `--no-dts` | system.files | 205 ms | 72 ms | 45 ms |

`pnpm exec` adds about 480 ms to any of these when run as `pnpm exec tsdown`.

Other numbers taken the same way:

- **Vite 8 library build** (`build({ build: { lib } })`, three entries in one build, source
  maps, `@statewalker/*` external): hello 53 ms, system.files 204 ms. It splits shared code into
  chunks (`api-<hash>.js`, `rolldown-runtime-<hash>.js`), so one file per half needs a build per
  entry, as with Rolldown directly.
- **Rolldown `experimental.incrementalBuild`** in watch: no change (hello 12 ms, system.files
  109 ms); the option targets Rolldown's dev mode.
- **The whole template app**, for scale: its 25 workspace dependencies built by `pnpm -r run
  build` in 10 s; then `buildWorkerd()` 136 ms and `buildWeb()` 1.15–1.2 s (8.4 MB: React, Tailwind,
  CellB's host). Rebuilding the app is what a fragment change costs today, plus a host restart.
- **The archive's imports**, checked in the output: besides the kernel and the system fragments'
  `api`, system.files imports `@statewalker/webrun-files`, `webrun-files-composite` and
  `webrun-files-rpc`. A prefix rule makes the host responsible for every package under it; the
  external set should be a declared list (the host's shared modules: the Node resolve hook, the
  workerd vendor map, the page's import map in the prototype).

esbuild documents the WASM package as "in many cases ... an order of magnitude (i.e. 10x) slower"
than native [esbuild-wasm]; the measured 10–20× matches. Its `context().rebuild()` reuses cached
files and parsed ASTs [esbuild-api]; its own watch mode polls and may take up to 2 s to notice a
change in a large project [esbuild-api], so a dev loop should drive `rebuild()` from its own
watcher.

## Criteria by toolchain

| | Watch | Source maps | One ESM file per half, `@statewalker/*` external | Runs inside a host | Notes |
|---|---|---|---|---|---|
| tsdown | `--watch` | yes | not as configured (unbundled library); possible with bundle mode and `external` | no | declarations; the publishing build |
| Rolldown API | `watch()` | yes | yes (one build per half, `codeSplitting: false`) | no (native) | engine of tsdown, `appBuilder`, Vite 8, the prototype |
| esbuild native | `context().rebuild()`, `watch()` | yes | yes | no (native) | fastest rebuild; one more native dependency |
| esbuild-wasm (`build-bundle`) | per task over `FilesApi` | yes | yes | yes, every host | 10–20× slower; for in-host and agent builds |
| `build-modules` | per file | no bundling | no archive: one file per source | yes | browser pages, not fragments |
| Vite 8 / Vite+ | dev server, HMR | yes | build: via lib mode, per entry | no | owns the app's module graph |
| `@cloudflare/vite-plugin` | dev server, workerd | yes | no: it builds Workers | no | one Worker (and its auxiliary ones) |

## How Vite's model fits run-time-loaded fragments

- **Vite 8** replaced esbuild (dev) and Rollup (build) with Rolldown as its one bundler [vite8].
  Its dev server serves the app's own modules and applies HMR inside that graph; its Environment
  API (still being stabilized [vite8]) runs server code through a module runner. A fragment is not
  part of such a graph: the runtime is already running (in a Durable Object, a CellB facet, a Node
  process, a tab), and a fragment enters it as an archive through install or upgrade, with its
  state kept in its server half's instance across the new code (prototype on workerd: the data
  stays after an upgrade). The reload unit is the fragment, through `RuntimeApi`, not a module
  through `import.meta.hot`.
- **Vite+** is the CLI (`vp`) over Vite 8, Vitest, Rolldown, tsdown, Oxlint and Oxfmt, MIT, 1.0
  stable in October 2026 [viteplus]. It would replace the repository's scripts (tsdown, Vitest,
  Biome) with one config per package; that is a repository decision for #972, independent of the
  fragment loop. Its tools are the ones measured here.
- **Cloudflare's Vite plugin** runs the Worker in a local workerd through the Environment API, with
  Vite's HMR, and lists multi-Worker applications [cf-vite]. It builds and serves Workers that
  Vite bundled; it does not serve code that a running Worker loads by itself through the Worker
  Loader, which is how the prototype runs fragments on workerd. It could serve `buildCloudflare`'s
  per-fragment Workers, not the run-time-loaded path.
- **Where Vite could help later:** the page. Client halves are React modules loaded by URL through
  an import map; Vite's dev server could serve them with React Fast Refresh. That is a separate
  step and needs the page to be served by Vite instead of `buildWeb()`.

## Recommendation (input for #970)

1. **Build the archive with the Rolldown API**, one build per half, `codeSplitting: false`, source
  maps, the external set taken from the host's declared shared modules. It is the prototype's
  `build-fragment.mjs` grown a watcher, on the engine the repository already uses everywhere
  (tsdown, `appBuilder`, Vite 8). Expected: 10–40 ms per rebuild for typical fragments, about
  100 ms when a large library is inlined. Native esbuild's `context().rebuild()` was 2–30 ms
  faster per rebuild; not enough to add a second native bundler, but the fallback if Rolldown's
  watcher proves slow at detecting changes.
2. **No declarations in the loop.** Type-check separately (`tsc --noEmit` on TypeScript 7, or the
  editor); keep tsdown with `dts` for publishing.
3. **Hot reload = upgrade.** After each rebuild, write the manifest (the prototype reads `id` and
  `version` from the built runtime half; plan C's generated `fragment.json` would add the rest)
  and upgrade the fragment in the running runtime from a local folder repository, the same path as
  an install from the marketplace. On workerd that path was 81 ms, so edit to running code should
  stay near 100–150 ms.
4. **Keep esbuild-wasm (`build-bundle`) for builds inside a host**: a fragment edited in the
  platform itself or by an agent, where no native binary exists. 0.3–1.8 s cold is acceptable
  there; a later ticket can make `build-bundle` emit the same archive.
5. **Leave Vite and the Cloudflare plugin out of #970**; revisit Vite for client halves (Fast
  Refresh) and Vite+ for the repository's scripts under #972.

Open for #970: dependency changes (a fragment importing a new npm package must rebuild with a
changed external set or inlined code), the client half's reload in an open page (re-import by the
new hash, then re-render), and whether Rolldown's watcher notices edits as fast on macOS as here.

## Sources

- [vite8] Vite 8 announcement: https://vite.dev/blog/announcing-vite8
- [viteplus] InfoQ, Vite+ 1.0 stable: https://infoq.com/news/2026/10/cloudflare-viteplus-stable
- [cf-vite] Cloudflare Vite plugin: https://developers.cloudflare.com/workers/vite-plugin/
- [esbuild-api] esbuild API, incremental builds and watch: https://esbuild.github.io/api/#incremental
- [esbuild-wasm] esbuild, the WASM package: https://esbuild.github.io/getting-started/#wasm
- Rolldown 1.5.0 type definitions (`watch`, `experimental.incrementalBuild`), in the installed package
- statewalker-platform `packages/devkit.app-shell.node/src/build.ts`,
  `fragments/org.statewalker.build-bundle/README.md`, `fragments/org.statewalker.build-modules/README.md`,
  `fragments/*/tsdown.config.ts`; prototype `experiments/dynamic-fragments/build-fragment.mjs` and
  `results/` on branch `claude/project-thread-r76f6u`
- [runtime-loaded-fragments.md](https://github.com/statewalker/statewalker-root/pull/957) (root PR #957)
