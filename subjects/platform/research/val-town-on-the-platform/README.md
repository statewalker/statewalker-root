# Trial: seven Val Town vals on CellB and workerd

The code behind [`../val-town-on-the-platform.md`](../val-town-on-the-platform.md). A trial, not a
design: it stands beside the platform and uses none of its packages.

```sh
npm install
node fetchvals.mjs        # the vals' sources from Val Town's API; it stops on 10 January 2027
node --experimental-async-context-frame spike.mjs cellb
node spike.mjs workerd
```

- `fetchvals.mjs` downloads the vals. Their sources are not kept here.
- `bundle.mjs` bundles a val's folder into one module. `npm:` imports come from `node_modules`, and
  `esm.town/v/std/*` imports from the stand-ins in `town/`.
- `town/worker.js` has one Durable Object per val: its SQLite, its blobs, its log, its alarm. It
  runs the val in a Worker of its own, loaded by the Worker Loader.
- `town/host-shim.js` runs one entry of a val, with `Deno.env`, and collects what it logs.
- `STATIC=1 node spike.mjs workerd` loads the val before its first call. The form then fails, because
  it creates its table while its module loads.
