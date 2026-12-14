# How do Eclipse, Theia, IntelliJ, VS Code and Visual Studio name their plugins, and what follows for fragments?

Research for `statewalker/statewalker-root#755`. Sources read on 2026-12-14. Statements marked
**(inference)** are this note's own reasoning, not a source's claim. Most documentation sites
(code.visualstudio.com, learn.microsoft.com, plugins.jetbrains.com, eclipse.org) were not
reachable from the session, so the documentation was read from the projects' own repositories:

- `microsoft/vscode-docs` at `4a7b499` (2026-12-11); from `raw.githubusercontent.com` (branch
  heads of the day): `microsoft/vscode` `extensions/git/package.json` and
  `src/vs/platform/extensions/common/extensions.ts`, `microsoft/vscode-vsce` `src/validation.ts`,
  `microsoft/vscode-loc` `i18n/vscode-language-pack-de/package.json`, `microsoft/vscode-l10n`
  `README.md`;
- `JetBrains/intellij-sdk-docs` at `f14ee66` (2026-12-12), `JetBrains/intellij-plugin-verifier`
  at `cfb31c6` (2026-12-11);
- `eclipse-platform/eclipse.platform.releng.aggregator` at `742ce27` (2026-12-13), which now holds
  the ISV guide `eclipse.platform.common/bundles/org.eclipse.platform.doc.isv/` (shortened `isv/`
  below); `osgi/osgi` at `8c7184d` (2026-07-13, OSGi Core spec sources);
  `eclipse-equinox/p2` `FeaturesAction.java` and `eclipse-platform/eclipse.platform.ui`
  `bundles/org.eclipse.ui/{plugin.xml,META-INF/MANIFEST.MF}` (raw, branch heads);
  `eclipse-babel/server` at `fc52753` (2022-01-05);
- `eclipse-theia/theia` at `d4adb12` (2026-12-11) and raw `master`, `eclipse-theia/theia-website`
  at `381a4c3` (2026-12-07);
- `microsoft/VSExtensibility` at `b79f89b` (2026-11-13). `MicrosoftDocs/visualstudio-docs` (the
  VSIX schema reference) could not be cloned and learn.microsoft.com was refused by the proxy,
  so the VSIX part rests on manifests and samples, not on the schema reference.
- Ours: `statewalker-platform` at `15ba615` (2026-12-14), `apps/platform-model`.

Not found in any primary source read: Eclipse's `*.nl1` fragment convention (IBM's), the ids of
JetBrains' own language-pack plugins, JetBrains Marketplace rules for reserving a vendor
namespace beyond the descriptor docs, and the Marketplace's URL scheme for JetBrains plugins.

## Question

How do the five platforms form plugin ids, who owns a namespace, how built-ins differ from third
parties, where display names and translations live, how language packs and other companions are
named, how ids show up in dependencies, contribution ids, commands, settings and URLs, and what
they say about renaming? What do our decisions and the prototype do, and what naming options are
there for the grilling (`statewalker/statewalker-root#756`)?

## 1. Eclipse (OSGi bundles, plug-ins, p2)

- **Form.** The id is the OSGi `Bundle-SymbolicName`: `symbolic-name ::= token ( '.' token )*`,
  `token ::= ( alphanum | '_' | '-' )+` (`osgi.specs/docbook/core/001/introduction.xml:282,300`).
  It "specifies a non-localizable name", "together with a version must identify a unique bundle",
  and "should be based on the reverse domain name convention"
  (`osgi.specs/docbook/core/003/framework.module.xml`, `Bundle-SymbolicName`). Eclipse's own
  plugin.xml grammar says "all identifiers are case-sensitive" and allows only `a-z A-Z 0-9 _` in
  a token (`isv/reference/misc/plugin_manifest.html`, production rules). Example:
  `Bundle-SymbolicName: org.eclipse.ui; singleton:=true` (`org.eclipse.ui/META-INF/MANIFEST.MF`).
- **Namespace ownership.** By convention and governance, not by a registry: "All plug-ins,
  including the ones that are part of the Eclipse Platform ... must have unique identifiers
  following the same naming pattern as Java packages ... The plug-in namespace is managed
  hierarchically; do not create plug-in without prior approval from the owner of the enclosing
  namespace" (`isv/reference/misc/naming.html`, "Plug-ins and Extension Points"). The same page
  lists the assigned "major packages" under `org.eclipse` (`core`, `ui`, `jdt`, `equinox`...) and
  reserves the segments `internal`, `tests`, `examples` right after the major name. OSGi reserves
  `osgi.` for its own capability namespaces and recommends reverse-domain names for others
  (`framework.module.xml`, "Namespaces").
- **Built-ins vs third parties.** No difference in form: the platform's own bundles are ordinary
  reverse-domain ids under `org.eclipse.*` (`naming.html`).
- **Id vs display name.** `Bundle-Name` is the display name and is localisable with `%key`; the
  keys resolve in `OSGI-INF/l10n/bundle[_<locale>].properties`, or the base named by
  `Bundle-Localization`; "the Framework must always use the non-localized versions of headers
  that have Framework semantics" (`framework.module.xml`, "Localization"). Eclipse sets
  `Bundle-Localization: plugin`, `Bundle-Name: %Plugin.name`, and plugin.xml names such as
  `name="%ExtPoint.acceleratorConfigurations"` (`org.eclipse.ui`).
- **Language packs and companions.** OSGi fragments (`Fragment-Host: <host symbolic name>`)
  attach to a host; "A key use case for fragments is providing translation files for different
  locales ... shipped independently from the main application bundle" (`framework.module.xml`,
  "Fragment Bundles"). Eclipse's guide shows a translation fragment named
  `com.example.acme.fragmentofacmewebsupport` with `nl/<lang>/<COUNTRY>/` folders
  (`isv/guide/product_def_nl.htm`): the fragment id is free, only `Fragment-Host` ties it. The
  Babel project's generator names them `<host id>.nl_<lang>` (`Bundle-SymbolicName:
  $parent_plugin_id.nl_$language_iso`, `Bundle-Name: <host> <Language> NLS Support`,
  `Fragment-Host: <host>`) and groups them in features `org.eclipse.babel.nls_<project>_<lang>`
  (`eclipse-babel/server classes/export/generate1.php:348,355,505,559`). The `*.nl1` names were
  not found in a source read here.
- **Ids in other places.** Extension points are declared with a simple id ("cannot contain dot")
  qualified at run time by the plug-in id, or with a fully qualified id
  (`plugin_manifest.html`); so `org.eclipse.ui` declares `acceleratorConfigurations` and others
  extend `point="org.eclipse.ui.bindings"`. Command ids are qualified by convention,
  `org.eclipse.ui.file.close` (`org.eclipse.ui/plugin.xml`). p2 installable units take the bundle
  id; a feature `f` becomes `f.feature.group` and `f.feature.jar`
  (`FeaturesAction.java:151`).
- **Renaming.** No rename mechanism was found; the symbolic name plus version *is* the bundle's
  identity (`framework.module.xml`), so a new name is a new bundle **(inference)**.

## 2. Eclipse Theia

Theia has two kinds of plugins with two naming schemes.

- **Theia extensions** are npm packages: "an extension is an npm package that exposes any number of
  DI modules ... consumed by declaring them as a `dependency` in the `package.json`"
  (`theia-website src/docs/extensions.md:44-45`). The id is the npm name; Theia's own are scoped
  `@theia/<name>` (`@theia/core`, `@theia/ai-chat`, `examples/browser/package.json`), entry
  points are listed in `theiaExtensions` (`packages/core/package.json`). Namespace ownership is the
  npm scope; the npm rules on scopes were not read here **(inference: a scope belongs to the npm
  user or organisation that owns it)**.
- **Ids inside extensions are short and unqualified.** Core commands are `core.copy`,
  `core.paste`, `core.open` (`packages/core/src/browser/common-commands.ts`); colours and some
  actions reuse VS Code's ids (`workbench.action.toggleKeybindingsLog`, `activityBar.background`,
  `common-frontend-contribution.ts`), so Theia stays compatible with VS Code extensions.
- **VS Code plugins** keep VS Code's id, lower-cased: `${publisher.toLowerCase()}.${name.toLowerCase()}`,
  versioned as `<publisher>.<name>@<version>`, with `<unpublished>` when a plugin has no publisher
  (`packages/plugin-ext/src/common/plugin-identifiers.ts:29-44`). An application lists bundled ones
  by id (`"dbaeumer.vscode-eslint": "<vsix url>"`) and excludes built-ins by id
  (`"theiaPluginsExcludeIds": ["vscode.extension-editing", ...]`, root `package.json:121-132`).
- **Translations.** Theia is localised by installing VS Code language packs
  (`theia-website src/docs/i18n.md:7`); its own texts use `nls.localize(key, default)` with keys
  grouped by `/`, Theia's under `theia/<package>/...` (`'theia/core/common/showNextTabInGroup'`,
  `common-commands.ts`), and `localizeByDefault` reuses VS Code's keys as `vscode/<file>/<key>`
  (`packages/core/src/common/nls.ts:35,175`). The language pack service stores bundles per
  `pluginId` and locale (`plugin-ext/src/common/language-pack-service.ts:31-33`).

## 3. JetBrains IntelliJ Platform

- **Form.** `<id>`: "a fully qualified name similar to Java packages and must not collide with the
  ID of existing plugins ... Please use characters, numbers, and '.'/'-'/'_' symbols only and keep
  it reasonably short." Default: the `<name>` value
  (`topics/basics/plugin_structure/plugin_configuration_file.md:159-188`).
- **Namespace ownership.** JetBrains' plugin verifier (run for Marketplace uploads) warns on the
  prefixes `com.example`, `net.example`, `org.example`, `edu.example`, `com.intellij`,
  `org.jetbrains`, and on an id segment that is a product word (`intellij`, `pycharm`,
  `webstorm`, `rider`...) (`intellij-plugin-structure/structure-intellij/.../verifiers/PluginIdVerifier.kt:9-15`;
  both are `Level.WARNING`, `problems/MinorWarnings.kt:49,198`). For Plugin Model v2 content
  modules, a `namespace` "must be associated with the plugin's vendor at the Marketplace. Plugins
  developed by JetBrains may use the `jetbrains` namespace", 5 to 30 Latin letters, digits, `-`,
  `_` (`plugin_configuration_file.md:680-692`).
- **Built-ins vs third parties.** Bundled plugins use `com.intellij.*` ids (`com.intellij.java`,
  `plugin_dependencies.md:100`); third parties are told not to.
- **Modules: capability ids vs plugin ids.** "A _module_ can be thought of as a built-in plugin
  that ships as a non-removable part of a product"; depending on one "also expresses a plugin's
  compatibility with a product"; "All plugins should declare a dependency on
  `com.intellij.modules.platform`" (`topics/basics/getting_started/plugin_compatibility.md:15-17,48`).
  They are aliases: `<module value="com.intellij.modules.ruby-capable"/>` is declared by the core
  plugins of IntelliJ IDEA Ultimate and RubyMine, "the Ruby plugin has a dependency on that
  alias", and the docs say "Avoid adding new aliases" (`plugin_configuration_file.md:190-219`).
  The verifier treats any id or alias starting with `com.intellij.modules.` as a module
  (`plugin/dependencies/IdeModulePredicates.kt:38`, `DependsPluginDependency.kt:13`). So a
  dependency names either a plugin or a capability with the same syntax, and the prefix tells
  them apart.
- **Id vs display name.** `<name>` is "the user-visible plugin display name (Title Case)"
  (`plugin_configuration_file.md:221-241`). Action and group texts come from resource bundles
  declared with `<resource-bundle>`, not from plugin.xml (`topics/basics/action_system.md:324-340`).
- **Language packs.** "Language packs are IntelliJ Platform plugins containing translations of UI
  texts"; they declare `<languageBundle locale="zh-CN"/>`, an extension point "internal and must
  be used by JetBrains only"; files sit at the same paths as in the original JARs; since 2024.2
  they are bundled. Plugins may also bundle translations under `/localization/<lang>/<region>/`
  (`topics/reference_guide/localization/providing_translations.md:18-95`). The language packs'
  own plugin ids were not found in the docs.
- **Ids in other places.** Extension point full names are `<plugin id>.<name>`
  (`com.example.myplugin.myExtension`), platform ones `com.intellij.*`, with
  `defaultExtensionNs="com.intellij"` to shorten them; action, group and extension ids "must be
  unique across different plugins", and the docs recommend prepending the plugin id
  (`plugin_configuration_file.md:788-842,900-918,1100-1103,1439-1441`).
- **Renaming.** "Make sure to pick a stable ID, as the value cannot be changed later after public
  release" (`plugin_configuration_file.md:167`).

## 4. VS Code

- **Form.** The id "is always `${publisher}.${name}`" (`api/references/extension-manifest.md:39-40`).
  `name` "should be all lowercase with no spaces" and "must be unique to the Marketplace"; both
  parts must match `/^[a-z0-9][a-z0-9\-]*$/i` (`vscode-vsce src/validation.ts:5-33`). VS Code
  compares ids case-insensitively (`ExtensionIdentifier.toKey` lower-cases,
  `src/vs/platform/extensions/common/extensions.ts:461-499`); the German pack is published as
  `MS-CEINTL.vscode-language-pack-de` (`vscode-loc .../package.json`).
- **Namespace ownership.** The publisher id is a Marketplace account: "the unique identifier for
  your publisher ... used in your extension URLs. ID cannot be changed once created". A publisher
  can become *verified* by proving a domain (DNS TXT record, six months of history), which adds a
  badge, not a different id (`api/working-with-extensions/publishing-extension.md:228-238,463-514`).
- **Built-ins.** Built-in extensions use the publisher `vscode` (`extensions/git/package.json`:
  `"name": "git", "publisher": "vscode"`, so `vscode.git`); Microsoft's other extensions use
  `ms-*` publishers (`ms-vscode.wordcount`, `ms-python.python`).
- **Id vs display name.** `displayName` "must be unique to the Marketplace" too
  (`extension-manifest.md:23`). Static manifest strings are `%key%` placeholders resolved from
  `package.nls.json` and `package.nls.<locale>.json` beside the manifest, runtime strings from the
  `l10n` folder (`vscode-l10n README.md:8,32-75`; `extensions/git/package.json` has
  `"displayName": "%displayName%"`).
- **Language packs** are ordinary extensions in the reserved category `Language Packs`
  (`extension-manifest.md:154`) contributing `localizations` (`contribution-points.md:1029-1040`).
  One pack per language translates VS Code and many extensions, keyed by extension id:
  `"translations": [{"id": "vscode", ...}, {"id": "ms-vscode.js-debug", ...}, {"id": "vscode.bat", ...}]`
  (`vscode-loc`). Extension packs list members by id (`extensionPack`), dependencies likewise
  (`extensionDependencies`, `extension-manifest.md:39-40`).
- **Ids in other places.** Commands and settings are *not* required to carry the extension id,
  only to be unique: the built-in git extension uses `git.clone` and `git.enabled`; examples use
  `gitMagic.blame.dateFormat` for the extension `authorName.gitMagic`, and the settings UI drops a
  setting prefix that equals the extension name's suffix (`contribution-points.md:360-378`).
  Custom editor `viewType` "must be unique across all extensions ... for example
  `myAmazingExtension.svgPreview`" (`contribution-points.md:683-685`). Language-model tools: "Use
  the `{verb}_{noun}` format and prefix with your extension name to avoid collisions",
  e.g. `my-extension_queryDatabase` (`contribution-points.md`, `languageModelTools`). Marketplace
  URLs carry the id: `marketplace.visualstudio.com/items?itemName=ms-vscode.wordcount`
  (`extension-manifest.md:106`).
- **Renaming.** Publisher ids cannot change; an unpublished extension's name "is permanently
  reserved and cannot be reused, even by the original publisher"
  (`publishing-extension.md:237,331`).

## 5. Visual Studio (VSIX)

What was read is manifests and samples; the schema reference was not reachable.

- **Form.** `<Identity Id="d7c3f904-cc5a-4d47-aa25-81fb7c36df89" Version="1.3" Language="en-US"
  Publisher="Mads Kristensen" />`: the id is a GUID-like string and the publisher a free display
  name, with the manifest's language on the identity
  (`New_Extensibility_Model/Samples/CommentRemover/source.extension.vsixmanifest`). The newer
  VisualStudio.Extensibility model writes `id: "InsertGuid.c5481000-68da-416d-b337-32122a638980"`,
  a readable prefix plus a GUID, with `publisherName` and `displayName` beside it
  (`Samples/InsertGuid/InsertGuidExtension.cs:18-23`). Uniqueness comes from the GUID, not from a
  namespace owner **(inference)**.
- **Built-ins.** Product components use dotted Microsoft names as ids, e.g.
  `Microsoft.VisualStudio.Component.CoreEditor`, `Microsoft.VisualStudio.Pro` (same manifest,
  `Prerequisite`, `InstallationTarget`): capability-like ids, as JetBrains' modules.
- **Settings and texts.** Settings ids are `<category id>.<setting id>`, e.g.
  `settingsSample.textLength`, not qualified by the extension id; display names are `%key%`
  placeholders resolved from `.vsextension/string-resources.json`
  (`Samples/SettingsSample/README.md:158-171`, `SettingDefinitions.cs:12-37`). Localised VSIX
  manifests and Marketplace rules were not read.

## 6. Comparison with our platform

Our decisions: fragment ids are reverse-domain, globally unique and never change
([fragment-manifest-and-extension-points](../adr/2026-11-18-fragment-manifest-and-extension-points.md),
decision 1); core fragments use the reserved prefix `system.` which the kernel refuses from
others, and `org.statewalker.platform.*` was rejected because ids surface in settings exports,
logs, URLs and agent tool names
([kernel-and-core-fragments](../adr/2026-11-20-kernel-and-core-fragments.md), decision 3 and
"Considered options"); other fragments are `org.statewalker.fragment-<name>`, package
`@statewalker/fragment-<name>`
([platform-project-and-fragment-repositories](../adr/2026-11-19-platform-project-and-fragment-repositories.md),
restated as rules 2 and 5 of [platform-naming-and-layout](../adr/2026-12-10-platform-naming-and-layout.md)).
Extension points are `<fragment-id>/<name>`.

What the prototype does (`apps/platform-model`):

- **Fragment ids are reverse-domain, not bare.** The folders are bare (`fragments/files`), but the
  ids are `org.example.files`, `org.example.explorer`, `org.example.l10n`, `org.example.s3`...
  (`fragments/*/api.ts`, e.g. `export const FILES = "org.example.files"`). Apps are
  `org.example.files-app`, `org.example.notes-app` (`apps/files.ts:18`, `apps/notes.ts:13`).
- **Language sidecars** are fragments `<of>.<locale>`, `org.example.explorer.fr`, in folders
  `files.de` (`src/model/fragment.ts:319-335`, `defineSidecar`); the Eclipse/Babel pattern
  `<host>.nl_<lang>` without the `nl_`. A language pack may also translate another's namespace
  (`ARCHITECTURE.md`, "Languages").
- **Commands, adapters and views use a short prefix that is not the fragment id**:
  `files/save`, `files/content`, `markdown/editor`, `workbench/...` (`fragments/files/api.ts`,
  `test/runtime.test.ts:39`). Uniqueness is checked at assembly: "a taken id throws `Fragment
  "<id>": command "<cmd>" is taken`" (`ARCHITECTURE.md`, "Registration"). This is VS Code's and
  Theia's model (`git.clone`, `core.copy`), not Eclipse's or IntelliJ's (qualified by plugin id).
- **Settings** are `<fragment id>/<key>` (`src/model/fragment.ts:368`), e.g.
  `org.example.l10n/locale` (`ARCHITECTURE.md`, "Languages"); settings groups are short
  (`files.editors`). l10n namespaces and asset URLs are the fragment id:
  `fragments/<id>/assets/<file>`, client modules `fragments/${f.id}.js`
  (`src/cells/runtime-cell.ts:701`).
- **MCP tool names** derive from the command id, `files/new-file` → `files_new-file`
  (`src/cells/runtime-cell.ts:110`), close to VS Code's `{prefix}_{verb}{Noun}` advice.
- **Storage keys**: a fragment instance's Durable Object is `<app runtime>/<fragment id>`
  ([app-runtimes-and-fragment-instances](../adr/2026-12-11-app-runtimes-and-fragment-instances.md),
  decision 2), so a fragment id change orphans its data **(inference)**.

Where we stand against the five:

| | Plugin id | Built-ins | Owner enforcement | Commands / settings | Language companions |
|---|---|---|---|---|---|
| Eclipse | reverse-domain, case-sensitive | `org.eclipse.*`, same form | convention + project governance | qualified by plug-in id | OSGi fragment `<host>.nl_<lang>` (Babel), `Fragment-Host` |
| Theia | npm name `@scope/name`; VS Code ids for plugins | `@theia/*` | npm scope | short (`core.copy`) | VS Code language packs |
| IntelliJ | reverse-domain-like, stable | `com.intellij.*`; modules `com.intellij.modules.*` | verifier warnings + Marketplace vendor | qualified by plugin id (recommended) | language-pack plugins (internal EP), bundled `/localization/` |
| VS Code | `publisher.name`, case-insensitive | publisher `vscode` | Marketplace publisher account, verified domain badge | short (`git.clone`), unique only | one pack per language, translations keyed by extension id |
| Visual Studio | GUID (or `Name.GUID`) | `Microsoft.VisualStudio.*` component ids | GUID uniqueness | `category.setting` | not read |
| Ours (ADRs) | `org.statewalker.fragment-<name>`, `system.<name>` | `system.*`, refused to others by the kernel | kernel for `system.`; convention otherwise | ext points `<fragment-id>/<name>` | not decided |
| Ours (prototype) | `org.example.<name>` | none distinguished | assembly-time clash check | commands `files/save`; settings `<fragment id>/<key>` | sidecar `<id>.<locale>` |

Principles common to all five:

1. **Two names**: a technical id that is never translated and a display name that is
   (`Bundle-Name` / `%key`, `<name>` + bundles, `displayName` + `package.nls`, VSIX
   `DisplayName`). The id is never the thing a person reads.
2. **The id is permanent.** OSGi makes it the bundle's identity; IntelliJ: "cannot be changed later
   after public release"; VS Code: publisher id cannot change and unpublished names are never
   reused. None offers an alias or rename path for plugin ids (IntelliJ's module aliases are for
   capabilities, and discouraged for new use).
3. **Uniqueness comes from an owned namespace**: a DNS domain (Eclipse, IntelliJ), a registry
   account (VS Code publisher, npm scope), or a GUID (Visual Studio). Only VS Code and npm enforce
   ownership in a registry; Eclipse and IntelliJ rely on convention, review and warnings.
4. **Platform built-ins are marked by a reserved namespace** (`org.eclipse.*`, `com.intellij.*`,
   publisher `vscode`, `@theia/*`, `Microsoft.VisualStudio.*`), never by a different id syntax;
   IntelliJ adds capability ids (`com.intellij.modules.*`) that products, not plugins, provide.
5. **Translations ship apart, keyed by the host's id**: OSGi fragments with `Fragment-Host`, Babel
   `<host>.nl_<lang>`, VS Code packs whose `translations[].id` is the extension id, IntelliJ packs
   mirroring the host's paths.
6. **Contribution ids are either qualified by the plugin id** (Eclipse, IntelliJ extension points)
   **or short and checked for uniqueness** (VS Code and Theia commands and settings, VS settings);
   the platforms that chose short ids pay with collisions only caught at load time or by the
   Marketplace **(inference)**.

## 7. Options for the grilling (`statewalker/statewalker-root#756`)

These are options, not a decision. Each names fragment ids, core ids, app ids, language
companions and the ids that surface (commands, settings, URLs, tool names).

**Option A: keep the ADRs as they are (reverse-domain, `system.` reserved).**
Fragments `org.statewalker.fragment-<name>` (third parties `com.acme.<name>`), core `system.<name>`,
sidecars `<id>.<locale>`, commands short and clash-checked (`files/save`), settings
`<fragment id>/<key>`.
- For: matches Eclipse and IntelliJ, the two closest to our extension-point model; no registry
  needed; the kernel's `system.` refusal is stronger than any of them enforce.
- Against: `org.statewalker.fragment-` is long and brand-bearing in settings exports, URLs
  (`fragments/<id>/assets/...`), Durable Object names and l10n namespaces, the very surfaces the
  kernel ADR moved core ids away from for white-labelling; `fragment-` repeats what the id is.
  Commands use a prefix (`files/`) unrelated to the id, so nothing ties `files/save` to
  `org.statewalker.fragment-files` except the clash check.

**Option B: `publisher.name` (VS Code style).**
Ids `statewalker.files`, `acme.files`; core `system.<name>` stays as the reserved publisher (VS
Code's `vscode`); sidecars `statewalker.files.de` or one pack per language keyed by fragment id;
commands may keep short prefixes.
- For: short, readable in URLs, tool names and settings; a later registry can own publishers as
  the VS Code Marketplace and npm scopes do; Theia and VS Code users know the form.
- Against: without a registry nothing reserves a publisher (no DNS behind it); changes the ADRs'
  reverse-domain rule; two-segment ids leave no room for a project's sub-namespaces unless more
  dots are allowed.

**Option C: reverse-domain identity, short local name for everything that surfaces.**
The manifest carries the permanent id (`org.statewalker.fragment-files`) *and* a short name unique
within an app runtime (`files`), checked at assembly as commands are now. Commands, settings,
asset URLs, l10n namespaces and MCP tool names use the short name (`files/save`,
`files/confirmDelete`, `files_save`); storage and installation use the full id.
- For: what the prototype already does for commands; keeps global uniqueness and permanence where
  data lives, and short, brand-neutral strings where users and agents see them; similar to
  IntelliJ's `defaultExtensionNs` and VS Code's short command prefixes beside a qualified id.
- Against: two names to keep stable instead of one; a short-name clash between two third-party
  fragments blocks installing both in one app (VS Code has the same collision risk); settings
  exports keyed by short name are only meaningful inside one app.

**Option D: capability ids beside fragment ids (IntelliJ modules).**
Orthogonal to A to C: core functions are named as capabilities (`system.commands`,
`system.l10n`...) that a fragment `requires`, and a host or app provides; a fragment id names a
distribution unit only. Language sidecars are fragments whose id is `<host id>.<locale>` and that
declare their host, as OSGi's `Fragment-Host`.
- For: lets a product replace a core fragment without changing every dependant (IntelliJ's reason
  for `com.intellij.modules.*`); the prototype's typed tokens already express requirements by
  token rather than by fragment.
- Against: IntelliJ itself says "Avoid adding new aliases"; one more id kind to explain.

Open points any option has to settle: whether apps share the fragments' namespace (the prototype's
`org.example.files-app` does), whether ids are case-sensitive (Eclipse, IntelliJ) or folded (VS
Code, Theia), the allowed characters (VS Code forbids `.` and `_` inside a part, OSGi allows `-`
and `_`, Eclipse's plugin.xml tokens forbid `-`), and whether `org.example.*` stays allowed only
for examples and tests (IntelliJ's verifier warns on it).
