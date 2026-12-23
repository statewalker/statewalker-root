# The checks behind [cloudflare-os-in-a-tab](../cloudflare-os-in-a-tab.md)

Throwaway scripts, kept so the run can be repeated.

1. Clone `github.com/cloudflare/cloudflare-os` and `pnpm install --frozen-lockfile`; export `CLOUDFLARE_OS_DIR`.
2. Copy cellb.dev's `examples/cloudflare-os` to a scratch folder, with `@statewalker/cellb` 0.30.0. In `src/smoke.ts` and
   `src/export-check.ts`, `newChat(…)` now takes a third argument, the chat mode: pass `"auto"`.
   `npm i @sqlite.org/sqlite-wasm@3.54.1-build1 playwright-core pako`. The sqlite-wasm version must be the one CellB
   uses, or loaded Workers fail to open SQLite.
3. Copy these files to `tab/` there. Run `node --experimental-async-context-frame scripts/run-cellb.ts --smoke` once: it
   builds Cloudflare OS and writes `.work/cellb/project`.
4. Bundle two connectors, in `packages/gatekeeper-context` and `packages/gatekeeper-scheduler`:
   `pnpm exec vp run --cache build:app:dev`, then `npx wrangler deploy --dry-run --outdir <scratch>/.work/gk-<name> -c wrangler.jsonc`.
5. `node tab/build.mjs shim` (writes `web/`; without `shim`, `node:zlib` is CellB's stub).

| Host | Run |
|---|---|
| workerd, each connector its own Worker | `node tab/workerd.ts` |
| CellB, Node | `node --experimental-async-context-frame tab/node.ts <stock, merged, separate or fragments>` |
| CellB, Chromium | `[BUCKET=1] node tab/run.mjs <app or merged> [context,scheduler]` (`BUCKET=1`: cells in IndexedDB) |

`merged` is the backend and two connectors in one script; `separate` needs all of `lab-patch.sh`, `merged` its first
change. `repro-facet-data/` is the reproduction of cellb.dev#646: a folder `p` with `index.js` and `wrangler.json`,
`npx cellb build p --out web/app`, `w.ts` bundled to `web/w.js`, `isolate-worker.js` and `sqlite3.wasm` beside it.
