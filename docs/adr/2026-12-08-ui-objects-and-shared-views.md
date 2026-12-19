# UI as published, reactive, serializable UI objects, carried over A2UI

**Status**: accepted, 2026-12-08. Decisions 4, 5 and 6, and the A2UI conventions listed under Consequences,
amended by
[a2ui-profile-the-one-wire](2026-12-08-a2ui-profile-the-one-wire.md): subscribers speak only the A2UI
profile and never rebuild objects. Decision 8 amended 2026-12-19 (below): only changes to
versioned fields make a write or an action stale. Decided with the human in
[What is the input request envelope, and which request kinds are there?](https://github.com/statewalker/statewalker-root/issues/603),
on the map [FSM process engine: execution, debugging and HITL on statewalker-fsm](https://github.com/statewalker/statewalker-root/issues/586).
It applies to the FSM process engine and to the platform alike, and builds on
[a2ui-client-spec-layer](../../subjects/platform/adr/2026-11-20-a2ui-client-spec-layer.md) (A2UI is
the only declarative UI layer) and
[commands-exposures-and-agents](../../subjects/platform/adr/2026-11-21-commands-exposures-and-agents.md)
(humans are tools).

## Context

The FSM process engine must show data to people and ask them for input, in several places at once
(browser, mobile, CLI, agents), and keep what it shows across a stop and a restart. The platform
has the same need and solves it piecemeal: `ask-user` builds a form for one waiting promise, the
security approvals are published on a slot, workbench dialogs declare `{ title, message, input,
actions }`, and all of it lives in memory, one view at a time, lost on reload.

Six prototypes on statewalker-fsm's branch `claude/hitl-approaches-1796677435` (`protos/hitl-*`,
`protos/views-map`) compared state data with a client protocol, command calls, slots, and
combinations of them. Command calls do not fit (one claiming listener, nothing for late views);
slots alone cannot be serialized or reach remote views; observable data objects, published and
withdrawn by the app core and mirrored to any number of subscribers, meet every criterion.

## Decision

1. **UI is declared as UI objects.** Reactive data objects (the `BaseClass` pattern: `onUpdate`,
   `notify`, `toJSON`, `fromJSON`) hold the data to show and the fields people fill. Showing data
   is the subset: an object with display blocks and no fields.
2. **Actions are objects too.** Buttons, menu items and commands are action objects (label,
   enabled, status, run), observable like the rest.
3. **The app core publishes, updates and removes.** Publishing an object makes it appear in every
   subscriber; removing it removes its components everywhere. Whatever owns the logic does it: an
   FSM state on entry and exit, a platform fragment, an agent. Only the publisher removes what it
   published.
4. **Objects are serializable and transported by stubs.** A server stub serves a set of published
   objects; client stubs rebuild proxy objects of the same classes and send writes back. Any number
   of subscribers (local or remote, over a MessagePort, a Duplex or a WebSocket) see the same
   objects at once; a late subscriber gets the current set.
5. **A2UI is the transport to renderers.** An object is a surface, its data the surface's data
   model, its changes `updateDataModel`, its removal `deleteSurface`; edits come back as two-way
   bound data and actions. Subscribers that are not renderers (a CLI, an agent) may read the plain
   objects.
6. **Types map to components.** A registry per renderer maps each object type to its component
   (a React component, an A2UI catalog component, a CLI printer), extensible by contributions, with
   a generic rendering from the object's schema as the fallback.
7. **The publisher is the authority.** It checks every write against the field's schema and the
   object's rules, orders writes, and broadcasts the result; a refused write goes back only to its
   writer.
8. **Each field has a conflict policy.**
   - Actions such as a submit: the first accepted write wins, against a version.
   - Versioned fields (a pick, an approval's decision, a booking): the first write against a
     version wins.
   - Drafts (fields being filled): the last writer wins, per field, without a version.
   - Continuous values (a map's center and zoom): written together as one field so they never
     tear, ordered by the publisher; a client applies its own edits at once, ignores stale echoes,
     never writes back what it received, and defers remote updates during a user's gesture.

   *Amended 2026-12-19.* **Stale** means changed by someone else since the version the writer
   saw, **in a versioned field**: a versioned write, a republish of the object, or a write made by
   an action's handler (so the first accepted action still wins). Edits of drafts and continuous
   values never make a submit or a versioned write stale; they merge per field, the last writer
   winning. Before, any change of the object counted, so another member's typing, or the same
   member's second tab, refused a submit with a conflict message. Whatever needs the strict
   check (approvals, bookings) holds its decision in a versioned field. The change log records
   each write's policy; an entry without one counts, conservatively.
9. **Local view state stays local.** What belongs to one subscriber (an unlinked map's own view,
   hover, selection) is never published.
10. **Identity and versions.** Every object has an id (its address) and a version.
11. **Objects compose.** One object may refer to another (a picked map point fills a form's
    coordinates); the publisher keeps them consistent.
12. **Restart is free.** A snapshot of the published objects, drafts included, restores the UI;
    subscribers reconnect as late subscribers.
13. **Access decides who may write what.** Each field and action names who may write or run it;
    the publisher enforces it.
14. **Agnostic.** The UI-object layer, the future `@statewalker/shared-views`, depends on neither
    the FSM engine nor the platform, nor on any renderer. The FSM engine and the platform both build
    on it.

## Considered options

- **Command calls per request** (`shared-commands`): one claiming listener per call and no delivery
  to a listener added later, so showing one request in many places needs a registry beside the bus.
  Commands stay for actions with one handler.
- **Slots alone** (`shared-slots`): the shortest path from code to screen, but values hold closures,
  so a restart needs a second copy as data and refusals reach only code in the same runtime. Slots
  stay as one in-process face of the published objects.
- **A2UI messages as the stored form**: a component tree is the renderer's concern; storing data
  objects keeps CLIs and agents first-class and keeps the snapshot small.

## Consequences

- The FSM engine's `hitl` folder implements the objects first, with no dependency, shaped to move
  into `@statewalker/shared-views` unchanged.
- A2UI needs conventions of ours, found in `protos/views-map`, to be checked against A2UI 1.0 and
  named as a statewalker profile:
  - `createSurface` names the object's type, so a client rebuilds the right class;
  - every server `updateDataModel` carries the sequence, the writer and the write id;
  - a client's `updateDataModel` reports a two-way-bound edit, and the server's echo acknowledges it;
  - a refused write comes back as a write result, and an action carries an id and the version it saw,
    its result sent to that client only;
  - a reconnecting client says hello and learns where the snapshot ends, to drop what is gone;
  - an `enabled` binding on buttons, and custom catalog components (a map, a document editor).
- Lessons from `protos/views-map`:
  - the surface's data model is simply the object's JSON, which keeps the A2UI projection and the
    client's proxy rebuild small;
  - the conflict policy splits into three parts, each testable without a browser: ordering and
    last-writer-wins in the publisher, pending writes and acknowledgements in the client stub,
    gestures, throttling and echo suppression in a DOM-free binding per continuous widget;
  - "stale" means changed by someone else since the version the writer saw, in a versioned field
    (decision 8, as amended); comparing against the version alone would make a client's own
    drafts refuse its own submit, and counting others' drafts refuses submits for typing alone;
  - the publisher's events are delivered through a queue, and derived writes (a pick filling
    coordinates) are tagged, or they loop;
  - a widget's events must tell user moves from programmatic ones (Leaflet fires the same events);
  - drafts may hold what the user is typing (`48.`); only a submit enforces the type.
- Not settled yet, for `@statewalker/shared-views`: access and per-subscriber visibility; resending
  pending writes after a reconnect; partial updates for non-field changes; a persisted change log
  for the stale check across a restart; merge policies beyond last-writer-wins (text CRDTs); catalog
  negotiation (a client saying it supports `Map`); coalescing continuous writes in the publisher.
- The platform's `ask-user`, approvals and workbench dialogs can become published objects, gaining
  persistence, several live views and shared drafts; a platform follow-up issue proposes it.
