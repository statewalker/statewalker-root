# Alternative 2: one contract object, then `implement()`

**Status**: research, 2026-12-21. One of five alternatives to the current fragment declaration API
([ADR fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md), "the ADR"),
checked against the use cases U1–U74 of [00-use-cases.md](00-use-cases.md). Design only: no code
was written or run. Prior art: tRPC routers, oRPC `oc.router` + `implement(contract)`, ts-rest
`initContract().router` + `initServer().router(contract, impl)`.

## Summary

`api.ts` exports **one value**, `contract(id, {...})`: commands, adapters, changes, views, settings,
extension points, menu items and the server part's declared Workflows, as one nested object whose
**keys are the ids** (no `${ID}/…` strings, no separate tokens). Every leaf evaluates to exactly
today's token object, so the whole contract `JSON.stringify`s into the catalog entry. The runtime
half is `implement(contract, {...})`, the server part `implementServer(contract, {...})`, both
checked for exhaustiveness by mapped types. Hello drops from 350 to 205 lines and loses its
client half. Verdict: feasible and a clear gain for the catalog; the real costs are api.ts growing
into a manifest, key renames becoming breaking changes, and TypeScript emit limits on big contracts.

## The idea

Today a fragment says the same names three times: the token (`Greet = commandToken(\`${ID}/greet\`)`),
its handler (`command(Greet, …)`), and the import list between them. Its catalog facts (menu items,
view titles, settings) live inside `contributes(f)`, a function nobody can read without running it
(pain points 2, 4, 8 of 00 §18).

Split the fragment by **what is data** and **what is code**, not by "public" and "private":

- **The contract** (`api.ts`, data): everything the platform must know before loading code —
  commands with schemas, exposures and menu items; adapters and the levels/MIME they are provided
  at; changes; view types' titles, icons and reload triggers; settings and groups; extension points
  and what this fragment contributes to others' points; requires; declared Workflows, keyed
  instances and bindings. Keys are derived from property paths.
- **The implementation** (`index.ts`, `server.ts`, `client.tsx`, code): a mapped object with one
  function per contract entry. Missing entries are type errors; extra ones are excess-property
  errors.

The contract is the token set *and* the manifest of #963 *and* the docs table of U71. Consumers
import the contract and use its leaves as tokens: `ctx.get(files.adapters.projectFiles)`,
`ctx.run(hello.commands.greet, { name })`.

## Declarations

### The contract

```ts
// @statewalker/core.kernel (declaration API; tiny, shared module)
export function contract<const Id extends string, const C extends ContractSpec<C>>(
  id: Id,
  spec: C,
): Contract<Id, C>;

/** A phantom type marker: `{}` at run time, the type `T` for the checker. */
export function type<T>(options?: AdapterOptions): TypeMarker<T>;

interface ContractSpec<C> {
  title: string;
  requires?: readonly AnyToken[];                       // U5 (tokens of other contracts)
  assets?: readonly string[];                           // U4
  rules?: readonly DefaultPathRule[];                   // U4
  commands?: Record<string, CommandSpec<C>>;
  adapters?: Record<string, TypeMarker<unknown>>;       // own adapters (gateway, provided values)
  points?: Record<string, PointSpec>;                   // extension points this fragment reads
  provides?: Record<string, ProvideSpec>;               // what it adds to others' tokens/points
  changes?: Record<string, TypeMarker<unknown>>;
  views?: Record<string, ViewSpec<C>>;                  // A2UI view types (catalog part only)
  resourceViews?: Record<string, TypeMarker<unknown>>;  // viewToken<R> (U12, U33)
  settings?: Record<string, SettingSpec<C>>;
  settingsGroups?: Record<string, { title: string; order?: number; view?: string }>;
  menus?: readonly ForeignMenuItem[];                   // items for other fragments' commands (U17)
  client?: { components?: readonly string[]; entries?: readonly string[] };
  server?: {
    workflows?: readonly string[];                      // U55, U62 (names, kebab-cased)
    instances?: "keyed";                                // U58: key registry, purge
    bindings?: { loader?: true; objects?: readonly ObjectBinding[] };  // U60, U61
  };
}

interface CommandSpec<C> {
  title: string;
  access?: "read" | "write" | "admin";                  // default "write", as today
  expose?: readonly ("agent" | "mcp")[];
  http?: { method: "GET" | "POST" | "PUT" | "DELETE"; path: string };
  input?: AnySchema | Record<string, AnySchema>;        // a property map means strictObject
  output: AnySchema | Record<string, AnySchema>;
  errors?: Record<string, AnySchema>;                   // code -> schema, description = message
  menu?: MenuSpec | readonly MenuSpec[];                // U15, U16: data, no handler
}
interface MenuSpec {
  menu: string; group?: string; when?: string; align?: "start" | "end"; key?: string;
  args?: Json; icon?: string; page?: "upload" | "download" | "copy"; destructive?: boolean;
  title?: string;                                       // defaults to the command's
}
interface ViewSpec<C> {
  title: string; icon?: string;
  on?: readonly (keyof C["changes"] & string)[];        // own changes, by local key
  onForeign?: readonly ChangeToken<unknown>[];          // other fragments' changes
  zone?: string; width?: number; group?: string;        // U43 surface info, now data
  object?: string;                                      // default object id (default: the key)
}
interface SettingSpec<C> {
  type: "string" | "boolean" | "choice"; default: Json;
  title: string; description?: string;
  group?: keyof C["settingsGroups"] | `${string}/${string}`;
  choices?: readonly string[] | "dynamic";              // "dynamic": implement() supplies them
  order?: number; was?: readonly string[];
}
type ProvideSpec =
  | { to: AnyToken; level?: Level; mime?: readonly string[]; extensions?: readonly string[];
      priority?: number; title?: string; cache?: true; needs?: readonly AnyToken[] };
interface PointSpec { of: TypeMarker<unknown>; title?: string }
interface AdapterOptions { level?: Level; mime?: readonly string[]; extensions?: readonly string[] }

/** What `contract()` returns: the same tree with every leaf a kernel token. */
type Contract<Id extends string, C> = {
  readonly id: Id;
  readonly title: string;
  readonly commands: { [K in keyof C["commands"]]: CommandToken<ArgsOf<…>, ResultOf<…>, ErrorsOf<…>> };
  readonly adapters: { [K in keyof C["adapters"]]: AdapterToken<Marked<C["adapters"][K]>> };
  readonly points:   { [K in keyof C["points"]]: PointToken<Marked<C["points"][K]["of"]>> };
  readonly changes:  { [K in keyof C["changes"]]: ChangeToken<Marked<C["changes"][K]>> };
  readonly views:    { [K in keyof C["views"]]: ViewTypeToken };   // { kind, type, object, title, icon, on }
  readonly settings: { [K in keyof C["settings"]]: SettingToken<ValueOf<C["settings"][K]>> };
  readonly workflows: { [K in Names<C>]: WorkflowToken };
  // …provides, settingsGroups, menus, client, server: kept as data
};
```

**Key rule.** A leaf's id is `<contract id>/<kebab(key)>`: `commands.greetLater` →
`org.statewalker.hello/greet-later`, `changes.greetingsChanged` → `…/greetings-changed`, view
`hello` → type `…/hello`, object `hello`. Setting `greeting` keeps the local key `greeting`
(settings are stored under `<id>/<key>`, U46). An explicit `id: "show"` overrides the derived local
key, for migration only. Command keys, view keys and point keys share one id space per fragment;
`contract()` refuses a clash (today `checkKeys` finds it at run time).

**Schemas.** `AnySchema` is a Standard JSON Schema value or plain JSON Schema. Valibot schemas are
only Standard *Schema*, so the docs' entry is `@statewalker/core.kernel/valibot`, which re-exports
`contract` with `toStandardJsonSchema` applied to every schema: authors stop writing `json(...)`
around each one (pain point 6). The build replaces `api.js` by plain JSON (S4), so neither the
library nor its converter reaches run time.

### The implementation

```ts
export function implement<C extends AnyContract, S = never>(
  contract: C,
  impl: Implementation<C, S>,
): Fragment;                                   // today's Fragment value: defineFragment output

export const serverOf: <S>() => ServerMarker<S>;   // phantom: types the server part, imports nothing

type Implementation<C, S> = {
  server?: ServerMarker<S>;                    // `import type server from "./server.js"`
  commands: { [K in keyof C["commands"]]: (ctx: CommandCtx<C, K>, args: ArgsOf<C["commands"][K]>)
                 => Promise<ResultOf<C["commands"][K]>> | ResultOf<C["commands"][K]> };
  adapters: { [K in keyof C["adapters"]]: (link: AdapterLink<S, C>, handle: HandleOf<LevelOf<C, K>>)
                 => AdapterOf<C["adapters"][K]> | undefined };
  provides: { [K in keyof C["provides"]]: (handle: HandleOf<…>, link: AdapterLink<S, C>)
                 => TargetType<C["provides"][K]> | undefined };
  views: { [K in keyof C["views"]]: ViewImpl<C> };   // fields, data, load, components, actions, watches
  settings?: { [K in DynamicChoiceKeys<C>]: (ws: Workspace) => Promise<Choice[]> };
  steps?: StepMethods;                          // U56
  answers?: Record<string, (args: unknown) => unknown>;  // system.agents' f.answer, now declared
  start?: (scope: StartScope<C, S>) => () => void;       // U57
} & ExactKeys;                                  // properties required only when the contract has entries

interface CommandCtx<C, K> extends Ctx {        // today's Ctx: get, t, runtime.run, workspace, caller, ask
  run<T extends AnyCommandToken>(token: T, args: ArgsOf<T>): Promise<ResultOf<T>>;
  fail<Code extends keyof ErrorsOf<C["commands"][K]>>(code: Code, data: ErrorsOf<…>[Code]): never;
  setting<T>(token: SettingToken<T>): Promise<T>;
  all<T>(point: PointToken<T>): Contributed<T>[];   // extension point providers, owner-checked
}
interface AdapterLink<S, C> {                   // the only way to the server part (U24, pain 10)
  server: Remote<S>;                            // acts as the caller
  instance(key: string): Remote<S>;             // keyed instance, as the caller (U58)
  asRuntime(): { server: Remote<S>; instance(key: string): Remote<S> };
  setting<T>(token: SettingToken<T>): Promise<T>;
  publish<T>(change: ChangeToken<T>, payload: T): void;
}

export function implementServer<C extends AnyContract, M extends ServerMethods>(
  contract: C,
  impl: {
    methods: M & ReservedMethods;               // alarm, fetch, export, import (U51)
    workflows: { [K in WorkflowKeys<C>]: WorkflowFn<any, M> };   // exhaustive against the contract
  },
): ServerPart<M>;

export function implementClient<C extends AnyContract>(
  contract: C,
  impl: {
    components: { [K in ClientComponents<C>]: ComponentType<any> };
    adapters?: Partial<{ [K in keyof C["adapters"]]: (link: ClientLink) => AdapterOf<…> }>;   // U28
    start?: (context: ClientContext) => void;   // U44
  },
): ClientModule;
```

`implement()` returns today's `Fragment` (the kernel's `defineFragment` output), `implementServer()`
today's `defineServer` output, so the app runtime, the FragmentCell and the supervisors are
unchanged. The kernel adds about 250 lines: the key derivation, the clash check and the mapping
from the implementation object to `contributes`.

## hello rewritten

### `api.ts` (80 lines, today 125)

```ts
// The hello fragment's contract: its commands (input, output, errors in Valibot, plain JSON Schema
// once built), its gateway adapter, its change, its view, its setting and its Workflow. Every key
// below is an id: `commands.greetLater` is `org.statewalker.hello/greet-later`. Evaluated by the
// build into api.json, which is the fragment's catalog entry.

import { contract, type } from "@statewalker/core.kernel/valibot";
import l10n from "@statewalker/system.l10n/api";
import { Views } from "@statewalker/core.kernel";
import * as v from "valibot";

/** The longest name greeted, in characters; the longest wait of a greeting later, in seconds. */
export const MAX_NAME = 100;
export const MAX_WAIT = 3600;

const Name = v.pipe(v.string(), v.regex(/\S/), v.maxLength(MAX_NAME),
  v.description(`Who to greet (1 to ${MAX_NAME} characters)`));
const Count = v.pipe(v.number(), v.integer(), v.minValue(0));
const Greeting = v.object({ message: v.string(), count: Count });
const Greetings = v.object({ count: Count, last: v.nullable(v.string()) });
const JobStatus = v.object({
  status: v.string(), output: v.optional(Greeting), error: v.optional(v.unknown()),
});
const JobId = v.pipe(v.string(), v.description("The job's id, as greet-later gave it"));

export type Greetings = v.InferOutput<typeof Greetings>;
export type GreetingJobStatus = v.InferOutput<typeof JobStatus>;

/** The greetings, for the commands, the view and other fragments; acts as its caller. */
export interface GreeterApi {
  greetings(): Promise<Greetings>;
  /** Counts a greeting of `name`; the new count. */
  greet(name: string): Promise<number>;
  /** Starts a greeting later as a job of the caller's; its id. */
  greetLater(title: string, params: { name: string; seconds: number; greeting: string }): Promise<string>;
  /** A greeting job's status; undefined for no such job. */
  greetingJob(job: string): Promise<GreetingJobStatus | undefined>;
}

const agents = ["agent", "mcp"] as const;

export default contract("org.statewalker.hello", {
  title: "Hello",
  requires: [l10n.adapters.l10n, Views],
  commands: {
    /** Greets `name` with the greeting setting and counts it. */
    greet: { title: "Greet", expose: agents, input: { name: Name }, output: Greeting },
    /** The count of greetings and the last name. */
    greetings: { title: "Greetings", access: "read", expose: agents, input: {}, output: Greetings },
    /** Greets `name` later, as a job of the caller's (Workflow greet-later). */
    greetLater: {
      title: "Greet later", expose: agents,
      input: {
        name: Name,
        seconds: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_WAIT),
          v.description(`How long to wait first (1 to ${MAX_WAIT} seconds)`)),
      },
      output: { job: JobId },
    },
    /** A greeting job's status, and its greeting once complete. */
    greetingJob: {
      title: "Greeting job", access: "read", expose: agents,
      input: { job: JobId }, output: JobStatus,
      errors: { "not-found": v.pipe(v.object({ job: v.string() }), v.description('No greeting job "{job}"')) },
    },
    /** Opens the Hello view. */
    show: {
      title: "Hello", access: "read", output: { surfaceId: v.string() },
      menu: { menu: "view", group: "5", icon: "info" },
    },
  },
  adapters: { greeter: type<GreeterApi>() },
  changes: { greetingsChanged: type<Greetings>() },
  views: { hello: { title: "Hello", icon: "info", on: ["greetingsChanged"] } },
  settingsGroups: { hello: { title: "Hello", order: 30 } },
  settings: {
    greeting: { type: "string", default: "Hello", group: "hello",
      title: "Greeting", description: "The word a greeting starts with" },
  },
  server: { workflows: ["greetLater"] },
});
```

### `index.ts` (79 lines, today 147)

```ts
// The hello fragment's runtime half: its adapter (the server part, as the caller), one handler per
// command and its view. Everything the catalog needs is in api.ts; this module is loaded only when
// a command, an adapter or the view is first used.

import { implement, serverOf, Views } from "@statewalker/core.kernel";
import { act, bind, column, field, row, text } from "@statewalker/core.kernel/a2ui";
import hello from "./api.js";
import type server from "./server.js";

/** How long the view's Greet later waits, in seconds. */
const LATER = 10;
const { greeter } = hello.adapters;

export default implement(hello, {
  server: serverOf<typeof server>(),
  // the server part's methods are the interface: the adapter is the server part, as the caller
  adapters: { greeter: ({ server }) => server },
  commands: {
    async greet(ctx, { name }) {
      const who = name.trim();
      const count = await ctx.get(greeter).greet(who);
      return { message: `${await ctx.setting(hello.settings.greeting)}, ${who}!`, count };
    },
    greetings: (ctx) => ctx.get(greeter).greetings(),
    async greetLater(ctx, { name, seconds }) {
      const who = name.trim();
      const greeting = await ctx.setting(hello.settings.greeting);
      const title = await ctx.t("job.title", "Greet {name}", { name: who });
      return { job: await ctx.get(greeter).greetLater(title, { name: who, seconds, greeting }) };
    },
    greetingJob: async (ctx, { job }) =>
      (await ctx.get(greeter).greetingJob(job)) ?? ctx.fail("not-found", { job }),
    show: async (ctx) => ({ surfaceId: await ctx.get(Views).open(hello.views.hello) }),
  },
  views: {
    // one object per runtime: a name typed in its field and Greet run the greet command; it
    // reloads when the greetings change (the contract's `on`), whoever greets
    hello: {
      fields: ["name"],
      data: ["labels", "message", "count"],
      async load(object, ctx) {
        const { count } = await ctx.get(greeter).greetings();
        object.data.labels = {
          name: await ctx.t("view.name", "Your name"),
          greet: await ctx.t("view.greet", "Greet"),
          later: await ctx.t("view.later", "Greet later"),
        };
        object.data.count = await ctx.t("view.count", "Greetings so far: {count}", { count });
        object.data.message ??= "";
        object.fields.name ??= "";
      },
      components: () => [
        column("root", ["title", "form", "message", "count"]),
        text("title", bind("/title"), "h4"),
        row("form", ["name", "greet", "later"]),
        field("name", bind("/labels/name"), bind("/name")),
        ...act("greet", bind("/labels/greet"), "greet", {}, "primary"),
        ...act("later", bind("/labels/later"), "greetLater"),
        text("message", bind("/message")),
        text("count", bind("/count"), "caption"),
      ],
      actions: {
        /** Greets the name in the field; a refused name shows why. */
        async greet({ object, ctx }) {
          const name = String(object.fields.name);
          object.data.message = await ctx.run(hello.commands.greet, { name })
            .then((r) => r.message, (e: Error) => e.message);
        },
        /** Greets the name in 10 seconds, as the member's job; a refused name shows why. */
        async greetLater({ object, ctx }) {
          const name = String(object.fields.name).trim();
          object.data.message = await ctx.run(hello.commands.greetLater, { name, seconds: LATER })
            .then(() => ctx.t("view.later.started", "Greeting {name} in {seconds} seconds: see Jobs",
              { name, seconds: LATER }), (e: Error) => e.message);
        },
      },
    },
  },
});
```

### `server.ts` (46 lines, today 65)

```ts
// The hello fragment's server part (its Durable Object): the count and the last name, and its
// Workflow greet-later. It announces each greeting as the contract's change greetingsChanged.

import { implementServer, workflow } from "@statewalker/core.kernel";
import hello, { type GreetingJobStatus } from "./api.js";

export interface GreetLaterParams { name: string; seconds: number; greeting: string }

export default implementServer(hello, {
  methods: {
    greetings: ({ kv }) => ({ count: kv.get<number>("count") ?? 0, last: kv.get<string>("last") ?? null }),
    greet: ({ kv, emit }, name: string) => {
      const count = (kv.get<number>("count") ?? 0) + 1;
      kv.put("count", count);
      kv.put("last", name);
      emit(hello.changes.greetingsChanged, { count, last: name });
      return count;
    },
    /** Starts a greeting later as a job of the caller's: its id. */
    greetLater: async ({ jobs }, title: string, params: GreetLaterParams) => {
      if (!jobs) throw new Error("This host runs no Workflows");
      return jobs.start(hello.workflows.greetLater, { title, params });
    },
    /** A greeting job's status; undefined for no such job. */
    greetingJob: async ({ workflows }, job: string): Promise<GreetingJobStatus | undefined> => {
      const instance = await workflows?.get(hello.workflows.greetLater, job).catch(() => undefined);
      if (!instance) return undefined;
      const { status, output, error } = await instance.status();
      return { status, ...(output != null ? { output: output as GreetingJobStatus["output"] } : {}),
        ...(error ? { error } : {}) };
    },
  },
  workflows: {
    // sleeps, then greets once in a step: a restart while it sleeps greets once
    greetLater: workflow<GreetLaterParams>(async ({ payload: { name, seconds, greeting }, step, server, job }) => {
      await step.sleep("wait", seconds * 1000);
      const count = await step.do("greet", async () => {
        await job?.log(`Greeting ${name}`);
        const n = await server.greet(name);
        await job?.progress({ done: 1, total: 1 });
        return n;
      });
      return { message: `${greeting}, ${name}!`, count };
    }),
  },
});
```

### `client.ts`: gone (0 lines, today 13)

The view's title and icon are in the contract (U37, U43); the hub sends them with the surface.

**Totals.** 205 lines against 350 (−41 %), with comparable comments. What actually shrank: 8
`${ID}/…` literals and the `ID` constant; 13 token exports and their 11-name import list; the
`json(...)` wrappers and `v.strictObject` around inputs; the four forwarding lines of the adapter
and its two type arguments; `settingsGroup`/`setting` calls with repeated group ids;
`fail(GreetingJob, …)` → `ctx.fail(…)`; `client.ts`. What did **not** shrink: the view (A2UI is the
same), the schemas, the server methods. Honest note: `({ server }) => server` and the deleted
`client.ts` are possible under today's API too (ADR point 5); about 40 of the 145 saved lines are
the approach's own.

## notes and fsm-process, key parts

**An extension point and its contributors** (notes' `NoteActions`, U31; builder points alike):

```ts
// notes/src/api.ts
export default contract("org.statewalker.notes", {
  // …commands list, add, newNote, remove, show (3 menu items, each with its own title)
  commands: {
    show: { title: "Notes", access: "read", output: { surfaceId: v.string() }, menu: [
      { menu: "view", group: "5", icon: "notebook" },
      { menu: workbench.menus.statusbar, title: "Notes", align: "end" },
      { menu: workbench.menus.activitybar, icon: "notebook" },
    ] },
  },
  adapters: { notes: type<NotesApi>() },
  /** Any fragment contributes actions; the notes view shows a button for each. */
  points: { action: { of: type<NoteAction>(), title: "Note actions" } },   // id org.statewalker.notes/action
  views: { notes: { title: "Notes", icon: "notebook" } },
});

// tally/src/api.ts — a contributor names the point; the catalog knows it before loading tally
provides: { countNotes: { to: notes.points.action, title: "Count notes" } },

// tally/src/index.ts
implement(tally, { provides: { countNotes: () => ({ run: async (list) => ({ message: `${list.length} notes` }) }) } });

// notes/src/index.ts — the owner reads its point; source checking is the kernel's (pain 9)
const buttons = ctx.all(notes.points.action);   // [{ source, key, title, value }]
```

**Provide on handles** (system.files, U29–U30, U33–U35):

```ts
// system.files/src/api.ts
adapters: {
  projectFiles: type<ProjectFilesApi>({ level: "mount" }),
  fileContent: type<FileContentApi>({ level: "resource" }),
},
resourceViews: { text: type<TextRendition>(), html: type<HtmlRendition>(), editor: type<EditorRendition>() },
provides: {
  textEditor: { to: "editor", level: "resource", mime: ["text/*"], priority: -10, title: "Text Editor" },
},
// markdown/src/api.ts
provides: {
  editor: { to: files.resourceViews.editor, level: "resource", mime: ["text/markdown"],
            extensions: [".md", ".markdown"], title: "Markdown", needs: [files.resourceViews.text] },
},
// markdown/src/index.ts
provides: { editor: (resource) => ({ open: async (params, view) => { /* … */ } }) },
```

**Keyed instances** (fsm-process, U58–U59). The contract only says the fragment has them, so the
supervisor keeps a key registry and the purge walks it:

```ts
// api.ts
server: { instances: "keyed", bindings: { /* none */ } },
// server.ts — instances are typed by the methods implementServer sees: no casts
export default implementServer(fsm, {
  methods: {
    async startRun({ kv, instances }, def: string) {
      const run = nextRunId(kv);
      placeRun(kv, run);
      await instances.get(run).initRun(def);       // Remote<typeof methods>, typed
      return run;
    },
    initRun: ({ storage }, def: string) => openEngine(storage).start(def),
    runs: ({ instances, kv }) => Promise.all(placedRuns(kv).map((r) => instances.get(r).info())),
    restartRun: async ({ instances }, run: string, req: RestartRequest) => instances.main.copyRun(run, req),
    alarm: (ctx) => openEngine(ctx.storage).tick(),   // one alarm per instance
    // …
  },
  workflows: {},
});
// index.ts — the gateway reaches a run's instance as the caller
adapters: { runs: ({ server, instance }) => ({
  list: () => server.runs(),
  step: (run, event) => instance(run).step(event),
}) },
```

What `implementServer` cannot type: `ctx.instances.get(key)` answers the *same* methods for every
key (one code per fragment, U58). A fragment whose keyed instances use a disjoint subset (fsm's run
instances never answer `runs`) still gets one `Remote<M>`; splitting it would need a second
contract section (`server: { instances: { run: type<RunMethods>() } }`), left open.

## Loading

**Archive modules** (each half built alone, U63):

| Module | Built from | Imports | Size for hello |
|---|---|---|---|
| `api.json` | evaluating `api.ts` at build time, `JSON.stringify(default)` plus every named JSON-able export | — | ≈ 4 KB |
| `api.js` | `export default <api.json>` and `export const MAX_NAME = 100, …` | none | ≈ 4 KB |
| `api.d.ts` | the contract's *resolved* type (tokens with plain arg/result types) | kernel types | — |
| `runtime.js` | `index.ts`; `./api.js` is a bare import kept external | kernel, a2ui, `./api.js` | |
| `server.js` | `server.ts`; `import type` from it in `index.ts` is erased, so no value edge between halves | kernel, `./api.js` | |
| `client.js` | `client.tsx` (only fragments with components) | kernel/client, React kit, `./api.js` | |

`implement()`'s `server: serverOf<typeof server>()` is the reason the runtime half no longer
imports the server module (pain point 7): the server's types arrive through `import type`, which the
bundler erases.

**The catalog entry** is `api.json` plus `{ version }` (from `package.json` alone, U2), the halves'
hashes and the sidecars. It holds everything of U65: commands with schemas, exposures and menu
items; adapters with levels and MIME; points and provides; views' titles and icons; settings and
groups; requires; Workflows; keyed or not; bindings; assets; client components. `runtime-cell.ts`'s
`tools()` and `openapi()`, the docs generator (U71) and the consent screen (U66) read it without
importing any module — `contributionsOf` and its Proxy link go away.

**Lazy loading.** Because every adapter, point contribution, command and view type is listed in
data, the runtime builds **stand-ins** from the catalog at each wake (U27): a command's stand-in
loads `runtime.js` on its first run; an adapter's stand-in on its first method call; a view type
when its object is loaded; a menu item renders from data. `requires` resolves against `adapters`,
`points` and `provides` of the catalog, so a missing provider is found before any code loads. The
server part loads in the FragmentDO on its first RPC, as today. The one leak: a provider that
*declines* a handle (`create` returns `undefined`) can only be known by running it; MIME and
extensions in the contract filter most cases, the rest load `runtime.js` to ask.

**Build time.** The build runs `api.ts` (with Valibot and the converter) in Node, checks
`contractProblems` (U72: titles, descriptions on every input property and error, no refinements),
then writes the three `api.*` files. In tests and `pnpm dev` without the build, `api.ts` runs as
source, with Valibot loaded (S1, as today).

## Use-case coverage

C = covered, D = covered differently, L = lost, N = needs extra work.

| U | | Note | U | | Note |
|---|---|---|---|---|---|
| U1 | C | `contract(id, …)`, `hello.id` | U38 | C | `on` by local key; `watches` in `implement` |
| U2 | C | version only from `package.json` (no field) | U39 | C | unchanged split |
| U3 | C | unchanged | U40 | C | unchanged builders |
| U4 | C | `title`, `assets`, `rules` in the contract | U41 | D | `Views.open(hello.views.hello)`; per-member ids still passed |
| U5 | C | `requires` of tokens of other contracts | U42 | D | `implementClient(contract, { components })`, exhaustive |
| U6 | C | evaluable; now also the manifest | U43 | D | zone/width/group in `views.x`; dynamic titles still client |
| U7 | D | `commands.<key>`, no `commandToken` | U44 | C | `client.entries`, `implementClient.start` |
| U8 | D | `json()` applied once by the entry module | U45 | C | client only for components, client adapters, page work |
| U9 | C | `errors` per command | U46 | D | `ctx.setting(hello.settings.greeting)`, typed by `default` |
| U10 | D | `type<T>()` | U47 | D | data in the contract; `choices: "dynamic"` + function in `implement` |
| U11 | D | `changes.<key>: type<T>()` | U48 | C | `settingsGroups`; foreign group by full id |
| U12 | D | `views`, `resourceViews`; constants gone | U49 | C | `ctx.t(key, english)` unchanged; derived keys from contract keys |
| U13 | C | named exports beside the default | U50 | C | sidecars unchanged (`defineSidecar({ of: hello })`) |
| U14 | C | consumers import `api` only | U51 | C | `implementServer` methods; reserved names typed |
| U15 | C | menu data on the command, handler in `implement` | U52 | C | unchanged context |
| U16 | C | every field is data | U53 | C | unchanged context |
| U17 | C | `menus: [{ command, … }]`; menu ids are tokens or strings | U54 | D | `emit(change, payload)`; plain `f.on` events: N (no contract entry yet) |
| U18 | C | `access` | U55 | D | names in contract, functions in `implementServer`; class form dropped |
| U19 | C | `expose`, `http`; `task` still absent | U56 | C | `steps` in `implement`, unchecked |
| U20 | C | `CommandCtx` ⊇ today's `Ctx` | U57 | C | `start` |
| U21 | D | `ctx.fail(code, data)` bound to the command | U58 | C | `server.instances: "keyed"`, typed `instances` |
| U22 | C | runtime checks unchanged | U59 | C | see fsm sketch |
| U23 | C | handler code unchanged | U60 | C | `server.bindings.loader` |
| U24 | D | `adapters.<key>: (link) => impl`; one link type | U61 | D | `bindings.objects` data, `answers` declared in `implement` |
| U25 | C | adapters in process, types only | U62 | C | bindings and Workflows readable from data |
| U26 | C | kernel's per-caller adapters unchanged | U63 | C | `import type` from server; halves alone |
| U27 | C | stand-ins straight from the catalog (better than today) | U64 | C | `contract`/`implement` ≈ 250 lines in the shared kernel |
| U28 | C | `implementClient.adapters` | U65 | C | the contract *is* the catalog entry |
| U29 | C | `type<T>({ level })`, `provides.level` | U66 | C | catalog lists missing providers before install |
| U30 | C | `mime`, `extensions`, `priority`, `title` as data | U67 | C | activation per entry kind, from data |
| U31 | D | `points` + `provides.to` + `ctx.all`; owner check in kernel | U68 | N | data migrations unspecified, as today; `was` kept |
| U32 | D | `registerFilesBackend` becomes a point of system.files (`provides: { s3: { to: files.points.backend } }`) | U69 | C | lifecycle unchanged; `ExtensionUnavailable` from stand-ins |
| U33 | C | `provides.to` a view token, `cache` | U70 | C | sidecars and apps unchanged |
| U34 | C | `needs` as data | U71 | C | docs from `api.json` alone |
| U35 | C | priority per provider | U72 | C | `contractProblems(api)` over the whole contract |
| U36 | D | split: `views.x` (catalog) + `implement.views.x` (code) | U73 | C | `testApplication([l10n, workbench, hello])` unchanged |
| U37 | C | title and icon in the contract | U74 | C | caller rules unchanged; `asRuntime()` on the link |

Nothing is lost. Two needs: plain server events (`f.on`, 9 fragments) have no contract entry — they
should become `changes` (typed) or stay an untyped escape hatch; data migrations stay open as in
every alternative.

## Feasibility check

**Inference of one large nested object.** `contract<const Id, const C extends ContractSpec<C>>`
uses an F-bounded `const` type parameter so `expose: ["agent", "mcp"]` stays a tuple and `on:
["greetingsChanged"]` is checked against `keyof C["changes"]`. TypeScript (5.0+) infers this from a
single object literal; tRPC, oRPC and ts-rest rely on the same machinery. Two known limits:
(1) when one leaf is wrong, the error is reported on the whole `contract(...)` argument with a
long "is not assignable" chain, not on the leaf — ts-rest users report this; mitigation: per-entry
helpers that check locally (`command({...})`, `setting({...})`) inside the object, at the cost of
a few words per entry; (2) self-reference: a view's `on` can name only own changes by string key;
other fragments' changes go by token (`onForeign`), and a command cannot reference its own sibling
token (not needed so far).

**Type-check cost.** Each command's `ArgsOf`/`ResultOf` is a Valibot `InferOutput` through a
mapped type. system.files (35 commands, 421-line `api.ts`) would produce a contract type of a few
hundred nodes; tRPC routers of 200+ procedures type-check acceptably in one file, and the cost is
the same work today's 35 separate `commandToken` calls do. Not a blocker, but measure it on
system.files before deciding.

**Declaration emit — the real risk.** `export default contract(...)` emits its inferred type into
`api.d.ts`. If the mapped type keeps references to Valibot schema types (`StrictObjectSchema<…>`),
`api.d.ts` needs Valibot (breaking S4/U14) and may hit TS7056 ("inferred type exceeds the maximum
length the compiler will serialize") on big contracts. The return type must therefore *resolve*
every leaf to plain types (`CommandToken<{ name: string }, { message: string; count: number }, {}>`)
through an identity mapped type (`Simplify<…>`) at each level, which TypeScript expands when
printing. Under `isolatedDeclarations` the export needs an explicit annotation, which defeats the
point; the build would have to emit `api.d.ts` from the evaluated JSON Schemas instead
(json-schema-to-ts style), which is exactly S4's step. Both routes exist; neither is tried.

**Exhaustiveness of `implement()`.** `{ [K in keyof C["commands"]]: Handler<…> }` makes a missing
handler an error ("Property 'greetingJob' is missing") and contextual typing gives every handler
its `args` and `ctx.fail` codes without annotations — this is ts-rest's strongest feature and works
well. Sections are required only when the contract has entries (conditional `{}`). Extra keys are
caught by excess-property checks only on fresh object literals; spreading handlers from another
module (`commands: { ...fileCommands }`) loses the extra-key check but keeps the missing-key check.

**`implementServer` workflow typing.** The workflow's `server` parameter should be `Remote<M>`
where `M` is inferred from the sibling `methods` property. TypeScript 4.7+ infers left to right
within one object literal, but `methods`' functions are themselves context-sensitive (their `ctx`
parameter comes from the constraint), which may defer them and leave `M` unresolved; the safe
fallback is today's `const methods = {…} satisfies ServerMethods` before the call. The sketch above
assumes the optimistic form.

**Cross-fragment typing.** Consumers `import files from "@statewalker/system.files/api"` and get
fully typed tokens. Default exports are named by each importer, so docs must fix a convention
(`import notes from …/api`). Two fragments importing each other's contracts form a cycle only at
type level if one uses `import type`; with values (`requires`, `provides.to`) the cycle is a
runtime import cycle between two `api.js` files of plain data, which ES modules evaluate fine only
if neither reads the other at top level — `provides: { to: notes.points.action }` does read it.
Mutual contribution between two fragments therefore needs the string form (`to:
"org.statewalker.notes/action"`, untyped). Rare today, real.

**Cloneability.** Every leaf is a plain object (`{ kind, id, title, input, … }`); `type<T>()` is
`{}` refined to `{ kind: "adapter", id }` by `contract()`. After the build the whole tree is JSON.
Before the build (tests, dev), schemas carry Standard JSON Schema functions; `contract()` already
converts them to JSON Schema, so the tree is cloneable in both modes.

**Run-time cost.** `contract()` is one walk over a few dozen keys at module evaluation, in the
build; at run time `api.js` is a literal. `implement()` maps the implementation into today's
contributions once per assembly. Both are negligible; the kernel's shared module grows by a few KB,
inside U64's budget.

**Valibot / JSON Schema.** Inputs as property maps (`input: { name: Name }`) mean `strictObject`;
a full schema is passed as is (detected by `~standard`). Refinements still fail the build. zod 4
gets its own entry module (`core.kernel/zod`) the same way.

## Pros

- **Every name once.** No `ID`, no `${ID}/…`, no token exports, no import lists of tokens;
  `checkKeys` becomes a type error or a `contract()` refusal.
- **The catalog is free.** The manifest of #963, the docs table, agent tool lists, OpenAPI and the
  consent screen all read one JSON file; `contributes(f)` and its fake-link docs run disappear.
- **Lazy stand-ins fall out** of the data (U27, U67), which the loading ADR needs and today's
  `contributes` function cannot give.
- **Exhaustiveness by types**: a declared command without a handler, or a declared Workflow
  without a function, does not compile; a handler gets its types with no annotations.
- **Mechanical migration**: leaves are today's tokens, `implement()` produces today's `Fragment`;
  runtime, cells and supervisors unchanged; old and new fragments coexist and call each other.
- **One link type** for the server part (`server`, `instance`, `asRuntime`), closing pain point 10.
- **Halves separate cleanly** (`import type` for the server's types).

## Cons

- **api.ts becomes the manifest.** Menu groups, keys, icons and setting titles are now in the
  public contract: moving a menu item is a change to `api.json`, and consumers' `api.d.ts` changes
  with UI tweaks. The split "public contract vs implementation" of the ADR becomes "data vs code".
- **Renaming a property is a breaking change** of a public id: agent tool names, MCP tools, HTTP
  routes, stored settings (`<id>/<key>`), extension-point ids. Today the string makes that visible;
  here a refactor-rename in the editor silently changes ids. Needs a contract-diff check in CI
  against the published `api.json`.
- **Hidden kebab rule.** `greetLater` → `greet-later` must be learned; `id:` overrides for old ids
  add a second way.
- **Declarations split across two places** for views (title/icon/on in the contract, the rest in
  `implement`) and for settings with dynamic choices.
- **Long single expressions.** system.files' contract would be a 400-line object literal; errors
  surface at the call, not the leaf, unless per-entry helpers are used.
- **Mutual references between two fragments' contracts** need string ids.
- **`ctx.get(hello.adapters.greeter)`** is wordier than `ctx.get(Greeter)`; authors destructure.

## Risks and open questions

1. `api.d.ts` emit (Valibot references, TS7056, `isolatedDeclarations`): prove on system.files and
   git before choosing; fallback is S4's JSON-Schema-to-types step.
2. Workflow `server` typing inside `implementServer` (intra-literal inference): may need the
   `satisfies` fallback.
3. Contract stability: should UI data (menus, icons, setting titles) live in a second, non-public
   section (`api.ts` exporting `contract` + `manifest`)? That would split the catalog again but keep
   the typed surface stable. Worth trying in the prototype.
4. Keyed instances with different method sets per kind (fsm's directory vs runs).
5. Plain server events (`f.on`): fold into `changes` or keep an untyped escape.
6. Extension point schemas: points carry only TypeScript types; a point read across a trust
   boundary (third-party runtime halves, loading ADR point 3) would need a JSON Schema too.
7. Providers that decline a handle force loading code; acceptable, but stand-ins must handle it.

## Verdict

Feasible with today's TypeScript and today's runtime: the contract is a different spelling of the
same tokens plus the manifest, and `implement()` a typed spelling of `defineFragment`. Its unique
value is that **the catalog becomes the source**, which the dynamic-loading work needs anyway; its
size gain over a fully migrated current API is moderate (~10 % of hello beyond what ADR points 2
and 5 already give). Prototype it on hello and system.files, measuring `api.d.ts` emit first.

| Criterion | Score (1–10) | Why |
|---|---|---|
| Simplicity | 8 | one value, one implement object; −41 % on hello; long literals and the kebab rule cost a point or two |
| Feature coverage | 8 | all 74 covered or covered differently; two "needs" (plain events, migrations) |
| Dynamic loading / catalog fit | 9 | the contract is the catalog; stand-ins from data; halves separate |
| Migration cost (10 = cheapest) | 7 | mechanical per fragment, old and new coexist; risk concentrated in d.ts emit |
