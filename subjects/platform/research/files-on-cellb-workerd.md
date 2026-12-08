# How can the files app run its storage on CellB and workerd?

Research for [statewalker-root#611](https://github.com/statewalker/statewalker-root/issues/611),
2026-12-08. It continues [files-app-packaging](files-app-packaging.md) (where the FilesApi and the
mounts live) and builds on [runtime-capabilities](runtime-capabilities.md) and
[unified-do-platform](unified-do-platform.md), which it does not repeat. Statements marked
**(inference)** are this note's own reasoning, not a source's claim; nothing here was run.

## Sources

- **statewalker-platform**, branch `claude/theia-prototype-platform-vpyk2a` at `95f4efb`:
  `apps/files/README.md`, `apps/files/fragments/files/client/files.ts`, `apps/files/src/boot.ts`;
  `apps/notes/README.md` (launch configurations, l. 36, 48-69), `apps/notes/scripts/launch.mjs`
  (l. 1-30), `apps/notes/src/fragment-servers.ts` (l. 1-18), `apps/notes/fragments/notes/`
  (`wrangler.jsonc`, `server/index.js`), `packages/client.core/README.md` (l. 78, `servers`).
- **cellb.dev** at `413568f` (2026-12-07): `README.md` (feature table l. 30-48, layout l. 53-93),
  `packages/cellb/README.md` (l. 40-43 exports, l. 177-240 the fragment host),
  `packages/cellb/docs/services/r2.md`, `docs/ownership-and-durability.md`,
  `docs/browser-host.md` (l. 252-295, cells on the app's own FilesApi), `docs/gaps.md`.
- **npm tarballs**, read 2026-12-08: `@statewalker/webrun-files-http` 0.12.0,
  `webrun-files-rpc` 0.3.0, `webrun-files-sqlite` 0.13.1, `webrun-files-sync` 0.3.0,
  `db-sqlite-do` 0.1.4 (READMEs and `src/`). All from `github.com/statewalker/webrun-files`
  (sync from `webrun-sync`).
- **The ADRs** [runtime-portability](../adr/2026-12-03-runtime-portability.md),
  [fragment-host-and-routing](../adr/2026-11-21-fragment-host-and-routing.md),
  [route-table-and-discovery](../adr/2026-11-21-route-table-and-discovery.md),
  [fragments-with-wrangler-server-halves](../adr/2026-11-17-fragments-with-wrangler-server-halves.md).
- **The runtimes subject**: [cloudflare-os-local](../../runtimes/research/cloudflare-os-local.md)
  (statewalker-root#608, #609/#610 commits `5e3ea02`, `1b0719d`).
- **Cloudflare**: Durable Objects limits,
  <https://developers.cloudflare.com/durable-objects/platform/limits/> (row and storage limits).

## Answer

Give the files fragment a **server half that is one fragment DO holding a `SqliteFilesApi` on its
own SQLite storage, served over HTTP by `webrun-files-http`'s server stub**, at
`/fragments/org.statewalker.fragment-files/files/`. Everything it needs is in the platform's
common subset (a `fetch` handler, one SQLite-backed DO at `idFromName(<id>)`, WebCrypto), so the
same `wrangler.jsonc` runs unchanged on all five supported runtimes: CellB in the browser, CellB
on Node, `wrangler dev` (workerd), celld and Cloudflare. The client half mounts it as one more
FilesApi through `webrun-files-http`'s client stub over `servers.of(id).fetch`, and keeps the
browser's own storage as a local mount, kept in step with the server mount by
`webrun-files-sync`'s `bisync` when the user wants offline work.

Multi-device then follows the route table: the fragment's home is one host (a Node box, a
Cloudflare account, or a peer), and every device routes `/fragments/org.statewalker.fragment-files/`
there. What is missing is not in the runtimes but in the hosts: reaching a home from another
device (only HTTPeers' `/peers/` path exists), profile sync for the route table, Move beyond
node ↔ node, and fragment secrets on the node, wrangler and celld hosts (for S3 mounts in the server
half). R2 is the better blob store on Cloudflare, but it is outside the common subset, so it can
only come in through a port.

## 1. How server halves run today

apps/notes is the reference. Its launch configurations (`apps/notes/scripts/launch.mjs:1-14`):

| Launch | Who runs `/fragments/{id}/…` | Data |
|---|---|---|
| `browser` | CellB in the page's origin: the router ServiceWorker and a pool of shard workers shared by the tabs (`fragment-servers.ts:1-9`) | OPFS pools per fragment (cellb `README.md` l. 225-240) |
| `node` | CellB on Node, one `createFragmentHost` holding every server half; also `/peers/<peer-id>/fragments/…` | `<data>/fragments/<id>/` (`node:sqlite`) |
| `wrangler` | `wrangler dev` (workerd), one per server half, behind the app's server | the launch's state folder |
| `celld` | `celld dev`, one per server half, bundled by wrangler | `.celld/` |
| Cloudflare | `host-cloudflare.core`: a Worker per fragment through the API | Cloudflare |

The same three server halves pass on all four local runtimes (runtime-capabilities §4). A client
half reaches its own server half only through `servers.of(id)`: `base`, `available()`, `fetch(path)`
and a bound `WebSocket` (`client.core` README l. 78); `available()` is false when the page runs no
server halves, "so the client half keeps its own state". apps/files runs none: its boot says
"Every fragment here is client-only: no server halves, no system.tasks" (`apps/files/src/boot.ts:8-9`),
and its two mounts are OPFS and memory in the page (`apps/files/README.md:16-19`).

## 2. The files server half

### 2.1 Storage: SQLite in the fragment DO

- **`SqliteFilesApi`** (`webrun-files-sqlite`) stores a FilesApi in SQLite through
  `@statewalker/db-api`'s `Db`, with drivers for `node:sqlite`, the browser and "a Durable Object's
  storage" (`newDoSqliteDb(this.ctx.storage)`, `db-sqlite-do`). It cuts content into blocks of at
  most 1.5 MiB "so every row stays under the 2 MB limit" of Durable Objects, streams and range-reads
  them, deflates per block with `CompressionStream` where it exists, and shares identical content
  between paths (README "What it is", "Why it exists").
- **Only the common subset.** It uses `ctx.storage.sql.exec` and `transactionSync`
  (`db-sqlite-do/src/do-sqlite-db.ts:37-42`; the README: "SQL `BEGIN` is rejected,
  `transactionSync` commits at the first `await`"). SQLite-backed DOs are in the subset on every
  runtime ([runtime-portability](../adr/2026-12-03-runtime-portability.md) decision 2). The driver
  names "Cloudflare or celld" only; that its `transactionSync` path behaves the same on CellB is to
  be checked by a test on the CI runtime matrix **(inference)**.
- **Size.** Cloudflare's SQLite-backed objects cap a stored row at 2 MB and the storage per object
  (see the limits page); one fragment DO per user holds all of a user's files there. A user with
  more data, or a mount shared by a team, gets its own private DO behind the fragment DO, allowed
  by fragment-host-and-routing decision 2 ("Private DO classes behind it are allowed").
- **R2** would suit large blobs on Cloudflare, and CellB implements it (over a fleet bucket or "the
  project's FilesApi", `docs/services/r2.md`), but R2 is "offered everywhere but untested", outside
  the subset (runtime-portability, Consequences). A platform package may not use it; an
  integration fragment may only "require bindings that only some hosts provide"
  (fragments-with-wrangler-server-halves decision 4), so R2 comes in as a port: a blob-store
  binding with an R2 adapter on Cloudflare and the SQLite store elsewhere. Start with SQLite.

### 2.2 Transport: HTTP, not RPC

- **`webrun-files-http`** gives `newServerStub({ fs, basePath })`, a `(Request) => Response`
  handler, and `newClientStub({ baseUrl, fetch })`, a FilesApi "whose calls become HTTP requests";
  both use only `Request`, `Response`, `ReadableStream` and `fetch`, "stream in both directions
  with backpressure", and run in "a Cloudflare Worker, a Service Worker, or Node" (README l. 1-16).
  The fragment DO's `fetch` hands `/files/…` to the server stub; the client half builds the client
  stub with `fetch` adapted from `servers.of("org.statewalker.fragment-files").fetch`.
- **Uploads.** The client stub streams request bodies in Node, Deno and Bun and uses chunked
  uploads "everywhere else" (`upload: "auto"`), so browsers send parts (5 MiB minimum). The server
  keeps parts in `staging`, a `MemFilesApi` by default: in a DO that may be evicted between parts,
  so staging must be the same `SqliteFilesApi` under another `tablePrefix` **(inference)**.
  `sweepUploads({ olderThan })` must run "on a schedule"; DO alarms are outside the subset, so sweep
  on requests instead (every N uploads) **(inference)**.
- **Not `webrun-files-rpc`.** It carries a FilesApi over any RPC by chunk calls, because "Durable
  Object RPC carries a `ReadableStream` only on workerd". JS RPC on DO stubs is not used by the
  platform, and stubs do not cross nodes on CellB (runtime-capabilities §2). It is the right choice
  only between fragments co-located in one fragment host, or over a MessagePort (inference).
- **Contracts.** HTTP bodies are streams, which fragment-host-and-routing decision 4 allows
  ("Contracts between fragments carry only cloneable values and streams").

### 2.3 Sync between the browser and the server half

Three modes, which the user picks per mount:

| Mode | How | Offline | Conflicts |
|---|---|---|---|
| **Remote mount** | the client stub mounted directly in the `CompositeFilesApi` | no | the server's; last writer wins |
| **Local mount + `bisync`** | OPFS mount in the page, `webrun-files-sync`'s `plan(a, b, "bisync", { hashContent, anchorStore })` then `execute`, on demand or on a timer | yes | "a real three-way merge against the state recorded after the previous sync", a delete propagated, conflicts reported to `resolve(conflict)` (README "Why it exists", options) |
| **Versioned** | webrun-vcs (`vcs-workspace`) over the two FilesApis, push and pull | yes | git's | 

The `bisync` mode fits the prototype best **(inference)**: the explorer keeps showing the local
mount, a status bar item shows the last sync, and a conflict becomes the existing Replace / Keep
Both / Skip dialog (`apps/files/README.md:50`). `hashContent` is WebCrypto SHA-256, available on
every runtime. The anchor (the last synced state) is kept in the browser's profile or in a hidden
folder of the local mount. Change notification from the server is not in the stub: either poll
`list` with the anchor's fingerprints, or add a change-log endpoint (`GET /files/changes?since=`)
streamed with a plain `fetch` response; WebSockets work through all four local hosts
(`apps/notes/README.md:36`, Lunora's live todos) but hibernation fails on celld and WebSockets are
not in the subset (runtime-capabilities §2).

### 2.4 Mounting remote FilesApis

The same client stub mounts any server stub: a peer's files fragment at
`/peers/<peerId>/fragments/org.statewalker.fragment-files/files/` (HTTPeers, the user granting
exposure per fragment and peer, fragment-host-and-routing decision 3), a plain WebDAV-less server
running `newServerStub` over `NodeFilesApi`, or an S3 bucket through `webrun-files-s3` directly
(the Theia prototype's S3 mount type). Mount types are an extension point of the files fragment
([files-app-packaging](files-app-packaging.md) §3.3).

## 3. Launch configurations

| Launch | Works? | Notes |
|---|---|---|
| `browser` | yes | the server half runs in the shard pool on SQLite WASM over OPFS; useful for the same code path and offline, but it is the same device as the local mount: no multi-device |
| `node` | yes | `createFragmentHost`; the server half's data in `<data>/fragments/org.statewalker.fragment-files/`; Move to another node host with its data (cellb README l. 203-219) |
| `wrangler` | yes | `wrangler dev`, one per server half; nothing runtime-specific in the half |
| `celld` | yes | celld 0.6.3 applies `new_sqlite_classes` only (`apps/notes/README.md:54`), enough for a first version |
| Cloudflare | yes | `host-cloudflare.core`; the 2 MB row limit is the one `SqliteFilesApi` already respects |

None needs a change in the files server half. The work is in apps/files: it must start server halves
(today its boot omits them) once it uses the shared app scripts of the template app
([files-app-packaging](files-app-packaging.md) work item 1).

## 4. Multi-device

- **One home, many devices.** The route table lives in each device's profile and maps a fragment to
  `local`, `peer:<peerId>` or `url:<https://…>`; there is "one home per fragment per user", whose DO
  data lives there, "and devices that share it route to it" (route-table-and-discovery decisions
  1-2). For files: the home is a Node host (a home server, a laptop) or Cloudflare; each browser
  routes there and keeps a local mount for offline work (§2.3).
- **Reaching the home.** The `node` launch answers `/fragments/…` only to the app's own pages on
  loopback (`Host` must be `127.0.0.1`, `localhost` or `[::1]`, `apps/notes/README.md:58`), so a
  second device can reach it only through HTTPeers' `/peers/<peerId>/fragments/…`, or through a
  deployed Cloudflare Worker. A `url:` home with real authentication (a Biscuit capability per
  device) is not built **(inference)**.
- **Profiles across devices** are not synced yet
  ([statewalker-root#212](https://github.com/statewalker/statewalker-root/issues/212)): each device
  must be pointed at the home by hand, and settings such as `editor.associations` differ per device.
- **A cell that moves.** CellB can keep cells on a celld fleet bucket that nodes and browsers join,
  ownership per cell by `own.json` and epochs (`docs/ownership-and-durability.md`, "A fleet
  bucket"), and on any FilesApi the app opens (`docs/browser-host.md` l. 252-295). So the files DO
  could follow the user from device to device on a shared bucket, one writer at a time (inference;
  "An OPFS fleet bucket has one writer at a time", `docs/gaps.md`). That is a different model from
  the route table's one home, and nothing in the platform uses it.

## 5. What is missing

| Gap | Where | Issue |
|---|---|---|
| apps/files starts no server halves; it borrows apps/notes' scripts | statewalker-platform | statewalker/statewalker-platform#68 (template app) |
| Fragment secrets on the CellB Node host, and on wrangler and celld (S3 keys for a server-side S3 mount) | statewalker-platform | statewalker/statewalker-platform#103, #111 |
| Move only node ↔ node (a browser home cannot move to a server with its data) | statewalker-platform | statewalker/statewalker-platform#112 |
| Profile sync (route table, settings) across devices | root | statewalker-root#212 |
| Remote access to a `node` or `url:` home outside HTTPeers, with per-device capabilities | statewalker-platform | not filed |
| R2 (or any blob store) as a port with one adapter per runtime | statewalker-platform | not filed; R2 is untested on the CI matrix (runtime-portability, Consequences) |
| DO alarms for upload sweeps and periodic sync | runtimes | outside the subset until tested everywhere (runtime-portability decision 2) |
| WebSocket hibernation on celld; a socket in a browser tab stops when another tab joins the shard pool | cellb.dev, celld | runtime-capabilities §2; `apps/notes/README.md:36` |
| `db-sqlite-do` on CellB (it names Cloudflare and celld only) | webrun-files / CI matrix | to verify |
| Large uploads from a browser: request streaming needs HTTP/2 and `duplex: "half"`, so the client stub falls back to 5 MiB parts | browsers | by design of `webrun-files-http` (`upload: "auto"`) |

Cloudflare OS (statewalker-root#608) adds nothing for files: its CellB gaps (stubs across RPC,
`ctx.exports` namespaces, persistent stubs; `cloudflare-os-local.md` §CellB) are outside what this
design uses, because it calls the server half over `fetch` only.

## 6. Steps

1. **Template app with server halves** (files-app-packaging item 1). apps/files can start the
   `node`, `wrangler` and `celld` launches like apps/notes.
2. **The files server half.** `wrangler.jsonc` (`name: org-statewalker-fragment-files`, DO
   `FRAGMENT` → `FilesFragment`, `new_sqlite_classes`), `server/index.js` with `SqliteFilesApi`
   on `newDoSqliteDb(this.ctx.storage)` and `newServerStub({ fs, basePath: "/files", staging })`.
   Acceptance: the four local runtimes pass a round trip of a 20 MB file (chunked) and a listing;
   run in the CI runtime matrix.
3. **The server mount in the client half.** A mount type `server` whose FilesApi is
   `newClientStub` over `servers.of(id).fetch`, shown only when `available()`. Acceptance: copy and
   move between Browser Storage and the server mount through the existing `copy-to`/`move-to`.
4. **Local mount + `bisync`.** A `sync` command, a status bar item, conflicts through the `clash`
   dialog, the anchor in the profile. Acceptance: offline edits on both sides merge; a delete
   propagates; a conflicting edit asks.
5. **Change feed.** `GET /files/changes?since=` (a SQLite change log in the DO) and a poll in the
   client; WebSockets later, once in the subset.
6. **Peer and remote homes.** Exposure of the fragment over HTTPeers, a `peer:` route, and a test
   with two browsers on one Node home.
7. **Blob-store port** (R2 on Cloudflare, SQLite elsewhere), only if storage limits bite.
