# How could camelAI and Cloudflare OS become fragments, and how does a fragment declare its external application?

Research for `statewalker/statewalker-root#1049`, 2026-12-22, feeding the ADR of #1040. Read and run:

- [camelAI](https://github.com/qaml-ai/camelAI) (MIT) at `9af7ab6`;
- [Cloudflare OS](https://github.com/cloudflare/cloudflare-os) (Apache-2.0) at `d66b51e`;
- [CamelRun](https://github.com/qaml-ai/run) (MIT) at `d781d27`, and EmDash 1.7.1 as in
  `cellb.dev/examples/emdash` (cellb.dev `a94875e`): configuration read only;
- statewalker-platform `0a499b2`.

**(run)** marks what was run here, **(inference)** this note's own reasoning; the rest was read in
the code. Scripts and the declarations: [`external-applications-as-fragments/`](external-applications-as-fragments/README.md).

## Short answer

- **Both UIs can be fragments now as framed pages**, the pattern of `org.statewalker.matrix`.
  Cloudflare OS works in a frame unchanged. camelAI forbids framing by other sites, so the host in
  front of it has to rewrite one header.
- **Only Cloudflare OS's UI could also become React inside the workbench.** Its newer frontend
  mounted in another page with two small changes, though its CSS leaks into the page. camelAI's UI
  is tied to its server and would have to be rewritten.
- **Neither server fits a fragment's server part.** Both are applications beside the fragment, which
  is #1040.
- **A fragment should declare its application by pointing at each Worker's own wrangler file**, and
  add only what that file cannot say. This shape describes all four applications Mikhail named.
  EmDash, CamelRun and Cloudflare OS (without its connectors) can then start on CellB. camelAI's committed files ask
  for three things CellB does not have, so its fragment has to declare its self-host build instead.

## The UIs

| | camelAI | Cloudflare OS |
|---|---|---|
| Built with | React Router 7, rendered on the server; about 137,000 lines in `src` | Two React single-page apps: the shipped one, and a newer one meant to replace it |
| Talks to its server by | About 150 routes whose loaders import server code; same-origin `/api` calls | One WebSocket (Cap'n Web) to `/api`; the address is a parameter |
| Signs in with | `__Host-` cookies, `SameSite=Lax` | A token in `localStorage`, sent inside the WebSocket |
| Framed by another origin | **Refused** (`frame-ancestors 'self'`) **(run)** | **Works unchanged**: sign-up, first page, WebSocket **(run)** |
| Framed, with a proxy naming the workbench in that header | **Works**: home page rendered, a POST passed its origin check **(run)** | Not needed |
| As a React component in another page | Not tried: a rewrite **(inference)** | **Works**: sign-in and sign-up, over a WebSocket to another origin, sharing the page's React **(run)** |

What the component trial of Cloudflare OS still leaves to solve:

- its CSS restyles the host page (headings, links, buttons), because Tailwind's reset is global;
- it sets `document.title` and themes the whole document (`:root[data-mode]`);
- its page forbids the frames of generated gadgets to navigate, through a policy in its own
  `index.html`. A component has no page of its own, so the workbench would have to carry that
  policy. This is a security property, not a detail;
- its main script is about 1.2 MB compressed, in a build that still held development-only pages.

**Not tried:** a chat turn or a gadget inside the frame or the component; a real login to camelAI
(its local sign-in bypass was on); frames across unrelated domains. There, camelAI's cookies would not
be sent, so camelAI must share the workbench's site, for example `camelai.<workbench host>`
**(inference)**. camelAI was installed with npm's `xlsx` 0.18.5 because the host of its own copy was
blocked here; only spreadsheet previews depend on it.

**Recommendation.** Frame both. Take parts of Cloudflare OS's newer frontend as React only if a
workbench view needs them, since that code still changes quickly.

## The declaration

### What the four applications showed

1. **One application is often several Workers.** Cloudflare OS is a router, a backend and about 21
   gatekeepers; camelAI has a dispatcher for the apps it publishes, and a Discord bridge.
2. **Their wrangler files already hold most of it**: bindings, Durable Object classes, migrations,
   crons, assets. Copying that into the declaration would create a second list to keep in step
   (camelAI's main Worker alone has 40 entries).
3. **Their wrangler files are not complete.** Cloudflare OS's deploy scripts add its gatekeeper
   bindings and public URL. CamelRun binds itself by its script name, which differs from the name
   its host gives it.
4. **Three of the four need an origin of their own**, for root paths, cookies or passkeys; CamelRun
   also ran under a path prefix (#1045). camelAI serves `*.<host>` as well.
5. **Secrets come in two kinds**: ones the host can invent (signing keys, two of which must be equal
   in two Workers) and ones only the owner has (OAuth, model keys).
6. **Two of the four refuse to be framed**: camelAI, and EmDash's admin (`frame-ancestors 'none'`).
7. **Some of what they need is not a Worker**: CamelRun's shell daemon, camelAI's git store.
8. **Most missing bindings only cost a feature**, but only the application's author knows which.

### The shape

```ts
defineFragment({
  id: "com.camelai.workspace",
  requires: [CamelRun],
  settings: { … },
  application: {
    source: { repository, revision, license },
    workers: {
      app: {
        config: "wrangler.jsonc",                       // bindings, classes, crons: only here
        values: {
          WORKER_BASE_URL: { origin: "url" },
          DO_RPC_CAPABILITY_KEY: { generated: "do-rpc" },  // same name, same value
          AGENT_RUNTIME_URL: { application: "com.camelai.run", value: "url" },
        },
        bind: { DISPATCHER: { worker: "dispatcher" } },
        optional: { EMAIL: "sending email" },           // what is lost without it
      },
      dispatcher: { config: "workers/dispatcher/wrangler.jsonc", values: { … } },
    },
    ingress: "app",
    origin: { subdomains: true },
    services: { artifacts: { image: "…" } },
    frames: { workspace: { path: "/", sandbox: "…", ancestors: "blocked" } },
    health: "/",
  },
})
```

The whole type is [`application.ts`](external-applications-as-fragments/application.ts), and all
four are written out in [`declarations.ts`](external-applications-as-fragments/declarations.ts).

- It is **data**, like `contributes`, so a store or a host can read it without running the fragment
  (ADR fragment-declaration-api), and it can go into the manifest of #963.
- It is separate from `bindings`, which stays what the fragment's own server part uses. The rule that
  a store fragment may not declare Durable Object classes is untouched: these belong to the
  application, in Workers of their own.
- **Before installing**, a host can compare it with its own support table (CellB's
  `hostDescription()`), and tell the owner what will be missing.
- One application per fragment. Another one is another fragment, named in `requires` (camelAI on
  CamelRun).

### Checked against the real files (run)

`check.ts` reads each application's wrangler files and CellB's support table. It starts nothing: a
"yes" means nothing declared stands in the way, not that the application was seen running. It first
said "yes" for all of Cloudflare OS; running it (#1051) showed otherwise, which is the limit of such
a check.

| Application | Workers declared | CellB in Node ¹ | CellB in a tab ² |
|---|---|---|---|
| EmDash | 1 | yes | yes |
| CamelRun | 1 | yes; `bash` only with its daemon | yes, without `bash` |
| Cloudflare OS | 5 (router, backend, 3 connectors) | yes, without its connectors | yes, without connectors or PDF export; needs CellB fixes ³ |
| camelAI, from its committed files | 2 | **no** | **no** |

¹ With a model endpoint and a browser endpoint given to CellB. ² With a model endpoint.
³ statewalker/cellb.dev#646 (an app's data is lost when its code changes), #647 and #648 (#1051).

Real runs agree where they exist: EmDash (`cellb.dev/examples/emdash`), CamelRun (#1045), Cloudflare
OS's backend on CellB in Node and in a tab (#1051; its router was not run). #1048 reports camelAI's
self-host build, not these files, working on CellB in Node, chat included; it is still running and
will correct the last row.

**What stops Cloudflare OS's connectors on CellB (#1051):** each is a Worker that hands live objects
(RPC stubs) to the backend, and CellB's fragment host refuses those between Workers, on purpose
(statewalker/cellb.dev#651). They pass on workerd as separate Workers, and on CellB only when bundled
into the backend, with a fix (#649). So the declaration marks such bindings (`stubs: true`), and
whether CellB should allow them is a decision for #1040. 11 of the 21 also fail to build on CellB until
statewalker/cellb.dev#650 is fixed.

**What stops camelAI's committed files:**

- its dispatcher uses Durable Objects of the main Worker (`script_name`), which CellB does not
  support;
- it needs Cloudflare Artifacts, a git store, which CellB does not know;
- its dispatcher declares a dispatch namespace, which CellB does not provide.

camelAI's own self-host build replaces the last two and rebuilds the dispatcher, and #1048
shows that build is the one to declare. How its dispatcher reaches the main Worker's objects there is
still to be read from #1048. Without containers camelAI also cannot
build the apps it publishes or run Python analysis, which is much of its purpose.

### What it does not solve

- **First-run setup.** EmDash has a setup wizard, and camelAI needs an agent definition and a webhook
  secret created in CamelRun. That is a procedure, so it belongs in the fragment's own code.
- **The owner's secrets.** The vault is opened by the client, and an application's Worker needs its
  secrets without a client present. #1040 must decide where they live (see
  [sealed-fragment-secrets](sealed-fragment-secrets.md)).
- **Access.** Each application keeps its own users, so someone in the workbench signs in a second
  time. Cloudflare OS also accepts a signed token per request (its Cloudflare Access mode), which a
  host could use to sign its user in (#1051).
- **The framing defence.** Rewriting `frame-ancestors` lifts a defence against clickjacking. The
  host should name exactly the workbench's origin, never drop the header.

## What it asks of #1040

1. Adopt `application` as a field of the declaration, with the wrangler file as the one source of
   bindings.
2. Give each application an origin of its own, on the workbench's site, and let the host rewrite
   `frame-ancestors` for it.
3. Decide where generated and owner's secrets are kept.
4. Spike it with **EmDash first** (one Worker, runs on every CellB host), then Cloudflare OS (several
   Workers). camelAI last.
5. Decide whether live objects may cross between an application's Workers on CellB
   (statewalker/cellb.dev#651). Cloudflare OS's connectors depend on it.
6. Declare camelAI from its self-host build. File Durable Objects of another Worker (`script_name`) as
   a CellB gap only if #1048 finds that build needs it.
