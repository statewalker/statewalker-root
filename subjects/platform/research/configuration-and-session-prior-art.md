# How do other systems keep a persistent workspace configuration and run it as a session?

Research for [statewalker-root#717](https://github.com/statewalker/statewalker-root/issues/717),
part of the map [statewalker-root#715](https://github.com/statewalker/statewalker-root/issues/715)
(runtime configurations, sessions and fragment instances as Durable Objects), 2026-12-11.
Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Question

The map's model (#715, Notes): an **application** is a template that creates **runtime
configurations**; a runtime configuration is a Durable Object that defines one workspace (mounts,
projects, access filters, settings, vault, l10n, references to its fragments) and is stored like a
VS Code `.code-workspace` file; a **session** is a configuration while it is active; each fragment
it uses runs as one **fragment instance** Durable Object per (configuration, fragment).

For VS Code (workspaces, Memento, activation, Remote / Codespaces), Eclipse Che (devfiles,
DevWorkspaces), Theia Cloud, JetBrains Gateway and the Cloudflare Agents SDK: what does the
configuration hold, how is a session created from a template, how are extensions activated for it,
how is state split between global and workspace scope, and what happens on sleep and wake?

## Sources

The documentation sites (`code.visualstudio.com`, `eclipse.dev/che`, `jetbrains.com`,
`developers.cloudflare.com`) and the GitHub API were not reachable from the session, so every
source was read as a raw file from its GitHub repository at the default branch on 2026-12-11 (no
commit hashes). These are the repositories the documentation sites are built from, or the source
code itself.

- **VS Code**, [microsoft/vscode](https://github.com/microsoft/vscode):
  [`src/vscode-dts/vscode.d.ts`](https://raw.githubusercontent.com/microsoft/vscode/main/src/vscode-dts/vscode.d.ts)
  (`ExtensionContext`, `Memento`, `workspace.workspaceFile`),
  [`src/vs/platform/workspaces/node/workspaces.ts`](https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/platform/workspaces/node/workspaces.ts)
  (workspace identifiers). [microsoft/vscode-docs](https://github.com/microsoft/vscode-docs):
  [`docs/editing/workspaces/workspaces.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/editing/workspaces/workspaces.md),
  [`multi-root-workspaces.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/editing/workspaces/multi-root-workspaces.md),
  [`api/references/activation-events.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/references/activation-events.md),
  [`api/references/contribution-points.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/references/contribution-points.md),
  [`api/get-started/extension-anatomy.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/get-started/extension-anatomy.md),
  [`api/advanced-topics/extension-host.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/advanced-topics/extension-host.md),
  [`api/advanced-topics/remote-extensions.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/advanced-topics/remote-extensions.md),
  [`docs/configure/extensions/extension-marketplace.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/configure/extensions/extension-marketplace.md),
  [`docs/configure/settings-sync.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/configure/settings-sync.md),
  [`docs/remote/remote-overview.md`](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/remote/remote-overview.md).
- **GitHub Codespaces and Dev Containers**, [github/docs](https://github.com/github/docs):
  [`content/codespaces/about-codespaces/understanding-the-codespace-lifecycle.md`](https://raw.githubusercontent.com/github/docs/main/content/codespaces/about-codespaces/understanding-the-codespace-lifecycle.md),
  [`deep-dive.md`](https://raw.githubusercontent.com/github/docs/main/content/codespaces/about-codespaces/deep-dive.md),
  [`setting-your-timeout-period-for-github-codespaces.md`](https://raw.githubusercontent.com/github/docs/main/content/codespaces/setting-your-user-preferences/setting-your-timeout-period-for-github-codespaces.md),
  [`data/reusables/codespaces/stopping-a-codespace.md`](https://raw.githubusercontent.com/github/docs/main/data/reusables/codespaces/stopping-a-codespace.md);
  [devcontainers/spec](https://github.com/devcontainers/spec):
  [`docs/specs/devcontainerjson-reference.md`](https://raw.githubusercontent.com/devcontainers/spec/main/docs/specs/devcontainerjson-reference.md),
  [`devcontainer-reference.md`](https://raw.githubusercontent.com/devcontainers/spec/main/docs/specs/devcontainer-reference.md).
- **Eclipse Che / DevWorkspace**, [devfile/api](https://github.com/devfile/api)
  `pkg/apis/workspaces/v1alpha2/`: [`devworkspace_types.go`](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/devworkspace_types.go),
  [`devworkspacetemplate_spec.go`](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/devworkspacetemplate_spec.go),
  [`events.go`](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/events.go),
  [`import_reference.go`](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/import_reference.go),
  [`component_plugin.go`](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/component_plugin.go),
  [`component_volume.go`](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/component_volume.go);
  [devfile/devworkspace-operator](https://github.com/devfile/devworkspace-operator):
  [`README.md`](https://raw.githubusercontent.com/devfile/devworkspace-operator/main/README.md),
  [`docs/additional-configuration.adoc`](https://raw.githubusercontent.com/devfile/devworkspace-operator/main/docs/additional-configuration.adoc),
  [`apis/controller/v1alpha1/devworkspaceoperatorconfig_types.go`](https://raw.githubusercontent.com/devfile/devworkspace-operator/main/apis/controller/v1alpha1/devworkspaceoperatorconfig_types.go);
  [eclipse-che/che-docs](https://github.com/eclipse-che/che-docs) `modules/`:
  `get-started-user/pages/starting-a-workspace-from-a-git-repository-url.adoc`,
  `develop/pages/{starting-a-workspace-from-a-raw-devfile-url, devfile-introduction, ides-in-workspaces, defining-a-common-ide, microsoft-visual-studio-code-open-source-ide, proc_preventing-workspace-idling-for-long-running-commands}.adoc`,
  `develop/partials/proc_automating-installation-of-microsoft-visual-studio-code-extensions-at-workspace-startup.adoc`,
  `administration-guide/pages/{configuring-the-storage-strategy, con_persistent-user-home}.adoc`.
- **Theia Cloud**, [eclipse-theia/theia-cloud](https://github.com/eclipse-theia/theia-cloud):
  [`README.md`](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/README.md),
  [`documentation/Architecture.md`](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/documentation/Architecture.md),
  [`node/monitor/README.md`](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/node/monitor/README.md),
  and under `java/common/org.eclipse.theia.cloud.common/src/main/java/org/eclipse/theia/cloud/common/k8s/resource/`:
  `appdefinition/AppDefinitionSpec.java`, `workspace/WorkspaceSpec.java`, `session/SessionSpec.java`.
- **JetBrains Gateway / split mode**, [JetBrains/intellij-sdk-docs](https://github.com/JetBrains/intellij-sdk-docs)
  `topics/basics/`: [`persisting_state_of_components.md`](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/persisting_state_of_components.md),
  [`plugin_structure/plugin_services.md`](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/plugin_structure/plugin_services.md),
  [`remote_development/persistent_state_in_split_mode.md`](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/remote_development/persistent_state_in_split_mode.md),
  [`remote_development/plugin_management_in_split_mode.md`](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/remote_development/plugin_management_in_split_mode.md),
  [`remote_development/modular_plugins.md`](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/remote_development/modular_plugins.md);
  [redhat-developer/devspaces-gateway-plugin `README.md`](https://raw.githubusercontent.com/redhat-developer/devspaces-gateway-plugin/main/README.md).
  The Gateway product help (`jetbrains.com/help`) is not on GitHub and was not reachable, so the
  Gateway client's own lifecycle (backend start, stop, idle) is **not covered** here.
- **Cloudflare Agents SDK and Durable Objects**, [cloudflare/agents](https://github.com/cloudflare/agents):
  [`packages/agents/README.md`](https://raw.githubusercontent.com/cloudflare/agents/main/packages/agents/README.md),
  `docs/agents/`: [`lifecycle.md`](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/lifecycle.md),
  [`state.md`](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/state.md),
  [`scheduling.md`](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/scheduling.md),
  [`routing.md`](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/routing.md),
  [`sub-agents.md`](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/sub-agents.md);
  [cloudflare/cloudflare-docs](https://github.com/cloudflare/cloudflare-docs) `production`:
  [`durable-objects/concepts/durable-object-lifecycle.mdx`](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/durable-objects/concepts/durable-object-lifecycle.mdx);
  [cloudflare/workerd](https://github.com/cloudflare/workerd):
  [`src/workerd/api/actor-state.h`](https://raw.githubusercontent.com/cloudflare/workerd/main/src/workerd/api/actor-state.h)
  (`ctx.facets`).

## Short answer

- **Everyone separates three things**, under different names: a *template* (devcontainer.json,
  devfile parent / registry stack, Theia Cloud **AppDefinition**, Codespaces template), a
  *persistent configuration instance* (`.code-workspace`, **DevWorkspace**, Theia Cloud
  **Workspace**, a stopped codespace, a named Agent), and a *running session* (an open window,
  `spec.started: true`, Theia Cloud **Session**, a running codespace, an in-memory Durable
  Object). The map's application → configuration → session matches this split.
- **Templates are referenced and overlaid, not copied.** A devfile names its `parent` and its
  `plugin` components by URI, registry id + version, or Kubernetes object, and overrides them by
  name; the DevWorkspace operator adds the editor as a *contribution* on top of the user's template.
  A Theia Cloud Workspace and Session name their AppDefinition.
- **Extensions are listed by the configuration but activated lazily by the runtime.** VS Code
  activates an extension once, on the first matching activation event; IntelliJ services load on
  first `getService()`; a Durable Object is constructed on the first call to its stub. In Che and
  Theia Cloud, "activation" is coarse: the extensions are in the container image or are installed
  from `extensions.json` at start.
- **State is split by (scope, extension).** VS Code gives each extension a `workspaceState` Memento
  per (workspace, extension), a `globalState` per (user profile, extension), a storage directory
  for each, and a separate `SecretStorage` that is never synced. IntelliJ has application-, project-
  and module-level services and settings. Che splits storage per-user, per-workspace or
  ephemeral. This keying is the map's fragment instance per (configuration, fragment), plus a
  per-user scope the map has not specified yet.
- **Sleep is an idle timeout with persisted state; wake re-runs the start hooks.** Codespaces: 30
  min idle by default (5–240), a 12 h maximum lifetime, files under `/workspaces` kept. Che: a 15 min
  `idleTimeout`, `started: false`, volumes kept unless ephemeral. Theia Cloud: an activity tracker
  with `notifyAfter` / `timeoutAfter`. A Durable Object hibernates by itself after 10 s idle when
  it can, loses its memory, and reruns its constructor and `onStart` on the next event.
- **The Agents SDK draws the boundary the map needs.** One top-level Durable Object per
  independent peer (chat, document, *session*) plus a per-user index DO (`RoutedAgents`); and
  **facets** (`ctx.facets` in workerd) for children whose code and lifecycle a parent supervises,
  with their own isolate and SQLite but no alarm of their own, sharing the parent's placement.
  A fragment instance per (configuration, fragment) fits the facet rule better than a top-level
  object **(inference)**.

| | Template | Persistent configuration | Session | Extension activation | Global / workspace state | Sleep and wake |
|---|---|---|---|---|---|---|
| VS Code | none built in (copy a `.code-workspace`) | `.code-workspace`: folders, settings, launch, tasks, extension recommendations | a window with the workspace open | `activationEvents`, once per extension host; enable/disable per workspace | `globalState` / `workspaceState` Mementos, storage URIs, `SecretStorage` | window close calls `deactivate`; Mementos persist |
| Codespaces | template repo + `devcontainer.json` (+ prebuilds) | the codespace (VM + `/workspaces`) | a running codespace | `customizations.vscode.extensions` installed at create | Settings Sync for the user; repo files for the workspace | idle timeout (30 min default), 12 h max; `postStartCommand` on each start |
| Eclipse Che | devfile `parent` / registry stack; editor as a contribution | DevWorkspace (CR): template + `started` | `started: true`, phase `Running` | editor + `.vscode/extensions.json` installed at start | PVC per-user / per-workspace / ephemeral; persistent `/home/user` | `idleTimeout` 15 m; `preStart`/`postStart`/`preStop`/`postStop` events |
| Theia Cloud | AppDefinition (image, limits, timeout) | Workspace = (app definition, user, storage) | Session (user, workspace, `lastActivity`); ephemeral when no workspace | baked into the image | storage per Workspace; none for ephemeral sessions | activity tracker `notifyAfter` / `timeoutAfter`; `minInstances` eager pool |
| JetBrains (split mode) | — (via Che or other providers) | project (`.idea/`) on the backend | a backend process + a JetBrains Client | plugins per side; content modules load where their dependencies are met; plugin sync at project open | application / project / module services; sync direction per setting | not covered by reachable sources |
| Cloudflare Agents | Agent class + `initialState` | named Durable Object (SQLite) | the object in memory | `onStart(props)` at each cold start; capabilities installed in order | per-object SQLite; per-user index DO; facets with own SQLite | hibernates after 10 s idle; alarms wake it; `keepAlive()` |

## 1. VS Code workspaces

### What the configuration holds

A workspace is "the collection of one or more folders that are opened in a VS Code window"; it
lets VS Code apply settings to those folders only, persist task and launch configurations, "store
and restore UI state associated with that workspace (for example, the files that are opened)",
and "selectively enable or disable extensions only for that workspace"
([workspaces.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/editing/workspaces/workspaces.md)).
A `.code-workspace` file holds `folders` (absolute or relative paths), workspace `settings`,
`launch` and `tasks` sections, and `extensions.recommendations`
([multi-root-workspaces.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/editing/workspaces/multi-root-workspaces.md)).
`folders` may be empty: "you can still store workspace settings and even tasks or launch
configurations in this case". Untitled workspaces exist until saved and are restored on every
restart until the user saves or deletes them.

What the file does **not** hold: which extensions are installed or enabled (only recommendations),
UI state, and extension state. Those live in the user's profile, keyed by the workspace's
identity.

### Identity

A workspace's id is the MD5 of its configuration file path; a single folder's id is the MD5 of its
path salted with the folder's inode or birth time
([`workspaces.ts`](https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/platform/workspaces/node/workspaces.ts),
`getWorkspaceIdentifier`, `getSingleFolderWorkspaceIdentifier`). So the state kept for a workspace
follows its *location*: moving the `.code-workspace` file gives it a new id **(inference from the
code)**.

### Settings scopes

Settings are layered: user < workspace (`.code-workspace`) < folder (`.vscode/settings.json`); in a
multi-root workspace "only resource (file, folder) settings are applied" from folders, and
editor-wide settings in folders are ignored
([multi-root-workspaces.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/editing/workspaces/multi-root-workspaces.md)).
Each setting declares its scope in the extension manifest: `application` (user settings only),
`machine` (user or remote settings, never synced), `machine-overridable`, `window`, `resource`,
`language-overridable`
([contribution-points.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/references/contribution-points.md)).
The *contributor* decides where a value may live, not the file that holds it.

### Extension activation

An extension declares `activationEvents` (`onCommand`, `onLanguage`, `workspaceContains:<glob>`,
`onView`, `onUri`, `onFileSystem`, `onStartupFinished`, `*`, …); `activate()` is "invoked **only
once** by VS Code when any of the specified activation events is emitted", and `deactivate()` runs
"on VS Code shutdown" or when the extension is disabled or uninstalled
([activation-events.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/references/activation-events.md),
[extension-anatomy.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/get-started/extension-anatomy.md)).
Since 1.74, contributed commands and views activate their extension without an explicit event:
the static `contributes` section of `package.json` is enough for the workbench to show them before
the code loads. The docs discourage `*`. An extension can be disabled "globally or only for your
current Workspace", which restarts the extension host
([extension-marketplace.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/configure/extensions/extension-marketplace.md)).

### State: global vs workspace

`ExtensionContext`, passed to `activate`, gives each extension
([vscode.d.ts](https://raw.githubusercontent.com/microsoft/vscode/main/src/vscode-dts/vscode.d.ts)):

- `workspaceState: Memento`: "stores state in the context of the currently opened workspace";
- `globalState: Memento & { setKeysForSync(keys) }`: state "independent of the current opened
  workspace"; only the listed keys roam with Settings Sync;
- `storageUri` (workspace-specific directory, `undefined` when no workspace is open) and
  `globalStorageUri`, for data larger than key/value pairs;
- `secrets: SecretStorage`: encrypted, "will not be synced across machines". The remote-extensions
  guide says secrets are always stored on the client side and must not go into either Memento,
  which store plaintext
  ([remote-extensions.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/advanced-topics/remote-extensions.md)).

`Memento` is `keys()`, `get(key, default?)`, `update(key, value): Thenable<void>`, values
JSON-serialisable, `undefined` deletes. So VS Code's state for one extension is keyed by
(workspace, extension) and (user profile, extension) — the same shape as the map's fragment
instance per (configuration, fragment), plus a per-user twin.

### Remote: where extensions run

There are three extension hosts: local (Node, beside the UI), web (a WebWorker) and remote (Node in
a container, SSH host, WSL or Codespace)
([extension-host.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/advanced-topics/extension-host.md)).
`extensionKind` (`["workspace"]`, `["ui"]`, or a preference order) says where an extension must
run; "workspace" extensions run where the files are. A remote extension that depends on a local
one cannot use its exported API — the two talk through commands only
([remote-extensions.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/api/advanced-topics/remote-extensions.md)).
The remote side runs a VS Code Server installed by the Remote extensions
([remote-overview.md](https://raw.githubusercontent.com/microsoft/vscode-docs/main/docs/remote/remote-overview.md)).

### Sleep and wake

Desktop VS Code has no sleep: closing the window deactivates every extension; reopening the
workspace re-runs activation events and reads the Mementos back.

## 2. GitHub Codespaces and Dev Containers

### Template and configuration

A codespace is created from a repository branch or a template; the repository is shallow-cloned
into `/workspaces` on the VM and mounted into the dev container built from `devcontainer.json`
([deep-dive.md](https://raw.githubusercontent.com/github/docs/main/content/codespaces/about-codespaces/deep-dive.md)).
`devcontainer.json` holds the image or Dockerfile, `features`, mounts, env, ports, lifecycle
commands and a `customizations` object "defined in supporting tools"; VS Code installs extensions
from `customizations.vscode.extensions`
([devcontainerjson-reference.md](https://raw.githubusercontent.com/devcontainers/spec/main/docs/specs/devcontainerjson-reference.md),
[devcontainer-reference.md](https://raw.githubusercontent.com/devcontainers/spec/main/docs/specs/devcontainer-reference.md)).

### Lifecycle hooks: template time vs user time

The spec splits setup by who it runs for
([devcontainerjson-reference.md](https://raw.githubusercontent.com/devcontainers/spec/main/docs/specs/devcontainerjson-reference.md)):

- `onCreateCommand`: first start of a new container; "cloud services can use this command when
  caching or prebuilding a container", so it "will not typically have access to user-scoped assets
  or secrets";
- `updateContentCommand`: when new content is available; re-run periodically to refresh prebuilds;
- `postCreateCommand`: "once the dev container has been assigned to a user for the first time";
  may use user secrets;
- `postStartCommand`: each start; `postAttachCommand`: each time a tool attaches;
- `waitFor`: which command a tool waits for before connecting (default `updateContentCommand`).

If one fails, the later ones are skipped.

### State

Settings Sync carries user extensions, settings, themes and keybindings into codespaces
([deep-dive.md](https://raw.githubusercontent.com/github/docs/main/content/codespaces/about-codespaces/deep-dive.md)).
Only `/workspaces` survives a rebuild; everything outside is cleared so that a rebuilt container
matches a fresh one; dotfiles and symlinks into `/workspaces` are the ways to keep more.

### Sleep and wake

A codespace stops after an idle timeout, 30 minutes by default, settable between 5 and 240
minutes, and capped by organisation policy
([timeout doc](https://raw.githubusercontent.com/github/docs/main/content/codespaces/setting-your-user-preferences/setting-your-timeout-period-for-github-codespaces.md));
file changes and terminal output count as activity. It has a maximum lifetime of 12 hours, even
while in use
([lifecycle](https://raw.githubusercontent.com/github/docs/main/content/codespaces/about-codespaces/understanding-the-codespace-lifecycle.md)).
Stopping ends all processes and keeps saved files; terminal history survives but not the visible
terminal contents; closing the browser tab does not stop it
([stopping](https://raw.githubusercontent.com/github/docs/main/data/reusables/codespaces/stopping-a-codespace.md)).
Stopped codespaces are deleted after 30 days by default. Disconnect and reconnect do not affect
running processes.

## 3. Eclipse Che and the DevWorkspace

### What the configuration holds

A **DevWorkspace** is a Kubernetes custom resource whose spec is `started: bool`, `routingClass`,
`template` (a devfile) and `contributions`; its status has an id, a main URL, a phase (`Starting`,
`Running`, `Stopping`, `Stopped`, `Failed`, `Error`) and conditions
([devworkspace_types.go](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/devworkspace_types.go)).
The template holds `parent`, `variables`, free-form `attributes`, `components` (containers,
volumes, editors and plugins), `projects`, `starterProjects`, `dependentProjects`, `commands` and
`events`, and every list merges by name or id
([devworkspacetemplate_spec.go](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/devworkspacetemplate_spec.go)).

### Session from a template

- **Parent and plugins by reference.** `parent` and `plugin` components are import references: a
  URI, a registry `id` with `registryUrl` and `version` (`latest` or semver), or a Kubernetes
  `DevWorkspaceTemplate`; overrides patch the imported content
  ([import_reference.go](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/import_reference.go),
  [component_plugin.go](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/component_plugin.go)).
- **Contributions.** "Contributions are extra Templates that are added on top of the main
  DevWorkspaceTemplate. Contributions are used to inject editors such as Visual Studio Code and
  JetBrains"
  ([operator README](https://raw.githubusercontent.com/devfile/devworkspace-operator/main/README.md)).
  The editor is chosen by the URL, by `.che/che-editor.yaml` in the repository, or by the
  instance's `defaultEditor` (che-docs `defining-a-common-ide.adoc`).
- **Creation.** Opening `<che-url>#<git-repository-url>` creates a workspace from the
  repository's `devfile.yaml`, or from a default devfile with the Universal Developer Image when
  there is none (che-docs `starting-a-workspace-from-a-git-repository-url.adoc`,
  `devfile-introduction.adoc`); a raw devfile URL works too. The devfile registry's entries are
  "samples rather than templates".
- **Lifecycle events.** `preStart`, `postStart`, `preStop`, `postStop` name commands to run
  ([events.go](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/events.go)).

### Extension activation

Code-OSS installs the extensions listed in the repository's `.vscode/extensions.json` from an Open
VSX registry at workspace start (che-docs
`proc_automating-installation-of-microsoft-visual-studio-code-extensions-at-workspace-startup.adoc`);
after that, VS Code's own activation applies.

### State

Storage is `per-user` (one PVC for all of a user's workspaces, the default), `per-workspace`, or
`ephemeral` (lost on stop); the DevWorkspace attribute `controller.devfile.io/storage-type` also
offers `async` (`emptyDir` plus a sidecar that syncs to a PVC)
([configuring-the-storage-strategy.adoc](https://raw.githubusercontent.com/eclipse-che/che-docs/main/modules/administration-guide/pages/configuring-the-storage-strategy.adoc),
[additional-configuration.adoc](https://raw.githubusercontent.com/devfile/devworkspace-operator/main/docs/additional-configuration.adoc)).
A volume component can be `ephemeral`
([component_volume.go](https://raw.githubusercontent.com/devfile/api/main/pkg/apis/workspaces/v1alpha2/component_volume.go)).
`/home/user` persists across restarts by default, seeded once from the tools image by `stow`
symlinks (che-docs `con_persistent-user-home.adoc`). User-wide secrets and config maps are mounted
into every workspace by label, optionally only at start
(`controller.devfile.io/mount-on-start`).

### Sleep and wake

The operator scales a workspace down after `idleTimeout` (default `15m`; it "requires support in
the workspace being started"), fails a start that makes no progress in `progressTimeout` (default
`5m`), and on stop either scales resources down or, with `cleanupOnStop`, deletes them; a cleanup
job can delete DevWorkspaces not started for `retainTime`
([devworkspaceoperatorconfig_types.go](https://raw.githubusercontent.com/devfile/devworkspace-operator/main/apis/controller/v1alpha1/devworkspaceoperatorconfig_types.go)).
A user-space watcher keeps a workspace awake while listed commands run (`.noidle`, che-docs
`proc_preventing-workspace-idling-for-long-running-commands.adoc`). Waking is `started: true`
again: the pod is recreated from the same template and the same volumes.

## 4. Theia Cloud

Theia Cloud has three custom resources, managed by an operator and created by a REST service
([Architecture.md](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/documentation/Architecture.md),
[README](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/README.md)):

- **AppDefinition**, "a specific type of a session": image, pull policy, port, ingress, resource
  requests and limits, bandwidth limits, `minInstances` (started eagerly without a user),
  `maxInstances`, `timeout`, `mountPath`, `monitor` (port and `activityTracker` with `timeoutAfter`
  and `notifyAfter`), and free `options`
  ([`AppDefinitionSpec.java`](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/java/common/org.eclipse.theia.cloud.common/src/main/java/org/eclipse/theia/cloud/common/k8s/resource/appdefinition/AppDefinitionSpec.java)).
- **Workspace**, "a cross-section for a specific application definition, user, and storage": name,
  label, `appDefinition`, `user`, `storage`, `options`
  ([`WorkspaceSpec.java`](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/java/common/org.eclipse.theia.cloud.common/src/main/java/org/eclipse/theia/cloud/common/k8s/resource/workspace/WorkspaceSpec.java)).
- **Session**, "a concrete session associated with a user for a given workspace": `appDefinition`,
  `user`, `workspace`, a `sessionSecret`, `options`, env vars (literal, from config maps, from
  secrets); the status carries `url`, `error`, `lastActivity`. A session with no workspace is
  **ephemeral** (`isEphemeral(workspace)` is `workspace == null || workspace.isBlank()`)
  ([`SessionSpec.java`](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/java/common/org.eclipse.theia.cloud.common/src/main/java/org/eclipse/theia/cloud/common/k8s/resource/session/SessionSpec.java)).

The operator limits active sessions per user (`--sessionsPerUser`). A session deployment is the
IDE container plus an oauth2-proxy that admits only the session's user.

**Extensions** come with the AppDefinition's image; the project's own monitor is a VS Code
extension (`.vsix`) built into the demo image, enabled by environment variables
([monitor README](https://raw.githubusercontent.com/eclipse-theia/theia-cloud/main/node/monitor/README.md)).
There is no per-workspace extension list in the resources read **(inference: per-workspace
choice is left to the IDE inside the image)**.

**Sleep and wake.** The monitor's activity tracker lets the backend ask for the user's last
activity and warn the user before the pod times out. The sources read do not say whether a timed
out session is deleted or scaled down; since Session and Workspace are separate resources, and the
storage belongs to the Workspace, a new Session on the same Workspace is the "wake"
**(inference)**.

## 5. JetBrains Gateway (split mode)

Gateway connects a local JetBrains Client (the *frontend*) to an IDE *backend* that runs next to
the code; providers such as OpenShift Dev Spaces plug in as Gateway connectors and select "a
running DevWorkspace" to connect to, over a port-forwarded tunnel
([devspaces-gateway-plugin README](https://raw.githubusercontent.com/redhat-developer/devspaces-gateway-plugin/main/README.md)).
The workspace's configuration and lifecycle then come from the provider (Che, §3).

- **Plugins per side.** A plugin is installed on the backend, the frontend or both, where its
  dependencies are satisfied. Content modules that need `intellij.platform.backend` or
  `intellij.platform.frontend` load only in that process. "When a project is opened, the frontend
  and backend plugin sets are compared", and the user is offered to install the missing ones;
  this works only for Marketplace plugins
  ([plugin_management_in_split_mode.md](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/remote_development/plugin_management_in_split_mode.md),
  [modular_plugins.md](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/remote_development/modular_plugins.md)).
- **Lazy services by scope.** Services are application-level (singleton), project-level or
  module-level, one instance per scope, "loaded on demand when a plugin calls the `getService()`",
  and disposed with their container
  ([plugin_services.md](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/plugin_structure/plugin_services.md)).
- **State scopes.** A `PersistentStateComponent` is an application- or project-level service;
  project-level values can go to the project's workspace file (`StoragePathMacros.WORKSPACE_FILE`,
  `.idea/workspace.xml`) and application-level ones to the IDE configuration directory;
  `roamingType` decides whether a setting is shared between installations
  ([persisting_state_of_components.md](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/persisting_state_of_components.md)).
  In split mode each setting declares a sync direction: `InitialFromFrontend` is the default for
  application-level settings, `InitialFromBackend` for project-level ones, and `OnlyFromFrontend` /
  `OnlyFromBackend` when only one side can interpret it
  ([persistent_state_in_split_mode.md](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/remote_development/persistent_state_in_split_mode.md)).
- **Sleep and wake:** not covered (see Sources).

## 6. Cloudflare Agents SDK and Durable Objects

### One object per agent, user or session

"Each agent has its own state, storage, and lifecycle"; an agent is a Durable Object
([agents README](https://raw.githubusercontent.com/cloudflare/agents/main/packages/agents/README.md)).
The instance name is the last URL segment (`/agents/:binding/:name`) and "each unique name gets its
own isolated agent with its own state"; the routing guide lists per-user, shared-room, global
singleton, per-session and per-document naming
([routing.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/routing.md)).
Agents must be addressed by name (`idFromName`, `getByName`); startup reads the name from
`ctx.id.name`, and an async RPC to an agent addressed by a unique id fails
([lifecycle.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/lifecycle.md)).

**Creation from a template.** The class plays the template: `initialState` is used and persisted
for a new agent; an existing agent loads its persisted state; `props` passed with
`getAgentByName(..., { props })` reach `onStart(props)`
([state.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/state.md),
[routing.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/routing.md)).

### Composition inside one object: Lifecycle capabilities

`agents/lifecycle` (stable; "most capabilities built on it are still experimental") installs into
any Durable Object and composes **capabilities** in registration order: startup runs every
capability's `onStart` then the host's; requests go through capabilities as middleware (first
`Response` wins) before the host's `onRequest`; `dispose()` runs in reverse order; explicit
destruction also calls `storage.deleteAll()`, "eviction calls neither". Lifecycle owns the
object's single physical alarm and a durable **job queue** (callback address = owning capability
+ function name), with retries, a dead-man pre-alarm, and jobs of an uninstalled capability kept
until it is installed again. Native RPC bypasses automatic startup, so RPC methods call
`await this.lifecycle.start()` (Agent does it for async methods)
([lifecycle.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/lifecycle.md)).

### State

`setState` saves to SQLite, broadcasts to connected clients, then calls `onStateChanged`;
`validateStateChange` runs before persistence; the guide says to keep `state` small and put
history in SQL ([state.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/state.md)).
Schedules (delay, date, cron, interval) are rows in SQLite driven by the Durable Object alarm and
"survive agent restarts"
([scheduling.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/scheduling.md)).
There is no built-in global scope: data shared across objects lives in another object, such as a
per-user index (below).

### Many sessions per user: top-level objects plus an index

"Many chats / documents / sessions per user" want "one top-level DO each + a per-user index";
`RoutedAgents` packages the hub: a durable catalog of public ids to physical names, plus request
and WebSocket forwarding under one route segment. Each child gets "its own alarms, placement, and
storage budget"; the index is a best-effort projection that the children push to, fenced by a
per-child sequence number
([sub-agents.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/sub-agents.md),
[routing.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/routing.md)).

### Supervised children: facets

Dynamic agents are workerd **facets**: children "colocated under and supervised by" a parent, each
in its own isolate with its own SQLite; the parent can abort a child (storage survives), delete it
(storage wiped), and "restart the same storage under a different class — a code upgrade on stable
state". Facets have no alarm of their own (the root keeps one wake per child with work due), share
the root's placement, hibernate independently but cannot outlive the root, are reachable only
through the parent (which also owns every WebSocket and stays on the hot path), and nest at most
four levels. The rule: "a facet is a child whose code or lifecycle the parent supervises and which
must live inside the parent; an independent peer you address by name should be its own top-level
Durable Object." Creation is lazy and idempotent (`dynamicAgents.get(Cls, name)` runs the child's
`onStart` on first call and registers it in the parent's SQLite)
([sub-agents.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/sub-agents.md)).
In workerd the primitive is `ctx.facets` with `get(name, () => ({ class, id? }))`, `abort`,
`delete` and `clone(src, dst)`; a facet shares its root's storage for snapshots and restores
([actor-state.h](https://raw.githubusercontent.com/cloudflare/workerd/main/src/workerd/api/actor-state.h)).

### Sleep and wake

A Durable Object is created by the first call on its stub. When idle it hibernates after 10 seconds
if no timers, pending I/O, `waitUntil` promises, outbound connections or standard-API WebSockets
remain; hibernated WebSockets stay connected; "the in-memory state is discarded". Otherwise it
stays in memory, non-hibernatable, and is evicted after 70–140 s without events. A pending operation
holds it for up to 15 minutes. The next request or alarm reruns the constructor. Objects also
restart on code updates and runtime moves, with no shutdown hook
([durable-object-lifecycle.mdx](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/durable-objects/concepts/durable-object-lifecycle.mdx)).
The Agents SDK adds `keepAlive()` / `keepAliveWhile()`, an alarm-backed heartbeat, for long
operations ([scheduling.md](https://raw.githubusercontent.com/cloudflare/agents/main/docs/agents/scheduling.md)).

## What to borrow / avoid

Each point is this note's reading for the map's model **(inference)**.

**Borrow**

1. **Three objects, three names.** Template (application) → persistent configuration → session,
   as in Theia Cloud (AppDefinition / Workspace / Session) and Che (devfile parent / DevWorkspace /
   `started`). Keep the session's *desired* state (`started`) apart from its *observed* phase
   (`Starting`, `Running`, `Stopping`, `Stopped`, `Failed`), as the DevWorkspace does: a host can
   then reconcile configurations it finds half-started after a restart.
2. **Reference the template, overlay by name.** A configuration should keep `{ application,
   version }` and its own overrides (devfile `parent` + merge keys by name), and list fragments as
   references with a version (devfile `plugin` with `id` + `registryUrl` + `version`), not copies.
   Host-injected parts (the shell, a monitor) are *contributions* added at start, not stored in the
   configuration. This also frames the open question "upgrading a fragment that several sessions
   use": a pinned version vs `latest`.
3. **Static manifest, lazy activation.** VS Code shows contributed commands and views from
   `package.json` before activating the extension, then activates once on the first matching
   event; IntelliJ services and Durable Objects start on first call. A session should start the
   configuration object only; a fragment instance wakes on its first call, while the host serves
   the fragment's declared commands and slots from its manifest.
4. **State keyed by (scope, fragment).** The fragment instance per (configuration, fragment) is VS
   Code's `workspaceState`. Add its twin per (user, fragment) — `globalState` with an explicit list
   of keys that roam (`setKeysForSync`) — to answer the map's "data shared across one user's
   configurations". Keep secrets in a separate store that is never synced and never in either
   scope's plain state (VS Code `SecretStorage`; this is the configuration's vault).
5. **The contributor declares a setting's scope.** VS Code's `application` / `machine` / `window` /
   `resource` and IntelliJ's sync direction live with the setting's declaration, so a
   configuration cannot hold a setting that belongs to the user or the host.
6. **Hooks split by audience.** `onCreate` once per configuration from the template, without user
   secrets (devcontainer `onCreateCommand`, prebuild-safe); `postCreate` once when assigned to its
   owner (user secrets allowed); `onStart` on every wake (`postStartCommand`, devfile `postStart`,
   Agents `onStart(props)`); `onAttach` per client (`postAttachCommand`); `preStop` before sleep.
7. **One top-level object per configuration, plus a per-user index.** This is the Agents SDK's
   "many sessions per user" pattern (`RoutedAgents`): each configuration has its own alarms,
   placement and storage; listing a user's configurations reads only the index.
8. **Fragment instances as facets of their configuration** (to prototype). They are children whose
   lifecycle the configuration supervises: deleting a configuration deletes them, an upgrade
   restarts the same storage under a new class, `clone` could copy a configuration. The costs are
   real: no alarm of their own (the configuration multiplexes wakes, as Lifecycle's job queue
   does), every WebSocket frame passes through the configuration object, one placement, depth ≤ 4.
   Whether CellB and our workerd setup offer `ctx.facets` is unknown and must be checked first.
9. **Composition inside an object.** Lifecycle's ordered capabilities (startup in order, dispose in
   reverse, one alarm shared through a job queue keyed by capability + function name, jobs of an
   absent capability kept) is a ready model for how one fragment instance hosts several of a
   fragment's handlers, or how a configuration object hosts its workspace adapters.
10. **Explicit storage classes.** Che's per-user / per-workspace / ephemeral and the DO rule "when
    hibernated, the in-memory state is discarded" say the same thing: every fragment value is
    declared persistent per configuration, persistent per user, or ephemeral, and nothing
    important lives only in memory.

**Avoid**

1. **Identity from location.** VS Code keys workspace state by an MD5 of the file path; a moved
   file loses its state. Key configurations by a stable id and address objects by that name (the
   Agents SDK refuses unnamed ids).
2. **Container-sized sleep.** Idle timeouts of 15–30 min, a 12 h maximum lifetime and "rebuild
   clears everything outside `/workspaces`" exist because a session is a VM or pod. Durable
   Objects hibernate per object after seconds; "session sleep" should be a logical state (close
   sockets, stop the session's alarms, release mounts), not a timer we copy.
3. **Implicit, auto-restored state.** Untitled VS Code workspaces are restored on every restart
   until the user decides; a configuration should exist only once created from a template.
4. **Per-side plugin sync.** Gateway compares frontend and backend plugin sets at project open and
   can only resolve Marketplace plugins; VS Code's `extensionKind` forbids API calls across hosts.
   Our fragments already declare their client and server halves; let the host resolve both from
   one manifest and one registry rather than syncing two installed sets.
5. **Activation on everything.** `*` activation and eager pools (`minInstances`, `--eagerStart`)
   trade start time for cost; with objects that cold-start in milliseconds, wake on demand.
6. **Facets for independent peers.** The Agents docs say not to model many sessions or documents
   as facets of a user object: they would share one alarm, one placement and one hot path.

## Open questions for the map

- Does CellB (browser and Node) implement `ctx.facets`, and does our workerd build expose it
  without experimental flags? This decides between borrow 8 and one top-level object per
  fragment instance.
- Where does the per-user scope live: a per-user index object that also holds `globalState`-like
  values, or a separate object per (user, fragment)?
- Is a session its own record (Theia Cloud's Session, with user, `lastActivity` and secret), which
  several tabs or devices could attach to, or only a flag on the configuration (Che's `started`)?
