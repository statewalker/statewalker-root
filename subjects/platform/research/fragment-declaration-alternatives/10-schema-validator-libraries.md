# Validator libraries through the kernel's `./schema` entry

Research for [statewalker-root#1015](https://github.com/statewalker/statewalker-root/issues/1015),
2026-12-21. It follows [08 the kernel's validation API](08-kernel-validation-api.md) and answers
the human's decision of 2026-12-21: "Use plain JSON. Implementations should be able to use
validators libraries - they provide Typescript strict typing for code, auto completion etc. Check
if we can provide an optional export at ./schema entry (instead of ./valibot) to use a validator."

The prototype is on statewalker-platform's branch `proto/p6-schema-libs` (worktree
`wt-p6-schema-libs`, on top of P4's `proto/p4-schema`, not pushed):

- `c6de18c`: `s.from` and library schemas wherever `./schema` takes its own; tests; the measure
  script; zod 4.6.6 as a kernel devDependency.
- `fc84dbb`: the `./valibot` entry and the kernel's optional peer dependencies removed; the P1
  tests rerun on `./schema`.

It decides nothing: §9 proposes the amendment.

## Verdict

**Yes.** `@statewalker/core.kernel/schema` can take any validator library's schema with no
dependency on any library. The contract stays plain JSON Schema. The author keeps the library's
types and autocompletion, and nothing loads the library at run time once S4 evaluates `api.ts`.
There are two forms, both in the prototype:

- **(b) structural, the default:** the token constructors (`declare(ID).command`) and the builders
  (`s.object`, `s.array`, …) take a library schema anywhere they take a kernel schema. They accept
  any object with Standard Schema's `~standard` (StandardSchemaV1), and the types come from its
  `~standard.types`. The JSON comes from its `~standard.jsonSchema` (StandardJSONSchemaV1: zod 4,
  ArkType). For a library without one (Valibot), it comes from a converter given once:
  `declare(ID, { toJsonSchema: toStandardJsonSchema })`.
- **(a) `s.from(libSchema, toJsonSchema?)`:** turns a library schema into a kernel schema, plain
  JSON from then on and typed by the library. Use it for schema constants an `api.ts` names in its
  exported types, so `api.d.ts` names no library.

hello's contract written three ways (`s.*`, Valibot, zod 4) gives the same tokens and the same
handler types:

- Valibot byte for byte.
- zod with two differences of its own dialect, both listed in a test (§4).

`./valibot` is replaced and removed. The kernel's own code grows by 0.8 KB minified (0.3 KB gzipped).

## 1. Design

The kernel only reads the Standard Schema interfaces, which it already vendors in `json-schema.ts`
as the spec suggests. It reads them structurally:

```ts
// @statewalker/core.kernel/schema (new or changed in P6)
interface StandardTyped<Input = unknown, Output = Input> {   // StandardSchemaV1's typed props
  readonly "~standard": { version: 1; vendor: string; types?: { input: Input; output: Output } };
}
type SchemaLike = Schema | StandardTyped;                    // the kernel's or any library's
type ToJsonSchema = (schema: any) => StandardJSONSchemaV1;   // e.g. Valibot's toStandardJsonSchema
type Infer<S> = OutputOf<S>;        // the library's InferOutput (a kernel Schema's T)
type InferInput<S> = InputOf<S>;    // the library's InferInput
type FromOf<S> = Schema<Infer<S>, InferInput<S>>  // made Optional<…> when S accepts undefined

s.from<S extends StandardTyped>(schema: S, toJsonSchema?: ToJsonSchema): FromOf<S>;
s.object / s.strict / s.array / s.record / s.union / s.nullable / s.optional  // take SchemaLike
declare(id: string, options?: { toJsonSchema?: ToJsonSchema }): SchemaDeclare;
//   command(local, { title, …, input?, output?, errors? }) each a SchemaLike or a record of them
schemaOf(shape: SchemaShape, toJsonSchema?: ToJsonSchema): Schema;
```

What `s.from` does, once, when `api.ts` is evaluated:

1. A kernel schema is returned as it is.
2. If the library schema has `~standard.jsonSchema`, it is used. Otherwise it is passed to
   `toJsonSchema`. With neither, `s.from` throws: "pass its converter".
3. Both sides are converted with `jsonSchemaOf` (target `draft-2020-12`, `$schema` stripped). A
   transform or refinement makes the library's converter throw, as ADR point 8 requires.
4. The result is a kernel schema. Its enumerable keys are the input side. It keeps the output side
   for `~standard.jsonSchema.output` when that side differs: zod's `z.object` is open as input and
   closed (`additionalProperties: false`) as output. Its `~standard.validate` is the kernel's
   validator, never the library's.
5. It is marked optional (for an object) when the library accepts `undefined`. The library's own
   `validate(undefined)` decides, asked once. An async answer counts as required. The types follow
   the same rule: `undefined extends InferInput<S>`.

**A record still means a strict object**, with library members mixed in. `{ name: v.string(), n:
z.number().optional(), c: s.optional(s.boolean()) }` is `s.strict(...)`. Each member is converted
with `s.from`. `required` lists the members that refuse `undefined`.

**Types.** A command's arguments are the library's `InferInput` and its result and errors' data its
`InferOutput`, matching the side whose JSON checks them (`tokens.ts` already did this). Without
defaults the two are equal, so in practice the handler's argument type is the library's
`InferOutput`. With a default (`z.number().default(1)`) the argument is `n?: number`. That is the
honest type: the runtime checks JSON and fills nothing in. Autocompletion comes from those types:
in the handler `run(ctx, args)`, `args` is `{ name: string }` as the library inferred it.

**What a library cannot add at run time:** parsing, defaults, transforms, its messages. The kernel
checks values with `@cfworker/json-schema` only (ADR point 9). A runtime half or server part may
still call the library's own `parse` internally (`v.parse(Settings, raw)`), as its own dependency.
The library is then in that bundle (§5), but the contract is unchanged.

## 2. Examples per library

Valibot: give the converter once. The raw Valibot schemas then go anywhere:

```ts
import { toStandardJsonSchema } from "@valibot/to-json-schema";
import * as v from "valibot";
import { declare, type Infer, s } from "@statewalker/core.kernel/schema";

export const ID = "org.statewalker.hello";
const { command } = declare(ID, { toJsonSchema: toStandardJsonSchema });

const Name = v.pipe(v.string(), v.regex(/\S/), v.maxLength(100), v.description("Who to greet"));
const Greeting = v.object({ message: v.string(), count: v.pipe(v.number(), v.integer(), v.minValue(0)) });
// a constant named in an exported type: through s.from, so api.d.ts names no Valibot type
const GreetingsSchema = s.from(v.object({ count: v.number(), last: v.nullable(v.string()) }), toStandardJsonSchema);
export type Greetings = Infer<typeof GreetingsSchema>;

export const Greet = command("greet", { title: "Greet", input: { name: Name }, output: Greeting });
```

zod 4 carries `~standard.jsonSchema`, so it needs no converter:

```ts
import * as z from "zod";
import { declare, s } from "@statewalker/core.kernel/schema";
const { command } = declare(ID);
export const Greet = command("greet", {
  title: "Greet",
  input: { name: z.string().regex(/\S/).max(100).describe("Who to greet") },
  output: z.object({ message: z.string(), count: z.int().min(0) }),
});
```

**ArkType** (2.1.x carries `~standard.jsonSchema`) takes the zod form. It is not installed in the
workspace, so this is unverified. **TypeBox** 1.3.27 (in the workspace) has no `~standard` at all.
Its schemas are plain JSON Schema with a `Static<T>` type, so they go through the escape hatch
`s.json<Static<typeof T>>(T)`.

The kernel's builders keep working, mixed with library schemas in any of these forms.

## 3. What the build step (S4) must do

The measure script `packages/core.kernel/tests/schema-libraries.measure.ts` writes a
minimal emitter:

1. Import the built or `tsx`-loaded `api.ts`, once, where the library is installed.
2. Export by export:
   - A command, adapter or change token and any other plain value: written as a JSON literal.
   - A kernel schema (`~standard.vendor === "statewalker"`): written as `s.json(<its JSON>)`, which
     imports `./schema` only.
   - Any other library schema: **refused**, with the error "export … is a valibot schema: use
     s.from". Its JSON would lose its type and its `validate`.
3. Write `api.js` (as above) and `api.json` (the same data, for the manifest of #963).
4. Leave `api.d.ts` to tsc/tsdown's normal declaration emit. It already names no library (§6).
5. Point the package's `./api` export at the emitted `api.js`. In the prototype the bundler's
   resolver swaps it in for `server.ts`'s `./api-s.js`.

Checks the build should keep:

- The `api.ts` imports only `core.kernel/schema` and the declared library. The repository's
  `apps.test.ts` already lists what an `api.ts` may import.
- The emitted `api.js` and `api.d.ts` contain no library specifier.
- `apps/template`'s build test still finds no validator in server Workers.

## 4. Same JSON, same types

`tests/schema-libraries.test.ts` (7 tests) runs over `tests/fixtures/libraries/api-{s,valibot,zod}.ts`,
which hold hello's Greet, CountGreetings, GreetLater and GreetingJob:

| Check | Result |
|---|---|
| Valibot vs `s.*`, every token | **identical**, `JSON.stringify` byte for byte |
| zod 4 vs `s.*` | identical except zod's dialect, pinned in the test as 11 path diffs: `z.int()` adds `maximum: 9007199254740991` (3); `z.object` as output adds `additionalProperties: false` (6, so a result with extra fields is refused as `internal`); a nullable inside a whole `z.object` is `type: ["string","null"]`, not `anyOf` (2). Key order also differs (`.describe()` lands where it is called) |
| `ArgsOf`/`ResultOf`/`ErrorsOf`, exported `Greetings` | equal across the three forms (`expectTypeOf…toEqualTypeOf`) |
| `s.from` | kernel vendor, kernel validator (issue path `["name"]`), output side kept; Valibot without its converter throws |
| mixing | `s.strict({ a: z…, b: z….optional(), c: s.optional(…), d: s.from(v.optional(…)), list: s.array(z.enum(…)) })`: `required: ["a","list"]`, types optional as JSON |
| defaults | `z.number().default(1)` in input: not required, `ArgsOf` `{ n?: number }` |
| transforms | zod `.transform` and Valibot `v.transform` refused when the token is made |

The P1 tests (`declaration-tightened*.test.ts`, 19 tests, type tests included) pass unchanged on
`declare(ID, { toJsonSchema: json })` in place of the removed `./valibot` entry. The other checks:

- Kernel tests: 25 files, 143 tests.
- hello: 19 tests, typecheck.
- `core.app-runtime`: 117 tests.
- `apps/template`: 9 tests.
- Repository tests: 323.
- `pnpm -r typecheck`: clean.
- `pnpm run docs`: current.
- biome: clean on the changed files.

## 5. Sizes

A server part reading four tokens of the contract, bundled with the kernel and minified (`platform:
neutral`; bytes / gzip). "source" imports `api.ts` as written (S1, today). "S4" imports the
evaluated `api.js`:

| api written in | tsdown (rolldown) source | tsdown S4 | esbuild source | esbuild S4 |
|---|---:|---:|---:|---:|
| kernel `s.*` | 4,801 / 2,056 | 1,667 / 501 | 5,073 / 2,244 | 1,666 / 501 |
| Valibot (+ converter) | 24,486 / 6,668 | 1,667 / 501 | 23,783 / 6,863 | 1,666 / 501 |
| zod 4.6.6 | 93,133 / 25,764 | 1,871 / 521 | 94,813 / 28,201 | 1,870 / 522 |

With S4 every form is the same server part. zod's is 200 B larger because its JSON is larger (§4).
No library string and no validator is left in it. Without S4:

- Valibot costs about 20 KB minified.
- zod costs about 88 KB minified, 4–5× Valibot, because zod's classic API does not tree-shake to
  what is used.
- In both cases the library is in every bundle that imports `api.ts`, server parts included.

A runtime half that also calls the library's `parse` keeps that cost whatever S4 does.

The kernel's `./schema` with `tokens.ts` (esbuild, cfworker external) grows from 3,535 / 1,628 to
4,322 / 1,933 bytes, about +0.8 KB minified for `s.from`, the converter option and mixing.

## 6. `api.d.ts` names no library

The measure emits each fixture's `api.d.ts` with tsdown. The three are the same except for property
order inside object types:

- There is no reference to `valibot` or `zod`.
- The tokens are written out as data:

```ts
export declare const Greet: CommandToken<{ name: string }, { message: string; count: number }, {}>;
```

So types read back through `ArgsOf`/`ResultOf`/`ErrorsOf` need no library. Through
`declare(ID).command`, the kernel's conditional types resolve the library's inference to plain
object types, so P2's finding (an aliased `v.InferOutput<typeof X>`) does not arise for tokens.

What still leaks is a type written over a library constant. `api-valibot-leak.ts` has `export type
Greeting = Infer<typeof Greeting>` with `Greeting` a raw `v.object`. tsdown inlined Valibot's
declarations: a 657 KB `api.d.ts` with 37 `ObjectSchema` mentions. A package that keeps Valibot
external would get an `import("valibot")` instead. The rule for authors and the guard:

- Name exported types over `s.from(...)` constants or as `ResultOf<typeof Token>`.
- Never over a raw library schema.
- Check `api.d.ts` for library specifiers in the architecture test.

## 7. Versioning

The kernel depends on the Standard Schema and Standard JSON Schema specs only, through interfaces
it vendors (`StandardTyped`, `StandardJSONSchemaV1`, version `1`). A library major therefore breaks
the kernel only if it leaves the spec, and then only for that library's users. An upgrade can still
move the JSON a library emits (zod's `z.int()` bounds, key order, closed output objects). The guard
is per fragment: an `api-before.json` fixture compared by `JSON.stringify`, as hello's
`contract.test.ts` does. A Standard Schema V2 would add a branch in `s.from` and `StandardTyped`,
additively.

## 8. Pros, cons, recommendation

**Pros:**

- The library's ergonomics and inference for authors who want them.
- No library in the kernel, its `package.json` or its types.
- One contract format at run time: plain JSON, one validator.
- `./valibot`'s special case is gone, and any library works the same way.
- With S4 the runtime cost is zero. Even without it, only the fragment that chose a library pays.
- Library and kernel schemas mix in one record.

**Cons:**

- Each library has its own JSON dialect, so "the same contract" in zod is stricter on results.
  Authors must read the emitted JSON (`api.json`), not the library's docs.
- Optionality is decided by calling the library's `validate(undefined)`, a heuristic. It is exact
  for `optional`, `nullish` and defaults. A library schema of `unknown()` counts as optional, as
  JSON Schema has no way to require a property of any value.
- Until S4 lands, a library-written `api.ts` puts the library in every bundle that imports it
  (20 KB Valibot, 88 KB zod).
- Valibot needs its converter as the author's own dependency.

**Recommendation:**

- Keep the kernel's `s.*` in the docs and skills (research 08).
- Ship the structural acceptance and `s.from` in `./schema` as the documented way to use a library.
- Do not publish `./valibot` (removed in `fc84dbb`).
- Make S4's evaluation (§3) part of the manifest build of #963, so library-written contracts cost
  nothing at run time.
- Until S4 lands, a fragment that chooses a library lists it as its own dependency, and the docs
  say what it costs.

## 9. Proposed amendment of the declaration ADR

This replaces the last line of 08 §8's proposed amendment ("The `./valibot` entry is not published")
and its point 8, for the human to accept:

> **Amendment, 2026-12-21: validator libraries through `./schema`** (research
> `fragment-declaration-alternatives/10-schema-validator-libraries.md`, prototype
> `proto/p6-schema-libs`).
>
> - **Point 7:** contracts are plain JSON Schema at run time. `@statewalker/core.kernel/schema`
>   takes, wherever it takes its own schemas, any library's Standard Schema object. Its JSON comes
>   from the object's `~standard.jsonSchema`, or from a converter given once
>   (`declare(ID, { toJsonSchema })`, `s.from(schema, toJsonSchema)`). Its types come from the
>   library (arguments `InferInput`, results and errors' data `InferOutput`). The kernel depends on
>   no library, only on the Standard Schema interfaces it vendors. The build (S4, with the manifest
>   of #963) evaluates `api.ts` into `api.js`/`api.json`, so no fragment loads a library at run time
>   for its contract. Until then the library is the fragment's own dependency.
> - **Point 8:** the docs use the kernel's builders. Valibot (with its converter), zod 4, ArkType
>   and plain JSON Schema (`s.json<T>`, TypeBox's form) are accepted. A record of schemas is a
>   strict object whichever library its members come from. A member is optional when it accepts
>   `undefined`. Refinements and transforms are refused when the token is made. An exported type is
>   written over a kernel schema (`s.from`) or a token (`ResultOf`), never over a library's schema
>   type, so `api.d.ts` names no library.
> - **Point 9 (unchanged):** values are checked by the kernel's `validate` only. A library's own
>   `parse` may run inside a fragment's code, as its private dependency, never as the contract's
>   check.
> - The `./valibot` entry and the kernel's optional peer dependencies on Valibot are removed before
>   0.1.0.

## 10. Impact on the migration path (07 §6, 08 §7)

- **Step 1 (kernel expand):** `./schema` with `s.from`, `SchemaLike` and `declare(ID, {
  toJsonSchema })` in place of `./valibot`. There are no optional peer dependencies.
- **Step 3 (hello):** unchanged: hello stays on `s.*`. `tests/fixtures/libraries/api-valibot.ts`
  shows the Valibot form for the docs.
- **Step 4 (guards):**
  - An `api.ts` imports only the kernel and its package's own dependencies.
  - `api.d.ts` holds no library specifier.
  - S4's emitter refuses an exported library schema.
- **Step 5 (docs, skills):** one section "Writing schemas with a library" per §2, with the zod
  dialect notes of §4 and the export rule of §6.
- **Step 6 (groups):** unchanged, since the fragments migrate to `s.*`. A fragment that prefers a
  library may use it at no cost to others.
- **S4 / #963:** now also the step that keeps libraries out of run time (§3), about 40 lines on top
  of the manifest's evaluation.

## Reproducing

In the worktree:

1. `pnpm --filter @statewalker/core.kernel build`.
2. In `packages/core.kernel`, `npx vitest run` and `npx tsc --noEmit`.
3. From the root, `pnpm exec tsx --conditions=source
   packages/core.kernel/tests/schema-libraries.measure.ts`. It writes `packages/core.kernel/.measure/`
   (gitignored): the emitted `api.js`/`api.json`, the bundles and the `api.d.ts` files.
