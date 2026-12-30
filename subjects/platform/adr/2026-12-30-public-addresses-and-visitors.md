# What is opened to visitors has a host name of its own, where nothing of the platform answers

**Status**: proposed, 2026-12-30, for
[statewalker-root#1166](https://github.com/statewalker/statewalker-root/issues/1166). Chosen by Claude's sessions and
not confirmed by the human, who was asked who may open a deployment and had not answered. The points marked
**(ask)** are the ones to confirm. Answers a part of
[statewalker-root#1040](https://github.com/statewalker/statewalker-root/issues/1040) (applications that keep their
own addresses and sign-in): what [external-application-declaration](2026-12-23-external-application-declaration.md)
leaves open under "Origins and routing" and "Authentication", for a workspace's own scripts alone. For external
applications both stay open.

## Context

A project of notebooks and scripts is deployed as releases (#1164), and only members of the workspace open it, in
the preview. To publish one, a person with no account has to reach it. Every address of the platform is under
`/runtimes/<user>/<name>/…` and needs a session token. The edge strips `Authorization` and `Cookie`. Code written by
a user can't be served on the workbench's own origin, where it could use the session of whoever opens it.

## Decision

### Addresses

1. Each thing opened to visitors has **a host name of its own** under a wildcard that the host's operator sets:
   `PUBLIC_ORIGIN`, such as `https://{name}.sites.example.org`. A host without it opens nothing.
2. **Nothing of the platform answers at such a host name**, whatever the path or the token. The edge looks at the
   host name before any route. The site's own cookies and `Authorization` pass through unchanged, and a cookie it
   sets loses its `Domain`.
3. **An address stays.** One object of the host (`ADDRESSES`) keeps whose each name is. A name stays its app
   runtime's until that runtime is erased, also while nothing answers there, so an address somebody was given never
   shows another's pages. A deployment's address can't be changed once given.
4. A fragment takes an address (`PublicAddresses`) and answers there (`Visited`). It is asked as the runtime, since
   a visitor is nobody in the workspace, and checks itself who may come. The deploy fragment is the first.

### Visitors

5. **(ask)** An administrator opens a deployment to **everyone**, or to **people with a secret link**. The secret
   (128 bits) leaves the address at the first visit and stays in an `HttpOnly` cookie of that site. A new link ends
   the old link and its cookies.
6. **(ask)** Visitors with an account of the platform, recognized as such at a public address, come later if wanted. A
   site's script can sign people in itself today.
7. **A new deployment is closed**, and so is one that an import brought. Agents can't open one.
8. A visitor is not told why a script failed. Its run says so to members.

## Considered options

- **A path of the workbench's origin** (`/sites/<name>/`). Rejected: a site's script would run on the origin that
  holds the sessions, and a site could not have `/` as its own.
- **The preview's session origins.** Rejected: they live as long as a member's open page.
- **A Worker for each deployment.** The export of #1167 gives that to who wants it. Here it would need the
  operator's Cloudflare credentials, and no other host has them.
- **A name freed when a deployment closes.** Rejected: whoever took it next would get the visitors, and any cookies,
  of the one before.
- **The secret in every address of a site.** Rejected: it would leak through `Referer`, histories and shared links.

## Consequences

- An operator sets a wildcard DNS record, a wildcard certificate and `PUBLIC_ORIGIN`, and the application's Worker
  binds `ADDRESSES`. The names should be on a domain apart from the workbench's, best one on the Public Suffix
  List: sites on one domain are the same site for a browser, so a script in one may set a cookie for all of them.
- Every request passes through the app runtime's object, so a busy site slows its workspace. #1167's export is the
  way out for one.
- **Scripts that need a secret** answer 503 until the owner's page has unlocked the vault since the runtime woke.
  The host keeps an external application's secrets, encrypted (external-application-declaration, point 4). Whether
  a deployment's scripts get the same is not decided.
- No WebSockets and no answers in a stream at a public address. Bodies have at most 10 MB. A file over 25 MB is
  sent only to a request for a part of it (`Range`): a plain request for one fails (500).
- An application that runs in a tab has no public addresses.
- **Tried** on Node, workerd, CellB on Node and Bun, and Cloudflare's local `wrangler dev`, and in Chromium at
  `*.sites.localhost`. **Not tried** on Cloudflare itself.
