# The checks behind [camelai-on-cellb](../camelai-on-cellb.md)

Throwaway scripts, kept so the run can be repeated. They have fixed paths: these files in `/home/user/lab`, camelAI in
`/home/user/qaml-ai/camelai`, CamelRun in `/home/user/qaml-ai/run`. Use Node 24. The generated `env.json`, `o*.json`,
`web/admin.json` and `wrangler.json` files hold secrets: keep them out of git.

1. **camelAI** at `9af7ab6`: `bun install`, then `bun run build:cf`. Where `cdn.sheetjs.com` is not reachable, point
   `xlsx` at npm's `0.18.5` first (it is used only in the page's spreadsheet preview).
2. **CamelRun** at `d781d27`, in `v2`: `npm ci --ignore-scripts`, `node self-host/workerd/build.mjs`, and in
   `v2/camelfsd` `go build ./cmd/camelfsd`.
3. In the lab folder: `npm i @statewalker/cellb@0.30.0 @sqlite.org/sqlite-wasm esbuild ws playwright`, copy
   `serve-node.ts` from cellb.dev's `examples/cloudflare-os/src`, and `node gen-env.mjs`. Its tool identity key is
   Ed25519 with a `kid`: with the P-256 key of the CamelRun recipe, calls to camelAI's tools fail.
4. **Side services** (after `. ./env.sh`): `node scripts/local-artifacts-server.mjs` in camelAI, on 7001 (its git
   server; `LOCAL_ARTIFACTS_PUBLIC_BASE_URL=http://127.0.0.1:7001`, `LOCAL_ARTIFACTS_HOST=127.0.0.1`, and a
   `LOCAL_ARTIFACTS_REPO_ROOT` of your choice); `camelfsd --listen 127.0.0.1:8795 --data-dir <absolute path>`; `node fake-llm.mjs` (the scripted model, 9100).

| Host | Run |
|---|---|
| workerd | `camelrun-workerd.sh` (8787); `node provision.mjs`; `node prepare.mjs <camelai>/build app`; `camelai-workerd.sh` (3001), which also writes the `camelai.capnp` the next rows read; `bun run selfhost:d1:migrate` in camelAI |
| CellB, Node | `node make-camelrun.mjs cr http://127.0.0.1:8788/v2` and `node run-camelrun-cellb.mjs`; `node provision-to.mjs http://127.0.0.1:8788 http://127.0.0.1:3003 o3.json`; `node prepare.mjs <camelai>/build app3 http://127.0.0.1:8788/v2`; `node make-project.mjs app3 <camelai>/.selfhost/workerd/camelai.capnp cb3 o3.json`; `node run-camelai-cellb.mjs cb3 3003 data-3` |
| CellB, Chromium | Patch the installed `@statewalker/cellb` for cellb.dev#652 and #653 (below); `bash br/build.sh`; `node br/serve.mjs 9200`; `node br/run.mjs prof1 tab "hello"` |

Then `node ui.mjs <url> <screenshot-prefix> "hello" "again"` against a server, with the lines of `tools.txt` as messages for
the agent's tools. `hist.mjs` opens a chat again after a restart. `up.sh` restarts a server and waits until it answers.

**The patches**, in `node_modules/@statewalker/cellb/dist`: `node-compat/os.js` gets `export const constants = {…}` with the
output of `JSON.stringify(os.constants)` on Linux; `project/browser-bundle.js` gets `keepNames: false`. `br/shim.ts` stands
in for cellb.dev#655, and `TAB=1` in `br/build.sh` for #654.
