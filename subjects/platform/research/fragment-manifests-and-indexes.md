# Manifests and registry indexes of plugin platforms and package registries, and what a fragment manifest should copy

Research for [statewalker-root#962](https://github.com/statewalker/statewalker-root/issues/962),
map [#959](https://github.com/statewalker/statewalker-root/issues/959); background in
[fragment-marketplace-and-dx.md](fragment-marketplace-and-dx.md). Feeds the grilling ticket
[#963](https://github.com/statewalker/statewalker-root/issues/963), which decides. Date: 2026-12-20.
Read at statewalker-platform `main` 797cc42. Each claim cites a source key in brackets; the keys
resolve to URLs under "Sources".

## Short answer

Every system studied splits what it publishes into two documents. The **manifest** travels inside
the package, is written (or generated) by the author, and says what the unit is and adds: id,
version, host-version range, dependencies, static contributions, permissions, display texts and
icons. The **index** is written by the registry, lists packages and their versions, and adds what
only the registry knows: where the archive is, its hash and signature, when it was published,
whether a version is yanked or deprecated, provenance. JSR's index is two-level, and suits static
hosting best: a small mutable per-package `meta.json` (versions, yanked) and an immutable
`<version>_meta.json` cached forever [jsr-api]; npm serves one per-package packument, with an
abbreviated form for installers [npm-meta].

A fragment manifest (`fragment.json`) should copy: id and SemVer version (it has both), one
`engines` range on the kernel API (`engines.vscode`, `grafanaDependency`, `minAppVersion`), the
static contributions a host registers without loading code, with activation **inferred** from
them (VS Code since 1.74 [vsc-act]), declared permissions that an update cannot widen without new
consent (Chrome [cr-warn]), texts as keys with per-locale files (Chrome `_locales` [cr-i18n], VS
Code `package.nls.<locale>.json` [vsc-l10n]), and an icon by path. A static repository should copy
JSR's two-level layout, npm's `dist.integrity` (SRI) and `attestations`, Open VSX's per-version
`files` and `engines`, and Obsidian's rule that a client installs **the newest version whose host
range it satisfies** [obs-versions]. Nearly all of `fragment.json` can be generated from
`defineFragment` by the extractor that already writes the READMEs (`scripts/module-docs.ts`).

## 1. What each one holds

**VS Code** (`package.json`). Required: `name` (lowercase), `publisher`, `version` (SemVer),
`engines.vscode` (a range, "cannot be `*`"). Display: `displayName`, `description`, `categories`,
`keywords` (≤ 30), `icon` (≥ 128×128 px), `galleryBanner`, `badges`, `preview`. Relations:
`extensionDependencies`, `extensionPack`. Placement: `extensionKind`, `main`, `browser`. Trust:
`capabilities.untrustedWorkspaces` (`true`, `false`, `"limited"`) [vsc-manifest] [vsc-trust].
`contributes` holds commands (`command`, `title`, `category`, optional icon and enablement),
configuration (JSON Schema per setting, `default`, `scope`), menus, views, keybindings
[vsc-contrib], and for agents `languageModelTools` (`name`, `displayName`,
`modelDescription`, `userDescription`, `inputSchema`, `when`, `icon`) [vsc-tools]. Lazy
activation: `activationEvents` (`onCommand`, `onView`, `onLanguage`, `onStartupFinished`, `*`…);
since 1.74 contributed commands, views, languages, custom editors and auth providers activate the
extension without being listed [vsc-act]. L10n: `%key%` placeholders in `package.json` resolved
from `package.nls.json` and `package.nls.<locale>.json` [vsc-l10n]; runtime strings in
`l10n/bundle.l10n.<locale>.json`, found through the manifest's `l10n` field [vsc-l10n-dev].
No permission model: an extension has VS Code's own rights; the Marketplace signs every package,
VS Code checks the signature and, since 1.97, asks the user to trust a new publisher [vsc-sec].

**Open VSX** (the open registry of VS Code extensions). Its extension JSON per version carries
`namespace`, `name`, `version`, `targetPlatform`, `preRelease`, `engines`, `dependencies`,
`localizedLanguages`, `galleryColor`, `files` (`download`, `manifest`, `icon`, `readme`,
`changelog` → URLs), `allVersions` (version → metadata URL), `versionAlias`, `timestamp`,
`publishedWithTrustedPublishing`, `verified`, `deprecated` with a `replacement` [ovsx-json];
publishing supports trusted publishing and signature checks [ovsx-cli].

**Obsidian** (`manifest.json`). `id` (lowercase letters and hyphens, no "obsidian"), `name`,
`version` (`x.y.z`), `minAppVersion`, `description`, `author`, `authorUrl`, `fundingUrl`,
`isDesktopOnly` [obs-manifest]. No permissions, no l10n, no icon field. The index is one file,
`community-plugins.json` in a GitHub repository, whose entries are searched by `name`, `author`
and `description` [obs-releases]; the archive is a GitHub release whose tag equals the manifest's
version, with `main.js`, `manifest.json` and optional `styles.css` as assets [obs-submit]. An
app older than a plugin's `minAppVersion` reads `versions.json` (plugin version → minimum app
version) and installs the newest version it can run [obs-versions].

**Grafana** (`plugin.json`). Required: `id`, `type` (`app`, `datasource`, `panel`, `renderer`),
`name`, `info`, `dependencies`. `info`: `author`, `description`, `keywords`, `logos`,
`screenshots`, `version`, `updated` (build placeholders `%VERSION%`, `%TODAY%`).
`dependencies.grafanaDependency` is a node-semver range (required); `plugins` and
`extensions.exposedComponents` name what it needs from others. Permissions: `iam.permissions`
(action and scope for its service account) and `roles` (RBAC roles with default grants).
`extensions` (`addedLinks`, `exposedComponents`, `extensionPoints`…): "anything not declared
here won't work". Also `backend`, `preload`, `routes`, `languages` [graf-json].

**Chrome extensions** (MV3 `manifest.json`). `manifest_version: 3`, `name` (≤ 75 chars),
`version`, `description` (≤ 132 chars), `icons`, `default_locale`, `minimum_chrome_version`,
`background`, `update_url` [cr-manifest]. Permissions: `permissions` and `host_permissions`
granted at install, `optional_permissions` and `optional_host_permissions` granted at run time [cr-perms]; an update
that adds a permission with a warning **disables the extension until the user accepts**
[cr-warn]. L10n: `__MSG_name__` in the manifest, `_locales/<locale>/messages.json` with
`message` and a translator `description`, fallback locale → language → `default_locale`, and
predefined `@@ui_locale`, `@@bidi_dir` [cr-i18n]. Self-hosted index: an XML update manifest per
`update_url` with `appid`, `codebase` (archive URL), `version` and `prodversionmin`, polled every
few hours [cr-update].

**Backstage.** No manifest file: a `backstage` field in `package.json` holds `role`
(`frontend-plugin`, `backend-plugin`…), `pluginId`, `pluginPackages` (the packages of one plugin)
and `features` (generated at `prepack`) [bs-meta]. Distribution is plain npm, with no permissions,
host range or l10n of its own.

**Figma** (`manifest.json`). `name`, `id` (assigned by Figma), `api` (the API version), `main`,
`ui`, `editorType` (which editors it runs in), `networkAccess` (`allowedDomains`, `["none"]` for
none, a `reasoning` required for `*`), `permissions` (`currentuser`, `payments`…), `menu`,
`parameters` [fig-manifest].

**JSR** (`jsr.json`). `name` (`@scope/name`), `version` (SemVer), `exports`, `include`/`exclude`
[jsr-config]. Index: `https://jsr.io/@scope/name/meta.json` lists versions with `yanked`;
`<version>_meta.json` holds a `manifest` of every file with `size` and `checksum`
(`sha256-…`), the normalized `exports` and a module graph; version metadata and modules are
immutable and "can be cached indefinitely", so `yanked` lives only in the package document
[jsr-api]. Provenance: SLSA statements from GitHub Actions in Sigstore's Rekor log [jsr-trust].

**npm** (packument). Full form: `name`, `dist-tags`, `versions`, `time`, `readme`…
Abbreviated form (`Accept: application/vnd.npm.install-v1+json`): `name`, `modified`,
`dist-tags`, and per version `dependencies`, `peerDependencies`, `deprecated`, `engines`, `os`, `cpu`,
`dist`. `dist` holds `tarball`, `shasum`, `integrity` (SRI,
`<algo>-<base64>`), `fileCount`, `unpackedSize`, `signatures` [npm-meta], and, live today,
`attestations: { url, provenance: { predicateType: "https://slsa.dev/provenance/v1" } }`
(registry.npmjs.org, `vitest@5.1.2`, read 2026-12-20). Provenance is signed with Sigstore and
logged publicly; trusted publishing adds it without a flag; `npm audit signatures` verifies
[npm-prov].

## 2. What a fragment already declares

`defineFragment` holds `id`, `version`, `title`, `sidecarOf`/`locale`, `assets`, `settings`,
`rules` (default path rules), `requires` (tokens), `bindings` (`loader`, `workflows`, `objects`),
`server`, `client`, `start`, `steps` and `contributes` (`packages/core.kernel/src/fragment.ts`);
commands carry an input JSON Schema, `access` and `expose` (`tokens.ts`). `scripts/module-docs.ts`
already lists commands, view types, menus and keys, adapters, settings, server methods, bindings
and requires. Missing for a manifest: a kernel range (the package has only
`"@statewalker/core.kernel": "workspace:^"`), the hosts it runs on, a description, an icon, and
text keys in place of English strings.

## 3. Proposal (for #963 to decide)

**`fragment.json`**, generated from `defineFragment` and the package at build time, shipped in the
archive, never hand-written:

```jsonc
{
  "manifestVersion": 1,
  "id": "org.statewalker.hello", "version": "1.0.0",
  "package": "@statewalker/fragment.hello",            // npm name, when published there
  "title": "%title%", "description": "%description%",  // keys into l10n/<locale>.json
  "publisher": "org.statewalker", "license": "MIT",
  "repository": "…", "homepage": "…", "keywords": [], "categories": [],
  "icon": "assets/icon.svg", "brand": { "color": "#…", "theme": "dark" },
  "engines": { "@statewalker/core.kernel": "^0.1.0" }, // the API range a host must satisfy
  "hosts": ["node", "workerd", "cellb", "browser"],    // where it runs; checked by tests
  "requires": [{ "id": "system.l10n/api", "kind": "adapter", "from": "system.l10n" }],
  "permissions": { "bindings": ["workflows"], "network": [], "rules": [] }, // shown at consent
  "entries": { "runtime": "index.js", "api": "api.js", "client": "client.js" },
  "contributes": {                                      // registered without loading code
    "commands": [{ "id": "org.statewalker.hello/greet", "title": "%greet.title%",
                   "access": "write", "expose": ["agent", "mcp"], "input": { /* schema */ } }],
    "views": [], "menus": [], "adapters": [], "settings": [], "workflows": []
  },
  "activation": "lazy",                                 // "eager" when it has `start`
  "l10n": { "default": "en", "locales": ["en"], "path": "l10n/" },
  "sidecarOf": null, "locale": null
}
```

**Repository index**, static files, written by the publishing step:

- `index.json`: one entry per fragment, for search and listing (Obsidian's
  `community-plugins.json`): `id`, `title`, `description`, `publisher`, `icon` URL, `keywords`,
  `categories`, `latest`, `updated`, `sidecars` (ids of its l10n sidecars).
- `<id>/meta.json` (mutable, short cache): `id`, `tags` (`latest`, `next`), and `versions`, each
  with `engines`, `hosts`, `published`, `yanked`, `deprecated` (message, `replacement`). A client
  picks the newest non-yanked version whose `engines` the host satisfies.
- `<id>/<version>/fragment.json` and `<id>/<version>/meta.json` (immutable, cached forever):
  the manifest as built, plus `archive` (URL), `integrity` (SRI `sha512-…`), `size`, `files`
  (path → `sha256-…`, as JSR), `signatures`, `provenance` (attestation URL, SLSA predicate),
  `publishedBy`, `trustedPublishing`.

The archive's format and signing belong to #964 and #965; consent on install and widening on update
to #967.

## 4. Prior-art field → fragment equivalent

| Prior art | Field | Fragment equivalent |
|---|---|---|
| VS Code, Open VSX | `publisher`.`name`, namespace | `id` (reverse-DNS), `publisher` = its prefix |
| all | `version` (SemVer) | `version` (has it) |
| VS Code / Grafana / Obsidian / Chrome / Figma | `engines.vscode` / `grafanaDependency` / `minAppVersion` / `minimum_chrome_version` / `api` | `engines["@statewalker/core.kernel"]` |
| VS Code, Obsidian, Figma, Open VSX | `extensionKind`, `browser` / `isDesktopOnly` / `editorType` / `targetPlatform` | `hosts` |
| VS Code, Grafana | `extensionDependencies` / `dependencies.plugins`, `exposedComponents` | `requires` (tokens, with the providing fragment) |
| VS Code | `contributes.commands` | `contributes.commands` (id, title, access, expose, input) |
| VS Code | `contributes.languageModelTools` (`inputSchema`, `modelDescription`) | commands with `expose: ["agent","mcp"]` and `input` |
| VS Code, Grafana | `views`, `menus` / `extensions.addedLinks`, `extensionPoints` | `contributes.views`, `menus`, `adapters` |
| VS Code | `activationEvents` (inferred since 1.74) | `activation` derived: `lazy`, or `eager` with `start` |
| Chrome, Figma, Grafana | `permissions`, `host_permissions` / `networkAccess`, `permissions` / `iam`, `roles` | `permissions`: `bindings`, `network`, `rules`; command `access` |
| Chrome / VS Code | `default_locale`, `__MSG_x__`, `_locales` / `%x%`, `package.nls.<l>.json`, `l10n` | `l10n.default`, `%key%`, `l10n/<locale>.json`; sidecars (`sidecarOf`, `locale`) |
| VS Code, Chrome, Grafana | `icon` / `icons` / `info.logos` | `icon` (a file of `assets`) |
| VS Code, Grafana | `categories`, `keywords` / `info.keywords`, `screenshots` | `categories`, `keywords`, `screenshots` |
| npm | `dist-tags`, `deprecated`, `time` | `tags`, `deprecated`, `published` |
| npm, JSR | `dist.integrity`, `manifest[].checksum` | `integrity`, `files` |
| npm, JSR, Open VSX | `dist.attestations`, Rekor entry, `publishedWithTrustedPublishing` | `provenance`, `trustedPublishing` |
| Obsidian | `community-plugins.json`, `versions.json` | `index.json`; `engines` per version in `meta.json` |
| Open VSX | `files` (`download`, `manifest`, `icon`, `readme`, `changelog`) | `archive`, `fragment.json`, `icon`, README in the version folder |

## Sources

Read 2026-12-20.

- [vsc-manifest] VS Code extension manifest: https://code.visualstudio.com/api/references/extension-manifest
- [vsc-contrib] VS Code contribution points: https://code.visualstudio.com/api/references/contribution-points
- [vsc-act] VS Code activation events: https://code.visualstudio.com/api/references/activation-events
- [vsc-tools] VS Code language model tools: https://code.visualstudio.com/api/extension-guides/ai/tools
- [vsc-trust] VS Code workspace trust: https://code.visualstudio.com/api/extension-guides/workspace-trust
- [vsc-sec] VS Code extension runtime security: https://code.visualstudio.com/docs/configure/extensions/extension-runtime-security
- [vsc-l10n] microsoft/vscode-l10n: https://github.com/microsoft/vscode-l10n
- [vsc-l10n-dev] @vscode/l10n-dev: https://npmjs.com/package/@vscode/l10n-dev
- [ovsx-json] Open VSX `ExtensionJson`: https://github.com/eclipse-openvsx/openvsx/blob/master/server/src/main/java/org/eclipse/openvsx/json/ExtensionJson.java
- [ovsx-cli] Open VSX `ovsx` CLI: https://github.com/eclipse/openvsx/blob/master/cli/README.md
- [obs-manifest] Obsidian manifest: https://docs.obsidian.md/Reference/Manifest
- [obs-versions] Obsidian versions.json: https://docs.obsidian.md/Reference/Versions
- [obs-submit] Obsidian, submit your plugin: https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin
- [obs-releases] obsidian-releases README: https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/README.md
- [graf-json] Grafana plugin.json: https://grafana.com/developers/plugin-tools/reference/plugin-json
- [cr-manifest] Chrome manifest file format: https://developer.chrome.com/docs/extensions/reference/manifest
- [cr-perms] Chrome, declare permissions: https://developer.chrome.com/extensions/develop/concepts/declare-permissions
- [cr-warn] Chrome, permission warning guidelines: https://developer.chrome.com/extensions/develop/concepts/permission-warnings
- [cr-i18n] Chrome i18n API: https://developer.chrome.com/docs/extensions/reference/api/i18n
- [cr-update] Chrome auto update: https://developer.chrome.com/docs/apps/autoupdate/
- [bs-meta] Backstage package metadata: https://backstage.io/docs/tooling/package-metadata
- [fig-manifest] Figma plugin manifest: https://developers.figma.com/docs/plugins/manifest
- [jsr-config] JSR package configuration: https://jsr.io/docs/package-configuration
- [jsr-api] JSR API: https://jsr.io/docs/api
- [jsr-trust] JSR provenance and trust: https://jsr.io/docs/trust
- [npm-meta] npm registry, package metadata: https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md
- [npm-prov] npm, generating provenance statements: https://docs.npmjs.com/generating-provenance-statements
