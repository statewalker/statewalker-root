# The tightened declaration API: the solution, and the migration path

Research for [statewalker-root#1015](https://github.com/statewalker/statewalker-root/issues/1015),
2026-12-21. It closes the exploration of this folder:

- [00 use cases](00-use-cases.md), U1–U74, what any declaration must keep;
- five alternatives:
  - [01 server-first](01-server-first.md);
  - [02 contract + implement](02-contract-implement.md);
  - [03 file conventions](03-file-conventions.md);
  - [04 data manifest](04-data-manifest.md);
  - [05 classes and decorators](05-classes-decorators.md);
- [06 the comparison](06-comparison.md), which rejected each alternative as a whole, kept six
  ideas they share, and set the prototype's hypotheses H1–H11;
- the prototypes P1–P3 (§5), merged on statewalker-platform's branch
  [`claude/gracious-bohr-rn79a2`](https://github.com/statewalker/statewalker-platform/tree/claude/gracious-bohr-rn79a2)
  (findings in `PROTOTYPE-FINDINGS*.md` at its root): build, kernel (127 tests), hello (18) and
  fsm-process (398) pass together.

It proposes amendments to the ADR
[fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md) and changes to spec
[#1003](https://github.com/statewalker/statewalker-root/issues/1003). It decides nothing: the human
accepts or rejects the amendments (§7).

## Summary

The platform keeps the declaration API it accepted on 2026-12-20, with the same seams and
concepts. Six changes make it smaller and make it fit the generic FragmentDO and the catalog.

1. **Local keys.** `declare(ID)` gives `command`, `adapter`, `change` and `viewType` constructors
   that build every key as `<ID>/<local key>`. No `${ID}/` is written by hand. Keys are explicit
   strings, so renaming a variable never changes a public id.
2. **One schema wrapper.** The kernel's `./valibot` entry applies `toStandardJsonSchema` once. A
   plain record of schemas means a strict object. The JSON Schema on the wire is unchanged.
3. **A generated gateway.** `adapter(Greeter, forward("greet", "greetings", …))` replaces the
   hand-written forwarding adapter. The gateway acts as the caller. It is frozen, answers no
   `then`, and refuses any name it does not list. `ServerOf<GreeterApi>` checks the server part
   against the adapter's interface, and the names are checked against the interface too.
4. **Halves built alone.** The runtime half imports the server part with `import type` only. The
   server part is its own package entry (`./server`), and the host or test harness pairs the two
   (`withServer`, `fragmentPackage(dir)` in tests). This fixes a defect: today hello imports its server as a value, so the halves
   can't be built alone as the loading ADR (point 5) requires.
5. **Contributions as data.** `contributes` is an array, not a function of a link. Settings are
   declared inline. Handlers reach settings through `ctx.setting(key)`. A build, a catalog or the
   docs generator reads every declaration with `declaredContributions` and no fake link.
6. **One version source.** `defineFragment` takes no `version`; it comes from `package.json`.

**Size barely changes.** The prototype measured hello at 340 lines against 350 (254 against 270
without comments and blank lines; 327 once #1007 removes `client.ts`). The comparison's estimate of
285–300 was wrong. What the six changes buy is structural:

- halves built alone, so they can be archived and loaded at run time;
- a manifest read from data, as #963 needs;
- a gateway that can't drop the caller or forward an unlisted call;
- one version.

The migration makes sense now and costs little. Only hello is on the declaration API, the
migration tickets #1008–#1012 haven't started, and 0.1.0 (#947) isn't published. So the six
changes go into the kernel ticket's expand step and ship with the same migration, at no extra
pass over the fragments (§6).

## 1. Why not one of the five alternatives

Each alternative contradicts an accepted decision, or buys its size with a toolchain risk ([06
§3, §5](06-comparison.md)):

| Alternative | Its gain | Why not as a whole |
|---|---|---|
| 01 server-first | hello at ~160–175 lines; commands written once | commands run in the server part, so settings, texts, nested commands and other fragments' adapters would cross RPC (against point 2 and #960); `api.ts` becomes build output (against point 11); the derived stub maps command methods to `never` under strict function types |
| 02 contract + implement | ~205 lines; exhaustiveness checked by types | menus and titles move into `api.ts` (against the human's #961 answer); renaming a property renames a public id; a gateway `({ server }) => server` type-checks but answers `then` |
| 03 file conventions | the catalog and per-contribution lazy chunks | renaming a file renames a public id; a 600–1,000-line build plugin becomes part of the authoring contract; tokens become generated (against point 11) |
| 04 data manifest | ~180 lines; the best catalog fit; signable | drops Valibot (against point 8); views become a new binding language; all 36 fragments rewritten and the kernel gains an interpreter |
| 05 classes and decorators | typed state and keyed classes | saves ~14 %; parameter types can't be inferred through a decorator; the stage-3 decorator lowering of the rolldown/Oxc toolchain is unverified; per-call `this` needs a lint rule |

All five agree on several ideas, which [06 §4](06-comparison.md) separated out. The six above are
independent of each other, contradict no ADR, and are what this document proposes.

## 2. The rules an author learns

The same four files as today, with less to write in each:

- **`api.ts`: the hand-written public contract.** It holds `ID`, tokens built from local keys,
  Valibot schemas without wrappers, adapter interfaces, change tokens, view types and public
  constants. It imports only the kernel's `./valibot` entry and Valibot. Types for others are
  read back from tokens (`ResultOf<typeof Token>`, `ArgsOf<…>`), never `v.InferOutput`, so
  `api.d.ts` names no schema library (§5, finding P2-5).
- **`server.ts`: the server part, the fragment's Durable Object code.** Its methods, Workflows and
  alarm work as today. It satisfies `ServerOf<Api>` for each adapter interface it serves, and it
  is the package's `./server` entry. A method that returns another instance's answer declares its
  return type (§5, finding P3-3).
- **`index.ts`: the runtime half.** `defineFragment<typeof server>({ id, title, requires,
  settings, contributes: [...] })`. It holds one `command(Token, run, { menu })` per command, the
  gateway `adapter(Token, forward(...))` unless the adapter composes, `provide(...)` for handles
  and extension points, and `viewType(...)`. It imports the server part only with `import type`.
- **`client.ts`: only for React components, client adapters and page work.** A fragment whose
  views are all A2UI has none: #1007 already sends a view type's title and icon to the page.

Unchanged: `fail`, `ctx.get`, `ctx.t`, `provide` on handles with `create(handle, link)`, the
access rules (point 3 and its amendments), and the wire.

## 3. The API

As built in `proto/p1-kernel` (commit `503abda`, additive: every old form still works).

```ts
// @statewalker/core.kernel
export function declare(id: string): Declare;
export interface Declare {
  command<A, R, E>(key: string, spec: CommandTokenSpec<A, R, E>): CommandToken<A, R, E>; // id `${id}/${key}`
  adapter<T>(key: string): AdapterToken<T>;
  change<T>(key: string): ChangeToken<T>;
  viewType(key: string): ViewObjectRef;            // type `${id}/${key}`, object `key`
}

/** A gateway to the server part: acts as the call's caller, lists the names it forwards. */
export function forward<const N extends string>(...names: N[]): Forwarding<N>;
export function adapter<T, N extends keyof T & string>(token: AdapterToken<T>, gateway: Forwarding<N>): Contribution;
export function adapter<T>(token: AdapterToken<T>, factory: (f: AdapterLink) => T): Contribution; // composing adapters, as today

/** The server part's methods must answer the gateway's interface. */
export type ServerOf<Api> = ServerMethods & { [K in keyof Api]: /* Api[K] with ServerContext first */ };

export function defineFragment<S extends ServerMethods, St extends SettingValues>(
  declaration: FragmentDeclaration<S, St>,  // contributes: Contribution[]; settings inline; no version
): Fragment;
export function declaredContributions(fragment: Fragment): ContributionData[]; // no link, no Proxy
export function withServer<S, St>(runtime: Fragment, server: ServerDefinition<S>): Fragment; // pairs halves

// @statewalker/core.kernel/valibot
export function declare(id: string): ValibotDeclare;  // command(key, { input: { name: Name } | Schema, output, errors })
export const schemaOf: (shape: ValibotShape) => StandardJSONSchemaV1;
```

The prototype found one point the design had wrong. Types are erased at run time, so
`forward()` can't infer the names it forwards: the author lists them. A missing or extra name is a
type error against the adapter's interface, so the list is checked, never trusted.

## 4. hello in the tightened API

```ts
// src/api.ts — the contract
import { declare } from "@statewalker/core.kernel/valibot";
import * as v from "valibot";

export const ID = "org.statewalker.hello";
const { command, adapter, change, viewType } = declare(ID);

export const MAX_NAME = 100;
export const MAX_WAIT = 3600;
const Name = v.pipe(v.string(), v.regex(/\S/), v.maxLength(MAX_NAME),
  v.description(`Who to greet (1 to ${MAX_NAME} characters)`));
const Count = v.pipe(v.number(), v.integer(), v.minValue(0));
const Greeting = v.object({ message: v.string(), count: Count });

export const Greet = command("greet", {
  title: "Greet", expose: ["agent", "mcp"], input: { name: Name }, output: Greeting,
});
export const CountGreetings = command("greetings", {
  title: "Greetings", access: "read", expose: ["agent", "mcp"], input: {},
  output: v.object({ count: Count, last: v.nullable(v.string()) }),
});
// GreetLater, GreetingJob (errors: { "not-found": … }), ShowHello: as today, without `${ID}/` or json()

export type Greetings = ResultOf<typeof CountGreetings>;

export interface GreeterApi {
  greetings(): Promise<Greetings>;
  greet(name: string): Promise<number>;
  greetLater(title: string, params: { name: string; seconds: number; greeting: string }): Promise<string>;
  greetingJob(job: string): Promise<GreetingJobStatus | undefined>;
}
export const Greeter = adapter<GreeterApi>("greeter");
export const GreetingsChanged = change<Greetings>("greetings-changed");
export const Hello = viewType("hello");
```

```ts
// src/server.ts — unchanged but for its check against the gateway
const methods = { greetings, greet, greetLater, greetingJob } satisfies ServerOf<GreeterApi>;
export const server = defineServer(methods, { workflows: { "greet-later": greetLater } });
```

```ts
// src/index.ts — the runtime half
import type { server } from "./server.js";

export default defineFragment<typeof server>({
  id: ID,
  title: "Hello",
  requires: [L10n, Views],
  settings: {
    greeting: setting({ default: "Hello", title: "Greeting",
      description: "The word a greeting starts with", group: { title: "Hello", order: 30 } }),
  },
  contributes: [
    adapter(Greeter, forward("greetings", "greet", "greetLater", "greetingJob")),
    command(Greet, async (ctx, { name }) => {
      const who = name.trim();
      return { message: `${await ctx.setting("greeting")}, ${who}!`, count: await ctx.get(Greeter).greet(who) };
    }),
    command(CountGreetings, (ctx) => ctx.get(Greeter).greetings()),
    command(GreetLater, /* as today, ctx.setting("greeting") */),
    command(GreetingJob, async (ctx, { job }) =>
      (await ctx.get(Greeter).greetingJob(job)) ?? fail(GreetingJob, "not-found", { job })),
    command(ShowHello, async (ctx) => ({ surfaceId: await ctx.get(Views).open(Hello) }),
      { menu: { menu: "view", group: "5", icon: "info" } }),
    viewType(Hello, { title: "Hello", icon: "info", on: [GreetingsChanged], /* fields, data, load, components, actions: unchanged */ }),
  ],
});
```

`package.json` gains a `./server` entry. The app's catalog pairs the halves with
`withServer(hello, helloServer, { version })` until the host loads them from the archive by entry;
tests use `fragmentPackage(dir)` (core.host.node/testing), which pairs a package's `.` and
`./server` entries and reads its version. `settings` inline is the design; the prototype kept
today's `setting(...)` contributions (not ported).

**What does not shrink.** Service fragments (system.files, markdown, the build family) keep
`provide(Token, { level, mime, create })`: 60 % of cross-fragment calls carry values that can't be
cloned, and every design kept them in process. They gain local keys, one version, the halves split
and a declared link argument to `create(handle, f)`, but not much size.

## 5. What the prototypes showed

### P1: the kernel and hello (`proto/p1-kernel`)

Commits `503abda` (kernel), `a630cac` (hello, hosts' test helper, module-docs, template and
site catalogs), `1741cdc` (notes, `PROTOTYPE-FINDINGS.md`). The whole workspace builds,
`pnpm run typecheck` passes, and `pnpm -r run test` passes (56 suites, 1,868 tests), with
`test:repo` (323) and the site (10). `apps/template` runs on Node and workerd, Workflows included.
`pnpm run docs` leaves every README current.

| H | Result | Evidence |
|---|---|---|
| H1 local keys | pass | hello's tokens equal a fixture taken before the port, byte for byte (`tests/fixtures/api-before.json`); no `${ID}/` left |
| H2 `./valibot` | pass | same JSON Schema; refinements still throw; `ArgsOf`/`ResultOf`/`ErrorsOf` unchanged (type test). A record means strict, so an open object stays `v.object` |
| H3 `forward()` | pass | frozen, no `then`; an unlisted name throws before any call; a missing or extra name fails `tsc`; the kernel's `remote()` Proxy now ignores `then` too |
| H4 `ServerOf<Api>` | pass | a retyped `greet` (TS2322) or a removed `greetingJob` (TS1360) fails `tsc`; `api.ts` imports nothing from `server.ts` |
| H5 halves alone | pass | `index.ts` imports no server; new `./server` entry; built `dist/index.js` holds no server code (it imported `./server.js` before) |
| H6 contributions as data | pass | array `contributes`, read by `declaredContributions` with no link; module-docs reads it, the README's generated part is unchanged |
| H8 one version | pass | no `version` in hello's source; `Fragment.version` optional; the version from `package.json` |
| H10 size | **fail** | 350 → 340 (api 125 → 122, index 147 → 136, server 65 → 69, client 13); 270 → 254 without comments and blanks |

What the prototype found:

- **P1-1, `ctx.setting(key)` is untyped.** `f.setting` was checked against the `Settings` type
  (U46). Settings declared inline (not ported) would give `ctx.setting` its keys and types back:
  it is the step that restores U46, so it is required, not optional.
- **P1-2, every consumer must pair the halves.** The template's catalog, the site's composition
  model (`site.json` aliases, `tsconfig` paths) and hello's README changed. A runtime half used
  alone has no server and fails at its first server call. Across 36 fragments the pairing belongs
  to the loader or the build (from the package's entries), not to hand-written catalogs: the
  migration adds it to step 2.
- **P1-3, three imports per fragment in a catalog** (runtime half, server, `package.json`) until
  the build writes the version into the runtime half's metadata.
- **P1-4, fragment tests resolve workspace packages from `dist/`**: their vitest configs lack
  `ssr.resolve.conditions`, so a kernel change needs `pnpm build` first. It predates the prototype.
- **P1-5, three repository rules needed exceptions** (`tests/apps.test.ts`,
  `tests/architecture.test.ts`, the kernel's `boundaries.test.ts`), to be made permanent rules in
  step 4.
- **Not ported:** a link argument for `provide`'s `create` (system.files needs it, U25/U29) and
  settings inline.

No use case contradicts the proposal.

### P2: declaration emit and side effects (`proto/p2-emit`, commit `c7c5ee6`)

- **H11, `api.d.ts` emit: pass.** No TS7056 and no Valibot types, under tsc 7.0.2 and TypeScript
  6.0.3. system.files' 41 tokens, generated in Valibot:

  | Variant | `api.d.ts` |
  |---|---|
  | today's hand-written JSON Schema | 16,649 B |
  | separate Valibot tokens | 8,829 B |
  | one inline `contract()` object (02) | 10,962 B |

  A contract typed through a named alias (`Contract<Id, C>`) emits 28 KB with 70 Valibot imports,
  and hits TS7056 at 3,500 commands. So a later move toward 02's single object stays open, if its
  return type is inline.
- **P2-1:** the comparison's premise was wrong. system.files has no Valibot today: its 41 tokens
  use the deprecated `commandToken<A, R>` form with hand-written JSON Schema. Its migration
  (#1009) is the first to write them in Valibot.
- **P2-4:** `isolatedDeclarations` fails for every variant, today's file included (41 × TS9010).
  Types inferred from schemas can't use it, so no plan should depend on it.
- **P2-5: ADR point 7 fails for hello today.** Its `dist/api.d.ts` imports `valibot`, through the
  two exported `v.InferOutput` aliases. Rewritten as `ResultOf<typeof Token>`, the file has no
  Valibot reference. So S4's "consumers need no schema library for types" needs a rule and an
  architecture-test grep, not a build step.
- **P2-6:** building hello without `core.kernel/dist` exits 0 and writes seven tokens as `any`. A
  guard (the architecture test failing on `: any` tokens in a built `api.d.ts`) belongs before
  0.1.0.
- **H7, side effects as declarations: pass, as a design.**
  - system.agents' `f.answer(answers)` runs when contributions are made and uses nothing of `f`.
    It becomes a declared field (`answer: answers`), with about five kernel lines. The host must
    also call its withdraw function at teardown, which today nobody calls.
  - system.s3's top-level `registerFilesBackend` becomes a declared `bindings.backends` entry
    (module and export), on the pattern of `bindings.objects`. The host gains `catalogBackends`.
  - build-astro fits `create(handle, f)`. Its Nature and Builder facts (id, title, fragments to
    propose) are locked inside `create()`, so a dynamic catalog can't read them without loading
    the code. They should be declared as data on `provide`.

### P3: typed keyed instances (`proto/p3-keyed`, commits `74eee41`, `038af4d`, `d3fc981`)

- **H9: pass.** The kernel gains one type-only function, `instancesOf<S>(ctx):
  ServerInstances<S>`, which returns `ctx.instances` at run time, so no host changes.
- fsm-process's `runInstance` and `mainInstance` return `Remote<typeof server>`. 31 `?.` calls and
  11 casts are gone, `as unknown as` in `engine.ts` among them.
  - 398 of 398 fsm-process tests pass, and 108 of 108 kernel tests.
  - `tsc` time is within noise. Types rose 1.2 % and instantiations 2.8 %, against a limit of
    +10 %.
- **P3-3, the one cost:** `typeof server` now refers to itself. A method that returns another
  instance's answer must declare its return type, or the checker reports TS7022/TS7023 and the
  whole server type becomes `any`. Three fsm-process methods needed it. The old cast on `run` had
  hidden a wrong type (`shown: unknown[]`).
- A separate `keyedInstance(name, methods)` declaration is not needed.

## 6. The migration path

### Principles

- **Expand, migrate, contract**, as spec #1003 already runs it: the kernel offers the new forms
  beside the old (expand), the fragments move in groups (migrate), the old forms go (#1014,
  contract). The six changes join this run rather than making a second one.
- **One pass per fragment.** A fragment moves from the old API straight to the tightened one. No
  fragment is migrated twice.
- **Everything an outside fragment compiles against lands before 0.1.0.** That includes
  `declare`, the `./valibot` entry, `forward`, `ServerOf`, the array `contributes`, the `./server`
  entry and the missing `version`. Additive pieces may follow 0.1.0: `instancesOf`, server-bound
  commands, typed state.
- **Mechanical where possible.** Each step's change can be checked by a test or a script, not by
  reading.

### If size is the goal

The tightened API does not make hello much smaller. The two designs that do (01 at ~160–175 lines,
04 at ~180) move handlers into the server part or views into data, which reverses the ADR's point 2
(commands and views call only adapters, in the runtime) and the human's #960 decision. Their
saving is real, but it is a decision to reopen, not a migration: it would need its own grilling.
This document keeps the accepted seams.

### Steps

| Step | What | Where | Ticket | Checked by |
|---|---|---|---|---|
| 0 | The human accepts the ADR amendment (§7) | root | #1015 | — |
| 1 | **Kernel expand**: `declare`, `./valibot`, `forward`, `ServerOf`, array `contributes`, `declaredContributions`, `withServer`, `ctx.setting` typed by inline settings (P1-1), a link argument to `provide`'s `create`, no `version`; `remote()` answers no `then` | core.kernel | a new kernel ticket under #1003, from `proto/p1-kernel` | kernel unit and type tests (P1); every fragment builds and passes unchanged |
| 2 | **Hosts pair halves by entry**: the loader or build pairs `./server` with the runtime half and writes the version (P1-2, P1-3), so catalogs import one module per fragment; `fragmentPackage(dir)` in tests; vitest configs resolve `source` (P1-4); the docs generator reads `declaredContributions` with no fake link | core.app-runtime, core.host.*, `scripts/module-docs.ts` | same ticket, or one beside it | the app tests of hello and notes on Node and workerd; `pnpm run docs` output unchanged for unmigrated fragments |
| 3 | **Re-port hello** onto the tightened API (P1's port), and make it the template | fragments/org.statewalker.hello, apps/template | same ticket | hello's 16 tests; built `index.js` holds no server code; `api.d.ts` has no `valibot` |
| 4 | **Guards** in the architecture test: no `${ID}/` in a migrated `api.ts`; no `version` in `defineFragment`; no value import of `./server.js` from a runtime half; no schema library and no `: any` token in a built `api.d.ts` | tests/architecture.test.ts | same ticket | the guards fail on an unmigrated fragment and pass on hello (opt-in per fragment until #1014) |
| 5 | **Docs and skills** describe the tightened API: the `create-fragment`, `add-command`, `add-adapter`, `add-view` skills, the site's "write a fragment" page; plus the two rules from the prototypes (types through `ResultOf`, return types on cross-instance methods) | skills, site | #1013, started early | the skills' examples compile (copied from hello) |
| 6 | **Migrate the groups** in the order #1003 already set: core `system.*` (#1008), files (#1009), editors (#1010), builders (#1011), the rest (#1012). Each fragment: tokens through `declare`, schemas in Valibot (system.files' 41 hand-written schemas included), gateway through `forward` where it only forwards, settings inline, `contributes` an array, `./server` entry, no `version`, plus the ADR's points 1–3, 6 and 10 | fragments/* | #1008–#1012 | each fragment's tests; its guards switched on; `pnpm run docs` |
| 7 | **Declare the side effects**: system.agents' `answer` field, system.s3's `bindings.backends`, build-astro's Nature and Builder facts as data on `provide` | system.agents, system.s3, build family | in #1008, #1009, #1011 | the catalog reads them with no import side effect |
| 8 | **Contract**: remove the old forms (`contributes(f)`, `f.server`, `f.for`, `version`, `json()` on every schema, `commandToken<A, R>`, the hand-written gateway shapes that `forward` replaces) | core.kernel | #1014 | every guard on for every fragment |
| 9 | **0.1.0** publishes the tightened API (#947, after #952 and #953) | — | #947 | — |
| 10 | **Additive, after 0.1.0**: `instancesOf` (P3, fsm-process first), server-bound commands (`command(Token, forward("greetings"))`), typed stored state, Workflows by value, the manifest's `api.json`/`fragment.json` from `declaredContributions` (#963) | core.kernel, fragments | new tickets; #963 | each one additive, with its own tests |

### What changes in the existing tickets

- **#1003's kernel section** gains step 1's constructs. Its user stories stay and gain four:
  local keys, one wrapper, the generated gateway, halves built alone.
- **#1008–#1012** gain step 6's checklist. Their size barely changes, because the files they touch
  are the same.
- **#1013** starts with step 5, before the groups, so the agents migrating them copy the right
  pattern.
- **#1014** removes the extra old forms of step 8.
- **#963** (the manifest) rests on `declaredContributions`: contributions are data, so the
  manifest is evaluated, never read through a fake link.
- **#947's ordering** is unchanged: #948 and #951 are done, the declaration work lands before #952
  and #953.

### Cost and risk

- **Kernel:** about 640 lines added in P1, tests included (`503abda`). The contract step removes more than
  that.
- **Fragments:** the same 35 fragments #1003 already migrates, with no second pass. The extra work
  per fragment is mechanical: about one line saved per token, the adapter folded into one
  `forward`, the settings block merged.
- **Risks:**
  - `forward()`'s name list must stay checked against the interface. Its type test (P1) guards it.
  - Pairing the halves by entry touches every host. Step 2 runs the app tests on Node and workerd
    before any fragment moves.
  - Self-referring server types (P3-3) need explicit return types in fragments that call their own
    keyed instances. The skill says so.
- **Rollback:** each step is additive until step 8. If step 2 or 3 fails, the recommendation
  narrows to the two changes that are ADR obligations anyway: the halves split and the one version
  source.

## 7. Proposed amendment of the declaration ADR

To append to [fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md), for the
human to accept:

> **Amendment, 2026-12-21: the API tightened** (research #1015,
> `research/fragment-declaration-alternatives/`). Five alternative declarations were designed and
> compared. None replaces this ADR. Six ideas they share land with the migration, before 0.1.0:
>
> - **Point 11:** `declare(ID)` builds every key from a local key. `api.ts` still exports `ID` and
>   every token. Types for consumers are read back from tokens (`ResultOf`), so `api.d.ts` names
>   no schema library.
> - **Point 7:** the kernel's `./valibot` entry applies `toStandardJsonSchema` once, and a record
>   of schemas means a strict object. The schema on the wire is unchanged.
> - **Point 2:** an adapter that only forwards is `adapter(Token, forward(...names))`. It acts as
>   the caller, refuses unlisted names, answers no `then`, and is checked by `ServerOf<Api>`.
> - **Point 11 and the loading ADR point 5:** the server part is the `./server` entry, imported by
>   the runtime half with `import type` only.
> - **Point 14 and #963:** `contributes` is an array and settings are declared inline, so
>   `declaredContributions` reads a fragment with no link. `defineFragment` takes no `version`.
> - Side effects become declarations: `answer` (system.agents), `bindings.backends` (system.s3),
>   Nature and Builder facts as data on `provide`.
>
> Typed keyed instances (`instancesOf`), server-bound commands and typed stored state may follow
> 0.1.0, as additions.
