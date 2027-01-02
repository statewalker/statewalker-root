# The fragment declaration API: one declaration per thing, adapters as the only gateway, contracts as JSON Schema

**Status**: accepted, 2026-12-20; amended the same day by the #961 prototype and the human's answers to it (below), and on 2026-12-21 by the research of #1015 (the API tightened, plain-JSON schemas, transparent commands; below) by the grilling of #1025 (typed stored state, Workflows by value, direct migration; below), and by the human's choice of Standard Schema as the validation API (below). Decided on the grilling
[statewalker-root#960](https://github.com/statewalker/statewalker-root/issues/960), on the map
[#959](https://github.com/statewalker/statewalker-root/issues/959). Points 1–7 were answered by the
human (round 1), and points 10 and 11 in round 2; point 7 was re-asked and kept. Points 8, 9, 12,
13 and 14 were decided by the session under the human's standing instruction to settle reversible
decisions on their own (2026-12-20). Every answer is recorded on #960. It rests on `fragment-vs-plugin-authoring.md` (plans A–D and §8, root PR
#956), `cross-fragment-calls.md` (root PR #958) and the typed change channel prototype
(statewalker/statewalker-platform#497). It follows the shape the human fixed on 2026-12-20: a
fragment's server part is a Durable Object; adapters are thin, mostly stateless typed gateways to
it; views and commands use only adapters; Workflows belong to the server part. It keeps
[generic-fragment-do-and-run-time-loaded-code](2026-12-20-generic-fragment-do-and-run-time-loaded-code.md)
(where a server part runs is placement, not API).

## Context

Writing a fragment is heavier than writing a plugin for VS Code or Obsidian, though the platform's
advantages (one command for every caller, access, durable state and jobs, every host) don't depend
on that weight. In `org.statewalker.hello`:

- a command is declared three times (token, handler, menu item) and its title twice;
- an author who forgets `f.for(caller)` acts as the runtime;
- a command token declares only `input`, so OpenAPI responses are untyped, MCP tools have no
  `outputSchema`, and errors are bare `throw new Error(text)`;
- the kernel's 49-line JSON Schema subset has no lengths or ranges, so hello checks them by hand;
- a client half exists only to give a tab its title and icon.

## Decision

1. **One command declaration.** `command(Token, run, { title, menu: { menu, group, key, icon } })`
   puts the handler, title, menu item, key and icon together. The token stays in `api.ts` as the
   public contract.
2. **An adapter is declared once.** `adapter(Token, (f) => impl)` in the runtime half, with its
   interface token in `api.ts`. The same object serves the fragment's own commands and views
   (`f.get(Token)`) and other fragments (through `requires`). Its methods are thin calls to
   `f.server`, and it stays in process (60 % of today's cross-fragment calls carry values that can't
   be cloned). **Commands and views call only adapters**, never the server part. Plan B's `f.kv`
   is dropped.
3. **The caller by default.** Inside a command or an adapter method, `f.server` acts as
   `scope.caller`. Acting as the runtime is explicit: `f.asRuntime().server`. It lands even if the
   rest waits: it fixes a class of access bugs.
4. **Workflows only in the server part.** No `job()` in the runtime half. The server part declares
   its Workflows, starts them and is called back by them; a command starts one through an adapter
   method. A shorter function form may be offered in the server part.
5. **`viewType` carries `title` and `icon`,** so a fragment whose views are all A2UI needs no client
   half.
6. **A command token declares `input`, `output` and `errors`** (`errors: { <code>: schema }`). Its
   argument and result types are inferred from them; no generic parameters to keep in step.
7. **Contracts are plain JSON Schema at run time; a validation library is an authoring tool.** The
   kernel takes plain JSON Schema or a Standard JSON Schema object. The build turns `api.ts` into
   plain JSON (`api.js`, `api.json`) and inferred types (`api.d.ts`), so no fragment loads a
   validation library at run time (S4 of §8). Until that build step exists, the library is a peer
   dependency, deduplicated by the app's build (S1). (Amended 2026-12-21: values are checked by the
   schema's own `~standard.validate`; a plain-JSON contract is checked as a kernel schema, see
   "Standard Schema is the validation API".)
8. **Valibot in the docs, any Standard JSON Schema library allowed.** The docs, the
   `create-fragment` skill and the examples use Valibot. zod 4 is named as a full alternative;
   TypeBox and ArkType work. Refinements JSON Schema can't express (`.refine()`, transforms) fail
   the build: what agents see is what is checked.
9. **The kernel validates with `@cfworker/json-schema`** behind its own `validate(schema, value)`,
   which retires the hand-written subset. Validation runs in the runtime, where commands and
   adapters run; server parts carry no validator (amended 2026-12-21: each schema's own
   `~standard.validate` checks values, see "Standard Schema is the validation API").
10. **Declared errors.** A handler throws
    `fail(Token, code, data)`. The runtime checks `data` against the error's schema and answers
    `{ error: { code, message, data } }`, `message` translated from the fragment's l10n key
    `error.<code>` with the schema's `description` as the default. OpenAPI shows the errors as `4xx`
    `oneOf` the error schemas; MCP as an `isError` result with `structuredContent` `{ code, data }`;
    agents the same. An undeclared throw becomes `internal`: a generic message to the caller, the
    details logged. (Amended 2027-01-01: who administers the runtime is told the reason, and a
    storage's refusal is told to everybody: [git in picked folders](2027-01-02-git-in-picked-folders.md).)
11. **What `api.ts` exports.** `ID`, every token
    (commands, adapters, changes, view types) with its types, and the public constants. It imports
    only the kernel's declaration API and, at build time, the schema library, never implementation
    code, so the build can evaluate it into `api.json` and `api.js`. The version comes from
    `package.json` alone and the build writes it into `api.json`.
12. **Schemas only on command tokens.** Adapter tokens and change tokens (`changeToken<T>`, as in
    statewalker/statewalker-platform#497) are TypeScript types only: adapters run in process and carry values that can't be cloned,
    and changes go from an adapter to views in the same runtime. Only commands cross to agents, MCP
    and HTTP. An adapter announces its changes, as `GreetingsChanged` does in
    statewalker/statewalker-platform#497. Adding a schema
    to a change later is additive.
13. **Plan A starts now, apart from the kernel change.** Shared `tsconfig`, `tsdown` and `vitest`
    presets from the devkit; `viewType` with title and icon (point 5); full input limits through
    the new validator (point 9). The `./l10n` entry is already
    [#951](https://github.com/statewalker/statewalker-root/issues/951).
14. **What lands before the 0.1.0 publish** ([#947](https://github.com/statewalker/statewalker-root/issues/947)).
    Everything an outside fragment compiles against: points 1, 2, 3, 6, 10 and 11, then the
    mechanical migration of the fragments. Points 5, 9 and 13 are additive and land when ready. The
    S4 build step (`api.json`, `api.js`) lands with the manifest of
    [#963](https://github.com/statewalker/statewalker-root/issues/963), S1 meanwhile; `changeToken`
    is additive and may follow 0.1.0. Ordering against #947's tickets: #948 (`core.access` and
    `core.edge` move into `core.app-runtime`) and #951 (each fragment's `./l10n` entry) land first,
    because points 3 and 10 edit the code #948 moves and the migration edits the fragment packages
    #951 changes; then the kernel change and the migration; then #952 (making the set public) and
    #953 (the fixture test). #949 and #950 don't collide. The spec says so on #947 and on its own
    issue.

## Considered options

- **Plan B's `f.kv`** (state from the runtime half without a server part). Rejected: it hides an
  RPC behind what looks local, and it breaks the rule that commands and views reach state only
  through adapters.
- **`job()` beside the command** (plan B). Rejected: Workflows belong to the server part.
- **Plan D, all of a fragment's code in its instance.** Stays rejected: every adapter call between
  fragments would become RPC and wake an instance.
- **A validation library shared at run time** (S2 a host module, S3 re-exported by the kernel).
  Rejected: S2 makes a library upgrade a host release and needs a page reload for a new library; S3
  makes the library's major versions the kernel's breaking changes. Both load a library S4 doesn't
  need. Re-asked by the human on 2026-12-20 ("could the library be part of the runtime?") and kept
  as S4. S2 would be cheap under the generic-FragmentDO ADR: one copy per app runtime, since every
  trusted runtime half shares one dynamic worker. It would save only the build step that runs
  `api.ts`, and the manifest of #963 needs that step anyway. Valibot may still be offered as a
  shared module later, for fragments' own internal checks, if many fragments bundle it.
- **Growing the kernel's own JSON Schema subset.** Rejected: `@cfworker/json-schema` already checks
  every keyword the libraries emit, at 6.5 KB, in workerd; the kernel's `validate` keeps it
  swappable.
- **Schemas on adapters.** Rejected: adapters carry values JSON Schema can't describe, and nothing
  outside the runtime calls them.

## Consequences

- About 35 fragments change mechanically; the kernel change is one ticket that blocks the rest.
- The site's "write a fragment" page and the `create-fragment` / `add-*` skills are rewritten for
  this API in the same spec.

## Amendment, 2026-12-20: what the prototype showed

The prototype of [#961](https://github.com/statewalker/statewalker-root/issues/961) (hello and notes
rewritten behind a shim, statewalker/statewalker-platform#505; findings in
[fragment-declaration-api-prototype](../research/fragment-declaration-api-prototype.md)) held the
decision. These reversible points were settled by the session under the human's standing
instruction of 2026-12-20; the numbers are the findings'. Four findings (2, 7, 8 and 11: how a
caller reaches an adapter, the refused input's code and status, where a command's title lives,
what a nested command's failure becomes) were put to the human on #961; their answers follow.

- **Point 1:** `menu` takes one item or a list. Each item's `title` defaults to the command's, and
  an item may give its own (a status bar's shorter text) (finding 1).
- **Point 2:** `adapter(Token, factory)` is the fragment's own gateway on the workspace. Adapters
  on a handle (a mount, a resource, matched by MIME type) and extension points with many providers
  stay `provide(Token, { level, … })` (finding 4).
- **Point 3:** a view's `load` acts as the runtime, since one view object serves every connection.
  Its actions act as the connection's caller (finding 3).
- **Point 5:** the hub sends a view type's `title` and `icon` with its surface. The title is
  translated as `views.<the view type's local name>` (finding 6).
- **Points 9 and 10:** the runtime also checks a command's result against its `output`, and
  answers `internal` (logged) when it does not fit (finding 10).
- **Point 12:** the server part may announce a change token itself (`ctx.emit(changed(Token,
  payload))`), and the runtime half republishes it to the views that declare it. It still knows no
  view (finding 5).
- **S4 (point 7):** the build writes the types inferred from the schemas out in `api.d.ts`, so a
  consumer needs no schema library for types. The docs show the Valibot wrapper
  `toStandardJsonSchema` and the 2020-12 target (finding 9).
- **Texts:** commands and views get `ctx.t(key, english, params)`, the fragment's translator
  (finding 13).

### The human's answers, 2026-12-20

The human accepted the four recommendations of #961 ("Accept recommendations"). These points are
hard to undo after 0.1.0, and they land before it with points 1, 2, 3, 6, 10 and 11.

- **Point 3, across fragments (finding 2):** commands and views reach adapters, their own and other
  fragments', through `ctx.get(Token)`, which replaces point 2's `f.get(Token)` and
  `workspace.require(Token)`; fragments not migrated yet keep `workspace.require` and act as the
  runtime until their migration. The kernel creates an adapter for the call's caller
  (`create(handle, { caller })`). The caller then crosses fragments: another
  fragment's adapter, reached from a command, acts as that command's caller too.
- **Point 10, a refused input (finding 7):** the runtime adds the code `invalid-input`, with
  `data.problems: [{ at, message }]`. Its message is `error.invalid-input`, each problem told by
  its property's `description`, else by the validator. OpenAPI answers `400` for `invalid-input`,
  `422` (`oneOf` the declared errors) for a declared error and `500` for `internal`.
- **Points 1 and 11, the title (finding 8):** a command's `title` is on its token in `api.ts`, part
  of its contract (`api.json`, agents' tool titles). `command(…)` may override it for the page.
  Menus stay in the runtime half.
- **Point 10, a nested failure (finding 11):** when command A runs command B and B fails with a
  declared code, A's caller gets that code only if A declares it with a compatible schema.
  Otherwise A's caller gets `internal`, and the log has B's error.

## Amendment, 2026-12-21: the API tightened, plain-JSON schemas, transparent commands

Accepted by the human on 2026-12-21, on the research of
[#1015](https://github.com/statewalker/statewalker-root/issues/1015)
(`research/fragment-declaration-alternatives/`, 00–10) and its prototypes P1–P6 (merged on
statewalker/statewalker-platform's branch `claude/gracious-bohr-rn79a2`). Five alternative ways to
declare fragments were designed and compared, and none replaces this ADR. The runtime half and the
server part stay apart: commands and views run in the runtime half and reach the server part only
through adapters (the human, 2026-12-21). What follows lands with the migration, before 0.1.0,
unless marked otherwise.

**Declarations (research 07, prototype P1).**

- **Point 11, local keys.** `declare(ID)` builds every key from a local key
  (`command("greet", …)` → `<ID>/greet`). `api.ts` still exports `ID` and every token. Types for
  consumers are read back from tokens (`ResultOf`, `ArgsOf`) or kernel schemas, so `api.d.ts` names
  no schema library.
- **Point 2, the generated gateway.** An adapter that only forwards is
  `adapter(Token, forward(...names))`. It acts as the caller, is frozen, answers no `then`, and
  refuses a name it does not list. `ServerOf<Api>` checks the server part against the adapter's
  interface. The names are listed, because types are erased at run time, and the list is
  type-checked against the interface.
- **Point 11 and the loading ADR's point 5, halves built alone.** The server part is the package's
  `./server` entry. The runtime half imports it with `import type` only. The loader or the build
  pairs the halves (`withServer` and `fragmentPackage(dir)` until then).
- **Point 14 and #963, contributions as data.** `contributes` is an array and settings are declared
  inline, which types `ctx.setting(key)`. `declaredContributions` reads a fragment with no link.
  `defineFragment` takes no `version`; it comes from `package.json`.
- **Side effects become declarations:** `answer` (system.agents), `bindings.backends`
  (system.s3), and Nature and Builder facts as data on `provide`.

**Schemas (research 08 and 10, prototypes P4 and P6).**

- **Point 7.** Contracts are plain JSON Schema at run time. `@statewalker/core.kernel/schema`
  offers the kernel's own builders (`s.string`, `s.object`, …, `s.json<T>`). A builder's result
  is plain JSON Schema 2020-12, typed (`Infer`), and both a Standard Schema and a Standard JSON
  Schema object. The builders wrap no library, so the objection to S3 (a library's majors become
  the kernel's) does not apply. They add about 1 KB gzipped to the shared modules. Wherever
  `./schema` takes its own schemas, it also takes any library's Standard Schema object, for strict
  typing and completion in the author's editor. Its JSON comes from `~standard.jsonSchema`, or from
  a converter given once (`declare(ID, { toJsonSchema })`, `s.from(schema, toJsonSchema)`). Its
  types come from the library. The kernel depends on no library, only on the Standard Schema
  interfaces it vendors. The S4 build (with #963's manifest) evaluates `api.ts` into
  `api.js`/`api.json`, so no fragment loads a library at run time for its contract. Until then a
  library is the fragment's own dependency. (The check itself was amended later the same day: see
  "Standard Schema is the validation API".)
- **Point 8.** The docs, the skills and the examples use the kernel's builders. Valibot (with its
  converter), zod 4, ArkType and plain JSON Schema (`s.json<T>`, TypeBox's form) are accepted. A
  record of schemas is a strict object, whichever library its members come from. Refinements and
  transforms are refused when the token is made. An exported type is written over a kernel schema
  or a token, never over a library's schema type.
- **Point 9** (replaced by "Standard Schema is the validation API", below). Values are checked by the kernel's `validate` (`@cfworker/json-schema`) only. The
  app runtime installs it (`installValidator`), so a server part that imports its `api.ts` carries
  no validator. A library's own `parse` may run inside a fragment's code as its private dependency,
  never as the contract's check.
- The `./valibot` entry and the kernel's optional peer dependencies on Valibot are removed. S1's
  interim peer dependency is dropped.

**Transparent commands (research 09, prototype P5).**

- **Point 1.** A command that only forwards to an adapter method is declared
  `command(Token, via(Adapter, "method"), { args?, menu? })`, with no handler. It runs in the
  runtime half like any command: its input and output are checked, and the adapter is reached as
  the caller. The compiler checks the arguments, the result against `output`, and the declared
  errors. The contribution records `via: { adapter, method }` as data.
- **Point 10.** A server method or an adapter answers a declared error as data,
  `failed(code, data)`, since an error crossing RPC keeps none of its fields. `via`, or a handler
  (`isFailed`), turns it into `fail(Token, code, data)`. The runtime's checks and the
  nested-failure rule are unchanged.
- **Point 3.** Code calls a command as a typed function: `ctx.command(Token)(input)`,
  `ctx.commands(api).name(input)`, and `callOf`/`commandsOf` outside a command. A call is
  `ctx.runtime.run` and nothing else, so it acts as the call's caller and passes the same checks,
  access and nested-failure rule as every caller. `isFail(e, Token, code)` types a declared
  failure. `settle` answers `{ value } | { error: { code, message, data } }`, the JSON API's
  shape. A call needs only the other fragment's `api.ts`. The names `fail`/`failed` and
  `isFail`/`isFailed` are settled before 0.1.0.

**After 0.1.0, additive.** Typed keyed instances (`instancesOf<S>(ctx)`, prototype P3: in
fsm-process, 31 `?.` calls and 11 casts gone). Typed stored state and Workflows by value were
moved before 0.1.0 by the next amendment.

**Rejected** (research 06): commands in the server part (research 01, 04), against point 2 and the
human's decision above. A contract generated from the implementation or from file names (01, 03),
against point 11. Menus in `api.ts` (02), against the #961 answer. Views as data (04). Decorators
(05), for a toolchain risk and a 14 % saving.

The migration path is research 07 §6, with the changes of 08 §7, 09 §6 and 10 §10. Spec #1003 and
its tickets #1008–#1014 take them in.

## Amendment, 2026-12-21: typed stored state, Workflows by value, direct migration

Decided on the grilling [#1025](https://github.com/statewalker/statewalker-root/issues/1025): the
human answered every question (three rounds, recorded there), on the facts of the fragments'
storage and Workflows gathered for it.

**Direct migration (the human's rule).** Every existing fragment and application moves directly
to the recommended APIs and formats; nothing is kept deprecated. A new form lands with the
migration of every fragment that uses the old one, and the old one goes in the same change (for a
change spread over several pull requests, the last one): nothing is kept deprecated. The only old
forms left are those the first amendment's expand step kept while #1019–#1023 move every fragment;
#1014 removes them, before 0.1.0.

**Typed stored state.**

- A server part declares its key-value state once, with `s.*` schemas:
  `defineServer(methods, { state: { count: s.integer({ default: 0 }), last: s.nullable(s.string()) } })`.
  The method context carries a typed `state`. One declaration holds for the main instance and
  every keyed instance of the server part.
- Access is explicit: `state.get(key)`, `state.put(key, value)`, `state.delete(key)`, never
  properties (a mutated object read through a property would not persist). It stays synchronous,
  atomic between awaits, as kv is.
- A key never written reads as its schema's `default`, typed without `undefined`; without a
  default, `undefined`.
- `put` checks the value against its schema and throws on a mismatch, storing nothing; `get`
  trusts stored values. The check is the schema's own `~standard.validate`, the same on every host
  ("Standard Schema is the validation API", below; it replaced #1027's decision A, the host's cell
  carrying the kernel's validator).
- A family of computed keys is declared as `s.map(schema)` and used as
  `state.map(name).get/put/delete(sub)` and `.list(prefix?)`, stored as `<name>/<sub>`.
- Keys keep today's names and JSON values, so a fragment moves to `state` without migrating
  data. Schema changes are additive (new optional fields, new keys, defaults); an incompatible
  change takes a new key name. No versioning until a fragment needs it.
- Once every fragment uses `state`, the raw `kv` leaves the server context (fsm-process's run
  lock takes a declared map). Tables stay: a fragment uses SQL tables as any Durable Object does,
  through `ctx.storage.sql`, where it needs them.
- Stored state is private to the server part: not in `api.ts`, not in the manifest (#963); it is
  readable from the server definition for tooling.

**Workflows by value.**

- A Workflow's name stays the key in `defineServer`'s `workflows: { … }`, its identity: hosts
  derive bindings and classes from it, and jobs and running instances store it. Code refers to the
  Workflow by value: `jobs.start(greetLater, { title, params })`, `workflowOf(ctx, greetLater)`.
  A handle is a `workflow()` value or a `WorkflowEntrypoint` class, found by identity in the map;
  one not declared throws.
- `workflow<Params, Output>` infers `Output`, so `status().output` is typed.
- Each fragment's contract test records its Workflow names, so a rename (which orphans running
  jobs) fails it.
- The string forms (`jobs.start("name")`, `workflows["name"]`) are removed in the same change.

**Order.** Both land after the tightening tickets #1019–#1023 and before #1014 and 0.1.0 (#947),
each as one ticket that moves every fragment concerned.

## Amendment, 2026-12-21: Standard Schema is the validation API

The human, 2026-12-21: "Use Standard Schema (StandardSchemaV1) as the validation API. It could be
valibot." Recorded on [#1003](https://github.com/statewalker/statewalker-root/issues/1003) and
[#1027](https://github.com/statewalker/statewalker-root/issues/1027). It amends points 7, 8 and 9
and the stored-state check of #1027 (decision A).

- **Every check calls the schema's own `~standard.validate`** (Standard Schema V1): a command's
  input, output and declared error data, and `state.put`. The kernel's `validate(schema, value)` is
  that call, its issues turned into the kernel's problems (`message`, `at`). The runtime keeps the
  schema object a token declares, not only its JSON.
- **A schema brings its own checker.** A Valibot schema is checked by Valibot, a zod schema by zod,
  the kernel's `s.*` builders by their own `validate`. No host and no cell installs a validator:
  `installValidator` is removed. A server part's code carries the checker of the schemas it
  declares, and nothing else.
- **JSON Schema stays the published description,** not the run-time check: `api.json`, the
  manifest (#963), MCP, OpenAPI and agents read it, from `~standard.jsonSchema` (Standard JSON
  Schema) or from the converter given to `declare`. What agents see must still be what is checked,
  so a schema whose JSON can't be produced (refinements, transforms) is refused when a command
  token is made, as before.
- **Valibot is a first-class choice.** A Valibot schema (with `toStandardJsonSchema` from
  `@valibot/to-json-schema` where JSON is needed) is accepted wherever an `s.*` schema is: command
  tokens and stored state. The `s.*` builders don't change (the human, 2026-12-21: "Don't change
  s.*"): same API, same JSON, and the same checker, `@cfworker/json-schema`, which their
  `~standard.validate` now calls directly instead of through an installed validator.
- **Plain-JSON contracts.** A contract that is plain JSON Schema with no `~standard` (written by
  hand, or emitted by the S4 build into `api.js`) is wrapped as a kernel schema (`s.json`), so the
  kernel's own checker validates it. After S4 a library's contract is therefore checked as its
  JSON, which is the same check, since a schema whose JSON can't carry it is refused; no library
  loads at run time for a contract.
- **Synchronous where it must be.** `state.put` is synchronous. Standard Schema V1 lets
  `validate` answer a Promise per call, so: a state schema found async when the server part is
  defined (a probe with its default, or a vendor flag) is refused there; and a `put` whose
  `validate` answers a Promise throws synchronously and stores nothing. Command checks may await.
- **Point 9 now reads:** values are checked by each schema's `~standard.validate`; no host or cell
  carries a central validator. This replaces #1027's decision A (the host's cell carries the
  kernel's `validate`): the cell calls `~standard.validate` on the schema the server part
  declared. The `apps/template` build test checks that no fragment Worker carries a validator its
  own schemas don't need.

**Order.** One ticket under #1003, after #1027's first pull request
(statewalker/statewalker-platform#547) merges and before #1014.

