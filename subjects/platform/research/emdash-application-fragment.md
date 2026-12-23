# Can a host start EmDash from what its fragment declares, and does the proposed declaration hold?

Spike for `statewalker/statewalker-root#1062`, 2026-12-23, feeding the ADR of #1040. It tries the
`application` field proposed in
[external-applications-as-fragments](external-applications-as-fragments.md) (#1049) on one real
application. The field was a working assumption here: adopting it is still the human's decision.

- **Code:** branch
  [`1062-emdash-application-fragment`](https://github.com/statewalker/statewalker-platform/tree/1062-emdash-application-fragment)
  of statewalker-platform at `4a19271`, on `d051be3`. Not for merging.
- **EmDash:** 1.7.1, as `cellb.dev/examples/emdash` builds it at `94631a8`, unchanged, on CellB 0.30.0
  from npm, on Node 24.

**(run)** marks what was run here, **(inference)** this note's own reasoning; the rest was read in
the code.

## Short answer

- **Yes, on a Node host.** A fragment that declares EmDash is enough for the host to start it, give it
  an origin and its secrets, and frame its admin in the workbench. EmDash's code was not changed
  **(run)**.
- **The shape holds, with four corrections**, listed below. None changes its principle: the wrangler
  file is the one source of bindings, and the declaration adds only what that file cannot say.
- **EmDash does not settle where secrets live.** It came back by itself after a restart, but it would
  have done so without its secrets too: none is required, and it only loses features. An application
  with a required secret, such as camelAI or CamelRun, can start with nobody present only if the host
  can read that secret **(inference)**.

![EmDash's admin framed in the workbench, under the manager's line](emdash-application-fragment/emdash-in-the-workbench.png)

## What was run

`node tests/e2e/run.ts` in `fragments/org.statewalker.emdash`, in Chromium, passes every step **(run)**:

1. The manager view says that EmDash is stopped, and its Start button starts it.
2. In the frame: EmDash's setup, an account with a passkey, a post written and published.
3. A visitor who is not signed in reads the post on the site's own address.
4. The whole host stops and starts again. EmDash runs again with nobody asking, the post is there,
   and the owner is still signed in.
5. With the cookies cleared, the passkey signs in again, inside the frame.
6. A page of another site that frames the admin is refused by the browser.
7. The manager stops EmDash, and its address answers 503.

`tests/applications.test.ts` of `core.host.node` covers the host on a small Worker: two app runtimes
with an application each, secrets, a crash, a missing secret, a missing build **(run)**.

The passkey came from Chromium's virtual authenticator, not a real device.

## How it works

- **The field** is data on the fragment (`core.sdk`, `external-application.ts`). The fragment's server
  part gets `ctx.application` (status, start, stop, give a secret, log) when the host has it, the way
  other host bindings arrive.
- **The host** (`core.host.node`, `applications.ts`) runs one application per app runtime and fragment,
  each with its own data, secrets and origin, on CellB in a process of its own. EmDash reads
  `process.env`, which one process would share between applications and with the platform.
- **The origin** is `<fragment>-<hash of the app runtime>.<workbench host>`, known before the first
  start. One front server serves them all by host name.
- **Requests pass untouched**, with the application's own cookies and `Authorization`. The platform's
  token never reaches it. From answers the front server removes a cookie's `Domain`, which would let
  an application set cookies for the workbench.

## What the declaration got wrong or could not say

| # | Proposed | What running it showed | Correction |
|---|---|---|---|
| 1 | `config` names the sources' wrangler file | EmDash's build adds the sessions' KV, the assets and the Images binding. The sources' file has none of them | `config` names the **built** configuration |
| 2 | `{ generated }` makes random bytes | EmDash rejects an encryption key that does not start with `emdash_enc_v1_`: it still runs, but plugins cannot keep secret settings. The earlier declaration of EmDash left this key out | `generated` takes a `prefix` |
| 3 | A frame has a path, a sandbox and its ancestors | The browser refuses passkeys in a frame of another origin unless the frame allows them **(run)** | A frame has an `allow` |
| 4 | The host rewrites `frame-ancestors` for the application | EmDash's OAuth consent page forbids framing too, as a defence worth keeping. Its public pages send `X-Frame-Options` instead of a policy | Rewrite only under the framed `path`, and remove `X-Frame-Options` there |

And one precision: **an application belongs to an app runtime**, not to the host. Two workspaces with
the EmDash fragment have two sites, so the origin and the data are per (app runtime, fragment).

## The two decisions for #1040

**1. Adopt the `application` field?** The spike supports it, with the four corrections. What it did not
test is what EmDash does not have: several Workers, `bind`, `services`, one application needing
another's address. Those parts of the shape stay on paper until Cloudflare OS is tried.

**2. Where do an application's secrets live?**

| Option | Starts with nobody present | At rest | Cost |
|---|---|---|---|
| **The host keeps them**, encrypted with a key of the host's own (recommended) | Yes | Encrypted. Whoever holds both the host's key and its data reads them | A host key to provide and back up. On Cloudflare, Workers secrets |
| The owner's vault keeps them | EmDash: yes, without plugins' secret settings and GitHub sign-in until the owner comes. An application with a required secret: no | Encrypted under the owner's password or passkey | The vault stays the only place |
| Both: generated ones on the host, the owner's in the vault | EmDash: yes, without GitHub sign-in until the owner comes. An application that requires a secret only its owner has: no | Split | Two places, and an application that changes when its owner arrives |

The spike does the first **without the encryption**: `secrets.json`, readable by the host's user only.
The fragment gives a secret and can never read one back. [sealed-fragment-secrets](sealed-fragment-secrets.md)
has an envelope that could be reused, but its keys last only as long as the launcher
**(inference)**.

## What it does not show

- **Other hosts.** Only Node was tried. EmDash itself runs in a tab and on workerd
  (`cellb.dev/examples/emdash`), but not started by a fragment there. In a tab each application needs an
  origin of its own with its own ServiceWorker; on Cloudflare, a Worker and a host name of its own
  **(inference)**.
- **A real domain.** Everything ran on `*.localhost`, which browsers treat as secure without a
  certificate. A deployment needs a wildcard name and certificate.
- **Isolation.** A process keeps globals and crashes apart, but it is not a sandbox: it runs as the
  host's user and could read the host's files. This is acceptable for code the owner chose, not for a
  store open to anyone **(inference)**.
- **Delivering the application.** The host was given a folder already built. Whether the fragment's
  package carries the build or refers to it is still open on #1040.
- **WebSockets**, removal of the application's data with its app runtime, upgrades and backups.
- **One sign-in.** EmDash keeps its own users, so its owner signs in twice.

The matrix-workers spike that #1040 also asks for needs WebSockets, eight Durable Object classes and
root paths, so it would test most of what is missing here.
