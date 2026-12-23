# A fragment declares its external application in one field, and the host keeps its secrets

**Status**: accepted, 2026-12-23. Decided by the human on two decision cards, after the EmDash spike
([statewalker-root#1062](https://github.com/statewalker/statewalker-root/issues/1062)). It decides
part of [#1040](https://github.com/statewalker/statewalker-root/issues/1040) (app fragments that
contain and start existing Workers applications); what stays open there is listed below. Points 5
and 6 were confirmed by the human the same day, in answer to a message, after the Matrix spike
([#1066](https://github.com/statewalker/statewalker-root/issues/1066)).

## Context

A fragment should be able to manage an existing Workers application that runs beside it, unchanged:
EmDash, CamelRun, camelAI, Cloudflare OS. The human asked that each such fragment declare its
application's configuration. The shape was worked out on paper for those four
([external-applications-as-fragments](../research/external-applications-as-fragments.md)), and a Node
host then started EmDash from it
([emdash-application-fragment](../research/emdash-application-fragment.md)).

## Decision

1. **A fragment declares its external application in the field `application`**, as data: a store or a
   host reads it without running the fragment. One application per fragment. It is separate from
   `bindings`, which stays what the fragment's own server part uses.
2. **Each Worker's own wrangler configuration is the one source of its bindings**, Durable Object
   classes, migrations, assets and crons. The declaration names that file and adds only what it
   cannot say: the source and its revision, which Worker takes outside requests, where each value
   comes from, which bindings are optional and what is lost without them, the framed pages, and a
   health path.
   The rules for a fragment's own code are unchanged: it declares no Durable Object class of its own
   when loaded from a store
   ([generic-fragment-do-and-run-time-loaded-code](2026-12-20-generic-fragment-do-and-run-time-loaded-code.md),
   point 7; [keyed-fragment-instances](2026-12-19-keyed-fragment-instances.md), point 1). These
   classes belong to the application, in Workers of its own beside the host's one Worker.
3. **Four corrections from the spike are part of the field:**
   - `config` names the **built** configuration, since a build adds bindings;
   - a generated secret may have a `prefix`, since an application may check its key's form;
   - a frame has an `allow`, without which the browser refuses passkeys in it;
   - where a frame is declared `blocked`, the host names the workbench in `frame-ancestors`, and
     removes `X-Frame-Options`, **only under that frame's path**. Every other page keeps its defence.
4. **An application's secrets are kept on the host, encrypted**: those the host generates and those
   the owner gives. The declaration names a secret and never holds its value. As in the spike, a
   fragment can give a secret and cannot read one back.
5. **An application's address is permanent.** The host fixes it at the application's first start and
   keeps it. It never derives it again from something that can change, such as a port or the app
   runtime's name. Matrix puts its address in every user's and room's id, so moving it would break its
   accounts ([matrix-application-fragment](../research/matrix-application-fragment.md)).
6. **A fragment declares the setup steps its application needs in its own database**: a fixed list of
   changes, such as making the first administrator, which the Matrix server offers no other way to do.
   They are part of the declaration, so they can be read before the application runs.

**Provisional:** `bind`, `services`, values from another fragment's application, and applications of
several Workers. They are part of the proposed shape, but no host has started an application that
uses them.

## Additions from the CamelRun and Matrix trials (not confirmed by the human yet)

Added 2026-12-23 after a Node host started CamelRun from its declaration
([camelrun-application-fragment](../research/camelrun-application-fragment.md),
[#1065](https://github.com/statewalker/statewalker-root/issues/1065)). The agents working on it chose
them because the trial needed each one. **The human has not confirmed them**, so treat them as
provisional too:

- `main` names a Worker's built entry, when its configuration names another;
- `{ generated, as: "ed25519-jwk" }` makes a signing key with a `kid`, where random bytes will
  not do;
- `optional` also takes a compatibility flag, and a binding there covers the container of its Durable
  Object's class;
- `credentials` names how the fragment signs in to the application's own API. The host adds the
  credential to the fragment's request (`ctx.application.fetch`), and keeps a key the application
  issues. The fragment gives such a key once and cannot read it back, as point 4 says. It can still
  do whatever that API allows.

The Matrix trial needed one more, not confirmed either: `encoding` (`base64` or `base64url`) on a
generated secret, since the Matrix server cannot decode base64url.

## Consequences

- An application starts again with its host, with nobody present, also when it requires a secret.
- Whoever holds both the host's key and its data can read the secrets. The host's key therefore has
  to be kept apart from the data, and backed up: losing it loses the secrets.
- The spike keeps secrets unencrypted, in a file only the host's user can read. It does not meet
  point 4 and must not be merged as it is.
- No host does points 5 and 6 yet. The spikes' host builds an address from the front server's port and
  a hash of the app runtime's name, and the Matrix spike made its administrator by hand.
- The vault stays the owner's. An application's secret is given to the host, not read from the vault
  when needed.

## Considered options

- **Copying the bindings into the declaration.** A second list to keep in step with the wrangler
  file: camelAI's main Worker alone has 40 entries.
- **Waiting for Cloudflare OS** before adopting the field. Not chosen: the parts it would test are
  marked provisional instead.
- **Secrets in the owner's vault only.** The host could not read them at rest, but an application
  that requires one would stay down after a restart until its owner opened the workbench.
- **Generated secrets on the host, the owner's in the vault.** Two places, and an application that
  requires a secret of its owner's would still wait.

## Still open on #1040

- Where the host's key comes from on each host, and how it is rotated.
- Whether the fragment's package carries the application's build or refers to it.
- How each host starts it: only Node was tried, not a tab, workerd or Cloudflare. How
  Cloudflare gets an application's Workers beside the host's one is part of it.
- How a setup step is written and run: suggested, SQL with parameters that the fragment can run and not
  change; when it runs, and whether twice does harm.
- What becomes of a permanent address when its host moves to another domain, or its app runtime is
  removed.
- Origins and routing. The spike gave each application an origin of its own under the workbench's
  host, per app runtime; that worked, but was not put to the human.
- Authentication. The spike passed the application's own cookies and `Authorization` untouched, and
  never the platform's token; not put to the human either.
- The manager channel. The spike's is `ctx.application` (status, start, stop, give a secret, log, and
  the additions' `fetch`); not put to the human either. Metrics and configuration are not covered.
- Who uses an application through its fragment: the CamelRun trial has one account per app runtime,
  shared by everyone allowed to run the fragment's commands.
- Isolation and budgets, upgrades, backups, and removing an application's data.
- Live objects between an application's Workers on CellB (statewalker/cellb.dev#651).
