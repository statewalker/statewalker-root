# Data on surfaces: whole values by reference, editor races closed, progress mid-action

**Status**: accepted, 2026-12-19. Decided by the human on
[statewalker-root#213](https://github.com/statewalker/statewalker-root/issues/213), round 1: "yes
to all for #213". It amends
[a2ui-profile-the-one-wire](../../../docs/adr/2026-12-08-a2ui-profile-the-one-wire.md) (decision 5's
text merge policy stays deferred, and a size guard joins the wire) and
[a2ui-client-spec-layer](2026-11-20-a2ui-client-spec-layer.md) ("Not solved yet" is answered here).
The 2026-12-04 answers on #213 are superseded.

## Context

#213 recorded two gaps of the #153 prototype: a large document resent whole on every update, and
an agent's update racing a component's 250 ms write-back. That stack is gone. Every surface is now
a webrun-views view object served through the statewalker A2UI profile, with three write policies
(draft, versioned, continuous), ordered delivery, echo suppression, refusals that reach agents, and
reconnect. The research on the code (webrun-views 0c2db2f, statewalker-platform 154287e; record on
#213) found what is still open:

- Every value travels whole: on every keystroke batch, echo, reconnect and snapshot save, with no
  size guard (`wire/serve.ts`, `declarative/index.ts#sync`, the runtime's `views` snapshot).
- Editor text (a draft field, last writer wins) loses data silently in three places:
  (a) `draftText.remote` (`core.kernel/src/client-half.ts`) replaces unflushed typing with a remote
  text during its 120 ms window; (b) declarative `#sync` writes a reload's value over a user write
  that landed while `load` ran; (c) autosave writes unsaved typing over an outside write to the file.
- Actions publish only when they end, so nothing streams (`busy`, partial agent output).
- The explorer's `window` is one shared field, so two tabs scroll each other.
- The image viewer puts file bytes in the data model as a `data:` URL.

## Decision

1. **Baseline.** webrun-views' model (view objects, the A2UI profile, the three write policies,
   refusals to the writer) is the answer to #213's race question. The 2026-12-04 answers (fine
   paths, append-to-path, a `defineComponent` merge hook, one shared write-back window) are dropped.
2. **Large values.** Values stay whole, at field paths, in stock A2UI: no JSON Patch or append
   extension now. Binary or large content travels **by reference** through the content route, as
   PDF and preview images already do; the image viewer moves to a `uri`. The server stub warns above
   256 KiB per value and refuses above a hard cap below the Workers frame limit, so the cap is never
   hit silently. Text deltas wait for a measured need, in the one-wire ADR's "text merge policy".
3. **Editor races.** Editor `text` stays a draft field. The three silent losses close, each with a
   regression test written first:
   - (a) unflushed local typing wins: `draftText.remote` flushes it and ignores the remote text;
   - (b) declarative `#sync` is compare-and-set: an app write of a key lands only if the hub's
     current value still equals the value the action or reload started from;
   - (c) when a watched file changes while typing is unsaved, autosave stops; the view shows a
     conflict with **Keep mine** and **Take theirs**.
   Editors do not move to `versioned`: app writes carry no session, so every save would make the
   same tab's next keystroke `stale`.
4. **Agents.** On A2UI writes an agent already learns that it lost (`stale` and the other refusals).
   A file write through `system.files` stands; the user's editor shows the conflict (3c). An
   expected version on `FileContent.write` (or on the `edit` command, statewalker-platform#391) is a
   follow-up only if agents need it.
5. **Progress and streaming.** A declarative action can publish while it runs
   (`await context.flush()`), so `busy` and partial output reach the wire. An agent turn streams as
   throttled (about 100 ms) whole writes of a small `current` field at its own path, committed into
   `events` once at the end. No append operation.
6. **Long lists and per-connection state.** The explorer's pattern (a `window` field plus a `scroll`
   action over a cached list, with a cap) is the convention for long lists. Per-connection view
   state is never shared (ADR ui-objects-and-shared-views, decision 9): it lives in a per-connection
   view object keyed by the client id. The explorer's shared `window` is a bug.

## Consequences

- Work, in this order: the three editor races (3a in statewalker-platform's `core.kernel`, 3b and
  3c in webrun-views' declarative layer and the platform's editors); the size guard (webrun-views)
  and the image viewer by reference (statewalker-platform); `context.flush()` (webrun-views) and
  chat streaming (statewalker-platform); per-connection state and the explorer's window.
- A shared document edited by two people at once still resolves by last writer on the text; a
  text merge policy (CRDT or OT) stays deferred until a document editor needs it.
- Related, filed separately: statewalker/webrun-views#25 (inputs lose focus when a view object
  integrates input).
