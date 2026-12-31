# A moved application is active in one place, and each object carries the history of its moves

**Status**: accepted, 2026-12-31. The human chose "Whole apps, one active place" as what to build
first ([statewalker-root#1215](https://github.com/statewalker/statewalker-root/issues/1215)). The
spec is [statewalker-root#1217](https://github.com/statewalker/statewalker-root/issues/1217); the
trials and measures are in
[`research/moving-running-applications.md`](../research/moving-running-applications.md).

## Context

A person starts an application in a browser tab and wants it to go on, on a server, with the laptop
closed; or takes it from a server to work offline, and brings it back. An application is a set of
Durable Objects, with facets, alarms and running Workflows. A copy that runs in both places would
fire each alarm and run each job twice, and two copies that changed can't be merged: nothing knows
what the application's SQL means.

## Decision

1. **One active place.** An object runs on one host at a time. We do not merge two changed copies.
2. **CellB moves objects, the platform moves applications.** CellB takes a chosen set of objects out
   of a running host and into another (`runtime.moves`). The platform says which objects an
   application is made of, and has the commands and screens.
3. **The source gives up its objects before the target opens them:** `stop`, `receive`, `handOver`,
   `open`. A break at any step leaves the objects active in one place or in none, never in two. Each
   step is recorded in the host's own database and can be repeated with the same move id.
4. **An object carries its history,** the ids of the moves it went through, and not a move number as
   the spec first proposed. A host takes an object it already has only when the incoming history goes
   on from its own. With a number, a copy taken back and a copy that moved on could both be "move 3";
   histories tell them apart.
5. **Taking back is explicit.** After the hand-over the source never opens its copy by itself.
   `takeBack` does so on a person's order, and starts another history: what the other host did since
   can then not come back over it.

## Consequences

- During a move, calls to the moved objects fail with an error that says so. The host's other
  objects answer as before.
- While an application is offline in a tab, the server's copy is closed for everyone.
- After `takeBack`, both copies can be active until the lost device returns. Its work is then to be
  kept as a second application (proposed in the spec).
- Both hosts need workerd's file layout and the same storage names. Cloudflare has no import of an
  object's storage, so it can't be a target yet.
