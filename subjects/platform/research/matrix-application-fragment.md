# Can a host start the Matrix server from what its fragment declares?

Spike for `statewalker/statewalker-root#1066`, 2026-12-23, the matrix-workers trial that #1040 asks for.
It follows the EmDash spike ([emdash-application-fragment](emdash-application-fragment.md), #1062) and
tries the declaration of the ADR
[external-application-declaration](../adr/2026-12-23-external-application-declaration.md) on an
application with what EmDash lacks: WebSockets, eight Durable Object classes, Workflows, paths at the
root, its own access tokens, and clients that are not its own pages.

- **Code:** branch
  [`1066-matrix-application-fragment`](https://github.com/statewalker/statewalker-platform/tree/1066-matrix-application-fragment)
  of statewalker-platform at `de08bc7`, on the EmDash spike's branch. Not for merging.
- **Application:** matrix-workers as `cellb.dev/apps/matrix` packages it at `94631a8`, built with
  `cellb build`, on CellB 0.30.0 from npm, on Node 24. No line of it was changed.

**(run)** marks what was run here, **(inference)** this note's own reasoning; the rest was read in the
code.

## Short answer

- **Yes, on a Node host.** The Matrix fragment declares the homeserver, the workbench starts it on an
  address of its own, and a Matrix client uses it **(run)**.
- **The declaration needed one small addition**: the encoding of a generated secret.
- **Two things it cannot say need a decision on #1040:** an application's address can be permanent, and
  an application can need a step in its own database that no page of it offers.

![The Matrix client framed in the workbench, on the homeserver the fragment started](matrix-application-fragment/matrix-in-the-workbench.png)

## What was run

`node tests/e2e/managed.ts` in `fragments/org.statewalker.matrix`, in Chromium, passes every step
**(run)**:

1. The manager view says the server is stopped, and its Start button starts it.
2. Alice, in the workbench's frame, and Bob, in a separate browser profile, register. Alice invites Bob
   to a room, and messages go both ways. This is the scenario of `apps/matrix`'s own browser test, with
   its client.
   Each message starts the application's push-notification Workflow, which runs to its end.
3. A file is uploaded and read back (R2).
4. A page opens a WebSocket to one of the application's Durable Objects, through the host, and gets
   its answers. This needed a change by hand in the database (below).
5. Alice signs in to the server's admin page, in a frame, and sees its users. She adds a sign-in
   provider, whose secret is encrypted with the key the host generated. Making her an administrator
   also needed a change by hand in the database (below).
6. The whole host stops and starts again. The server runs again with nobody asking, at the same address,
   with the room and its history. Bob's page, not reloaded, receives a new message.
7. The manager stops it, and its address answers 503.

`tests/applications.test.ts` of `core.host.node` covers the host on a small Worker: text and binary
messages, the chosen subprotocol, close codes both ways, refusals, a stop with a socket open, an
abandoned request, a `cellb build` folder **(run)**.

## What the host gained

- **WebSockets** pass through the front server byte for byte. The application's process joins the
  client's socket with the Worker's.
- **An abandoned request aborts the Worker's request**, as a Matrix client's long poll needs.
- **A `cellb build` folder is loaded as built.** The host completes the wrangler configuration in a
  temporary folder. CellB recognises a build by the `cellb.json` beside it, so the rest of the build is
  linked there too. An option of CellB's `loadProject` for values would make that folder unnecessary.

The CamelRun trial (#1065) wrote its own WebSocket support on the same base. Whoever builds the real
host has two versions to choose from: this one also passes the subprotocol the Worker chose and the
body of a refusal.

## What the declaration got wrong or could not say

| # | What running it showed | Consequence |
|---|---|---|
| 1 | matrix-workers decodes its key with `atob`, which refuses the base64url the host generates | `generated` takes an `encoding` (`base64` or `base64url`) |
| 2 | The server's name is part of every user's and room's id (`@alice:<host>`), so its address can never change once someone registered. The spike's address contains the front server's port and a hash of the app runtime's name | The host has to keep an application's address for good, or an application has to be able to say that it is permanent |
| 3 | Nobody is an administrator at first, and only an administrator can appoint one through the API. The flag is set in D1 by hand | The manager needs a way to run a declared setup step on the application's database, or the owner does it outside the platform |
| 4 | Upstream's D1 schema is applied by hand too. `apps/matrix` wraps the Worker in an entry that applies it | Same as 3. The wrapper works, but each application needs its own |
| 5 | The chat client is not a page of the homeserver. It is a separate site that takes the server's address | A frame names a path of the application, so the fragment frames the client itself, from its own setting. No change is needed for that |

The second row matters beyond Matrix: any application whose address others keep (federation, OAuth
callbacks, passkeys) breaks if it moves **(inference)**.

## Found in matrix-workers

- **Calls cannot start.** `src/api/calls.ts` reads and writes a column `type` of `events`; the schema
  names it `event_type`. The call route is the only one that opens a WebSocket from outside, so the
  application as published has no working WebSocket. For step 4 the spike added the column and one call
  to the database, and left the code alone. Upstream's `main` had the same mismatch on 2026-12-23. It was
  not reported there.
- **It gives clients `wss://` addresses** for calls whatever its own scheme is, so calls need HTTPS.

## What it does not show

- **Other hosts:** a browser tab, workerd or Cloudflare, started from a fragment.
- **Federation**, and with it the Workflow that joins remote rooms: a `localhost` server cannot be
  reached by others.
- **Push notifications sent.** Nobody had registered a device for them.
- **Real calls**, which need Cloudflare's media service and its keys. The keys used were made up.
- **Several Workers**, `bind` and `services`, still provisional in the ADR.
- **Encrypted secrets.** The spike's host still keeps them unencrypted, which the ADR does not allow in
  real code.
- **Charts of the admin page.** They load from a CDN that was blocked here.

## For #1040

The matrix-workers criterion is met on Node. This spike put two questions to the human, who agreed to
both on 2026-12-23; they are points 5 and 6 of the ADR, which also lists what stays open about them:

1. **Permanent addresses.** Suggested: the host fixes an application's address at its first start and
   never derives it again from the port or the runtime's name **(inference)**.
2. **Setup steps in the application's database** (the first administrator, a schema). Suggested: the
   declaration names them as fixed SQL with parameters, and the fragment can run those only, never SQL
   of its own **(inference)**.
