# Static fragment repositories: index, archive format, integrity and signatures

**Asked in** [statewalker-root#964](https://github.com/statewalker/statewalker-root/issues/964),
a research ticket of the map [#959](https://github.com/statewalker/statewalker-root/issues/959)
(background: [fragment-marketplace-and-dx](fragment-marketplace-and-dx.md)). It informs the
grilling ticket [#965](https://github.com/statewalker/statewalker-root/issues/965) (the archive and
the layout) and meets [#211](https://github.com/statewalker/statewalker-root/issues/211) (signing).
**Read at:** statewalker-root `main` 638bc6b, statewalker-platform `main` 797cc42, the run-time
loading note `runtime-loaded-fragments.md` on the branch `claude/project-thread-r76f6u`
(2026-12-20).

## Answer

A repository of fragments can be plain static files if it follows **JSR's shape, not npm's**: a
small **mutable index** with a short cache time, **immutable per-version metadata** listing every
file with its hash, and the files as **separate content-addressed modules**, cached for a year
with CORS open. A tab imports them by URL, checked by the import map's `integrity` key; Node, or
a Worker handing strings to the Worker Loader, fetches and checks the hash. No host unpacks a
tarball; a zip remains only as an export for side-loading.

The archive hash is the hash of the version's manifest, which lists each file's hash.
Authenticity is #211's signed statement, made with the publisher's Ed25519 key and published next
to the manifest; Ed25519 verification is in WebCrypto in browsers and Workers. From TUF, take only
`expires` and an increasing `version` on the signed index and revocation lists; its full roles
and Sigstore's keyless signing need online services a static host does not run.

## How the others do it

| Registry | Index | Per-version metadata | Archive | Integrity | Signature |
|---|---|---|---|---|---|
| npm | packument per package, full or abbreviated (`Accept: application/vnd.npm.install-v1+json`), `max-age=300` [npm-meta] | inside the packument, `versions[v].dist` | one `.tgz` per version | `dist.integrity` = SRI `sha512-…` | registry ECDSA P-256 over `name@version:integrity`, keys at `/-/npm/v1/keys` [npm-sig]; Sigstore provenance bundles at `/-/npm/v1/attestations/…` |
| JSR | `/@scope/name/meta.json`, `max-age=14400` | `/@scope/name/<v>_meta.json`: `manifest` with `size` and `checksum: sha256-…` per file, plus the module graph and exports; immutable, `max-age=31536000` [jsr-api] | **no archive**: every file at its own URL, immutable, `access-control-allow-origin: *` | per-file sha256 | none at the registry layer (provenance through Sigstore) |
| deno.land/x | none to fetch; URL `deno.land/x/name@version/path` | none | files by URL | none on the server: "Module versions are persistent and immutable"; the client's lockfile holds the hashes. Read-only now, superseded by JSR [denox] | none |
| Open VSX | REST API (`/api/ns/name/latest`) | JSON with `files`: `download`, `manifest`, `sha256`, `signature`, `publicKey`, … | one `.vsix` (zip) | `.sha256` file | `.sigzip` holding a signature over a manifest of every file's size and SHA-256, made with the **registry's** key [ovsx-api] [ovsx-sign] |
| Obsidian | `community-plugins.json` in a Git repository: `id`, `name`, `author`, `description`, `repo` | the plugin's `manifest.json` on its default branch | GitHub release assets `main.js`, `manifest.json`, `styles.css`, tag = version [obsidian] | none | none |
| Homebrew tap | a Git repository (`user/homebrew-x`, or any Git URL or plain folder) holding formulae [brew-tap] | the formula | a tarball or bottle at a URL | `sha256` in the formula | trust in the Git repository |
| OCI / ORAS | tags (mutable) to manifest digests | image manifest: `artifactType`, `config`, `layers` as descriptors (`mediaType`, `digest`, `size`) [oras] | content-addressed blobs | `sha256:` digests throughout | separate artifacts that refer to the subject (cosign, Notation) |
| TUF | `timestamp.json` → `snapshot.json` → `targets.json` (+ delegations) | `targets.json` lists hashes and lengths | any; consistent snapshots name targets `HASH.FILENAME` | hashes in signed metadata | threshold signatures per role, `expires`, increasing versions; stops freeze, rollback and mix-and-match attacks [tuf] |
| Sigstore | none (a transparency log) | a bundle: `verificationMaterial` (short-lived Fulcio certificate or a public key hint), `messageSignature` or DSSE envelope, `tlogEntries` [sigstore] | n/a | n/a | keyless: OIDC identity, Fulcio CA, Rekor log |

What each one teaches:

- **npm** keeps every version in one growing document (over 10 MB for some packages [npm-meta]),
  and a tarball must be unpacked before a browser can use it. Its signed
  `name@version:integrity` is the right shape of statement; #211 chose the same.
- **JSR** is the closest fit: a tiny mutable index, immutable per-version metadata checked per
  file, files importable straight from the registry with CORS open.
- **Open VSX** signs a manifest of per-file hashes, not the zip's bytes, but with the registry's
  key: it proves "this registry accepted it", not who wrote it. #211 wants the publisher's key.
- **Obsidian and Homebrew** show how cheap an index can be (one JSON file, one Git repository
  anyone can fork or host). Obsidian has no integrity at all: an asset can be replaced under the
  same tag.
- **OCI** is the model we already have (a manifest digest names the whole, blobs named by digest)
  but needs a registry API; its on-disk layout is static but not browser-readable.
- **TUF** covers what the others leave open: a mirror serving an old index can hide an upgrade or
  a revocation. The cheap defence is a signed index with `expires` and an increasing `version`.
- **Sigstore** needs OIDC, Fulcio and Rekor online and a trust root on the client, and ties
  identity to a CI account, not to the platform's peer keys. It fits as optional provenance next
  to the publisher's signature, as npm uses it.

## What the hosts need

- **Browser tab.** Client halves load by `import()` of a URL, bare imports resolved by the page's
  import map (runtime-loaded-fragments). The map's `integrity` key maps module URLs to SRI
  metadata [mdn-importmap]; SRI requires SHA-256/384/512 as `alg-base64`, and cross-origin
  integrity without CORS is "a logical error" [sri], so the repository sends
  `Access-Control-Allow-Origin: *`. Maps merge, but only before the dependent modules load, and a
  resolved specifier can't be remapped: a fragment installed later gets a new map script before
  its first import, or the host fetches, checks and imports the bytes itself. A `file://` folder
  reaches a page only through the host or a dev server.
- **Worker Loader.** `LOADER.get(id, cb)` takes code as strings (`mainModule`, `modules`) and
  never fetches a URL; the callback runs only when no warm worker has that id [cf-dynw]. The
  supervisor fetches the files (by URL or an R2 binding), checks them with `crypto.subtle.digest`
  or `DigestStream`, keeps them in the host's store, and uses the **archive hash** plus the vendor
  build's hash as the id. Workers verify Ed25519 natively [cf-crypto].
- **Node and CellB.** Fetch, check, write to the lifecycle ADR's "content-addressed store per
  host" ([fragment-lifecycle](../adr/2026-11-20-fragment-lifecycle.md) §5), then `import()`.
- **Static hosts.** R2 caches only behind a custom domain, everything only with a rule [r2];
  GitHub Pages and folders give little control over headers. Content-addressed names make headers
  a matter of speed, not correctness: a stale index only delays an upgrade, bounded by the signed
  index's `expires`.

## The archive: one file or a folder

A **folder of content-addressed files described by one manifest** fits every host:

- each half is already one ES module built alone, `runtime.<hash>.js` and `client.<hash>.js`
  (runtime-loaded-fragments, "The design this points to" §1). Chunks, l10n sidecars, icons and
  styles are more files of the same kind;
- a browser imports them by URL with integrity; a Worker reads exactly the files it needs (the
  client half never enters a Worker);
- the host's content-addressed store (lifecycle ADR; not built yet) dedupes by hash, so a version that only changes its client half
  re-downloads only that file.

Relative imports between files must use the hashed names, which the build rewrites, as Vite and
Rolldown do for chunks.

A single `.fragment.zip` (the same files plus the manifest) is an **export** for side-loading
and offline installs, unpacked into the same store and checked against the same manifest hash.

**The archive hash changes meaning.** #211 records today's `archiveHash` as SHA-256 of the
sorted `[[name, text], …]` JSON (kernel.core's `fragment-archive.v1`). Nothing in
statewalker-platform `main` defines `archiveHash` or `fragment-archive` any more: it went with the
old kernel. #211's ADR has not been written yet, so the canonical form is still free to choose.
This note proposes defining the archive hash as **the SHA-256 of the canonical manifest bytes**,
with the manifest listing each file's hash. This is OCI's manifest digest and JSR's
`_meta.json`. It lets a host check one file without fetching the others, and a browser check
modules it loads lazily.

## Signatures and #211

#211's six decisions were accepted on 2026-12-04 (issue comment; the ADR is not written yet). On a
static repository:

1. **Identity**: the publisher's Ed25519 key, id a peerId; a repository is not an identity, and
   any number of them may serve the same signed version. A `.well-known` file may show a domain.
2. **Trust**: pin the key per fragment id at first install, plus the distribution's trusted list.
   A repository's `publishers.json` counts only if the distribution names the repository's key.
3. **Signed**: `{ id, version, archive, publisher, time }` in canonical JSON (JCS, RFC 8785
   [jcs]), `archive` being the manifest hash; kept **outside** the hashed files, in a
   `signatures` array of the per-version document. Several are allowed (publisher, distribution).
4. **Consent**: verify before the consent screen and again at install, unchanged.
5. **Revocation**: per-publisher signed `revocations.json` and a distribution's signed deny-list,
   each with a never-decreasing `version` and an `expires` (from TUF), so a mirror can't hide a
   revocation past expiry; checked at install, upgrade and host start.
6. **Biscuit**: a signature grants nothing; roots stay with system code. Sharing the peers' key
   type lets an httpeers peer publish, and its static host be a repository.

Later, not v1: TUF thresholds and delegations; Sigstore provenance as an optional `attestations`
entry.

## Proposed layout (a proposal for #965 to decide)

```
<repo>/
  repository.json                       mutable, short TTL, signed by the repository key
  fragments/<fragment id>/index.json    mutable, short TTL: versions and channels
  fragments/<fragment id>/<version>.json   immutable: manifest + signatures
  blobs/sha256/<hex>                    immutable, max-age=31536000, immutable, CORS *
  publishers/<peerId>/revocations.json  mutable, signed by that publisher
  deny.json                             optional, signed by the repository key
  exports/<id>-<version>.fragment.zip   optional single-file export
```

`repository.json`, the entry a host is configured with (like a tap or Obsidian's list):

```json
{ "$schema": "https://statewalker.dev/schemas/fragment-repository.v1.json",
  "name": "statewalker community", "version": 42, "expires": "2027-01-20T00:00:00Z",
  "fragments": { "org.statewalker.hello": { "latest": "1.2.0", "index": "sha256-…" } },
  "signatures": [{ "key": "12D3KooW…", "sig": "base64…" }] }
```

`fragments/org.statewalker.hello/index.json` (the abbreviated packument):

```json
{ "id": "org.statewalker.hello", "channels": { "latest": "1.2.0", "next": "1.3.0-beta.1" },
  "versions": { "1.2.0": { "archive": "sha256-…", "platform": "^0.1.0",
                           "publisher": "12D3KooW…", "time": "2026-12-20T10:00:00Z" } } }
```

`fragments/org.statewalker.hello/1.2.0.json` (immutable):

```json
{ "manifest": {
    "$schema": "https://statewalker.dev/schemas/fragment-archive.v2.json",
    "id": "org.statewalker.hello", "version": "1.2.0",
    "requires": { "system.workspace": "^0.1.0" },
    "files": {
      "fragment.json":  { "integrity": "sha256-…", "size": 1830 },
      "runtime.js":     { "integrity": "sha256-…", "size": 9120, "role": "runtime" },
      "client.js":      { "integrity": "sha256-…", "size": 14200, "role": "client" },
      "l10n/en.json":   { "integrity": "sha256-…", "size": 640 } } },
  "archive": "sha256-<SHA-256 of the JCS bytes of manifest>",
  "signatures": [{ "statement": { "id": "org.statewalker.hello", "version": "1.2.0",
      "archive": "sha256-…", "publisher": "12D3KooW…", "time": "2026-12-20T10:00:00Z" },
    "alg": "Ed25519", "sig": "base64…" }] }
```

- `fragment.json` is #963's generated manifest (commands, settings, branding, l10n), itself one
  of the hashed files. It is not this file, which only describes the archive.
- Each `files` entry's `integrity` is SRI `sha256-<base64>`, so it goes into an import map
  unchanged. The blob path uses the same digest in hex (`blobs/sha256/<hex>`), because base64
  contains `/`.
- A host loads a version in this order: `index.json`, then `<version>.json`. It checks the
  `archive` hash and the signatures, and only then fetches the blobs it needs, checking each one.
  The Worker Loader id is `archive` + the vendor build's hash.
- A local folder repository is the same tree on disk. Hot reload (#970) writes a new
  `<version>.json` (a dev version such as `1.2.0-dev.<n>`) and new blobs, unsigned and marked
  unverified, as #211 allows for local builds.

Open for #965: whether `index.json` folds into `repository.json` for small repositories; sha256
alone or sha384 for SRI; whether `exports/` is required; whether the repository key is the
distribution's key or a separate one.

## Sources

- [npm-meta] npm registry, package metadata (full and abbreviated): <https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md>; `cache-control: public, max-age=300` and `dist` read from `https://registry.npmjs.org/is-odd` on 2026-12-20.
- [npm-sig] npm, About registry signatures: <https://docs.npmjs.com/about-registry-signatures>; keys at <https://registry.npmjs.org/-/npm/v1/keys>.
- [jsr-api] JSR registry API: <https://raw.githubusercontent.com/jsr-io/jsr/main/frontend/docs/api.md>; headers read from `https://jsr.io/@std/path/meta.json` (`max-age=14400`), `…/1.0.8_meta.json` and `…/1.0.8/mod.ts` (`max-age=31536000`, `access-control-allow-origin: *`) on 2026-12-20.
- [denox] deno.land/x: <https://deno.land/x>
- [ovsx-api] Open VSX REST API, `files` of <https://open-vsx.org/api/redhat/java/latest>; publishing: <https://github.com/eclipse/openvsx/wiki/Publishing-Extensions>
- [ovsx-sign] node-ovsx-sign (`.sigzip`, signature manifest of per-file SHA-256): <https://github.com/filiptronicek/node-ovsx-sign>
- [obsidian] Obsidian, Submit your plugin: <https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin>; list: <https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json>
- [brew-tap] Homebrew, How to create and maintain a tap: <https://docs.brew.sh/How-to-Create-and-Maintain-a-Tap>
- [oras] ORAS, Artifact concept: <https://oras.land/docs/concepts/artifact>
- [tuf] The Update Framework specification: <https://theupdateframework.github.io/specification/latest/>
- [sigstore] Sigstore bundle format: <https://docs.sigstore.dev/about/bundle/>
- [sri] W3C Subresource Integrity: <https://w3c.github.io/webappsec-subresource-integrity/>
- [mdn-importmap] MDN, `<script type="importmap">` (`integrity`, merging): <https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap>
- [cf-dynw] Cloudflare Dynamic Workers reference: <https://developers.cloudflare.com/dynamic-workers/llms-full.txt>
- [cf-crypto] Cloudflare Workers Web Crypto (Ed25519, `DigestStream`): <https://developers.cloudflare.com/workers/runtime-apis/web-crypto/>
- [r2] Cloudflare R2 public buckets: <https://developers.cloudflare.com/r2/buckets/public-buckets/>
- [jcs] RFC 8785, JSON Canonicalization Scheme: <https://www.rfc-editor.org/rfc/rfc8785>
- MDN, `SubtleCrypto.sign()` (Ed25519): <https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign>
- Platform: [fragment-lifecycle](../adr/2026-11-20-fragment-lifecycle.md), [code-kinds-and-trust](../../../docs/adr/2026-11-19-code-kinds-and-trust.md), runtime-loaded-fragments (branch `claude/project-thread-r76f6u`), #211's agent brief and its 2026-12-04 comment.
