# How could webrun-vcs work with Enroute, and what could it borrow from it?

Research for [statewalker-root#607](https://github.com/statewalker/statewalker-root/issues/607),
2026-12-16.

**Sources** (all read 2026-12-16):
- Enroute, `enroute-sh/enroute` at
  [`b21941e`](https://github.com/enroute-sh/enroute/tree/b21941e7664c0c88ff97c6aeb989d13c132f32f9)
  (tag v0.4.2, 2026-12-09). Below, **ER:** `path` links a file at that commit.
- webrun-vcs `main` at
  [`6958238`](https://github.com/statewalker/webrun-vcs/tree/69582386e3cd77fa097aedef092ccf320bb6d5f3)
  (2026-12-15). Below, **VCS:** `path`.
- webrun-files `main` at
  [`311edb0`](https://github.com/statewalker/webrun-files/tree/311edb00779616bf7f05ce1276116ce854315c15)
  (2026-12-03), for the `FilesApi` contract only. Below, **WF:** `path`.
- [`gitbutler-on-webrun-vcs.md`](gitbutler-on-webrun-vcs.md) and
  [`docs/projects.md`](../../../docs/projects.md) of this repository.

**How it was built.** All three repositories were read as text from local clones. The research
session could not run the Enroute binary. Its predictions came from reading code. The same day, the
`Enroute oracle` workflow of statewalker/webrun-vcs#951 ran most of them against the real Enroute
0.4.2, and every one it ran held. The rest stay predictions
([§ Interoperability test](#interoperability-test)). webrun-sync, httpeers and cellb.dev were not read. What this note says about
them comes from `docs/projects.md` and from webrun-vcs's own use of httpeers, and is marked where
it matters.

## Summary

- **Enroute is a headless git server.** It stores git objects and refs under an opaque key chosen
  by the host application, and nothing else. It speaks git smart HTTP (protocol v2 and v0 fetch,
  v0 push) and a gRPC API. Policy comes from four signed HTTP hooks. Storage is immutable
  "layers" in an object store plus a replicated log per repository that holds refs and the layer
  manifest.
- **As a remote (direction 1), it works from Node and from a server (confirmed live).** webrun-vcs asks for
  protocol v2 by default and falls back to v0. It sends only capabilities the server advertises,
  speaks `object-format`, and its index-pack accepts the delta orders Enroute sends. Predicted
  refusals: `deepen-since`/`deepen-not` (`--shallow-since`, `--shallow-exclude`; Enroute answers
  them with a bare HTTP 500) and signed pushes.
  SHA-256 works only on a repository created as SHA-256, and `enroute dev` cannot create one.
- **From a browser, it does not work cross-origin.** Enroute sends no CORS headers and answers
  `OPTIONS` with 405. Every smart-HTTP request from webrun-vcs needs a preflight. A same-origin
  front or a CORS proxy is required.
- **The gRPC API (direction 2) is not a webrun-vcs backend.** It is plain HTTP/2 gRPC with no
  authentication. Enroute's own docs say never to call it from a browser. Reaching it from Web
  APIs needs a gRPC-web or Connect translating proxy. Smart HTTP already gives webrun-vcs
  everything it needs. Dropped as a webrun-vcs adapter, with the reasons in §2.
- **The storage design (direction 3) is the most useful idea.** Write-once packs, plus one small
  log entry that adds a pack and moves refs with compare-and-swap. It fits object stores better
  than git's lock-and-rename layout. webrun-files already has the one primitive it needs,
  `createExclusive`. The pack format stays git's own.
- **The hook contract (direction 4) is a model, not new function.** webrun-vcs's receive-pack
  hooks already cover authorize, pre-receive, update, post-receive and hidden refs. Worth taking:
  a server-computed `force` flag per command, and per-ref facts for Biscuit policy on the
  httpeers git host.
- **Licence and maturity (direction 5):** Apache-2.0 code in Rust, version 0.4.2, with the storage
  format and API unstable until 1.0. Pull requests are disabled, and patches assign rights to
  OpenCanopy GmbH. Borrow ideas, not code.
- **Recommendation: both, narrowly.** Use Enroute as an interop oracle, like Gitea. Borrow the
  layer + manifest + ref-log design for an object-store backend of webrun-vcs. Do not build on
  the gRPC API, and do not make Enroute a dependency of any StateWalker package
  ([§ Recommendation](#recommendation)).

## What Enroute is, in its own sources

| Fact | Source |
|---|---|
| Holds repositories, refs and objects under a key the host app chooses. No users, ACLs or pull requests. | ER: [`docs/concepts/model.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/concepts/model.md) |
| Git port: smart HTTP only. SSH, `git://` and dumb HTTP are refused (dumb `info/refs` is a 403). | ER: [`docs/reference/limitations.md` L19](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/limitations.md#L19), [`crates/compute/src/http.rs` L381](https://github.com/enroute-sh/enroute/blob/b21941e/crates/compute/src/http.rs#L381) |
| API port: gRPC `enroute.api.v1alpha1`, plain HTTP/2, no authentication, reflection on. | ER: [`docs/reference/the-contract.md` L11–L19](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/the-contract.md#L11-L19) |
| Hooks: `authorize`, `visible_refs`, `pre_receive`, `post_receive`, each opt-in, signed POSTs (Ed25519, RFC 9421), failing closed. | ER: [`docs/concepts/hooks.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/concepts/hooks.md), [`docs/reference/verify-the-signature.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/verify-the-signature.md) |
| Storage: immutable layers in S3/GCS/Azure/`file://`, refs and the layer manifest in a per-repository replicated log, MVCC snapshots. | ER: [`docs/concepts/storage.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/concepts/storage.md), [`docs/internals/overview.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/internals/overview.md) |
| Object format fixed per repository, SHA-1 or SHA-256. SHA-256 needs `ledger.allow_sha256`, off by default. | ER: [`docs/reference/limitations.md` L41](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/limitations.md#L41), [`src/config/file.rs` L224–L228](https://github.com/enroute-sh/enroute/blob/b21941e/src/config/file.rs#L224-L228) |

The ticket's first look holds on every point checked. One addition: the API also has
`IsAncestor`, `FindMergeBases`, `StatObjects` and `ListRemoteRefs`
(ER: [`proto/enroute/api/v1alpha1/`](https://github.com/enroute-sh/enroute/tree/b21941e/proto/enroute/api/v1alpha1)).

## 1. Enroute as a remote of webrun-vcs

**What Enroute serves.** The git router answers three paths per repository: `GET info/refs`,
`POST git-upload-pack` and `POST git-receive-pack`. Any other method on them is a 405
(ER: [`crates/compute/src/http.rs` L130–L141](https://github.com/enroute-sh/enroute/blob/b21941e/crates/compute/src/http.rs#L130-L141)).
v2 is chosen by the `Git-Protocol: version=2` header
([L178](https://github.com/enroute-sh/enroute/blob/b21941e/crates/compute/src/http.rs#L178)).

- **Fetch, v2:** `ls-refs` (`symrefs`, `peel`, `unborn`, `ref-prefix`) and `fetch` (`thin-pack`,
  `ofs-delta`, `include-tag`, `filter`, `shallow`, `deepen`, `deepen-relative`, `wait-for-done`).
  Filters: `blob:none`, `blob:limit=<n>`, `tree:0`. Refused with an error: `deepen-since`,
  `deepen-not`, `want-ref`, `packfile-uris`
  (ER: [`docs/internals/serving.md` L22–L37](https://github.com/enroute-sh/enroute/blob/b21941e/docs/internals/serving.md#L22-L37),
  [`docs/internals/overview.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/internals/overview.md#protocol)).
  A capability the server did not advertise is refused as `unknown capability`
  (ER: [`crates/compute/src/protocol/upload_pack.rs` L22–L27, L155–L156](https://github.com/enroute-sh/enroute/blob/b21941e/crates/compute/src/protocol/upload_pack.rs#L22-L27)).
- **Fetch, v0/v1:** served from the same planner, with `symref=HEAD:<branch>` and
  `object-format` in the advertisement
  (ER: [`crates/compute/src/protocol/upload_pack_v0.rs` L31–L40](https://github.com/enroute-sh/enroute/blob/b21941e/crates/compute/src/protocol/upload_pack_v0.rs#L31-L40)).
- **Push, v0:** `report-status`, `delete-refs`, `side-band-64k`, `quiet`, `atomic`, `ofs-delta`,
  `push-options`, `object-format`. Thin packs and gzip bodies are accepted. No `report-status-v2`,
  no `push-cert` (ER: [`docs/internals/serving.md` L45–L56](https://github.com/enroute-sh/enroute/blob/b21941e/docs/internals/serving.md#L45-L56)).
- **Repository creation:** a push to a missing repository creates it in
  `git.default_object_format` (SHA-1 by default) when `git.create_on_push` is on (the default).
  A push in the other format to a missing repository is refused
  (ER: [`src/config/file.rs` L380–L405](https://github.com/enroute-sh/enroute/blob/b21941e/src/config/file.rs#L380-L405),
  [`docs/reference/limitations.md` L41–L46](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/limitations.md#L41-L46)).
- **Delta order:** "Fetches … can send a delta before its base. A receiving Git that asked for a
  thin pack must be version 2.50 or later"
  (ER: [`docs/reference/limitations.md` L21–L24](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/limitations.md#L21-L24)).

**What webrun-vcs sends.**

- The smart-HTTP client asks for v2 by default and falls back to v0 when the server answers v0
  (VCS: [`packages/vcs-transport/src/fetch-client/connection.ts` L110–L124](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/fetch-client/connection.ts#L110-L124)).
  `protocolVersion: 0` forces v0
  (VCS: [`packages/vcs-transport/src/operations/fetch.ts`](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/operations/fetch.ts)).
- It sends `agent`, `session-id` and `object-format` only when advertised, as git does
  (VCS: [`packages/vcs-transport/src/fetch-client/fetch-pack.ts` L751–L759](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/fetch-client/fetch-pack.ts#L751-L759)).
  That matters, because Enroute refuses any capability it did not advertise.
- Push always speaks v0 and uses `report-status-v2` only when offered, else `report-status`
  (VCS: [`packages/vcs-transport/src/push-client/send-pack.ts` L523–L525](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/push-client/send-pack.ts#L523-L525)).
  It sends thin packs unless the server says `no-thin`.
- SHA-256 is supported end to end: the `object-format` capability, every pack and index format
  (VCS: [`packages/vcs-transport/src/protocol/object-format.ts`](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/protocol/object-format.ts),
  [`ARCHITECTURE.md`](https://github.com/statewalker/webrun-vcs/blob/6958238/ARCHITECTURE.md)).
- index-pack resolves deltas after one full pass, depth first from each base, and accepts a base
  reached twice, as git after 2.43 does
  (VCS: [`packages/vcs-core/src/pack/index-pack.ts` L1–L16, L1010–L1013](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-core/src/pack/index-pack.ts#L1010-L1013)).
  So Enroute's delta-before-base order should not trip it.
- Partial clones use a promisor that fetches a missing object by id on first read
  (VCS: [`ARCHITECTURE.md`](https://github.com/statewalker/webrun-vcs/blob/6958238/ARCHITECTURE.md),
  "History"). Enroute does not check wants against refs, so a by-id want should be served
  (ER: [`docs/internals/serving.md` L86–L93](https://github.com/enroute-sh/enroute/blob/b21941e/docs/internals/serving.md#L86-L93)).

**Predicted result, by feature** (from the code). The live run confirmed every row it covered. [§ Interoperability test](#interoperability-test) has the observed results:

| Feature | Node / server | Browser, cross-origin | Why |
|---|---|---|---|
| Clone and fetch, v2 | Works | Fails | Both speak v2; no CORS |
| Clone and fetch, v0 (`protocolVersion: 0`) | Works | Fails | Same planner on Enroute's side |
| Push, new repo (SHA-1) | Works | Fails | `create_on_push` on by default |
| Push: thin, `--atomic`, delete, `-o` | Works | Fails | All advertised |
| Signed push (`--signed`) | Refused, as git refuses | n/a | No `push-cert` |
| `depth`, `deepen-relative`, unshallow | Works | Fails | Advertised under `shallow` |
| `--shallow-since`, `--shallow-exclude` | Server error | n/a | Enroute rejects `deepen-since`/`deepen-not` |
| `filter=blob:none`, `tree:0`, promisor lazy fetch | Works | Fails | Filters supported; wants by id served |
| `filter=sparse:oid=…` or combined filters | Error | n/a | Only three filter forms |
| SHA-256 repository | Works if created SHA-256 first | Fails | Needs `allow_sha256` and `repo create --object-format sha256` |
| Credentials | Ignored | n/a | `enroute dev` has no hooks; every request may read and push |

**Why the browser fails.** Every webrun-vcs smart-HTTP request carries a header that is not
CORS-safelisted: `Git-Protocol`, or `Content-Type: application/x-git-*-request`, or
`Content-Encoding: gzip`. So the browser sends an `OPTIONS` preflight first. Enroute answers
`OPTIONS` on these paths with 405, and no response carries `Access-Control-Allow-*`
(ER: [`crates/compute/src/http.rs` L130–L141](https://github.com/enroute-sh/enroute/blob/b21941e/crates/compute/src/http.rs#L130-L141),
[`src/git.rs`](https://github.com/enroute-sh/enroute/blob/b21941e/src/git.rs); no CORS layer
anywhere in the source). webrun-vcs already documents the case: `gzipRequests: false` for a CORS
proxy that does not allow `Content-Encoding`
(VCS: [`packages/vcs-transport/src/operations/fetch.ts`](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/operations/fetch.ts)).
A browser therefore needs Enroute behind the page's own origin, or a proxy that answers the
preflight. The proxy can be a plain Fetch-API handler, which fits the WinterTC rule. webrun-vcs
now ships one: `createGitHttpPassThrough` in `@statewalker/vcs-transport`
(statewalker/webrun-vcs#950). It runs server-side, because a Service Worker's own requests are
still subject to CORS.

**Verdict.** Enroute is a good second server oracle beside Gitea
(VCS: [`packages/vcs-testing-gitea/`](https://github.com/statewalker/webrun-vcs/tree/6958238/packages/vcs-testing-gitea)).
It is an independent implementation of the server side, with a different delta order and strict
capability checks, which is what an oracle is for.

## 2. Enroute's gRPC API as a backend

**What it would add over smart HTTP.**

| RPC | What it gives | Does webrun-vcs need it from the server? |
|---|---|---|
| `CreateCommit` | One commit from file edits, CAS on the branch, no client objects | No. webrun-vcs builds the commit locally and pushes a small pack. |
| `UpdateRefs` | Atomic multi-ref CAS on objects the server has, no hooks | Partly: `push --atomic` gives the same over git, with hooks. |
| `ListTree`, `ListCommits`, `DiffCommit`, `GetObject` | Paged reads without a clone, 50,000 entries per page | No. A `blob:none` partial clone with a promisor reads lazily, and the diff runs locally. |
| `IsAncestor`, `FindMergeBases` | Graph questions without the graph | No, once the commits are fetched. |
| `PushToRemote`, `FetchFromRemote` | Server-to-server mirroring | Server-side only. |

Sources: ER: [`proto/enroute/api/v1alpha1/commit.proto`](https://github.com/enroute-sh/enroute/blob/b21941e/proto/enroute/api/v1alpha1/commit.proto),
[`ref.proto`](https://github.com/enroute-sh/enroute/blob/b21941e/proto/enroute/api/v1alpha1/ref.proto),
[`object.proto`](https://github.com/enroute-sh/enroute/blob/b21941e/proto/enroute/api/v1alpha1/object.proto),
[`docs/reference/limitations.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/limitations.md)
("Reads are bounded").

**What reaching it from Web APIs needs.**

- The listener is plain HTTP/2 gRPC (`h2c`) with trailers. The Fetch API exposes no response
  trailers, so neither a browser nor a WinterTC runtime can speak gRPC to it directly. Enroute
  serves neither gRPC-web nor Connect (no such dependency in ER:
  [`Cargo.toml`](https://github.com/enroute-sh/enroute/blob/b21941e/Cargo.toml)).
  A translating proxy (Envoy's gRPC-web filter, or a Connect gateway) would be needed.
- The API authenticates nobody: "any client that can reach the port can act as your
  application" (ER: [`docs/reference/the-contract.md` L11–L19](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/the-contract.md#L11-L19)).
  The build guide says: "Serve bytes from a route of your app, never from the browser to
  Enroute" (ER: [`docs/build/06-browse-repositories.md` L123–L126](https://github.com/enroute-sh/enroute/blob/b21941e/docs/build/06-browse-repositories.md#L123-L126)).
  So a browser-side adapter is ruled out by Enroute's own trust model, not only by transport.
- A server-side adapter in Node would need `node:http2` or a gRPC library, which breaks
  webrun-vcs's "no node-specific code" rule. It could live only in a host layer.
- `v1alpha1` "can change in any release"
  (ER: [`docs/reference/limitations.md` L7–L8](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/limitations.md#L7-L8)).

**Verdict: dropped as a webrun-vcs remote or storage adapter.** The API exists for one trusted
application server. webrun-vcs gets the same results over smart HTTP and locally. If a SandClaw
application ever hosts repositories on Enroute, its server would call the API. That is an
application decision under subject `product`, not webrun-vcs work.

## 3. Ideas for webrun-vcs's own storage

**Enroute's design, in short.** A push indexes the pack and writes it as a new immutable layer.
One log entry then "add[s] this layer, and move[s] these refs if they still hold the values that
the client saw". Small layers travel inside the entry. Larger ones are uploaded first, so a crash
leaves at most an unreferenced orphan, never a dangling reference ("bytes are written first and
referenced second"). Background merges replace a run of layers with one. A replaced layer file is
deleted only after 6 hours, so slow readers finish
(ER: [`docs/concepts/storage.md` § Life of a push](https://github.com/enroute-sh/enroute/blob/b21941e/docs/concepts/storage.md#life-of-a-push),
[`docs/internals/storage.md` § Storage service](https://github.com/enroute-sh/enroute/blob/b21941e/docs/internals/storage.md#storage-service)).
Readers pin one snapshot (refs + layer list) from start to end.

The layer file itself is not git's format. It has an object table, an oid index in 4 KiB pages,
a Bloom filter, a per-layer commit graph, chunk hashes and stable 32-bit object ids
(ER: [`docs/internals/storage.md` § Layers, § Stable object numbering](https://github.com/enroute-sh/enroute/blob/b21941e/docs/internals/storage.md#layers)).
That format is "unstable until 1.0" and gives up git compatibility at rest.

**What webrun-vcs has today.**

| Store | Objects | Refs | Atomicity on an object store |
|---|---|---|---|
| `vcs-store-files` | git's loose objects and packs, MIDX, commit-graph, bitmaps | files or reftable | Lock files need `createExclusive` **and** rename-over. On S3 a rename is copy + delete, and a crashed client's lock is never released. |
| `vcs-store-kv` | one key per object | one root value, every write one `compareAndSwap` | Needs a KV with CAS. All refs share one value, so every ref write contends. |
| `vcs-store-sql` | rows (SHA-1 only) | rows | The database's transactions. |
| `vcs-store-mem` | memory | memory | One process. |

Sources: VCS: [`ARCHITECTURE.md`](https://github.com/statewalker/webrun-vcs/blob/6958238/ARCHITECTURE.md) ("Backends"),
[`packages/vcs-utils/src/files/atomic-files.ts`](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-utils/src/files/atomic-files.ts)
(git's lock-file protocol: create-exclusive, replace by rename, append),
[`packages/vcs-store-kv/README.md`](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-store-kv/README.md),
[`packages/vcs-store-files/src/refs/reftable/reftable-stack.ts`](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-store-files/src/refs/reftable/reftable-stack.ts).

Note how close git already is. A reftable stack is immutable tables plus a `tables.list`
manifest, with compaction and a reload when a table vanishes. Packs plus a multi-pack-index are
immutable object layers. What git lacks, and Enroute has, is **one atomic step that publishes
objects and moves refs together**, without renames.

**The primitive exists.** webrun-files' `FilesApi.createExclusive` creates a path only if nothing
is there, atomically. On S3 it is `If-None-Match: *` on the request that makes the object
visible. In the browser it is a Web Lock per path
(WF: [`packages/webrun-files/src/types.ts` L130–L166](https://github.com/statewalker/webrun-files/blob/311edb0/packages/webrun-files/src/types.ts#L130-L166),
[`packages/webrun-files-s3/src/s3-files-api.ts` L159–L192](https://github.com/statewalker/webrun-files/blob/311edb0/packages/webrun-files-s3/src/s3-files-api.ts#L159-L192)).
An append-only log of numbered entries, each created exclusively (`log/000…0042`), is a
compare-and-swap: two writers race for entry 43, and one wins. No rename, no lock to clean up.
This replaces Enroute's Raft log with the object store's own conditional write. It is the same
trade Delta Lake and Iceberg make on S3 (not checked here against their sources).

**A design that keeps git compatibility**, lowest layer first:

| Part | What | Project |
|---|---|---|
| 1. Exclusive create | Already there. Only a conformance test that two `FilesApi` instances over one bucket exclude each other may be missing (not checked). | webrun-files |
| 2. Log-structured ref + manifest store | Entries `{ add packs, remove packs, ref updates with expected old values, HEAD }`, each created exclusively; a checkpoint every N entries; a reader replays from the last checkpoint. Gives atomic multi-ref CAS on any `FilesApi` with `createExclusive`, and MVCC snapshots (one entry number = one snapshot). | webrun-vcs (a new backend, say `vcs-store-layers`, beside `vcs-store-files`) |
| 3. Packs as layers | Push and commit write a git pack + `.idx` (+ `.rev`) under a write-once name first, then append one log entry that adds it and moves the refs. Bytes first, reference second. | webrun-vcs, same backend |
| 4. Compaction with a delayed sweep | Geometric repack writes a new pack and one entry that replaces a run of packs. Old files are deleted only after a retention time. Unreferenced files (crashed writers) are swept the same way. | webrun-vcs, reusing `repack-geometric` and gc |
| 5. A single-writer sequencer on Durable Objects | Refs and the manifest in DO transactional storage (one writer, like Enroute's sequencer), packs in R2. Same interfaces as part 2. | cellb.dev (its own adapter; not read for this note) |
| 6. Replication | A replica copies immutable packs and tails the log. Nothing is rewritten in place, so copying is safe at any time. | webrun-sync, if its content store and transfer fit (not read for this note) |

Every file in such a repository stays a git file. Exporting to a `.git` directory means writing
the packs as they are and the refs from the last snapshot.

**What not to borrow.** The layer file format, stable object numbering, the buffer pool and the
"never wait on the object store" machinery solve throughput at thousands of pushes per second on
one server. webrun-vcs runs in a tab, a worker or a Durable Object, often for one writer. They
are worth reading again only if a webrun-vcs server must serve many clients from S3.

## 4. Hooks and policy

**Enroute's contract**
(ER: [`docs/concepts/hooks.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/concepts/hooks.md),
[`docs/reference/hooks.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/hooks.md),
[`proto/enroute/hook/v1alpha1/hook.proto`](https://github.com/enroute-sh/enroute/blob/b21941e/proto/enroute/hook/v1alpha1/hook.proto)):

- `authorize` runs on every git request. It maps the URL path to a repository key, names an
  actor, or denies with 401 + challenge, 403 or 404. It may attach up to 8 KiB of opaque context
  that is replayed to the later hooks of the same request.
- `visible_refs` filters advertised ref names. It hides names, not objects.
- `pre_receive` judges each command (refname, old, new, and a `force` flag the server computes
  from the pushed commits: anything not proven a fast-forward is a force). An optional mode
  stores the objects first, so the hook can read them.
- `post_receive` reports what landed. Its messages reach the client. It cannot undo.
- Every call is an Ed25519-signed POST (RFC 9421). An error or timeout fails closed.

**webrun-vcs already has the same set, in process.** `ReceivePackHooks` has `authorize` (before
the pack is read), `preReceive`, `update` (per ref), `postReceive` (detached) and `proc-receive`
(VCS: [`packages/vcs-transport/src/fsm/push/receive-pack-types.ts` L183–L230](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/fsm/push/receive-pack-types.ts#L183-L230)).
Hidden refs follow git's `transfer.hideRefs`
(VCS: [`packages/vcs-transport/src/protocol/hidden-refs.ts`](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport/src/protocol/hidden-refs.ts)).
`createFetchHandler`'s `resolveRepository` plays `authorize`'s path-to-repository role.

**The httpeers git host already uses Biscuit.** `meshGitHandler` checks a Biscuit membership
token bound to the transport-proven peer. Roles map to `git:read`, `git:write` and
`git:write-own` (push only to `refs/peers/<peerId>/*`)
(VCS: [`packages/vcs-transport-httpeers/src/access/mesh-access.ts` L1–L60](https://github.com/statewalker/webrun-vcs/blob/6958238/packages/vcs-transport-httpeers/src/access/mesh-access.ts)).

**What is worth taking.**

1. **Per-command facts for Biscuit.** Today the mesh rules gate whole services and one namespace.
   Enroute's `pre_receive` input is a good fact schema: `ref(name)`, `old(id)`, `new(id)`,
   `force(bool)`, `actor(peer)`. With those facts a Datalog policy can say "no force-push to
   `refs/heads/main`" or "only role `release` creates `refs/tags/v*`", checked offline from the
   token. This is the protected-branches pattern
   (ER: [`docs/patterns/protected-branches.md`](https://github.com/enroute-sh/enroute/blob/b21941e/docs/patterns/protected-branches.md))
   done with capabilities instead of a central app.
2. **`force` computed by the server.** The hook gets the answer, not a graph walk. webrun-vcs can
   compute it during connectivity checks.
3. **Out-of-process hooks, signed.** For a git host on CellB or httpeers whose policy lives in
   another service, Enroute's one-endpoint, signed, fail-closed contract is a clean model. It is
   an option, not a gap: in-process hooks cover our own hosts.

The opaque replayed context is not needed: in-process hooks share the request context already.

## 5. Fit with the plan, licence and maturity

**Sync and the mesh.** Enroute is a central server with a central policy application. The plan's
direction is peer-to-peer: git over httpeers, file sync in webrun-sync, and a Mesh-like sharing
of branches over httpeers rather than a central host
([gitbutler-on-webrun-vcs § 7](gitbutler-on-webrun-vcs.md#7-mesh-sharing-branches-without-github-confirmed-partly-verifiable)).
Enroute fits that plan in two places only: as one more remote that webrun-vcs talks to, and as a
source of the storage idea in §3, whose immutable packs and append-only log are also easy to
replicate between peers. Nothing in the GitButler recommendation changes. A per-peer namespace
(`refs/peers/<peer>/*`) could be enforced on Enroute by a `pre_receive` hook, but no ticket needs
that.

**Licence.** Apache-2.0, copyright OpenCanopy GmbH
(ER: [`LICENSE`](https://github.com/enroute-sh/enroute/blob/b21941e/LICENSE),
[`NOTICE`](https://github.com/enroute-sh/enroute/blob/b21941e/NOTICE)). Apache-2.0 code may be
used in MIT projects if the licence and NOTICE travel with it and changes are marked. A port of
its Rust to TypeScript would be a derivative work under the same terms. Designs and ideas are not
covered. Contributions: pull requests are disabled; patches go by email, and sending one assigns
all rights in it to OpenCanopy GmbH, with a fallback licence that allows relicensing
(ER: [`README.md` L196–L211](https://github.com/enroute-sh/enroute/blob/b21941e/README.md#L196-L211)).
So upstreaming a fix (for example CORS support) is possible but gives away the patch. That is the
human's call.

**Maturity.** Version 0.4.2. The public history holds six commits, one per release. The storage
format, configuration keys and API can change in any 0.x release, with migration by re-copying
repositories over git. All nodes must run the same release
(ER: [`docs/reference/limitations.md` L5–L16](https://github.com/enroute-sh/enroute/blob/b21941e/docs/reference/limitations.md#L5-L16)).
One company maintains it, and it sells a hosted version.

**What may be borrowed.**

| As code | As ideas |
|---|---|
| Nothing in a published package. Test fixtures or protocol traces captured from a running Enroute are fine. | Packs-then-log publishing; ref CAS and pack list in one entry; delayed sweep; MVCC snapshot per entry; per-command `force`; the hook fact schema; signed fail-closed hooks. |

## Recommendation

**Both, narrowly: use Enroute as a test oracle, and borrow its storage and policy ideas.**

1. **Interop oracle first** (webrun-vcs). Like `vcs-testing-gitea`: start `enroute dev`, run our
   fetch and push against it, and check with native git. It is cheap and finds protocol bugs on
   both sides.
2. **A log-structured backend for object stores** (webrun-vcs, then cellb.dev). §3's parts 2–4
   give webrun-vcs a repository on S3, R2 or OPFS with atomic pushes and no lock files, while
   every file stays a git file. Start with an ADR in webrun-vcs, because it adds a backend.
3. **Per-ref facts for Biscuit policy** (webrun-vcs, `vcs-transport-httpeers`), after the
   httpeers git host has a user that needs protected branches.
4. **Not recommended:** a gRPC adapter, Enroute as a dependency of any StateWalker package, or
   adopting its layer format. Running Enroute as a SandClaw hosting backend is a `product`
   question and is out of this note's scope.

## Follow-up issues

A duplicate check found no webrun-vcs issue that mentions Enroute, a second server oracle or a
log-structured backend (GitHub search, 2026-12-16). Each issue belongs in its own project's
tracker. They were filed from statewalker-root#607, which links them.

| Title | Issue | Depends on |
|---|---|---|
| Enroute oracle: smart-HTTP interop tests against `enroute dev` (v2 and v0 fetch, push, shallow, filters, promisor, SHA-256, expected refusals) | statewalker/webrun-vcs#946 (done: #951) | none |
| ADR + spike: log-structured backend (packs as write-once layers, ref/manifest log on `createExclusive`, compaction with delayed sweep) | statewalker/webrun-vcs#947 | the human's decision |
| `createExclusive` conformance across two instances over one bucket (S3, R2, MinIO) | statewalker/webrun-files#74 (done: #77) | none |
| Durable Object sequencer for the webrun-vcs log-structured backend (refs + manifest in DO storage, packs in R2) | statewalker/cellb.dev#472 | statewalker/webrun-vcs#947 |
| Receive-pack: per-command facts (`ref`, `old`, `new`, `force`, `actor`) for Biscuit policy in `meshGitHandler` | statewalker/webrun-vcs#948 | a user that needs protected branches |
| Browser access to a smart-HTTP server without CORS: document the same-origin proxy, and a Fetch-API pass-through helper | statewalker/webrun-vcs#949 (done: #950) | none |

## Interoperability test

**Run live on 2026-12-16** by the `Enroute oracle` workflow of statewalker/webrun-vcs#951
([run](https://github.com/statewalker/webrun-vcs/actions/runs/49734152712), head `d9b44e6`). The workflow used Enroute v0.4.2
(`enroute-0.4.2-x86_64-unknown-linux-gnu.tar.gz`, checked against the release's `SHA256SUMS`) on
GitHub's `ubuntu-latest`, with native git 2.56.1. The client was webrun-vcs's `vcs-transport`
from Node. Every result was checked with fresh native clones and `git fsck --strict`, both on
Enroute's side and on an export of what our client fetched. The full table is on
[statewalker-root#607](https://github.com/statewalker/statewalker-root/issues/607#issuecomment-7761540219).

| Feature (§1) | Observed | Held |
|---|---|---|
| Clone and fetch, v2 and v0 | Work: a clone of 19 objects, then an incremental fetch of 6, matching native `rev-list --objects` | yes |
| Push, new repository (SHA-1): thin, `--atomic`, delete, `-o` | Works. `create_on_push` made the repository. Advertised: `report-status side-band-64k atomic push-options object-format=sha1` | yes |
| Signed push (`--signed`) | Refused client-side before sending: `the receiving end does not support --signed push` | yes |
| `depth`, deepen, unshallow | Work | yes |
| `--shallow-since`, `--shallow-exclude` | Refused with **HTTP 500** on the upload-pack POST, not an `ERR` packet. No hang; neither repository changed | yes (a bare 500) |
| `filter=blob:none`, promisor lazy fetch | Works. A fetch by id brought the one missing blob | yes |
| SHA-256 repository | Works after `serve` with `[ledger] allow_sha256 = true` and `repo create --object-format sha256`: our push, a native clone with `fsck --strict`, and our fetch over v2 and v0 | yes |
| SHA-1 push into a SHA-256 repository | Refused before sending: `the receiving end does not support this repository's hash algorithm` | yes |
| Browser preflight (`OPTIONS` on `info/refs`, `git-upload-pack`, `git-receive-pack`) | 405 each, with no `Access-Control-*` header | yes |

Not run: credentials (`enroute dev` has no hooks, as predicted), `tree:0`, sparse or combined
filters, and the gRPC API. The workflow pins the release and runs on webrun-vcs's CI, so it
catches a regression on either side.

The research session itself could not run the binary: the cloud session's permission policy
refused to execute a downloaded third-party program. That is why the run moved to CI.

## Unsure points

- The live run did not cover credentials (hooks), `tree:0`, sparse or combined filters, or the
  gRPC API ([§ Interoperability test](#interoperability-test)). Those rows of §1 are still
  predictions from the code.
- Settled by the live run: `enroute dev` cannot set `ledger.allow_sha256`
  (ER: [`src/cli/dev.rs` L257–L283](https://github.com/enroute-sh/enroute/blob/b21941e/src/cli/dev.rs#L257-L283)),
  but `enroute serve` with dev's generated configuration plus `allow_sha256` starts and serves a
  SHA-256 repository. A promisor's by-id fetch of a single blob succeeds. `enroute dev
  --port-base N` gives free ports for tests.
- webrun-sync, httpeers and cellb.dev were not read. The parts of §3 and §5 that land there are
  proposals to check against their code.
