# A schema and validation API owned by the kernel

Research for [statewalker-root#1015](https://github.com/statewalker/statewalker-root/issues/1015),
2026-12-21. It follows [07 the solution and migration path](07-solution-and-migration.md) and
answers the human's request: "integrate a standard validation API as a part of the kernel. It could
be based on Standard Schema (StandardSchemaV1). The implementation in the kernel could be based on
valibot. It will avoid to import valibot by fragments. Check if it is feasible and if it covers
existing and future usecases."

The prototype is on statewalker-platform's branch `proto/p4-schema` (worktree of the tightened-API
prototype, not pushed): commits `73ac971` (the kernel's `./schema` entry, the runtime installing
the validator, hello ported) and `de19f48` (lint). It decides nothing: §8 proposes an amendment
for the human.

## Verdict

**Feasible, and worth doing, but not on Valibot.** The kernel can own a small schema API,
`import { s } from "@statewalker/core.kernel/schema"`, whose builders return objects that *are*
plain JSON Schema 2020-12 and also carry Standard Schema's `~standard` (`validate`,
StandardSchemaV1) and Standard JSON Schema's (`jsonSchema`, StandardJSONSchemaV1). Values are
checked by the validator the kernel already carries (`@cfworker/json-schema`). That answers both of
the ADR's objections to S3: there is no library whose major versions become the kernel's, and the
API costs 2.3 KB minified (1.1 KB gzipped) in the shared modules, not a library.

The same API **implemented on Valibot** also works: the prototype's twin implementation gives the
same JSON Schema, key for key, and the same verdicts for hello's contracts and the shapes the
fragments use. But it buys nothing: the facade must expose only what JSON Schema can say (ADR point
8), so Valibot's strengths (transforms, refinements, its messages) are cut away, while it costs ten
times the bytes (24 KB minified tree-shaken into the kernel's entry; 100 KB if Valibot and its
converter sit whole in the shared modules map) and a second validator whose verdicts can drift from
the JSON Schema agents see. Since the facade is the kernel's API, the implementation can still be
swapped later: the equality test is the guard.

Recommendation: **adopt the kernel's JSON-native schema API (call it S5) for docs and examples;
keep plain JSON Schema and any Standard JSON Schema library accepted (S4's openness); drop the
`./valibot` entry before 0.1.0; the S4 build step stays only for the manifest (#963), no longer for
validation.**

## 1. The design

### The builders

```ts
import { declare, type Infer, s } from "@statewalker/core.kernel/schema";

const Name = s.string({ pattern: /\S/, maxLength: MAX_NAME, description: "Who to greet" });
const Count = s.integer({ minimum: 0 });
const Status = s.object({
  status: s.string(),
  output: s.optional(s.object({ message: s.string(), count: Count })),
  error: s.optional(s.unknown()),
});
export type GreetingJobStatus = Infer<typeof Status>;

export const GreetingJob = command("greeting-job", {
  title: "Greeting job",
  input: { job: s.string({ description: "The job's id" }) },      // a record: a strict object
  output: Status,
  errors: { "not-found": s.object({ job: s.string() }, { description: 'No greeting job "{job}"' }) },
});
```

| Builder | JSON Schema | Type |
|---|---|---|
| `s.string({ minLength, maxLength, pattern, format })` | `type: "string"` + the options, in their order | `string` |
| `s.number(o)`, `s.integer(o)` (`minimum`, `maximum`, `exclusive*`, `multipleOf`) | `type: "number"` / `"integer"` | `number` |
| `s.boolean()`, `s.null()`, `s.unknown()` | `boolean`, `null`, `{}` | `boolean`, `null`, `unknown` |
| `s.literal(v)`, `s.enum([...])` | `const`; `enum` (+ `type` when the values share one) | the literal; the union of values |
| `s.array(items, { minItems, maxItems, uniqueItems })` | `type: "array", items` | `T[]` |
| `s.object(props, { strict })`, `s.strict(props)` | `properties`, `required`, `additionalProperties: false` when strict | the object, optional keys `?: T \| undefined` |
| `s.record(values)` | `additionalProperties: values` (+ `propertyNames`) | `Record<string, T>` |
| `s.union([...])`, `s.nullable(x)` | `anyOf` | the union; `T \| null` |
| `s.optional(x)` | x, left out of the object's `required` | optional property |
| `s.describe(x, text)` | x with `description` | x |
| `s.json<T>(schema)` | any JSON Schema as given (`$ref`/`$defs`, `oneOf`, `patternProperties`, `if`/`then`) | `T`, written by the author |

Every builder takes the annotations `description`, `title`, `examples` and `default`, written last
(as Valibot's `v.description` at the end of a pipe). `default` is an annotation only: nothing fills
it in, so the type stays optional. `declare(ID)` from `./schema` is the tightened API's `declare`
with the same rule as `./valibot`: a record of schemas is a strict object (P1's H2, and its catch:
an open result is written `s.object({...})`).

### What is deliberately missing

- **Refinements and transforms** (`.refine()`, `v.transform`, coercion). JSON Schema can't say
  them, and ADR point 8 makes a library's refinement fail the build. Here it can't be written: what
  agents see is what is checked, by construction, with no build-time check needed.
- **Inferred recursive types.** A tree is `s.json<Tree>({ $defs, $ref })`: checked, typed by its
  author, not inferred. TypeBox infers recursion with `Type.Recursive`; it could be added
  (`s.recursive`), but no fragment needs it today.
- **Separate input and output types.** Without transforms and filled defaults they are the same;
  `Infer<S>` is both.
- **Branded types and custom messages.** Messages come from the validator in English, and the
  caller's text from the property's `description` and the l10n key `error.invalid-input` (ADR
  amendment, finding 7), as today.

### How it implements the two standards

A schema is a frozen plain object: its enumerable keys are the JSON Schema, so
`JSON.stringify(schema)` is the contract and `api.json` needs no conversion. Its `~standard` is a
non-enumerable property:

```ts
type Schema<Output, Input = Output> = JsonSchema & {
  readonly "~standard": {
    version: 1; vendor: "statewalker";
    types?: { input: Input; output: Output };              // for the compiler only
    validate(value: unknown): StandardResult<Output>;       // StandardSchemaV1
    jsonSchema: { input(o): object; output(o): object };    // StandardJSONSchemaV1: a plain copy
  };
};
```

So a schema goes wherever plain JSON Schema goes (`commandToken`, `validate`, a hand-written
`properties` map) and wherever a Standard Schema goes (another library's form helper, tRPC-like
tools, the kernel's own `jsonSchemaOf`). The command token still keeps plain JSON Schema only; the
`~standard` is dropped when the token is made.

### Where validation happens, and with what

The run-time checks stay **JSON Schema, checked by `@cfworker/json-schema`**, never the builders'
objects or a library's own parser:

| Where | Today | With the kernel's API |
|---|---|---|
| A command's input, output, error data (U22) | `core.app-runtime/src/command-checks.ts`: `validate(token.input, args)` | unchanged: the token holds the same JSON |
| An agent's tool call (assistant `session.ts`) | `validate(c.input, args)` | unchanged |
| MCP `inputSchema`/`outputSchema`, OpenAPI, agents' tool lists (U19, U65) | the token's JSON Schema | unchanged, byte for byte |
| FSM process data and ask forms (`fsm-process` server: `record.request.schema`) | JSON Schema carried in process definitions, loaded at run time | unchanged; `s.json<T>()` types one in code |
| Fragments loaded from a dynamic catalog (U65) | their `api.json` is JSON Schema | unchanged: no builder runs to read it |
| A fragment's own checks (a stored record, a setting's value, a draft) | hand-written, or a bundled library | `Schema["~standard"].validate(value)`, in the runtime |
| A server part (ADR point 9, U22: "never in a server part") | no validator | still none: the validator is *installed* by the runtime (below) |
| Adapters, changes (ADR point 12) | types only | types only; a schema on a change stays additive |
| A2UI forms, settings dialogs (U47), the client half | no schema | future: a form's fields from `s.*` schemas (types and the JSON both available); a client half checks drafts only after installing the validator |
| The HTTP edge | forwards to the runtime | unchanged: the runtime checks |

One validator for every case is the point: dynamic schemas (FSM processes, catalogs, MCP tools from
other servers) can only be JSON Schema, so the kernel needs a JSON Schema validator anyway. A
Valibot-based facade would add a second checker for the static half only.

**The prototype found one trap.** The first version of `schema.ts` imported `validate` statically.
hello's server part imports its `api.ts` (for `ServerOf<GreeterApi>` and shared types), so
`@cfworker/json-schema` landed in hello's server Worker and `apps/template`'s build test ("no
server part's Worker bundles the validator; the runtime's does") failed. The fix is an injected
validator: `schema.ts` imports only types from `json-schema.ts`, and `installValidator(validate)`
runs in `core.app-runtime/src/command-checks.ts` (a module the server Worker doesn't bundle; listed
in `sideEffects`). Called before installation, `validate` throws "No validator installed: values
are checked in the app runtime". A kernel test guards that `schema.ts` imports no validator, and
the template's build test passes again. It is also the seam the ADR wanted: "the kernel's
`validate` keeps it swappable".

## 2. Feasibility: the prototype

What was built (kernel additive only):

- `packages/core.kernel/src/schema.ts` (about 300 lines with comments): the builders, `Infer`,
  `ObjectOf`, `declare`, `schemaOf`, `installValidator`; the `./schema` entry in `package.json`
  and `tsdown.config.ts`. No dependency added.
- `packages/core.app-runtime/src/command-checks.ts`: `installValidator(validate)`.
- hello's `api.ts` on `s.*`; `valibot` and `@valibot/to-json-schema` removed from its
  `package.json` (peer and dev dependencies).
- `tests/apps.test.ts`: an `api.ts` may import `core.kernel/schema` (as it may `./valibot`).
- Kernel tests: `tests/schema.test.ts` (7: plain JSON, Standard validate with paths, tokens,
  `declare` and its types, the `$ref` escape hatch, formats and records, no validator import);
  `tests/schema-valibot-impl.ts` + `tests/schema-valibot.test.ts` (the same API on Valibot: same
  JSON key for key, same verdicts over hello's and system.files' shapes).

The checks the request asked for:

| Check | Result | Evidence |
|---|---|---|
| (a) identical JSON Schema for hello's tokens | **pass** | hello's `contract.test.ts` compares every export with `tests/fixtures/api-before.json` by `JSON.stringify`: unchanged and green. Two builder details were needed to match Valibot's output exactly: `s.enum` adds `type` after `enum`, `s.record` adds `propertyNames` |
| (b) inferred types unchanged | **pass** | `fragments/org.statewalker.hello/tests/schema-types.test.ts` pins `ArgsOf`/`ResultOf`/`ErrorsOf` of the five tokens and the two exported types; written and green on the Valibot `api.ts` first, then green on `s.*` (`tsc --noEmit`) |
| (c) hello's tests | **pass** | 5 files, 19 tests; `apps/template` 9 tests (vitest, build test included) |
| (d) `api.d.ts` names no Valibot | **pass** | built `dist/*.d.ts` and `dist/*.js` hold no `valibot`; types are `import("@statewalker/core.kernel/schema").Schema<…>` and `CommandToken<…>` with the object types written out. P2-5's rule ("types through `ResultOf`") is no longer needed: `Infer` is the kernel's |
| (e) a fragment built alone carries no Valibot | **pass** | hello's `dist/api.js` imports only `@statewalker/core.kernel/schema`; its package has no schema library at all |
| (f) sizes per distinct code | measured | §3 |
| other fragments unchanged | **pass** | `pnpm -r typecheck` clean; kernel 24 files / 136 tests, app-runtime 117, system.files 34, system.agents 8, notes 9, fsm-process 398, assistant 11; repository tests 323; `pnpm run docs`: every README current |
| zod 4 still accepted | **pass** | a token mixing `z.object({ name: z.string().max(3) })` (zod 4.6.6, its `~standard.jsonSchema`) and an `s.object` output converts both (script run against `dist/`) |

## 3. Sizes

Measured with esbuild 0.28.2, bundled, tree-shaken, ESM, `platform: neutral`; "min" is minified;
gzip level 6. The kernel's own modules (`tokens.ts`, `json-schema.ts`) are counted once, in the
kernel row, unless said.

| What | raw | raw gz | min | min gz |
|---|---:|---:|---:|---:|
| core.kernel `.` today, every export, `@cfworker/json-schema` included | 109,136 | 27,133 | 57,159 | 18,703 |
| `@cfworker/json-schema` 4.1.9 alone (already in the kernel, ADR point 9) | 47,476 | 8,801 | 23,310 | 6,628 |
| **the kernel's `./schema` (JSON-native), alone** | 4,387 | 1,703 | **2,341** | **1,129** |
| the same, with `declare` and `tokens.ts` | 6,404 | 2,338 | 3,485 | 1,599 |
| the same API on Valibot + `@valibot/to-json-schema`, tree-shaken | 50,975 | 8,105 | 24,335 | 6,104 |
| today's `./valibot` entry, tree-shaken (`declare` + `toStandardJsonSchema`) | 35,637 | 6,735 | 17,882 | 5,010 |
| Valibot 1.6.0 whole | 185,730 | 19,785 | 85,582 | 15,639 |
| Valibot whole + `@valibot/to-json-schema` 1.8.1 whole | 213,335 | 24,156 | 99,784 | 19,000 |
| zod 4.6.6 (`zod/v4`) whole, for scale | — | — | 457,812 | 94,971 |
| hello's `api.ts`, kernel external: on Valibot (S1, a copy per fragment) | 13,132 | 2,956 | 6,212 | 2,199 |
| hello's `api.ts`, kernel external: on `s.*` | 2,085 | 810 | 1,457 | 700 |

What a distinct code pays, against the 646 KiB (661,504 B) shared-modules map of the generic
FragmentDO ADR (point 8), where a module is evaluated per dynamic worker and can't be tree-shaken
for fragments loaded later:

| Option | Added to the map | Share of 646 KiB |
|---|---:|---:|
| JSON-native `./schema` (S5) | 2.3 KB min (4.4 KB raw) | 0.35 % (0.7 %) |
| Valibot facade bundled into the kernel's entry | 24.3 KB min (51 KB raw) | 3.7 % (7.7 %) |
| Valibot + converter as shared modules (S2, or S3 with Valibot external) | 99.8 KB min (213 KB raw) | 15 % (32 %) |
| S4 (build-time only) | 0 | 0 |

The validator itself is the same in every row (it is in the kernel already, 23 KB min).

**The server part gets lighter too.** hello's server Worker in `apps/template`'s Cloudflare build
(unminified) is 153,235 B with the Valibot `api.ts` and 113,720 B with `s.*` (−39.5 KB, −26 %): the
server part imports `api.ts`, and the tokens are built when the module loads, so today every server
part whose `api.ts` uses Valibot carries Valibot and its converter (a cost S4's build step would
also remove, and S1 doesn't). It still carries no validator.

## 4. Coverage

**What the fragments use today.** Only hello writes schemas in a library. 25 of the 36 other
`api.ts` files write JSON Schema by hand through the deprecated `commandToken<A, R>` form (228
uses). Across them the keywords are: `type` 132, `additionalProperties` 26, `items` 11, `enum` 3,
`pattern` 1 (hello's), `maxLength`/`minimum`/`maximum` (hello's); no `$ref`, `oneOf`, `anyOf`
(besides hello's nullable), `format` or `patternProperties`. Every one has a builder. Most files
define a local `object(properties, required)` helper; `s.strict` replaces it.

**What the ADR's future use cases need.**

- Full input limits (ADR points 9 and 13): lengths, ranges, patterns, formats, item counts: all
  builders, checked by cfworker (it checks `format` for `date-time`, `email`, `uri`, `uuid` and
  the other 2020-12 formats; the kernel test checks `date-time`).
- Declared errors with descriptions as message templates (point 10): `s.object(..., { description })`.
- MCP and agents: they read JSON Schema; anything the builders don't write (`$ref`, `$defs`,
  `oneOf` discriminated unions, `patternProperties`, `if`/`then`, `dependentRequired`) goes through
  `s.json<T>()`, checked by the same validator. The test checks a recursive `$ref`.
- Typed settings (U46, P1-1's regression of `ctx.setting`): settings declared inline as `s.*`
  schemas would type `ctx.setting(key)` and give the settings dialog (U47) its field types and
  limits from one declaration. Not prototyped.
- A2UI forms and FSM ask forms: a form can be generated from JSON Schema and typed by `Infer`.
  FSM's schemas stay data.
- Other libraries: a token still takes any Standard JSON Schema object (zod 4 checked) or plain
  JSON Schema, as ADR point 8 allows. Their authors add the library themselves (S1/S4 rules apply
  to them only).

**What it does not cover, honestly.**

- Recursive types are typed by hand (`s.json<T>`), not inferred.
- `default` fills nothing; a handler sees `undefined` for a missing optional value, as today with
  cfworker (Valibot's `v.optional(x, d)` would fill it in a library-parsed world, but the runtime
  never parses with the library).
- Messages are cfworker's English. Fine for agents and logs; people see the description-based
  text of finding 7.
- A fragment wanting rich parsing internally (dates to `Date`, trimming) still brings its own
  library. That is a fragment's private dependency, not the contract.

## 5. Versioning

| | JSON-native `s` (S5) | Valibot facade | S3 (re-export Valibot) |
|---|---|---|---|
| Who owns breaking changes | the kernel; the API is ~15 builders mirroring JSON Schema keywords, which change only with JSON Schema drafts | the kernel; a Valibot major breaks the facade's implementation, not fragments, unless the JSON or the inferred types move | Valibot: its majors are the kernel's |
| Upgrading the library | none | bump Valibot, run the equality fixture (`schema-valibot.test.ts`, hello's `api-before.json`); fix the facade where its output moved | every fragment's source |
| Wire contract stability | the builders write the JSON directly; a fixture per fragment (`api-before.json` style) pins it | depends on `@valibot/to-json-schema`'s output (key order, extra keys such as `propertyNames`), so every converter upgrade needs the fixtures | same |
| New JSON Schema keyword | add an option (additive) or use `s.json` | add an action and check the converter emits it | wait for the library |

## 6. The options compared

| | S1 peer dep | S2 host module | S3 kernel re-exports a library | S4 build time only | **S5 kernel-owned JSON-native API** | Valibot facade (S3 hidden) |
|---|---|---|---|---|---|---|
| Fragments import a library | yes | yes | no (the kernel's) | yes (dev) | **no** | no |
| Library bytes at run time | one copy per app; per fragment when loaded at run time | ~100 KB per distinct code | ~100 KB per distinct code | 0 | **2.3 KB** | 24–100 KB |
| Server parts carry it | yes (via `api.ts`) | yes | yes | no | builders only (2.3 KB), no validator | yes |
| Library majors are kernel breaking changes | no | host release | **yes** | no | **no library** | contained in the facade |
| Needs a build step evaluating `api.ts` | no | no | no | **yes** | no (the manifest still wants one) | no |
| Run-time loading, dynamic catalogs | per-fragment copies | needs reload for a new library | ok | ok | **ok** | ok |
| Refinements possible to write | yes (fail the build) | yes | yes | yes (fail the build) | **no, by construction** | no |
| Any other library still accepted | yes | yes | yes | yes | **yes** | yes |
| Authoring feel | Valibot | Valibot | Valibot | any | options objects (TypeBox/JSON-like) | options objects |
| Migrating hand-written JSON | rewrite to Valibot | same | same | same | **near 1:1** (`{ type: "string", description }` → `s.string({ description })`) | near 1:1 |

**Pros of S5.** No schema library in any fragment or server part; types and JSON from one object;
`api.ts` evaluated at run time costs nothing, so S1's interim (a peer dependency deduplicated by
the app) disappears and S4's build is no longer needed for validation; refinements can't be
written; the migration of the 25 hand-written files is close to mechanical (even a codemod from
JSON Schema to `s.*`); one validator for static and dynamic schemas; a 1.1 KB gzipped addition.

**Cons of S5.** The kernel owns ~300 lines of builders and their types (TypeBox's territory; a
bug in `ObjectOf` is the kernel's); the docs teach the kernel's dialect rather than a library with
its own documentation and community (mitigated: the builders mirror JSON Schema's keywords and
take its option names, so JSON Schema's own docs apply); recursive types are not inferred; authors
who know Valibot or zod lose its chaining style (they may still use it, with the library as their
own dependency).

**Why not the Valibot facade.** It satisfies the request literally and avoids S3's versioning
trap, but every Valibot feature beyond JSON Schema must be hidden, so what remains is a JSON Schema
builder that costs 24–100 KB, depends on a converter's output staying stable, and checks values
with a second engine (Valibot's `v.email()` is its own regex, not cfworker's `format: "email"` check; `v.regex`
runs the author's RegExp as written, while cfworker compiles the JSON `pattern` with the `u` flag) unless the runtime keeps checking the JSON, in which case
Valibot only builds JSON. The prototype keeps the Valibot twin as a test so the choice stays
reversible.

## 7. Impact on the migration path (07 §6)

- **Step 1 (kernel expand):** add the `./schema` entry (`s`, `Infer`, `declare`, `schemaOf`,
  `installValidator`) instead of `./valibot`, and `installValidator(validate)` in the runtime.
  `./valibot` was never published: drop it and the kernel's optional peer dependencies on
  `valibot` and `@valibot/to-json-schema` before 0.1.0 (or keep it a release as deprecated, if a
  fragment outside the repository already uses it; none does).
- **Step 3 (hello):** as in this prototype; its `package.json` loses Valibot.
- **Step 4 (guards):** "no schema library in a built `api.d.ts`" becomes simpler and stronger: "a
  migrated `api.ts` imports no schema library" (the repository's `apps.test.ts` already lists what
  an `api.ts` may import). Keep the `: any` token guard (P2-6). Keep the template's build test that
  no server Worker bundles the validator: it caught this prototype's first version.
- **Step 5 (docs and skills):** `create-fragment`, `add-command` and the site teach `s.*`; one
  paragraph says that any Standard JSON Schema library also works, as the fragment's own
  dependency. P2-5's "types through `ResultOf`" rule is dropped (`Infer` is the kernel's).
- **Step 6 (migrating the groups):** each `api.ts` moves from hand-written JSON Schema to `s.*`
  rather than to Valibot. That is closer to the existing text (system.files' 41 tokens), and no
  fragment gains a dependency. A per-fragment `api-before.json` fixture (as hello's) proves the
  JSON unchanged where only the form changes.
- **Step 8 (contract):** removes `commandToken<A, R>` and the fragments' local `object()` helpers.
- **S4 and #963:** the build step that evaluates `api.ts` into `api.json` stays for the manifest
  (U65: known without loading code). It no longer exists to keep a library out of run time, so its
  timing is the manifest's alone.

## 8. Proposed amendment of the declaration ADR

To append to [fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md), for the
human to accept (it changes points 7 and 8, keeps 9, and answers the "Considered options" entry on
S2/S3):

> **Amendment, 2026-12-21: the kernel's schema API** (research
> `fragment-declaration-alternatives/08-kernel-validation-api.md`, prototype `proto/p4-schema`).
>
> - **Point 7:** contracts stay plain JSON Schema at run time. The kernel offers its own schema
>   API, `@statewalker/core.kernel/schema`: builders (`s.string`, `s.object`, …, `s.json<T>`) whose
>   result *is* plain JSON Schema 2020-12, typed (`Infer`), and a Standard Schema and Standard JSON
>   Schema object. It wraps no library, so the objection to S3 (a library's majors become the
>   kernel's) does not apply, and it adds about 1 KB gzipped to the shared modules. No fragment
>   needs a schema library at run time or in its package; S1's interim peer dependency is dropped.
>   The S4 build step remains for the manifest of #963.
> - **Point 8:** the docs, the skills and the examples use the kernel's API. Any Standard JSON
>   Schema library (Valibot, zod 4, TypeBox, ArkType) and plain JSON Schema stay accepted, as the
>   fragment's own dependency. The kernel's API cannot express refinements or transforms.
> - **Point 9:** values are checked by the kernel's `validate` (`@cfworker/json-schema`) only,
>   including a schema's own `~standard.validate`. The validator is installed by the app runtime
>   (`installValidator`), so a server part that imports its `api.ts` carries the builders but no
>   validator.
> - The `./valibot` entry is not published.

## Reproducing

In the worktree: `pnpm --filter @statewalker/core.kernel build && pnpm --filter
@statewalker/core.app-runtime build`, then hello's `npx vitest run` and `npx tsc --noEmit`, and
`apps/template`'s `npx vitest run` (its build test checks the validator's absence from server
Workers). Sizes: esbuild's `build({ bundle: true, minify, treeShaking: true, format: "esm",
platform: "neutral" })` over one-line entries (`export * from "../src/schema.js"`, `export * from
"valibot"`, …) with `@statewalker/core.kernel` external for the fragment rows; gzip with Node's
`zlib.gzipSync`.
