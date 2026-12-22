# Files of external-applications-as-fragments

- `application.ts`: the sketched declaration, types only.
- `declarations.ts`: EmDash, CamelRun, Cloudflare OS and camelAI declared with it.
- `check.ts`: compares the declarations with the applications' real wrangler files and with CellB's
  own support table. It starts nothing. Node 22.15 or later, no dependencies:
  `node --experimental-strip-types check.ts <cellb.dev> <cloudflare-os> <camelAI> <camelRun>`
  (four checkouts, at the revisions in `declarations.ts`).
- `ui-probe/`: the scripts of the UI trials, kept as a record. They name paths of the machine they
  ran on (`/tmp/probe`, `/home/user/...`), so change those first.
  - `proxy.mjs`: a page that frames an application, and camelAI on an origin of its own with its
    framing header replaced.
  - `probe.mjs`: opens each application in that frame with headless Chrome.
  - `fragmentProbe.tsx` (added to Cloudflare OS's `packages/workshop-frontend-experimental/src`),
    `lib.config.mjs` (its Vite library build), `host.html`, `serve.mjs`, `mount.mjs`: that UI as a
    React component in another page. The React modules `host.html` shares were generated.
