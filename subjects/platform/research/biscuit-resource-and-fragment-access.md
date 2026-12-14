# How can Biscuit tokens and their Datalog filter access to resources and calls between fragments?

Research for statewalker/statewalker-root#766, 2026-12-14. Part of the spike #747. It feeds #740
(identity and access in the app-runtimes spec) and #704 (identity and access rights in the
porcelain), and touches #430 (per-app Biscuit capabilities in webrun-devtools). The decisions it
builds on are #722's answer, recorded in
[ADR app-runtimes-and-fragment-instances](../adr/2026-12-11-app-runtimes-and-fragment-instances.md)
§6, and the trust classes of [ADR code-kinds-and-trust](../../../docs/adr/2026-11-19-code-kinds-and-trust.md).

Statements marked **(inference)** are this note's own reasoning, not a source's claim. Numbers
marked **(measured)** come from the benchmark in [Appendix A](#appendix-a-the-benchmark).

## Sources

Code, read at these commits:

- **statewalker-platform** `66c5ca0` (`main`, 2026-12-14), `apps/platform-model`:
  `src/auth/auth.ts`, `src/hosts/edge.ts`, `src/cells/runtime-cell.ts` (`#authorize`, `entry`,
  `admit`, `share`, `revoke`, `#link`, `#runtimeAdapters`), `src/cells/fragment-cell.ts`,
  `src/cells/rpc.ts`, `src/views/runtime-views.ts`, `fragments/workbench/{api,index}.ts`;
  `ARCHITECTURE.md`; `NOTES.md` §3, §20 (one edge), §21 (tokens and the authorizer), §22 (MCP),
  §23 (HTTPeers), "Open, not answered here".
- **webrun-capabilities** `e27bdc9`, `packages/webrun-biscuit` 0.3.1 (the version the prototype
  uses): `README.md`, `src/index.ts`, `src/authorizer.ts`, `src/datalog.ts` (`RunLimits`,
  `DEFAULT_LIMITS`), `src/version.ts`, `src/builder.ts` (third-party blocks).
- **webrun-files** `311edb0`, `packages/webrun-files-composite` 0.12.0: `src/guarded-files-api.ts`,
  `src/filtered-files-api.ts`, `src/types.ts`.
- Root: [platform-functional-description](platform-functional-description.md) §2 and §12,
  `GLOSSARY.md` (Principal, Access list), #722's answer, the bodies of #740, #704 and #430.

Primary sources outside the ecosystem are listed in [§9](#9-how-comparable-systems-do-it), each
with its URL; the ones that could not be reached are in [§12](#12-sources-not-reached).

## Short answer

- **Today the prototype decides one thing per request:** may this user, at this level, call this
  public method (or run this command) on this app runtime. Its facts already name the resource
  (`resource(uri)`) and the peer, but no rule uses `resource`, and nothing below the entry point
  (fragment adapters, fragment instances, storages) sees the principal.
- **Resources are filtered by Datalog only if their identity reaches the authorizer as facts**,
  and the check runs where the data is: path rules in the storage layer (the ADR's choice:
  `GuardedFilesApi` / `FilteredFilesApi`), rows in the database query, secrets at the vault, hosts
  at the fetch binding. The fact shapes are in [§3](#3-the-facts-each-kind-of-resource-needs).
- **Between fragments in one realm a check is bookkeeping, not a boundary** (ADR code-kinds-and-trust,
  platform-functional-description §2). It becomes a boundary when the callee sits in another
  isolate (a fragment Worker, a sandbox), and it is useful before that to enforce what a
  fragment's manifest declared and the user consented to.
- **Who calls can be carried three ways:** as an envelope the host sets on a link only it can
  route (the ADR's choice); as an attenuated token passed with the call; or as a third-party block
  signed by the app runtime's key. The last one was run (measured): the authorizer accepts the
  runtime's `caller_fragment(…)` fact only with `trusting <runtime key>`, and the same fact in an
  ordinary block counts for nothing.
- **Listings cannot afford one authorization per entry** (about 34 ms for 1000 entries, measured).
  Compiling the rules once per request into a path predicate (query the prefixes, then filter in
  JavaScript) costs about 0.1 ms for 1000 entries (measured). That is the same move Cedar and OPA
  make with partial evaluation, and what Zanzibar-style systems answer with a lookup API.
- **Cost per request is dominated by signature verification**, not Datalog: 1.3 ms with the
  synchronous pure-JS path, 0.3 ms with `verifyAsync`, against 0.07 ms for the authorizer itself
  (measured). The prototype verifies twice per request (edge and runtime) and evaluates three
  times.
- A confused-deputy case was found and filed: an editor of a shared runtime can change the
  owner's profile settings (statewalker/statewalker-platform#185).

## 1. What the prototype does today

### Tokens

`issueToken` (`src/auth/auth.ts`) mints a **session token** with the gateway's root key:

```
user("alice"); session("<uuid>"); expires(<date>);
check if time($t), expires($e), $t < $e;
```

The holder narrows it with `attenuate(token, code, params)`: an agent token adds
`check if operation("run"), command($c), class($c, "read"), exposed($c, "agent");`
(NOTES §21), a peer grant adds `check if peer(<machine>);` and a read-only check (NOTES §23).
Every value goes in as a parameter (`datalog` template), never spliced into the text.

### The edge

`edge(request, env, peer)` (`src/hosts/edge.ts`) answers four route families: `/api/runtime/<method>`,
the content route, `/ws/runtime|storage/<name>` and `/mcp/<user>/<name>`. For each it runs
`verifyToken`: signature against `AUTH_PUBLIC_KEY`, then reads `user` and `expires` with two
`evaluate("allow if true").query(…)` calls and refuses an expired token. Missing, forged or
expired is a 401 before any Durable Object wakes. The edge does **not** check revocation: the
revoked ids live in the runtime's configuration, so only the runtime refuses them. The peer id is an
argument of `edge`, set by the code serving the HTTPeers link, never read from a header.

### The authorizer

`RuntimeCell.entry(token, name, method, args, peer)` and `admit(token, name, kind)`
(`src/cells/runtime-cell.ts`) call `#authorize`, which calls `authorize(token, publicKey, facts)`.
That function verifies the token again (a `VerifiedBiscuit` does not cross RPC), refuses a revoked
one (401), then runs this program with the request's facts:

```
runtime(r); owner(o); operation(op); needs(level); time(now);
command(c); class(c, access); exposed(c, e)…;   // for run and tool
resource(uri);                                  // for readContent and writeContent
peer(p);                                        // over HTTPeers
right(user, r, level)…;                         // the access list (config.access)

holds($u, "admin") <- user($u), owner($u);
holds($u, $l) <- user($u), runtime($r), right($u, $r, $l);
covers("admin", "admin"); covers("admin", "write"); covers("admin", "read");
covers("write", "write"); covers("write", "read"); covers("read", "read");
allow if holds($u, $l), needs($n), covers($l, $n);
```

What a method needs is a table (`NEEDS`: `describe`, `commands`, `readContent` read;
`writeContent` write; `create`, `install`, `remove`, `share`, `revoke` admin). A command needs its
token's `access` (default `write`). Each decision writes an `AuditLine`.

A connection is admitted once (`admit`): the view hub needs read, the storage connection (the
page's storages and vault) admin. A reader's connection is in the hub's read-only set, so
`canWrite` and `canRun` refuse it (`src/views/runtime-views.ts`).

### What sits below the entry point

- **Fragment instances** get `invoke(appRuntime, fragmentId, method, args)`
  (`src/cells/fragment-cell.ts`) from `#link`; their context is `{ kv, appRuntime, files(spec) }`.
  No principal, no role, no token: the ADR's envelope `{ principal, appRuntime, role }` is not
  built.
- **Adapters and commands run in the runtime's process.** A command that runs another
  (`scope.runtime.run(Token, args)`, used by `files`, `explorer` and `workbench`) is not
  authorized again: the outer call's level covers everything it does.
- **Storages** are opened by the files fragment's instance from the host's backends
  (`openFiles(spec)`). No `GuardedFilesApi` or `FilteredFilesApi` wraps them yet.
- **The profile** is reached as `PROFILE.getByName(config.owner)`: the owner's, whoever calls.

### Gaps the facts already show

1. `resource(uri)` is a fact on the content route, but no rule reads it, so a resource is allowed
   or refused only by the method's level.
2. The authorizer never learns which fragment's code acts, so a manifest's declared needs cannot be
   enforced at all.
3. A command's effect is not bounded by the runtime it runs in. The probe for this note ran
   `workbench/set-setting` with `scope: "user"` as Bob, given `write` on `alice/files`: the call was
   allowed (audit line `bob … run workbench/set-setting allow`) and Alice's **profile** now held
   Bob's value, which applies to all of Alice's runtimes. Filed as
   statewalker/statewalker-platform#185. This is the confused deputy of [§5](#5-calls-between-fragments)
   in its plainest form: the runtime writes the profile with the owner's authority for a caller
   who has less.
4. A command that runs another inherits the outer level (above): a `read` command that ran a
   `write` command would write for a reader **(inference: no such pair exists in the prototype
   today; the path is open)**.

## 2. Where a check can run

| Place | What it knows | What it can enforce | Boundary? |
|---|---|---|---|
| **Edge** (Worker `fetch`) | the token, the route | authentic, unexpired, a known route; revocation if the edge had the list | yes: outside vs platform |
| **App runtime entry** (`entry`, `admit`) | the token, the runtime's config (owner, access list, overlay), the command's metadata | who may call which method or command on which runtime, at which level; per-resource rules for the content route | yes: the ADRs' security boundary |
| **Inside the runtime** (adapter and command calls) | the registry, the calling contribution's fragment id (if passed) | a fragment's declared needs and the user's consent, per call | **no** while fragments share the realm: any fragment can reach around it (platform-functional-description §2) |
| **Fragment instance** (its own DO) | `appRuntime`, and the envelope once built | rights over the instance's own data (an index, a cache); filtering of derived results by `access/check` | yes against the outside (no route); no against the runtime that calls it |
| **Storage layer** (a wrapped `FilesApi`, a DB handle, the vault, the fetch binding) | the operation, the path or row or key or host, the principal if given | hidden paths, read-only paths, row filters, which secrets and hosts | yes for everything that reads through it, which is the point of putting it there |

**(inference)** Two things follow. The decision needs the principal **and** the acting fragment at
the storage layer, so both must travel with the call down to it (the envelope). And a check is only
as strong as the isolation of the code that could skip it: inside one realm, Datalog over a
fragment's calls records intent and catches mistakes; across an isolate (a fragment Worker reached
by a service binding, a sandbox behind a broker) the same Datalog is the boundary.

## 3. The facts each kind of resource needs

Each row is the request's facts plus the rule shape that decides it. `principal(p)` is the token's
user (or team), `role(p, r)` comes from the access list, `fragment(f)` is the acting fragment, and
`runtime(r)` the app runtime. Values are parameters.

| Resource | Request facts | Stored facts (overlay, `.project/access.json`, manifest) | Rule shape | Where it runs |
|---|---|---|---|---|
| **File** | `operation("read"\|"write"\|"list"\|"remove"\|"mkdir"\|"move"\|"copy")`, `path("/notes/a.md")`, `project("notes")` | `path_rule(subject, prefix, "read"\|"write"\|"hidden")` with subject a principal or a role | `hidden($p) <- path($p), principal($u), path_rule($u, $x, "hidden"), $p == $x || $p.starts_with($x + "/");` (bounded at `/`, so `/notes/priv` does not hide `/notes/private.md`) then `deny if hidden($p);` before the `allow` | storage layer: `FilteredFilesApi` for hidden, `GuardedFilesApi` for read-only |
| **Database** (a fragment instance's SQLite) | `operation("select"\|"insert"\|"update"\|"delete")`, `table("todos")`, optionally `row_owner(…)` | `table_rule(role, table, op)`; row predicates as data (`row_filter(role, table, column, value)`) | table-level: an `allow` per op; row-level: query the `row_filter` facts once and add them to the SQL `WHERE` | the instance, at its query layer |
| **Key-value** (a fragment's kv) | `operation(…)`, `key_prefix(…)` | none by default: a fragment's kv is its own | a fragment reaches only its own instance; a rule is needed only if a kv is shared | instance |
| **Secret** (vault) | `operation("unseal")`, `vault_key("s3/work")`, `fragment(f)` | `secret_use(fragment, vault_key)` from the manifest and consent | `allow if fragment($f), vault_key($k), secret_use($f, $k);` | runtime, before unsealing on a page's behalf |
| **Network** | `operation("fetch")`, `host("api.example.com")`, `method("GET")`, `fragment(f)` | `net(fragment, host)` from the manifest and consent | `allow if fragment($f), host($h), net($f, $h);` | the fetch the host gives the fragment (a wrapped binding) |
| **Command** | `operation("run")`, `command(c)`, `class(c, level)`, `exposed(c, e)`, `caller("page"\|"agent"\|"mcp"\|"peer")` | the token's `access` and `expose` | today's rule, plus `exposed` checks in agent tokens | runtime entry; again on nested `run` if the level differs |
| **Adapter** | `adapter("files/content")`, `method("write")`, `fragment(f)` (the caller), `target_fragment(g)` (the provider), `resource(uri)` | `uses(fragment, adapter)` from `requires` and consent | `allow if fragment($f), adapter($a), uses($f, $a);` | in-realm registry (bookkeeping), or the RPC proxy for an isolated fragment |
| **Fragment instance call** | `fragment(f)`, `method(m)`, envelope facts | none: only the runtime and the fragment itself reach it | implicit today (`#link` reaches only `<runtime>/<fragment>`) | host link |
| **View** | `operation("view"\|"action"\|"write-field")`, `view_type(t)`, `field(f)` | per-type or per-field rules if ever needed | today: level only (`canWrite`, `canRun`) | hub's access policy |

**(inference)** Three remarks:

- **Paths need prefix and glob matching.** Biscuit's string operations (`starts_with`,
  `ends_with`, `contains`, `matches` for regular expressions) cover prefixes and globs once compiled
  to a regular expression; `webrun-files-composite` already compiles globs (`newGlobPathFilter`).
- **"Hidden" must win over "read".** Biscuit policies are tried in order and the first that matches
  decides, so a `deny if hidden($p)` placed before the `allow` gives deny-overrides; checks
  (`check if`, `reject if`) must all pass whatever the policies say ([§9](#9-how-comparable-systems-do-it)).
- **Row-level rules are better as data than as Datalog over every row.** The authorizer decides
  which filter applies; the database applies it ([§6](#6-listings-search-and-derived-data)).

## 4. How a fragment's own rights are expressed

The ADR keeps fragments in one trust class, trusted once installed after a consent screen that shows
its required bindings and fragments (ADR code-kinds-and-trust §1). Today the manifest says
`requires: [tokens]` (`src/model/fragment.ts`), and `checkRequires` checks only that each token has a
provider. #722 point 7 put **consent** (`system.security` Allow / Ask / Block) per app runtime, in
the overlay.

**(inference)** As Datalog, the three layers would be:

```
// from the fragment's manifest (what it says it needs)
declares("org.example.markdown", "adapter", "files/content", "read");
declares("org.example.s3", "secret", "s3/*", "unseal");
declares("org.example.s3", "net", "*.amazonaws.com", "fetch");
// from the overlay of this app runtime (what the user allowed here)
consent("alice/notes", "org.example.s3", "net", "allow");
// the rule: a fragment may do what it declared and was allowed here
may($f, $kind, $what, $op) <- declares($f, $kind, $what, $op), runtime($r), consent($r, $f, $kind, "allow");
```

The decision is then the **intersection** of the principal's rights and the fragment's: Alice's
token allows writing `/notes`, the markdown fragment declared only reading, so markdown code cannot
write there even when Alice asked for it. This is what makes a fragment's manifest mean something,
and what an isolated fragment's broker would enforce as its boundary.

## 5. Calls between fragments

### How the caller can be carried

| Carrier | What it proves | Fits |
|---|---|---|
| **Envelope** `{ principal, appRuntime, role, fragment? }` set by the host on a link only it routes (ADR §6) | nothing cryptographic: trust comes from the routing (only the host reaches an instance's entrypoint) | fragment instances behind service bindings or the same Worker; cheapest |
| **The user's token, attenuated by the runtime per call** (`check if fragment("org.example.markdown"), operation("read")`) | the principal (the token) plus the narrowing (the runtime's checks); the callee re-verifies | a callee in another isolate that must not trust the runtime blindly; agents and peers already work this way |
| **A third-party block signed by the runtime's key** (`caller_fragment("…")`, appended to the user's token) | that this runtime vouches for the caller; the callee trusts it with `trusting <runtime key>` | the same, when the callee needs a **positive** fact about the caller, not only narrowing |
| **A capability passed with the call** (a token narrowed to one resource: `check if resource($r), $r == "…"`) | that the holder was given access to exactly this | handing one file to another fragment or an agent ("open this file with…") |

The third row was run (measured, [Appendix A](#appendix-a-the-benchmark)): the runtime signs
`caller_fragment("org.example.markdown"); check if operation("read-content");` as a third-party
block on Alice's token. An authorizer with `allow if caller_fragment($f) trusting authority, <runtime key>`
allows `read-content` and refuses `write-content` (the block's own check); without the `trusting`
clause the fact is invisible (`noMatchingPolicy`); a `caller_fragment(…)` in an ordinary attenuation
block is ignored even when the runtime key is trusted. Verification plus authorization of that token
took 3.3 ms with the synchronous verifier (three signatures).

### Confused-deputy cases in this model

The confused deputy is a program that holds authority for one purpose and is tricked into using it
for another ([§9](#9-how-comparable-systems-do-it), Hardy). In the platform **(inference except where
cited)**:

1. **The runtime as deputy for the profile.** It writes the owner's profile for any caller who may
   run a command (statewalker/statewalker-platform#185, reproduced above). Same shape: the vault,
   the user's mounts, another runtime of the same owner.
2. **A derived-data instance as deputy for the files.** A search or index fragment holds data from
   every file it indexed, with its own rights. Answering a reader with the index's rights leaks
   hidden files. #722 point 5 answers it with `access/check` plus the runtime's safety net.
3. **A command as deputy for another command.** Nested `runtime.run` inherits the outer level.
4. **An agent as deputy for its user.** Solved by attenuation: the agent's token is the user's,
   narrowed, so it can never exceed the user (NOTES §21).
5. **A peer as deputy.** Solved the same way, plus HTTPeers' membership check (NOTES §23).

The capability answer to all of them is the same: the deputy acts with the **caller's** authority
(a token passed down, or the envelope's principal used at the storage layer), not its own.

## 6. Listings, search and derived data

Refusing a call is not enough: a listing, a search result or a derived view must not show what the
principal cannot read.

| Approach | Cost (measured, Node 22) | Notes |
|---|---|---|
| One authorization per entry | 3.9 ms for 100 entries, 34 ms for 1000 | simplest; too slow for listings |
| One evaluation with N `entry(path)` facts, then a query | 1.3 ms for 100, 12 ms for 1000 | fails with `TooManyFacts` at 1000 under the default limits (1000 facts); needs raised limits |
| **Compile once, filter in code:** query the principal's hidden prefixes once per request, filter with a boundary-aware prefix test (`p === x \|\| p.startsWith(x + "/")`, as `newPathFilter` does) | 0.01 ms for 100, 0.1 ms for 1000 (after a ~0.1 ms query) | the predicate is what `FilteredFilesApi` takes (`PathFilter`) |
| Push the filter into the store (a SQL `WHERE` from row filters, a search index's filter field) | not measured | the only way that keeps pagination and counts right |

**What `webrun-files-composite` gives today:**

- `FilteredFilesApi` hides a path everywhere: `read` and `list` yield nothing, `stats` is
  `undefined`, `exists` false, `remove` and `move` false, `write` and `mkdir` throw. `list`
  filters every entry it yields. Its `PathFilter` may be async and is awaited per entry.
- `GuardedFilesApi` refuses per operation with a synchronous `check(path)`. Its `list` checks
  `list` on the folder and on each **directory** entry, but yields file entries unchecked: a guard
  alone does not hide a file's name. So hidden needs `FilteredFilesApi`, read-only needs
  `GuardedFilesApi`, in that order: filter outside, guard inside **(inference from the code)**.
- Both are built per wrapper instance with fixed rules. **(inference)** Per request, the runtime
  would build them from the compiled predicate for the request's principal (cheap: two objects),
  or build one per (principal, rules version) and cache it.

**Derived views** (the Markdown preview of a file, an html adapter, a search index): they read
through `FileContent`, which reads through the wrapped `FilesApi`, so a hidden file yields nothing
and a view over it has nothing to render (#722 point 4). An instance that stores derived data must
filter its results: one batched `access/check(principal, uris)` to the runtime (#722 point 5), which
is one compiled-predicate pass, not N authorizations.

**Search with pagination** **(inference)**: filtering after the search breaks page sizes and counts.
Options are over-fetching until a page is full (simple, unbounded worst case), or putting the
visible prefixes into the index query (exact, needs the index to support prefix filters). Zanzibar's
answer at scale is a dedicated lookup API over the relation graph
([§9](#9-how-comparable-systems-do-it)).

## 7. Cost, caching and limits

**Per request today** (measured, one Node 22 process, warm):

| Step | Time |
|---|---|
| `verify` (sync, pure-JS Ed25519, one block) | 1.29 ms |
| `verifyAsync` (WebCrypto Ed25519) | 0.32 ms |
| `evaluate("allow if true")` + one query (each of `verifyToken`'s two reads) | 0.03 ms |
| `authorize` with the request's facts and `POLICY` | 0.07 ms (session or agent token) |
| `authorize` with 10 / 100 / 400 path rules | 0.12 / 0.44 / 2.1 ms |

A request costs the edge one `verify` and two evaluations, then the runtime one `verify`, two more
evaluations and one `authorize`: about 2.7 ms, of which 2.6 ms is the two synchronous verifications.

**(inference)** What would cut it:

- `verifyAsync` at both places (the library's own advice: about eight times faster, README
  "Faster verification").
- **Verify once per connection**, as #722 decided ("verified once, when a client attaches"), and
  keep the `VerifiedBiscuit` (or the extracted facts) for the connection; HTTP calls without a
  connection still verify each time, or cache by the token's revocation id for its lifetime.
- **Read `user` and `expires` in the same evaluation as the authorization**, not in two extra ones.
- **Compile the path rules once** per (principal, overlay version), not per call.
- The library parses the authorizer source on every call (`parseAuthorizer` in `evaluate`); a
  reusable, pre-parsed authorizer would be a library change (webrun-capabilities).

**Limits.** `webrun-biscuit` defaults to 1000 facts, 100 iterations and 1 s
(`DEFAULT_LIMITS`, `src/datalog.ts`). Its README notes that the reference's default time is 1 ms,
too tight for a cold JavaScript engine, and that "a caller exposed to untrusted tokens should lower
it deliberately". The reference (biscuit-rust 7.0.0) defaults to 1000 facts, 100 iterations, 1 ms
and 1000 steps, and the specification recommends deserialization limits on token size and blocks
([§9](#9-how-comparable-systems-do-it)); `webrun-biscuit` has neither steps nor deserialization
limits. **(inference)** For the platform: the request's own facts are small and trusted,
the token's blocks are untrusted; a per-request limit around 10 ms keeps a hostile token from
costing more than a request, and batched listings need a fact limit sized to the batch (or the
compiled approach, which needs none).

**Revocation.** Each block has a revocation id; revoking an authority block's id revokes every token
attenuated from it (README "Revocation"). The prototype stores revoked ids per runtime
(`config.revoked`) and checks them in the runtime only. **(inference)** With tokens scoped to one app
runtime (#722) that is enough for grants, but a stolen session token would be revoked per runtime,
and the edge cannot refuse it early; a short lifetime (the prototype's hour) bounds both.

## 8. Biscuit features that matter here

From the specification and the library ([§9](#9-how-comparable-systems-do-it) for the URLs):

- **Blocks and trust.** The authority block is signed by the root key; each later block only adds.
  By default a rule, check or policy sees the facts of the authority block, the authorizer and its
  own block, never another attenuation block's, so an attenuation block cannot grant
  (`webrun-biscuit` README, "Querying the evaluated world"; prototype NOTES §21). Scopes
  (`trusting authority`, `trusting previous`, `trusting <public key>`) widen this explicitly;
  they need Datalog v3.1+, third-party blocks v3.2+ (`src/version.ts`).
- **Checks vs policies.** Every check of every block must pass; then the first policy (in the
  authorizer's order) that matches decides allow or deny. `check all` (v3.1+) needs every match to
  hold; `reject if` (v3.3+) fails when it matches (`src/version.ts`).
- **Third-party blocks.** A third party signs a block for a token it never holds
  (`thirdPartyRequest` → `thirdPartyBlock` → `appendThirdParty`); a sealed token refuses them
  (README).
- **Sealing.** A sealed token can be verified but no longer attenuated (README).
- **Extern functions.** `webrun-biscuit` accepts `externs` (`.extern::name(...)`) in the
  authorizer (`AuthorizeOptions`): a hook for checks Datalog cannot express **(inference: e.g. a
  glob match, or `access/check` itself)**.

## 9. How comparable systems do it

Only GitHub was reachable from this session, so the websites' own source repositories stand in for
the sites (pinned below); the papers themselves are listed in [§12](#12-sources-not-reached).
`SPEC` is <https://github.com/eclipse-biscuit/biscuit/blob/main/SPECIFICATIONS.md> (last changed
`b6436d1`, 2026-12-08); `WEB` is <https://github.com/eclipse-biscuit/website/blob/main> (`c1d124f`,
the source of biscuitsec.org and doc.biscuitsec.org).

### Biscuit itself

- **Semantics.** Datalog without negation, evaluated to a fixpoint (SPEC#semantics). "If any of the
  checks fails, the entire verification fails"; `allow if` / `deny if` "can only be defined in the
  authorizer", are "tested one by one, after all of the checks have succeeded. If one of them
  succeeds, we stop there", and with none matching verification fails (SPEC#allowdeny-policies,
  SPEC#authorizing). So deny-overrides is a matter of placing `deny if` first; default deny is built
  in.
- **Scopes.** "by default, a block's rules and checks can only apply on facts created in the
  authority, in the current block or in the authorizer. Rules, checks and policies defined in the
  authorizer can only apply on facts created in the authority or in the authorizer"; the worked
  example shows a `right("file2", "read")` added in an attenuation block failing the authorizer's
  check (SPEC#scopes). A derived fact's origin is the union of its inputs', and only facts whose
  origin is a subset of the trusted origins match (SPEC#scope-annotations). `trusting previous` is
  ignored in the authorizer; `trusting ed25519/<key>` selects blocks with an external signature by
  that key.
- **Third-party blocks.** Signed by a party that never holds the token; the request carries the
  previous signature "to make sure that a third-party block can only be used for a specific biscuit
  token"; Datalog v3.2+ (SPEC#appending-a-third-party-block). The motivating example is a group
  service vouching `member("pink-floyd-fans")` so that "the verifying party does not need to contact
  the group service at all" (WEB/content/blog/third-party-blocks-why-how-when-who.md). v3.2 and v3.3
  each broke third-party compatibility to fix a security issue (WEB/content/blog/biscuit-3-3.md).
- **Revocation.** A block's revocation id is its serialized signature, plus the other form of ECDSA
  signatures since 2026-12-08 (SPEC#revocation-identifiers); "The biscuit spec _does not mandate_ how
  to publish revocation ids" (WEB/content/docs/guides/revocation.md).
- **Limits.** biscuit-rust 7.0.0's `RunLimits::default()` is `max_facts` 1000, `max_iterations` 100,
  `max_time` 1 ms and, new in 7.0.0, `max_steps` 1000
  (<https://github.com/eclipse-biscuit/biscuit-rust/blob/main/biscuit-auth/src/datalog/mod.rs>). The
  spec now defines a deterministic **step limit** whose counter "is shared by everything the
  authorizer evaluates over its lifetime … It is not reset between calls" (SPEC#step-limit), and
  encourages deserialization limits on token size, block count and per-block contents
  (SPEC#deserialization-limits). `webrun-biscuit` 0.3.1 has no step limit and no deserialization
  limits **(inference from `RunLimits` in `src/datalog.ts`)**.
- **Reuse.** biscuit-rust's advice: load an authorizer once, then "each time a token must be checked,
  clone the authorizer and load the token" (doc comment on `Authorizer::new`,
  `biscuit-auth/src/token/authorizer.rs`). Snapshots store an authorizer's state for audit,
  debugging and resuming elsewhere (WEB/content/blog/snapshots.md). The official performance recipe:
  the whole process "usually clocks in at around one millisecond", "signature verification is where
  most of the time is spent", and regular expressions are "the worst offender"
  (WEB/docs/src/recipes/authorization-performance.md). The measurements of [§7](#7-cost-caching-and-limits)
  agree on verification.
- **Patterns.** RBAC loads `role` and `user_roles` from the database and derives `right(…)`; "We
  actually need to use both: a SQL query to load only the data we need … And we load them in
  Datalog because we can encode more complex rules" (WEB/docs/src/recipes/role-based-access-control.md).
  Path prefixes use `starts_with` (WEB/docs/src/reference/datalog.md). Service-to-service delegation
  attenuates the token at each hop, so that "a service should not be able to query more trusted
  services" (WEB/content/docs/guides/microservices.md); per-request attenuation narrows a long-lived
  token to one operation and resource before each request
  (WEB/docs/src/recipes/per-request-attenuation.md).
- **No list filtering.** The docs have no pattern for filtering lists or generating SQL, and the
  spec has no partial evaluation **(inference from their absence in SPEC and WEB)**. The closest is
  "could be filtered by limiting it to facts related to the current ressource"
  (WEB/docs/src/getting-started/authorization-policies.md). That gap is what [§6](#6-listings-search-and-derived-data)
  fills by hand.

### Zanzibar-style relations (SpiceDB, OpenFGA)

Relations are stored as tuples and evaluated by a central service; Biscuit carries rights in the
token and evaluates locally. What the relation systems add:

- **Consistency.** The "new enemy" problem: "ACL checks must respect the order in which users modify
  ACLs and object contents" (the paper's §2.2 as quoted in
  <https://github.com/authzed/docs/blob/main/app/spicedb/concepts/zanzibar/page.mdx>); SpiceDB's
  ZedTokens are "its version of Zookies"
  (<https://github.com/authzed/docs/blob/main/app/spicedb/concepts/consistency/page.mdx>).
  **(inference)** The platform meets the same problem when a path rule changes while a request runs
  or a compiled predicate is cached: a cache keyed by the overlay's version is the local equivalent.
- **Lists.** OpenFGA implements Zanzibar's Write, Read, Check, Expand and Watch, plus "ListObjects
  and ListUsers — reverse queries that aren't in the Zanzibar paper"
  (<https://github.com/openfga/openfga.dev/blob/main/docs-site/learn/zanzibar.mdx>). SpiceDB advises
  `LookupResources` and a SQL `WHERE id = ANY(...)` when a user reaches few resources ("less than
  10,000"), and otherwise paging the database with `CheckBulkPermissions` at one revision
  (<https://github.com/authzed/docs/blob/main/app/spicedb/modeling/protecting-a-list-endpoint/page.mdx>).
  OpenFGA lists search-then-check, a local index fed by `/changes`, and list-then-search, with
  ListObjects limited to 3 s and 1000 results by default
  (<https://github.com/openfga/openfga.dev/blob/main/docs-site/interacting/search-with-permissions.mdx>).

### Cedar

- **Model.** A request is principal, action, resource and context; "If any `forbid` policy evaluates
  to `true`, then the final result is `Deny`. Else, if any `permit` policy evaluates to `true` …
  `Allow`. Otherwise … `Deny`": default deny, forbid overrides permit, skip on error
  (<https://github.com/cedar-policy/cedar-docs/blob/main/docs/collections/_auth/authorization.md>).
  Hierarchies (folders in folders) use the transitive, reflexive `in`
  (`docs/collections/_policies/syntax-operators.md#operator-in`).
- **Lists.** RFC 0095 (type-aware partial evaluation, "Accepted: TBD") answers "List all resources
  that a given principal can access" with residual policies such as `when { resource.owner ==
  User::"Alice" }`, and "we can retrive the relevant resources by translating the residuals to a SQL
  query" (<https://github.com/cedar-policy/rfcs/blob/main/text/0095-type-aware-partial-evaluation.md>).
  Partial evaluation is an experimental feature of the `cedar-policy` crate.
- **Analysis.** A symbolic compiler (`cedar-policy-symcc`) checks properties of policy sets, and a
  Lean model proves the validator correct
  (<https://github.com/cedar-policy/cedar/blob/main/README.md>,
  `cedar-docs/docs/collections/_other/security.md`). **(inference)** Biscuit has nothing comparable;
  for the platform, the small closed set of rules (`POLICY`, path rules) is what keeps them
  reviewable.

### OPA / Rego

- "Rego was inspired by Datalog" (<https://github.com/open-policy-agent/opa/blob/main/docs/docs/policy-language.md>).
- **Filtering by partial evaluation:** unknowns declared in the policy's metadata (`compile:
  unknowns: [input.employees]`), and the Compile API returns the remaining conditions as SQL, UCAST
  or Lucene filters (`docs/docs/filtering/index.md`). "The result of partial evaluation is _a new
  policy_", and it "can be cached for subsequent evaluation runs"
  (`docs/blog/2018-02-05-partial-evaluation-162750eaf422.md`); "Write Policy in OPA. Enforce Policy in
  SQL." motivates it: per-request decisions work "when all of the context required for the decision
  is carried in the request" (`docs/blog/2018-08-17-write-policy-in-opa-enforce-policy-in-sql-d9d24db93bf4.md`).
- **(inference)** The "compile once, filter in code" approach of [§6](#6-listings-search-and-derived-data)
  is a hand-written partial evaluation: the principal is known, the path is the unknown, and the
  residual is a set of prefixes.

### Object capabilities: the confused deputy and Macaroons

The Biscuit spec cites Macaroons (Birgisson et al., "Macaroons: Cookies with Contextual Caveats for
Decentralized Authorization in the Cloud", NDSS 2014, <https://ai.google/research/pubs/pub41892>)
and says "As with Macaroons, an operation must comply with all checks in order to be allowed"
(SPEC#semantics); its blog calls third-party blocks "third-party caveats… on steroids"
(WEB/content/blog/third-party-blocks-why-how-when-who.md). The confused deputy (Hardy, "The Confused
Deputy (or why capabilities might have been invented)", ACM SIGOPS Operating Systems Review 22(4),
1988) is a program that holds authority for one purpose and is made to use it for another; the
capability answer is that the request carries the authority it is exercised under. Neither paper was
reached here ([§12](#12-sources-not-reached)): the definitions in this note are the commonly cited
ones, not checked against the text.

### What follows for the platform **(inference)**

| Concern | Biscuit alone | What the others add | For the platform |
|---|---|---|---|
| A single decision | local, from the token and the authorizer's facts | central service (Zanzibar), local engine (Cedar, OPA) | Biscuit in the runtime, as today |
| Delegation | attenuation, third-party blocks | Macaroons' caveats; none in Cedar or OPA | agents, peers, fragments across isolates |
| Lists | nothing built in | lookup APIs (Zanzibar), partial evaluation to SQL (Cedar, OPA) | compiled prefixes; push into SQL where rows are filtered |
| Precedence | first matching policy | forbid overrides permit (Cedar) | `deny if hidden` first |
| Consistency | none: the facts are what the authorizer is given | zookies | key compiled rules by overlay version |

## 10. Options for #740

#740 builds what #722 decided: principals, the access list, the envelope, path rules in the storage
layer, `access/check`, agents, consent. The options differ in how far Datalog reaches past the
runtime's entry. They are not exclusive: B extends A, C extends B.

**Option A: decide at the boundaries, compile for the storage layer.**
- The runtime's entry keeps today's authorizer, with roles instead of levels
  (`role(principal, "owner"|"editor"|"viewer")` from the access list, a team as a principal) and the
  path rules as facts.
- Per request, the runtime queries the principal's hidden and read-only prefixes once and builds
  `FilteredFilesApi` (hidden) over `GuardedFilesApi` (read-only) from them, for the storages that
  request reaches. `access/check(principal, uris)` runs the same compiled predicate.
- The envelope `{ principal, appRuntime, role }` goes on every instance call; instances filter what
  they hold with `access/check`.
- Fragments are not checked against each other (one realm, one trust class).
- Pros: the smallest change; matches #722 point by point; the hot path is a JavaScript predicate
  (0.1 ms per 1000 entries, measured). Cons: a manifest's declared needs mean nothing; nested
  commands and effects outside the runtime (the profile: statewalker/statewalker-platform#185) need
  their own rules.

**Option B: A, plus the fragment as a second subject.**
- The acting fragment's id travels with each adapter, secret, fetch and instance call (the
  registry knows which contribution runs).
- Its declared needs (manifest) and the runtime's consent (overlay) become facts, and the decision
  is the intersection of the principal's rights and the fragment's ([§4](#4-how-a-fragments-own-rights-are-expressed)).
- Inside one realm it is bookkeeping (it catches mistakes, it makes consent screens truthful); the
  same rules become the boundary when a fragment runs isolated.
- Pros: one model for trusted and isolated fragments **(inference: ADR code-kinds-and-trust asks
  that "agent sessions and sandboxes share one security system"; B extends that model to installed
  fragments, which the ADR itself keeps in one trust class without per-call checks)**. Cons: every provider and binding needs the caller's id; rules to write and
  test for each resource kind.

**Option C: B, with the caller carried in the token across isolates.**
- A call that leaves the runtime's isolate (a fragment Worker placed apart, #742; a sandbox; a peer)
  carries the user's token, attenuated by the runtime (`check if fragment(…)`, `check if
  resource(…)`), or with a third-party block signed by the runtime's key naming the caller.
- The callee verifies and authorizes itself instead of trusting the route.
- Pros: no trust in the routing; a capability can be handed on (one file to an agent). Cons: a
  verification per call (0.3 ms with `verifyAsync`, 1.3 ms sync, measured); the runtime needs its
  own key pair; tokens grow (362 B session, 763 B with a third-party block, measured).

**Choices each option still needs** (each a question for the human or the spec):

1. Verify once per connection and keep the result, or verify per call? (#722 says once at attach;
   HTTP and MCP calls have no connection.)
2. Does the edge check revocation (it would need the revoked ids of every runtime, or tokens
   revoked by session id in the profile, as platform-functional-description §12.2 sketched)?
3. Is a nested `runtime.run` authorized again with the caller's level, or does the outer command's
   level cover it?
4. Which operations reach outside the app runtime (profile settings, the vault, the user's mounts,
   other runtimes), and are they owner-only?
5. The run limits for authorizers that see untrusted blocks (the library default is 1 s).
6. Where path rules for a team owner come from when the team's membership is not copied into the
   runtime (#722 point 2).

## 11. Options for #704

#704 asks where identity comes from, what rights look like at workspace, project and resource
level, who enforces them, and how hidden files stay hidden in listings, search, indexes and
derived views. #722 answered the enforcement question (the storage layer). What is left is how the
porcelain (Workspace / Project / Resource and their adapters) learns the principal of the call it
serves. In the prototype, handles and adapters are shared by every connection of a runtime, and a
command gets no principal (`entry` authorizes, then calls `run` with the arguments only).

**Option 1: a principal-bound view of the workspace.**
`workspace.as(principal)` (or a `CommandScope` that carries one) returns handles whose files are
reached through the principal's wrapped `FilesApi`; adapters resolved from those handles read
through it. Shared handles stay for the runtime's own work.
Pros: explicit, portable, testable. Cons: adapters that memoize per resource (`files/content`
memoizes text, NOTES "Open") need the cache keyed by principal or the filter applied after the
cache.

**Option 2: an ambient call context.**
The runtime sets the principal in an async context for the duration of a call; the storage layer
reads it. Pros: no API change for adapters. Cons: needs an async-context primitive on every
runtime, which [ADR runtime-portability](../adr/2026-12-03-runtime-portability.md) allows only if
every supported runtime offers it, or through a port with one adapter per runtime **(inference: not checked in
[runtime-capabilities](runtime-capabilities.md), which does not list it)**; a context lost across an
`await` boundary fails open unless the storage layer refuses calls without one.

**Option 3: rights as an adapter, enforcement below.**
The porcelain only exposes `resource.get(Access)` (`can("write")`, `hidden`) so views and menus show
the right actions; enforcement stays in the storage layer, fed by Option 1 or 2.
Pros: the UI stops offering refused actions. Cons: not a boundary by itself; a second place that
must agree with the first.

**Where rights sit** (common to all three): the access list and the overlay's path rules at
workspace (app runtime) level; `.project/access.json` at project level; resources inherit by path
prefix. A resource-level rule is a path rule on that one path **(inference: no separate per-resource
store is needed, since the path is the resource's identity in the files model)**.

## 12. Sources not reached

Every host outside GitHub was refused by this session's network policy (HTTP 403 from the proxy).
The GitHub sources of the official docs were used instead, at these commits:
eclipse-biscuit/biscuit `b0f8521`, biscuit-rust `fd2dfa6` (tag `biscuit-auth-7.0.0`), website
`c1d124f`; open-policy-agent/opa `2a9196d`; cedar-policy/cedar-docs `a3682b6`, rfcs `7fe9dd4`;
authzed/docs `afbfaae`; openfga/openfga.dev `acf6083`.

Not reached:

- **biscuitsec.org, doc.biscuitsec.org**: replaced by their source repository (eclipse-biscuit/website).
- **The Zanzibar paper** (Pang et al., USENIX ATC 2019,
  <https://www.usenix.org/conference/atc19/presentation/pang>): its tuple and userset-rewrite
  definitions are not cited here; only the §2.2 quote as reproduced by the SpiceDB docs.
- **The Cedar paper** (OOPSLA 2024, <https://arxiv.org/abs/2403.04651>): replaced by the Cedar docs
  and RFCs.
- **openpolicyagent.org, docs.cedarpolicy.com, authzed.com, openfga.dev**: replaced by their docs
  repositories.
- **Hardy 1988 (the confused deputy) and the Macaroons paper (NDSS 2014)**: not reached, and no
  GitHub copy found.

## Appendix A: the benchmark

`@statewalker/webrun-biscuit` 0.3.1 from npm, Node 22.23, one process, timed after a warm-up; each
number is the mean of 5 to 2000 runs. It is a scratch script, not committed to any repository. What
it ran:

- **One request as the prototype runs it**: `verify` and `verifyAsync` of a session token; the
  `evaluate("allow if true;").query("u($u) <- user($u)")` that `verifyToken` runs twice;
  `authorize` with the request's facts and `POLICY` (copied from `src/auth/auth.ts`), for the
  session token and for an agent token (two blocks).
- **Path rules**: `authorize` with 10, 100 and 400 `path_rule(user, prefix, mode)` facts, a
  `hidden($p) <- … $p.starts_with($x)` rule and `deny if hidden($p);` before the `allow`.
- **A listing of 100 and 1000 paths** with two hidden folders: one `authorize` per entry; one
  `evaluate` with every entry as a fact and a `query` for the hidden ones (with `maxFacts` raised
  to 4N+100, then again with the default limits: 100 entries pass, 1000 fail with
  `TooManyFacts`); and the compiled form, one query for the hidden prefixes, then
  `paths.filter(p => !prefixes.some(x => p.startsWith(x)))`. The benchmark's prefixes end with `/`
  (`/notes/d3/`), so the plain prefix test is exact there; with rule prefixes stored without a
  trailing slash, use the boundary-aware test of [§3](#3-the-facts-each-kind-of-resource-needs)
  (`newPathFilter` in `webrun-files-composite` already is).
- **A caller in a third-party block**: `thirdPartyRequest` on Alice's token, `thirdPartyBlock`
  signed by a separate "runtime" key with `caller_fragment("org.example.markdown"); check if
  operation("read-content");`, `appendThirdParty`; then four authorizations (read allowed, write
  refused, the fact unseen without `trusting`, a forged fact in a plain block ignored) and the
  timing of verify plus authorize.

The core of the third case, as run:

```js
const req = Biscuit.fromBase64(session).thirdPartyRequest();
const resp = thirdPartyBlock(req, runtimeKey.secretKey,
  'caller_fragment("org.example.markdown"); check if operation("read-content");');
const token = Biscuit.fromBase64(session).appendThirdParty(resp);
const pk = `ed25519/${hex(runtimeKey.publicKey)}`;
token.verify(root.publicKey).authorize(
  `time(${nowIso}); operation("read-content");
   allow if caller_fragment($f) trusting authority, ${pk};`);   // { kind: "ok" }
```

The probe for statewalker/statewalker-platform#185 was a Vitest test in `apps/platform-model`
(in-process host, `localHost(catalog, { debug: true })`), run once on Node 24 and removed; its code
is in that issue.
