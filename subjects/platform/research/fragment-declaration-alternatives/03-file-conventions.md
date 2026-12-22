# Alternative 3: file-system conventions — the folder is the declaration

**Status**: research, 2026-12-21. One of five alternatives to the current declaration API
([fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md)), checked against
[00-use-cases.md](00-use-cases.md) (U1–U74). Interfaces and loading only; nothing here is built.

## Summary

A fragment is a folder; each file declares one thing (`commands/greet.ts`, `views/hello.ts`,
`adapters/greeter.ts`, `server/workflows/greet-later.ts`) and its id is `<fragment id>/<file name>`.
A build plugin strips each file down to its contract exports, evaluates them into the manifest
(the catalog JSON) and a **generated, committed** `src/api.gen.ts`, and assembles the three halves
with one lazy import per file. It covers nearly every use case and gives the catalog (U65), the
split halves (U63) and lazy activation (U67) for free; it costs a non-trivial build plugin, more
files, ids tied to file names, and a generator that must run before consumers see a new token.

## The idea

SvelteKit, Next.js, Nitro and Astro replace a route table by a folder: `routes/blog/+page.ts`
*is* the route, and the framework reads named exports (`export const prerender = true`,
`export function load`) statically. React Router 7 and Next go one step further and **remove
exports** per bundle (`clientLoader` split into its own chunk; Next's SSG transform drops
`getStaticProps` from the client). TanStack Router generates `routeTree.gen.ts` from the folder and
commits it, so editors, tests and type-checking work with no build running.

Applied to fragments, three things the current API writes by hand come from the folder:

1. **Keys.** `\`${ID}/greet\`` is written 8 times in hello (pain point 2); here the file name is the
   local key, the package's `statewalker.id` the prefix, and `checkKeys` cannot fail.
2. **The registry.** `contributes: (f) => [...]` disappears; the plugin knows every contribution
   from the folder, so the catalog (U65) is data from the start (pain point 8) and docs no longer
   run `contributes` against a Proxy link (`scripts/module-docs.ts` `contributionsOf`).
3. **The split.** A command's contract (`meta`, `input`, `output`, `errors`) and its handler live
   in one file, but go to different outputs: the contract to the manifest and `api.gen.ts`, the
   handler to the runtime half. The command is declared once (pain point 4) and `index.ts` no
   longer imports `server.ts` (pain point 7): `server/` is the server half by location.

## Declarations

### Folder layout

```
package.json            "version" (U2), "statewalker": { "id": "org.statewalker.hello" } (U1)
src/
  fragment.ts           default { title, requires, assets?, rules?, bindings? }   (contract)
  constants.ts          public constants, re-exported by api.gen.ts (U13)
  api.extra.ts          hand-written tokens that fit no folder (escape hatch, re-exported)
  settings.ts           default settings({ groups, <key>: { default, ...dialog entry } })
  changes.ts            `export type <Name> = Payload` → change token <id>/<kebab name>
  commands/<key>.ts     meta, input, output, errors (contract) + default handler
  views/<key>.ts        meta {title, icon}, on (contract) + default view({ load, ... })
  adapters/<key>.ts     meta {level?, mime?, ...} (contract) + default factory: OWN token
  provides/<name>.ts    meta {token, level, mime, view, priority, title} + default create:
                        implements ANOTHER fragment's token (extension points, resource views)
  points/<key>.ts       `export interface Spec` (+ optional schema): an extension point it owns
  menus.ts              menu items for other fragments' commands (U17)
  backends/<kind>.ts    a storage backend (U32), replaces registerFilesBackend side effects
  start.ts, steps/<name>.ts   runtime-half lifecycle (U57) and job steps (U56)
  server/index.ts       default server({...methods}) — the DO's methods (main instance)
  server/keyed.ts       optional: methods of keyed instances (U58), typed ctx.instances.get
  server/workflows/<name>.ts   default workflow(...) (U55), name = file name
  server/migrations/<nnnn>-<name>.ts   data migrations, run in file order (U68)
  l10n/<locale>.json    sidecar messages (U50); l10n/en.json may be extracted from ctx.t calls
  client/index.ts       activate(renderer)/start (U42–U44); client/components/<name>.tsx
  assets/*              served at fragments/<id>/assets/<file> (U4)
  api.gen.ts            GENERATED, committed: ID, every token, constants; the `./api` entry
  index.gen.ts          GENERATED, committed: the runtime half assembled (tests import it)
```

Halves by location: `server/**` is the server module, `client/**` the client module, everything
else the runtime module. The plugin fails the build when a file imports across halves (only
`import type` and `api.gen.ts` may cross).

### What each file kind exports

```ts
// commands/<key>.ts — contract exports are stripped out and evaluated; `default` is the handler.
export const meta: CommandMeta;            // { title, access?, expose?, http?, menu?, exportAs? }
export const input?: Schema; export const output: Schema;  // Standard JSON Schema or plain JSON
export const errors?: Record<string, Schema>;
export default handler({ input, output, errors }, (ctx: Ctx, args, fail) => result);

interface CommandMeta {
  title: string; access?: "read" | "write" | "admin";
  expose?: ("agent" | "mcp")[]; http?: { method: string; path: string };
  menu?: MenuOptions | MenuOptions[];      // today's MenuItem minus command (U15, U16)
  exportAs?: string;                       // the token's name in api.gen.ts; default PascalCase(key)
}
// handler(): an identity function at run time; its first argument exists only to infer types,
// and the plugin replaces the schemas it names by their evaluated JSON in the runtime half, so no
// schema library is bundled (ADR point 7, S4). `fail` is typed by `errors` (U21).

// views/<key>.ts
export const meta: { title: string; icon?: string; component?: string; surface?: SurfaceData };
export const on?: ChangeToken[];           // reload on typed changes (U38)
export default view({ fields, data, load, components, actions, watches });  // today's ViewDeclaration minus type/title/icon/on

// adapters/<key>.ts — the fragment's own token <id>/<key>, its interface = the factory's result
export const meta?: { level?: Level; mime?: string[]; extensions?: string[]; priority?: number;
                      title?: string; view?: ViewToken; cache?: boolean; needs?: ViewToken[] };
export interface Api { ... }               // optional; else the return type is the interface
export default (link: AdapterLink<Server>, handle) => Api;   // or forward<typeof server>()

// provides/<name>.ts — same as adapters/, plus meta.token: the other fragment's token
// points/<key>.ts — export interface Spec; export const schema?: Schema (manifest ADR 3–4)
// server/workflows/<name>.ts — default workflow<P, typeof server>(fn) or a WorkflowEntrypoint class
// server/migrations/0001-x.ts — default async (ctx: ServerContext) => void
// settings.ts — default settings({...}): typed `.get(ctx, key)`; `choices` may be a function
//               (then the manifest marks the entry dynamic)
// fragment.ts — default { title, requires: Token[], assets?, rules?, bindings? } satisfies FragmentMeta
```

The contract exports may reference only literals, local constants, the schema library, the
kernel's declaration API, `constants.ts`/`schemas.ts`-like local modules and other fragments'
`/api` entries. After export removal, the plugin checks the remaining import graph against that
list and fails with the offending import — the same rule `api.ts` has today (U6), checked
per file instead of per module.

### What the plugin generates

```ts
// src/api.gen.ts (generated; excerpt): data and types only, no schema library
export const ID = "org.statewalker.hello";
export * from "./constants.js";
/** Greets `name` with the greeting setting ("Hello" by default) and counts it. @see ./commands/greet.ts */
export const Greet = commandToken<GreetInput, GreetOutput, never>(`${ID}/greet`, {
  title: "Greet", expose: ["agent", "mcp"],
  input: { type: "object", properties: { name: { type: "string", pattern: "\\S", maxLength: 100,
    description: "Who to greet (1 to 100 characters)" } }, required: ["name"], additionalProperties: false },
  output: { /* ... */ },
});
export type GreetInput = { name: string };              // printed from the JSON Schema
export const Greeter = adapterToken<import("./adapters/greeter.js").Api>(`${ID}/greeter`);
export const GreetingsChanged = changeToken<import("./changes.js").GreetingsChanged>(`${ID}/greetings-changed`);
export const Hello = viewTypeToken(`${ID}/hello`, { object: "hello", title: "Hello", icon: "info" });
// ... CountGreetings, GreetLater, GreetingJob, ShowHello

// src/index.gen.ts (generated): the runtime half, every file behind a lazy import
export default defineFragment({
  id: ID, version: PACKAGE_VERSION, ...fragmentMeta, settings,
  contributes: [
    command(Greet, lazy(() => import("./commands/greet.js"))),
    adapter(Greeter, lazy(() => import("./adapters/greeter.js"))),
    viewType(Hello, lazy(() => import("./views/hello.js"))),
    // ...
  ],
});
```

`api.gen.ts` is the `./api` entry: consumers compile against it (U14), the kernel gets plain JSON
Schema, types come out without valibot (ADR amendment S4). Command types are printed from the
JSON Schema (data in, data out, deterministic); adapter and change types are re-exported by
`import()` type from their source file, which may therefore import only type-level things a
consumer can resolve (lint). `contributes` becomes data plus lazy references.
## Hello rewritten

Fifteen files, **259 lines** hand-written (comments included; comment lines are left out of the
listings below, and bodies copied verbatim from today's files are cut to a pointer) against today's 350 in 4 files (api.ts 125, index.ts 147, server.ts 65,
client.ts 13). Plus `package.json` gains `"statewalker": { "id": ... }` (3 lines) and loses its
three hand-kept `exports` blocks (the plugin writes them); `tsdown.config.ts` becomes
`defineConfig(fragment())`. Generated, committed: `api.gen.ts` (~110 lines) and `index.gen.ts`
(~30). `client.ts` is gone (ADR point 5: title and icon on the view's `meta`).

```ts
// ── src/fragment.ts (5 lines)
import { Views } from "@statewalker/core.kernel";
import { L10n } from "@statewalker/system.l10n/api";
import type { FragmentMeta } from "@statewalker/core.kernel";

export default { title: "Hello", requires: [L10n, Views] } satisfies FragmentMeta;
// ── src/constants.ts (4 lines)
export const MAX_NAME = 100;
export const MAX_WAIT = 3600;
// ── src/schemas.ts (17 lines)
import * as v from "valibot";
import { MAX_NAME } from "./constants.js";

export const Name = v.pipe(
  v.string(),
  v.regex(/\S/),
  v.maxLength(MAX_NAME),
  v.description(`Who to greet (1 to ${MAX_NAME} characters)`),
);
export const Count = v.pipe(v.number(), v.integer(), v.minValue(0));
export const Greeting = v.object({ message: v.string(), count: Count });
export const Greetings = v.object({ count: Count, last: v.nullable(v.string()) });
export const Status = v.object({
  status: v.string(),
  output: v.optional(Greeting),
  error: v.optional(v.unknown()),
});
// ── src/settings.ts (13 lines)
import { settings } from "@statewalker/core.kernel";

export default settings({
  groups: { hello: { title: "Hello", order: 30 } },
  greeting: {
    default: "Hello",
    group: "hello",
    title: "Greeting",
    description: "The word a greeting starts with",
    type: "string",
  },
});
// ── src/changes.ts (5 lines)
import type * as v from "valibot";
import type { Greetings } from "./schemas.js";

export type GreetingsChanged = v.InferOutput<typeof Greetings>;
```

```ts
// ── src/commands/greet.ts (16 lines)
import { handler, json, type CommandMeta } from "@statewalker/core.kernel";
import * as v from "valibot";
import { Greeter } from "../api.gen.js";
import { Greeting, Name } from "../schemas.js";
import settings from "../settings.js";

export const meta = { title: "Greet", expose: ["agent", "mcp"] } satisfies CommandMeta;
export const input = json(v.strictObject({ name: Name }));
export const output = json(Greeting);

export default handler({ input, output }, async (ctx, { name }) => {
  const who = name.trim();
  const count = await ctx.get(Greeter).greet(who);
  return { message: `${await settings.get(ctx, "greeting")}, ${who}!`, count };
});
// ── src/commands/greetings.ts (11 lines)
import { handler, json, type CommandMeta } from "@statewalker/core.kernel";
import * as v from "valibot";
import { Greeter } from "../api.gen.js";
import { Greetings } from "../schemas.js";

export const meta = { title: "Greetings", access: "read", expose: ["agent", "mcp"], exportAs: "CountGreetings" } satisfies CommandMeta;
export const input = json(v.strictObject({}));
export const output = json(Greetings);

export default handler({ input, output }, (ctx) => ctx.get(Greeter).greetings());
// ── src/commands/greet-later.ts (26 lines)
import { handler, json, type CommandMeta } from "@statewalker/core.kernel";
import * as v from "valibot";
import { Greeter } from "../api.gen.js";
import { MAX_WAIT } from "../constants.js";
import { Name } from "../schemas.js";
import settings from "../settings.js";

export const meta = { title: "Greet later", expose: ["agent", "mcp"] } satisfies CommandMeta;
const Seconds = v.pipe(
  v.number(),
  v.integer(),
  v.minValue(1),
  v.maxValue(MAX_WAIT),
  v.description(`How long to wait first (1 to ${MAX_WAIT} seconds)`),
);
export const input = json(v.strictObject({ name: Name, seconds: Seconds }));
export const output = json(v.object({ job: v.pipe(v.string(), v.description("The job's id")) }));

export default handler({ input, output }, async (ctx, { name, seconds }) => {
  const who = name.trim();
  const greeting = await settings.get(ctx, "greeting");
  const title = await ctx.t("job.title", "Greet {name}", { name: who });
  return { job: await ctx.get(Greeter).greetLater(title, { name: who, seconds, greeting }) };
});
```

```ts
// ── src/commands/greeting-job.ts (17 lines)
import { handler, json, type CommandMeta } from "@statewalker/core.kernel";
import * as v from "valibot";
import { Greeter } from "../api.gen.js";
import { Status } from "../schemas.js";

export const meta = { title: "Greeting job", access: "read", expose: ["agent", "mcp"] } satisfies CommandMeta;
const Job = v.pipe(v.string(), v.description("The job's id, as greet-later gave it"));
export const input = json(v.strictObject({ job: Job }));
export const output = json(Status);
export const errors = {
  "not-found": json(v.pipe(v.object({ job: v.string() }), v.description('No greeting job "{job}"'))),
};

export default handler({ input, output, errors }, async (ctx, { job }, fail) =>
  (await ctx.get(Greeter).greetingJob(job)) ?? fail("not-found", { job }),
);
// ── src/commands/show.ts (14 lines)
import { handler, json, type CommandMeta, Views } from "@statewalker/core.kernel";
import * as v from "valibot";
import { Hello } from "../api.gen.js";

export const meta = {
  title: "Hello",
  access: "read",
  exportAs: "ShowHello",
  menu: { menu: "view", group: "5", icon: "info" },
} satisfies CommandMeta;
export const output = json(v.object({ surfaceId: v.string() }));

export default handler({ output }, async (ctx) => ({ surfaceId: await ctx.get(Views).open(Hello) }));
// ── src/adapters/greeter.ts (7 lines)
import { forward } from "@statewalker/core.kernel";
import type server from "../server/index.js";

export default forward<typeof server>();
```

```ts
// ── src/server/index.ts (37 lines)
import { changed, server } from "@statewalker/core.kernel";
import { GreetingsChanged } from "../api.gen.js";
import type { GreetingJobStatus, Greetings, GreetLaterParams } from "./types.js";
export default server({
  // greetings, greet, greetLater, greetingJob: verbatim today's server.ts lines 16-44 (29 lines)
});
// ── src/server/types.ts (10 lines)
import type * as v from "valibot";
import type { Greetings as G, Status } from "../schemas.js";
export type Greetings = v.InferOutput<typeof G>;
export type GreetingJobStatus = v.InferOutput<typeof Status>;
export interface GreetLaterParams { name: string; seconds: number; greeting: string }
// ── src/server/workflows/greet-later.ts (18 lines)
import { workflow } from "@statewalker/core.kernel";
import type server from "../index.js";
import type { GreetLaterParams } from "../types.js";
export default workflow<GreetLaterParams, typeof server>(
  async ({ payload: { name, seconds, greeting }, step, server, job }) => {
    // body verbatim today's server.ts lines 52-59: sleep, step "greet", return the greeting
  },
);
```

```ts
// ── src/views/hello.ts (59 lines)
import { view, type ViewMeta } from "@statewalker/core.kernel";
import { act, bind, column, field, row, text } from "@statewalker/core.kernel/a2ui";
import { Greet, Greeter, GreetingsChanged, GreetLater } from "../api.gen.js";
const LATER = 10;
export const meta = { title: "Hello", icon: "info" } satisfies ViewMeta;
export const on = [GreetingsChanged];
export default view({
  fields: ["name"],
  data: ["labels", "message", "count"],
  async load(object, ctx) { /* verbatim today's index.ts lines 92–102 */ },
  components: () => [ /* verbatim lines 103–112 */ ],
  actions: { /* greet, greetLater: verbatim lines 113–135 */ },
});
```

Where the 91 lines went: 37 of the 125 api.ts lines were the token envelopes and `${ID}` keys,
now generated; the four-line forwarding adapter and the 13-line `GreeterApi` became
`forward<typeof server>()` (pain point 5); `defineFragment`, the `contributes` array, the imports
of 11 tokens and the settings ceremony went. What grew: one import block per file (5–6 lines ×
13 files ≈ 70 lines of imports, the main tax of this style), and `schemas.ts`/`server/types.ts`,
because schemas shared by several commands now need a module of their own.

Two changes are visible to consumers: `forward<typeof server>()` publishes the server methods'
signatures as `GreeterApi` (the explicit `export interface Api` keeps today's doc comments and
narrows it), and token names come from file names unless `meta.exportAs` keeps the old one
(`CountGreetings`, `ShowHello` above).

## Notes and fsm-process, key parts

**Notes, one command in three menus, with a dialog** (`commands/show.ts`, `commands/new-note.ts`):

```ts
// commands/show.ts — token org.statewalker.notes/show, three menu items (U15)
export const meta = {
  title: "Notes", access: "read", exportAs: "ShowNotes",
  menu: [
    { menu: "view", group: "5" },
    { menu: STATUSBAR, title: "Notes", icon: "notebook" },   // STATUSBAR from system.workbench/api
    { menu: ACTIVITYBAR, icon: "notebook", align: "top" },
  ],
} satisfies CommandMeta;
export const output = { type: "object", properties: { surfaceId: { type: "string" } } } as const;
export default handler({ output }, async (ctx) => ({ surfaceId: await ctx.get(Views).open(Notes) }));

// commands/new-note.ts — no `expose`: for people and views only (U23)
export const meta = { title: "New Note…", menu: { menu: "file", key: "Alt+N" } } satisfies CommandMeta;
export const input = json(v.object({ text: v.optional(Text) }));
export const output = json(v.union([NoteSchema, v.object({ cancelled: v.literal(true) })]));
export default handler({ input, output }, async (ctx, { text }) => {
  const value = text ?? (await askText(ctx));            // lib/ask.ts: Workbench.ask
  if (value === undefined) return { cancelled: true as const };
  const note = await addNote(ctx, value);                // lib/notes.ts, shared with commands/add.ts
  notifyUndo(ctx, note, RemoveNote);                     // Undo runs RemoveNote (api.gen.ts)
  return note;
});
```

Helpers shared by several commands (notes' `add`, `find`, `refresh`) go to `src/lib/` (no
convention, just modules). The extension point `NoteActions` becomes `points/action.ts`
(`export interface Spec { run(notes: Note[]): Promise<{ message: string }> }`), token
`org.statewalker.notes/action` unchanged; a contributor writes `provides/notes-action.ts` with
`meta.token = NoteActions` and `meta.title`, and the manifest lists it without running code. The
owner reads providers with the generated `NoteActions.match(ws)`, which checks the contributor.

**fsm-process, one DO per run** (U58, U59): `server/index.ts` is the run directory (main
instance), `server/keyed.ts` the methods a run's instance answers. Both are one code id; the
generated server entry dispatches by `ctx.key`, so `inOwnInstance(ctx, run)` checks disappear
from the methods and `ctx.instances.get(run)` is typed by `keyed.ts`:

```ts
// server/keyed.ts — the methods of `<app runtime>/org.statewalker.fsm-process:<run>`
export default server({
  info: (ctx): RunInfo => engineOf(ctx).info(),
  advance: (ctx, actor: Principal | null, event: Event) => engineOf(ctx).advance(actor, event),
  alarm: (ctx) => engineOf(ctx).tick(),                  // one alarm per instance (U59)
});
// server/index.ts — the directory: places runs and fans out
export default server({
  start: async (ctx, actor, def: string) => {
    const run = newRunId(ctx); placeRun(ctx, run);
    return ctx.instances.get(run).start(actor, def);     // typed Remote<keyed>, not ServerMethods
  },
  runs: (ctx) => eachRun(ctx, (r) => r.info()),
});
```

Runs the main instance still holds itself (imported runs) need both method sets in the main
instance; `server/keyed.ts` may then be imported by `index.ts` and spread in — the convention does
not force a split, it only types one.

**system.files, a mount-level adapter** (U29): `adapters/project-files.ts` with
`export const meta = { level: "mount" }` and `export default (link, project) => ({ files, ... })`;
`provides/text-editor.ts` with `meta = { token: Editor, level: "resource", mime: ["text/*"],
priority: -10, title: "Text Editor", view: Editor }`. system.files' 35 commands become 35 files
(today `commands.ts` and `operations.ts`); its 421-line api.ts shrinks to the schemas module.

## Loading

**The archive** (loading ADR point 5) holds `manifest.json`, `runtime.js` (+ chunks),
`server.js`, `client.js` (+ chunks), `assets/`, `l10n/`. Each half is built alone, every bare
import external (U63).

**manifest.json** — everything U65 lists, produced by evaluating the stripped contract modules in
Node at build time (the same step the ADR's S4 needs for `api.json`): id, version (package.json),
title, requires (token ids), bindings, assets, rules; commands (id, title, access, expose, http,
input/output/errors JSON, menu items and keys); menu items for others' commands; view types (id,
object, title, icon, `on` change ids, client component); own adapters (id, level, MIME,
extensions, priority, view); provides (token, level, ...); points (id, schema); settings, groups
(static choices; dynamic ones marked `"choices": "dynamic"`); workflows; keyed method names;
migrations; client components and surfaces; locales; a content hash per half; and for each
contribution its chunk (`"module": "commands/greet.js"`). Docs (U71), MCP `tools`, OpenAPI and
agent tool lists read this file; nothing runs `contributes`.

**runtime.js** — `index.gen.ts` built: the entry imports nothing but the kernel; each command,
view, adapter and provide is a `lazy(() => import(chunk))`. The app runtime registers stand-ins
from the manifest (U27: the loading ADR's point 3 needs them back), and evaluates a chunk on the
first call of a command, the first open of a view, the first `ctx.get` of an adapter, or the first
`match` of a `provide` whose MIME fits. **Granularity**: per file is the natural split, but every
chunk is one more module in the Worker Loader's module map of `runtime@<repository version>`, and
the per-code cost (6 MB on workerd) is about the shared map, not module count, so the gain is in
evaluation at wake (today every `contributes` re-runs on each wake, U67), not memory. Unmeasured:
a prototype should compare per-file, per-kind (`commands.js`, `views.js`) and one-chunk builds
on 36 fragments; the plugin should merge chunks under a size threshold (rolldown
`advancedChunks`).

**server.js** — `server/index.ts` + `keyed.ts` + `workflows/*` + `migrations/*` assembled by a
generated entry; one module (a DO's code is loaded whole per code id; splitting gains nothing).
Code id `<id>@<server hash>` unchanged.

**client.js** — `client/**`, loaded on activation events from the manifest (U67).

**The plugin's job** (a rolldown/tsdown plugin, also a Vite plugin for vitest and the dev page):
scan the folder; for each file run an **export-removal transform** (oxc AST + magic-string: keep
`meta`/`input`/`output`/`errors`/`on`/`token`/`schema`, drop `default` and what only it reaches;
the inverse for the runtime chunk, with the schema exports replaced by their evaluated JSON);
evaluate the contract bundle; check contracts (`contractProblems`, keys, cross-half imports,
unique `exportAs`); write `manifest.json`, `api.gen.ts`, `index.gen.ts`, the `./l10n` sidecar,
`package.json` `exports`, the README's Provides table; build the three halves. In watch mode it
rewrites the generated files on every add, rename or contract change.

## Use-case coverage

C = covered, D = covered differently, L = lost, N = needs something new.

| U | | How |
|---|---|---|
| U1 | D | `package.json` `statewalker.id`; `ID` generated |
| U2 | C | version from `package.json` only (pain point 3 gone) |
| U3 | C | entries written by the plugin |
| U4 | D | title/rules in `fragment.ts`, `assets/` folder, `asset:<file>` unchanged |
| U5 | C | `fragment.ts` `requires`; a lint compares it with `ctx.get(X)` of other fragments' tokens |
| U6 | D | per-file contract exports, checked after export removal; `api.gen.ts` is pure data |
| U7 | C | `commands/*.ts`; types inferred from schemas in the handler, printed in `api.gen.ts` |
| U8 | C | schemas inlined as JSON in the runtime half; refinements fail at evaluation |
| U9 | C | `errors` export |
| U10 | C | `adapters/*.ts`, interface explicit or inferred |
| U11 | N | `changes.ts` type aliases: the generator needs the TS checker to list them |
| U12 | D | `views/*.ts` give view-type tokens; resource view tokens and component names in `api.extra.ts` |
| U13 | C | `constants.ts` re-exported; menu ids too |
| U14 | C | `api.gen.ts` is `./api` |
| U15 | C | `meta.menu`, one or a list, titles default to the command's |
| U16 | C | same fields |
| U17 | C | `menus.ts` |
| U18–U19 | C | `meta.access`, `meta.expose`, `meta.http` |
| U20 | D | no `f` in handlers: `ctx` gains `setting` (or `settings.get(ctx, k)`); `f.on` moves to `start.ts` |
| U21 | C | typed `fail` argument; `fail(Token, ...)` still works |
| U22–U23 | C | runtime unchanged |
| U24 | C | `adapters/*.ts` factory gets today's `AdapterLink` (`server`, `instance`, `asRuntime`, `publish`) |
| U25–U26 | C | unchanged semantics |
| U27 | C+ | stand-ins from the manifest are the default |
| U28 | D | `client/adapters/*.ts`, same tokens |
| U29–U30 | C | `meta.level`, `mime`, `extensions`, `priority`, `title` |
| U31 | D | `points/*.ts` + `provides/*.ts`; owner check in the generated `match` |
| U32 | D | `backends/<kind>.ts`: a declaration instead of a module side effect |
| U33–U35 | C | `provides/*.ts` with `meta.view`, `cache`, `needs`, `priority` |
| U36–U40 | C | `views/*.ts`: `meta`, `on`, `watches`, `load`, `components`, `actions` |
| U41 | C | `Views.open(Hello)` with the generated view token |
| U42–U44 | D | `client/components/*.tsx` (name = file), `client/index.ts` for `surface`/`start`, `client/entries/` |
| U45 | C | unchanged rule |
| U46 | D | `settings.ts` defaults; typed `get` without `FragmentLink` |
| U47 | C | same entries; dynamic `choices` marked in the manifest; `was` kept |
| U48 | C | `groups` in `settings.ts`, a group id may be another fragment's |
| U49 | C | `ctx.t` unchanged; `l10n/en.json` extractable |
| U50 | D | `l10n/<locale>.json` → sidecar generated; language packs: `l10n/<other id>/<locale>.json` |
| U51–U53 | C | `server/index.ts`; reserved methods `alarm`, `fetch`, `export`, `import` unchanged |
| U54 | C | `emit(changed(...))`; plain events heard in `start.ts` |
| U55 | C | `server/workflows/*.ts`, both forms; `bindings.workflows` derived |
| U56–U57 | D | `steps/*.ts`, `start.ts` |
| U58–U59 | C+ | `server/keyed.ts` types `ctx.instances.get` |
| U60 | C | `fragment.ts` `bindings.loader` |
| U61 | D | host-release only, as today; `f.answer` moves to `start.ts` |
| U62 | C | bindings in the manifest |
| U63 | C+ | halves by folder; cross-half imports fail the build |
| U64 | C | the conventions' helpers (`handler`, `view`, `forward`) are identity functions |
| U65 | C+ | manifest by construction |
| U66–U67 | C+ | archive per fragment; lazy chunks per contribution |
| U68 | N | `server/migrations/` gives the ordering the lifecycle ADR lacks; the runner is new work |
| U69–U70 | C | runtime semantics unchanged |
| U71 | C+ | docs from the manifest |
| U72 | D | contract checks run in the plugin; `contract.test.ts` shrinks to "generated is current" |
| U73 | C | `testApplication([l10n, workbench, hello])` imports `index.gen.ts` |
| U74 | C | unchanged |

Nothing is lost. The weak spots: U11 (changes need the TS checker in the generator), U20 (the `f`
link is gone from handlers), U12 (irregular tokens fall back to a hand-written file).

## Feasibility check

- **Build tooling.** Export removal is proven: Next.js (SSG transform), React Router 7
  (`splitRouteModules`), Remix's `removeExports`, SvelteKit's static export reading. On
  rolldown/tsdown it is a `transform` hook over oxc's AST plus treeshaking: estimate 600–1,000
  lines for the plugin with generation, checks and watch mode. tsdown accepts rolldown plugins;
  the same plugin runs in Vite for vitest and the dev page. The contract evaluation step exists in
  the ADR's plan anyway (S4).
- **Generated types.** Command types printed from JSON Schema (json-schema-to-typescript) can
  differ from valibot's `InferOutput` (`T | undefined` vs optional, `null` unions): the handler and
  the consumer would see two slightly different types. Mitigation: a check that the printed type
  is mutually assignable with the inferred one (a generated `.test-d.ts`), or print the inferred
  type with the TS checker (slower, needs a program per fragment). Change and adapter types need the
  checker or an `import()` type: the latter is chosen, at the price of a lint on what those
  source files may import.
- **Editor feedback without the build.** A command file type-checks on its own (`handler`'s
  inference uses the local schemas). A consumer sees a new or renamed command only after the
  generator ran: `pnpm dev` watches; a forgotten regeneration fails CI's "generated is current"
  test (as `tests/module-docs.test.ts` does today). "Go to definition" on `Greet` lands in
  `api.gen.ts`; the `@see` comment and a declaration map pointing to `commands/greet.ts` repair
  most of it.
- **Dynamic loading.** Fits the loading ADR exactly: the manifest is data, each half its own
  module, per-contribution chunks inside the runtime module. A catalog can show commands, menus,
  views and settings of fragments it has not downloaded.
- **Testing.** vitest imports `index.gen.ts` (plain TS, committed); unit tests import a command
  file and call its default with a fake `ctx`, which the current API cannot do without a link.
  Without the generator nothing breaks until a file is added or renamed.
- **Third parties.** A fragment from another repository needs the plugin (a devkit package) and
  the same folder; a fragment written without it can still hand-write `api.ts`/`index.ts` with
  today's API, since the generated files use it — the conventions are a layer over the current
  kernel, not a replacement.

## Pros

- The smallest per-thing declaration of any style: a command is one file, no id literal, no
  registry, no token envelope; hello drops from 350 to 259 lines, and the kernel concepts an
  author meets fall to the file kinds plus `handler`/`view`/`server`/`workflow`.
- The catalog, docs, MCP/OpenAPI listings and consent screens come from data (pain point 8, U65).
- Halves split by location (pain point 7, U63); cross-half imports become build errors.
- Lazy activation per contribution (U27, U67) with no author effort.
- Keys can't be wrong (pain point 2); the version is single-sourced (pain point 3).
- Natural homes for things the current API lacks: migrations in order, storage backends as
  declarations, keyed method sets, extracted English messages.
- Familiar to web developers (SvelteKit, Next, Nuxt, Astro); agents find a command by its path.

## Cons

- **Ids follow file names.** Renaming `greet.ts` renames a public command id — a breaking change
  for agents, MCP clients, menus and saved settings. Needs a rename guard (the plugin compares
  with the previous manifest and refuses a vanished id without `meta.was`).
- **Many small files**: hello 4 → 15, system.files' 35 commands → 35 files; about 5 import lines
  per file, and shared helpers need a `lib/` with no convention.
- **Invisible rules**: what a contract export may reference, which export names are special,
  what `exportAs` does: errors come from the plugin, not the type checker.
- **Two type paths** for one command (handler: inferred; consumers: printed), kept equal by a
  check.
- **Committed generated files** churn in diffs and conflict in merges (TanStack's experience);
  regenerating resolves them, but reviewers see noise.
- **One token per file**: tokens that are not commands, views or adapters (resource view tokens,
  well-known menu ids) go to `api.extra.ts`, a second place to look.
- **A build tool is part of the API.** The kernel stays usable without it, but the docs, skills and
  examples would teach the plugin.

## Risks and open questions

1. **Export removal edge cases**: a contract export referencing a top-level `const` that also has
   side effects, re-exports (`export { input } from "../shared.js"`), `export *`. The plugin must
   refuse what it can't prove pure; the rule's wording decides how often authors meet it.
2. **Settings typing without `f`**: `settings.get(ctx, key)` works; does every `FragmentLink`
   member (`setting`, `on`, `answer`, `publish`) find a home in `ctx`, `start.ts` or the adapter
   link without a second link concept?
3. **Chunk granularity cost** in the Worker Loader (module map size, per-import latency on
   workerd, CellB): unmeasured.
4. **Printing types** for unions, recursive schemas and `$ref`s: json-schema-to-typescript handles
   them, but names (`GreetInput`) must be stable and collision-free across 35 commands.
5. **The rename guard** needs the previous manifest (the published one, or a committed
   `manifest.lock.json`): which?
6. **Language packs and sidecars** as folders of a *different* fragment: does `l10n/<other id>/`
   cover the single-locale `<id>.l10n-<locale>` packages, or do those stay hand-written?
7. **Conflicts with the decided ADR**: none on semantics (one declaration per command, adapters
   as the gateway, caller by default, Workflows in the server part, JSON Schema at run time are
   all kept). It changes *where* the token is written: ADR point 11 says `api.ts` exports every
   token; here `api.gen.ts` does, generated. That needs an amendment, not a reversal.

## Verdict

| Criterion | Score | Why |
|---|---|---|
| Simplicity | 7/10 | each file is minimal and obvious, but more files, hidden generation and plugin-only rules |
| Feature coverage | 9/10 | nothing lost; U11, U20, U12 need small additions; adds migrations, keyed typing |
| Dynamic loading / catalog fit | 10/10 | manifest by construction, halves by folder, lazy chunks per contribution |
| Migration cost (10 = cheap) | 5/10 | mechanical (one token + its `command(...)` → one file) and scriptable, but a plugin of ~1k lines, generated files in 36 fragments, rewritten skills, and id renames to guard |

Feasible, and the strongest of the styles on the catalog and loading side. Its real price is not
the line count but the build plugin becoming part of the authoring contract. Because the
generated `api.gen.ts`/`index.gen.ts` use today's kernel API, it can ship as an opt-in layer, one
fragment at a time. Its two ideas that pay off on their own — evaluating per-contribution
contract exports into the manifest, and splitting halves by location with lazy chunks — are worth
adopting even if the folder convention is not.
