# The FSM process engine as a fragment: one engine per app runtime, panels as view types

**Status**: accepted, 2026-12-15, reversible. Spec [#782](https://github.com/statewalker/statewalker-root/issues/782). Settled on
[statewalker-root#645](https://github.com/statewalker/statewalker-root/issues/645) (comment of
2026-12-15) against the platform model of `apps/platform-model`
([prototype-is-the-platform](2026-12-14-prototype-is-the-platform.md)). Amended 2026-12-15 by the
human's answer to Q1 on #645: the fragment's permanent repository is
`statewalker-platform-fragments`, which holds several fragments (point 1); and by the answer to
Q2: statewalker-fsm's explorer and debugger apps become one application (Consequences).

## Context

The engine (`@statewalker/fsm-process.core`, spec
[#650](https://github.com/statewalker/statewalker-root/issues/650)) runs today as two apps of
statewalker-fsm, the explorer and the debugger. Its direction for the platform was set in #641,
#618 and #642: a server half on `fsm-process.core/durable-object`, the panels as workbench views
with one A2UI connection each, roles mapped through the access policy, agents through a host
binding, celld in the conformance runs. Since then the platform settled on one model: one app
runtime per workspace, one fragment instance Durable Object per (app runtime, fragment), UI as view
objects shared by a workspace's connections and sent as A2UI surfaces, Biscuit callers with
`read` / `write` / `admin` levels, and CellD out of the target runtimes
([app-runtimes-and-fragment-instances](2026-12-11-app-runtimes-and-fragment-instances.md)).

## Decision

1. **Id and package.** `org.statewalker.fsm-process`, `@statewalker/fragment.fsm-process`
   ([fragment-and-key-naming](2026-12-14-fragment-and-key-naming.md)). Built first in
   `apps/platform-model/fragments/org.statewalker.fsm-process`, beside the other non-core
   fragments, until the platform packages a fragment repository needs are published (#644). It
   then moves to **`statewalker-platform-fragments`**, a repository of several fragments, this one
   among them (decided by the human, #645 Q1; the move is #791).
2. **One engine per app runtime.** The fragment instance hosts the engine and its run directory,
   the shape of the engine's `EngineObject` with the app runtime as its tenant. One object per run
   (`RunObject`) waits until the platform lets a fragment own objects beyond its instance
   (since 2026-12-19: keyed instances, amendment below).
3. **Each panel is a view type.** The explorer's surfaces (library, start, runs, run) and later the
   debugger's are view types the fragment contributes, opened by its commands and View menu items.
   They keep the engine's explorer contract (surface ids, fields, actions, component names), so the
   engine's React components render them as the fragment's client half. The page docks every
   surface in its own panel: one surface per panel over the page's one connection meets #618's
   "any tab, dock or sub-dock" without a connection per panel.
4. **Views per principal.** The engine projects per actor, the platform's view objects are shared:
   the fragment opens its views per user (the user in the view's params and id), and reads as that
   user. Hiding them from other principals' connections is the platform's identity work (#740).
5. **Roles by level.** The runtime half gives the server half an `Actor` and the caller's level;
   the server half's `AccessPolicy` maps `read` → `run.read`; `write` → also `process.start`,
   `run.answer` as the request's addressee, and `run.cancel` of one's own runs; `admin` → every
   act. Narrower rules (per process, path rules) come with #740.
6. **Requests stay the engine's.** Engine requests are durable form data, answered on the run's
   state views, opened as workbench views and announced by a `Workbench` notification. The
   platform's `ask-user` and dialogs (statewalker/statewalker-platform#149) stay for ephemeral
   questions; an agent state asks a person through an engine request.
7. **Agents and tests.** Agent adapters reach statewalker-ai through a host binding the fragment
   declares, built once the real engine is in (#785, then #789). The server half runs the engine's conformance scenarios on
   workerd and CellB (Node, Bun, browser); celld's place in #642 is taken by these hosts.

## Considered options

- **One A2UI connection per panel.** Rejected: on the platform a surface is already placed on its
  own, and every connection is one more WebSocket and hub subscription to keep.
- **The engine's own view hub behind a bridge** (its `Explorer.connect(actor, port)` served from the
  fragment instance, its surfaces forwarded into the runtime's hub). Rejected for now: two hubs for
  one surface, and the instance would push to the page past the runtime. Kept as the fallback if
  porting the projection proves costly.
- **One object per run first** (#770's design). Deferred: the platform has no fragment-owned
  objects besides the instance; the human chose one engine per tenant for the apps (#768).
- **The fragment in statewalker-fsm.** Rejected (#645 Q1): statewalker-fsm would depend on
  statewalker-platform.
- **One repository per fragment** (`statewalker-fragment-fsm-process`, as
  [platform-project-and-fragment-repositories](2026-11-19-platform-project-and-fragment-repositories.md)
  point 4 has it). Rejected by the human (#645 Q1): several fragments share
  `statewalker-platform-fragments`.

## Consequences

- statewalker-fsm exports the explorer's projection as functions over `EngineApi` (#784), so the view
  types call them instead of copying `explorer/explorer.ts`.
- The fragment swaps its stand-in engine for the real one (#785) once `fsm-process.core` is published
  (#669).
- statewalker-fsm's explorer and debugger apps become one application on the platform,
  `org.statewalker.app.processes` (the human's answer to Q2 on #645, 2026-12-15; the grouping of
  #762), migrated with the others (#763, ticket #792).
- The platform gives a fragment its caller as a principal (`RuntimeApi.principal()`: user and
  level), first built in statewalker/statewalker-platform#201.

## Amendment, 2026-12-19: published from statewalker-platform

By [packaging-and-first-publish](2026-12-19-packaging-and-first-publish.md) (#712): `statewalker-platform-fragments` is not created; `@statewalker/fragment.fsm-process` is published from statewalker-platform's `fragments/` (#791).

## Amendment, 2026-12-19: one keyed instance per run

Point 2's deferral is lifted by [keyed-fragment-instances](2026-12-19-keyed-fragment-instances.md)
(#793): once the platform has keyed instances, each run lives in its own (key = the run id), and the
run directory and the library stay in the main instance, built on statewalker-fsm's federated
engine API and Restart from here across objects (#770).
