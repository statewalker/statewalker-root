# App runtime scenario: a workspace built by fragments through adapters

Map [statewalker-root#715](https://github.com/statewalker/statewalker-root/issues/715), with the
porcelain ticket [#703](https://github.com/statewalker/statewalker-root/issues/703); 2026-12-11. A
throwaway simulation, asked for by the human: an app runtime initializes a workspace, exposes
**its own instance** to two or three fragments, and the fragments declare adapters on Workspace,
Project and Resource and use each other's adapters. The terms are those of `GLOSSARY.md`.

Run it: `node app-runtime-scenario/scenario.mjs` (Node 18 or later, no dependencies). The code is
[app-runtime-scenario/scenario.mjs](app-runtime-scenario/scenario.mjs). It is a design sketch, not
platform code.

## What is in the file

1. **`workspace.core`, notions only**:
   - `defineAdapter(id)` tokens;
   - `Workspace`, `Project` and `Resource`, each with a synchronous, cached `getAdapter` / `requireAdapter`, and a `findAdapter` that walks up to the parents;
   - URI resolving (`workspace://`, `project://`, `resource://<project>/<path>`).

   It knows nothing of Durable Objects or fragments. It sees adapter providers only through a single `provide(target, token)` interface.
2. **The host's catalog**: three fragments, each a module whose `init(runtime)` returns a cleanup. Each one publishes its adapter tokens as its public part.
   - **files**: the `FileContent` resource adapter and the `Folder` project adapter over the app runtime's storage, plus the commands `files/read` and `files/write`.
   - **markdown**: the `Markdown` resource adapter, only for `*.md`, built on the files fragment's `FileContent`, plus the command `markdown/outline`.
   - **todos**: the `ProjectTodos` project adapter (built from `Folder` and `Markdown`) and the `WorkspaceTodos` workspace adapter, plus the command `todos/complete`. That command chains `files/read` and `files/write` through the command registry, not through imports. The fragment keeps a counter in its own fragment instance's storage.
3. **The app runtime "DO"**:
   - Its persistent storage holds the runtime configuration (the template it references, the fragments and the projects), the files, and the fragment instances' data.
   - On the first request it **wakes**: it builds the workspace and calls each fragment's `init(this)` in `requires` order. Fragments use `runtime.workspace`, `runtime.adapters`, `runtime.commands`, `runtime.events`, `runtime.storage` and `runtime.instanceStorage(id)`.
   - **Sleep** drops everything in memory. Installing and removing fragments are persisted in the configuration, and removal is refused while another fragment requires the fragment.

## What the run shows

- An adapter appears only where it applies. `logo.png` has no `Markdown`, and `ProjectTodos` is undefined until the todos fragment is installed. Callers test with `getAdapter`, and nobody catches errors.
- **Enhancement**: once the todos fragment is installed, projects and the workspace gain new aspects. They are built on the adapters of two other fragments, and neither of those fragments was changed.
- **Commands across fragments**: `todos/complete` → `files/read` → `files/write`. The write emits `resource-changed`, which drops the cached adapters of that project.
- **Sleep and wake**: after sleep the workspace is gone. The next request rebuilds it from the stored configuration, the three fragments register again, the edited file is read back, and the todos instance's counter is still 1.
- **Remove**: removing markdown is refused while todos requires it. Once todos is removed, `WorkspaceTodos` is undefined again and Markdown keeps working.

## Simplifications to keep in mind

- **Eager activation.** The scenario activates every fragment on wake (variant A of #720). The recommended default is lazy stand-ins registered from stored contribution snapshots ([do-active-runtime-prototypes](do-active-runtime-prototypes.md)). The adapter registry here would take a stand-in entry whose `create` loads the fragment on first use.
- **Everything runs in one object.** Fragment instance storage is a prefixed scope of the app runtime's storage. In the design, each instance is its own DO, `<app runtime>/<fragment>`, called through its entrypoint with cloneable values. An adapter whose provider lives in that DO is then a proxy over its commands (adapters inside a process, commands across processes).
- **Fragments get the whole runtime object.** That is the human's premise for this scenario. The open question for the wiring contract (#719) is whether fragments get the runtime itself, or a narrowed context per fragment that records what each one registered and what it may reach (its own instance storage only, access filters per user).
- **No identity, access filtering, settings scopes or versions**: see #722, #703 Q15 and #721.
