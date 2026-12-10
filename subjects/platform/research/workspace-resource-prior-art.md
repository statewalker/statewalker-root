# How do established platforms shape a workspace / project / resource layer with adapters?

Research for [statewalker-root#702](https://github.com/statewalker/statewalker-root/issues/702),
part of the map [statewalker-root#699](https://github.com/statewalker/statewalker-root/issues/699)
(the porcelain API: Workspace, Project, Resource, extended through adapters), 2026-12-10.

## Sources

All read as source code on 2026-12-10 (default branches), because the documentation sites
(`help.eclipse.org`, `code.visualstudio.com`, `rfc-editor.org`) were not reachable from this
session. The source is the owner of every claim below, so nothing is lost but the prose guides.

- **Eclipse Platform**, [eclipse-platform/eclipse.platform](https://github.com/eclipse-platform/eclipse.platform)
  `master`, bundle `resources/bundles/org.eclipse.core.resources`: `IWorkspace`, `IResource`,
  `IResourceChangeEvent`, `IResourceDelta`, `IncrementalProjectBuilder`, `IProjectNature`,
  `IMarker`, `ProjectScope`, and `schema/natures.exsd`, `markers.exsd`;
  `team/bundles/org.eclipse.team.core/.../RepositoryProvider.java`;
  the adapters extension point is in Equinox (below).
- **Equinox** (where the adapter API lives),
  [eclipse-equinox/equinox](https://github.com/eclipse-equinox/equinox) `master`,
  `bundles/org.eclipse.equinox.common/src/org/eclipse/core/runtime/`: `IAdaptable`,
  `IAdapterManager`, `IAdapterFactory`, `Adapters`, `PlatformObject`; and
  `bundles/org.eclipse.equinox.registry/schema/adapters.exsd`.
- **VS Code**, [microsoft/vscode](https://github.com/microsoft/vscode) `main`:
  `src/vscode-dts/vscode.d.ts` (the extension API), `src/vs/workbench/contrib/customEditor/common/extensionPoint.ts`,
  `extensions/git/src/fileSystemProvider.ts` and `uri.ts`,
  `extensions/markdown-language-features/package.json`.
- **Eclipse Theia**, [eclipse-theia/theia](https://github.com/eclipse-theia/theia) `master`:
  `packages/core/src/common/resource.ts`, `packages/core/src/browser/opener-service.ts`,
  `label-provider.ts`, `packages/filesystem/src/browser/file-service.ts`.
- **Nextcloud**: [nextcloud/groupfolders](https://github.com/nextcloud/groupfolders) `master`
  (`lib/ACL/ACLStorageWrapper.php`, `ACLCacheWrapper.php`, `ACLManager.php`,
  `lib/Mount/MountProvider.php`); [nextcloud/server](https://github.com/nextcloud/server) `master`
  (`lib/private/Files/Storage/Wrapper/PermissionsMask.php`).
- **Ours**: statewalker-platform at `068e0a5` (2026-12-09), `packages/workspace.core` (README and
  `src/`); webrun-files at `311edb0` (2026-12-03), `packages/webrun-files-composite/src`.

Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## Answer

The three IDE platforms solve "one file, many views" in two different ways, and a good porcelain
needs both:

1. **Adapters on a handle** (Eclipse `IAdaptable`): `resource.getAdapter(T)` returns an object of
   type `T` for that resource, made by a factory that an extension registered for the source type.
   In-process, typed, not addressable.
2. **Addressable derived resources** (VS Code `FileSystemProvider` / `TextDocumentContentProvider`,
   Theia `ResourceResolver`): the derived view has its own URI (`git:/a.ts?{"ref":"HEAD"}`), so
   editors, commands and caches treat it like any other resource, with its own change events.

Caching of derived views is, in all three, **the provider's own job**, keyed by the view's identity
and invalidated by the platform's change events. Eclipse adds a persistent layer: incremental
builders write **derived** resources and **markers**, from resource deltas.

None of the IDE platforms filters per user: they are single-user, and their "hidden" or "read-only"
flags are about clutter and editing, not security. Per-user filtering is a server concern, and
Nextcloud enforces it **at the storage layer**, beneath every API including its metadata cache and
search, with a wrapper built per user when the user's mounts are set up.

Extensions contribute adapters **declaratively** first (Eclipse `plugin.xml`, VS Code
`package.json` `contributes`, Theia DI contribution points), so the platform knows what exists
without loading the extension's code. Settings, secrets, commands and l10n hang off the workspace
(or the extension context) and are **namespaced by the contributor** and **scoped** (application,
workspace, project, resource).

## 1. Eclipse Platform

### Workspace, project, resource

`IWorkspace` holds the resource tree (root, projects, folders, files). Resources are **handles**:
the same holds for markers, which "do not hold the attributes themselves but rather uniquely refer
to the attribute container. As such, their state may change underneath the handle with no warning"
([IMarker.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IMarker.java)).
Every mutation runs inside a workspace operation: `IWorkspace.run(action, rule, flags, monitor)`
"allows clients to call a number of methods that modify resources and only have resource change
event notifications reported at the end of the entire batch", and the scheduling `rule` limits
which resources the action may change; changes outside the rule fail
([IWorkspace.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IWorkspace.java)).

### Adapters: `IAdaptable` and `IAdapterManager`

- `IAdaptable.getAdapter(Class<T>)`: "Adaptable objects can be dynamically extended to provide
  different interfaces (or 'adapters'). Adapters are created by adapter factories, which are in turn
  managed by type by adapter managers." `PlatformObject` forwards to the global adapter manager
  ([IAdaptable.java](https://github.com/eclipse-equinox/equinox/blob/master/bundles/org.eclipse.equinox.common/src/org/eclipse/core/runtime/IAdaptable.java),
  [PlatformObject.java](https://github.com/eclipse-equinox/equinox/blob/master/bundles/org.eclipse.equinox.common/src/org/eclipse/core/runtime/PlatformObject.java)).
- Factories are registered **per adaptable type** (`registerAdapters(factory, IResource.class)`),
  and lookup walks the adaptable's class order: the class, its superclasses, then a breadth-first
  walk of interfaces (`computeClassOrder`). So a factory registered for `IFile` applies to every
  file, and one for `IResource` to everything
  ([IAdapterManager.java](https://github.com/eclipse-equinox/equinox/blob/master/bundles/org.eclipse.equinox.common/src/org/eclipse/core/runtime/IAdapterManager.java)).
- **Lazy, declarative contribution.** The extension point `org.eclipse.core.runtime.adapters`
  declares `adaptableType`, the factory `class` and each adapter `type` it yields
  ([adapters.exsd](https://github.com/eclipse-equinox/equinox/blob/master/bundles/org.eclipse.equinox.registry/schema/adapters.exsd)).
  The manager therefore knows which adapters *could* exist before the plug-in loads:
  `queryAdapter` answers `NONE`, `NOT_LOADED` or `LOADED`; `getAdapter` "will never cause plug-ins
  to be loaded", `loadAdapter` will and "should be used judiciously"; `computeAdapterTypes` lists
  what a type can become, with no guarantee that a factory returns non-null.
- **The manager does not cache adapters.** A factory that wants one instance per resource caches it
  itself; the manager's own Javadoc example keeps it in a resource **session property**
  (`res.getSessionProperty(key)` … `setSessionProperty(key, v)`).
- `Adapters.adapt(obj, T, allowActivation)` is the recommended entry: it checks `instanceof`, then
  `IAdaptable.getAdapter`, then the manager, and asserts the result really is a `T`
  ([Adapters.java](https://github.com/eclipse-equinox/equinox/blob/master/bundles/org.eclipse.equinox.common/src/org/eclipse/core/runtime/Adapters.java)).

### Per-resource state: session and persistent properties, derived, hidden

From [IResource.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IResource.java):

- **Session properties** "are intended to be used as a caching mechanism", kept in memory, and
  "lost when a resource is deleted from the workspace, when the parent project is closed, or when
  the workspace is closed". **Persistent properties** are short strings (2 KB) stored on disk.
  Both are keyed by a `QualifiedName` whose qualifier "must be the unique identifier of the
  declaring plug-in". This is Eclipse's cache-for-derived-views slot: lifetime bound to the
  resource, namespaced by contributor.
- **Derived** resources are "created in the course of translating, compiling, copying, or otherwise
  processing other files. Derived resources are not original data, and can be recreated from other
  resources"; team providers leave them out of version control by default.
- **Hidden** and **team-private** resources "are invisible to most clients": tree walks skip them
  unless asked (`INCLUDE_HIDDEN`, `INCLUDE_TEAM_PRIVATE_MEMBERS`). This is visibility, not access
  control.

### Change events and deltas

[IResourceChangeEvent.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IResourceChangeEvent.java)
defines `PRE_BUILD`, `POST_BUILD`, `POST_CHANGE`, `PRE_CLOSE`, `PRE_DELETE`, `PRE_REFRESH`.
`POST_CHANGE` carries a hierarchical delta rooted at the workspace root, the same for every
listener, and "the workspace is closed for change during notification". A delta node
([IResourceDelta.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IResourceDelta.java))
has a kind (`ADDED`, `REMOVED`, `CHANGED`) and flags: `CONTENT`, `MOVED_FROM`/`MOVED_TO`,
`COPIED_FROM`, `OPEN`, `TYPE`, `MARKERS`, `REPLACED`, `DESCRIPTION`, `ENCODING`, `DERIVED_CHANGED`,
…, plus `getMarkerDeltas()`. Listeners are told *what kind of change* happened, so a cache can drop
only what the change affects (an encoding change invalidates text but not bytes).

### Natures, builders, markers

- A **nature** "associates lifecycle behaviour with a project" and is installed **per project**
  (`IProject.setDescription`), recorded in the project description (`.project`), with
  `configure()`/`deconfigure()` called on add/remove. The extension point lets a nature declare
  `requires-nature`, `one-of-nature` (mutually exclusive category), the `builder` ids it controls,
  and the `content-type`s it is associated with
  ([natures.exsd](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/schema/natures.exsd),
  [IProjectNature.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IProjectNature.java)).
- An **incremental builder** runs with a kind (`FULL_BUILD`, `INCREMENTAL_BUILD`, `AUTO_BUILD`,
  `CLEAN_BUILD`) and reads `getDelta(project)`: "the changes in the given project since the last
  time this builder was run". A `null` delta means "assume that unspecified changes have occurred";
  a builder returns the other projects whose deltas it wants next time; `forgetLastBuiltState()`
  forces a full rebuild
  ([IncrementalProjectBuilder.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IncrementalProjectBuilder.java)).
- **Markers** are typed annotations on resources ("a general mechanism for associating notes and
  meta-data with resources"): a type in a multiple-inheritance type system (`problemmarker`,
  `taskmarker`, `bookmark`, `textmarker`), attributes, and a `persistent` flag. Builders write
  them; views (Problems, Tasks) read them; changes show in the delta (`MARKERS` flag)
  ([IMarker.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/IMarker.java)).

### Team (repository) providers

A `RepositoryProvider` is mapped to a project (`RepositoryProvider.map(project, id)`); "the
lifecycle of these instances is similar to that of the platform's 'nature' mechanism". It
contributes hooks the workspace calls: a `FileModificationValidator` (`validateEdit`,
`validateSave`), an `IMoveDeleteHook`, a `IFileHistoryProvider`, a rule factory, and it is itself
adaptable
([RepositoryProvider.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/team/bundles/org.eclipse.team.core/src/org/eclipse/team/core/RepositoryProvider.java)).
`IWorkspace.validateEdit(files, context)` asks the provider before files are modified; without one,
it only checks read-only flags. This is Eclipse's one "policy hook beneath the API": a per-project
component that can veto edits, moves and deletes.

### Settings

Preferences have scopes; `ProjectScope` stores a project's preferences "in the project's content
area", under `/project/<projectName>/<qualifier>`, the qualifier again being the plug-in id
([ProjectScope.java](https://github.com/eclipse-platform/eclipse.platform/blob/master/resources/bundles/org.eclipse.core.resources/src/org/eclipse/core/resources/ProjectScope.java)).

## 2. VS Code

From [vscode.d.ts](https://github.com/microsoft/vscode/blob/main/src/vscode-dts/vscode.d.ts)
unless noted.

- **One file system, many schemes.** `workspace.fs` "allows to interact with local and remote
  files". Extensions add a `FileSystemProvider` per URI scheme; "there can only be one provider per
  scheme". Options: `isCaseSensitive`, `isReadonly` (a boolean or a message shown as the reason).
  A provider fires `onDidChangeFile` for watched URIs and must advance `mtime` on change,
  "otherwise there may be optimizations in place that will not show the change". Errors are typed:
  `FileNotFound`, `FileExists`, `NoPermissions`, `Unavailable`, … Activation is lazy:
  `onFileSystem:<scheme>`.
- **Virtual documents.** `TextDocumentContentProvider` "allows to add readonly documents to the
  editor, such as source from a dll or generated html from md", registered per scheme, with an
  optional `onDidChange: Event<Uri>` to refresh.
- **A derived view as a URI, in practice: the Git extension.** `toGitUri(uri, ref)` makes a
  `git:` URI whose query is `{"path": …, "ref": …}`, optionally renaming the extension (`.git`)
  "as a mitigation for extensions like ESLint showing warnings and errors for git URIs"
  ([uri.ts](https://github.com/microsoft/vscode/blob/main/extensions/git/src/uri.ts)). Its
  `GitFileSystemProvider` keeps a `Map` of URIs it served; when a repository changes it fires
  `Changed` for every cached URI under that repository root (throttled, and deferred until the
  window has focus), and every five minutes drops rows older than three minutes unless the
  document is open
  ([fileSystemProvider.ts](https://github.com/microsoft/vscode/blob/main/extensions/git/src/fileSystemProvider.ts)).
  So: the cache is the provider's, the invalidation key is "source changed under this root", and
  eviction is bounded by both age and use.
- **Custom editors** (a different view of the same file, not a different file).
  `CustomReadonlyEditorProvider.openCustomDocument` is called the first time an editor opens a
  resource; the `CustomDocument` is reused by further editors and disposed "when there are no more
  references". The contribution (`contributes.customEditors`) declares a `viewType`, a `selector`
  of `filenamePattern` globs, and a `priority`: `default` (used automatically), `option` (via
  "Reopen With"), `explicit`
  ([extensionPoint.ts](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/customEditor/common/extensionPoint.ts)).
  The Markdown extension contributes a preview as an `option` editor for `*.md` and friends
  ([package.json](https://github.com/microsoft/vscode/blob/main/extensions/markdown-language-features/package.json)).
- **Workspace trust.** `workspace.isTrusted` and `onDidGrantWorkspaceTrust`. An extension declares
  in its manifest `capabilities.untrustedWorkspaces.supported` (`true`/`false`/`"limited"`) and
  `restrictedConfigurations`, the settings it ignores from an untrusted workspace (the Markdown
  extension lists `markdown.styles` and two others). Trust is a property of the *workspace*, checked
  by the platform before it activates or configures extensions.
- **Settings, state, secrets, l10n hang off two objects.** `workspace.getConfiguration(section,
  scope)`, where "scope can be a resource or a language identifier or both", so a setting resolves
  per resource. The per-extension `ExtensionContext` holds `workspaceState` and `globalState`
  (`Memento`s, the latter with `setKeysForSync`), and `secrets: SecretStorage` (`get`, `store`,
  `delete`, `keys`), which is per extension and "independent of the current opened workspace".
  `l10n.t(message, …args)` looks up the extension's bundle for `env.language`.

## 3. Eclipse Theia

- **Resources are resolved by priority.** A `ResourceResolver` has `priority` and
  `resolve(uri)`, which rejects if it cannot provide; `DefaultResourceProvider` sorts resolvers by
  descending priority and returns the first that resolves. A `Resource` is
  `readContents()`, optional `saveContents()`, optional `onDidChangeContents`
  ([resource.ts](https://github.com/eclipse-theia/theia/blob/master/packages/core/src/common/resource.ts)).
- **The same "who handles this?" pattern everywhere.** `OpenHandler.canHandle(uri)` returns "a
  nonzero number if this handler can open … A returned value indicating a priority"
  ([opener-service.ts](https://github.com/eclipse-theia/theia/blob/master/packages/core/src/browser/opener-service.ts));
  `LabelProviderContribution.canHandle(element)` likewise, and the label provider delegates to the
  highest
  ([label-provider.ts](https://github.com/eclipse-theia/theia/blob/master/packages/core/src/browser/label-provider.ts)).
  This is how several contributors can claim the same file and the best one wins, without a
  central table.
- **File service.** `FileService.registerProvider(scheme, provider)`; a `FileServiceContribution`
  registers providers lazily on `onWillActivateFileSystemProvider`; providers declare
  capabilities and a `readOnlyMessage`; a `FileOperationParticipant` may change a working copy
  before it is saved
  ([file-service.ts](https://github.com/eclipse-theia/theia/blob/master/packages/filesystem/src/browser/file-service.ts)).
  Contributions are collected through DI (`ContributionProvider<T>`), Theia's analogue of
  extension points.

## 4. Access-filtered file systems: Nextcloud

- **Where it is enforced: a storage wrapper, per user.** Group folders build each user's mounts in
  `MountProvider.getMountsForUser(IUser $user, …)`, with an `ACLManager` made for that user
  (`$this->aclManagerFactory->getACLManager($user)`)
  ([MountProvider.php](https://github.com/nextcloud/groupfolders/blob/master/lib/Mount/MountProvider.php)).
  `ACLStorageWrapper` wraps the storage and checks the user's effective permissions on **every**
  primitive: `isReadable`, `stat`, `file_exists`, `fopen`, `rename`, `copy`, `unlink`, … and
  `opendir` drops the entries the user cannot read, so they are not visible at all
  ([ACLStorageWrapper.php](https://github.com/nextcloud/groupfolders/blob/master/lib/ACL/ACLStorageWrapper.php)).
- **The metadata cache and search are filtered too.** `ACLCacheWrapper.formatCacheEntry` ANDs the
  entry's permissions with the ACL and returns `false` (drops the entry) when nothing is left;
  folder listings, `search`, `searchByMime` and `searchQuery` all pass through it, and
  `getSearchFilter` builds a query that excludes paths the user cannot read
  ([ACLCacheWrapper.php](https://github.com/nextcloud/groupfolders/blob/master/lib/ACL/ACLCacheWrapper.php)).
  A shared index is safe only because every read of it is filtered for the current user.
- **Rules are cached per request and user** ("one ACLManager per user") and inherited down the
  path, with explicit handling of users in several groups
  ([ACLManager.php](https://github.com/nextcloud/groupfolders/blob/master/lib/ACL/ACLManager.php)).
- The core `PermissionsMask` wrapper restricts update/create/delete/share, but "the read
  permissions can't be masked": hiding needs the dedicated wrapper above
  ([PermissionsMask.php](https://github.com/nextcloud/server/blob/master/lib/private/Files/Storage/Wrapper/PermissionsMask.php)).

**(inference)** The pattern: identity is bound when the file system is *assembled* for a user, not
passed on every call; the filter sits beneath every API (files, cache, search), so no higher layer
can forget it.

## 5. Where we stand (`workspace.core`, `webrun-files-composite`)

- `Workspace`, `Project`, `Resource` extend `Adaptable`. `requireAdapter(Type)` resolves a
  handle-local `setAdapter`, then **one** factory per (level, type) in `AdaptersRegistry`, then the
  class itself; a factory may return `null`, which is cached. Instances are cached strongly per
  handle; handles live in LRUs (1000 resources, 256 projects, one hour), so eviction drops adapter
  instances (`adaptable.ts`, `adapters-registry.ts`, README "Internals").
- Derived values use `newReference`: weak, dependency-tracked (`TextAdapter.textRef` →
  `JsonAdapter.jsonRef`). `TextAdapter.setText` resets its reference; nothing resets it on an
  external change (`text-adapter.ts`, `references.ts`). `ProjectWatcher` polls separately.
- Natures are applied **to the workspace** (`applyNature(workspace, nature)` registers adapters for
  every project), not recorded per project (`nature.ts`). Builders run on `webrun-builder`
  collections, with state under `.project/state/build`.
- `Settings` and `Secrets` are workspace adapters keyed by plain strings, stored under `.project/`;
  no namespace by contributor, no scope chain (`settings.ts`, README).
- No user identity anywhere in the package. The file system layer already has the pieces:
  `CompositeFilesApi` says access control is "intentionally **not** part of this class — wrap with
  `GuardedFilesApi` or `FilteredFilesApi`"; `FilteredFilesApi` hides paths "as if the path did not
  exist"; `GuardedFilesApi` checks per operation, and `list` checks the path "AND each directory
  entry".

## What to borrow / avoid

For the porcelain layer of map #699.

**Borrow**

1. **Two faces for a derived view: an adapter and an address.** Keep `resource.requireAdapter(T)`
   for in-process typed access (Eclipse), and give every derived view a stable address as well
   (VS Code `git:` URIs, Theia resolvers), e.g. the source path plus a view id and parameters. The
   address is what views, commands, agents and caches refer to, and what goes through access
   checks. `TS → AST`, `TS → minified JS`, `PNG → JPG (w=320)`, `PNG → metadata JSON` are then
   one mechanism.
2. **Selection by predicate and priority, not one factory per type.** Several contributors can
   offer "JS from this file" (TS, CoffeeScript); choose with Eclipse's type order generalised to
   content types, or Theia's `canHandle(resource) → priority`. Let the user pick among `option`
   views like VS Code's "Reopen With" (`default` / `option` / `explicit`).
3. **Declarative contributions in the fragment manifest.** A fragment declares `{from: content
   type or glob, to: view type, id, priority}` before its code loads (Eclipse `adapters.exsd`, VS
   Code `contributes.customEditors`). The registry can then answer "what views exist for this
   file?" without activating anything (Eclipse `queryAdapter` → `NOT_LOADED`), which the files
   explorer and agents need.
4. **Cache keyed by source version, invalidated by one change stream.** Key derived values by
   (view address, source version: mtime/etag/hash), so a stale entry can never be served. Drive
   invalidation from one batched, typed delta stream (Eclipse `POST_CHANGE` with `CONTENT`,
   `MOVED_*`, `ENCODING` flags), not from `setText` alone; bound memory by age and use (Git
   provider). Keep cheap views lazy and in memory (Eclipse session properties ≈ our `newReference`);
   make expensive or shared ones **builder outputs** marked derived, persisted, and re-run from
   deltas (Eclipse builders + derived resources ≈ our `ProjectBuilder`).
5. **Identity bound at assembly, filtering beneath the porcelain.** Build each user's workspace
   over a `FilesApi` already wrapped for that user (`FilteredFilesApi` + `GuardedFilesApi`), as
   Nextcloud builds mounts per user. Every porcelain call, every adapter and every derived view
   then reads through the filter, and cannot forget it.
6. **Filter shared indexes on read.** Builder outputs and indexes computed once for a project are
   shared across users; filter every query result for the current user (Nextcloud
   `ACLCacheWrapper`), or compute them per user. Derived-view caches must include the identity
   (or the ACL scope) in their key when the view can reveal more than the user's visible inputs.
7. **Per-project natures, recorded in the project.** Store a project's natures in its description
   with `requires` / `one-of` constraints and `configure`/`deconfigure` (Eclipse), instead of
   applying every nature to every project.
8. **Markers as a first-class resource aspect.** Typed, persistent-or-not annotations that
   builders write and views read (problems, tasks, AI review comments), with changes in the delta.
9. **A policy hook per project.** Something like the team provider's `validateEdit` / move-delete
   hook, where history (git) and access rules can veto or prepare edits.
10. **Settings, secrets and state namespaced by contributor and scoped.** Key by fragment id
    (Eclipse `QualifiedName`, VS Code per-extension `SecretStorage`), resolve settings along
    user → workspace → project → resource (Eclipse preference scopes, VS Code
    `getConfiguration(section, scope)`), and let a fragment declare which settings it refuses from
    an untrusted workspace (VS Code `restrictedConfigurations`). Commands and `l10n` hang off the
    workspace, contributed declaratively.

**Avoid**

1. **Global singletons.** Eclipse's `Platform.getAdapterManager()` is process-wide; ours must be
   per workspace (and therefore per user), as `AdaptersRegistry` already is.
2. **Treating "hidden" as security.** Eclipse's hidden and team-private flags, and VS Code's
   `isReadonly`, are UX. Hiding for access reasons belongs in the file-system wrapper, with
   "not found" rather than "forbidden" for unreadable paths, as `FilteredFilesApi` already does.
3. **Adapter instances that hold state only in memory on evictable handles.** Our LRU can drop a
   `Project` and its adapters; Eclipse keeps such state on the resource (session properties) or on
   disk. Keep the cache in a store keyed by address and version, not on the handle.
4. **One provider per scheme with no fallback** (VS Code `registerFileSystemProvider` throws if the
   scheme is taken). Prefer priority-ordered resolution (Theia) for views.
5. **Platform-wide trust as the only gate.** VS Code's trust is one bit per workspace; with several
   users per workspace we need trust and permissions per user and per fragment **(inference)**.
