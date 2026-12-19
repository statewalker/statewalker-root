# Fragment, application and key naming: reverse-domain ids, full keys, one mapping to packages

**Status**: accepted, 2026-12-14. Decided by the human in the grilling of
[statewalker-root#756](https://github.com/statewalker/statewalker-root/issues/756) (questions Q1
to Q28), from the research [fragment-naming](../research/fragment-naming.md) (#755). It amends
[fragment-manifest-and-extension-points](2026-11-18-fragment-manifest-and-extension-points.md),
[platform-project-and-fragment-repositories](2026-11-19-platform-project-and-fragment-repositories.md),
[kernel-and-core-fragments](2026-11-20-kernel-and-core-fragments.md) and
[platform-naming-and-layout](2026-12-10-platform-naming-and-layout.md). The platform's code base
is `apps/platform-model` ([prototype-is-the-platform](2026-12-14-prototype-is-the-platform.md));
the rename that applies this decision is
[statewalker-root#757](https://github.com/statewalker/statewalker-root/issues/757). Amended by
[library-package-families](2026-12-14-library-package-families.md): the libraries a fragment
wraps are named `@statewalker/core.{domain}[.{aspect}]`, not `{domain}.{aspect}`.

## Context

Every IDE platform the research read (Eclipse, Theia, IntelliJ, VS Code, Visual Studio) keeps a
permanent technical id apart from a translated display name, takes uniqueness from a namespace
someone owns, marks its built-ins with a reserved namespace, and ships translations apart, keyed by
the host's id. The prototype used `org.example.<name>` ids, a short command prefix unrelated to the
id (`files/save`), settings under the fragment id and sidecars `<id>.<locale>`. The earlier ADRs
named non-core fragments `org.statewalker.fragment-<name>`.

## Decision

1. **Global ids are reverse-domain** (Q2): lowercase parts of `[a-z0-9-]`, each starting with a
   letter, separated by dots, compared exactly (Q5). An id is permanent once a version is published
   (npm or a catalog): no aliases, no rename path; until the first release ids may change freely
   (Q6).
2. **Our namespaces:**
   - core fragments, shipped with the platform: `system.<name>`, refused by the kernel from any
     other fragment (Q3). Core includes `system.files`, `system.explorer`, `system.workbench`,
     `system.l10n` (Q4) and `system.s3` (Q9: S3 is a quasi-standard for distributed file systems,
     its adapter is `@statewalker/webrun-files-s3`), plus the existing `system.*` fragments as they
     move into the code base;
   - our other fragments: `org.statewalker.<name>`, without `fragment-` (Q9): `markdown`, `image`,
     `pdf`, `portable-text`;
   - applications: `org.statewalker.app.<name>`, in the same id space as fragments (Q14);
   - third parties: their own domain (`com.acme.crm`);
   - `org.example.*`: tests and examples only, refused by the catalog and any publish step (Q15).
3. **The other storage backends** (sqlite, opfs, node, a local folder) stay inside `system.files`;
   a backend becomes a `system.<backend>` fragment only when it has keys or a UI of its own (Q22).
4. **Every key is `<fragment id>/<local key>`** (Q12, Q16, Q17), with no short names: commands
   (`system.files/save`), adapters (`system.files/content`), views and surfaces, menus and menu
   items, keybindings, setting groups and settings (`system.l10n/locale`), vault keys
   (`system.s3/access-key`), translation keys, extension points, events and assets. The local key is
   `[a-z0-9-]` parts with `.` for grouping (`system.files/editors.default`), and one `/` only (Q18).
   Applications' keys follow the same form under the application id.
5. **Ownership is enforced** (Q19): the kernel refuses, at install and at assembly, a key a fragment
   declares under another fragment's id. A fragment contributes to another's extension point with
   items named under its own id (`org.statewalker.markdown/open-preview` in
   `system.workbench/menus`).
6. **`api.ts` holds the id** (Q20): every fragment's `api.ts` exports `export const ID = "<id>"` and
   the keys built from it (`` `${ID}/save` ``), and is the package's public entry for other
   fragments (`@statewalker/system.files/api`). No id string is written by hand elsewhere.
7. **Ids, packages and folders map one-to-one, checked by a test** (Q10, Q21):

   | Id | Package | Folder |
   |---|---|---|
   | `system.<name>` | `@statewalker/system.<name>` | `fragments/system.<name>` |
   | `org.statewalker.<name>` | `@statewalker/fragment.<name>` | `fragments/org.statewalker.<name>` |
   | `org.statewalker.app.<name>` | private, unpublished | `apps/<name>` |

   The `fragment.` prefix keeps fragment packages apart from the libraries (`core.*`, by the later
   [library-package-families](2026-12-14-library-package-families.md)) in
   npm's flat namespace. Third parties name their packages freely: the manifest carries the id, and
   a catalog checks the id's domain against the publisher once one exists (Q25).
8. **Stored and addressed by the full key** (Q13, Q26): settings are stored in the profile and
   exported under the full key, so they mean the same in every app runtime. Durable Object names
   (`<app runtime>/<fragment id>`), asset and client-module URLs (`fragments/<id>/assets/…`,
   `fragments/<id>.js`) and the edge's paths use the id as it is: `[a-z0-9.-]` needs no escaping.
9. **Tool names** (Q23): an agent- or MCP-exposed command's tool name is its key with `.` → `_` and
   `/` → `__` (`system.files/new-file` → `system_files__new-file`). Keys never contain `_`, so the
   mapping is reversible and collision-free, and `[A-Za-z0-9_-]` is valid for MCP (which also allows
   `.`, not `/`), the Anthropic API (`^[a-zA-Z0-9_-]{1,128}$`) and OpenAI (at most 64). The kernel
   refuses at install an exposed command whose tool name is longer than 64 characters.
10. **Translation sidecars declare no keys** (Q7, Q24, Q28): a sidecar only translates its host's
    keys, and names its host explicitly in its manifest (not parsed from the id).
    - `<host id>.l10n-<locale>`: one locale (`system.files.l10n-de`);
    - `<host id>.l10n`: several locales in one package (`system.files.l10n`: en, fr, de, es, it,
      uk, ru).

    For a key and a locale, a single-locale sidecar wins over a multi-locale one, which wins over
    the host's built-in texts. Two sidecars of the same kind for the same host and locale are
    refused at install.
11. **No capability ids for now** (Q8): requirements are expressed by typed tokens; IntelliJ-style
    module ids are revisited if a product must replace a core fragment.

## Considered options

The research's options ([fragment-naming](../research/fragment-naming.md) §7):
- **A, the earlier ADRs as they were** (`org.statewalker.fragment-<name>`): kept the
  reverse-domain form; dropped the `fragment-` part.
- **B, VS Code's `publisher.name`:** rejected (Q2): no registry owns publishers, a domain needs none.
- **C, a global id plus a short local name for commands, settings, URLs and tool names:** accepted
  in Q1, then reversed in Q12 and Q16 by the human: full keys everywhere, so a key always names its
  owner and can never clash between fragments.
- **D, capability ids:** deferred (Q8).

## Consequences

- `apps/platform-model` is renamed in one pull request (#757): every `org.example.*` id, sidecar,
  key, settings key, test and the tool-name mapping (`toolName` in `src/cells/runtime-cell.ts`).
- The module split (#759) names its fragment packages by the table in point 7.
- A `statewalker-fragment-<name>` repository of a non-core integration fragment
  ([platform-project-and-fragment-repositories](2026-11-19-platform-project-and-fragment-repositories.md))
  keeps its repository name; only the id and the package change. Files, explorer and s3 are core
  and ship with the platform, so the planned `statewalker-fragment-files` repository holds at most
  the non-core editors.

## Amendment, 2026-12-17: a fragment package's layout, and the old line's clashing names

Worked in the module split ([#759](https://github.com/statewalker/statewalker-root/issues/759), S10),
which applies point 7 to every fragment of `apps/platform-model`:

- **Layout.** A fragment package is `fragments/<id>/` in statewalker-platform: `src/` holds its
  `index.ts` (the fragment), `api.ts` (its contract) and the rest of its code, and its `assets/`
  and a sidecar's `messages.json`; a client half in React goes to `client/` (the repository's
  `check-no-react` keeps `src/` free of JSX), named from the fragment as `client.source:
  "../client/client.tsx"`. It exports `.` (the fragment) and `./api`; a client half that other code
  loads also `./client`. A sidecar exports `.` only. Every package is private until its first
  release is decided (#644).
- **Clashing names.** The old line's private `@statewalker/system.l10n` and
  `@statewalker/system.workbench` (folders `fragments/system.l10n`, `fragments/system.workbench`)
  held the names point 7 gives the platform model's fragments of those ids. They were never
  published, so they are renamed `@statewalker/system-legacy.l10n` and
  `@statewalker/system-legacy.workbench` (and their folders), as the old `kernel.core` became
  `kernel-legacy.core`; their fragment ids are unchanged. They go with the old applications
  ([#760](https://github.com/statewalker/statewalker-root/issues/760)).

## Amendment, 2026-12-17: library entries of a fragment package

By [minimal-core](2026-12-17-minimal-core.md) (#836): a fragment package may export library entries
beside `.`, `./api` and `./client` (`system.s3/backend`, `system.files/code-editor`) for code that
belongs to the fragment and that other packages load, instead of a separate `core.*` package.

## Amendment, 2026-12-19: the default sidecar ships in its host's package

By [packaging-and-first-publish](2026-12-19-packaging-and-first-publish.md) (#712): a fragment's `<id>.l10n` sidecar is the `./l10n` entry of its host fragment's package, keeping its own fragment id. Per-locale sidecars (`<id>.l10n-<locale>`) stay packages of their own.
