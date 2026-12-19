# The A2UI profile is the one wire; view types declare their A2UI form

**Status**: accepted, 2026-12-08. Amended 2026-12-19 by [surface-data-and-editor-races](../../subjects/platform/adr/2026-12-19-surface-data-and-editor-races.md): values stay whole, large content by reference, a size guard on the wire; the text merge policy stays deferred. Its scope amended by
[engine-api-and-ui-projection](2026-12-08-engine-api-and-ui-projection.md): the one wire to UI
subscribers; programs inspecting or controlling the engine use the engine API, and the
debug protocol is the engine API's debug module, not an extension of this profile (Consequences,
last item). Decided with the human in
[What is the input request envelope, and which request kinds are there?](https://github.com/statewalker/statewalker-root/issues/603),
on the map [FSM process engine: execution, debugging and HITL on statewalker-fsm](https://github.com/statewalker/statewalker-root/issues/586).
Amends [ui-objects-and-shared-views](2026-12-08-ui-objects-and-shared-views.md) (decisions 4, 5 and
6) and the client protocol decided in
[What is the client protocol?](https://github.com/statewalker/statewalker-root/issues/602).

## Context

[ui-objects-and-shared-views](2026-12-08-ui-objects-and-shared-views.md) let client stubs rebuild
proxy objects, and let CLIs and agents read the plain objects beside the A2UI renderers. That makes
two wires and couples every subscriber to the object classes. Prototype G (`protos/views-a2ui` on
statewalker-fsm's branch `claude/hitl-approaches-1796677435`) tried the other way: four kinds of
subscriber (a React renderer on `@a2ui/web_core` 0.15, the platform's A2UI 1.0; a CLI renderer; an
agent; a frame inspector) that know only A2UI, and view types that declare their A2UI form beside
the object. Every check passed, and every frame was valid against web_core's own schemas except
`hello`.

## Decision

1. **One wire.** Every subscriber talks to a hub through the A2UI profile alone. No subscriber
   rebuilds or sees a view object; view objects are the hub side's implementation. This replaces
   the client protocol's own messages ("What is the client protocol?"): its scopes, addresses,
   versions, writable fields and refusal reasons are carried by the profile.
2. **The profile** (A2UI 1.0 plus as little as possible):
   - `hello { clientId, knownSurfaces, supportedCatalogIds }`, the one frame A2UI lacks: identity
     for access, and resuming surfaces after a reconnect (a surface id is never created twice).
   - A write is a standard `callAgentFunction` of a `setData` function the catalog declares, args
     `{ path, value, base? }`; the call id is `<session>-<n>`, so a re-sent write is applied once.
     The answer is `agentFunctionResponse`: `{ seq, duplicate? }`, or an error with the refusal
     (`stale`, `invalid`, `not-writable`, `gone`).
   - A field update carries the object's new version with it, one frame per write.
   - `/meta/version` is in the data model; buttons send it as `base`, so a versioned submit is
     standard A2UI.
   - An action carries an `actionId`; its outcome is returned in the action's response to its
     runner only, so an action that removes its own surface still reports.
   - `createSurface.metadata.extensions.sw_views` gives each writable path's field policy.
   - A field a subscriber may not write is rendered read-only (disabled), so people and agents do
     not try.
   - Custom catalog components (a map, a document editor), and an optional `tone` hint.
3. **View types declare their A2UI form separately.** `defineViewType({ type, create, a2ui })`
   lives with the app's view types: `a2ui` gives the components an object renders as, which data
   paths write which fields, and which A2UI events run which actions. The hub never reads it; the
   server stub does. `@statewalker/shared-views` ships `ui.*` component helpers and a generic
   fallback form, which is poor for people and agents alike, so every view type declares its own.
4. **One surface per object.** Objects compose by reference, not by several projections.
5. **Field policies are three:** draft, versioned, continuous. A text merge policy waits for a
   document editor.
6. **Writer sessions survive a restart** in a bounded change log (15 minutes or 1000 entries),
   which serves the stale check and duplicate re-sends.
7. **`@statewalker/shared-views`** lives in statewalker-shared (`packages/shared-views`, layer 0),
   depends only on `@statewalker/shared-baseclass`, has the folders `objects`, `hub`, `wire`,
   `a2ui`, `bindings`, and takes access as a `canSee`/`canWrite` policy. React bindings are
   `@statewalker/shared-views-react`; widgets belong to apps.

## Considered options

- **Proxy objects on the client** (the earlier decision 4): subscribers depend on the classes, and
  CLIs and agents need a second wire.
- **Identity from the transport instead of `hello`**: WebSocket, MessagePort and HTTP would then
  behave differently.
- **A new write message proposed to A2UI**: cleaner, but nothing exists yet; `setData` works with
  web_core unchanged and can move to a standard message later.

## Consequences

- web_core's two-way binding writes only locally: a renderer sends each edit through the client
  stub itself.
- web_core refuses component ids that are not UAX #31 identifiers (`submit-label`) at runtime, and
  the whole surface fails: the `ui.*` helpers generate safe ids.
- Stale echoes are dropped by per-connection order and the client's pending edits laid over the
  data, with no sequence number or author on data-model updates.
- The FSM engine's client protocol is this profile; its debug protocol extends it.
