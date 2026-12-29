# The code of the scripts trials

Throwaway code of [scripts-trials](../scripts-trials.md) (statewalker/statewalker-root#1146), run in
a checkout of statewalker-platform `31cd7c7`:

1. apply `platform.patch`;
2. copy `packages/devkit.app.node/tests/fixtures/supervisor-app` to `scripts-app` beside it, with
   `fragment.ts` as its `counter/src/index.ts`; in its `catalog.ts` export `Do` too, and rename the
   application `org.example.scripts.app`;
3. put `scripts-trial.test.ts` and `guard.mjs` in `packages/devkit.app.node/tests/`, with `acorn`
   and `esbuild-wasm` where they resolve;
4. `HOST=cellb npx vitest run tests/scripts-trial.test.ts`, with `HOST` one of `cellb`, `workerd`,
   `browser`, `cloudflare` and `PART` one of none, `memory`, `guard`, `time`, `reach`, `blob`; `ISOLATE=1`
   gives the tab's loaded Workers a Worker of their own. The lines go to `/tmp/trial-<host>.log`.

`cloudflare` needs the fragment compiled in: list its id in the application's `fragments`. On
workerd, the endless scripts leave a `workerd serve` process at full load: end it by its id.
