# How established plugin platforms are built, and where the StateWalker Platform sits among them

Research for [statewalker-root#891](https://github.com/statewalker/statewalker-root/issues/891), map [#887](https://github.com/statewalker/statewalker-root/issues/887). Date: 2026-12-18. Feeds the platform site's Compared page (#893).

Every platform studied here answers the same questions in one of a few ways. A unit of extension
declares what it adds in a manifest that the host reads without running the unit's code (VS Code's
`package.json` `contributes`, Eclipse's `plugin.xml`, IntelliJ's `plugin.xml`, Office's unified
manifest), and its code loads lazily on an event or on first use. Isolation runs from none (Eclipse,
IntelliJ and Obsidian load plugins in the IDE's own process, with a class loader or nothing between
them), through one shared extension-host process (VS Code, Theia's plugin host), to a process or
sandbox per plugin (Grafana backend plugins over gRPC, Visual Studio's out-of-process extensions,
Figma's main-thread sandbox plus UI iframe). Where host and plugin are apart, they talk by RPC over
serializable data, and the same split appears between client and server (VS Code Remote, Theia
frontend/backend, IntelliJ Split Mode). UI is either declared (menus, views, commands in the
manifest) or drawn by the plugin in an isolated web view that talks by `postMessage`; Visual Studio's
Remote UI is the one that binds host-rendered controls to a view model living in the plugin's
process. AI agents act through the same seams: commands and declared tools with JSON schemas, and
more and more through MCP (VS Code `languageModelTools` and MCP providers, IntelliJ's MCP server and
`mcpToolset`, Theia AI tool functions). The last section maps these patterns to the StateWalker
Platform's fragments, tokens, commands, app runtimes, view objects, jobs and hosts, checked against
the platform's code.

Notation: each claim cites a source key in brackets, for example [vsc-host]; the keys resolve to
URLs in "Sources" at the end. All sources were read on 2026-12-18.

## 1. Visual Studio Code

### Unit of extension and how it declares what it adds

- The unit is the **extension**, a package whose `package.json` is its manifest. Its id is
  `${publisher}.${name}`; required fields are `name`, `publisher` and `engines.vscode`; optional ones
  include `main` (Node entry), `browser` (web entry), `activationEvents`, `contributes`,
  `extensionDependencies`, `extensionPack`, `extensionKind` and `capabilities` [vsc-manifest].
- **Contribution points** under `contributes` declare static additions that VS Code reads without
  running the extension: `commands`, `menus`, `keybindings`, `configuration`, `views`,
  `viewsContainers`, `customEditors`, `languages`, `grammars`, `debuggers`, `taskDefinitions`,
  `notebooks`, `authentication`, and, for AI, `languageModelTools`, `languageModelChatProviders`,
  `mcpServerDefinitionProviders`, `chatSkills`, `chatInstructions`, `chatPromptFiles` and
  `chatAgents` [vsc-contrib].
- **Activation events** decide when the code loads: `onCommand`, `onLanguage`, `onView`,
  `onCustomEditor`, `onWebviewPanel`, `onFileSystem`, `onDebug*`, `onLanguageModelTool`,
  `workspaceContains`, `onUri`, `onStartupFinished`, `*` and others [vsc-activation]. Since 1.74,
  contributed commands, languages, views, custom editors and authentication providers activate the
  extension without a matching event; `*` is discouraged, and `onStartupFinished` runs after startup
  [vsc-activation].
- **Commands** are the general seam: registered with `vscode.commands`, shown through
  `contributes.commands` and `contributes.menus` [vsc-common]; built-in commands such as
  `vscode.executeDefinitionProvider` are callable with `executeCommand` and return data [vsc-commands].
- The API is a set of namespaces: `authentication`, `chat`, `commands`, `comments`, `debug`, `env`,
  `extensions`, `l10n`, `languages`, `lm`, `notebooks`, `scm`, `tasks`, `tests`, `window`,
  `workspace` and more [vsc-api].

### Process and isolation model; how parts talk

- Extensions run in an **extension host**, not in the UI. There are three kinds: a local Node.js
  host, a web host in a browser Web Worker (needs a `browser` entry), and a remote Node.js host in a
  container, SSH machine, WSL or Codespace (needs `main`) [vsc-host]. Desktop has local and web
  hosts; vscode.dev and github.dev have only the web host [vsc-host].
- `extensionKind` (`ui`, `workspace`, or both in order of preference) places an extension on the
  UI side or next to the workspace [vsc-host], [vsc-manifest].
- The host keeps extensions from slowing startup or UI operations and from **modifying the UI
  directly**; lazy activation limits CPU and memory [vsc-host].
- The limit of that isolation: the extension host "has the same permissions as VS Code itself";
  extensions can read and write files, use the network, run processes and change settings
  [vsc-security]. No sandbox is described for installed extensions; the protections are around
  distribution: Marketplace malware scanning, verified publishers, a block list, signature checks,
  secret scanning, and a publisher-trust prompt since 1.97 [vsc-security].
- **Workspace Trust** narrows what an extension does in an untrusted folder: the manifest's
  `capabilities.untrustedWorkspaces` is `true`, `false` (the default; disabled until trusted) or
  `'limited'`; a hidden command "can still be called", so the extension must also check
  `workspace.isTrusted` in code [vsc-trust].
- Across hosts, extensions cannot share the exports of `activate`; they talk through
  **commands**, which "VS Code automatically routes … to the correct extension regardless of its
  location", with serializable plain-object arguments [vsc-remote].
- Heavy language work goes out of process through **LSP**: a language client (an ordinary
  extension) starts a language server in a separate process, talking over IPC, stdio or a socket, to
  avoid the performance cost [vsc-lsp]. LSP messages are JSON-RPC requests, responses and
  notifications [lsp-spec]. Debuggers follow the same shape with **DAP**: a debug adapter translates a
  debugger's own API into a JSON-based wire protocol with an HTTP-like `Content-Length` header
  [dap].

### State and persistence

- `ExtensionContext` gives `workspaceState` and `globalState` (key/value; global keys can sync
  across machines with `setKeysForSync`), `storageUri` and `globalStorageUri` (directories for large
  files), and `secrets` (encrypted, not synced; Electron safeStorage on desktop) [vsc-common].
- Webviews keep their own state with `getState`/`setState`, restore across restarts with a
  `WebviewPanelSerializer` (needs `onWebviewPanel:<viewType>`), or keep running when hidden with
  `retainContextWhenHidden`, at a high memory cost [vsc-webview].

### Where code runs

- Desktop (local Node host), remote (Node host inside the VS Code Server, which must match the
  client version exactly and is installed and started automatically), and browser (web worker)
  [vsc-host], [vsc-remote].
- UI extensions (themes, keymaps, snippets) always run locally; workspace extensions run next to
  the files and still reach client services such as the clipboard through API calls routed to the
  client — "running a workspace extension remotely does not isolate it from client resources"
  [vsc-remote].
- Web extensions have the full VS Code API but no Node.js APIs; workspace files sit on a virtual
  file system reached through `vscode.workspace.fs`, and network calls use `fetch` [vsc-web].

### How UI is contributed

- Declaratively: commands, menus, keybindings, views and view containers, welcome views,
  walkthroughs, themes [vsc-contrib], [vsc-common].
- Free-form UI only in **webviews**: isolated contexts with no access to the VS Code API or local
  files except through `asWebviewUri` and `localResourceRoots`; they talk to the extension with
  `postMessage` / `onDidReceiveMessage` and should set a strict Content-Security-Policy
  [vsc-webview]. Webviews always render on the client, so in remote setups they reach servers by
  message passing or `asExternalUri`, not `localhost` [vsc-remote].

### Dynamic loading and unloading

- Installing an extension without reloading arrived in 1.31 [devto-131]; since 1.88 an updated
  extension can be applied by restarting extensions instead of reloading the window, except when
  connected to a remote, where a reload is still needed [vsc-188]. Within a session, activation is
  lazy per activation event [vsc-activation].

### How AI agents act in it

- Extensions add **language model tools**: declared in `contributes.languageModelTools` (name,
  `modelDescription`, JSON `inputSchema`, optional `when`) and implemented with
  `vscode.lm.registerTool`; `prepareInvocation` customises the confirmation, which VS Code always
  shows for extension tools unless the user chose to always allow it [vsc-tools].
- In agent mode, Copilot assembles built-in tools, extension tools and MCP server tools for each
  prompt; the model generates parameters but Copilot runs the tool, looping until done [vsc-tools].
- Extensions can register MCP servers through `contributes.mcpServerDefinitionProviders` and
  `vscode.lm.registerMcpServerDefinitionProvider`, as stdio or Streamable HTTP definitions
  [vsc-mcp].
- Chat participants are deprecated (kept for compatibility); skills replace their slash commands,
  and MCP tools or extension tools are the way to act [vsc-chat].
- Agents also reach anything exposed as a command, since commands return data and run across hosts
  [vsc-commands], [vsc-remote] (author's inference: tools wrapping commands is the common bridge).

## 2. Eclipse (Platform, OSGi/Equinox, RCP, e4)

### Unit of extension and how it declares what it adds

- The unit is the **plug-in**, an OSGi bundle: "structured bundles of code and/or data that
  contribute functionality"; plug-ins also "define extension points, well-defined places where
  other plug-ins can add functionality" [ecl-arch].
- Contributions are **extensions** declared in `plugin.xml`; the **extension registry**
  (`IExtensionRegistry`, `Platform.getExtensionRegistry()`) lets a plug-in look up an extension
  point by id, such as `org.eclipse.ui.views`, and read each contribution's attributes through
  `IConfigurationElement` [ecl-registry].
- Code named in an extension is created lazily: the manifest names a class, and the host calls
  `createExecutableExtension` only when it needs the callback; developers are urged to delay
  creating callback objects "until such objects are actually required" [ecl-arch-article].

### Process and isolation model; how parts talk

- All plug-ins run in one JVM. The OSGi framework gives each bundle a lifecycle (INSTALLED,
  RESOLVED, STARTING, ACTIVE, STOPPING, UNINSTALLED), an optional `BundleActivator`, and lazy
  activation on first class load [osgi-lifecycle]. Parts talk by direct Java calls, extension
  registry lookups and OSGi services (author's summary; the lifecycle chapter covers service
  registration in `start`) [osgi-lifecycle].

### State and persistence

- Preferences have scopes: instance (per workspace), configuration (per installation), default
  (shipped, never saved), and plug-in-defined scopes such as project [ecl-prefs].
- The resources plug-in (`org.eclipse.core.resources`) provides the **workspace** of projects,
  folders and files, with resource properties, project-scoped preferences, linked resources and
  change events [ecl-resources].
- The **Eclipse File System** (EFS) abstracts storage: each file is a URI whose scheme names the
  file system; `IFileSystem` per scheme, `IFileStore` per file; plug-ins can install new file system
  types [ecl-efs].
- The e4 application model "is persisted on shutdown and restored on startup" [ecl-e4-model].

### Where code runs

- Desktop JVM. An **RCP** application is the "minimal set of plug-ins needed to build a rich client
  application", with `E4Application` as default entry, DI, and a renderer framework with SWT as the
  default renderer [ecl-rcp].

### How UI is contributed

- Through extension points such as `org.eclipse.ui.views` [ecl-registry], and in e4 through the
  **application model**: an EMF model of the UI (stacks, parts, sash containers) and of non-visual
  elements (commands, handlers), like a DOM; "changes to the model are immediately reflected in the
  running application" [ecl-e4-model]. Renderers turn the model into widgets [ecl-rcp].
- **e4 dependency injection**: `@Inject` into parts that are plain objects; `@Named`, `@Optional`,
  `@PostConstruct`/`@PreDestroy`, `@Preference`, `@EventTopic`/`@UIEventTopic`; injection reads the
  active context, and changes to context values re-inject [ecl-e4-di].

### Dynamic loading and unloading

- OSGi supports `update()` and `uninstall()` at runtime; old capabilities stay for existing wirings
  until a refresh [osgi-lifecycle].
- Plug-ins must opt in. A **dynamic-aware** plug-in listens to registry changes and drops references
  to removed plug-ins' classes; a **dynamic-enabled** one can itself be removed, which needs a
  shutdown method that clears caches and listeners [ecl-dynamic-faq]. `IExtensionChangeHandler` and
  `ExtensionTracker` help keep caches in sync [ecl-dynamic-helpers].

### How AI agents can act in it

- The Eclipse IDE documentation read here describes no platform-level agent or tool API; this was
  not researched further. The Eclipse Foundation's AI work is in Theia (§3).

## 3. Eclipse Theia

### Unit of extension and how it declares what it adds

- Four kinds [theia-ext]:
  - **Theia extensions**: installed at build time, "full access to internals of Theia via
    dependency injection"; they can change or remove most features.
  - **VS Code extensions**: installed at runtime, limited to the VS Code API, portable to VS Code.
  - **Theia plugins**: runtime, VS Code's architecture plus Theia-only APIs, and can manipulate the
    UI without a webview; the docs recommend the other two kinds instead.
  - **Headless plugins**: runtime, backend-only, no frontend; only APIs the application publishes.
- A Theia extension contributes DI modules to the frontend and backend containers; its sources are
  split into `common`, `browser`, `electron-browser`, `node` and `node-electron` [theia-arch].
- **Contribution interfaces**: an `@injectable` class implements, say, `CommandContribution` and is
  bound in a container module; a **ContributionProvider** collects all bound instances of a type
  (`bindContributionProvider`) [theia-services]. Theia uses **InversifyJS**; services are interfaces
  identified by a Symbol, replaceable with `rebind` [theia-services].

### Process and isolation model; how parts talk

- Two processes: a **frontend** (browser or Electron window) and a **backend** (Node, an express
  server that also serves the frontend); they communicate "through JSON-RPC messages over WebSockets
  or REST APIs over HTTP"; the backend can run on a remote host [theia-arch]. Frontend code may not
  assume Node; backend code may not use the DOM [theia-arch].
- A backend service is exposed with an `RpcConnectionHandler` on a path; all handlers share one
  multiplexed websocket; the frontend's `WebSocketConnectionProvider.createProxy` returns a typed
  proxy, and the backend gets a client proxy for callbacks [theia-jsonrpc].
- VS Code extensions and Theia plugins run in a **plugin host**: a Node subprocess "to isolate the
  plugin from the main process", or a web worker in the frontend; one host per connected frontend.
  The `Ext` side (in the host) and `Main` side (in Theia) talk through an `RpcProtocol` (msgpackr by
  default); objects with behaviour stay on their side and the other side holds a handle [theia-pluginapi].

### State and persistence

- Not covered in the pages read beyond the services model; VS Code extensions keep the VS Code
  storage APIs within the supported API version [theia-vscode].

### Where code runs

- Browser (frontend served by the backend) or Electron (both local); the backend may be remote
  [theia-arch].

### How UI is contributed

- Theia extensions bind contributions (commands, menus, widgets) into the frontend container
  [theia-services]; VS Code extensions use contribution points and webviews; Theia plugins can touch
  the UI directly [theia-ext].

### Dynamic loading and unloading

- Theia extensions are compiled in ("become a core part of your Theia application"); VS Code
  extensions and plugins install at runtime from the Open VSX Registry, against the VS Code API
  version each Theia release supports, with a compatibility report [theia-ext], [theia-vscode].

### How AI agents act in it

- **Theia AI**: an agent is an injectable service that gathers context, builds prompts, calls a
  model and acts; chat agents plug into the chat UI; agents can be attached to terminals, editors
  and widgets; change sets let agents propose edits the user accepts or rejects [theia-ai].
- **Tool functions** are `ToolProvider`s with a JSON Schema and a handler; "it is up to the LLM to
  decide whether to use an available function"; prompt fragments are editable at runtime; MCP and
  Agent Skills are supported [theia-ai].
- Theia IDE ships agents such as Coder, Architect, Orchestrator, a Command agent and App Tester;
  MCP server tools and built-in tool functions can be enabled per request [theia-user-ai].

## 4. IntelliJ Platform

### Unit of extension and how it declares what it adds

- The unit is the **plugin**, described by `plugin.xml`: `id`, `name`, `depends` (plugins or
  modules, optionally optional), `extensions`, `extensionPoints`, `actions`, `applicationListeners`,
  `projectListeners`, and the `require-restart` attribute [ij-config].
- **Extensions** go under `<extensions defaultExtensionNs="com.intellij">` (or another plugin's id);
  each child names an extension point; interface points take an `implementation` class, bean points
  take attributes; "Extension implementation must be stateless" [ij-extensions].
- A plugin declares its own **extension points** in `<extensionPoints>` with `interface` (code) or
  `beanClass` (data), reads them with `ExtensionPointName.getExtensionList()`, and marks them
  `dynamic="true"` when it re-reads on every use or listens with `ExtensionPointListener` [ij-eps].
- **Services** are created on demand, one instance per level: application, project or module (module
  services discouraged); light services use `@Service`; services may take a `CoroutineScope`
  cancelled when the project closes or the plugin unloads; cleanup in `Disposable.dispose()`
  [ij-services].
- **Actions** extend `AnAction`: `update()` must be fast and only sets the `Presentation`;
  `actionPerformed()` does the work; context comes from `AnActionEvent.getData()`; actions are
  registered in `<actions>` with groups and shortcuts, or with `ActionManager` [ij-actions].

### Process and isolation model; how parts talk

- Plugins load into the IDE with a **class loader per plugin**, falling back to the IDE's loader and
  to the loaders of declared dependencies [ij-classloaders]. Parts talk by direct calls to services
  and extensions.
- **Split Mode** (Remote Development) runs frontend and backend as separate processes; a split
  plugin has shared, frontend and backend modules, and the platform places each module by its
  dependencies [ij-split]. They talk through `@Rpc` interfaces in the shared module, all functions
  `suspend`, values `kotlinx.serialization`-serializable, `Flow` streaming backend updates,
  `RpcClientException` on reconnects [ij-rpc].

### State and persistence

- `PersistentStateComponent` with `@State`/`@Storage` writes XML: project files, the workspace file
  (`.idea/workspace.xml`), or a custom file in the IDE config directory; `roamingType` controls sync;
  extensions cannot persist state themselves and use a service instead [ij-state].

### Where code runs

- Desktop JVM; with Split Mode, a backend on the remote machine and a frontend on the client
  [ij-split].

### How UI is contributed

- Swing with the platform's components: tool windows, dialogs (Kotlin UI DSL for forms), popups,
  notifications, status bar widgets; menus and toolbars through actions [ij-ui]. Web content through
  JCEF (`JBCefBrowser`), with `JBCefJSQuery` callbacks between JavaScript and plugin code [ij-jcef].

### Dynamic loading and unloading

- Plugins install, update and uninstall without restart if they use no components, only dynamic
  extension points, no service overrides, and clean up through `Disposable`; loading runs on the EDT
  under a write action; if unloading fails the IDE asks for a restart; paid third-party plugins
  always need one [ij-dynamic].

### How AI agents act in it

- IntelliJ IDEA bundles an **MCP server** (enabled by default since 2025.2) that lets external
  clients such as Claude Code, Codex and Copilot CLI run configurations, debug, read and edit files,
  search, refactor, run inspections and terminal commands; terminal commands need approval unless
  "brave mode" is on; tools can be toggled one by one [ij-mcp].
- Plugins add tools: depend on `com.intellij.mcpServer`, implement `McpToolset`, annotate each
  `suspend fun` with `@McpTool` and `@McpDescription`, register with `<mcpServer.mcpToolset>`; the
  input schema is derived from parameters [mps-mcp].

## 5. Other platforms, one pattern each

- **Visual Studio — out-of-process extensions and Remote UI.** VisualStudio.Extensibility runs an
  extension in a separate process for reliability and responsiveness, with hot-loading; features not
  yet available out of process need hybrid in-process VSSDK parts [vs-ext]. It is built on
  **brokered services** (`IServiceBroker`); extension parts and commands expose services to VS, and
  a generated `.vsextension/extension.json` declares them [vs-inside]. **Remote UI** is the notable
  pattern: XAML `DataTemplate`s are instantiated in the VS process, bound to a proxy of a
  `[DataContract]` view model that lives in the extension process; UI events reach the extension only
  through data binding and `IAsyncCommand`s; everything is asynchronous, so the docs advise command
  parameters over two-way binding to avoid races [vs-remoteui]. The older editor uses **MEF**:
  parts `[Export]` and `[Import]` contracts that a host-owned composition container resolves from a
  catalog [vs-mef].
- **JupyterLab — plugins and tokens.** A plugin has an `id`, `requires`/`optional` tokens, an
  optional `provides` token and `activate`; a Lumino `Token` can be registered once; with
  `autoStart` false a plugin activates only when another requests its token [jl-dev]. Prebuilt
  extensions load without rebuilding JupyterLab; source extensions (deprecated) need a rebuild
  [jl-dev]. One command registry keyed by string ids; `ISettingRegistry` with JSON schemas;
  `IStateDB` for state across page loads [jl-points].
- **Backstage — plugins that never call each other's code.** Backend plugins talk only "over the
  wire"; modules extend one plugin through its extension points; services (logging, database,
  config) are shared and overridable; the backend only wires things together [bs-backend]. The
  frontend app assembles extensions into one **extension tree**; plugins share Utility APIs and
  routes, and links resolve without knowing URL paths [bs-frontend].
- **Grafana — backend plugin as a subprocess.** The server launches each plugin backend as a
  subprocess over gRPC (HashiCorp go-plugin), so "plugins can't crash your Grafana process"; the
  backend offers query data, resources (custom HTTP), health checks, metrics and streaming
  [gf-backend]. Plugin types are panel, data source and app; apps bundle the others through
  `plugin.json` [gf-types].
- **Obsidian — lifecycle by registration.** A plugin extends `Plugin` with `onload`/`onunload`
  [ob-anatomy]; the `Component` base class releases everything registered with `register`,
  `registerEvent`, `registerDomEvent`, `registerInterval` and child components on `unload()`
  [ob-component]. Unloading is clean because cleanup is tied to registration, not written by hand.
- **Figma — split sandbox.** Plugin logic runs on the main thread in a minimal sandbox with access
  to the document but no browser APIs; UI and browser APIs live in an iframe from `figma.showUI()`;
  the two talk by message passing [fg-run].
- **Microsoft Office add-ins — web apps declared by manifest.** An add-in is a manifest (unified
  manifest for Microsoft 365) plus a web app hosted anywhere; Office reads the manifest, adds ribbon
  commands and task panes, and loads the HTML/JS "in the context of a browser or webview control in
  a sandbox", on Windows, Mac, iPad and the web; Office.js is the API, and add-ins can declare
  Copilot integration (preview) [office].

## 6. Patterns across the platforms

1. **Declare first, run later.** Manifests list contributions the host reads without loading code
   (VS Code, Eclipse, IntelliJ, Office); code activates on events or first use (VS Code activation
   events, Eclipse executable extensions, IntelliJ on-demand services, JupyterLab tokens).
2. **Commands as the universal seam.** VS Code routes commands across hosts [vsc-remote]; JupyterLab
   has one registry [jl-points]; IntelliJ's actions and Theia's `CommandContribution` play the same
   role; agent tools sit on top.
3. **Registry plus DI.** Eclipse's extension registry and e4 contexts, Theia's InversifyJS
   contribution providers, IntelliJ's extension points and services, JupyterLab tokens, MEF.
4. **Isolation costs RPC.** Moving plugins out of process (VS Code hosts, Theia plugin host, Visual
   Studio, Grafana) forces serializable contracts, handles for live objects, and async UI.
5. **Isolation is rarely a security boundary.** VS Code says so plainly [vsc-security]; Eclipse,
   IntelliJ and Obsidian share the process. Figma, Office and webviews are the sandboxed exceptions,
   and they sandbox UI and code, not the plugin's reach into the document API.
6. **Client/server split is retrofitted.** VS Code Remote, Theia and IntelliJ Split Mode all had to
   tell each plugin which side it runs on (`extensionKind`, module dependencies, folder layout).
7. **Unloading is opt-in and fragile.** Eclipse's dynamic-aware/enabled, IntelliJ's dynamic plugin
   rules with restart fallback, VS Code's restart-extensions, Obsidian's register-to-clean.
8. **Agents act through declared, schema-typed tools with confirmation,** and MCP is becoming the
   cross-platform form (VS Code, IntelliJ, Theia).

## 7. Mapping to the StateWalker Platform

**Status of this section:** checked against statewalker-platform at 8a2ab81 on 2026-12-18
(`packages/core.kernel/src/fragment.ts` and `tokens.ts`, `packages/core.app-runtime/src/fragment-cell.ts`
and `runtime-cell.ts`), the glossary and the platform's ADRs. Where an ADR is decided but not yet in
code, the row says so.

| Established pattern | Where it appears | StateWalker Platform equivalent | Notes |
|---|---|---|---|
| Unit of extension with a manifest | VS Code extension `package.json`; Eclipse/IntelliJ `plugin.xml`; Office manifest | **Fragment**: one fragment definition (`defineFragment`: id, version, settings, `requires`, `server`, `contributes`), no manifest files; keys namespaced `<fragment id>/<local key>`; client, server and agent halves | Closest to an Eclipse plug-in; the glossary says Eclipse calls this a plug-in |
| Reverse-domain ids | Eclipse plug-in ids; VS Code `publisher.name` | `system.<name>`, `org.statewalker.<name>` | Same idea as Eclipse |
| Contribution points / extension points | VS Code `contributes`; Eclipse extension points; IntelliJ EPs; Theia ContributionProvider | Contributions registered with `provide(token, …)`, commands and view types; the current code base has no extension points | Nearer to JupyterLab tokens and Theia's DI than to Eclipse's schema-typed points |
| Lazy activation | VS Code activation events; Eclipse executable extensions; IntelliJ on-demand services | Eager contributions, lazy instances; fragment instances become active when a client attaches, an alarm fires or an agent calls | Check which events activate an instance |
| Commands run by humans and tools | VS Code commands + `languageModelTools`; IntelliJ actions + `mcpToolset`; Theia commands + Command agent | **Commands**: typed command tokens with a JSON Schema input and opt-in `agent`, `mcp`, `http` exposures; the app runtime publishes them as an OpenAPI document, MCP tools and HTTP routes; humans and agents call the same thing | The platform makes the bridge the default rather than a second API |
| Service registry / DI | Eclipse OSGi services and e4 contexts; IntelliJ services; Theia InversifyJS; JupyterLab tokens; VS MEF | Kernel registry of contributions (tokens) | — |
| Cross-plugin calls by RPC with handles | Theia `Ext`/`Main` proxies; VS brokered services; IntelliJ `@Rpc` | **Tokens resolved by the app runtime**: a fragment `requires` tokens another fragment `provide`s; the runtime wires them, and only the runtime calls a fragment instance's `server` methods (Durable Object RPC). Fragments do not hand each other stubs (the earlier "fragment DO called by other fragments" model was dropped) | The runtime is the one broker, like Theia's `Main` side; each fragment instance keeps its own state and address |
| Extension host / plugin process | VS Code extension hosts; Theia plugin host; VS out-of-process; Grafana subprocess | **Fragment instance**: one Durable Object per (app runtime, fragment), hosting the fragment's `server` methods | Isolation per fragment instance, not one shared host; check the actual isolation guarantees per host |
| Application assembled from plugins | Eclipse RCP; Theia build-time extensions; Backstage app wiring | **App runtime**: one DO per workspace composing fragment instances; applications are configurations of fragments | Like an RCP product, but resolved per workspace at runtime |
| Workspace / projects / resources | Eclipse resources plug-in; IntelliJ projects/modules | Workspace, projects (`.project/manifest.json`), resources at `resource://<mountPoint>/<path>` | Natures and builders echo Eclipse's project natures and builders by name and role |
| File system abstraction | Eclipse EFS URIs; VS Code `workspace.fs` virtual file systems | Storage adapters (mounts) | — |
| Plugin state persistence | VS Code `globalState`/`workspaceState`; IntelliJ `PersistentStateComponent`; JupyterLab `IStateDB` | Fragment instance storage in its Durable Object | Durable by construction rather than a side API |
| UI declared vs drawn | VS Code views + webviews; Office task panes; Figma iframe | Views of client halves; A2UI surfaces; catalog components; iframes for non-React code | — |
| View model in the plugin, controls in the host | Visual Studio Remote UI (DataContract proxy, async commands) | **View objects** whose state several UIs share through A2UI, rendered with shadcn/ui + React | The closest precedent; VS warns about races in two-way binding [vs-remoteui] |
| Client/server placement | VS Code `extensionKind`; IntelliJ Split Mode modules; Theia `browser`/`node` folders | Client half and server half (`wrangler.jsonc`) declared from the start | Not retrofitted, unlike the IDEs |
| Language and debug protocols | LSP, DAP | `fsm.process-lsp`, `fsm.process-dap` packages exist (family `fsm`) | Check how far they follow LSP/DAP |
| Long-running background work | VS Code tasks; IntelliJ coroutine scopes; none durable | **Jobs** as Cloudflare Workflow instances, on workerd, CellB and Cloudflare: decided (ADR 2026-12-18 jobs-as-workflows), not yet in code | None of the platforms studied has durable jobs in the plugin model |
| Where code runs | VS Code local/remote/web; Theia browser/Electron; Office everywhere | **Isomorphic hosts**: CellB in the browser and Node, workerd, Cloudflare, peer meshes | Wider than any studied platform; also a larger test matrix |
| Dynamic install/unload | IntelliJ dynamic plugins; VS Code restart extensions; OSGi update | Fragment lifecycle: consented installs, upgrade by graceful restart, data kept on removal | Check how a DO-backed fragment unloads in each host |
| Agent tools and MCP | VS Code tools + MCP providers; IntelliJ MCP server; Theia AI | `mcp` exposure of commands; agent halves; `ask-user` (humans as tools) | — |
| Consent and trust | VS Code Workspace Trust and publisher trust; Office admin deployment | Consent per app runtime (allow, ask, block); roles owner/editor/viewer; access checks in the runtime | Access enforced by the runtime, not only by UI hiding (VS Code's own caveat [vsc-trust]) |

### Where the established platforms are ahead

- **Ecosystem size and marketplace.** VS Code has a Marketplace with scanning, verified publishers,
  signing and a block list [vsc-security]; Theia installs VS Code extensions from the Open VSX
  Registry [theia-vscode]; JetBrains distributes plugins, paid ones included [ij-dynamic]; Office
  add-ins publish to Microsoft Marketplace [office]. The platform has no catalogue of
  third-party fragments yet.
- **Tooling.** Eclipse ships PDE for plug-in development [ecl-arch]; IntelliJ has Gradle tasks for
  split-mode runs and a DevKit inspection for dynamic plugins [ij-split], [ij-eps]; Visual Studio
  generates metadata and supports F5 debugging of extensions [vs-inside]. The platform's tooling
  (`devkit` family, agent skills) is young.
- **Debugger.** LSP and DAP are mature protocols with many adapters [vsc-lsp], [dap]; the platform
  would debug across browser, Node and workerd Durable Objects, which no established tool covers
  end to end (author's assessment).
- **Maturity of the API contract.** VS Code's API and contribution points, IntelliJ's extension
  points and Office.js have years of compatibility behind them; Visual Studio's new SDK still marks
  APIs experimental [vs-ext]. The platform's contracts are being settled by recent ADRs.
- **Documentation for plugin authors.** Each studied platform has a full SDK guide; the platform's
  site and module docs are being written as modules land.

### Where the platform's design differs on purpose

- **State is a first-class part of the unit.** Each fragment instance is a Durable Object, so state,
  addressing and RPC come from the runtime, where the IDEs attach storage APIs to an in-memory
  extension.
- **One command model for people, HTTP, MCP and agents,** where VS Code and IntelliJ add a second
  tool API beside commands and actions.
- **Client/server split from day one,** where VS Code, Theia and IntelliJ added it later.
- **Durable jobs** as Workflows (decided, being built); none of the studied plugin models has them.
- **Shared view state across UIs** (A2UI), which only Visual Studio's Remote UI approaches, and only
  for one IDE window.

## Sources

VS Code

- [vsc-manifest] Extension Manifest — https://code.visualstudio.com/api/references/extension-manifest
- [vsc-contrib] Contribution Points — https://code.visualstudio.com/api/references/contribution-points
- [vsc-activation] Activation Events — https://code.visualstudio.com/api/references/activation-events
- [vsc-common] Common Capabilities — https://code.visualstudio.com/api/extension-capabilities/common-capabilities
- [vsc-commands] Built-in Commands — https://code.visualstudio.com/api/references/commands
- [vsc-api] VS Code API — https://code.visualstudio.com/api/references/vscode-api
- [vsc-host] Extension Host — https://code.visualstudio.com/api/advanced-topics/extension-host
- [vsc-remote] Supporting Remote Development and GitHub Codespaces — https://code.visualstudio.com/api/advanced-topics/remote-extensions
- [vsc-security] Extension runtime security — https://code.visualstudio.com/docs/configure/extensions/extension-runtime-security
- [vsc-trust] Workspace Trust Extension Guide — https://code.visualstudio.com/api/extension-guides/workspace-trust
- [vsc-webview] Webview API — https://code.visualstudio.com/api/extension-guides/webview
- [vsc-web] Web Extensions — https://code.visualstudio.com/api/extension-guides/web-extensions
- [vsc-lsp] Language Server Extension Guide — https://code.visualstudio.com/api/language-extensions/language-server-extension-guide
- [vsc-tools] Language Model Tool API — https://code.visualstudio.com/api/extension-guides/ai/tools
- [vsc-mcp] MCP developer guide — https://code.visualstudio.com/api/extension-guides/ai/mcp
- [vsc-chat] Chat participants (deprecation notice) — https://code.visualstudio.com/api/extension-guides/ai/chat
- [vsc-188] VS Code 1.88 release notes — https://code.visualstudio.com/updates/v1_88
- [devto-131] VS Code team, "No reload extension install in version 1.31" — https://dev.to/vscode/vscode-no-reload-extension-install-in-version-131-59fe
- [lsp-spec] Language Server Protocol 3.17 specification — https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/
- [dap] Debug Adapter Protocol overview — https://microsoft.github.io/debug-adapter-protocol/overview

Eclipse

- [ecl-arch] Platform architecture — https://help.eclipse.org/latest/topic/org.eclipse.platform.doc.isv/guide/arch.htm
- [ecl-registry] The extension registry — https://help.eclipse.org/latest/topic/org.eclipse.platform.doc.isv/guide/runtime_registry.htm
- [ecl-arch-article] Notes on the Eclipse Plug-in Architecture — https://eclipse.org/articles/Article-Plug-in-architecture/plugin_architecture.html
- [osgi-lifecycle] OSGi Core 8, Life Cycle Layer — https://docs.osgi.org/specification/osgi.core/8.0.0/framework.lifecycle.html
- [ecl-prefs] Runtime preferences — https://help.eclipse.org/latest/topic/org.eclipse.platform.doc.isv/guide/runtime_preferences.htm
- [ecl-resources] Resources overview — https://help.eclipse.org/latest/topic/org.eclipse.platform.doc.isv/guide/resInt.htm
- [ecl-efs] Eclipse File System API — https://help.eclipse.org/latest/topic/org.eclipse.platform.doc.isv/guide/resAdv_efs_api.htm
- [ecl-rcp] Rich Client Platform — https://help.eclipse.org/latest/topic/org.eclipse.platform.doc.isv/guide/rcp.htm
- [ecl-e4-model] Eclipse4 RCP, Modeled UI — https://wiki.eclipse.org/Eclipse4/RCP/Modeled_UI/
- [ecl-e4-di] Eclipse4 RCP, Dependency Injection — https://wiki.eclipse.org/Eclipse4/RCP/Dependency_Injection
- [ecl-dynamic-faq] FAQ: How do I make my plug-in dynamic aware — https://github.com/eclipse-platform/eclipse.platform/blob/master/docs/FAQ/FAQ_How_do_I_make_my_plug-in_dynamic_aware.md
- [ecl-dynamic-helpers] `IExtensionChangeHandler` Javadoc — https://javadoc.scijava.org/Eclipse/org/eclipse/core/runtime/dynamichelpers/IExtensionChangeHandler.html (a Javadoc mirror; the API itself is in `org.eclipse.equinox.registry`)

Eclipse Theia

- [theia-arch] Architecture Overview — https://theia-ide.org/docs/architecture/
- [theia-ext] Extensions and Plugins — https://theia-ide.org/docs/extensions/
- [theia-services] Services and Contributions — https://theia-ide.org/docs/services_and_contributions/
- [theia-jsonrpc] Communication via JSON-RPC — https://theia-ide.org/docs/json_rpc/
- [theia-pluginapi] Plugin API (repository doc) — https://github.com/eclipse-theia/theia/blob/master/doc/Plugin-API.md
- [theia-vscode] Installing VS Code extensions — https://theia-ide.org/docs/user_install_vscode_extensions/
- [theia-ai] Theia AI — https://theia-ide.org/docs/theia_ai/
- [theia-user-ai] Using AI features in the Theia IDE — https://theia-ide.org/docs/user_ai/

IntelliJ Platform

- [ij-config] Plugin Configuration File — https://plugins.jetbrains.com/docs/intellij/plugin-configuration-file.html
- [ij-extensions] Extensions — https://plugins.jetbrains.com/docs/intellij/plugin-extensions.html
- [ij-eps] Extension Points — https://plugins.jetbrains.com/docs/intellij/plugin-extension-points.html
- [ij-services] Services — https://plugins.jetbrains.com/docs/intellij/plugin-services.html
- [ij-actions] Action System — https://plugins.jetbrains.com/docs/intellij/action-system.html
- [ij-classloaders] Plugin Class Loaders — https://plugins.jetbrains.com/docs/intellij/plugin-class-loaders.html
- [ij-state] Persisting State of Components — https://plugins.jetbrains.com/docs/intellij/persisting-state-of-components.html
- [ij-ui] User Interface Components — https://plugins.jetbrains.com/docs/intellij/user-interface-components.html
- [ij-jcef] Embedded Browser (JCEF) — https://plugins.jetbrains.com/docs/intellij/embedded-browser-jcef.html
- [ij-dynamic] Dynamic Plugins — https://plugins.jetbrains.com/docs/intellij/dynamic-plugins.html
- [ij-split] Split Mode (Remote Development) — https://plugins.jetbrains.com/docs/intellij/split-mode-and-remote-development.html
- [ij-rpc] Remote Procedure Calls — https://plugins.jetbrains.com/docs/intellij/remote-procedure-calls.html
- [ij-mcp] IntelliJ IDEA, MCP Server — https://www.jetbrains.com/help/idea/mcp-server.html
- [mps-mcp] MPS, Writing an MCP tools plugin — https://www.jetbrains.com/help/mps/writing-mps-mcp-tools-plugin.html

Others

- [vs-ext] What is Visual Studio extensibility? — https://learn.microsoft.com/en-us/visualstudio/extensibility/visualstudio.extensibility/visualstudio-extensibility
- [vs-inside] Inside the VisualStudio.Extensibility SDK — https://learn.microsoft.com/en-us/visualstudio/extensibility/visualstudio.extensibility/inside-the-sdk/inside-the-sdk
- [vs-remoteui] Remote UI — https://learn.microsoft.com/en-us/visualstudio/extensibility/visualstudio-extensibility/how-it-works/remote-ui?view=visualstudio
- [vs-mef] Managed Extensibility Framework in the Editor — https://learn.microsoft.com/en-us/visualstudio/extensibility/managed-extensibility-framework-in-the-editor
- [jl-dev] JupyterLab, Develop Extensions — https://jupyterlab.readthedocs.io/en/latest/extension/extension_dev.html
- [jl-points] JupyterLab, Common Extension Points — https://jupyterlab.readthedocs.io/en/latest/extension/extension_points.html
- [bs-backend] Backstage, Backend System Architecture — https://backstage.io/docs/backend-system/architecture/index
- [bs-frontend] Backstage, Frontend System Architecture — https://backstage.io/docs/frontend-system/architecture/index
- [gf-backend] Grafana, Backend plugins — https://grafana.com/developers/plugin-tools/key-concepts/backend-plugins/
- [gf-types] Grafana, Plugin types and usage — https://grafana.com/developers/plugin-tools/key-concepts/plugin-types-usage
- [ob-anatomy] Obsidian, Anatomy of a plugin — https://docs.obsidian.md/Plugins/Getting+started/Anatomy+of+a+plugin
- [ob-component] Obsidian API, Component — https://docs.obsidian.md/Reference/TypeScript+API/Component
- [fg-run] Figma, How plugins run — https://developers.figma.com/docs/plugins/how-plugins-run/
- [office] Office Add-ins platform overview — https://learn.microsoft.com/en-us/office/dev/add-ins/overview/office-add-ins

Platform terms used in §7 (repository files, not external sources): `GLOSSARY.md` ("Platform") and
`subjects/platform/README.md` ("Decisions") in statewalker-root.
