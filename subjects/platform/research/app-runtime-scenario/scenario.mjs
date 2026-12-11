// A simulated app runtime: one "Durable Object" that defines a workspace, activates three fragments,
// exposes itself to them, and lets them declare adapters on Workspace / Project / Resource.
// Plain Node (>= 18), no dependencies:  node scenario.mjs
//
// Throwaway design sketch for statewalker/statewalker-root#715 / #703. Names follow GLOSSARY.md
// (App runtime, Runtime configuration, Fragment instance). Nothing here is platform code.

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 1. workspace.core: notions only. No DOs, no fragments, no storage. Usable on its own.
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** A typed adapter token: a string id at runtime, a type at compile time. */
export const defineAdapter = (id) => Object.freeze({ id });

/**
 * Where adapters come from. The workspace knows only this interface; the app runtime fills it.
 * provide(target, token) returns an adapter instance or undefined.
 */
class Adaptable {
  #cache = new Map();
  constructor(parent, providers) {
    this.parent = parent;
    this.providers = providers;
  }
  /** Synchronous lookup on this object, cached per object; undefined when nobody provides it. */
  getAdapter(token) {
    if (this.#cache.has(token.id)) return this.#cache.get(token.id);
    const value = this.providers.provide(this, token);
    if (value !== undefined) this.#cache.set(token.id, value);
    return value;
  }
  requireAdapter(token) {
    const value = this.getAdapter(token);
    if (value === undefined) throw new Error(`No adapter ${token.id} on ${this}`);
    return value;
  }
  /** Walks up: resource → project → workspace (used for scoped services such as settings). */
  findAdapter(token) {
    return this.getAdapter(token) ?? this.parent?.findAdapter(token);
  }
  invalidate() {
    this.#cache.clear();
  }
}

class Workspace extends Adaptable {
  kind = "workspace";
  #projects = new Map();
  constructor(id, providers) {
    super(undefined, providers);
    this.id = id;
    this.uri = `workspace://${id}`;
  }
  declareProject(name, root) {
    const project = new Project(this, name, root, this.providers);
    this.#projects.set(name, project);
    return project;
  }
  getProject(name) {
    return this.#projects.get(name);
  }
  get projects() {
    return [...this.#projects.values()];
  }
  /** resource://<project>/<path>, project://<name>, workspace://<id> */
  resolve(uri) {
    const u = new URL(uri);
    if (u.protocol === "workspace:") return this;
    const project = this.getProject(u.host);
    if (!project) return undefined;
    if (u.protocol === "project:") return project;
    if (u.protocol === "resource:") return project.getResource(decodeURIComponent(u.pathname.slice(1)));
  }
  invalidateAll() {
    this.invalidate();
    for (const p of this.projects) p.invalidateAll();
  }
  toString() {
    return this.uri;
  }
}

class Project extends Adaptable {
  kind = "project";
  #resources = new Map();
  constructor(workspace, name, root, providers) {
    super(workspace, providers);
    this.workspace = workspace;
    this.name = name;
    this.root = root; // where it lives on the mounts; opaque to the workspace
    this.uri = `project://${name}`;
  }
  getResource(path) {
    let r = this.#resources.get(path);
    if (!r) this.#resources.set(path, (r = new Resource(this, path, this.providers)));
    return r;
  }
  invalidateAll() {
    this.invalidate();
    for (const r of this.#resources.values()) r.invalidate();
  }
  toString() {
    return this.uri;
  }
}

class Resource extends Adaptable {
  kind = "resource";
  constructor(project, path, providers) {
    super(project, providers);
    this.project = project;
    this.path = path;
    this.uri = `resource://${project.name}/${path}`;
  }
  get name() {
    return this.path.split("/").pop();
  }
  toString() {
    return this.uri;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 2. The host's catalog: fragment code available on this host. Each fragment is a module whose
//    default export is init(runtime) → cleanup. A fragment publishes its own adapter tokens and
//    command types as its public part (`exports`), which other fragments import.
// ─────────────────────────────────────────────────────────────────────────────────────────────

// ── Fragment "files": storage access, the base everything else adapts from ──────────────────
const Files = {
  /** resource adapter: text content of a file */
  FileContent: defineAdapter("org.statewalker.fragment-files/FileContent"),
  /** project adapter: list the project's files */
  Folder: defineAdapter("org.statewalker.fragment-files/Folder"),
};

const filesFragment = {
  id: "org.statewalker.fragment-files",
  exports: Files,
  init(rt) {
    const store = rt.storage; // the app runtime's mounts (simulated: a key/value file store)
    const offs = [
      rt.adapters.register({
        token: Files.FileContent,
        level: "resource",
        create: (res) => ({
          read: () => store.get(`file:${res.project.root}/${res.path}`) ?? "",
          write: (text) => {
            store.put(`file:${res.project.root}/${res.path}`, text);
            rt.events.emit("resource-changed", res);
          },
        }),
      }),
      rt.adapters.register({
        token: Files.Folder,
        level: "project",
        create: (project) => ({
          list: () =>
            store
              .keys(`file:${project.root}/`)
              .map((k) => project.getResource(k.slice(`file:${project.root}/`.length))),
        }),
      }),
      rt.commands.register("files/write", ({ uri, text }) =>
        rt.workspace.resolve(uri).requireAdapter(Files.FileContent).write(text),
      ),
      rt.commands.register("files/read", ({ uri }) =>
        rt.workspace.resolve(uri).requireAdapter(Files.FileContent).read(),
      ),
    ];
    return () => offs.forEach((off) => off());
  },
};

// ── Fragment "markdown": adapts any *.md resource, using the files fragment's adapter ────────
const Md = {
  /** resource adapter, only for *.md */
  Markdown: defineAdapter("org.statewalker.fragment-markdown/Markdown"),
};

const markdownFragment = {
  id: "org.statewalker.fragment-markdown",
  requires: ["org.statewalker.fragment-files"],
  exports: Md,
  init(rt) {
    const offs = [
      rt.adapters.register({
        token: Md.Markdown,
        level: "resource",
        when: (res) => res.path.endsWith(".md"),
        create: (res) => {
          const content = res.requireAdapter(Files.FileContent); // ← another fragment's adapter
          const lines = () => content.read().split("\n");
          return {
            outline: () => lines().filter((l) => l.startsWith("#")).map((l) => l.replace(/^#+\s*/, "")),
            todos: () =>
              lines()
                .map((l) => l.match(/^- \[( |x)\] (.*)$/))
                .filter(Boolean)
                .map(([, done, text]) => ({ text, done: done === "x" })),
            toHtml: () =>
              lines()
                .map((l) => (l.startsWith("# ") ? `<h1>${l.slice(2)}</h1>` : l && `<p>${l}</p>`))
                .join(""),
          };
        },
      }),
      rt.commands.register("markdown/outline", ({ uri }) =>
        rt.workspace.resolve(uri).requireAdapter(Md.Markdown).outline(),
      ),
    ];
    return () => offs.forEach((off) => off());
  },
};

// ── Fragment "todos": a project and a workspace view built from the two fragments above ───────
//    It keeps its own state (a "done" counter) in its fragment instance's storage.
const Todos = {
  /** project adapter: open todos in the project's markdown files */
  ProjectTodos: defineAdapter("org.statewalker.fragment-todos/ProjectTodos"),
  /** workspace adapter: todos across all projects */
  WorkspaceTodos: defineAdapter("org.statewalker.fragment-todos/WorkspaceTodos"),
};

const todosFragment = {
  id: "org.statewalker.fragment-todos",
  requires: ["org.statewalker.fragment-files", "org.statewalker.fragment-markdown"],
  exports: Todos,
  init(rt) {
    const own = rt.instanceStorage(todosFragment.id); // the fragment instance's own data
    const offs = [
      rt.adapters.register({
        token: Todos.ProjectTodos,
        level: "project",
        create: (project) => ({
          open: () =>
            project
              .requireAdapter(Files.Folder)
              .list()
              .flatMap((res) => {
                const md = res.getAdapter(Md.Markdown); // undefined for non-markdown files
                return md ? md.todos().filter((t) => !t.done).map((t) => ({ ...t, uri: res.uri })) : [];
              }),
        }),
      }),
      rt.adapters.register({
        token: Todos.WorkspaceTodos,
        level: "workspace",
        create: (ws) => ({
          open: () => ws.projects.flatMap((p) => p.requireAdapter(Todos.ProjectTodos).open()),
          completedCount: () => own.get("completed") ?? 0,
        }),
      }),
      rt.commands.register("todos/complete", async ({ uri, text }) => {
        const res = rt.workspace.resolve(uri);
        const before = await rt.commands.call("files/read", { uri }); // via commands, not imports
        await rt.commands.call("files/write", { uri, text: before.replace(`- [ ] ${text}`, `- [x] ${text}`) });
        own.put("completed", (own.get("completed") ?? 0) + 1);
        return res.project.requireAdapter(Todos.ProjectTodos).open().length;
      }),
    ];
    return () => offs.forEach((off) => off());
  },
};

const catalog = new Map([filesFragment, markdownFragment, todosFragment].map((f) => [f.id, f]));

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 3. The app runtime "Durable Object". It owns persistent storage (simulated), the runtime
//    configuration, and — while active — the live Workspace. It passes ITSELF to every fragment.
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Simulated DO storage: survives sleep, unlike everything else in the object. */
class DurableStorage {
  #m = new Map();
  constructor(prefix = "", backing) {
    this.prefix = prefix;
    this.#m = backing ?? this.#m;
  }
  get(k) {
    return structuredClone(this.#m.get(this.prefix + k));
  }
  put(k, v) {
    this.#m.set(this.prefix + k, structuredClone(v));
  }
  delete(k) {
    this.#m.delete(this.prefix + k);
  }
  keys(start = "") {
    return [...this.#m.keys()].filter((k) => k.startsWith(this.prefix + start)).map((k) => k.slice(this.prefix.length)).sort();
  }
  scoped(prefix) {
    return new DurableStorage(this.prefix + prefix, this.#m);
  }
}

/** Adapter providers contributed by fragments; the workspace sees only `provide`. */
class AdapterRegistry {
  #entries = [];
  constructor(onChange) {
    this.onChange = onChange;
  }
  register(entry) {
    this.#entries.push(entry);
    this.onChange();
    return () => {
      this.#entries = this.#entries.filter((e) => e !== entry);
      this.onChange();
    };
  }
  provide(target, token) {
    const match = this.#entries
      .filter((e) => e.token.id === token.id && e.level === target.kind && (!e.when || e.when(target)))
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0];
    return match?.create(target);
  }
}

class CommandRegistry {
  #handlers = new Map();
  constructor(log) {
    this.log = log;
  }
  register(id, handler) {
    this.#handlers.set(id, handler);
    return () => this.#handlers.delete(id);
  }
  async call(id, input) {
    const h = this.#handlers.get(id);
    if (!h) throw new Error(`No command ${id}`);
    this.log(`  ⇢ command ${id} ${JSON.stringify(input)}`);
    return h(input);
  }
}

class Events {
  #l = new Map();
  on(t, f) {
    (this.#l.get(t) ?? this.#l.set(t, new Set()).get(t)).add(f);
    return () => this.#l.get(t).delete(f);
  }
  emit(t, v) {
    for (const f of this.#l.get(t) ?? []) f(v);
  }
}

class AppRuntime {
  // In-memory state: lost on sleep.
  workspace = undefined;
  #cleanups = new Map();

  constructor(id, storage, host) {
    this.id = id; // e.g. "john-smith/notes"
    this.state = storage; // DO storage
    this.host = host;
  }

  // Durable state ───────────────────────────────────────────────────────────────────────────
  get config() {
    return this.state.get("runtime-configuration");
  }
  /** created: from an application template (referenced, not copied) or blank. */
  create(application) {
    this.state.put("runtime-configuration", {
      application: { id: application.id, version: application.version },
      fragments: application.baseline, // ids; a real one stores ranges + pinned versions
      projects: { notes: "/mnt/notes", work: "/mnt/work" },
    });
    for (const [path, text] of Object.entries(application.seed ?? {})) this.state.put(`file:${path}`, text);
  }
  /** What fragments see as their files storage (the runtime's mounts). */
  get storage() {
    return this.state.scoped("");
  }
  /** One fragment instance's own data. Simulated as a scope; in the design a DO `<id>/<fragment>`. */
  instanceStorage(fragmentId) {
    return this.state.scoped(`instance:${this.id}/${fragmentId}:`);
  }

  // Active state ────────────────────────────────────────────────────────────────────────────
  /** Called on the first request after creation or after sleep. */
  wake() {
    if (this.workspace) return;
    this.host.log(`☀ wake ${this.id}`);
    this.events = new Events();
    this.commands = new CommandRegistry(this.host.log);
    this.adapters = new AdapterRegistry(() => this.workspace?.invalidateAll());
    this.workspace = new Workspace(this.id, this.adapters);
    for (const [name, root] of Object.entries(this.config.projects)) this.workspace.declareProject(name, root);
    for (const id of order(this.config.fragments)) this.#activate(id);
    this.events.on("resource-changed", (res) => res.project.invalidateAll()); // caches follow content
  }
  #activate(id) {
    const fragment = this.host.catalog.get(id);
    this.#cleanups.set(id, fragment.init(this)); // ← the runtime passes ITSELF
    this.host.log(`  + ${id}`);
  }
  /** The runtime evicted us: in-memory state is gone; storage stays. */
  sleep() {
    this.host.log(`☾ sleep ${this.id}`);
    for (const off of [...this.#cleanups.values()].reverse()) off();
    this.#cleanups.clear();
    this.workspace = this.commands = this.adapters = this.events = undefined;
  }
  /** Install or remove a fragment at runtime (persisted in the configuration). */
  addFragment(id) {
    const c = this.config;
    this.state.put("runtime-configuration", { ...c, fragments: [...c.fragments, id] });
    this.#activate(id);
  }
  removeFragment(id) {
    const dependants = this.config.fragments.filter((f) => this.host.catalog.get(f).requires?.includes(id));
    if (dependants.length) throw new Error(`${id} is required by ${dependants.join(", ")}`);
    this.#cleanups.get(id)?.();
    this.#cleanups.delete(id);
    const c = this.config;
    this.state.put("runtime-configuration", { ...c, fragments: c.fragments.filter((f) => f !== id) });
    this.host.log(`  − ${id}`);
  }

  // The DO's fetch/RPC entry: every request wakes it first.
  async request(fn) {
    this.wake();
    return fn(this.workspace, this.commands);
  }
}

/** Topological order by `requires`. */
function order(ids) {
  const out = [];
  const visit = (id) => {
    if (out.includes(id)) return;
    for (const r of catalog.get(id).requires ?? []) visit(r);
    out.push(id);
  };
  ids.forEach(visit);
  return out.filter((id) => ids.includes(id));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4. The scenario.
// ─────────────────────────────────────────────────────────────────────────────────────────────

const log = (...a) => console.log(...a);
const host = { catalog, log };
const application = {
  id: "org.statewalker.app.notes",
  version: "1.0.0",
  baseline: ["org.statewalker.fragment-files", "org.statewalker.fragment-markdown"],
  seed: {
    "/mnt/notes/readme.md": "# Notes\n## Today\n- [ ] buy milk\n- [x] call Bob\n- [ ] write ADR",
    "/mnt/notes/logo.png": "<binary>",
    "/mnt/work/plan.md": "# Plan\n- [ ] ship prototype",
  },
};

const storage = new DurableStorage(); // the DO's storage, owned by the runtime (workerd / CellB)
const rt = new AppRuntime("john-smith/notes", storage, host);

log("1. Create the app runtime from an application template");
rt.create(application);
log("   configuration:", JSON.stringify(rt.config));

log("\n2. First request: the runtime wakes, builds the workspace, activates fragments");
await rt.request(async (ws) => {
  const readme = ws.resolve("resource://notes/readme.md");
  log("   outline (Markdown adapter over FileContent):", readme.requireAdapter(Md.Markdown).outline());
  log("   logo.png has a Markdown adapter?", ws.resolve("resource://notes/logo.png").getAdapter(Md.Markdown));
  log("   todos fragment not installed → ProjectTodos:", ws.getProject("notes").getAdapter(Todos.ProjectTodos));
});

log("\n3. Install the todos fragment at runtime: it enhances projects and the workspace");
rt.addFragment("org.statewalker.fragment-todos");
await rt.request(async (ws, commands) => {
  log("   project todos:", ws.getProject("notes").requireAdapter(Todos.ProjectTodos).open().map((t) => t.text));
  log("   workspace todos:", ws.requireAdapter(Todos.WorkspaceTodos).open().map((t) => t.text));
  const left = await commands.call("todos/complete", { uri: "resource://notes/readme.md", text: "buy milk" });
  log("   open todos left in notes:", left);
  log("   outline still served, content changed:", await commands.call("markdown/outline", { uri: "resource://notes/readme.md" }));
});

log("\n4. Idle: the runtime evicts the DO; in-memory workspace and registrations are gone");
rt.sleep();
log("   workspace after sleep:", rt.workspace);

log("\n5. Next request (a client attaches, an alarm, an agent): wake re-activates from the configuration");
await rt.request(async (ws) => {
  const todos = ws.requireAdapter(Todos.WorkspaceTodos);
  log("   workspace todos after wake:", todos.open().map((t) => `${t.text} (${t.uri})`));
  log("   completed counter kept in the todos instance's storage:", todos.completedCount());
});

log("\n6. Remove fragments");
try {
  rt.removeFragment("org.statewalker.fragment-markdown");
} catch (e) {
  log("   refused:", e.message);
}
rt.removeFragment("org.statewalker.fragment-todos");
await rt.request(async (ws) => {
  log("   WorkspaceTodos after removal:", ws.getAdapter(Todos.WorkspaceTodos));
  log("   Markdown still there:", ws.resolve("resource://work/plan.md").requireAdapter(Md.Markdown).outline());
});
log("   stored configuration:", JSON.stringify(rt.config.fragments));
