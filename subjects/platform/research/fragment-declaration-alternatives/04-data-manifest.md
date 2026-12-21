# Alternative 4: a declarative data manifest, code loaded lazily by name

**Status**: research, 2026-12-21. One of five alternatives for declaring platform fragments (this
folder, use cases in [00-use-cases.md](00-use-cases.md), "U<n>" below). No code was run; every
claim about the current API is from `statewalker-platform` `main` and the ADRs named.

## Summary

Everything a host must know before it loads code goes into one data file, `fragment.yaml`
(shipped as canonical `fragment.json`): commands with JSON Schema, menus, keys, views as A2UI data,
settings, texts, changes, provides, extension points, server methods and Workflows, bindings,
client surfaces. Code modules export plain functions that the manifest names (`server: greet`,
`load: runtime#notesList`); the host activates them lazily. A build step generates the typed
`api.ts`/`api.d.ts` for consumers and a check file that makes tsc prove every named function exists
with the right signature. Hello goes from 350 lines in four files to 178 in two, with no
runtime half and no client half. It is the best fit for a dynamic catalog of the five ideas, and the
most expensive to migrate to.

## The idea

VS Code's `package.json` `contributes` and Eclipse's `plugin.xml` made the extension inspectable
without running it, and activation lazy (research/plugin-platforms-compared.md). The platform
already needs that file: U65 (catalog), U62 (only declared bindings reach the facet), U67 (lazy
activation) and the open manifest question #963 ("generated from `defineFragment` and `api.ts` by
the build, never hand-written"). Today the data is buried in `contributes(f)`, a function, so
`scripts/module-docs.ts` runs it against a Proxy link to read it (pain point 8).

This alternative **inverts #963**: the manifest is the source, and code is what is generated
*against*. Four rules keep it small:

1. **Local names only.** Keys are written `greet`, not `` `${ID}/greet` ``; the host qualifies them
   (`org.statewalker.hello/greet`). Another fragment's key is written in full. Pain point 2 and
   `checkKeys` disappear: a key under another id cannot be written.
2. **Derive what can be derived.** The version comes from `package.json` (U2); `requires` for
   `Views`/`L10n`/`Workbench` follows from declaring views, texts, dialogs; activation events follow
   from the contributions (VS Code 1.74 does the same); a view with `show:` gets its Show command.
3. **A command may be served by the server part directly** (`server: <method>`). The host builds
   the forwarding gateway (today's hand-written adapter, pain point 5), validates input and output
   in the runtime as now (U22), and passes the settings the command `uses` and the fragment's
   translator into the server context. Runtime-half code is needed only for what must run beside
   other fragments' in-process adapters (non-cloneable values, U25), dialogs, and `provide`
   factories.
4. **Views are data first.** A view's components, bindings, texts and actions (a command run with
   arguments from fields, its result or error written to a data path) are data; a `load` or
   `action` function is named only when the data form cannot say it.

Deliberately **not** in data: arbitrary expressions, conditionals, loops or sorting. When a view
needs them it names a function. That is the line between "manifest" and "a programming language in
YAML" (the classic failure of XML plug-in descriptors and of Backstage's early config-driven UIs).

## Declarations

### Manifest schema (sketch, JSON Schema 2020-12, versioned `$schema`)

```yaml
id: <reverse-domain id>                # U1; version injected from package.json (U2)
title: <English>                       # translated as `title`
requires: [<token id>…]                # only what code reaches beyond what declarations imply (U5)
assets: [frame.html]                   # U4
rules: [...]                           # U4, default path rules
constants: { MAX_NAME: 100 }           # U13; `{$const: MAX_NAME}` in schemas, `${MAX_NAME}` in text
schemas: { <Name>: <JSON Schema> }     # shared, `{$ref: "#/schemas/<Name>"}`
texts: { <key>: <English> }            # extra texts not inline elsewhere (U49)
settings: { <key>: { default, type, title, description, group, choices, was, order } }   # U46–47
settingsGroups: { <id>: { title, order, view } }                                          # U48
changes: { <name>: { schema?, type? } }                     # U11; `type: ./types.ts#Greetings`
commands:
  <name>:
    title, access, expose, http, task                       # U7, U18, U19
    input: <JSON Schema | property map>                     # property map = strict object, all required
    output: <JSON Schema>
    errors: { <code>: <JSON Schema with description> }     # U9
    server: <method>          # served by the server part (rule 3) …
    run: <module>#<export>    # … or by a runtime-half function
    uses: [<setting key>]     # settings resolved for the call and passed along
    menu: <item | item[]>     # { menu, group, when, align, key, args, icon, page, destructive, title }
menus: [{ command: <full id>, …item }]                      # U17, items for others' commands
adapters:                                                   # U10, U24
  <name>: { type: ./types.ts#GreeterApi, forward: [<method>…] | create: runtime#<export> }
provides:                                                   # U29–U35
  - { token, level, mime, extensions, priority, title, view, needs, cache, create: runtime#<export> }
extensionPoints:                                            # U31 (owner side)
  <name>: { schema: <data schema>, code: <adapter type ref> }
contributes:                                                # U31–U32 (contributor side)
  <point full id>: [{ …data matching the point's schema, create?: runtime#<export> }]
views:                                                      # U36–U41
  <type>:
    title, icon, on: [<change>], watches: runtime#<export>
    show: <menu item>         # generates the Show command (U41)
    instance: per-runtime | per-member                      # notes / fsm-process
    fields: { <name>: <initial> }
    data: { <name>: <value | {run: <command>, args, then}> }  # or load: runtime#<export>
    components: [ <A2UI component as data> | {id, component: <client component>} ]
    actions: { <name>: { run, args, set, onError } | runtime#<export> }
server:                                                     # U51–U59
  module: server.js           # default
  methods: [<internal method>…]   # callable by its own Workflows/instances, not commands
  reserved: [alarm, fetch, export, import]
  workflows: { <name>: <export> }
  instances: keyed            # U58
  bindings: { loader: true }  # U60–U62; `objects` only for host-release fragments
runtime: { module: runtime.js, start: <export>, steps: { <name>: <export> } }   # U56–U57
client:                                                     # U42–U45
  module: client.js
  components: [<name>…]
  surfaces: { <view type>: { title, shortTitle, icon, zone, width, group, home } }
  entries: [...]
activation: [<extra event>…]  # rarely; derived otherwise
```

### Code module interfaces (sketch)

The build writes `src/fragment.gen.ts` from the manifest: the tokens (for this fragment and for
consumers, re-emitted as `api.ts`/`api.d.ts`, U6, U14), the input/output types computed from the
JSON Schema (`json-schema-to-ts`'s `FromSchema` at type level, nothing at run time), and one
signature per named function:

```ts
// generated: do not edit
export namespace Server {
  export type Command<N extends CommandName> =
    (ctx: ServerCommandContext<N>, input: Input<N>) => Output<N> | Promise<Output<N>>;
  export type Workflow<N extends WorkflowName> = (run: WorkflowRun<Payload<N>, Methods>) => Promise<unknown>;
}
export namespace Runtime {
  export type Command<N extends CommandName> = (ctx: Ctx, input: Input<N>) => Promise<Output<N>>;
  export type Load<V extends ViewName> = (object: ViewObject<V>, ctx: Ctx) => Promise<void>;
  export type Provide<T> = (handle: Handle) => T | undefined;
}
// ServerCommandContext<N> = ServerContext & { settings: Pick<Settings, Uses<N>>;
//   t: Translator; fail<C extends ErrorCode<N>>(code: C, data: ErrorData<N, C>): never;
//   emit<K extends ChangeName>(change: K, payload: Change<K>): void }
```

and `src/fragment.check.ts`, compiled by `tsc --noEmit` and never shipped:

```ts
import * as server from "./server.js";
server.greet satisfies Server.Command<"greet">;          // one line per named function
server.greetLaterFlow satisfies Server.Workflow<"greet-later">;
```

A renamed or retyped function fails the build, which is what keeps data and code in step.

## Hello rewritten

`fragment.yaml` (125 lines):

```yaml
# yaml-language-server: $schema=https://statewalker.org/schemas/fragment/1.json
id: org.statewalker.hello
title: Hello
constants: { MAX_NAME: 100, MAX_WAIT: 3600 }

schemas:
  Name:
    type: string
    pattern: '\S'
    maxLength: { $const: MAX_NAME }
    description: Who to greet (1 to ${MAX_NAME} characters)
  Count: { type: integer, minimum: 0 }
  Greeting:
    type: object
    required: [message, count]
    properties: { message: { type: string }, count: { $ref: "#/schemas/Count" } }
  Greetings:
    type: object
    required: [count, last]
    properties: { count: { $ref: "#/schemas/Count" }, last: { type: [string, "null"] } }
  JobStatus:
    type: object
    required: [status]
    properties:
      status: { type: string }
      output: { $ref: "#/schemas/Greeting" }
      error: {}

settings:
  greeting:
    default: Hello
    type: string
    group: hello
    title: Greeting
    description: The word a greeting starts with
settingsGroups:
  hello: { title: Hello, order: 30 }

changes:
  greetings-changed: { schema: { $ref: "#/schemas/Greetings" } }

commands:
  greet:
    title: Greet
    expose: [agent, mcp]
    input: { name: { $ref: "#/schemas/Name" } }
    output: { $ref: "#/schemas/Greeting" }
    server: greet
    uses: [greeting]
  greetings:
    title: Greetings
    access: read
    expose: [agent, mcp]
    input: {}
    output: { $ref: "#/schemas/Greetings" }
    server: greetings
  greet-later:
    title: Greet later
    expose: [agent, mcp]
    input:
      name: { $ref: "#/schemas/Name" }
      seconds:
        type: integer
        minimum: 1
        maximum: { $const: MAX_WAIT }
        description: How long to wait first (1 to ${MAX_WAIT} seconds)
    output:
      type: object
      required: [job]
      properties: { job: { type: string, description: "The job's id" } }
    server: greetLater
    uses: [greeting]
  greeting-job:
    title: Greeting job
    access: read
    expose: [agent, mcp]
    input: { job: { type: string, description: "The job's id, as greet-later gave it" } }
    output: { $ref: "#/schemas/JobStatus" }
    errors:
      not-found:
        type: object
        required: [job]
        properties: { job: { type: string } }
        description: No greeting job "{job}"
    server: greetingJob

views:
  hello:
    title: Hello
    icon: info
    show: { menu: view, group: "5" }
    on: [greetings-changed]
    fields: { name: "" }
    data:
      message: ""
      count: { run: greetings, then: { $t: view.count, en: "Greetings so far: {count}", count: /count } }
    components:
      - { id: root, column: [title, form, message, count] }
      - { id: title, text: /title, variant: h4 }
      - { id: form, row: [name, greet, later] }
      - { id: name, field: /name, label: { $t: view.name, en: Your name } }
      - { id: greet, button: greet, label: { $t: view.greet, en: Greet }, variant: primary }
      - { id: later, button: later, label: { $t: view.later, en: Greet later } }
      - { id: message, text: /message }
      - { id: count, text: /count, variant: caption }
    actions:
      greet:
        run: greet
        args: { name: { $field: name } }
        set: { message: /message }
        onError: { message: $message }
      later:
        run: greet-later
        args: { name: { $field: name }, seconds: 10 }
        set:
          message:
            $t: view.later.started
            en: "Greeting {name} in {seconds} seconds: see Jobs"
            name: { $field: name }
            seconds: 10
        onError: { message: $message }

server:
  methods: [count]
  workflows: { greet-later: greetLaterFlow }
```

`src/server.ts` (53 lines):

```ts
// The hello fragment's server part: plain functions named by fragment.yaml. Their types come from
// fragment.gen.ts, which the build writes from the manifest; fragment.check.ts proves they match.
import type { KV } from "@statewalker/core.kernel/server";
import type { Server } from "./fragment.gen.js";

const read = (kv: KV) => ({
  count: kv.get<number>("count") ?? 0,
  last: kv.get<string>("last") ?? null,
});

/** Counts a greeting of `name` and announces it; the new count. */
export const count = ({ kv, emit }: Server.Context, name: string): number => {
  const n = read(kv).count + 1;
  kv.put("count", n);
  kv.put("last", name);
  emit("greetings-changed", { count: n, last: name });
  return n;
};

export const greetings: Server.Command<"greetings"> = ({ kv }) => read(kv);

export const greet: Server.Command<"greet"> = (ctx, { name }) => {
  const who = name.trim();
  return { message: `${ctx.settings.greeting}, ${who}!`, count: count(ctx, who) };
};

/** A job of the caller's: theirs to follow and cancel (system.jobs). */
export const greetLater: Server.Command<"greet-later"> = async (ctx, { name, seconds }) => {
  const who = name.trim();
  const title = ctx.t("job.title", "Greet {name}", { name: who });
  const params = { name: who, seconds, greeting: ctx.settings.greeting };
  return { job: await ctx.jobs.start("greet-later", { title, params }) };
};

export const greetingJob: Server.Command<"greeting-job"> = async (ctx, { job }) => {
  const instance = await ctx.workflows["greet-later"].get(job).catch(() => undefined);
  if (!instance) ctx.fail("not-found", { job });
  const { status, output, error } = await instance.status();
  return { status, ...(output != null ? { output } : {}), ...(error ? { error } : {}) };
};

/** Sleeps, then greets once in a step; a restart resumes from the last completed step. */
export const greetLaterFlow: Server.Workflow<"greet-later"> = async ({ payload, step, server, job }) => {
  const { name, seconds, greeting } = payload;
  await step.sleep("wait", seconds * 1000);
  const n = await step.do("greet", async () => {
    await job?.log(`Greeting ${name}`);
    const counted = await server.count(name);
    await job?.progress({ done: 1, total: 1 });
    return counted;
  });
  return { message: `${greeting}, ${name}!`, count: n };
};
```

**Line count:** 125 + 53 = **178 lines in 2 files**, against 350 in 4 (api.ts 125, index.ts 147,
server.ts 65, client.ts 13): **-49 %**. Where the savings come from: no `index.ts` at all (the
four-line forwarding adapter, five `command(...)` wrappers, imports, `defineFragment`), no
`client.ts` (title/icon on the view, U43 as data), no `${ID}` literals (9 today), no `json(v...)`
wrappers or `InferOutput` aliases, no `GreeterApi` interface (13 lines), no `ShowHello` token and
handler, view actions without `then/catch` code. YAML is not denser than TypeScript for schemas: the
schema block is about as long as the Valibot one. Not counted, as today: package.json, configs,
tests, and the generated `fragment.gen.ts`/`api.ts` (never edited).

What hello *lost*: the `Greeter` adapter token. No other fragment used it; a fragment that must offer
a typed gateway to others writes `adapters: { greeter: { type: ./types.ts#GreeterApi, forward:
[greetings, count] } }` (3 lines plus the interface).

## Notes and fsm-process, key parts

**Notes** (`api.ts` 68 + `index.ts` 56 + `commands.ts` 126 + `views.ts` 136 = 386 lines today):

```yaml
id: org.statewalker.notes
title: Notes
requires: [system.workbench/workbench]       # NewNote asks and notifies
settings:
  sort: { default: added, type: choice, group: notes, title: Sort, description: The order of the notes,
          choices: { added: As added, alphabetical: Alphabetical } }
  copy-buttons: { default: true, type: boolean, was: [copyButtons], group: notes, title: Copy buttons,
                  description: A Copy button on each note }
settingsGroups: { notes: { title: Notes, order: 20 } }
adapters:
  notes: { type: ./types.ts#NotesApi, forward: [list] }                 # U24, for other fragments
extensionPoints:
  action: { code: ./types.ts#NoteAction, schema: { required: [title], properties: { title: { type: string } } } }
commands:
  list: { title: List Notes, access: read, expose: [agent, mcp], input: {}, output: …, server: list }
  add:  { title: Add Note, expose: [agent, mcp], input: { text: { type: string, pattern: '\S' } },
          output: { $ref: "#/schemas/Note" }, server: add }
  new:
    title: New Note…
    input: { type: object, properties: { text: { type: string } } }    # text optional: asks
    run: runtime#newNote                                                # dialog + Undo: code
    menu: { menu: file, group: "1", key: Ctrl+Alt+N, icon: file-plus }
  remove: { title: Remove Note, expose: [agent, mcp], input: { id: { type: string } },
            errors: { no-note: { …, description: 'No note "{id}"' } }, server: remove }
views:
  notes:
    title: Notes
    icon: notebook-pen
    show:                                                   # one command, three menus (U15)
      - { menu: view, group: "5" }
      - { menu: system.workbench/statusbar, title: Notes }
      - { menu: system.workbench/activitybar }
    on: [notes-changed]
    load: runtime#notesList        # sorting by setting + the `action` point's providers: code
    components: [ …list template bound to /notes, row buttons run remove/copy with {id: $item.id} ]
client: { components: [NoteEditor] }
```

The server part's `add`/`remove` now `emit("notes-changed")` and `fail("no-note")`; the hand-made
`refresh()` and the error texts in `commands.ts` go. The runtime half keeps `newNote` (dialog,
notification with an Undo running `remove`) and `notesList` (about 40 lines). Estimate: about 200
lines in all, -48 %. A data form of "ask when an input is missing" (`prompt: { when: text, … }`) and
"notify with an action" would remove `newNote` too, but each such form is one more verb of the
mini-language; this design keeps them as code until three fragments need the same shape.

**fsm-process** (4,031 lines, of which `index.ts` 54, `api.ts` 252): the manifest absorbs `api.ts`,
`index.ts`, `commands.ts`' declarations and the menus; `engine.ts`, `runs.ts`, `server.ts`,
`views.ts`' load logic, `jobs.ts`/`requests.ts`/`model.ts` stay code. Key parts:

```yaml
settings: { library: { default: apps, type: choice, … }, agents: { default: scripted, type: choice, … } }
server:
  instances: keyed                  # U58–U59: one object per run, `ctx.instances.get(run)` unchanged
  reserved: [alarm, fetch]
  methods: [runIndexEntry, runBundles, runCopy, settle, …]   # called between instances only
runtime:
  start: runtime#start              # jobs, requests, agents (U57)
views:
  library: { instance: per-member, show: { menu: view }, load: runtime#loadLibrary,
             components: [{ id: root, component: ExplorerLibrary }] }
  start:   { instance: per-member, load: runtime#loadStart, components: [ …basic A2UI as data… ],
             actions: { start: { run: start, args: { process: $params.process, input: $fields } } } }
  # run, runs, request, and the debugger panels: client components named, loads named
client:
  components: [ExplorerLibrary, ExplorerRuns, ExplorerRun, Request, Targets, …debugger panels]
  surfaces:
    debugger-*: { group: debugger, zone: aside }    # U43 groups of panels as data
```

Here the gain is the catalog and the docs, not line count (about -250 lines of 4,031): a big fragment
is mostly engine and React, which no declaration format shrinks. The `methods:` list is also a new
safety property: only named methods are callable across instances.

## Loading

**Archive** (content-addressed, the loading ADR point 5):

```
org.statewalker.hello@1.2.0.fragment     # tar or zip
  fragment.json      # canonical (RFC 8785 JCS), version + hash of each half written in by the build
  server/index.js    # built alone, bare imports external (U63)
  runtime/index.js   # absent for hello: nothing goes into `runtime@<repository version>`
  client/index.js    # absent for hello
  l10n/<locale>.json # sidecars (U50); or separate archives with `sidecarOf`
  assets/…
  signature          # over fragment.json, which pins every other file's hash
```

**Catalog.** A catalog is a list of `fragment.json` documents (or an index of them by id and
version). Every U65 question is a query over data: which fragment provides token X (U5
resolution, "bring in the provider"), which commands are exposed to MCP with which schemas (the
`tools` list and OpenAPI built without code), menus, keys, settings, view titles, bindings, client
components. The consent screen (U66) is a diff of two manifests: new `access: write|admin`
commands, new `expose`, new `requires`, new `bindings`. `scripts/module-docs.ts` becomes a template
over the manifest (U71).

**Activation.** On install the `AppRuntimeDO`'s runtime facet registers, from data alone, lazy
stand-ins (U27): commands (schema validation in the runtime, U22; MCP lists), menu items, view types
(a data-only view is run entirely by the kernel's view host: `data.run`, `actions.run`, `$t`),
settings, provides with MIME matching. Events derived from the manifest:

| Event | Loads |
|---|---|
| a `server:` command runs, a data view loads, a Workflow step | the server part (FragmentDO wakes its facet) |
| a `run:`/`load:`/`create:` function is first needed, a `start:` exists | the runtime module (`import()` inside the runtime facet) |
| a client component or surface is first drawn | the client module |

The runtime facet still holds one dynamic worker per repository version (loading ADR point 3);
"lazy" means a fragment's runtime module is evaluated on first use inside it, and a code-free
runtime half adds nothing to it (U64: smaller distinct codes).

**Signing.** The publisher signs the canonical `fragment.json`; the hashes inside cover the halves
and sidecars. A host can verify, show and refuse an archive (bindings, access) without evaluating a
line of it. Diffable in review: a manifest change is a plain YAML diff, and permissions sit in it.

## Use-case coverage

C = covered, D = covered differently, L = lost, X = needs the named change.

| U | | How | U | | How |
|---|---|---|---|---|---|
| 1 | C | `id:`, keys qualified by the host | 38 | C | `on:`; `watches:` named function |
| 2 | C | build injects package.json version | 39 | C | data loads run as runtime, actions as caller |
| 3 | C | package name from id, `./api` generated | 40 | C | components as data or `component:` |
| 4 | C | `title`, `assets`, `rules` | 41 | D | `show:` generates the Show command; `instance:` |
| 5 | D | mostly derived; explicit for code's tokens | 42 | C | `client.components`, module exports `activate` |
| 6 | D | `api.json` is a projection of `fragment.json` | 43 | C | `client.surfaces` as data |
| 7 | C | `commands:` | 44 | C | `client.entries`, `client.start` |
| 8 | D | plain JSON Schema authored; Valibot lost | 45 | C | unchanged rule |
| 9 | C | `errors:` with `description` | 46 | X | settings passed to server (`uses`) |
| 10 | D | `adapters.<n>.type` names a TS type | 47 | D | dynamic `choices` named function |
| 11 | C | `changes:`, optional schema | 48 | C | `settingsGroups` |
| 12 | C | view tokens generated; `viewToken` in `provides` | 49 | C | `$t`/`en:` inline, keys namespaced |
| 13 | C | `constants:`, `$const`, generated exports | 50 | C | sidecars unchanged |
| 14 | C | generated `api.d.ts` | 51 | C | `server.methods`, reserved methods |
| 15 | C | `menu:` list on the command | 52 | C | `ctx.kv`, `ctx.storage` unchanged |
| 16 | C | all item fields | 53 | C | `ServerContext` unchanged |
| 17 | C | `menus:`, full ids | 54 | D | `emit(<change name>)` typed by name |
| 18 | C | `access:` | 55 | D | one form: `workflows:` named exports; class form dropped |
| 19 | C | `expose`, `http` | 56 | C | `runtime.steps` |
| 20 | C | runtime functions get `Ctx` | 57 | C | `runtime.start` |
| 21 | X | `ctx.fail` in server; runtime checks data | 58 | C | `server.instances: keyed` |
| 22 | C | unchanged, now also for `server:` commands | 59 | C | code unchanged |
| 23 | C | runtime function (dialog); data form later | 60 | C | `bindings.loader` |
| 24 | D | `forward:` generated or `create:` named | 61 | C | host-release only, as today |
| 25 | C | runtime functions and `provides` stay in process | 62 | C | read from data, now truly |
| 26 | X | generated gateway acts as caller (kernel) | 63 | C | three modules by construction |
| 27 | C | stand-ins from data | 64 | C | code-free halves add nothing |
| 28 | C | `client` provides (`provides` with `side: client`) | 65 | C | the point of the design |
| 29 | C | `provides.level`, `create` may decline | 66 | C | manifest diff for consent |
| 30 | C | `mime`, `extensions`, `priority`, `title` | 67 | C | activation derived |
| 31 | D | `extensionPoints` with schema; registry still | 68 | D | `migrations:` named functions (none yet) |
| 32 | D | `contributes: system.files/backends` | 69 | C | unchanged |
| 33 | C | `provides` with `view`, `cache` | 70 | C | unchanged |
| 34 | C | `needs` | 71 | C | template over the manifest |
| 35 | C | priorities | 72 | D | contract checks run on the manifest at build |
| 36 | C | `views:` | 73 | C | tests unchanged; load fragment from manifest |
| 37 | C | `title`, `icon` | 74 | X | server commands act as caller via the envelope |

Nothing is lost outright. The changes the design needs (X): the server context gains `settings`
(the runtime resolves the `uses` settings and sends them with the envelope), `t` (sidecar texts
loaded by the server part) and `fail` (a typed failure that crosses RPC as `{code, data}` and is
checked in the runtime as today); the kernel generates the gateway acting as the caller. U8 is the
real loss of authoring comfort: no Valibot (see Cons).

## Feasibility check

- **Type safety between data and code.** Sound, but only through generation. `FromSchema` gives
  input/output types from JSON Schema (`$ref`s into `#/schemas` work once the generator inlines a
  `const` schema object); `satisfies` lines in `fragment.check.ts` prove every named function exists
  and fits. Non-cloneable adapter types cannot come from JSON Schema: the manifest names a TS type
  (`./types.ts#GreeterApi`), so a fragment with in-process adapters still has a hand-written types
  file. Weak spot: the error a person sees is a tsc error in a generated file, one step away from the
  YAML line that caused it; the generator must print the manifest path (`commands.greet.server`).
- **Validation of the manifest.** A JSON Schema of the manifest gives editor completion
  (yaml-language-server) and install-time checks; a semantic pass checks what a schema cannot:
  references (`on:` names a change, `run:` names a command, `$field` a field, `button:` an action),
  unique keys, `access` against `expose`, `contractProblems` (U72). All pure data, runnable in the
  installer and the catalog service.
- **A2UI as data.** Hello's view fits entirely, with five binding forms: data path `/x`, `$field`,
  `$t` (+`en`, params), `$message` (the translated error), `$item`/`$params` in list templates and
  per-member views. That covers views whose data are one or two command results and whose actions
  run one command. It does **not** cover sorting/filtering (notes), merging several sources, reading
  extension-point providers, or per-member access computation (fsm-process `members.ts`): those name
  a `load`. Guess from reading the 51 view types: a third could be pure data, a third data components
  with a named `load`, a third client components. The danger is pressure to add `$if`, `$map`,
  `$sort`: the rule must be "a new binding form needs three fragments asking and an ADR".
- **Commands served by the server part.** Removes most adapters, but moves logic into the DO, so a
  command that today composes another fragment's in-process adapter (files, builders) must stay a
  `run:` function. Also, the setting resolution needs the workspace handle: the runtime resolves and
  sends values, the server never reads settings itself. Feasible with the existing envelope.
- **Dynamic catalog.** Strongest point: install, resolve, consent, MCP tools, docs, search in a
  marketplace, all without executing code; archives verifiable by signature over one file.

## Why the 2026-11-18 manifest ADR was left, and what is different here

[fragment-manifest-and-extension-points](../../adr/2026-11-18-fragment-manifest-and-extension-points.md)
had per-aspect files (`fragment.jsonc`, `wrangler.jsonc`, `fragment.client.jsonc`), extension points
with schemas and "static data plus a lazy code reference". It moved away because (a) its server
aspect was a wrangler project, which the generic FragmentDO retired; (b) the porcelain-layer
amendment (2026-12-16) put contributions in code (`provide` with `create(handle)`, MIME matching,
declining, typed tokens) instead of per-level extension points with schemas; (c) the JSON was never
generated nor checked against code, so every declaration lived twice and code was easier to write.
This proposal answers (a) by naming server functions, not Workers; keeps (b)'s matching rules as
fields with `create:` by name; and answers (c) with the generated check file. It does not answer
the authoring-comfort argument behind (b): TypeScript remains nicer to write than YAML.

## Pros

- Catalog, consent, MCP/OpenAPI, docs and search from data alone (U62, U65, U66, U71); closes #963.
- Smallest simple fragments: hello needs no runtime or client code; adapters and Show commands
  generated; keys written once and locally.
- Each half built alone by construction (U63); code-free halves shrink the runtime facet (U64).
- One way per thing: one Workflow form, one way to serve a command, one place for menus.
- Inspectable, signable, diffable; permissions visible in review.
- Language-neutral: a server part in another language (Python on workerd) could implement the same
  manifest.

## Cons

- Two languages per fragment (YAML + TS) and a generator in every build; jumping from a `run:` to
  its function needs editor support (a YAML LSP plug-in, or the generated file's go-to-definition).
- JSON Schema by hand is more verbose than Valibot and has no refinements; constants need `$const`
  and `${…}` substitution, a small templating layer of its own.
- The A2UI binding mini-language is a new thing to learn, document and keep from growing.
- Logic moves into the server part (settings, texts, failures there), a shift from the ADR's
  "commands and views use only adapters" rule, even if the gateway is generated.
- Tests of view actions become tests of data interpretation in the kernel; fragment authors debug
  data, not code, when a binding is wrong.
- Highest migration cost of the alternatives: 36 fragments' `contributes` rewritten, the kernel's
  `defineFragment` loader replaced by a manifest interpreter.

## Risks and open questions

- **Mini-language creep** (above). Mitigation: binding forms fixed in the manifest schema version.
- **Generated-type ergonomics**: `FromSchema` is slow on large schemas (system.files has 35
  commands); may need emitting declarations (`json-schema-to-typescript`) rather than type-level
  inference.
- **YAML vs a TS file evaluated to data.** A `fragment.ts` exporting pure data (no functions) keeps
  Valibot, comments and constants, and the build evaluates it to `fragment.json`; but then it is
  today's `api.ts` grown, and an installer still cannot evaluate a source file. The archive carries
  JSON either way, so the authoring format can be a per-fragment choice: open.
- **Dynamic `choices`, `when` clauses, `watches`** stay functions or a `when` expression language
  (VS Code has one; we would need to define ours).
- **Server-side `t`** loads sidecars in every FragmentDO facet: measure the cost per distinct code.
- Is a command with `server:` callable by agents while the DO is asleep? Yes (it wakes); but the
  catalog must not mistake "code-free runtime half" for "no server".

## Verdict

| Criterion | Score | Why |
|---|---|---|
| Simplicity | 7/10 | hello -49 % and two files; but two languages and a binding language |
| Feature coverage | 8/10 | all 74 use cases, four need small kernel/server-context changes; Valibot lost |
| Dynamic loading / catalog fit | 10/10 | everything before code is data, signed, diffable |
| Migration cost (10 = cheap) | 3/10 | every fragment's declaration rewritten, a new kernel interpreter |

Worth taking the **artifact** and three ideas even if the authoring format is not adopted:
`fragment.json` as the canonical, signed catalog entry (#963), local keys qualified by the host,
commands served by a generated gateway to the server part, and A2UI views with command actions as
data. Authoring everything in YAML is the part most likely to be rejected; a TS-evaluated-to-data
source producing the same `fragment.json` keeps most of the gains at lower cost.
