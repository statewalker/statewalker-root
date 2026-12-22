# Alternative 5: classes and standard (TC39 stage 3) decorators

**Status**: research, 2026-12-21. One of five alternatives to the current declaration API
([fragment-declaration-api](../../adr/2026-12-20-fragment-declaration-api.md), "the ADR"), checked
against [00-use-cases](00-use-cases.md) (U1..U74). Interface design only: no code was run.

## Summary

A fragment is two classes: a **server class** (`extends FragmentServer`, the Durable Object's
logic, close to Cloudflare's own `DurableObject`) and a **runtime class** (`extends Fragment`,
whose decorated methods are commands, adapters and providers), plus view classes. Decorators
record metadata on `Symbol.metadata` when the class is *defined*, so a manifest is read by
evaluating the module without instantiating anything. It covers nearly every use case, but it
saves few lines (hello 350 → about 300, most of it not due to classes), adds a toolchain risk
(decorator lowering in Oxc/rolldown, `Symbol.metadata` polyfill) and a per-call `this` problem in
the server class. The server class is worth keeping as an idea; the decorated runtime class is not.

## The idea

Cloudflare's own primitives are classes (`DurableObject`, `WorkerEntrypoint`,
`WorkflowEntrypoint`) whose public methods are their RPC surface. If the server part is such a
class, "a method of the server part" means the same thing on every host and to every agent that
has read Cloudflare's docs. Its state becomes typed fields stored in the instance's SQLite
(`@stored accessor count = 0`), its private helpers truly private (`#method`, not reachable over
RPC), its reserved methods overrides (`alarm()`, `fetch()`), and a keyed instance an instance of a
(possibly different) class: `this.instance(FsmRun, runId)`.

The runtime half follows NestJS/Angular: one class per fragment, members marked by what they
contribute (`@command(Greet, { menu })`, `@adapter(Greeter)`, `@provide(FileContent, {...})`,
`@extension(Builder)`), and a class decorator `@fragment(ID, {...})` for the fragment's own
metadata. A2UI views are classes too (Lit style): `load`, `components` and `@action` methods.

The contract (`api.ts`: `ID`, tokens, schemas, constants) **does not change**: decorators are an
implementation-side notation. That is both the strength (U6–U14 untouched, consumers unaffected)
and the limit (pain points 2, 4 and 6 of 00-use-cases §18 remain).

## Declarations

```ts
// ---- server side (@statewalker/core.kernel/server) -------------------------------------------
/** A fragment's server part. One object per instance (main or keyed); constructed by the
 * FragmentDO's facet shim with the instance context. Public prototype methods declared on the
 * subclass are its RPC surface (Remote<T>); base members and `#private` members are not. */
export abstract class FragmentServer {
  protected constructor(instance: InstanceContext);
  protected readonly kv: Kv;                 // instance-scoped, synchronous (DO SQLite kv)
  protected readonly storage: SqlStorage;    // own tables (U52)
  protected readonly key: string | undefined;// undefined in the main instance (U58)
  protected readonly appRuntime: string;
  protected readonly alarm: { set(at: number): void; delete(): void };
  protected readonly loader?: WorkerLoader;  // only if declared: @fragmentServer({ loader: true })
  // per call (see "Per-call this" below): valid only inside an RPC method's own call
  protected readonly envelope: Envelope;
  protected readonly access: { check(uris: readonly string[]): Promise<Record<string, ResourceAccess>> };
  protected readonly jobs: ServerJobs;       // throws "This host runs no Workflows" when absent
  protected files(spec: FilesSpec): Promise<FilesApi>;
  protected watch(spec: FilesSpec, onChange: (paths: string[]) => void): Promise<(() => void) | undefined>;
  protected emit<T>(change: ChangeToken<T>, payload: T): void;  // typed change (U54)
  protected emitEvent(event: unknown): void;                    // plain event (f.on)
  protected ask(op: string, args?: unknown[]): Promise<unknown>;
  /** The main instance, or the instance keyed `key` of `kind` (default: this class). */
  protected main<T extends FragmentServer = this>(): Remote<T>;
  protected instance<T extends FragmentServer>(kind: KeyedClass<T>, key: string): Remote<T>;
  protected instanceKeys(kind?: KeyedClass): Promise<string[]>;
  protected deleteInstance(kind: KeyedClass, key: string): Promise<void>;
  protected workflow<P>(flow: WorkflowMethod<P>): Workflow;     // instance API (status, get)
  // reserved, overridable (U51)
  alarm?(): Promise<void> | void;
  fetch?(request: ForwardedRequest): Promise<ForwardedResponse> | ForwardedResponse;
  export?(): unknown; import?(data: unknown): void;
}
/** RPC view: subclass methods only, async, no base members. */
export type Remote<T> = {
  [K in Exclude<keyof T, keyof FragmentServer>]: T[K] extends (...a: infer A) => infer R
    ? (...a: A) => Promise<Awaited<R>> : never };

/** A persisted field: reads `kv.get(key) ?? initial`, writes `kv.put(key, value)`. `key`
 * defaults to the field name (a rename loses data: the build lists the keys, U68). */
export function stored<V extends Cloneable>(key?: string):
  <T extends FragmentServer>(t: ClassAccessorDecoratorTarget<T, V>,
    c: ClassAccessorDecoratorContext<T, V>) => ClassAccessorDecoratorResult<T, V>;
/** A Workflow (U55): a *static* method, so it can't use the instance by mistake. */
export function workflow(name: string):
  <P, S extends FragmentServer, R>(m: (run: WorkflowRun<P, S>) => Promise<R>,
    c: ClassMethodDecoratorContext) => void;
/** The class a keyed instance runs (U58/U59); the main class names it: `static keyed = [FsmRun]`. */
export function keyed(kind: string): (c: new (i: InstanceContext) => FragmentServer,
  ctx: ClassDecoratorContext) => void;
/** Data migrations, run by the supervisor before the new code serves (U68). */
export function migrate(from: string): (m: () => void | Promise<void>, c: ClassMethodDecoratorContext) => void;

// ---- runtime side (@statewalker/core.kernel) -------------------------------------------------
export abstract class Fragment<S extends FragmentServer = never, St extends SettingSpecs = {}> {
  readonly id: string;
  setting<K extends keyof St & string>(scope: { workspace: Workspace }, key: K): Promise<ValueOf<St[K]>>;
  start?(scope: CommandScope): (() => void) | undefined;         // U57
}
export function fragment(id: string, o: {
  title?: string; requires?: readonly Token[]; assets?: readonly string[];
  rules?: readonly DefaultPathRule[]; settings?: SettingSpecs; settingsGroups?: SettingsGroup[];
  views?: readonly ViewClass[]; menus?: readonly MenuContribution[];     // items for others' commands (U17)
  client?: { source: string; components: string[]; entries?: Record<string, string> };
}): (c: FragmentClass, ctx: ClassDecoratorContext) => void;

type In<K> = InputOf<K>; type Out<K> = OutputOf<K>;
/** A command (U15): the method's type is *checked* against the token, not inferred from it. */
export function command<K extends AnyCommandToken>(token: K, o?: CommandOptions<In<K>>):
  <This extends Fragment<any, any>>(
    m: (this: This, ctx: Ctx, input: In<K>) => Out<K> | Promise<Out<K>>,
    c: ClassMethodDecoratorContext<This>) => void;
/** The fragment's own gateway (U24): a factory method, called once per caller by the kernel. */
export function adapter<T>(token: AdapterToken<T>):
  <This, S extends FragmentServer>(m: (this: This, link: AdapterLink<S>) => T,
    c: ClassMethodDecoratorContext<This>) => void;
/** An adapter on a handle, or a provider of an extension point (U29–U31, U33–U35). */
export function provide<T, L extends Level>(token: Token<T>, o: ProvideOptions<T, L>):
  <This>(m: (this: This, handle: HandleOf<L>) => T | undefined, c: ClassMethodDecoratorContext<This>) => void;
/** A runtime step of a job (U56). */
export function step(name: string): <This>(m: (this: This, scope: StepScope, ...a: any[]) => unknown,
  c: ClassMethodDecoratorContext<This>) => void;
export function setting<V>(initial: V, spec: Omit<SettingSpec, "key">): SettingDecl<V>;  // a value, not a decorator

// ---- views -------------------------------------------------------------------------------------
export abstract class ViewType<F extends object = {}, D extends object = {}> {
  abstract load(object: ViewObject<F, D>, ctx: ViewCtx): Promise<void>;   // acts as the runtime (U39)
  abstract components(): A2uiComponent[];
}
export function viewType(type: string, o: { title: string; icon?: string; on?: ChangeToken[];
  fields?: (string)[]; data?: string[]; watches?: WatchFn }): (c: ViewClass, ctx: ClassDecoratorContext) => void;
export function action<This extends ViewType<any, any>>(
  m: (this: This, a: ActionArgs<This>) => Promise<void>, c: ClassMethodDecoratorContext<This>): void;
```

`api.ts`, `commandToken`, `adapterToken`, `changeToken`, `fail`, `defineSidecar` and the A2UI
builders are unchanged.

## hello rewritten

**`api.ts`: unchanged, 125 lines.** Classes change nothing in the contract.

**`server.ts`** (≈47 lines with comments, was 65):

```ts
// The hello fragment's server part (its Durable Object, one per app runtime): the count and the
// last name, stored fields that survive its sleep, and its Workflow, a greeting later.
import { FragmentServer, stored, workflow, type WorkflowRun } from "@statewalker/core.kernel/server";
import { type GreetingJobStatus, type Greetings, GreetingsChanged } from "./api.js";

export interface GreetLaterParams { name: string; seconds: number; greeting: string }

export default class HelloServer extends FragmentServer {
  @stored() accessor count = 0;
  @stored() accessor last: string | null = null;

  greetings(): Greetings {
    return { count: this.count, last: this.last };
  }

  greet(name: string): number {
    this.count += 1;
    this.last = name;
    this.emit(GreetingsChanged, { count: this.count, last: name });
    return this.count;
  }

  /** Starts a greeting later as a job of the caller's: its id. */
  greetLater(title: string, params: GreetLaterParams): Promise<string> {
    return this.jobs.start(HelloServer.greetLater, { title, params });
  }

  /** A greeting job's status; undefined for no such job. */
  async greetingJob(job: string): Promise<GreetingJobStatus | undefined> {
    const instance = await this.workflow(HelloServer.greetLater).get(job).catch(() => undefined);
    if (!instance) return undefined;
    const { status, output, error } = await instance.status();
    return { status, ...(output != null ? { output: output as GreetingJobStatus["output"] } : {}),
      ...(error ? { error } : {}) };
  }

  /** Sleeps, then greets once in a step (counted once across a restart). */
  @workflow("greet-later")
  static async greetLater({ payload, step, server, job }: WorkflowRun<GreetLaterParams, HelloServer>) {
    const { name, seconds, greeting } = payload;
    await step.sleep("wait", seconds * 1000);
    const count = await step.do("greet", async () => {
      await job?.log(`Greeting ${name}`);
      const n = await server.greet(name);
      await job?.progress({ done: 1, total: 1 });
      return n;
    });
    return { message: `${greeting}, ${name}!`, count };
  }
}
```

**`index.ts`** (≈130 lines with comments, was 147):

```ts
// The hello fragment's runtime half: one adapter (the only gateway to the server part), five
// commands, one view and a setting. Texts in English here, other languages in sidecars.
import { action, adapter, type AdapterLink, command, type Ctx, fail, Fragment, fragment,
  type In, setting, Views, ViewType, viewType, type ViewObject, type ViewCtx } from "@statewalker/core.kernel";
import { act, bind, column, field, row, text } from "@statewalker/core.kernel/a2ui";
import { L10n } from "@statewalker/system.l10n/api";
import { CountGreetings, Greet, Greeter, type GreeterApi, GreetingJob, GreetingsChanged,
  GreetLater, HELLO_TYPE, HELLO_VIEW, ID, ShowHello } from "./api.js";
import type HelloServer from "./server.js";   // type only: the halves stay apart (U63)

/** How long the view's Greet later waits, in seconds. */
const LATER = 10;
const settings = {
  greeting: setting("Hello", { group: `${ID}/hello`, title: "Greeting",
    description: "The word a greeting starts with", type: "string" }),
};

type Fields = { name: string };
type Data = { labels: Record<string, string>; message: string; count: string };

/** One object per runtime; reloads when the greetings change, whoever greets. */
@viewType(HELLO_TYPE, { title: "Hello", icon: "info", on: [GreetingsChanged],
  fields: ["name"], data: ["labels", "message", "count"] })
class HelloView extends ViewType<Fields, Data> {
  async load(object: ViewObject<Fields, Data>, ctx: ViewCtx) {
    const { count } = await ctx.get(Greeter).greetings();
    object.data.labels = {
      name: await ctx.t("view.name", "Your name"),
      greet: await ctx.t("view.greet", "Greet"),
      later: await ctx.t("view.later", "Greet later"),
    };
    object.data.count = await ctx.t("view.count", "Greetings so far: {count}", { count });
    object.data.message ??= "";
    object.fields.name ??= "";
  }

  components() {
    return [
      column("root", ["title", "form", "message", "count"]),
      text("title", bind("/title"), "h4"),
      row("form", ["name", "greet", "later"]),
      field("name", bind("/labels/name"), bind("/name")),
      ...act("greet", bind("/labels/greet"), "greet", {}, "primary"),
      ...act("later", bind("/labels/later"), "greetLater"),
      text("message", bind("/message")),
      text("count", bind("/count"), "caption"),
    ];
  }

  /** Greets the name in the field; a refused name shows why. */
  @action async greet({ object, ctx }: this["action"]) {
    const name = String(object.fields.name);
    object.data.message = await ctx.runtime.run(Greet, { name }).then((r) => r.message, (e: Error) => e.message);
  }

  /** Greets the name in the field in 10 seconds, as a job of the member's. */
  @action async greetLater({ object, ctx }: this["action"]) {
    const name = String(object.fields.name).trim();
    object.data.message = await ctx.runtime.run(GreetLater, { name, seconds: LATER }).then(
      () => ctx.t("view.later.started", "Greeting {name} in {seconds} seconds: see Jobs",
        { name, seconds: LATER }),
      (e: Error) => e.message,
    );
  }
}

@fragment(ID, {
  title: "Hello",
  requires: [L10n, Views],
  settings,
  settingsGroups: [{ id: `${ID}/hello`, title: "Hello", order: 30 }],
  views: [HelloView],
})
export default class Hello extends Fragment<HelloServer, typeof settings> {
  /** The greetings, as the caller: a greeting later is the caller's job. */
  @adapter(Greeter)
  greeter({ server }: AdapterLink<HelloServer>): GreeterApi {
    return {
      greetings: () => server.greetings(),
      greet: (name) => server.greet(name),
      greetLater: (title, params) => server.greetLater(title, params),
      greetingJob: (job) => server.greetingJob(job),
    };
  }

  @command(Greet)
  async greet(ctx: Ctx, { name }: In<typeof Greet>) {
    const who = name.trim();
    const count = await ctx.get(Greeter).greet(who);
    return { message: `${await this.setting(ctx, "greeting")}, ${who}!`, count };
  }

  @command(CountGreetings)
  greetings(ctx: Ctx) {
    return ctx.get(Greeter).greetings();
  }

  @command(GreetLater)
  async greetLater(ctx: Ctx, { name, seconds }: In<typeof GreetLater>) {
    const who = name.trim();
    const greeting = await this.setting(ctx, "greeting");
    const title = await ctx.t("job.title", "Greet {name}", { name: who });
    return { job: await ctx.get(Greeter).greetLater(title, { name: who, seconds, greeting }) };
  }

  @command(GreetingJob)
  async greetingJob(ctx: Ctx, { job }: In<typeof GreetingJob>) {
    return (await ctx.get(Greeter).greetingJob(job)) ?? fail(GreetingJob, "not-found", { job });
  }

  @command(ShowHello, { menu: { menu: "view", group: "5", icon: "info" } })
  async show(ctx: Ctx) {
    return { surfaceId: await ctx.get(Views).open({ id: HELLO_VIEW, type: HELLO_TYPE }) };
  }
}
```

**`client.ts`: deleted** (ADR point 5, available to every alternative).

| File | Today | Classes | Why |
|---|---|---|---|
| `api.ts` | 125 | 125 | contract unchanged |
| `index.ts` | 147 | ≈130 | `defineFragment`/`contributes` wrapper gone; parameter annotations and class braces added back |
| `server.ts` | 65 | ≈47 | `@stored` fields replace `kv.get/put`; `this.jobs` throws itself |
| `client.ts` | 13 | 0 | ADR point 5, not due to classes |
| **total** | **350** | **≈302** | **−14 %, of which about −13 lines are classes' own** |

The honest reading: the class form is about as long as the function form. Every command method
gains a parameter annotation (`{ name }: In<typeof Greet>`) that the function form infers, and the
view's `this["action"]` annotations are new. What it removes is wrapper syntax and kv calls.

## notes, system.files and fsm-process, key parts

**Several menus, a dialog, an extension point** (notes): unchanged in substance.

```ts
@command(ShowNotes, { menu: [
  { menu: "view", group: "5", icon: "notebook-pen" },
  { menu: STATUSBAR, title: "Notes view", align: "end", when: [NOTES_VIEW] },
  { menu: ACTIVITYBAR, icon: "notebook-pen" } ] })
async show(ctx: Ctx) { /* … */ }

/** Another fragment's contribution to notes' actions point: a provider method. */
@provide(NoteActions, { level: "workspace" })
copyAction(ws: Workspace): NoteAction { return { title: "Copy", run: (note) => /* … */ }; }
```

The owner still reads the point with `ws.registry.match(ws, NoteActions.id)` (U31): decorators
change how providers are written, not how a point is declared or checked.

**Adapters on handles** (system.files): the level types the handle *only if annotated*.

```ts
@provide(ProjectFiles, { level: "mount" })
projectFiles(project: Mount): ProjectFilesApi { /* as today's create */ }

@provide(FileContent, { level: "resource" })
fileContent(resource: Resource): FileContentApi | undefined { /* as today */ }

@provide(TextEditorView, { level: "resource", mime: ["text/*"], view: Editor, priority: -10,
  title: "Text Editor" })
textEditor(resource: Resource) { return { open: (params, ctx) => /* … */ }; }
```

**Keyed instances** (fsm-process) are where classes help most. Today one 920-line `defineServer`
object serves the run directory *and* every run, telling them apart with `ctx.key === undefined`
and `inOwnInstance(ctx, run)`. With classes they are two kinds:

```ts
/** The run directory (the main instance): the library, run numbers, placement. */
export default class FsmDirectory extends FragmentServer {
  static keyed = [FsmRun];
  @stored() accessor library = "apps";
  @stored() accessor placed: string[] = [];   // replaced whole on every change, never mutated

  async start(definition: string, actor: Actor): Promise<RunInfo> {
    const run = this.#nextRunId();
    this.placed = [...this.placed, run];
    return this.instance(FsmRun, run).begin(definition, actor, { library: this.library });
  }
  async useAgents(name: string) {
    await Promise.all(this.placed.map((run) => this.instance(FsmRun, run).useAgents(name)));
  }
  #nextRunId(): string { /* … */ }
}

/** One run per instance, `<app runtime>/org.statewalker.fsm-process:<run>`. */
@keyed("run")
export class FsmRun extends FragmentServer {
  async begin(definition: string, actor: Actor, settings: RunSettings): Promise<RunInfo> { /* … */ }
  async useAgents(name: string) { /* … */ }
  async alarm() { await (await this.#engine()).wake(); this.emitEvent(RUNS_MOVED); }
  async #engine(): Promise<EngineHost> { /* over this.kv, this.storage, this.alarm */ }
}
```

`this.instance(FsmRun, run)` is typed `Remote<FsmRun>`; today's `runInstance(ctx, run)` returns
`Remote<ServerMethods>` and every call is `run.useAgents?.(name) as Promise<unknown>`. The kind
must be recoverable from the object name, so the key registry records `run` per key (or keys are
`run.<id>`); one kind per fragment would need nothing. fsm-process's runs that the main instance
still holds itself (imported, pre-#793) would need the directory class to keep run methods too:
a migration wrinkle, not a blocker.

## Loading

**Archive.** Unchanged shape (loading ADR point 5): `server.js` (default export: the server class,
plus its keyed classes), `runtime.js` (default export: the runtime class), `client.js` if any,
`api.json`, `manifest.json`, l10n JSON. Each half built alone, every bare import external.

**Manifest extraction.** Standard decorators run when the class is *defined*, during module
evaluation, and write to `Class[Symbol.metadata]`; field and accessor initialisers run only on
`new`. So the build evaluates `runtime.js` and `server.js` in a plain V8 isolate with stub shared
modules, never constructs a class, and reads:

- runtime class: id, title, requires, settings and groups, view types (title, icon, `on`), every
  command with its menu items and keys, adapters, providers (token, level, MIME, priority, view),
  steps, assets, rules, client components (U65, U71);
- server class: Workflows (names), keyed kinds, bindings (`loader`), reserved methods present
  (`alarm`, `fetch`, `export`), `@stored` keys, migrations; with `api.json`'s token schemas.

This is better than today, where docs run `contributes(f)` against a Proxy link
(`module-docs.ts` `contributionsOf`): a class definition needs no link at all. It is still
**evaluation**, not static data. Pure static analysis (reading decorator call expressions from the
TS AST and resolving tokens through `api.json`) works for literal options, which hello, notes and
fsm-process all use, but not for computed ones (spreads, `choices` functions, menus built in a
loop); the build would have to refuse non-literal decorator arguments to make AST extraction
total. Either way the host never evaluates code to fill a catalog: the publisher's build writes
`manifest.json` into the (signed, #211) archive.

**Instantiation.** The FragmentDO's facet runs a shim from the shared modules (no fragment code in
the host): it imports the dynamic worker's `server.js`, picks the main class or the keyed kind the
key registry names, and constructs it once per facet start with the `InstanceContext` (kv,
storage, alarm port, stubs for declared bindings only, U62). Calls arrive as
`call(method, args, envelope)`; the shim allows only own prototype methods of the subclass chain
below `FragmentServer`, never `constructor`, base members or `#private` ones (which JS hides by
construction). Migrations (`@migrate`) run before the first call on new code. In the app runtime,
`AppRuntimeDO` evaluates each `runtime.js`, constructs each runtime class once per assembly, and
registers the metadata's contributions bound to that instance; adapter factory methods are called
per caller (U26), lazily (U27).

**Per-call `this`.** A plain `defineServer` method gets the call's `ctx` (envelope, `jobs` bound to
the principal). A class has one `this` for interleaved calls: a Durable Object's input gates do not
hold across an `await` on RPC or `fetch`, so `this.envelope` set per call is wrong for the second
call. `AsyncLocalStorage` exists on workerd (with `nodejs_compat`) and Node but not in a browser
tab (CellB in the browser), and TC39 `AsyncContext` is stage 2. The workable design: the shim
calls `method.call(Object.create(instance, { envelope: { value } }), ...args)`, a per-call object
whose prototype is the instance. `@stored` accessors and methods resolve through the prototype and
`this.otherMethod()` keeps the call's view, but a plain assignment `this.cache = x` lands on the
per-call object and vanishes after the call, and an arrow-function field captures the
constructor's `this` (no envelope). Both are subtle, and agents will trip on them; a lint rule
(no plain fields, no arrow fields in `FragmentServer` subclasses) is required.

## Use-case coverage

C = covered, D = covered differently, L = lost, N = needs X.

| U | | Note |
|---|---|---|
| U1 | C | `@fragment(ID, …)` |
| U2 | C | build writes the version from `package.json`; nothing in the class |
| U3 | C | entries `.`→runtime class, `./server` added, `./api`, `./l10n` |
| U4 | C | `@fragment({ title, assets, rules })` |
| U5 | C | `requires` |
| U6, U7, U8, U9, U10, U11, U12, U13, U14 | C | `api.ts`, tokens, schemas, errors, constants unchanged |
| U15 | D | `@command(Token, { menu })` on a method; argument types annotated, not inferred |
| U16, U18, U19 | C | menu items, access, exposures unchanged (token / `MenuItem`) |
| U17 | C | `@fragment({ menus: [menu(token, item)] })` |
| U20 | C | `ctx` first parameter; `this.setting` |
| U21 | C | `fail` unchanged |
| U22 | C | runtime checks unchanged; risk: a view calling `this.greet()` directly bypasses them |
| U23 | C | unchanged inside the method |
| U24 | D | `@adapter(Token)` factory method, per caller |
| U25 | C | in process |
| U26 | C | factory gets the caller's link |
| U27 | C | metadata lists adapters without constructing; stand-ins from it |
| U28 | D | client class with `@adapter`, or keep `ClientModule.contributes` |
| U29 | D | `@provide(Token, { level })` method; handle annotated |
| U30 | C | in `@provide` options |
| U31 | D | providers as methods; the point and its reading unchanged |
| U32 | N | `registerFilesBackend` stays a module side effect (or a `@backend("s3")` static method) |
| U33 | D | `@provide(…, { view })` |
| U34, U35, U37, U38, U39, U40, U41 | C | `needs`, priority, title/icon, `on`/`watches`, `load` vs `@action`, `components()`, opening unchanged |
| U36 | D | `@viewType` classes |
| U42, U43, U44, U45 | C | client half unchanged (functions, or a client class) |
| U46 | D | `setting(initial, spec)` values, typed through the class's type parameter |
| U47 | C | spec fields; dynamic `choices` stay functions (not in the static manifest) |
| U48, U49, U50 | C | `settingsGroups`, `ctx.t`, sidecars |
| U51 | D | methods of the server class; reserved methods are overrides |
| U52 | D | `@stored` accessors plus `this.kv`/`this.storage` |
| U53 | D | on `this`; per-call members need the per-call object (risk) |
| U54 | C | `this.emit(Token, payload)` |
| U55 | D | `@workflow` static methods; `WorkflowEntrypoint` classes still allowed |
| U56 | D | `@step(name)` methods of the runtime class |
| U57 | C | `start()` override |
| U58 | D | `this.instance(Kind, key)`, typed; key registry records the kind |
| U59 | D | a keyed class per calculation kind |
| U60 | C | `@fragmentServer({ loader: true })` or a static field |
| U61 | C | host-release fragments keep `bindings.objects` |
| U62 | C | manifest lists bindings |
| U63 | C | type-only import from runtime to server; better than today's value import |
| U64 | N | kernel needs decorator helpers and a `Symbol.metadata` polyfill in the shared modules (small) |
| U65 | D | from `Symbol.metadata` by evaluation at build time, or AST if options are literal |
| U66, U67, U69, U70, U72 | C | lifecycle, sidecars, contract tests unchanged; metadata lets construction be deferred |
| U68 | D | `@migrate`; `@stored` key list diffed across versions |
| U71 | D | docs read metadata, no fake link |
| U73 | C | `testApplication([l10n, workbench, Hello])`; server class testable with `new` and a fake context |
| U74 | C | same rules; per-call `this` must carry the caller |

Nothing is lost. Several items are "covered differently" at a cost in annotations or footguns.

## Feasibility check

**TypeScript.** Standard decorators have been in TS since 5.0 (2023-03), decorator metadata
(`Symbol.metadata`, `context.metadata`) since 5.2. They need no `experimentalDecorators`; they
**cannot** decorate parameters (no `@Inject()`) and emit no type metadata (no
`emitDecoratorMetadata`). Auto-accessors (`accessor x = 0`) are TS 4.9+. The repo is on
`typescript` ^7.0.2 (the native compiler) for `tsc --noEmit`, with 6.0.3 kept as `typescript-js`;
typecheck is fine on both. Whether TS 7's *emit* lowers decorators doesn't matter, since tsc only
typechecks here.

**Typing limits (checked by reading the spec, not by running).** A decorator's type can *check*
the method it receives (assignability to `(ctx: Ctx, input: In<K>) => Out<K> | Promise<Out<K>>`),
but it does not *contextually type* the method's parameters: `async greet(ctx, { name })` is an
implicit `any` under `strict`. So every command, provider and action method spells its parameter
types, which the function form `command(Greet, async (ctx, { name }) => …)` infers for free. The
same holds for overriding a base class method (`load(object, ctx)` is not typed from
`ViewType.load`). Errors surface at the decorator ("decorator function return type…" or an
assignability error on the method), readable but not great. A decorator also cannot change a
type: `@stored() accessor count = 0` keeps `number`, which is what we want, but the RPC view must
be computed separately (`Remote<T>` minus base members). `Fragment<HelloServer, typeof settings>`
works because `settings` is a module constant; `typeof Hello.settings` in its own `extends` would
be a circularity error.

**Build (tsdown 0.23 / rolldown 1.5 / Oxc).** This is the largest open risk. As of the author's
knowledge (mid-2025), Oxc's transformer lowered only *legacy* decorators
(`experimentalDecorators`); stage-3 (2023-11) lowering was unimplemented, and no JS engine ships
decorators natively (V8 has not shipped them, so neither workerd nor browsers run them unlowered).
It must be verified on the pinned versions before anything else. Fallbacks: lower with esbuild
(supports 2023-11 decorators since 0.21) or SWC as a pre-pass/plugin, or `@babel/plugin-proposal-decorators`
(`version: "2023-11"`) in a rolldown plugin: each adds a tool and a slower build per fragment.
Lowered output carries helpers (`__esDecorate`, `__runInitializers`, about 1–2 KB) per module
unless imported from a shared helper module (the kernel can re-export them, U64).

**`Symbol.metadata`.** Not native in workerd or browsers. TS/esbuild helpers check
`Symbol.metadata` at class definition and silently drop metadata if absent. The kernel must set
`Symbol.metadata ??= Symbol.for("Symbol.metadata")` in a module every fragment imports; ES module
evaluation order runs imported modules first, so importing decorators from the kernel suffices.
Silent loss if a fragment's bundle inlines its own decorator helpers before the polyfill runs: a
contract test must assert the metadata exists.

**workerd and the dynamic worker.** Lowered classes are plain ES2022 classes with private fields:
fine in workerd, CellB and browsers. The facet shim constructing a class from a dynamically loaded
module is ordinary (`new mod.default(context)`); Cloudflare does the same with a DO class.

**Tree-shaking.** Decorator calls are side effects at class definition, so a bundler keeps every
decorated class and member. That is harmless here (each half is one module whose default export is
used), but it defeats `sideEffects: false` for shared kernel helper code imported only for types,
and an unused view class can no longer be dropped.

## Pros

- **The server part reads like Cloudflare's own DO** (methods, `alarm()`, `fetch()`), the form
  agents and Cloudflare's docs know. `#private` helpers are unreachable over RPC by construction,
  which `defineServer` objects cannot express.
- **Typed stored state** (`@stored() accessor count = 0`) removes `kv.get<number>("count") ?? 0`
  noise and its untyped keys; the build can list keys for migrations.
- **Keyed instances as classes** make fsm-process's directory/run split explicit and typed
  (`Remote<FsmRun>` instead of `Remote<ServerMethods>` with `?.` and casts).
- **Static workflows** keep U55 in one form (no `bindings.workflows` class list), typed
  `jobs.start(HelloServer.greetLater, …)` instead of the string name.
- **The halves link only by type** (`import type HelloServer`), fixing pain point 7.
- **Manifest without a fake link:** class definitions carry the metadata; constructing is not
  needed (U65, U71).
- `api.ts` and consumers untouched: the change is local to implementation files.

## Cons

- **Not smaller.** ≈302 vs 350 lines, almost all of the gain from ADR point 5 and `@stored`; the
  runtime half is the same length. The human's goal ("as small as possible") is barely served.
- **Annotations where the function form infers:** every command (`In<typeof Greet>`), provider
  handle, view `load` and action.
- **More concepts, not fewer:** class, base class, decorator, accessor, static vs instance,
  metadata, per-call `this`; on top of tokens, schemas and A2UI, which all stay.
- **Footguns:** state on a runtime class's fields (shared by every caller, lost at each
  re-assembly); plain or arrow fields on a server class (lost per call, or no envelope); a view
  calling a command method directly, skipping access and validation; `@stored` keys renamed with
  the field.
- **Agents' priors are the legacy dialect** (NestJS, Angular, TypeORM: `experimentalDecorators`,
  parameter decorators, `reflect-metadata`). Agents will write `@Inject()` parameters and
  `emitDecoratorMetadata` configs that don't exist in standard decorators.
- **Toolchain dependency** on decorator lowering and a polyfill, for a notation the platform does
  not otherwise need.
- Pain points 2 (id repeated in every key), 4 (command at two sites) and 6 (schema wrapping) are
  untouched; 9 (side-effect registration, ownership checks of extension points) too.

## Risks and open questions

1. **Oxc/rolldown stage-3 lowering** on tsdown 0.23 / rolldown 1.5: verify first; if absent, the
   whole runtime-half design waits on it or adds esbuild/SWC/Babel to every fragment's build.
2. **Per-call `this`** in the server class: is the `Object.create(instance)` per-call object
   acceptable, or should per-call members stay a `ctx` parameter (which removes much of the
   class's appeal)? `AsyncContext` would solve it cleanly, but not before it ships in V8 and
   browsers.
3. **Keyed kinds:** record the kind in the key registry, or encode it in the key? One kind per
   fragment needs neither.
4. **Static manifest:** refuse non-literal decorator options so the manifest can be read from the
   AST, or accept build-time evaluation (needs an isolate for third-party builds, #211)?
5. **`@stored` with objects:** `this.placed.push(x)` mutates a fresh copy and doesn't persist;
   only reassignment does. Require `readonly` types for stored arrays and objects?
6. **Concurrency of `@stored`:** synchronous kv inside the DO keeps read-modify-write atomic
   between awaits, as today; any `await` between read and write is as unsafe as today.
7. Does a runtime class instance per assembly cost more than today's `contributes` array? Likely
   not measurable, but the app runtime constructs every installed fragment's class at each wake
   unless construction is deferred to first use (U67 allows it).

## Verdict

| Criterion | Score (1–10, 10 best) | Why |
|---|---|---|
| Simplicity | 4 | familiar shape but no shorter; annotations, decorator semantics, per-call `this` |
| Feature coverage | 8 | every U-id covered, several differently, none lost |
| Dynamic loading / catalog fit | 7 | metadata at class definition, no fake link; still evaluation, plus polyfill and lowering |
| Migration cost (10 = cheap) | 3 | 36 fragments rewritten into a new shape, a toolchain change, new lint rules, new skills |

**Do not adopt classes and decorators for the runtime half**: they rename the current
declarations without making them smaller, and cost inference, a toolchain risk and new footguns.
**Keep two ideas for the comparison**, independent of decorators: (a) a server part may be a class
extending `FragmentServer` with its own keyed classes (`this.instance(FsmRun, key)`, typed), which
helps fsm-process-like fragments and mirrors Cloudflare's DO; (b) typed stored fields
(`this.state("count", 0)` works without decorators) and Workflows referenced by value rather than
by name. Both can be added to the function API as options without a migration of every fragment.
