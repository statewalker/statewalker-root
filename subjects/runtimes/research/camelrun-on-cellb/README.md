# The checks behind [camelrun-on-cellb](../camelrun-on-cellb.md)

Throwaway scripts, kept so the run can be repeated. In a scratch folder holding these files:

1. Clone `github.com/qaml-ai/run` to `./camelrun`; in `camelrun/v2`: `npm ci --ignore-scripts`, then
   `node self-host/workerd/build.mjs` (the workerd config and the bundle, `dist/self-host`).
2. `npm i @statewalker/cellb@0.30.0 esbuild ws playwright`; copy `serve-node.ts` from cellb.dev's
   `examples/cloudflare-os/src`; copy `index.js` and the `.wasm` of `camelrun/v2/dist/self-host` to `./project`.
3. Write `env.json`: `ADMIN_SECRET`, `VAULT_SECRET` (random) and `TOOL_IDENTITY_PRIVATE_JWK` (an Ed25519
   private JWK with a `kid`, as a string; the run used a P-256 one, which CamelRun refuses
   when it signs). Export `ADMIN_SECRET` for the check scripts.
4. For `bash`: `go build ./cmd/camelfsd` in `camelrun/v2/camelfsd`, run it with an **absolute** `--data-dir` and
   `--public-keys k1:<x>`, and export `CAMELFS_SIGNING_KEY=k1:<d>` (an Ed25519 pair). Commands run unisolated.
5. `node fake-llm.mjs` (an OpenAI-compatible model on 9100).

| Host | Run |
|---|---|
| workerd | in `camelrun/v2/dist/self-host-workerd`: `workerd serve camelrun.capnp --experimental` (with `CAMELFS_BACKEND=http` and the two `CAMELFS_*` bindings added for `bash`) |
| CellB, Node 24 | `node run-cellb.mjs 8788 [http://127.0.0.1:8790]` |
| CellB, beside another Worker | `node fraghost.mjs org.example.camelrun` (after `run-cellb.mjs` wrote `project/wrangler.json`) |
| CellB, Chromium | `cellb build project --out web/app`; bundle `browser-worker.ts` to `web/worker.js`; copy `sqlite3.wasm` to `web/`; `node browser-run.mjs 9200 /app/` |

Then `node node-checks.ts <url> out.json` against each server. `shim.ts` is the one workaround (Chromium only).
