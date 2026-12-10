# Proposal C: naming and organizing the platform's modules

Lens: mobile and OS platforms (Android/Jetpack, Now in Android, Apple frameworks and bundles,
Swift packages). Scope `@acme/`, reverse-DNS root `org.acme`.

The scheme in one sentence: **a unit has a reverse-DNS id like an Apple bundle. Its npm name comes
from that id by a fixed rule and ends in a kind suffix (`.unit`, `.feature`, `.app`), the way
`Foo.framework`, `Foo.appex` and `Foo.app` do. Libraries have no suffix and use Jetpack-style
variant suffixes (`-react`, `-node`, `-workers`, `-testing`). Each repository uses the same
Now-in-Android layout: `core/`, `units/`, `features/`, `apps/`, `tooling/`.**

---

## 1. Principles

1. **The kind is in the name, as an extension.** A reader sees from the npm name alone whether a
   package is a library, an installable unit, a feature or an application (`workspace`,
   `workspace.unit`, `platform.feature`, `notes.app`). *Why:* Apple's bundle extensions (`.framework`,
   `.appex`, `.app`, `.bundle`) make the kind obvious and machine-checkable. A suffix (not a
   prefix) keeps a library next to the unit that wraps it in every sorted list: `settings`,
   `settings-react`, `settings.unit`.
2. **Ids are permanent and reverse-DNS. npm names are derived from them.** Unit, feature and
   application ids look like `org.acme.files.explorer`. The npm name is computed: drop `org.acme.`,
   turn dots into hyphens, add the kind suffix. *Why:* bundle ids and Android `applicationId`
   outlive every rename of the shipping artifact, and third parties need a namespace they own
   (`com.example.*`) without asking the platform. One derivation rule means nobody invents names.
3. **A contained thing's id is prefixed by its container's id.** A feature's units carry the
   feature id as their prefix (`org.acme.files` contains `org.acme.files.explorer`). *Why:* Apple
   requires an app extension's bundle id to start with its host app's id, so ownership shows in
   the id and namespaces cannot collide. System units are the exception: they sit directly under
   `org.acme.*`, the reserved namespace, the way `com.apple.*` system apps do.
4. **Model and view are separate artifacts. View artifacts are opt-in suffixes.** The React-free
   model is the base name, and React lives in `<base>-react`, the way `lifecycle-runtime` and
   `lifecycle-runtime-compose` (or Foundation and SwiftUI) are split. A `-react` package exists
   only when something other than the unit itself imports it. Otherwise the UI stays inside the
   unit's `client` part. *Why:* the brief requires portable non-UI code, and an extra package per
   unit "just in case" doubles the surface you have to publish.
5. **Runtime targets are suffixes, never forks.** `-browser`, `-node` and `-workers` mark code
   that runs only on that runtime. The unsuffixed package must run everywhere. *Why:* this is the
   Jetpack `-ktx`/`-android` pattern and the Swift package platform-conditional target. Portability
   then becomes a rule you can lint on the name.
6. **One installable unit = one npm package = one version.** Client, server, migrations, l10n
   and schemas are subpath exports of that package (`./client`, `./server`, `./manifest.json`),
   never sibling packages. *Why:* an Apple bundle is one signed, versioned thing even when it holds
   an extension and resources. Splitting client and server packages would make two versions out of
   what the brief defines as the single unit of versioning and upgrade.
7. **A feature is a package with a manifest and no code.** *Why:* Eclipse features and the
   Jetpack BOM (`compose-bom`) show that "released together" needs its own versioned artifact, one
   that an application can depend on by range.
8. **The same folder layout in every repository** (`core/ units/ features/ apps/ tooling/
   legacy/`), with empty ones omitted. *Why:* Now in Android's `:core:*`, `:feature:*` and `:app`
   layering lets an agent or a newcomer guess where a thing is in any repository. The folder name
   is the package name without the scope, so the mapping is mechanical.
9. **Published names are never reused.** A retired name is deprecated on npm and stays dead. New
   names are free to change until their first publish. *Why:* the brief's cost model, and the
   AndroidX migration: a clean new namespace made the old one safe to freeze.
10. **Repositories follow release cadence and layering, not module count.** Code that has to be
    released together shares a repository. Code that can be released alone gets its own. *Why:*
    one changeset run per repository, and published packages depend downward only.

## 2. Naming convention

### Grammar

```
library     := @acme/<domain>[-<facet>]*[-<runtime>][-react][-testing]
unit        := @acme/<derived-id>.unit
feature     := @acme/<derived-id>.feature
application := @acme/<derived-id>.app
tool CLI    := bin "acme-<verb-group>"           (package: @acme/<domain>-tools[-node])
starter     := @acme/create-app                  (npm create @acme/app)

domain, facet := [a-z][a-z0-9]*                  (one word each; hyphen separates words)
runtime       := browser | node | workers
derived-id    := id without "org.acme.", "." → "-"

unit id     := <reverse-dns>(.<segment>)+        e.g. org.acme.files.editor.markdown
feature id  := <reverse-dns>.<feature>           e.g. org.acme.files
app id      := <reverse-dns>.apps.<name>         e.g. org.acme.apps.notes
system unit := org.acme.<name>                   (reserved: only the platform may publish)
```

Order of library suffixes, from general to specific: facet, runtime, `-react`, `-testing`
(`resources-testing`, `unit-host-workers`, `workspace-react`). `-testing` follows the androidx
convention (`room-testing`) for fakes and test doubles.

### Examples

| Kind | Id | npm |
|---|---|---|
| Library, portable | — | `@acme/resources` |
| Library, React bindings | — | `@acme/workspace-react` |
| Library, runtime-specific | — | `@acme/unit-host-workers` |
| Library, test fakes | — | `@acme/resources-testing` |
| System unit | `org.acme.settings` | `@acme/settings.unit` |
| Feature unit | `org.acme.files.editor.markdown` | `@acme/files-editor-markdown.unit` |
| Third-party unit | `com.example.kanban` | `@example/kanban.unit` (their scope, same suffix) |
| Feature | `org.acme.files` | `@acme/files.feature` |
| Platform feature | `org.acme.platform` | `@acme/platform.feature` |
| Application | `org.acme.apps.notes` | `@acme/notes.app` (the `apps-` segment is dropped) |
| Tooling | — | `@acme/unit-tools`, `@acme/unit-tools-node` (bin `acme-unit`) |

Note: dots are valid in npm names. The `.unit`/`.feature`/`.app` suffix is the one place a dot
appears in a name, so a lint rule ("a package with `manifest.json` must end in `.unit`") can check it.

### Extension points, commands, settings

Ids of things a unit declares are prefixed by the unit id, as Android permissions and intent
actions are (`android.permission.CAMERA`): `org.acme.workbench.views` (extension point),
`org.acme.files.explorer.command.rename` (command), `org.acme.appearance.theme` (settings key
group). Inside a manifest, a relative form `.views` means "under my own id".

### URI schemes

Keep `workspace:`, `project:` and `resource:`, and keep the `resource+<adapter>:` form, which is
good (it reads like `git+ssh:`). Add one rule: an adapter name contributed by a non-system unit is
reverse-DNS (`resource+com.example.csv://foo/a.csv`). Only system and platform-feature adapters get
short names (`markdown`, `image`, `text`, `ast`). This is Apple's UTI rule (`public.png`
versus `com.example.doc`), and it prevents two third-party units from both claiming `+csv`.

## 3. Code organization

### Repositories

| Repository | Holds | Why alone |
|---|---|---|
| `acme-runtime` | A1–A4: registry, unit API, unit tooling, server-part hosts | The "kernel": React-free, changes rarely, everything else depends on it |
| `acme-platform` | C porcelain, B system units, D UI kit, A5 shell, the platform feature | Released together as one SDK version (like an iOS SDK). The shell needs system units and the kit |
| `acme-files` | E1 files workbench | Feature, own cadence |
| `acme-vcs` | E2 version control | Feature, own cadence |
| `acme-webapps` | E3 web apps | Feature, own cadence |
| `acme-apps` | F all demo apps and the template | Mostly manifests; they move together and test the stack end to end |
| `acme-legacy` | G, frozen | Maintenance branch only, see §6 |

Why the shell goes in `acme-platform`, not the runtime: the browser shell renders the vault unlock
screen (profile unit) and loads the UI kit through the import map. It is the "SpringBoard" of the
platform, an app-level thing, not a kernel.

### Top-level folders (every repository, omit the empty ones)

```
core/       libraries (no manifest)              ~ NiA :core:*
units/      installable units                    ~ NiA :feature:*  / Apple .appex targets
features/   feature manifests (no code)          ~ compose-bom
apps/       application definitions              ~ NiA :app
tooling/    build/CI helpers for this repository, not published (published tools live in core/)
docs/  .changeset/  package.json  pnpm-workspace.yaml
```

The folder name equals the unscoped package name: `core/workspace-react/` holds
`@acme/workspace-react`, and `units/settings.unit/` holds `@acme/settings.unit`.

### Inside a library

```
core/resources/
  package.json        exports: ".", "./testing" only if no separate -testing package
  src/index.ts        public API only; everything else under src/internal/
  src/internal/
  test/
  README.md
```

### Inside an installable unit (an Apple bundle, flattened)

```
units/files-explorer.unit/
  manifest.json       id, version, requires (unit ids + ranges), extensionPoints,
                      extensions, commands (OpenAPI ref), settings (schema refs),
                      l10n, client/server entry points, migrations   ~ Info.plist
  src/model/          React-free state and logic the client and server share
  src/client/         UI part; may import react, @acme/ui-kit, @acme/unit-api
  src/server/         server part; host-agnostic, the hosts adapt it
  migrations/         0001-<slug>.ts … ordered data migrations, each with down()
  schemas/            settings and command schemas (JSON Schema / OpenAPI)
  l10n/<lang>.json    localization bundles                            ~ <lang>.lproj
  assets/             icons
  package.json        exports "./client", "./server", "./manifest.json"
```

A unit's `src/model` should be thin. Real logic belongs in a `core/` library the unit wraps, so it
stays usable without the platform (the brief's "units are thin wrappers").

### Inside a feature

```
features/files.feature/
  feature.json        id, version, label, units: [{id, version}] (exact), libraries: [...]
  package.json        dependencies: the same units at the same exact versions
  README.md
```

### Inside an application

```
apps/notes.app/
  app.json            id, version, brand, requires: features and units with ranges,
                      layout (initial workbench layout), defaults (settings overrides)
  brand/              logo, icons, colour tokens (consumed by the appearance unit)
  units/              optional: the app's own tiny units, ids org.acme.apps.notes.<x>
  package.json        dependencies mirror app.json; scripts call acme-shell dev/build
```

## 4. Features and application references

- **A feature is a published, code-free package** (`@acme/files.feature`) whose `feature.json`
  pins **exact** unit versions, like an Eclipse feature's `<plugin version>` or a Jetpack BOM.
  Its `package.json` declares the same versions, so plain npm resolution and the platform catalog
  agree. All of a feature's packages are in one changesets "fixed" group, and the feature version
  moves with every release of any of its units.
- **The platform itself is a feature**: `@acme/platform.feature` (`org.acme.platform`) pins the
  13 system units. Shells refuse to boot an app whose platform range is not satisfied.
- **An application references features by range and loose units by range** in `app.json`:

```json
{
  "id": "org.acme.apps.files",
  "version": "1.4.0",
  "brand": { "name": "Acme Files", "icon": "brand/icon.svg" },
  "requires": {
    "features": { "org.acme.platform": "^3.0.0", "org.acme.files": "^2.1.0" },
    "units":    { "com.example.kanban": "^1.0.0" }
  },
  "layout": "layout.json"
}
```

  The shell resolves ranges against the catalog, expands features into their exact unit sets, and
  hands the result to the registry. When the same unit is reached twice, the feature pin wins over
  a loose range (the BOM rule). If two pins conflict, install fails, and nothing is silently
  upgraded.
- Ids, not npm names, appear in manifests. npm names appear only in `package.json`, so a
  catalog that is not npm (an archive server, a peer) works the same way.

## 5. Full mapping

| # | Module | Name | Repository | Folder |
|---|---|---|---|---|
| A1 | Loader / registry | `@acme/unit-registry` | acme-runtime | `core/unit-registry` |
| A2 | Unit client API | `@acme/unit-api` | acme-runtime | `core/unit-api` |
| A3 | Unit tooling (portable) | `@acme/unit-tools` (bin `acme-unit`) | acme-runtime | `core/unit-tools` |
| A3 | Unit tooling (bundler) | `@acme/unit-tools-node` | acme-runtime | `core/unit-tools-node` |
| A4 | Host, Cloudflare-compatible | `@acme/unit-host-workers` | acme-runtime | `core/unit-host-workers` |
| A4 | Host, Node + jobs | `@acme/unit-host-node` | acme-runtime | `core/unit-host-node` |
| A5 | Shell, browser | `@acme/shell-browser` | acme-platform | `core/shell-browser` |
| A5 | Shell, Node (dev server, build) | `@acme/shell-node` (bin `acme-shell`) | acme-platform | `core/shell-node` |
| B1 | Declarative UI (A2UI) | `org.acme.a2ui` → `@acme/a2ui.unit`; lib `@acme/a2ui`, `@acme/a2ui-react` | acme-platform | `units/a2ui.unit`, `core/a2ui*` |
| B2 | Agents | `org.acme.agents` → `@acme/agents.unit`; lib `@acme/agents` | acme-platform | `units/agents.unit` |
| B3 | Appearance | `org.acme.appearance` → `@acme/appearance.unit` | acme-platform | `units/appearance.unit` |
| B4 | Commands | `org.acme.commands` → `@acme/commands.unit`; lib `@acme/commands` | acme-platform | `units/commands.unit` |
| B5 | Unit management | `org.acme.units` → `@acme/units.unit` | acme-platform | `units/units.unit` |
| B6 | Device services | `org.acme.device` → `@acme/device.unit`; lib `@acme/device-browser` | acme-platform | `units/device.unit` |
| B7 | Localization | `org.acme.l10n` → `@acme/l10n.unit`; lib `@acme/l10n` | acme-platform | `units/l10n.unit` |
| B8 | Profile + vault | `org.acme.profile` → `@acme/profile.unit`; lib `@acme/profile`, `@acme/vault` | acme-platform | `units/profile.unit` |
| B9 | Security | `org.acme.security` → `@acme/security.unit`; lib `@acme/security` | acme-platform | `units/security.unit` |
| B10 | Settings | `org.acme.settings` → `@acme/settings.unit`; lib `@acme/settings` | acme-platform | `units/settings.unit` |
| B11 | Tasks | `org.acme.tasks` → `@acme/tasks.unit`; lib `@acme/tasks` | acme-platform | `units/tasks.unit` |
| B12 | Workbench | `org.acme.workbench` → `@acme/workbench.unit`; lib `@acme/workbench`, `@acme/workbench-react` | acme-platform | `units/workbench.unit` |
| B13 | Workspace unit | `org.acme.workspace` → `@acme/workspace.unit` | acme-platform | `units/workspace.unit` |
| B* | The 13 together | `org.acme.platform` → `@acme/platform.feature` | acme-platform | `features/platform.feature` |
| C | Workspace + Project + Resource (porcelain) | `@acme/workspace` (exports `Workspace`, `Project`, `Resource`) | acme-platform | `core/workspace` |
| C | Resource model (URIs, mounts, storage contract, MIME, streams) | `@acme/resources`; fakes `@acme/resources-testing` | acme-platform | `core/resources` |
| C | React bindings | `@acme/workspace-react` (`useWorkspace`, `useProject`, `useResource`, `useAdapter`) | acme-platform | `core/workspace-react` |
| D1 | Component kit | `@acme/ui-kit` | acme-platform | `core/ui-kit` |
| E1 | Files workbench feature | `org.acme.files` → `@acme/files.feature` | acme-files | `features/files.feature` |
| E1 | Explorer unit | `org.acme.files.explorer` → `@acme/files-explorer.unit` | acme-files | `units/files-explorer.unit` |
| E1 | Text editor | `org.acme.files.editor.text` → `@acme/files-editor-text.unit` | acme-files | `units/files-editor-text.unit` |
| E1 | Markdown editor | `org.acme.files.editor.markdown` → `@acme/files-editor-markdown.unit` | acme-files | `units/…` |
| E1 | Rich-text editor | `org.acme.files.editor.richtext` → `@acme/files-editor-richtext.unit` | acme-files | `units/…` |
| E1 | Image viewer | `org.acme.files.viewer.image` → `@acme/files-viewer-image.unit` | acme-files | `units/…` |
| E1 | S3 storage unit | `org.acme.files.storage.s3` → `@acme/files-storage-s3.unit` | acme-files | `units/…` |
| E1 | Explorer UI state model | `@acme/explorer` | acme-files | `core/explorer` |
| E1 | Tree/panel components | `@acme/explorer-react` | acme-files | `core/explorer-react` |
| E1 | Editor components | `@acme/editors-react` | acme-files | `core/editors-react` |
| E2 | Version control | `org.acme.vcs` → `@acme/vcs.feature`; unit `org.acme.vcs.git` → `@acme/vcs-git.unit` | acme-vcs | `features/`, `units/` |
| E3 | Web apps | `org.acme.webapps` → `@acme/webapps.feature`; units `…webapps.preview`, `…webapps.serve` | acme-webapps | `features/`, `units/` |
| F | AI assistant | `org.acme.apps.assistant` → `@acme/assistant.app`; own units `…assistant.chat`, `.planner`, `.modelproxy` | acme-apps | `apps/assistant.app` |
| F | Notes | `org.acme.apps.notes` → `@acme/notes.app` | acme-apps | `apps/notes.app` |
| F | Notebook sandbox | `org.acme.apps.notebook` → `@acme/notebook.app` | acme-apps | `apps/notebook.app` |
| F | Files app | `org.acme.apps.files` → `@acme/files.app` | acme-apps | `apps/files.app` |
| F | Template | `org.acme.apps.template` → `@acme/template.app`, plus `@acme/create-app` | acme-apps | `apps/template.app`, `core/create-app` |
| G | Legacy generation | old names unchanged, frozen; bridge `org.acme.legacy` → `@acme/legacy.unit` | acme-legacy | `legacy/*` |

Library naming for the system units follows principle 4: a model library exists when the logic
is useful outside the unit (settings, commands, tasks, vault). Appearance and unit management may
need none. B4 commands is the one model every unit touches, so `@acme/commands` should be the
lowest library in `acme-platform` (or move down into `acme-runtime` if the registry needs it).

## 6. Retiring the legacy generation

The model is AndroidX replacing the Support Library: a new namespace, a frozen old one, a bridge,
and a mechanical migration tool.

1. **Freeze.** Move every legacy package unchanged into `acme-legacy/legacy/<old-name>/`, on a
   `maintenance` branch. Releases are patch-only (security and breakage fixes), through CI as
   usual. Never rename them: their published names are the contract with the two external apps.
2. **No name collisions by construction.** The new scheme's units carry `.unit`, `.feature` and
   `.app` suffixes, and its libraries take new domain names. If an old library name equals a
   new one, the new one takes a different word, never a major bump of the old package. A major
   bump would make `npm update` pull a different product into the external apps.
3. **Bridge unit** `@acme/legacy.unit` (`org.acme.legacy`), installable into the new shell. It
   translates the old JSON declarative UI to A2UI, registers old host commands as commands
   in the new command model, and reads the old workspace model through `@acme/workspace`. The
   external apps can then move to the new shell first and port their screens one at a time.
   This is Jetifier's role, applied at runtime.
4. **Codemod** `acme-unit migrate` (in `@acme/unit-tools-node`), driven by a table from old
   import path to new package and symbol. It rewrites imports and turns old registrations into
   a `manifest.json`.
5. **Deprecate on npm** only when both external apps have shipped on the new generation:
   `npm deprecate <old>@"*" "Replaced by @acme/…; see migration guide"`. The packages stay
   installable. Archive `acme-legacy` after one more cycle with no patch release.

## 7. Inspirations

**Taken**

- *Apple bundles:* kind as a name extension (`.app`/`.appex`/`.framework` become
  `.app`/`.unit`/plain); reverse-DNS ids; an extension's id prefixed by its host's id;
  `Info.plist` as the single manifest; `.lproj`-like `l10n/` per unit; UTI-style namespacing
  for resource adapters; `com.apple.*` becomes the reserved `org.acme.*` for system units.
- *Foundation / SwiftUI and Jetpack `-compose`:* the model library and its UI binding are separate
  artifacts, and the UI one carries a suffix.
- *Jetpack:* the variant suffix grammar (`-ktx`, `-testing`, `-android` become `-react`,
  `-testing`, `-node`/`-workers`). The BOM becomes the feature package with exact pins. The
  AndroidX migration becomes the legacy plan: new namespace, Jetifier-style bridge, codemod.
- *Now in Android:* `core/`, `feature/` (here `units/`) and `app/` layering repeated in every
  repository, and apps as thin assemblies.
- *Swift Package Manager:* one package with several products and targets. A unit is one package
  with `./client` and `./server` products and platform-conditional code.
- *Eclipse features / p2:* features pin exact versions while apps use ranges.

**Rejected**

- *Android's `:feature:` naming in package names* (`feature-files-explorer`): "feature" means
  something else here (an Eclipse feature), so modules are called `units/`.
- *Apple's CamelCase names* (`FilesExplorer`): npm and URL conventions are lowercase.
- *Separate client and server packages per unit* (like an Android app with an attached service
  APK): this breaks "one unit = one version". Subpath exports are enough.
- *A mono-repository for everything* (Android's AOSP style): a single changeset stream would make
  every feature release a platform release.
- *Encoding the repository in the name* (`@acme/platform-settings`): repositories split and merge,
  so a name that includes one becomes a lie, and npm names are expensive to change.
- *Android's package name = application id*: ids stay reverse-DNS, and npm names are derived from
  them, because npm scopes cannot express `com.example`.

## 8. Pros and cons

**Pros**

- You can tell the kind of any package from its name, and lint it.
- Ids never change, and npm names are computed, so there is no naming debate per module.
- Third parties get collision-free ids, adapters and commands with no registry of names.
- Every library sorts beside its unit (`settings`, `settings-react`, `settings.unit`).
- React-free versus React, and portable versus runtime-bound, are visible in the name.
- Features have a real, versioned artifact, so an app's dependency is one line per feature.
- Legacy consumers keep working untouched while a bridge lets them migrate step by step.

**Cons**

- Dots in npm names are legal but unusual. Some tools and humans will read `settings.unit` as a
  file. Mitigation: the folder name is the same string, which helps search.
- Derived npm names for deep units get long (`@acme/files-editor-markdown.unit`).
- Two identifiers per unit (id and npm name) means one mapping to explain, even though the
  mapping is mechanical.
- `acme-platform` is large: 13 units, the porcelain, the kit and the shell, all released
  together. A fast-moving unit (agents) drags the SDK version. It can be split out later as its
  own feature repository without renaming anything, because names do not encode repositories.
- Feature packages with exact pins force a feature release for every unit patch (the BOM tax).
- The prefix rule ties a unit's id to its feature forever. Moving a unit to another feature means
  a new id and a migration, which is the same cost Apple imposes on extensions.
- `org.acme` presumes the project controls a matching domain. If it does not, pick one now:
  changing the id root later is the most expensive rename in the scheme.
