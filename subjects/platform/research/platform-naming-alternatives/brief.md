# Brief: name and organize the modules of an extensible web platform

You know nothing about this platform except what is written here. Do not look for its source code.

## The situation

An open-source platform for building extensible applications that run in the browser, with
optional server parts that run on Cloudflare-style Workers / Durable Objects, on Node, or on
workerd-compatible hosts. Everything is TypeScript, published as npm packages under one npm scope
(say `@acme/`). Code lives in several git repositories ("projects"); each is a pnpm monorepo with
several packages. Projects are layered: low-level libraries (a file-system abstraction over many
storages, state machines, an in-process command bus, logging, ids) live in lower projects; this
platform is a middle layer; applications sit on top.

Constraints:
- A name published on npm is expensive to change (deprecation, every consumer migrates). Names not
  yet published are free to change.
- UI code is React, with one shared component kit (shadcn-based) loaded once for all UI parts
  through an import map. Non-UI code must stay React-free and portable across browser, Node and
  Workers.
- The platform distinguishes three levels, as Eclipse does:
  - **Installable unit** (like an Eclipse plug-in / OSGi bundle): the unit of installation,
    versioning and upgrade. It has a manifest (id, version, dependencies), declares extension points
    and contributes extensions to other units' points, declares commands, settings schemas and
    localization bundles, and may have a client part (UI, runs in the browser shell, may use React)
    and a server part (runs on a host). Units are packed into archives, listed in catalogs,
    installed into a user's profile with consent, upgraded with data migrations, and removed.
  - **Feature** (like an Eclipse feature): a coherent set of installable units plus the libraries
    they wrap, released together (for example "files workbench" = explorer + editors + storages).
  - **Application**: a definition — brand, the baseline set of units/features with version ranges,
    the initial layout — booted by a generic application shell. Applications contain little or no
    code of their own.
- Plain **libraries** (npm packages with no manifest) also exist: units are thin wrappers over
  libraries, and libraries can be used without the platform.

## The modules (functional description only)

### A. Runtime foundation (libraries)
1. **Loader / registry.** Parses and validates unit manifests, orders units by dependency, installs,
   upgrades (with migrations and rollback), removes, and routes extensions to extension points. Has
   no extension points of its own. React-free, portable.
2. **Unit client API.** The tiny API that a unit's UI part imports: call commands, read
   contributions, shared view types. No dependencies.
3. **Unit tooling.** Validates manifests, builds a unit and packs it into an archive; a Node-only
   part drives the bundler. Used by unit authors and CI.
4. **Server-part hosts.** Run units' server parts: one for Cloudflare-compatible runtimes (one
   Durable Object per unit), one for Node that also runs long scripts as jobs.
5. **Application shell.** Boots an application: in the browser (import map, ServiceWorker, loading
   units from a catalog, the vault unlock screen) and on Node (dev server, building an
   application).

### B. System units (reserved ids, always installed, shipped with the platform; 13 of them)
Each is an installable unit with a React-free model and a UI part:
1. Declarative UI: renders a standard agent-to-UI protocol (A2UI) with a component catalog.
2. Agents: AI agents, exposing commands as agent tools and over MCP.
3. Appearance: themes and visual tokens.
4. Commands: the one command model (declared in OpenAPI; exposed in process, over RPC, HTTP, MCP,
   to agents, as queued tasks).
5. Unit management: catalog, install/upgrade/remove UI, consent.
6. Device services: clipboard, file and directory pickers, URL state.
7. Localization: bundles and language selection.
8. Profile: the user's stored state on a host, with an encrypted vault for secrets.
9. Security: permissions and consent.
10. Settings: settings schemas contributed by units, values, the settings window.
11. Tasks: a durable task queue, subscriptions, jobs.
12. Workbench: the docked window layout and the "views" extension point.
13. Workspace (new): owns the user's workspace — see C.

### C. The high-level API ("porcelain", new — the main way everything works with the platform)
- **Workspace**: one per user identity. Gives access to projects and resources, filtered by what the
  user may see. Global user-facing services hang off it: settings, vault, access rights, commands,
  localization.
- **Project**: a declared root folder on any storage, with natures (what kind of project it is),
  builders (incremental builds), indexes (search, symbols) and history (git).
- **Resource**: one file, with typed views through adapters contributed by units: the same `.ts`
  file as text, JavaScript, an AST, markdown, minified JS; a PNG as a resized JPG or as metadata
  JSON. Addressed by URIs such as `workspace://john`, `project://foo`,
  `resource://foo/src/a.ts`, `resource+markdown://foo/src/a.ts`,
  `resource+image://foo/pic.png?w=320`.
- **Resource model** underneath: resource URIs, a mount table composing several storages (browser
  storage, S3, remote peers) into one file system, the contract a storage type implements, a MIME
  type table, byte streams.
- **React bindings** for the porcelain: hooks to get the workspace, a project, a resource, an
  adapter.

### D. Shared UI
1. The component kit (shadcn-based React components) used by every UI part.

### E. Features (each a set of units plus their libraries; expected to live in their own repositories)
1. **Files workbench**: an explorer unit (tree, file panels, properties, file commands, and
   extension points for editors, file types and storage types), editor units (plain text, markdown,
   rich text, image viewer) and a storage unit (S3). Libraries: the explorer's UI state model; the
   tree/panel React components; editor React components.
2. **Version control**: a real git repository per project, remotes over HTTP and peer connections,
   credentials in the vault.
3. **Web apps**: preview and serve web applications built from projects.

### F. Applications (demos and a starter)
An AI assistant (chat, planner, model proxy), a notes app, a notebook sandbox, the files app, and a
minimal template app that others copy.

### G. Legacy generation
An older generation of the same ideas is still published and used by two external applications: an
earlier loader, an earlier shell and dock, a JSON-based declarative UI (replaced by A2UI), a
settings dialog, inline editors, host commands, and an earlier, simpler workspace model. It must be
retired without breaking those consumers.

## Your task

Propose, from first principles and from what large ecosystems do (take inspiration where it fits:
Eclipse/OSGi/p2, VS Code, JetBrains IntelliJ Platform, Android/Jetpack, Apple frameworks and
bundles, Angular, Nx, Rust crates, Kubernetes, any other):

1. **Principles**: the 5–10 rules your scheme follows, each with the reason.
2. **Naming convention**: npm package names (libraries, installable units, features, applications,
   React bindings, runtime-specific parts, tooling), installable-unit ids, feature ids, application
   ids, and URI schemes if you'd change them. Give the grammar and examples.
3. **Code organization**: the repositories (which modules go together, which get their own), the
   top-level folders of each repository, and the inside of a library, an installable unit, a
   feature and an application.
4. **How a feature is represented** (a manifest? a package? only a repository?) and how an
   application references units and features.
5. **The full mapping**: a table with one row per module of A–G above: your name, repository,
   folder.
6. **The legacy generation**: how to retire it under your scheme.
7. **Inspirations**: what you took from which ecosystem and why; what you deliberately rejected.
8. **Pros and cons** of your scheme, honestly.

Write the proposal in Markdown to the file named in your instructions. Keep it under ~350 lines.
Report back the file path and a 10-line summary of the scheme's distinctive choices.
