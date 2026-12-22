# Transparent commands: declared without a handler, called as functions

Research for [statewalker-root#1015](https://github.com/statewalker/statewalker-root/issues/1015),
2026-12-21, after the human's decision of the same day:

> "Ok, keep clear separation of the runtime and server (DO) parts. We should add simplification
> methods to make commands transparent for calls."

So the seams of [07](07-solution-and-migration.md) stay. Commands run in the runtime half. They
reach the server part (the fragment's Durable Object) only through adapters, and no command code
moves into the DO. Inside those seams, this document designs and prototypes two things:

- **A. Declaring.** A command that only forwards to an adapter method gets no hand-written
  handler.
- **B. Calling.** Code runs a command as a typed function, with typed declared errors.

Prototype P5 is on branch `proto/p5-transparent` of statewalker-platform, on top of P1–P4. It is
committed and not pushed:

- `7ba3ffd`: the kernel, with its tests;
- `716926f`: hello ported, plus `tests/calls.test.ts`;
- `ea5ead8`: the template's scenario on workerd.

## Summary

- **A works, and saves little.** `command(Token, via(Adapter, "method"))` declares a pure forward
  with no handler. `{ args: ({ job }) => [job] }` maps the input to the method's arguments. The
  command still runs in the runtime: input and output checked, the adapter reached as the caller,
  menus as before. The compiler checks the forward against the token: the arguments, the result
  against `output`, and each `Failed` answer against `errors`. A mismatch is a type error in
  `contributes`.
  - It covers 19 of the 200 command handlers in `fragments/*/src` (11 pure forwards, 8 that also
    wrap the result).
  - In hello it covers 2 of 5 commands.
- **A needed one new idea: a declared error as data.** An error thrown in the server part crosses
  RPC without its fields, so it can't carry a declared code. A server method returns
  `failed("not-found", { job })` instead: plain, cloneable data. `via` turns it into
  `fail(Token, "not-found", …)`. The template scenario checks this on workerd: the French and the
  English message both come from hello's error text.
- **B works, and costs nothing at run time.**
  - `ctx.command(Token)` and `ctx.commands(api)` give typed functions over `ctx.runtime.run`.
  - `callOf` and `commandsOf` do the same for tests and other code.
  - `isFail(e, Token, code)` narrows `code` and `data`. `.settle(input)` answers
    `{ value } | { error: { code, message, data } }`, the wire's own shape.
  - A call takes the same path as any caller, so checks, access and the nested-failure rule hold
    unchanged. Tests show each one.
  - A call needs only the other fragment's `api.ts`, never its code.
- **Size:** hello goes from 336 to 333 lines (250 to 245 without comments and blank lines). The
  gain is in what is checked, not in lines: the compiler now checks forwards, error codes and
  calls that it couldn't check before.
- **Recommendation:** adopt both, as additions to the kernel's expand step (07 §6, step 1). They
  change nothing for unmigrated fragments. Amendment text is in §7.

## 1. A: declaring a pure forward

### The API

```ts
// @statewalker/core.kernel
export function via<T, M extends MethodOf<T>>(adapter: AdapterToken<T>, method: M): Via<T, M>;
export interface Via<T, M> { kind: "via"; adapter: AdapterToken<T>; method: M }   // plain data

export function command<K, T, M>(token: K, forwarding: Via<T, M>,
  o?: CommandOptions<ArgsOf<K>>): ViaContribution<K, T, M, /* [ArgsOf<K>] or [] */>;
export function command<K, T, M, P>(token: K, forwarding: Via<T, M>,
  o: CommandOptions<ArgsOf<K>> & { args: (input: ArgsOf<K>, ctx: Ctx) => P }): ViaContribution<K, T, M, P>;

/** A declared error as data, from a server method or an adapter. */
export function failed<const C extends string, D>(code: C, data: D): Failed<C, D>; // { "~failed": { code, data } }
export const isFailed: (value: unknown) => value is Failed;
```

What the generated handler does (`viaRun`, about 15 lines):

1. `ctx.get(adapter)`. The adapter acts as the call's caller, as in any handler.
2. It calls `method` with `args(input, ctx)`. Without `args`, it passes the input as the one
   argument, or no argument when the input declares no property.
3. A `Failed` answer becomes `fail(token, code, data)`. Anything else is the result.

The runtime's `checked()` (core.app-runtime) wraps it like any other handler: `invalid-input`
before, the output and failures after, translated texts. The contribution also records
`via: { adapter, method }` as data, so a catalog or the docs generator can say "forwards to
`Greeter.greetings`" without running code (U65, U71). The `args` mapping is a function, so it is
not data.

### The compiler's checks

`ViaContribution<K, T, M, P>` is the contribution when the forward fits. Otherwise it is an object
whose only key names the problem, which is not a `Contribution`. So `contributes: [...]` rejects it
with a readable message, for example:

```
Type '{ "via: a Failed answer is not one of the command's declared errors": Failed<"gone", …> }'
  is not assignable to type 'Contribution'.
```

The type test `transparent-commands-types.test.ts` checks five rejected cases:

- the arguments don't fit;
- the result doesn't fit `output`;
- the input passed whole to a method that takes a string;
- a `Failed` code the token doesn't declare;
- a declared code with the wrong data.

It also rejects a method that answers no promise, and a missing method.

### hello, before and after

```ts
// before (P1–P4)
command(CountGreetings, async (ctx) => ctx.get(Greeter).greetings()),
command(GreetingJob, async (ctx, { job }) =>
  (await ctx.get(Greeter).greetingJob(job)) ?? fail(GreetingJob, "not-found", { job })),

// after (P5)
command(CountGreetings, via(Greeter, "greetings")),
command(GreetingJob, via(Greeter, "greetingJob"), { args: ({ job }) => [job] }),
```

```ts
// server.ts: the server part answers the declared error itself, as data
greetingJob: async ({ workflows }, job: string) => {
  …
  if (!instance) return failed("not-found", { job });
  …
},
// api.ts: the gateway's interface says so
greetingJob(job: string): Promise<GreetingJobStatus | Failed<"not-found", { job: string }>>;
```

`Greet`, `GreetLater` and `ShowHello` keep their handlers. They read a setting, translate a text,
trim a name, or open a view: they are not forwards.

### Designs tried and dropped

- **`command(Token, forward("greetings"))`: a command forwarding to the server part directly.**
  It would skip the adapter, against ADR point 2 ("commands and views call only adapters"). It
  would also make two gateways to keep in step. `via` names the adapter.
- **The mapping as `via`'s third argument** (`via(Greeter, "greetingJob", ({ job }) => [job])`).
  The prototype's first version. TypeScript can't type the mapping's parameter there: `via(...)`
  is checked before `command` has fixed the token, so `job` is implicitly `any`. As a `command`
  option, `args` is typed by the token. A conditional type on the forwarding parameter (rather
  than the return type) failed the same way, by inferring the argument tuple as its constraint.
  The working form checks in the return type.
- **A result mapping** (`{ result: (r) => ({ notes: r }) }`). It would cover the 8 handlers that
  wrap a result, at the cost of a second function. Such a handler is one line already, so it isn't
  worth a construct. Not built.
- **Failures as thrown errors from the server part.** Cloudflare documents that an error crossing
  JS RPC keeps its message and, for built-in types, its name, but not its own fields. A
  `CommandFailure` from a DO would arrive without `code` and `data`, and the runtime would make it
  `internal`. This wasn't measured on workerd. `failed()` makes the question moot: data crosses
  every host the same way, and the scenario checks it on workerd.

## 2. B: calling a command as a function

### The API

```ts
// on Ctx (a command's handler, a view's load and actions)
ctx.command<K>(token: K): Call<K>;              // = callOf(ctx.runtime, token)
ctx.commands<Api>(api: Api): Calls<Api>;         // = commandsOf(ctx.runtime, api)

// standalone: tests, other code holding a runner
export function callOf<K>(runner: CommandRunner, token: K): Call<K>;
export function commandsOf<Api>(runner: CommandRunner, api: Api): Calls<Api>;
export interface CommandRunner { run(command: AnyCommandToken, args: any): Promise<unknown> }

type Call<K> = ((input: ArgsOf<K>) => Promise<ResultOf<K>>)   // input optional when none required
  & { id: string; settle(input): Promise<{ value: ResultOf<K> } | { error: CommandErrorOf<K> }> };
type Calls<Api> = { [Uncapitalize<name of each command token>]: Call<…> };  // frozen, no `then`

export function isFail<E, C extends keyof E | "invalid-input" | "internal">(
  e: unknown, token: CommandToken<…, E>, code?: C): e is FailureOf<E, C>;   // narrows code and data
```

### In use

```ts
// another fragment, knowing only hello's api.ts (tests/calls.test.ts)
import * as HelloApi from "@statewalker/fragment.hello/api";

command(Ask, async (ctx, { job }) => {
  const { status } = await ctx.commands(HelloApi).greetingJob({ job });
  return { status, known: true };
}),
command(Peek, async (ctx, { job }) => {
  try {
    return await ctx.command(HelloApi.GreetingJob)({ job });
  } catch (e) {
    if (isFail(e, HelloApi.GreetingJob, "not-found")) return { status: `none: ${e.data.job}` };
    throw e;
  }
}),

// a view's action (hello)
async greet({ object, ctx }) {
  const r = await ctx.command(Greet).settle({ name: String(object.fields.name) });
  object.data.message = "value" in r ? r.value.message : r.error.message;
},

// a test, without the `run as (…) => Promise<any>` cast
const h = commandsOf(app, HelloApi);
expect(await h.greet({ name: "Ada" })).toEqual({ message: "Hello, Ada!", count: 1 });
```

### The same path as every caller

A `Call` is `runtime.run(token, input)` and nothing else. In a command or a view's action,
`ctx.runtime` is `withCaller`'s runtime, so a call:

- runs the registry's command, wrapped by `checked()`: input, output, translated failures;
- passes `Access.run` as the caller, the in-process twin of the entry's check (#345). The token's
  `access`, a narrowed token's checks, URIs in the arguments, and redaction of the reply all
  apply;
- keeps the caller, so a command it runs and the adapters it reaches act for them too (U26, U74).

A view's `load` has no caller and runs as the runtime (U39). Its actions run as the connection's
caller. hello's `tests/calls.test.ts` checks three things:

- **The nested-failure rule.** `Ask` declares hello's `not-found` with compatible data, so its
  caller gets the code in `Ask`'s words. `AskLoose` doesn't declare it, so its caller gets
  `internal` ("Something went wrong").
- **The caller crosses fragments.** Bob, a viewer, may run `Cheer` (read). Its call of hello's
  `Greet` (write) is checked as his and refused.
- **`isFail` and `commandsOf(app, …)`** against the real runtime.

**Agents, MCP and HTTP see no difference.** They call the same registry command through the
runtime's `tool`, `run` and `httpCommand`. `settle` answers the JSON API's own shape: `{ value }`,
or the failure envelope `{ code, message, data }` of ADR point 10. Nothing new is exposed.

**Lazy loading.** A call holds only a token, which is data in the other fragment's `api.ts`, and
reaches the command by id through the registry. Calling another fragment's command needs nothing
of its code, so it works with a dynamic catalog and with the stand-ins the loading ADR brings back
(U27). Today the runtime still assembles every fragment on each wake.

## 3. What is not transparent, and why

- **RPC cost.** A `via` command is still runtime → adapter → DO, one RPC per call, as before. A
  `Call` is a full command run: validation of input and output, the access check, and the failure
  mapping, at each level of nesting. Calling an adapter directly is cheaper. Use a command call
  where its checks are wanted: another fragment's public operation, a view's action. Within a
  fragment, adapters stay the gateway.
- **Cloneability.** `via` forwards only what crosses RPC: the input (JSON) and the method's answer,
  which the output check reads anyway. Adapters carrying values that can't be cloned (U25) keep
  hand-written handlers. That is 60 % of cross-fragment calls, and every `provide` adapter.
- **Access is not bypassed by design.** A read command can't do write work through a call. That
  is the rule (U18, U74), but it means a `Call` is not a free function: it can be refused
  (`AuthError`).
- **`settle` turns only a command's failure into data.** Refusals (`AuthError`, `BadRequest`) and
  bugs stay thrown, as `checked()` passes them. hello's old view action caught every error. Its
  `settle` version lets a refusal propagate to the view hub's act. A behaviour change, invisible
  in hello's tests.
- **Over the edge, the test helper loses the code.** `testApplication`'s `callAs` keeps only
  `body.error` (the message), not the entry's `failure` field. So `isFail` and `settle` on
  `commandsOf(app, …)` see a plain `Error`. A remote client that rebuilds a `CommandFailure` from
  `failure` (the JSON API's client, or the test helper) would close this. It is a small change in
  core.host.node and wasn't made.
- **Names.** `commandsOf` uses export names with a lower-case first letter (`CountGreetings` →
  `countGreetings`, not the key `greetings`), so renaming an export renames the function. Command
  keys are the public ids; export names are not. Two exports that collide are refused at run time.
- **Where type errors land.** A misfit `via` is reported on the `contributes` element. A `command`
  written outside an array isn't reported until it is put in one.
- **Two names close together.** `fail` (a handler throws) and `failed` (a server answers data),
  and `isFail` (a failure) and `isFailed` (data). These could be renamed before 0.1.0, for
  example `failure(...)`, `isFailure`. The prototype kept them for now.

## 4. Coverage against the use cases

| U | Status under P5 |
|---|---|
| U7, U9 | unchanged; `Failed<C, D>` is typed from the token's `errors` by the checks of `via` |
| U15, U16 | `command(Token, via(…), { menu })`: same menus, title, key, icon |
| U18, U19 | unchanged; a `Call` is checked at the command's `access` (Access.run) |
| U20 | `Ctx` gains `command` and `commands`; `ctx.runtime.run` stays |
| U21 | `fail` unchanged; `failed` is its data form for server parts and adapters |
| U22 | unchanged: `via` commands and `Call`s go through `checked()`; the nested rule is tested with a real second fragment |
| U24, U25 | adapters unchanged; `via` only names one, so non-cloneable gateways are untouched |
| U26, U74 | the caller crosses through `Call`s (tested); `via` reaches the adapter as the caller |
| U27, U65 | a `Call` needs only the token; `via` is data in the contribution (`via: { adapter, method }`) |
| U39 | view actions call as the connection's caller; `load` as the runtime |
| U71, U72 | `pnpm run docs`: every README current; contract tests unchanged |
| U73 | `commandsOf(app, Api)` replaces the casts in app tests |

No use case contradicts the design.

## 5. Verification

- **Kernel** (`7ba3ffd`): 13 unit tests (`transparent-commands.test.ts`) and a type test
  (`transparent-commands-types.test.ts`, 12 `@ts-expect-error`s). 153 of 153 kernel tests pass.
  299 lines added to `src` (calls.ts 104, errors.ts +56, fragment.ts +138, index.ts +1), comments included.
  Additive: no existing signature changed.
- **hello** (`716926f`): 22 of 22 tests, 3 of them new. The contract fixture `api-before.json`
  is byte-identical: `via` changes no token.
- **Also passing:** `pnpm -r typecheck`; core.app-runtime 117 of 117; notes 9 of 9; apps/template
  9 of 9; `module-docs` and `architecture` 26 of 26; `pnpm run docs` reports every README current;
  biome is clean on the changed files.
- **Scenario** (`ea5ead8`): `node scripts/run.ts workerd` and `node scripts/run.ts node` pass,
  with a new step: `GreetingJob { job: "nobody" }` answers "No greeting job "nobody"", from the
  `failed()` data of a workerd DO.
- **Tests first.** The kernel tests were written before the code and failed to compile until it
  existed. hello's `calls.test.ts` passed on the unported hello, as it should: B is additive. The
  port then had to keep it green.

### Numbers

| hello | lines | code (no comments, blanks) |
|---|---|---|
| before (P4) | api 118, index 136, server 69, client 13 = **336** | 75 + 112 + 54 + 9 = **250** |
| after (P5) | api 120, index 130, server 70, client 13 = **333** | 76 + 105 + 55 + 9 = **245** |

Across all fragments (a scan of `command(` calls in `fragments/*/src`): 200 handlers. 73 are a
single expression. 11 are pure forwards (`via` with or without `args`). 8 more forward and wrap
the result. 83 `runtime.run(` call sites would become `ctx.command(...)` / `ctx.commands(...)`,
mostly in views (chat, doc-versions, file-sync, build). That makes them typed, but not shorter.

## 6. Impact on the migration path (07 §6)

- **Step 1 (kernel expand)** gains: `via`, `failed`/`isFailed`, `Ctx.command`/`Ctx.commands`,
  `callOf`/`commandsOf`, `isFail`, `Call`/`Settled`. That is about 300 lines, from `7ba3ffd`. They
  are additive, so they could also follow 0.1.0. Landing them with step 1 means the migration
  writes each forward and each call in its final form, in the same pass. Step 10's "server-bound
  commands" is this, done in the runtime as the human asked.
- **Step 3 (hello as the template)** takes P5's port. Two of its commands show `via`; its view and
  `tests/calls.test.ts` show calls.
- **Step 5 (skills)**: `add-command` shows `via` for pure forwards and `failed` for server-side
  declared errors. `add-view` shows `ctx.command(...).settle` in actions. The fragment test
  pattern uses `commandsOf(app, Api)`.
- **Step 6 (groups)**: the checklist adds three items:
  - a handler that only forwards becomes `via`;
  - a server method that signals "not found" with `undefined` or `null` for a declared error
    returns `failed(...)` where the command declares that code;
  - `scope.runtime.run(Token, …)` becomes `ctx.command(Token)(…)`.

  All three are mechanical. Peershare, system.peers and markdown have the first.
- **Small follow-ups, not blocking:** the test helper and the JSON API client rebuild a
  `CommandFailure` from the entry's `failure` field (§3); and decide the two pairs of names (§3)
  before 0.1.0.
- **Rollback:** each piece stands alone. Without `via`, handlers stay one line. Without B,
  `ctx.runtime.run` stays.

## 7. Proposed ADR amendment

To append to [fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md), with 07's,
for the human to accept:

> **Amendment, 2026-12-21: transparent commands** (research #1015,
> `09-transparent-commands.md`, prototype P5). The runtime and the server part stay apart. Commands
> run in the runtime half and reach the server part only through adapters (points 1–3 unchanged).
>
> - **Point 1:** a command that only forwards to an adapter method is declared
>   `command(Token, via(Adapter, "method"), { args?, menu? })`, with no handler. It runs in the
>   runtime half like any command: input and output checked, the adapter reached as the caller.
>   The compiler checks the arguments, the result against `output`, and the declared errors. The
>   contribution records `via: { adapter, method }` as data.
> - **Point 10:** a server method or an adapter answers a command's declared error as data,
>   `failed(code, data)`, since an error crossing RPC keeps none of its fields. `via`, or a
>   handler (`isFailed`), turns it into `fail(Token, code, data)`. The runtime's checks and the
>   nested-failure rule are unchanged.
> - **Point 3:** code calls a command as a typed function: `ctx.command(Token)(input)`,
>   `ctx.commands(api).name(input)`, and `callOf`/`commandsOf` outside a command. A call is
>   `ctx.runtime.run` and nothing else, so it acts as the call's caller and passes the same checks,
>   access check and nested-failure rule as every caller. `isFail(e, Token, code)` types a declared
>   failure. `settle` answers `{ value } | { error: { code, message, data } }`, the JSON API's
>   shape. A call needs only the other fragment's `api.ts`.
