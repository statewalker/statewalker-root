# The fragment declaration API on hello and notes: what held, what did not, and the counts

Prototype for [statewalker-root#961](https://github.com/statewalker/statewalker-root/issues/961) on
the map [#959](https://github.com/statewalker/statewalker-root/issues/959), run on 2026-12-20. It
tries the accepted ADR [fragment-declaration-api](../adr/2026-12-20-fragment-declaration-api.md)
(points 1 to 14) on two real fragments. The code is `experiments/declaration-api/` in
statewalker/statewalker-platform#505 (draft, PROTOTYPE, not for merging; branch
`claude/961-declaration-api-prototype`). Each number below comes from a script there:
`scripts/count.ts`, `scripts/build-api.ts` and `scripts/run.ts <host>`. Statements marked
**(inference)** are this note's reasoning, not something the prototype ran.

## Question

Does the API hold on real fragments? Rewrite `org.statewalker.hello` and one heavy fragment in it,
behind a shim over today's kernel. Count files, lines, the concepts an author meets and the places
a command is declared, before and after. Check what OpenAPI and MCP show of a declared error. List
what did not fit.

## Short answer

- **It holds.** Both fragments run unchanged in behaviour on Node, workerd and CellB on Node. The
  shim is about 510 lines of code over today's `core.kernel`, with no core package changed. Their
  tests are ported: 22 pass, and a seven-step cross-host scenario passes on each host. An unmigrated fragment
  (notes-export) works against the rewritten notes through its adapter.
- **What shrinks is the scattering, not the size.** Each command is declared at 2 sites, and its
  title is written once (before: up to 5 sites and 4 titles, in notes). Hello drops from 7 source
  files to 3, its client half and its hand-written checks gone. Code lines fall 12 % (hello) and 5 %
  (notes). The contracts now say more (outputs, errors, limits), and that more than fills the space
  saved. The concepts an author meets go from 18 to 15 in hello (seven leave, four arrive) and from
  17 to 16 in notes (five leave, four arrive).
- **Declared errors work end to end in the shim, but today's wire drops them.** MCP gets only the
  message, and the JSON API only `{ error: <message> }`. The ADR's OpenAPI `oneOf` and MCP
  `structuredContent` are built from the token and pass MCP's own schema. The runtime's two
  generators and the edge need the change.
- **Seven things did not fit** (below), and six smaller points. Four were put to the human and accepted on 2026-12-20: how a caller
  reaches an adapter, where a command's title lives, the codes and status of a refused input, and
  what a nested command's failure becomes. The others are reversible, and are proposed as
  amendments to the ADR in the same root pull request.

## What was built

The shim (`shim/`: `contract.ts`, `declare.ts` and `index.ts`, 513 code lines; `wire.ts`, 100 more)
is the API of the ADR, compiled into today's kernel contributions:

| ADR point | In the shim |
|---|---|
| 1. one command declaration | `command(Token, run, { title, menu })`, compiled to a kernel command and its menu items |
| 2. adapter declared once, the only gateway | `adapter(Token, (f) => impl)`; commands and views get only `ctx.get(Token)`; `contributes` gets no `server` |
| 3. the caller by default | the adapter's `f.server` is `f.for(caller).server` for the call's caller; `f.asRuntime().server` is explicit |
| 4. Workflows only in the server part | `defineServer(methods, { workflows: { name: Class } })`; a short form `workflow(({ payload, step, server, job }) => …)` with typed `server.greet(name)` |
| 5. `viewType` with `title` and `icon` | taken by the shim; the view object's `title` set from `views.<type>`; no client half in hello |
| 6. `input`, `output`, `errors` | `commandToken(id, { input, output, errors })`, types inferred from Standard JSON Schema objects |
| 7. JSON Schema at run time | converted once when the token is made (S1); `scripts/build-api.ts` does it ahead (S4) |
| 8. Valibot in the docs | both `api.ts` in Valibot, through `@valibot/to-json-schema` |
| 9. `@cfworker/json-schema` behind `validate` | `validate(schema, value)`; input checked fully before `run` |
| 10. declared errors | `fail(Token, code, data)`; data checked, message from `error.<code>` or the schema's `description`; an undeclared throw becomes `internal`, logged |
| 11. what `api.ts` exports | `ID`, tokens, constants; imports only declaration functions and Valibot |
| 12. schemas only on commands | adapter and change tokens are types; `changeToken`, `on: [Change]` from #497, its hub in the shim |

**The heavy fragment: notes, not system.files.** Notes has all its declaration surface in five
files, so all of it could be rewritten and counted. It also has what hello lacks: commands with
several menu items and a key, a dialog (`Workbench.ask`), an extension point other fragments fill
(`NoteActions`), a React component of its own (NoteEditor), and a fragment in today's API that
uses its adapter (notes-export). system.files is 4,454 lines in 30 files, most of them implementation (its
operations, projects, natures and editor). Rewriting only its declarations would have measured a
slice. Its adapters were
read instead, and they are what finding 4 is about.

## Results

- **Tests** (`pnpm test`): 22 pass. Of these, 18 are ported from the two fragments (`app.test.ts`,
  `contract.test.ts`, and notes' `client.test.tsx`) and 4 are `tests/wire.test.ts`. Hello's
  `client.test.ts` is gone with its client half; notes' client test now checks that the view
  type, not the client half, carries the tab's title and icon.
- **Hosts** (`node scripts/run.ts node|workerd|cellb`): every step passes on all three.
  1. Greet follows the setting.
  2. The input schema refuses a blank name, a 101-character name and a wait of 0.
  3. The count survives a restart.
  4. The Hello view reloads on `GreetingsChanged`, from its own action and from a command.
  5. The server part's Workflow greets once across a restart, and an unknown job is `not-found`.
  6. The job is alice's (the adapter acted as the caller), and a waiting job is cancelled.
  7. Notes are added, removed and kept across a restart, with `not-found` and a refused blank
     note. The Notes view reloads on `NotesChanged`, and notes-export's button runs from it.
- **The S4 step** (`node scripts/build-api.ts`) writes `api.json` (id, version from package.json,
  every command with its access, exposure, three schemas, title and menus) and `api.js`. `api.ts`
  bundled with Valibot and its JSON Schema converter is **5.6 KB** gzipped (hello) and **5.7 KB**
  (notes). The generated `api.js` is **0.6 KB** for each, with no Valibot.

### A declared error on the wire (`tests/wire.test.ts`)

`RemoveNote` declares `errors: { "not-found": { id } }`; `GreetingJob` does too, with `{ job }`.

| | Today's runtime, unchanged | The ADR's, built from the token (`shim/wire.ts`) |
|---|---|---|
| MCP `tools/list` | `inputSchema` as converted from Valibot, with `description`, `pattern`, `maxLength`; **no `outputSchema`; the error nowhere** | `outputSchema` (a non-object output wrapped as `{ result }`); the codes in `description`, since a Tool has no field for them; passes the MCP 2026-07-28 `Tool` schema |
| MCP `tools/call` failing | `isError`, `content: [{ text: 'No note "n9"' }]`, no `structuredContent` | `isError`, the message as text, `structuredContent: { code: "not-found", data: { id: "n9" } }`; passes `CallToolResult` |
| JSON API / OpenAPI | `{ error: 'No note "n9"' }`; the operation has `requestBody` only, every response `OK` | `200` = output; `400` = `invalid-input`; `422` = `oneOf` the declared errors' envelopes `{ error: { code, message, data } }`; `500` = `internal`. The failure fits its own `422` schema, and a wrong code does not |

A refused input never reaches the handler on any path. Over MCP, a blank note is answered
`Invalid arguments: text: The note's text (not empty)`. Today's runtime checks the input with its
own subset first, which ignores the new keywords, and then the shim checks it fully.

## Counts

From `node scripts/count.ts`. Source files are those of `src/` and `client/`; code lines leave out
blank and comment lines. The package files (`package.json`, `tsconfig.json`, `tsdown.config.ts`,
`vitest.config.ts`) are not counted. The prototype shares one package for both fragments, so it
says nothing about them; they are plan A's presets.

| | hello before | hello after | notes before | notes after |
|---|---|---|---|---|
| Source files | 7 | 3 | 6 | 5 |
| Code lines | 294 | 259 (−12 %) | 412 | 390 (−5 %) |
| of which `api.ts` | 61 | 82 | 47 | 59 |
| Test files | 3 | 2 | 3 | 3 |
| Sites a command is declared at: total (most for one command) | 11 (3) | 10 (2) | 17 (5) | 12 (2) |
| A command's title written: total (most for one) | 6 (2) | 5 (1) | 11 (4) | 6 (1) |
| Concepts an author meets (below) | 18 | 15 | 17 | 16 |

"Sites" are the token, the handler and each separate `menu(…)`. After the rewrite, every command
has two: its token in `api.ts` and its one `command(…)`. Notes' `ShowNotes` goes from 5 sites and 4
titles to 2 and 1. Two of notes' menu items keep a title of their own, because a status bar says
"New Note" and "Notes view", not the command's title.

Files after: hello `api.ts`, `index.ts` (adapter, commands, view, setting) and `server.ts` (with
its Workflow). Notes keeps `views.ts` apart (122 lines of A2UI) and its client half, which now only
defines NoteEditor.

### Concepts an author meets, by hand

One concept per idea an author must learn; a command and what it runs against (`scope`, now
`ctx`) count as one, on both sides. The script's "platform names used" (hello 35 → 32, notes
33 → 33) counts names, not ideas, and is printed beside these.

**Hello before (18):** the fragment definition; tokens with generic types; the kernel's JSON
Schema subset; `command` and `scope`; `menu`; `viewType`; the A2UI builders; settings (`setting`,
`settingsGroup`, `f.setting`); texts (`L10n` translator); the server half (`defineServer`,
`ServerContext.kv`); `FragmentLink` (`f.server`); acting for the caller (`f.for(caller)`); the
Workflow class (`WorkflowEntrypoint`, `run(event, step)`, `this.env.server("greet", …)`);
`bindings.workflows`; jobs (`ctx.jobs`, `env.job`); `Views` (`open`, and `list` with `reload` to
refresh); the client half (`ClientRenderer.surface`); errors as thrown text, with the limits checked
by hand.

**Hello after (15):** the fragment definition; tokens with `input`, `output` and `errors`; a schema
library (Valibot, and `toStandardJsonSchema` around each schema); `command` with `title` and
`menu`, and its `ctx` (`get`, `t`, `runtime`, `workspace`); the adapter and its `f.server`; `viewType` with
`title`, `icon` and `on`; the A2UI builders; settings; the server part (`defineServer`, `kv`,
`emit`); typed changes (`changeToken`, `changed`); the Workflow short form (`workflow(fn)`:
`payload`, `step`, `server`, `job`); jobs; `Views.open`; declared errors (`fail`); and the explicit
runtime (`f.asRuntime()`), which an author must know exists though hello never calls it.

Gone (7): the kernel's subset and the hand checks; `menu` apart; texts apart (now `ctx.t`);
`f.for`; `bindings.workflows`; the client half; errors as thrown text. Replaced one for one:
`f.server` by the adapter, the Workflow class by its short form, the refresh by `Views.list` and
`reload` by `on`. Arrived (4): the schema library, typed changes, `fail`, `f.asRuntime()`.
18 − 7 + 4 = 15.

**Notes before (17):** the fragment definition; tokens; the JSON Schema subset; `command` and
`scope`; `menu`; `viewType`; the A2UI builders; settings; texts; the server half (`kv`);
`f.server`; `provide` for its own adapter; the extension point (`registry.match` of
`NoteActions`); `Workbench` (`ask`, `notify`); `Views` (`open`, `list`, `reload`); the client half
(its component and the tab's `surface`); errors as thrown text.

**Notes after (16):** the fragment definition; tokens with `input`, `output` and `errors`; the
schema library; `command` with `menu`, and its `ctx`; the adapter and its `f.server`; `viewType`
with `title`, `icon` and `on`; the A2UI builders; settings; the server part (`kv`, `emit`); typed
changes; the extension point; `Workbench`; `Views.open`; the client half (its component only);
`fail`; `f.asRuntime()`.

Gone (5): the JSON Schema subset; `menu` apart; texts apart; `f.server` and `provide` merged into
`adapter`; errors as thrown text. Arrived (4): the schema library, typed changes, `fail`,
`f.asRuntime()`. 17 − 5 + 4 = 16.

**(inference)** The count of concepts barely moves because the ADR trades implicit rules for
explicit ones. "Refresh the view by hand" becomes "declare a change and emit it". "Check the
lengths in the handler" becomes "write the limits in the schema". Each new concept removes a class
of bugs (a forgotten refresh, an unchecked agent call, a forgotten `f.for(caller)`) rather than
code.

## What did not fit the ADR

1. **A command has several menu items** (notes: `ShowNotes` in three menus, `NewNote` in two, one
   of them with a key). Point 1's `menu: { … }` is one item. The shim takes one item or a list,
   each item's title defaulting to the command's. *Amendment, reversible.*
2. **The caller reaches only the fragment's own commands and views.** An adapter is an object made
   per workspace, so it does not know who is calling. The shim makes `f.server` act as the caller
   only for adapters reached through `ctx.get(Token)`, which it builds per call for that call's
   caller. Another fragment's `workspace.require(Notes)` (notes-export's, unchanged) still gets the
   runtime's adapter, so point 3's "caller by default" stops at the fragment's edge. Carrying it
   across needs the kernel to create an adapter for a caller (`registry` `create(handle, { caller
   })`), and fragments to reach adapters through `ctx.get` rather than `workspace.require`.
   *Put to the human, accepted 2026-12-20 (ADR, "The human's answers"):* it is the shape every fragment compiles against.
3. **A view's `load` has no caller.** One view object serves every connection, so its `load` runs
   as the runtime by necessity, and only its actions have the connection's caller. *Amendment
   (point 3 says so), reversible.*
4. **`adapter(Token, factory)` covers only the workspace.** The adapters that hang on a handle
   don't fit: system.files' `ProjectFiles` (per mount), `FileContent` and `Content` (per resource),
   and the editors' adapters matched by MIME type and extension. Notes' `NoteActions` doesn't fit
   either: an extension point with many providers, each with a title. These stay `provide(Token, {
   level, mime, create })`. *Amendment, reversible:* `adapter` is the fragment's own gateway on the
   workspace, `provide` the handle-level and extension-point form. Whether `adapter` should take a
   `level` instead goes with question 2.
5. **A change the server part makes needs no adapter.** A greeting counted by the Workflow has no
   adapter in its call path. #497 relayed the server's event to the adapter, which published it. In
   the shim, the server part emits `changed(GreetingsChanged, payload)` itself, and the runtime half
   republishes every such event to the views that declared it. That leaves no relay code, and no
   publish after each adapter call. The server still knows nothing of views. *Amendment to point
   12, reversible and additive.*
6. **Point 5 needs the page and the hub, not only `viewType`.** Today's page learns a tab's title
   and icon only from a client half (`ClientRenderer.surface`). The shim records them and sets the
   view object's `title`, but the page change is not in the prototype. The title is translated as
   `views.<the view type's local name>`. *Amendment, reversible:* the spec's kernel ticket has the
   hub send them with the surface, under that key.
7. **Moving the limits into the schema changes the errors.** Hello's hand checks go: a blank name
   is refused by `pattern: "\\S"`. But:
   - trimming is a transform, which JSON Schema can't express, so " Bob " passes and the handler
     trims it;
   - the validator's text is English and fixed ("String is too long (101 > 100)").

   The shim answers code `invalid-input`, with `data.problems: [{ at, message }]`. Its message is
   `error.invalid-input` ("Invalid arguments: {problems}"), each problem told by its property's
   `description` when it has one. Point 10 names only `internal` as a code the runtime adds. The
   prototype's OpenAPI uses `400` for `invalid-input`, `422` for the declared errors and `500` for
   `internal`, where the ADR says "`4xx`". *Put to the human, accepted 2026-12-20 (ADR, "The human's answers"):* this is the wire format, hard to
   change after 0.1.0 (it completes Q10).

Smaller points:

8. **Where a command's title lives.** Point 1 puts it in `command(…)`, in the runtime half, but
   `api.json` (point 11, #963) and agents' tool titles want it in the contract. `build-api.ts` had
   to evaluate `index.ts` too, with a stub link, as `providedIds` does, to find the titles and
   menus. *Put to the human, accepted 2026-12-20 (ADR, "The human's answers"):* the title on the token (with `command(…)` able to override it for the
   page), or the build reading the declarations.
9. **Valibot needs a wrapper per schema,** `toStandardJsonSchema` from a second package, and it
   defaults to draft-07 (the shim asks for 2020-12). Each `api.ts` imports it as `json` and wraps
   every token's schemas. `tsc`'s `api.d.ts` also imports Valibot's types wherever `api.ts` exports
   a type inferred from a schema (`export type Greetings = v.InferOutput<…>`), so a consumer would
   need Valibot installed for its types. *Amendment, reversible:* S4 writes the inferred types out
   in `api.d.ts`; the docs name the wrapper.
10. **The output is checked too.** The ADR doesn't say whether the runtime checks a result against
    `output`. The shim does, and answers `internal` (logged) on a mismatch. It costs one more
    `validate` per call. *Amendment, reversible:* check it on every call; what an agent is promised
    is what it gets.
11. **A nested command's failure.** A command A that runs another, B (`ctx.runtime.run`), gets
    B's failure. The shim lets B's `CommandFailure` through unchanged, so A's caller can get a
    code A doesn't declare (B's `not-found`, or `invalid-input` about arguments A built), which
    fails A's own `422` schema. A throw from a command in today's API becomes `internal` once it
    crosses a migrated command. *Put to the human, accepted 2026-12-20 (ADR, "The human's answers")* (it completes Q10's wire format): pass B's code
    through only when A declares it with a compatible schema, and otherwise answer `internal`
    (logged); or always pass it through and list nested codes in A's contract. The first keeps
    point 10 as decided; the shim does the second today.
12. **Typing friction.** `adapter<GreeterApi, typeof server>(Greeter, …)` needs both type
    arguments, since TypeScript can't infer one and take the other. A typed Workflow short form
    needs the server's methods declared before the server (`const methods = {…}`, then
    `defineServer(methods, { workflows })`). *Proposal, reversible:* the declaration link offers
    `f.adapter(Token, …)` typed by the fragment's server, and `defineServer` a typed `workflow`.
    The spec's kernel ticket settles it.
13. **Texts.** The ADR doesn't cover them. The shim's `ctx.t(key, english, params)` replaces every
    fragment's `textsOf(workspace)` helper. *Amendment, reversible and additive.*

## Checks left open

- The browser host and Cloudflare were not run. **(inference)** Nothing in the shim depends on a
  host: it is the same kernel contributions.
- The page's side of point 5 (finding 6).
- The cost of building an adapter per call for `ctx.get` (finding 2): one object and a few closures
  per call in the shim, not measured.
- system.files' declarations were read, not rewritten (finding 4).
