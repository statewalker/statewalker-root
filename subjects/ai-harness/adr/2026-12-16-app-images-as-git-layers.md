# App images: layers as git commits, composed as read-only FilesApis

**Status**: accepted, 2026-12-16, by the human with the recommended answers to the four open
questions. Decided on
[App images: layers as git trees, composed as read-only FilesApis](https://github.com/statewalker/statewalker-root/issues/413)
(statewalker-root#413). It takes the seven options its triage recommends, with the corrections in
"What the code says" below.

## Context

An **app image** is the ecosystem's equivalent of a Docker image: the files a container starts
from. The human set the direction on
[How is the external executor pool built?](https://github.com/statewalker/statewalker-root/issues/400):
an image is a stack of **layers**, each layer is a git tree, each layer is mounted as a read-only
`FilesApi`, and the layers are combined with webrun-files' composite FilesApi. A container on any
runtime (`ctx.container` on cellb's Wasmer or Lifo engines, Cloudflare Containers, celld's Docker)
mounts the result. [Layers prepared on demand](https://github.com/statewalker/statewalker-root/issues/428)
(statewalker-root#428, spec #111) already decides how one layer is prepared: from its inputs, on
Lifo, through the egress gateway, named by the hash of its inputs, cached per workspace.

Three rules from the human bind every part:

- Web (WinterTC) APIs only. Nothing Node-specific; everything runs in the browser and on the
  server.
- Everything works over `MessageChannel`/`MessagePort`. A Node-only adapter carries a MessagePort
  over a socket where two processes meet.
- Real git compatibility: native `git` reads, checks and transfers what we write.

### What the code says (checked 2026-12-16)

The triage of #413 was checked against `main` of each project:

1. **One read-only layer exists.** `createTreeFilesApi(history, { tree })` in vcs-core
   (`history/tree-files/tree-files-api.ts`, webrun-vcs#276, closed) is a pinned, read-only
   `PosixFilesApi` over a tree, commit, tag or ref. It is async (it resolves the source once).
   Confirmed.
2. **A writable tree view exists too, without the POSIX members.** vcs-core also has
   `createOverlayTreeFilesApi` (`overlay-tree-files-api.ts`): writes stay in memory and `commit()`
   stores them as a tree, giving what `git add -A && git write-tree` gives. It is a plain
   `FilesApi`: it keeps a file's mode on overwrite, but has no `chmod`, `symlink`, `lstat` or
   `readlink`. So webrun-vcs#852 is mostly built. What is left is the POSIX members. The triage did
   not mention it.
3. **`overlay` does not read whiteouts.** `overlay(top, ...lower)` in webrun-files-composite
   (`overlay-files-api.ts`) resolves top to bottom and merges listings, with no marker handling.
   A `.wh.` file in an upper layer shows as an ordinary file and hides nothing. Confirmed.
4. **`cow` is not OCI-compatible in two ways** (`cow-files-api.ts`). The triage said its markers
   "are OCI-style"; they are only in part:
   - its default opaque marker is `.wh..opq`, but OCI's is `.wh..wh..opq`. Read by an OCI tool,
     `.wh..opq` is a whiteout of a file named `.opq`;
   - removing a directory that exists in the base writes `<dir>/.wh..opq` *inside* the directory,
     where OCI writes `.wh.<dir>` in its parent. The directory then still exists, empty, in the
     view. The test "opaque dir: removing a base directory hides its whole subtree"
     (`tests/fs-layering.test.ts`) checks that the contents are hidden, not that the directory is
     gone.
5. **The pieces for export and transfer exist in webrun-vcs.** vcs-commands has `git archive`'s
   tar writer (`commands/archive/tar-archive.ts`) and git bundles (`commands/bundle/`).
   vcs-store-files writes a standard `.git` directory through a `FilesApi`, with gc, prune and
   alternates, and imports no `node:*`.
6. **cellb already mounts FilesApis into containers over MessagePorts.** `ContainerSpec.mounts`
   takes `{ path, id, readOnly }`, and `HostMounts`/`serveHostFiles` (`packages/containers/src/files/`)
   serve each mounted `FilesApi` on a `MessagePort`. The replies go through a `SharedArrayBuffer`
   the guest waits on, so this bridge works between threads of one process, not across a socket.

## Decision

### 1. A layer is a git commit, named by `refs/layers/<inputs-hash>`

- A layer's **files are the tree** of one commit. The commit is a root commit (no parents), so the
  same layer can sit under any image.
- The **ref `refs/layers/<inputs-hash>`** points at the commit. `<inputs-hash>` is #428's hash of
  the layer's inputs, in lowercase hex, prefixed by its algorithm (`refs/layers/sha256-<hex>`). The
  ref names the build; the tree id names the content, so identical files built from different
  inputs share every object.
- A **git bundle is only how layers travel** offline, never the stored form.

### 2. Deletions are OCI whiteouts, inside the layer's tree

- A layer deletes `<name>` from the layers below it with an empty regular file `.wh.<name>` in the
  same directory. A directory marked with `.wh..wh..opq` hides everything the lower layers have in
  it. These are the names and rules of the
  [OCI image spec](https://github.com/opencontainers/image-spec/blob/main/layer.md#whiteouts).
- Whiteouts are ordinary tree entries (mode 100644, the empty blob). A native `git checkout` of one
  layer shows them as files, as `tar -t` of an OCI layer does. Names that start with `.wh.` are
  reserved in layers.
- The image lists its layers **bottom-up**. A layer's whiteouts apply only to the layers below it.
- `cow`'s writable layer uses the same encoding, so a session's changes over an image can become
  the next layer unchanged (`cow` → snapshot → layer commit).

### 3. An image is a commit with an `image.json`, exported to OCI on demand

- An **image commit** has the image's layer commits as its parents, in the manifest's order, and a
  tree holding one file, `image.json`. Because the layers are parents, native git keeps them
  reachable: `git gc`, `git push refs/images/...` and `git bundle create` carry the whole image.
- An image is named by `refs/images/<name>/<tag>` and mounted by its commit id.
- `image.json` (schema version 1):

  ```json
  {
    "schemaVersion": 1,
    "layers": [
      { "commit": "<id>", "tree": "<id>", "inputs": "sha256-<hex>" }
    ],
    "config": {
      "entrypoint": ["node", "server.js"],
      "cmd": [],
      "env": { "NODE_ENV": "production" },
      "workdir": "/app",
      "packages": ["wasmer/python@3.12"],
      "mountPath": "/app"
    }
  }
  ```

  `entrypoint`, `workdir`, `env` and `packages` are `ContainerSpec`'s fields. `ContainerSpec` has
  no `cmd`: cellb starts `entrypoint` followed by `cmd`, as Docker does, so an image starts the
  same command on every runtime. `mountPath` is where cellb mounts the image (section 7), not a
  `ContainerSpec` field. `entrypoint`, `cmd`, `env` and `workdir` map onto OCI's `Entrypoint`,
  `Cmd`, `Env` (`K=V` strings) and `WorkingDir`. A reader refuses an
  unknown `schemaVersion`.
- **The OCI export** turns an image into an
  [OCI image layout](https://github.com/opencontainers/image-spec/blob/main/image-layout.md)
  on a FilesApi (`oci-layout`, `index.json`, `blobs/sha256/`), for runtimes that need a real image
  (Cloudflare Containers, celld's Docker). Each layer's tree becomes one gzip tar, written with the
  tar writer of `git archive`. Whiteouts are already OCI files, so they pass through. The export is
  **reproducible**: entries in tree order, uid and gid 0, mtime the layer commit's committer time,
  so the same image always gives the same digests. Pushing a layout to a registry uses the OCI
  distribution API over `fetch`.

### 4. One git object store per deployment, on a FilesApi

- Each deployment keeps **one bare repository**, written by vcs-store-files on the deployment's
  FilesApi (memory, SQLite, S3/R2, a browser or Node filesystem). It holds `refs/images/*` and the
  published `refs/layers/*`. Objects are shared by content address.
- **A workspace has its own repository** whose `objects/info/alternates` names the deployment's
  object directory. This is git's own mechanism for borrowing objects. The workspace reads every
  published object and writes only its own. Its layers live in its own `refs/layers/*`.
- **Transfer** is plain git: fetch and push over the smart protocol (vcs-transport) between
  deployments, and bundles where there is no connection.
- **GC** keeps what is reachable from the deployment's refs **and from the refs of every workspace
  repository that borrows from it**. Native `git gc` cannot see borrowers, so the deployment runs
  gc with those refs as extra roots, and never prunes an object younger than git's default grace
  period (`gc.pruneExpire`, two weeks).

### 5. Building is #428, and the layer commit records how it was built

#428 is adopted as decided: inputs, their hash, preparation on Lifo through the egress gateway,
the per-workspace cache, the read-only mount. This ADR adds only what the commit records:

- The **commit message** is a subject line, then the canonical inputs record (the exact bytes
  #428 hashes: command, input file blob ids, base image commit, engine and its version) as its
  own paragraph, then the trailer block. The hash covers **the inputs record only**, never the
  subject or the trailers, so hashing that paragraph gives the ref's `<inputs-hash>` and anyone can
  check a layer's name against its record.
- **Trailers**, the message's last paragraph, which `git interpret-trailers` parses:
  `Layer-Inputs: sha256-<hex>`, `Layer-Engine: <engine>@<version>` and
  `Layer-Base: <image commit id>`.
- A build is **reproduced** by running the recorded inputs again and comparing tree ids. A
  different tree id is reported. It does not fail the build: tools such as `npm install` are not
  always deterministic.

### 6. Only deployment admins publish; a mount is pinned by commit id

- Only a deployment admin writes `refs/images/*` and `refs/layers/*` in the deployment's store,
  checked by a capability (webrun-biscuit) on the publishing call. A layer built in a workspace
  stays in that workspace's repository until an admin publishes it.
- A session **mounts an image by commit id**, never by ref name. Before mounting, the host checks
  that the image commit's parents are the manifest's layer commits, in order, and that each layer
  commit's tree is the manifest's `tree`. Every object is addressed by its hash, so the content
  cannot change under that id.
- Signed images (SSH-signed tags, which vcs-commands' signing already writes and native
  `git verify-tag` checks) are a follow-up.

### 7. The split per project, lowest layer first

All code in the four projects uses Web APIs only: Web Streams, `fetch`, `CompressionStream`,
`crypto.subtle`, `MessagePort`. No `node:*` import is allowed outside a `*-node` package.
`crypto.subtle.digest` cannot stream, so layer digests during export use webrun-vcs' streaming
SHA-256, never a whole layer held in memory.

#### webrun-files (L1): whiteout-aware composition

- **Builds:** `overlay` honours OCI whiteouts and opaque markers from upper layers and hides the
  markers. `cow` writes OCI's encoding: `.wh.<dir>` for a removed directory, and `.wh..wh..opq` for
  a directory recreated over a removed one. Shared constants for the marker names.
- **Storage format:** marker files in a writable FilesApi. **Compatibility boundary:** OCI's
  whiteout rules, the names exactly as OCI writes them.
- **Migration:** `cow` keeps reading the old `.wh..opq` as an opaque marker, so writable layers
  written before the change keep their meaning. It no longer writes it.
- **Rollback:** an older `cow` reading a layer written by the new one changes meaning in two
  ways. It checks only a path's own `.wh.<name>` and opaque markers on its ancestors, never
  whiteouts on ancestors. So after a new `cow` removes base `/dir` (writing `/.wh.dir`), the old one
  reports `/dir` absent but reads the base's `/dir/x` again. And it hides `.wh..wh..opq` from
  listings without treating it as opaque, so a directory recreated over a removed one shows the
  old base files again. A rollback therefore needs the writable layers written since the change
  rewritten (each `.wh.<dir>` replaced by the old `<dir>/.wh..opq`), or discarded.

#### webrun-vcs (L3): tree layers, the manifest, composition

- **Builds:** the POSIX members of the writable tree view (the rest of webrun-vcs#852). Writing a
  layer commit and its ref from a FilesApi. Writing and reading image commits and `image.json`.
  Composing an image into one read-only `PosixFilesApi`: `createTreeFilesApi` per layer, stacked
  with webrun-files' `overlay`. Flattening an image into one tree. This is #277's case 2.
- **Storage format:** standard git objects and refs, under the new namespaces `refs/layers/` and
  `refs/images/`, plus `image.json` in schema version 1. **Compatibility boundary:** native git
  reads, checks (`fsck --strict`), garbage-collects and transfers all of it; OCI's whiteout names.
- **Migration:** none. Nothing stored changes form, and the namespaces are new.
- **Rollback:** older versions see plain refs and ordinary commits. They keep them and transfer
  them. They cannot compose them.

#### cellb.dev (L3): mounting and the OCI export

- **Builds:** `ctx.container` mounts an image read-only. The composed FilesApi is served through
  `HostMounts` at the manifest's `mountPath`, and `config` fills the `ContainerSpec` (`cmd`
  appended to `entrypoint`). Works on the Wasmer and Lifo engines. The OCI export to an image
  layout, and a push to a registry over `fetch`.
- **Two protocols, two boundaries.** Today's bridge (`files/bridge.ts`) answers a blocked guest
  through a `SharedArrayBuffer` and `Atomics.notify`, so it works only between threads of one
  process: shared memory cannot cross a socket. The bridge's host side therefore stays in the
  guest's process. Where the image's FilesApi lives in another process, that host side reaches it
  through an asynchronous FilesApi RPC on a `MessagePort` (webrun-files-rpc), which carries only
  structured-cloneable messages and so crosses the Node adapter that carries a MessagePort over a
  socket.
- **Storage format:** OCI image layouts. They are derived data, rebuilt from the git objects at
  any time. **Compatibility boundary:** the OCI image spec and the distribution API.
- **Migration:** none. **Rollback:** delete the exported layouts; nothing else depends on them.

#### statewalker-ai (L3, released after cellb.dev): building layers per plugin or project

- **Builds:** #428 writes its layer as a commit in the workspace repository (section 5), with the
  workspace's `refs/layers/<inputs-hash>` as its cache. An admin-only publish moves a layer or an
  image into the deployment's store. Images per plugin or per project.
- **Storage format:** a git repository per workspace, borrowing through `objects/info/alternates`.
  **Compatibility boundary:** native git opens the workspace repository as it is.
- **Migration:** #428 has not been built, so no layer cache exists to move.
- **Rollback:** to detach a workspace from the deployment's store, run `git repack -a -d` and
  remove the alternates file, git's own way to stop borrowing.

## Consequences

- An image is ordinary git history. `git log refs/images/app/1.0`, `git show <layer>` and
  `git checkout <layer>` work with the native binary. Pushing or bundling an image carries all its
  layers.
- What git trees cannot hold is lost: empty directories, owners, setuid and other mode bits beyond
  100644, 100755 and 120000, and extended attributes. An image needing them is built as OCI
  directly. A layer that needs an empty directory keeps a file in it.
- Deleting a published image can break workspaces only if gc ignores their refs. Section 4 makes
  the deployment's gc take borrowers' refs as roots.
- webrun-vcs#277 case 2 and webrun-vcs#852 are unblocked once this ADR is accepted. #277's other
  cases are not affected.

## Ticket drafts

Filed on 2026-12-16, after the human accepted this ADR, as sub-issues of statewalker-root#413 labelled with their project, lowest layer first: [#815](https://github.com/statewalker/statewalker-root/issues/815), [#816](https://github.com/statewalker/statewalker-root/issues/816), [#817](https://github.com/statewalker/statewalker-root/issues/817) and [#818](https://github.com/statewalker/statewalker-root/issues/818).
Every ticket: test-first (`/tdd`), Web APIs only (no `node:*` outside a `*-node` package), and a
threat-table row in the project's `docs/security.md` for each security property touched.

### 1. webrun-files: OCI whiteouts in `overlay` and `cow`

- [ ] `overlay(top, ...lower)` hides `<name>` from lower layers when an upper layer holds
  `.wh.<name>` beside it, and hides all lower content of a directory holding `.wh..wh..opq`.
  Markers never appear in `list`, `stats`, `exists` or `read`. The cases are the OCI spec's
  whiteout examples.
- [ ] `cow.remove("/dir")` on a base directory writes `/.wh.dir`; afterwards `exists("/dir")` is
  false (regression test for the directory left visible today).
- [ ] Writing under a removed directory writes `.wh..wh..opq` in it, and only the new children
  are listed.
- [ ] A writable layer holding the old `.wh..opq` reads as before.
- [ ] Marker names are exported constants, and `CowOptions` defaults use them.
- [ ] A changeset and a README section on the encoding.

### 2. webrun-vcs: layers and images as git commits

Depends on 1, and absorbs webrun-vcs#852 (the POSIX members) and #277's case 2.

- [ ] The writable tree view gains `chmod`, `symlink`, `lstat` and `readlink`. After the same
  edits, `commit()` gives the tree id native `git add -A && git write-tree` gives.
- [ ] Writing a layer from a FilesApi gives a root commit and `refs/layers/sha256-<hex>`. The
  inputs-record paragraph of the message (not the subject or trailers) hashes to `<hex>`. Native
  `git interpret-trailers --parse` lists the three
  trailers. `git fsck --strict` passes.
- [ ] Writing an image gives a commit whose parents are the layer commits in order and whose tree
  holds `image.json`. Native `git gc --prune=now` keeps every layer reachable from
  `refs/images/*`. `git bundle create` and `git clone` of it carry them all.
- [ ] Composing an image gives a read-only `PosixFilesApi`. Its flattened tree equals the oracle:
  a native worktree where each layer is checked out bottom-up and each whiteout applied with
  `rm -rf`, then `git add -A && git write-tree`.
- [ ] Composition reads no subtree a path does not reach (an object-counting store wrapper).
- [ ] Reading an image refuses an unknown `schemaVersion`, and a manifest whose layers are not the
  commit's parents or whose trees do not match.
- [ ] Passes on the files, memory, KV and SQL stores, and on SHA-1 and SHA-256 repositories.

### 3. cellb.dev: mount images and export them as OCI

Depends on 2.

- [ ] `ctx.container` starts from an image commit: the composed FilesApi is mounted read-only at
  `mountPath` on the Wasmer and Lifo engines, and `config` fills the `ContainerSpec`. A write from
  the guest fails with `EROFS`.
- [ ] An image whose FilesApi is served from another process mounts and reads correctly: a test
  across a real process boundary, with the MessagePort carried over a socket by the Node adapter
  and the shared-memory bridge kept inside the guest's process.
- [ ] An image's `cmd` is appended to its `entrypoint` on Wasmer and Lifo, as Docker runs it.
- [ ] The OCI export writes an image layout on a FilesApi. Each layer tar lists exactly the
  entries of native `git ls-tree -r` of its tree, whiteouts included. Two exports of one image
  give the same digests.
- [ ] The layout loads in a native OCI tool (`skopeo copy oci:<dir> docker-archive:…` or
  `crane`), and the image runs under Docker with the manifest's entrypoint.
- [ ] Pushing to a registry uses the OCI distribution API over `fetch`, tested against a local
  registry.

### 4. statewalker-ai: layers and images per plugin or project

Depends on 3, and on #428.

- [ ] #428's preparation writes the layer as a commit in the workspace repository (message body
  and trailers as section 5). The same inputs reuse `refs/layers/<inputs-hash>` and do not
  rebuild.
- [ ] A workspace repository borrows from the deployment's store through
  `objects/info/alternates`, and native `git fsck` passes on it.
- [ ] Publishing a layer or image to the deployment's store requires the admin capability. Without
  it, the call is refused and the store is unchanged.
- [ ] A session mounts by image commit id; a ref name is resolved once, before the check in
  section 6. A tampered manifest is refused.
- [ ] The deployment's gc, with workspace refs as roots, keeps every object a workspace layer
  borrows.

## Answers to the open questions

The human took the recommended answer to each, on 2026-12-16.

1. **Object format of the deployment's store:** SHA-1 for v1. It works with GitHub and every git
   host, and images are pinned and published only by admins. The webrun-vcs code still works on
   SHA-256 repositories.
2. **Where an image is mounted in the guest:** at `mountPath` in `image.json`, default `/app`.
   Wasmer and Lifo get their root files from their packages.
3. **Home of the image code in webrun-vcs:** a new package, `@statewalker/vcs-images`. It depends
   on webrun-files-composite, which vcs-core does not.
4. **Metadata git cannot hold** (empty directories, owners, setuid): lost in v1, as the
   Consequences say.
