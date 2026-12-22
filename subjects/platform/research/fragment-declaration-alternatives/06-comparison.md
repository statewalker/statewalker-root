# Comparison: five alternative fragment declarations against the current API

**Status**: research, 2026-12-21. An independent review of the five designs in this folder
([01](01-server-first.md) server-first, [02](02-contract-implement.md) contract + `implement`,
[03](03-file-conventions.md) file conventions, [04](04-data-manifest.md) data manifest,
[05](05-classes-decorators.md) classes and decorators), checked against
[00-use-cases.md](00-use-cases.md) (U1–U74), the ADRs
[fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md) ("the declaration ADR",
#960) and [generic-fragment-do-and-run-time-loaded-code](../../adr/2026-12-20-generic-fragment-do-and-run-time-loaded-code.md)
("the loading ADR", spec #977), the manifest question #963, and the code of `statewalker-platform`
on `main`. No code was written or run. Paths are relative to `statewalker-platform`.

## Summary

None of the five should replace the current API wholesale. Each saves lines mostly where the
current API already could, once it is fully used. Each moves the platform away from at least one
accepted decision:

- 01 and 04 put command handlers in the server part, against declaration ADR point 2.
- 01, 03 and 04 make the public contract a build output, against point 11 and #963.
- 02 puts menus into `api.ts`, against the human's answer on #961.
- 04 drops Valibot, against point 8.
- 05 adds a decorator-lowering toolchain risk for about 14 % fewer lines.

The designs do agree on six ideas that are orthogonal, cheap and compatible with the ADRs:

1. local keys, with the id written once;
2. one schema wrapper per module instead of `json()` per schema;
3. a safe forwarding gateway, derived from the server's methods;
4. halves linked only by `import type`;
5. contributions as data that the build can evaluate without a fake link;
6. settings declared inline.

**Recommendation:** keep the current API's shape (a hand-written `api.ts` with tokens,
`command`/`adapter`/`viewType`/`provide` in the runtime half, `defineServer` in the server part),
and add those six changes. Keyed-instance typing and server-bound commands come later, as
additive steps.

**Timing:** migrating makes sense, now. Only hello is on the new API. The migration tickets
#1008–#1012 are open and not started, and 0.1.0 (#947) has not shipped. Two of the six changes
touch what outside fragments compile against: the token constructors and the split of the halves.
After the publish they would cost a deprecation cycle across 36 fragments.

The prototype is small: hello, system.files and fsm-process. Its hypotheses are in §9.

## 1. Method: what was verified, and how

Every claim below was read from code or an issue, not taken from the five documents.

- **Kernel**: `packages/core.kernel/src/fragment.ts` (1,356 lines) and `tokens.ts` (208): the shapes of
  `Remote<S>`, `ServerMethods`, `ServerContext`, `AdapterLink`, `adapter()`, `command()`,
  `viewType()`, `provide()`, `defineServer()`, `workflow()`, `defineFragment()`, `contribute()`
  (the remote Proxy), `checkKeys()`, `providedIds()`.
- **hello**: `fragments/org.statewalker.hello/src/*`, 350 lines (api 125, index 147, server 65,
  client 13), and its `package.json` (entries `.`, `./api`, `./client`; no `./server`).
- **Spot checks against other fragments**: system.files (`adapters.ts`, `server.ts`, `api.ts`:
  36 `commandToken`s, 8 real `provide(` calls), markdown (`views.ts`, `adapters.ts`, `client.ts`:
  resource views, a client-side provide, `f.setting(handle, …)`), the build family (`build/api.ts`
  `Builder`, build-astro's `provide(Builder|Nature)` with functions and `f.server` calls,
  `build/builds.ts` reading providers through `registry.match`), fsm-process (`runs.ts`
  `runInstance`, `WIRED_METHODS`, `?.` calls on `Remote<ServerMethods>`; `index.ts`; file sizes),
  system.agents (`bindings.objects`, `f.answer` called *inside* `contributes`), notes (file sizes),
  system.s3 / git / doc-versions (`registerFilesBackend` as a module side effect).
- **Fragment-wide counts**, by grep over `fragments/*/src`:
  - 37 fragments;
  - 19 `server.ts`;
  - 20 fragments still on `f.for`/`f.server`;
  - 13 calling `reload` by hand;
  - 3 using `f.on(`;
  - 43 `viewType(` call sites;
  - 23 `contributes: (f)`;
  - 12 `f.setting(` uses.
- **Issues**: #1003 is open; #1004 and #1005 are closed; #1006 and #1007 are in flight (#1007 is the
  hub sending view titles and icons, PR #511); #1008–#1012 (the migrations) are open, untouched.
  #947 (0.1.0) and #963 (the manifest) are open; #960 is closed.
- **TypeScript feasibility** was checked by reading the types, not by running `tsc`. The checkout
  has no `node_modules`, so tsdown 0.23 and rolldown 1.5's decorator lowering could not be
  verified.
- **Use cases spot-checked per design** (at least 10 each):
  - U1, U2, U7, U10, U24, U25 (system.files, markdown), U29–U31 (build family), U36–U38, U46, U58–U59
    (fsm-process), U61 (system.agents), U63, U65, U74.

## 2. Comparison table

Lines are hello's authored lines, as each document counts them (re-checked where marked †).
Scores are this review's.

| | Current API | 01 server-first | 02 contract + implement | 03 file conventions | 04 data manifest | 05 classes/decorators |
|---|---|---|---|---|---|---|
| Authored lines, hello | 350† (≈300 fully used: see §6) | 158 (≈175 wrapped) + ~90 generated `api.ts` | 205, of which ~40 possible today | 259 in 15 files | ≈178 (125 YAML + TS) | ≈302 |
| Concepts an author meets | 15 (prototype count) | 11, but two kinds of command | ≈13 | ≈12 plus file-kind rules | ≈10 plus a binding mini-language | ≈18 |
| Files (hello) | 4 | 2 (+3 generated) | 3 | 15 (+2 generated) | 2 (+generated api, check file) | 3–4 |
| Catalog without code | partial: tokens yes; menus, view titles, settings, provides only by running `contributes` against a fake link (`scripts/module-docs.ts` `contributionsOf`, `providedIds`) | yes (build evaluates server and runtime) | yes, `api.json` (provides that decline a handle still need code) | yes (per-file contract exports) | yes, natively (no evaluation) | yes (class metadata, by evaluation) |
| Halves built alone | **no today**: `index.ts` imports `server` as a value; no `./server` entry | yes (`import type`) | yes | yes (by folder) | yes | yes |
| Type safety | good: types inferred from tokens; gateway interface re-typed by hand | good, but needs a new `Remote` (see §3.1); consumers see generated types | strongest (exhaustive mapped types); d.ts emit risk | two type paths (inferred and printed) | through a generated check file; errors far from the YAML | weaker: decorators don't contextually type parameters |
| Coverage gaps | pain points 2, 4, 6, 7, 8, 9 open | server commands lose `ctx.get`, `runtime.run`, `ask`; extension points need `points.ts`; settings and texts in the server are new | plain events (`f.on`) without a home; keyed method sets; mutual references | resource tokens in `api.extra.ts`; ids follow file names | Valibot lost; views beyond one command need code; settings, texts and `fail` in the server are new | pain points 2, 4, 6, 9 untouched |
| Toolchain risk | low (S4 build pending anyway) | medium-high: Node evaluation of every server module, d.ts bundling load-bearing | medium: TS7056 and Valibot types in `api.d.ts` | high: ~1k-line export-removal plugin, committed generated files | high: generator, YAML LSP, view interpreter | high: stage-3 lowering in Oxc unverified, `Symbol.metadata` polyfill |
| Migration cost (35 fragments) | planned, mechanical (#1008–#1012) | high: stateful servers rewritten, commands move sides | moderate: mechanical, old and new coexist | moderate-high: plugin, files split | highest: every declaration rewritten, new interpreter | high: new shape, toolchain |
| Fit with #960 (adapters-only shape) | ✓ | ✗ commands call the server directly | ✓ | ✓ | ✗ `server:` commands | ✓ |
| Fit with #977 (halves as modules, loaded at run time) | ✗ until the halves are split | ✓ | ✓ | ✓ (chunk cost unmeasured) | ✓ | ✓ |
| Fit with #963 (manifest generated from code, checked for drift) | ✓ (generator pending) | ✓, but `api.ts` becomes output (ADR point 11 ✗) | ✓, but menus move into the contract (human's #961 answer ✗) | ✓, `api.gen.ts` generated (point 11 amended) | ✗ inverts it: the manifest is the source | ✓ |

## 3. Verified corrections, per alternative

### 3.1 Server-first (01)

- **"One dynamic worker instead of two for an agent's command."** This is wrong under the loading
  ADR. Point 3 puts every installed runtime half in one dynamic worker per repository version
  (`runtime@<repository version>`), and it is loaded whenever the app runtime serves anything. Input
  and output validation run there too (declaration ADR point 9). Skipping a fragment's runtime module
  saves its evaluation, not a worker.
- **"`Remote` types a command method with no new mapped type."** This is wrong. `Remote<S>` matches
  `S[K] extends (ctx: ServerContext, ...args: infer A) => infer R`. A command method whose first
  parameter is `CommandServerContext` (a subtype that adds `settings`, `text`, `caller`) does not
  extend that under `strictFunctionTypes`, so it maps to `never`. The same method also fails
  `satisfies ServerMethods`. The fix is easy (match `ctx: never`), but it changes a published type.
  The returned `Failed` also leaks into the result type unless it is stripped.
- **"21 server modules."** The checkout has 19 `server.ts` files. Some fragments compose their server
  from spread objects (build-astro: `{ ...stateServer, ...isolateServer }`).
- **"System.files: 12 `provide` calls."** There are 8 real calls (the rest are comments). The point
  stands: they are all non-cloneable (a FilesApi over an RPC Proxy that routes to a page or the
  instance, the vault, `resource.memo`), so derivation gains nothing there.
- **"Nothing is lost."** Overstated. Server commands lose `ctx.get` of other fragments' in-process
  adapters, `ctx.runtime.run`, `ctx.ask` and the per-call scope. That contradicts declaration ADR
  point 2 ("commands and views call only adapters") and needs an amendment, not a "D" mark.
- **"`client.ts` is gone (ADR point 5 already allows it)."** This is true only once #1007 (hub sends
  the view's title and icon, PR #511) merges. Hello still ships `client.ts` for its tab today.
- **"`emit(Token, payload)`."** The kernel's signature is `emit(event)` with
  `changed(Token, payload)` (amendment to point 12). This is minor, but it is a signature change.
- **Correct, and important:** a stub Proxy must not answer `then`. The kernel's own `remote()` in
  `contribute()` has no such guard today (it answers every property), which matters for §3.2.

### 3.2 Contract + `implement` (02)

- **"`({ server }) => server` is possible under today's API."** It type-checks:
  `Remote<typeof methods>` is assignable to hello's `GreeterApi`. But it is **unsafe at run time**:
  - The object returned is the kernel's `remote()` Proxy, which answers `then`. An `async` function
    returning `ctx.get(Greeter)`, or any `await` of it, calls a server method named `then`.
  - It also forwards any name, so the gateway is not limited to the interface.
  A kernel `forward()` with a `then` guard and an allowlist is needed (§6).
- **"Plain server events (`f.on`): 9 fragments."** Grep finds 3 fragments that call `f.on(`.
- **"Menus are data in the contract."** This conflicts with the human's answer to #961 finding 8:
  "Menus stay in the runtime half". The design's own open question 3 (a separate `manifest` section)
  is the fix, and it makes the design closer to the current API.
- **"The kernel adds about 250 lines."** Plausible, but the real risk is elsewhere and is named
  correctly: `api.d.ts` emission of a whole-fragment inferred type. That means TS7056 on
  system.files' 36 commands, Valibot types leaking without `Simplify`, and an annotation needed
  under `isolatedDeclarations`.
- **Keyed instances:** fsm-process runs one method set in the main and the keyed instances (verified:
  `runs.ts` `runInstance` returns `Remote<ServerMethods>`, with `?.` calls and casts). So
  "`instances.get` typed" is true for fsm, but splitting the method sets is left open.
- **"Mutual references need string ids."** Correct, and it applies to the build family: build-astro
  provides `Builder` *and* `Nature`, both owned by other fragments.

### 3.3 File conventions (03)

- **The line count is not comparable.** The document says "comments included; comment lines are left
  out" in the same sentence, and adds ~70 lines of per-file imports. Treat 259 as ±20.
- **"Lazy activation per contribution, with no author effort."** Under loading ADR point 3, all
  runtime halves share one dynamic worker. Per-file chunks add modules to its module map. The gain is
  evaluation at wake, unmeasured, and the document says so.
- **"Ids can't be wrong."** True, but they become file names. A rename is a silent breaking change of
  a public id (MCP tool names, stored settings `<id>/<key>`), and it needs the plugin's rename guard
  against a previous manifest that does not exist yet.
- **The plugin is load-bearing for consumers.** A token exists only in `api.gen.ts`, so a fresh
  command is invisible to other fragments until the generator runs.
- **Accurate:** no semantic conflict with the declaration ADR; it is an amendment of point 11's
  location.

### 3.4 Data manifest (04)

- **"Hello needs no runtime half."** True only because the view is expressed in a new data language
  (five binding forms, `run:`/`then:`/`$t`). Today the kernel has no such interpreter, so that is
  new kernel surface, not a smaller fragment.
- **"A third of 51 view types could be pure data."** This is a guess. The source has 43 `viewType(`
  call sites (some generate several types in loops). Notes needs code for sorting and extension
  points; fsm-process needs it for member access and React panels.
- **Contradictions it understates:**
  - ADR point 8 (Valibot in docs and skills) is dropped; hand-written JSON Schema with `$const`
    templating replaces it.
  - Point 2 (commands call adapters): `server:` commands call the server directly.
  - #963 says "generated … never hand-written".
  - The 2026-11-18 manifest ADR left exactly this shape because the JSON drifted from code. The
    generated check file answers drift, not authoring comfort, which was the deciding reason.
- **Accurate:** the strongest catalog story (signed `fragment.json`, a consent screen as a manifest
  diff). That artifact is wanted whatever is authored, and it is what #963 should produce.

### 3.5 Classes and decorators (05)

- **Its self-assessment holds:** ≈302 lines, and the gains come mostly from ADR point 5 and typed
  state, not from classes. Decorators don't contextually type method parameters, so every command
  method spells `In<typeof Greet>`. The function form infers it.
- **Toolchain:** the repository pins tsdown ^0.23 and rolldown ^1.5 (catalog). TypeScript 7 (native)
  is used for typecheck only, with 6.0.3 kept as `typescript-js`. Whether Oxc lowers 2023-11
  decorators on these versions could not be checked (no `node_modules`). It stays the first gate,
  and the document's recommendation not to adopt decorators makes it moot.
- **Its two kept ideas are real and orthogonal:**
  - typed keyed instances (`this.instance(FsmRun, key)`), useful for fsm-process's untyped
    `Remote<ServerMethods>` casts;
  - Workflows referenced by value rather than by string.

### 3.6 The use-case inventory (00)

The inventory is accurate on the points checked: the pain points, the 60 % non-cloneable share
(quoted from the ADR), `contributionsOf`, `registerFilesBackend` as a side effect, and `f.answer`
inside `contributes`.

It misses one **current defect**. Declaration ADR point 11 says the version comes from
`package.json` alone, but hello hard-codes `version: "1.0.0"` while its `package.json` says
`0.0.0`. So do fsm-process (`0.1.0`), build-astro and system.agents (`1.0.0`).

## 4. Orthogonal ideas, and which combine

| Idea | From | Depends on | Conflicts with an ADR? | Verdict |
|---|---|---|---|---|
| **Local keys**: the id written once, keys `<id>/<local>` built by a bound constructor | 01, 02, 03, 04 | nothing | no (point 11 keeps `ID` and tokens in `api.ts`) | take, as **explicit string keys** (`command("greet", …)`), not property names (02) or file names (03): a refactor-rename must not change a public id |
| **One schema wrapper per module** (`core.kernel/valibot` entry applying `toStandardJsonSchema`; a record means `strictObject`) | 02, 01 | nothing | no (point 8 keeps Valibot; S1/S4 unchanged) | take |
| **Derived, safe gateway** (`forward()`: the server part as the caller, `then` guarded, limited to the token's interface) | 01, 02 | the kernel's `remote()` | no (point 2 keeps the adapter; it just stops being written by hand) | take; keep `GreeterApi` hand-written in `api.ts` as the reviewed contract |
| **Halves linked by `import type`** (server module its own entry; the loader or test harness pairs them) | 01, 02, 03, 05 | a `./server` entry, `testApplication` pairing | none; it is **required** by loading ADR point 5 ("a module per half, each built alone") | take; it is a fix, not an option |
| **Contributions as data** (`contributes` an array; `f.setting` → `ctx.setting(key)` and a link argument to `provide`'s `create`; `f.answer` → a declared `answers` field) | 02, 03, 05 | the migration removing `f.server`/`f.for` (#1008–#1012) | no; it makes #963's "generated from `defineFragment`" honest (no fake link) | take |
| **Settings inline** (`settings: { greeting: setting({ default, title, group }) }`) | 01, 02, 03, 04 | nothing | no | take; `settingsGroup` stays for shared groups (U48) |
| **Manifest as data, built from code** (`api.json` / `fragment.json`) | all | the five above | no; it is #963's own direction | take; the artifact of 04, produced the way #963 says |
| **Menus and titles into the contract** | 02, 04 | — | yes: the human's #961 answer (menus stay in the runtime half) | **don't**; the manifest gets menus by evaluating the runtime half's declarations instead |
| **Server-bound commands** (`command(Token, forward("greetings"))`: a generated handler for a pure forward) | 01 (its "1b"), 04 | the safe gateway | no, if the command still runs in the runtime and calls the adapter | **later**, additive; it saves little on hello (one pure forward of five) |
| **Commands in the server part** | 01, 04 | settings, texts and `fail` crossing RPC | yes (point 2, #960) | reject |
| **Typed keyed instances** (`defineServer(methods, { keyed: runMethods })` → `Remote<typeof runMethods>`) | 01, 03, 05 | nothing | no | later, additive (after 0.1.0); prototype on fsm-process |
| **Command routed to a keyed instance** (`instance: "run"`) | 01 | typed keyed instances | no (the keyed-instances ADR: the main instance registers keys on first call, and the runtime already calls `f.instance(key)`) | later |
| **Halves split by location** (`server/` folder) | 03 | the plugin | no | optional lint rule only |
| **Data-only A2UI views** | 04 | a kernel interpreter | no, but a new language | reject for now |
| **Typed stored state** (`state("count", 0)`) | 05 | nothing | no | later, additive |
| **Workflows by value** | 05 | nothing | no | later, additive |

The first six are independent of each other and together are the recommendation.

## 5. Contradictions with existing use cases and accepted ADRs

**The recommended target** contradicts no use case. It needs these ADR touch-ups:

- **Declaration ADR, point 11:** tokens are built with bound constructors
  (`const { command, adapter, change } = declare(ID)`). `api.ts` still exports `ID`, every token and
  the public constants; it still imports only the kernel's declaration API and the schema library.
  It may export the gateway interface, which the server part satisfies.
- **Point 2:** the gateway may be `forward<GreeterApi>()`. Hand-written adapters stay for composite
  ones (system.files, the build family). "Commands and views call only adapters" is unchanged.
- **Point 7 and S1:** the `core.kernel/valibot` entry is the one place `toStandardJsonSchema` is
  applied. This is additive.
- **Point 11's version rule:** enforce it. `defineFragment` takes no `version` from authors, and the
  build (or, before the build, the test harness reading `package.json`) writes it. Today four
  fragments contradict the ADR.
- **Loading ADR, point 5:** state that a fragment's runtime half never imports its server part as a
  value. Its package gets a `./server` entry, and the runtime half names `typeof server` only.
- **#963:** the manifest is produced by evaluating `api.ts` and `index.ts` in declaration mode, with
  `contributes` as an array. A side effect inside `contributes` (system.agents' `f.answer`, system.s3's
  module-level `registerFilesBackend`) becomes a declared field. That closes pain point 9's
  registration half.

**The five alternatives**, where they contradict:

| Alternative | What it contradicts |
|---|---|
| 01 | point 2 (commands in the server part), point 11 (`api.ts` generated), #960 (the adapters-only shape, chosen in the grilling) |
| 02 | the human's #961 answer on menus; point 11's "every token" spelling (leaves of one object) is an amendment |
| 03 | point 11's location (`api.gen.ts`); ids by file name need a rename guard no ADR provides |
| 04 | points 2 and 8; #963; the reasons the 2026-11-18 manifest ADR was left |
| 05 | none on semantics, but it adds a build dependency the platform doesn't otherwise need |

Use cases at risk in the alternatives:

- U20 and U23 (command context, page-bound commands) in 01 and 04;
- U8 (Valibot) in 04;
- U25 and U29–U31 (non-cloneable adapters, providers on handles, many providers) are only *kept*,
  never improved, by any of them. The build family's `Builder` providers carry functions
  (`pipeline`, `detect`) and call `f.server`, so no data form can replace them.

## 6. Recommended target design: the current API, tightened

These are the rules an author learns. They are the same as today's, with less to write.

- `api.ts` is the hand-written contract. Tokens are built from local keys. Schemas are Valibot
  without wrappers, and a record means a strict object.
- `server.ts` is the server part, unchanged. It is its own package entry, and it is never imported
  as a value by the runtime half.
- `index.ts` is the runtime half. `contributes` is an array of declarations. The gateway is
  `forward()` unless it composes. Settings are inline. There is no version.
- `client.ts` exists only for components, client adapters and page work. Hello loses it once #1007
  lands.

### hello in the target design

```ts
// src/api.ts — the contract (≈105 lines with today's comments; 125 now)
import { declare } from "@statewalker/core.kernel/valibot"; // json() applied once; { a: S } = strictObject
import * as v from "valibot";

export const ID = "org.statewalker.hello";
const { command, adapter, change, viewType } = declare(ID);   // ids `${ID}/<local key>`

export const MAX_NAME = 100;
export const MAX_WAIT = 3600;
const Name = v.pipe(v.string(), v.regex(/\S/), v.maxLength(MAX_NAME),
  v.description(`Who to greet (1 to ${MAX_NAME} characters)`));
const Count = v.pipe(v.number(), v.integer(), v.minValue(0));
const Greeting = v.object({ message: v.string(), count: Count });
const GreetingsSchema = v.object({ count: Count, last: v.nullable(v.string()) });
const Status = v.object({ status: v.string(), output: v.optional(Greeting), error: v.optional(v.unknown()) });
export type Greetings = v.InferOutput<typeof GreetingsSchema>;
export type GreetingJobStatus = v.InferOutput<typeof Status>;

export const Greet = command("greet", {
  title: "Greet", expose: ["agent", "mcp"], input: { name: Name }, output: Greeting,
});
export const CountGreetings = command("greetings", {
  title: "Greetings", access: "read", expose: ["agent", "mcp"], input: {}, output: GreetingsSchema,
});
export const GreetLater = command("greet-later", { /* input { name, seconds }, output { job } */ });
export const GreetingJob = command("greeting-job", { /* …, errors: { "not-found": … } */ });
export const ShowHello = command("show", { title: "Hello", access: "read", output: { surfaceId: v.string() } });

/** The greetings, as commands, the view and other fragments reach them; acts as its caller. */
export interface GreeterApi { /* unchanged: greetings, greet, greetLater, greetingJob */ }
export const Greeter = adapter<GreeterApi>("greeter");
export const GreetingsChanged = change<Greetings>("greetings-changed");
export const Hello = viewType("hello");                        // type `${ID}/hello`, object "hello"
```

```ts
// src/server.ts — unchanged but for one line: its methods must give the gateway's interface
export const server = defineServer(methods satisfies ServerOf<GreeterApi>, { workflows: { "greet-later": greetLater } });
```

```ts
// src/index.ts — the runtime half (≈120 lines; 147 now)
import { command, defineFragment, fail, forward, setting, Views, viewType } from "@statewalker/core.kernel";
import type { server } from "./server.js";          // types only: the halves are built alone
import { CountGreetings, Greet, Greeter, GreetingJob, GreetingsChanged, GreetLater, Hello, ID, ShowHello } from "./api.js";

export default defineFragment<typeof server>({
  id: ID,                                           // version: package.json, written by the build
  title: "Hello",
  requires: [L10n, Views],
  settings: {
    greeting: setting({ default: "Hello", title: "Greeting",
      description: "The word a greeting starts with", group: { title: "Hello", order: 30 } }),
  },
  contributes: [                                    // data: the build evaluates it, no link
    adapter(Greeter, forward()),                    // the server part, as the caller; GreeterApi only
    command(Greet, async (ctx, { name }) => {
      const who = name.trim();
      const count = await ctx.get(Greeter).greet(who);
      return { message: `${await ctx.setting("greeting")}, ${who}!`, count };
    }),
    command(CountGreetings, (ctx) => ctx.get(Greeter).greetings()),
    command(GreetLater, async (ctx, { name, seconds }) => { /* as today, ctx.setting */ }),
    command(GreetingJob, async (ctx, { job }) =>
      (await ctx.get(Greeter).greetingJob(job)) ?? fail(GreetingJob, "not-found", { job })),
    command(ShowHello, async (ctx) => ({ surfaceId: await ctx.get(Views).open(Hello) }),
      { menu: { menu: "view", group: "5", icon: "info" } }),
    viewType(Hello, { title: "Hello", icon: "info", on: [GreetingsChanged], /* fields, data, load,
      components, actions: unchanged */ }),
  ],
});
```

There is no `client.ts` (after #1007), and `package.json` gains a `./server` entry.

**Expected size.** About 285–300 lines against 350, a 15–20 % cut. The savings:

- `${ID}/` literals, the `json()` and `v.strictObject` wrappers;
- the 6-line adapter;
- the settings ceremony;
- `version`, `server` and `f`;
- `client.ts`.

That is honestly less than 01's or 04's headline. The difference between them and this design is
their move of code across the seam (handlers into the server, views into data), which §3 rejects.
The structural gains are the ones the platform needs before archives exist:

- halves built alone;
- a manifest without a fake link;
- a gateway that can't forget the caller or answer `then`;
- one version source.

A later, additive step (after 0.1.0) can add the rest:

- `command(CountGreetings, forward("greetings"))` for pure forwards;
- typed keyed instances;
- typed stored state.

**What it does not change for service fragments.** system.files, markdown and the build family
keep `provide(Token, { level, mime, create })` as today. Their `create` receives a link as its second
argument (`(handle, f) => …`), so `f.setting(handle, key)` and `f.server` (as the runtime, or the
caller from `ctx`) remain reachable without the `contributes(f)` closure. This is the honest result
of every design: non-cloneable composition does not shrink.

## 7. Does migrating make sense?

**Not to any of the five alternatives.** Their costs, verified:

| Alternative | Cost |
|---|---|
| 01, 04 | split commands into two kinds, or into data, against #960's chosen shape |
| 02 | d.ts risk and contract rename hazards; it also moves menus into the contract, against the human's answer |
| 03 | a load-bearing build plugin |
| 05 | adds toolchain risk for 14 % |

Their headline savings over a *fully migrated* current API are smaller than their tables suggest.
02 admits ~40 of its 145 lines are available today, and 01's ~200-line "1b" hybrid is close to this
design plus server-bound commands.

**To the tightened current API: yes, and now.**

- **The window is open.** Only hello is migrated. #1008–#1012 haven't started, and #947 hasn't
  published. Points 1, 2, 3, 6, 10 and 11 are the ones the ADR calls "hard to undo after 0.1.0", and
  the recommended changes touch exactly 2 and 11. Doing them first means the 35-fragment migration
  is done once, in the final shape. After the publish, each needs an expand–contract cycle across
  outside fragments.
- **Two of the changes are not optional anyway.**
  - The split of the halves is required by loading ADR point 5. Today `index.ts` imports the server
    value, so the halves cannot be built alone.
  - The single version source is already ADR point 11, and four fragments break it.
- **The rest is additive kernel sugar:** `declare(ID)`, the valibot entry, `forward()`, inline
  settings, `contributes` as an array. It is an estimated 150 kernel lines (not measured), and the old forms keep working
  during the migration (the same expand pattern as #1004).
- **Risk is low.** Every token, contribution and server value is today's shape after evaluation, so
  the runtime, cells, supervisors and #1005–#1007 are untouched.

**Ordering.** Prototype on a branch (§9). Then amend the declaration ADR (points 2 and 11, the halves
rule) and update #1003's kernel section. Then let #1008–#1012 migrate straight to the tightened
form. #963's generator reads the array contributions.

## 8. What a prototype must not do

The prototype must not re-litigate commands in the server part, YAML, decorators or folder
conventions. It must not touch the runtime, the hub or the wire. It must not edit more than the three
fragments below and `core.kernel`.

## 9. Prototype: hypotheses and pass/fail criteria

**Fragments to port:**

- **hello** (the template);
- **system.files**: non-cloneable mount and resource adapters, 36 commands, page-held storage, the
  vault, `registerFilesBackend` neighbours;
- **fsm-process**: keyed instances, `start`, 7 `viewType(` sites (explorer panels and debugger panels generated in loops) drawn by React.

Read-only checks on **build-astro** (a provider of another fragment's points, with `f.server`) and
**system.agents** (host release, `f.answer`).

| # | Hypothesis | Pass | Fail |
|---|---|---|---|
| H1 | Local keys: `declare(ID)` gives tokens identical to today's | `JSON.stringify` of every hello and system.files token equals today's (ids, titles, schemas); `checkKeys` passes; no `${ID}/` left in the three `api.ts` files | any id or schema differs, or a token needs the id spelled by hand |
| H2 | One schema wrapper: the valibot entry plus record shorthand | the plain JSON Schema emitted is byte-identical to today's `json(v.strictObject(…))`; refinements still fail; inferred `ArgsOf`/`ResultOf` unchanged (a `.test-d.ts`) | any schema or type differs |
| H3 | `forward<GreeterApi>()` is a safe gateway | hello's adapter is one line; `await ctx.get(Greeter)` resolves to the adapter, not a server call (no `then` call reaches the server); calling a name outside `GreeterApi` fails before RPC; caller and `asRuntime` behaviour unchanged (existing hello tests green) | any `then` reaching the server, an unlisted method callable, or a caller lost |
| H4 | `ServerOf<GreeterApi>` checks the server against the contract | removing or retyping a hello server method is a `tsc` error at `defineServer`; `api.ts` still imports nothing from `server.ts` | the check needs `api.ts` to import server types |
| H5 | Halves built alone | hello, system.files and fsm-process each build `server.js` and `index.js` with tsdown, every bare import external; `index.js` contains no server code (grep for a server-only symbol); `testApplication` pairs the halves through the `./server` entry; all three test suites green on Node and workerd | a runtime half needs a server value, or tests need the old import |
| H6 | Contributions as data | `contributes` is an array in all three; a declaration-mode evaluation (no fake link, no Proxy) yields every command, menu, view type (title, icon, `on`), provide (token, level, MIME, priority), setting and group; it equals what `scripts/module-docs.ts`' `contributionsOf` reads today; system.files' providers reach `setting`/`server` through `create`'s link argument | any contribution that can only be read by running a factory, or a provider losing access to its settings |
| H7 | Side effects become declarations | system.agents' `f.answer` as an `answers` field and system.s3's backend as a declared contribution, read by the evaluation in H6 with no module side effect (read-only design check, no port) | the host needs the side effect at import time |
| H8 | One version source | no `version` in any `defineFragment`; the built `api.json` and the runtime see `package.json`'s; tests read it too | any copy of the version left in source |
| H9 | Typed keyed instances (additive, measured, not shipped) | fsm-process's `runInstance` typed `Remote<typeof runMethods>` with no `?.` or casts on `start`, `settle`, `restartHere`; `tsc` time on fsm-process within +10 % | casts still needed, or the checker is >10 % slower |
| H10 | Size and concepts | hello ≤ 300 authored lines in 3 files, concepts ≤ 13 (counted as in #961); system.files' `index.ts` + `api.ts` shrink, never grow; fsm-process unchanged or smaller | hello > 300 lines, or any fragment grows |
| H11 | Declaration emit (the gate for going further toward 02) | `api.d.ts` of system.files (36 tokens) emits without TS7056 and without Valibot types, under `tsc` 7 and `typescript-js` 6 | TS7056, or Valibot in `api.d.ts`: then S4's JSON-Schema-to-types step is required before 0.1.0 |

**What the prototype reports:**

- a table of H1–H11, pass or fail, with the measured numbers;
- the diff of the three fragments;
- the proposed text of the ADR amendments (§5);
- whether #1003's kernel section and the `create-fragment` skill need rewriting or only an addition.

If H3, H5 or H6 fail, the recommendation narrows to the fixes that are already ADR obligations: the
halves split and the version source.
