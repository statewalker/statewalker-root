# Does the `application` declaration also carry CamelRun, a service with required secrets and no pages?

Spike for `statewalker/statewalker-root#1065`, 2026-12-23, feeding #1040. It tries the `application`
field (ADR [external-application-declaration](../adr/2026-12-23-external-application-declaration.md))
on a second application, chosen for what EmDash did not have
([emdash-application-fragment](emdash-application-fragment.md), #1062): secrets it cannot run
without, WebSockets, and an API whose keys its manager needs.

- **Code:** branch
  [`1065-camelrun-application-fragment`](https://github.com/statewalker/statewalker-platform/tree/1065-camelrun-application-fragment)
  of statewalker-platform at `d7bf358`, on the EmDash spike's `4a19271`. Not for merging.
- **CamelRun:** `d781d27`, its own self-host bundle, unchanged, on CellB 0.30.0 from npm, on Node 24,
  with its scripted model (`mock/default`), offline.

**(run)** marks what was run here, **(inference)** this note's own reasoning; the rest was read in the
code.

## Short answer

- **Yes, on a Node host**, with nobody typing a secret: the host makes CamelRun's three required
  secrets, starts it, and brings it back after a restart with its agents **(run)**.
- **The declaration needs four additions**, below. The largest is new in kind: **credentials**, so
  that a fragment can call its application's API without ever holding a key.
- **What the ADR marks provisional was not needed.** CamelRun is bound to itself by its script's name
  (`services`), and that works as it is, because each application runs in a process of its own and
  keeps the name its configuration gives it. `bind` stays untested.

![CamelRun's agent in the workbench, after the host restarted](camelrun-application-fragment/camelrun-in-the-workbench.png)

## What was run

`node tests/e2e/run.ts` in `fragments/org.statewalker.camelrun`, in Chromium, passes every step
**(run)**:

1. The view's Start button starts CamelRun, and the fragment makes the workbench a tenant in it.
2. In the workbench, one of CamelRun's agents runs JavaScript in its code mode and answers.
3. None of the keys is in the page, and the tenant's key is nowhere in the platform's own data.
4. From outside, on CamelRun's own origin: the public half of the signing key the host made, an
   agent's event stream, and an agent that calls a tool on the caller's side of a WebSocket.
5. The whole host closes with that WebSocket open and a schedule not yet due, and starts again after
   it was. CamelRun runs again with nobody asking, the agent's history is there, the schedule runs
   late, and the agent still answers in the workbench.
6. The manager stops CamelRun, and its address answers 503.

`tests/applications.test.ts` of `core.host.node` covers each addition on a small Worker **(run)**.

## What the declaration could not say

| # | Before | What CamelRun showed | Addition |
|---|---|---|---|
| 1 | `config` names the built configuration | CamelRun ships a bundle (`v2/dist/self-host/index.js`) and, in another folder, a commented configuration that names its TypeScript sources | `main`: the built entry, when the configuration names another. The host reads JSONC |
| 2 | `generated` makes random bytes | It signs its tools' identity with an Ed25519 private key, given as a JWK with a `kid`, which random bytes cannot be. It starts with a wrong key too, and only refuses when it signs | `{ generated, as: "ed25519-jwk" }`, its `kid` the key's thumbprint |
| 3 | `optional` lists bindings | CellB names a missing container by its Durable Object's **class**, the declaration by its **binding**, so CamelRun's `bash` was not recognised as optional. CellB 0.30.0 also reports a compatibility flag, which is no binding | The host resolves a binding to its class, and `optional` also takes a flag |
| 4 | A fragment gives secrets and starts the application | CamelRun has no pages, so its fragment is its whole face in the workbench, and must call its API: once with the admin key to make a tenant, then with that tenant's key | `credentials`, below |

## Credentials the fragment names and never holds

```ts
credentials: {
  admin: { header: "x-admin-key", value: { generated: "admin" } },
  tenant: { header: "authorization", prefix: "Bearer ", value: { kept: "tenantKey" } },
}
```

`ctx.application.fetch("admin", "/v2/tenants", …)` sends the request from the host, which adds the
header. A key the application issues in its answer passes through the fragment once: it gives it to the
host with `keep("tenantKey", key)`, and cannot read it back. This keeps the ADR's rule (a fragment
gives a secret and never reads one), with one precision to add to it: **a fragment that may call the
admin API can do everything that API does**, whether or not it sees the key. The credential protects
the key, not the application from its own manager **(inference)**.

The other ways were to let the fragment read the generated admin key, which breaks that rule, or to
ask the owner to copy a key by hand, which loses the start with nobody present.

## What the host needed

- **WebSockets** pass through the front server as they are: the two connections are joined and nothing
  is read. The application's process joins CellB's end of the socket to the client's. That is about 100
  lines in all, and needs the `ws` package.
- **Closing with sockets open** has to be explicit. A server waits for its open WebSockets, so the host
  destroys them when it closes.

## For #1040 to decide

1. Whether the four additions stay in the field. This note recommends all four; the ADR lists them as
   not confirmed by the human yet.
2. Whether `credentials` and `ctx.application.fetch` are the manager channel for an application's own
   API, which the ADR leaves open.
3. Who may use the application through the fragment. The spike has **one tenant per app runtime**,
   shared by everyone allowed to run its `ask` command. A tenant per person would need a kept
   credential per person, which the shape here does not have.

## What it does not show

- **Hosts other than Node**, a real domain, encryption of the kept secrets, removal of data, upgrades:
  as in the EmDash spike.
- **A real model.** A tenant's provider key goes to CamelRun's own vault by its API; the spike did not
  give one.
- **`bash`**, which needs a container, and CamelRun's voice, channels and browser tools.
- **Several Workers, `bind` and `services`** between applications.
- **Whether CamelRun should be offered.** The recommendation of
  [camelrun-on-cellb](../../runtimes/research/camelrun-on-cellb.md) stands: statewalker-ai remains the
  platform's agent engine, and CamelRun is an application beside it.
