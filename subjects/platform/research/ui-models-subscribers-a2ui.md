# What does the latest UI doctrine (view objects, subscribers, A2UI) ask of the files app and the workbench?

Research for [statewalker-root#611](https://github.com/statewalker/statewalker-root/issues/611),
2026-12-08. Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Sources

- **Root ADRs on `main`** (merged 2026-12-08, not yet on this branch):
  [ui-objects-and-shared-views](https://github.com/statewalker/statewalker-root/blob/main/docs/adr/2026-12-08-ui-objects-and-shared-views.md)
  (`1ec564a`, #612) and
  [a2ui-profile-the-one-wire](https://github.com/statewalker/statewalker-root/blob/main/docs/adr/2026-12-08-a2ui-profile-the-one-wire.md)
  (`7250b89`, #613). Line numbers below are of those files on `main`.
- **The spec and its platform follow-up**, read through the REST API on 2026-12-08:
  [statewalker-root#614](https://github.com/statewalker/statewalker-root/issues/614) ("Spec:
  @statewalker/shared-views, view objects over the A2UI profile", open) and
  [statewalker/statewalker-platform#149](https://github.com/statewalker/statewalker-platform/issues/149)
  ("Adopt @statewalker/shared-views for ask-user, approvals and dialogs", open).
- **statewalker-shared** `GLOSSARY.md` at `fde2449` (2026-12-08): the terms View object, View
  type, Field, Field policy, Action, Draft, Hub, Stub, Subscriber, A2UI profile.
- **The prototype** `protos/views-a2ui/` of statewalker-fsm, branch
  `claude/hitl-approaches-1796677435` at `c42b78e`: `src/views/hub.ts` (`ViewHub`),
  `src/views/a2ui-server.ts`, `src/client/a2ui-client.ts`, `src/view-types/form.ts`, the React,
  CLI and agent subscribers.
- **The MVC blueprints** of statewalker-sandbox at `0672a85` (2026-12-06):
  `apps/mvc-blueprint-02` and `apps/mvc-blueprint-03` (`README.md`, `docs/ARCHITECTURE.md`,
  `docs/DECISIONS.md`).
- **The platform ADR** [a2ui-client-spec-layer](../adr/2026-11-20-a2ui-client-spec-layer.md).
- **statewalker-platform**, branch `claude/theia-prototype-platform-vpyk2a` at `7d1ecd8`
  (statewalker/statewalker-platform#148): `apps/files/fragments/*/client/`,
  `fragments/system.workbench/src/instances.ts` and `src/requests.ts`,
  `fragments/system.a2ui/src/system-a2ui.ts`.

## Answer

The doctrine, as of 2026-12-08, is: **what a person or an agent sees and fills is a published view
object** held by a hub; **every subscriber speaks only the A2UI profile** to that hub; **actions
are objects** with `enabled` and a status; **local view state stays local**. The files app follows
none of this yet: its state is module-level React stores and component `useState`, its "views" are
React components, its two A2UI surfaces are built by the client for itself, and its dialogs go
through the workbench's own `DialogRequest`. That is not a defect today, because
`@statewalker/shared-views` does not exist yet (#614 is open) and the platform's adoption is
planned for ask-user, approvals and dialogs first (platform#149). The concrete changes, listed in
§4, are small to name and should land after #614 and platform#149, in that order: dialogs first
(they come for free with platform#149), then the File Properties surface, then the Explorer and file
panels, then editor dirty/save. Selection, cursor, hover, drop targets and context keys stay local.

## 1. The doctrine in one page

**View objects, not components.** UI is declared as reactive data objects (the `BaseClass`
pattern: `onUpdate`, `notify`, `toJSON`, `fromJSON`); showing data is the subset with display
blocks and no fields (ui-objects ADR, Decision 1, l.31-33). Actions are objects too: "label,
enabled, status, run" (l.34-35). The glossary of statewalker-shared names them View object, Field,
Action, and says of Action: "Avoid: intent, command" (`GLOSSARY.md`, `fde2449`).

**The publisher owns them.** "Whatever owns the logic does it: an FSM state on entry and exit, a
platform fragment, an agent. Only the publisher removes what it published" (l.36-39). It is "the
authority": it checks every write against the field's schema, orders writes, and sends a refusal
only to its writer (l.51-53).

**Three field policies.** Versioned (a submit: first accepted write wins against a version), draft
(last writer wins per field), continuous (one field written together, echoes ignored, remote
updates deferred during a gesture) (l.54-59; a2ui-profile ADR, Decision 5).

**Local view state stays local.** "What belongs to one subscriber (an unlinked map's own view,
hover, selection) is never published" (l.60-61). This is the rule that decides most of §4.

**One wire.** "Every subscriber talks to a hub through the A2UI profile alone. No subscriber
rebuilds or sees a view object" (a2ui-profile ADR, Decision 1). The profile adds to A2UI 1.0:
`hello { clientId, knownSurfaces, supportedCatalogIds }`; writes as a `callAgentFunction` of a
`setData` the catalog declares, `{ path, value, base? }`, answered `{ seq, duplicate? }` or a
refusal `stale`/`invalid`/`not-writable`/`gone`; `/meta/version` in the data model so a button
sends it as `base`; an `actionId` whose outcome goes to its runner only; field policies in
`createSurface.metadata.extensions.sw_views`; non-writable fields rendered disabled (Decision 2).
**One surface per object** (Decision 4).

**View types declare their A2UI form.** `defineViewType({ type, create, a2ui })` gives the
components, which data paths write which fields, and which events run which actions; the hub never
reads it, the server stub does (Decision 3). The prototype's `Form` is the worked example:
`addField("name", …)`, `addAction("submit", "Submit")`, and an `a2ui` block of `ui.textField`,
`ui.button` and `ui.notice("submitStatus", "/meta/actions/submit/error")`
(`protos/views-a2ui/src/view-types/form.ts`, `c42b78e`).

**Where it lives.** `@statewalker/shared-views` in statewalker-shared (`packages/shared-views`,
layer 0), depending only on `@statewalker/shared-baseclass`, folders `objects`, `hub`, `wire`,
`a2ui`, `bindings`, access as a `canSee`/`canWrite` policy; React bindings in
`@statewalker/shared-views-react`; "widgets belong to apps" (Decision 7).

**What stays.** "Commands stay for actions with one handler"; slots "stay as one in-process face
of the published objects" (ui-objects ADR, Considered options, l.75-80). So the command bus is not
replaced: an action object's `run` may call a command.

**How it relates to the platform's own ADR.** The a2ui-client-spec-layer ADR made A2UI 1.0 the
only declarative UI layer, with "rarely a static surface declared by a client half" and
"Hand-written views are plain React" (Decision 1), and two-way binding for editable state
(Decision 4). The new ADRs keep A2UI as the wire and add the hub and the profile; they do not say
hand-written React views must go (**inference**: a view that shows only local view state, such as
a text editor's buffer, has nothing to publish).

**How it relates to the MVC blueprints.** Blueprint 03 (2026-12-06) reached the same shape in one
process: "Models are interfaces", "The UI expresses intent by changing models", an
**ActionModel** that "only says 'do it'" with no payload, enablement derived in the model, actions
as extension points, every disposal through a registry (`README.md` l.9-13; `DECISIONS.md`
D2-D5, D8). The ADRs generalise it across processes: the ActionModel becomes the action object,
the data model becomes published fields, and the slot becomes one in-process face (**inference**).

## 2. What apps/files does today

| Aspect | Today | Source (`apps/files/fragments/`) |
|---|---|---|
| Explorer state | one module-level store (`let state`), read with `useSyncExternalStore`; commands change it | `files/client/state.ts` l.3-4, 23, 48-49 |
| File panel state | nine `useState` in the component: mounts, entries, error, notice, selected, cursor, anchor, drop target, version | `files/client/file-panel.tsx` l.73-83 |
| "The selection" for commands | a global source, the Explorer's or the last panel's | `files/client/selection.ts` l.1-20 |
| Explorer surface | an A2UI surface created by the client half for itself, `origin: "user"`, one `FilesTree` component bound to `/roots` | `files/client/explorer.tsx` l.47, 55-65 |
| Properties surface | client-built surface bound to `/file`; its actions call `files/open`, `copy-path`, `reveal`; updated by `updateDataModel` on every selection change | `files/client/properties.tsx` l.77, 111-113, 133-160 |
| Dialogs | `dialogs.show(…)`: open-with, default-editor, open-file, name prompts, delete; the workbench's `DialogRequest` | `files/client/commands.ts` l.258, 303, 330, 400, 495; `system.workbench/src/requests.ts` l.34 |
| Panel identity, title, dirty | `ViewPanel` (`setTitle`, `setDirty`, `setContext`, `onWillClose`, `isActive`), copied by shape into each fragment | `system.workbench/src/instances.ts` l.44-67; `files/client/panel.ts`; `text-editor/client/editor/panel.ts` |
| Context keys | `setContext` for menus, keybindings, status bar: `filesItemKind`, `filesStorage`, line/column, language, words | `files/client/explorer.tsx` l.80, `tree-view.tsx` l.66, `file-panel.tsx` l.199; `text-editor/client/editor/file-editor.tsx` l.107, 127, 141 |
| Editor dirty and save | `session.saved` compared with the buffer, `setDirty`, a `save` command per editor fragment, a "Save changes?" dialog in `onWillClose` | `text-editor/client/editor/file-editor.tsx` l.2-4, 41-79, 146 |

Two observations. First, the Explorer and Properties surfaces are exactly the "rare static surface
declared by a client half" of the platform ADR, but used as a renderer for client state rather
than as a server's form: the client is both publisher and subscriber, with no hub between
(**inference**). Second, `system.a2ui` already distinguishes surface origins (`server`, `user`,
agent) and refuses a surface re-created by another origin
(`fragments/system.a2ui/src/system-a2ui.ts` l.238, 383); platform#149 leaves open whether it takes
the profile's `hello` and `setData` itself or behind a thin client stub.

## 3. What should be published, and what should stay local

Applying Decision 9 ("Local view state stays local") and Decision 3 (the publisher owns logic):

| State | Publish? | Why |
|---|---|---|
| Mounts and their titles (Explorer roots) | yes, one object | the files fragment owns them; an agent or a second window should see the same list (**inference**) |
| A folder listing shown in a panel | yes, per open panel | it is data the fragment computes; a CLI or agent subscriber can read it |
| Panel folder and sort | yes, as draft fields of the panel object | today it is saved in the panel's `input` (`panel-model.ts` `sortOf`); a draft field gives the same restore through the snapshot (ui-objects Decision 12) |
| Selection, cursor, anchor, hover, drop target | **no** | named local by Decision 9 |
| Clipboard (cut/copy) | no (**inference**) | per user session; it never needs a second subscriber |
| File properties | yes, one object | display-only object, refreshed by its publisher |
| Dialogs (name prompt, delete, open-with, clash) | yes | platform#149 moves `DialogRequest` onto view objects |
| Editor buffer, line/column | no | local to one CodeMirror view; too large and too fast for draft fields until a text merge policy exists (a2ui-profile Decision 5) |
| Editor dirty flag and Save | yes, as a field and an action | lets an agent see and run Save; the action's `enabled` follows dirty |
| Context keys (`setContext`) | no | they are the workbench's input to `when` clauses of the local subscriber |

## 4. Concrete changes

### Files app

1. **Dialogs become view objects (with platform#149, not before).** Each `dialogs.show` call in
   `commands.ts` stays a call; what changes is underneath: the workbench publishes the
   `DialogRequest` as an object with a draft field (the name input) and actions (OK, Cancel)
   carrying versioned submit. The files fragment's code changes only if the dialog API changes
   shape (**inference**). Gain: a pending "Name of the new file" survives a reload and an agent
   can answer it.
2. **File Properties becomes a view type.** Replace the hand-built `propertiesSurface` and the
   per-selection `updateDataModel` (`properties.tsx` l.77-160) by a `FileProperties` object
   published by the files fragment's client half, with display fields (name, size, modified,
   type, mount) and three action objects `open`, `copy-path`, `reveal` whose `run` calls the
   existing commands. Its `defineViewType` `a2ui` block replaces the inline component list. The
   selection stays local: the view tells the publisher which uri to describe through its local
   subscriber, and the publisher republishes (**inference**: the ADRs do not say how a local
   selection feeds a published object; the simplest reading is a write of a `uri` draft field by
   the one renderer that owns the selection).
3. **One surface per object.** The Explorer and Properties are two objects, two surfaces, as today;
   a file panel is one object per open panel. No object is shown in two projections (Decision 4).
4. **Explorer roots become a published object.** `explorerSurface` (`explorer.tsx` l.55-65) becomes
   an `Explorer` view type whose field `roots` is the mounts list; `FilesTree` stays a custom
   catalog component (a2ui-profile Decision 2, "Custom catalog components"). Expanded folders and
   the selected node stay in the tree component (local).
5. **File panels publish their listing and settings.** `file-panel.tsx`'s `mounts`, `entries`,
   `error`, `notice` move into a `FilePanel` object; `selected`, `cursor`, `anchor`, `dropTarget`
   stay `useState`; `version` disappears (the object's version replaces it). `sort` and the
   folder become draft fields, so the panel's `input` no longer carries them (**inference**).
6. **Toolbar and context-menu entries become action objects where they have state.** Commands
   whose enablement depends on the published data (Go Up at a mount root, Paste with an empty
   clipboard) become actions with derived `enabled`, as blueprint 03's `createAction({ when })`
   (D4). Commands with one handler and no state stay commands (ui-objects Considered options).
   `when` clauses over context keys stay for menus (**inference**: the ADRs say nothing about the
   workbench's menus).
7. **Editors publish dirty and Save.** In `text-editor` (and `markdown`, `portable-text`), a small
   `EditorDocument` object per open file with `uri`, `dirty` and actions `save`, `revert`; the
   three per-fragment `save` commands then become `run` of the action. The buffer stays in
   CodeMirror. `onWillClose`'s "Save changes?" becomes a dialog object (item 1).
8. **Remove the module-level stores last.** `state.ts`'s `useSyncExternalStore` store and
   `selection.ts`'s global source are replaced by the published objects and by the local
   selection of whichever view is active; until then they can coexist, the published object
   being written from the store (**inference**).

### Workbench `ViewPanel`

9. **Keep `setContext`, `isActive`, `onDidChangeActive` as they are.** They serve the local
   subscriber (menus, keybindings, status bar).
10. **Make title and dirty readable from a published object.** Today `setTitle`/`setDirty` push
    into the workbench (`instances.ts` l.52-55). Add an optional `panel.bind(objectId)` (name
    illustrative) so the tab's title and dirty dot follow the view object's `title` and a
    `dirty` field; the push methods stay for views without an object (**inference**).
11. **`onWillClose` asks through a dialog object.** Its veto handler can stay a function; the
    question it asks becomes item 1's dialog object.
12. **Export `ViewPanel` from one place.** Every fragment copies the interface by shape
    (`files/client/panel.ts` l.1-3, `text-editor/client/editor/panel.ts`); a shared type module
    (or `client.core`) removes the copies before any of the above changes its shape. This is
    also work item 2 of [files-app-packaging](files-app-packaging.md).
13. **`input` keeps only what opens the view.** A panel's input should name the object to show
    (a folder uri, a file uri); everything the view edits after opening lives in the object
    (**inference**).

### Order

`@statewalker/shared-views` (#614) → `system.a2ui` takes the profile (platform#149's open point)
→ dialogs, ask-user, approvals (platform#149) → items 2, 4, 5 → item 7 and 10 → item 8. Item 12
can land at any time.

## 5. Open questions

- **Who publishes a client half's objects, and where is its hub?** The ADRs place the publisher
  wherever the logic lives (a fragment); for a client-only fragment the hub would run in the
  browser beside the workbench (**inference**). For the files server half on CellB
  ([files-on-cellb-workerd](files-on-cellb-workerd.md)), the listing could be published by the
  server half and the browser would be a remote subscriber; neither ADR decides this.
- **How does local selection feed a published object** (item 2)? A draft field written only by the
  owning renderer works but publishes a value Decision 9 calls local.
- **Does `system.a2ui` stay origin-based** (`server`, `user`, agent) once every surface comes
  from a hub? platform#149 leaves it open.
- **Large and fast data** (editor buffers, long listings): no policy yet beyond the three; the
  a2ui-profile ADR defers a text merge policy until a document editor needs it (Decision 5).
