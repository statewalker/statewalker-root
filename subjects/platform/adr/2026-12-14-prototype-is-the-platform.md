# The platform-model prototype is the platform

**Status**: accepted, 2026-12-14. Decided by the human on the spike
[statewalker-root#747](https://github.com/statewalker/statewalker-root/issues/747): "Everything
should be aligned to the prototype - it implements a working platform, which should be evolved to
a product." Points 1 and 2 below are that decision. Points 3 to 6 are what the session that wrote
this ADR proposes follows from it; each is confirmed or changed by the human in the grilling of
its ticket. It concerns every plan of the map
[statewalker-root#699](https://github.com/statewalker/statewalker-root/issues/699) and the spec
[statewalker-root#732](https://github.com/statewalker/statewalker-root/issues/732). The model the
prototype tests is [platform-model-spike](../research/platform-model-spike.md); what it built is
described in [platform-functional-description](../research/platform-functional-description.md).

## Context

The spike #747 built the platform model as a prototype: statewalker-platform, branch
`prototype/platform-model`, folder `prototypes/platform-model/`. Its README calls it throwaway,
never merged. It now runs one model on four hosts (node, workerd, CellB, the browser):
- adapters and typed tokens, Workspace / Project / Resource, fragments and app runtimes;
- the profile, settings and the vault, storages registered per host;
- the UI as view objects over A2UI, a files application at par with `apps/files`, languages;
- one closed edge with Biscuit tokens and an authorizer in the runtime, MCP tools, the edge across
  HTTPeers.

Until now the plan was the other way round. The prototype was evidence, the API review
(#703–#707, #709, #712) was to decide the design, and the packages were to be built afterwards,
from the existing kernel family and the ADRs. That leaves two designs, the decided one and the
working one, and every decision has to be reconciled twice.

## Decision

1. **The prototype is the platform's code base.** It is no longer throwaway. It evolves into the
   product by small, tested steps; nothing is rebuilt from scratch beside it.
2. **The prototype is the reference; plans align to it.** Where a plan, a spec, an ADR, a ticket
   or an existing package disagrees with what the prototype does, the document is amended to
   match the prototype. The prototype changes only by a deliberate step (a ticket, test-first),
   never to fit an older document.
3. **Proposed: the API review records, it does not redesign.** #703–#707, #709 and #712 stay
   grillings the human runs (`/grilling <ticket>`), now with the prototype as the answer to check:
   what it does, its gaps and the ADR amendments that follow. A question
   the prototype has not answered (#706, natures and builders) is answered by building it into the
   prototype.
4. **Proposed: the decisions taken while building N1–N3 are the platform's**, to be confirmed
   in their ADR amendments (through #704 and #712):
   - the authorizer runs in the app runtime, the edge checks only the signature and the expiry;
   - a command's token declares `access` (read, write, admin) and `expose` (agent, mcp);
   - a reader runs no view action;
   - a peer grant is the owner's token narrowed with `check if peer("…")`, revocation ids in the
     runtime's configuration.
5. **Proposed: the existing statewalker-platform packages are kept only where the prototype uses
   them.** The others are candidates for retirement, decided on #712. Each is decided on its own; a published one goes to
   the attic and is deprecated, never renamed or reused.
6. **The layering and release rules still hold** (they are the root's, not new here). Code the prototype copied from a lower layer
   (statewalker-shared's `shared-views`, with `AccessPolicy.canRun` and `ServeOptions.clientId`
   added) goes back upstream and is released before the platform depends on it. Package names
   follow the root `CLAUDE.md` rule when the prototype's modules become packages.

## Consequences

- The question "does the prototype freeze once packages start, or keep growing?" is answered: it
  keeps growing, and it becomes the product.
- The prototype needs a path onto statewalker-platform's `main`: pull requests through the merge
  gate, CI on the four hosts, and its README no longer saying "throwaway, never merged". Until it
  lands, the branch is the platform's development line.
- The spec #732 and its tickets (#736–#742) and #740 (identity and access) are built in the
  prototype's code, starting from what N0–N3 already built.
- The [platform-naming-and-layout](2026-12-10-platform-naming-and-layout.md) proposal is decided
  on #712 against the prototype's modules, not against the current 52 packages.
- Earlier platform ADRs stay in force where the prototype agrees with them. Where it does not,
  they are amended as the tickets above reach them.

## Amendment, 2026-12-14: how it lands

Decided by the human on #747: "Land it as it is, then split module by module." The prototype
moves onto statewalker-platform's `main` in its folder, as it is (its README no longer calling it throwaway), through a pull request and the
merge gate, with CI running its checks on the four hosts. Each module then moves out into its own
package (or fragment) in its own pull request, one at a time, the platform running green after
each. Nothing is split while it lands.

**Where it landed (2026-12-14):** at the human's request ("Move the prototype in apps") it landed as
`apps/platform-model/`, not `prototypes/platform-model/`: statewalker/statewalker-platform#181. It
stays outside the pnpm workspace, with its own npm lockfile and Biome configuration, until its
modules are split out.
