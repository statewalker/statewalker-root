# Cluster rebalancing and failover: moving fragment instances and restoring them with their state

Research for `statewalker/statewalker-root#978` (spec #977), measured on 2026-12-20. It continues
[fragment-do-limits](fragment-do-limits.md), "A cluster over one RustFS bucket". The prototype is
`experiments/fragment-do/failover/` in statewalker/statewalker-platform#504 (draft, not for merging). Every number below is a run in its `results/` folder:
`failover-all.txt`, `failover-fencing.txt`, `weblocks.txt` and `cluster-cellb-ttl*.txt`. Statements
marked **(inference)** are this note's own reasoning, not a measurement.

## Question

A FragmentDO instance's state is already in the cluster's bucket. A clean stop hands it over, and
commits are acknowledged only while the node's lease holds. Four things are missing:

1. moving instances on purpose when nodes join or leave;
2. failing over faster than the 20 s node lease;
3. telling the app runtime's adapters that an owner is gone;
4. proving that an instance comes back whole: its facet's SQLite, its alarm and its keyed-instance
   registry, with no acknowledged write lost and no write acknowledged after fencing.

What can each host do: workerd, CellB on Node, CellB in the browser, and a mixed cluster?

## Answer in short

- **Placement**: weighted rendezvous hashing of the object's name over the serving nodes. When a
  node joins, only the objects it now wins move: 24 of 120 in the run, about a quarter. When a node
  leaves, only its own objects move: 32, exactly what it led. Every object was on its target
  **1.3 s after a node joined** and **2.3 s after a SIGTERM**. Adapters saw **0 errors**. The p99
  latency went from 123 ms to 454 ms during the join and 342 ms during the leave.
- **Draining**: an owner that is no longer an object's target finishes the calls in flight and
  releases the object (CellB's clean-stop release, unchanged). It then wakes the object on its
  target and sends the target the calls that waited. Nothing was lost or applied twice
  (1,051 acknowledged writes checked).
- **Fast failover without weakening fencing**: survivors hold a stream to every peer. When the
  peer's kernel closes it, its process is gone, and a survivor **fences the dead node's record**:
  one conditional write that expires it. The dead node's objects can then be claimed at once.
  After a SIGKILL, every object answered again on a survivor after **0.53 s** (the first after
  0.29 s), against **16.1 s** with the 20 s lease and **4.4 s** with a 5 s lease. Real CellB nodes
  take 17.9 s at 20 s and 6.6 s at 5 s; #974 measured 21–39 s. Adapters saw **0 errors** under the
  fast policy, against 331 `owner is currently unreachable` with the 20 s lease.
- **Fencing stays exact.** Nodes were SIGKILLed during writes, and SIGSTOPped with calls in flight
  and resumed 4 s later (zombies). Over 3 rounds of each (`failover-all.txt`), **2,554
  acknowledged writes were checked: 0 lost, 0 applied twice**. Over 8 rounds of each
  (`failover-fencing.txt`), **5,821 were checked: 0 lost, 0 applied twice**. Of the zombies' calls
  after they resumed, 86 were refused and 8 acknowledged. Those 8 were for objects nobody had
  claimed yet, and all are in the final state.
- **Notifications**: in a browser, a Web Lock held by the host is granted to a waiting tab
  **5–10 ms** after the host tab closes or navigates away, and **1–4 ms** after a host worker is
  terminated. One tab held 1,000 object locks, all granted within 51 ms. Web Locks are same-origin
  only, and Node 22 has no `navigator.locks`. Across processes and machines, the equivalent is a
  held connection, whose close is the release. The runtime learned of a SIGKILL **17–27 ms**
  after it, from its own stream to the node.
- **Links**: the app runtime keeps a registry of the adapters' proxies per instance, through
  `WeakRef`. A `FinalizationRegistry` only cleans that registry. `moved` and `down` events
  invalidate the links concerned. A failed call re-resolves and is retried once if it is safe: a
  read, or a write with a call id stored with its effect. With the fast policy, no adapter saw an
  error.
- **State on re-load**: every instance came back with its facet database, its registry and its
  alarm. Alarms that came due while no node owned their objects ran on survivors with no call:
  **0.08–0.9 s late** after a kill, and **0–0.4 s** late across a drain.

## Setup

- **The prototype:** each node is its own Node process, so SIGKILL and SIGSTOP are real. It uses
  CellB's `workerdBucket` (cellb.dev `packages/cellb/src/bucket/workerd-cells.ts`, CellB 0.29.0 as
  vendored by the platform) over RustFS 1.0.3. Leases, claims, log batches, the
  acknowledgement rule, release and workerd's alarm index are therefore CellB's own code, in
  workerd's bucket format. An instance has two databases:
  - its root (the supervisor's keyed-instance registry and alarm);
  - its facet's (`a/db` lane: the fragment's tables).

  Both are real SQLite (sqlite-wasm images). The prototype adds placement, draining, detection,
  events and the link layer (`node.mjs`, `placement.mjs`, `links.mjs`). It changes no core package
  and no CellB code. The fragment's code does not run in a facet here: the #974 cluster already
  runs that (`cluster.mjs`). This prototype holds the state shape and the protocol.
- **Load:** 6 or 8 writer loops through the link layer. Two calls in three append a unique value
  with a call id; one reads. Every acknowledged value is recorded, and every instance is read at
  the end.
- **Machine:** the 4-core container of `fragment-do-limits`. Nodes and RustFS share it, so latency
  percentiles include contention.
- **Baseline on real nodes:** `cluster.mjs cellb --lease-ttl MS` (CellB's `cellb serve
  --lease-ttl`), 3 CellB nodes and 60 keyed pairs. Its runner polls every 2 s, so its recovery
  times are rounded up to that step.
- **Sources read:** workerd's `src/workerd/server/cluster/` (HEAD of `main`, 2026-12-20);
  cellb.dev `workerd-cells.ts`, `project/browser-tabs.ts`, `core/object-host.ts`,
  `workerd-peer/rpc.ts`.

## 1. Placement and rebalancing

**Today, on every host, the first claimant wins.** workerd claims leader.json with the next epoch
(`leadership.rs:169-171, 268-288`), and CellB does the same (`workerd-cells.ts` `tryAcquire`). An
object stays where its first call entered. workerd moves objects only while a node shuts down:
`start_draining` (`cluster.rs:603-607`) is reached from SIGTERM or `shutdownDelayMs`, and a
draining node hands each object to `handoff::successor`. That is a rendezvous pick over the
non-draining peers (`leadership.rs:293-333`, `logic/handoff.rs:144-160`: FNV-1a plus a SplitMix64
finalizer). Alarm adoption uses another rendezvous, SHA-256 based (`alarms.rs:458-468`). CellB's
browser tabs place shards by `sorted[shard % tabs.length]` (`browser-tabs.ts:55-59`). When a tab
joins, that moves most shards, not a fair share.

**Proposed:**
- **The target of an object is a rendezvous pick over the serving nodes**: live record, not
  draining. Its score is `-weight / ln(u)`, where `u` is a uniform from SHA-256 of
  `name \0 node`. `weight` is the node's capacity: the per-host budgets of the ADR's point 9.
- **Every node computes it from the node records.** The weight goes into the record beside
  `draining`.
- **A call is routed to the target.** If another node still leads the object, the call goes to
  that owner, which serves it until it hands it over.
- **An owner whose objects' targets changed drains them:** in-flight calls finish, the object is
  released (workerd's `release_actor`, CellB's lease `release`), and it is woken on its target.
  The calls that waited are then sent to the target.
- **Each node also sweeps its own objects every listing:** an object opened by a call that raced
  a membership change moves too. Without this sweep, 2 of 120 objects stayed off target
  indefinitely in the first run.

| 120 instances, 3 → 4 → 3 nodes, 8 writers | join (n3 starts) | leave (n1 SIGTERM) |
|---|---|---|
| every object on its target after | **1.29 s** | **2.32 s** (n1 exited after 1.19 s) |
| objects moved | 24 (a fair quarter would be 30) | 32 (exactly n1's) |
| errors seen by adapters | 0 | 0 |
| call latency p50 / p99 (steady: 39 / 123 ms) | 71 / 454 ms | 46 / 342 ms |

A caller whose object moves waits for the release and the claim on the target. That is the p99
above: a few hundred milliseconds, with no error. The adapters were told 54 times (`moved`), and
the link layer retried 6 calls that raced a move.

**(inference)** Rendezvous rather than a ring: there is no state to agree on beyond the node
records every node already lists, weights are a multiplier, and the minimal movement is exact.
On a mixed cluster, workerd and CellB must compute the same pick bit for bit, so the hash must
be specified. workerd itself uses two different ones (handoff and alarms). **Use the alarms'
SHA-256 form for both.**

**Placing one runtime's fragments.** `fragment-do-limits` found every fragment of one runtime on
the runtime's node, because the runtime's adapters call them first. Placement by name spreads them
like any other object. **(inference)** That is what would let one runtime of more fragments than
one CellB node holds use a cluster.

## 2. Fast failure detection, with fencing kept exact

| signal | how soon | evidence of death? | cost | hosts |
|---|---|---|---|---|
| node lease (20 s) | 16–21 s (expiry, plus the last renewal's age) | yes: an expired lease is authoritative | 1 PUT per node per 6.7 s | all |
| node lease (5 s / 3 s) | 4.4 s (prototype); 6.6 s / 6.1 s (CellB, 2 s polling) | yes | 1 PUT per node per 1.7 s / 1 s, and a GC pause near the TTL fences a healthy node | CellB (`--lease-ttl`); **workerd: compile-time constant** (`logic/lease.rs:78-89`) |
| peer stream closed by the kernel (FIN/RST) | **17–27 ms** | the process is gone (see below) | one held connection per pair, heartbeat every 200 ms | any host with sockets; tabs through the relay |
| peer stream silent | 1 s (heartbeat timeout) | no: paused, partitioned or overloaded | as above | as above |
| bucket event notifications (RustFS) | first event 24 ms, the next nine 3.1–5.1 s later, in one batch | no: a dead node writes nothing, so a lease expiry raises no event | operator configuration | RustFS with a webhook target |

**Fencing by the dead node's record.** In a survivor, a closed stream triggers one conditional
write of the dead node's record (`expires_ms: 0`, `fenced_by`), conditioned on the version it read.
After that write, the leader records the dead node holds no longer name a live holder
(`liveHolder` reads the node record), so any node claims its objects at once. **Why this does not
weaken fencing:**
- A commit is acknowledged only after its batch is in the bucket (upload U) *and* a read of
  leader.json (R) still names the session. This is workerd's rule (`leader.rs:436-440`), and
  CellB's `stillOurs`.
- A claim (C) is a conditional write of leader.json. The new owner lists the old session's log
  only after C.
- If R saw the old session, then R came before C, so U came before C. The new owner's listing
  therefore holds U.
- An upload after C fails R and is never acknowledged.

So no acknowledged write is lost, and no write is acknowledged after the claim, **whether the
claim waited for the lease or not**. Waiting for the lease protects something else: what a
live-but-cut-off owner does without the bucket. It serves stale reads, runs outbound effects and
fires alarms until it learns that it is fenced. A closed stream rules that owner out, because its
process is gone. A silent one does not, so the prototype waits for the lease there, unless
`FENCE_ON_SILENCE=1`.

workerd already fences a node whose record another instance replaced (`keeper.rs:190-192`). A
workerd node fenced this way therefore stops at its next renewal, at most 3 s later. CellB's
`writeLease` treats a replaced record as `LeaseLost` only when that record is live. For a fenced,
expired one, it fences only when its own `validUntil` passes ([cellb.dev#505](https://github.com/statewalker/cellb.dev/issues/505)). Acknowledged
writes stay safe either way, thanks to `stillOurs`.

**The zombie test found a real hazard.** A node resumed after SIGSTOP saw *every* peer silent,
because its own timers had stood still, and with `FENCE_ON_SILENCE` it fenced them all. One run
took a whole cluster down: no write was lost, but nothing could be served. Two rules, both now in
the prototype:
- a node whose own loop stalled (a tick more than 500 ms late) suspects nobody that round;
- a node fences a peer only after reading its own record live and unfenced.

After the fix, eleven zombies (3 + 8 rounds) fenced no peer.

**Caveat (inference):** a FIN also comes from a peer that closes the stream deliberately, or from
a proxy in between. The trigger must be a direct node-to-node connection, and a production
version should confirm the close with one refused reconnect (`ECONNREFUSED`) before fencing. A
wrong guess never costs an acknowledged write. It does cost a move, and something more until the
fenced node notices: it may serve stale reads, and an alarm or outbound effect may run twice.
That window must be bounded. The prototype's node reads its own record at least once a second
and exits when the record is fenced. workerd fences at its next renewal, at most 3 s later. CellB
fences only at `validUntil`, up to about 16 s with a 20 s lease, until cellb.dev#505 makes a
replaced record `LeaseLost` at each renewal.

## 3. Lock-based "host down" notifications

| host | primitive | measured |
|---|---|---|
| browser, same origin | **Web Locks**: the host holds `node:<id>` and `obj:<name>` locks; an adapter's `navigator.locks.request` is granted when the holder goes | closed tab 9 ms; navigated away 5 ms; worker terminated 1–4 ms (100 locks); 1,000 object locks in one tab, all granted 18–51 ms after the tab closed |
| browser, another origin | none | a tab on `localhost` waiting on a lock held on `127.0.0.1` is granted it at once: Web Locks are per origin (storage partition) |
| browser, renderer crash | Web Locks | not measurable in headless Chromium: two same-site tabs of one context share one renderer process, so `Page.crash` killed the waiting tab too. **(inference)** A crash-isolated waiter has to be in another process: a worker of another site, or the ServiceWorker |
| Node, between processes | **no `navigator.locks`** (Node 22.23: `undefined`) | a held connection plays the lock: the kernel closes it when the holder dies, 17–27 ms here |
| between machines | a held connection, plus a heartbeat (a dead machine sends no FIN), plus the lease as the authority | heartbeat 1 s in the prototype |
| a lock service (etcd or Consul sessions) | a session with a TTL | **(inference)** the same as a lease with a push channel; not needed while the bucket lease is the authority |

**Proposed:**
- **The authority is always the bucket**: the node lease, the leader record, and the record
  fencing above.
- **Locks and connections are notification channels only**, never a reason to acknowledge.
- **In a browser**, CellB's tab nodes should hold one Web Lock per node (they already hold a
  presence lock per tab, `browser-tabs.ts:172`). The app runtime's link layer, when it is in the
  same origin, waits on them.
- **Across processes**, each node offers an event stream (`/events` in the prototype), and the
  runtime holds one to every node it uses. Its close means `down`. Its events carry `moved`
  (an object released, with its new target) and `down` (a peer fenced). The runtime learned of a
  SIGKILL from its own stream in 17–27 ms, before any call failed.
- **Per-object locks are cheap in a browser** (1,000 in one tab). Across processes, per-object
  events on the node's stream do the same without one connection per object.

## 4. Proxies registered with weak references

`links.mjs` keeps, per instance, a `Set<WeakRef<LinkState>>`. An adapter holds a `Proxy` whose
closure keeps its state; when the adapter drops the proxy, a `FinalizationRegistry` removes the
dead entry. Finalization only cleans; liveness comes from the events. This is the same use as
CellB's `object-host.ts:943` and `workerd-peer/rpc.ts:274`. On `moved` (for that instance) or
`down` (for that owner), the links lose their cached owner, and the adapter's `onInvalidate` is
called. The next call enters any live node, which routes it to the target, and caches the new
owner.

A call that fails is retried **once**, and only if it is safe: a read, or a write carrying a call
id. The instance records the call id in the same transaction as the effect (an `applied` table in
the facet), so a retry that reaches a node where the first attempt had committed returns the
stored result. Under 11 kills and 11 zombies, **0 writes were applied twice**. A failed call with
no signal yet (it raced the detection) waits up to 2.5 s for one before it re-resolves. Unsafe
calls are never retried; their error reaches the adapter.

| adapter-visible errors after a SIGKILL (6 writers, ~4 s window) | errors | retried |
|---|---|---|
| lease 20 s | 331 (`owner is currently unreachable … its lease runs until it expires`) | 338 |
| lease 5 s | 71 | 77 |
| fast (stream closed → record fenced) | **0** | 3 |

This stays inside the app-runtimes ADR's rule (point 5): the host owns every link, and nothing
outside the host stores a stub. The registry is the host's.

## 5. State on re-load

- **After a drain** (join and leave above), **after a kill** (failover), and **after a zombie**
  (fencing), every instance was read back on its new node. Every acknowledged value was in its
  facet's log, its counter matched, and its registry held its keys. `k5`'s registry was intact
  after two moves.
- **Alarms:**
  - An object arms an alarm. workerd's index entry is written before the commit is
    acknowledged, as workerd does.
  - Its owner was then killed 1.5 s before the alarm was due.
  - Survivors adopt the dead node's index entries once its record is fenced, and route a wake to
    each object when its alarm is due. The object opens on its target, and an overdue alarm runs
    at once.
  - **8/8 alarms ran with no call to their objects, 79–915 ms late.** Across a drain, the new
    owner reschedules the alarm from the root database as it opens: 8/8 ran, 0–438 ms late.
  - workerd runs its alarm rounds every 5 s (`workerd.capnp:436-438`). **(inference)** That is
    its bound once the record is fenced.

| scenario | instances checked | acknowledged writes | lost | applied twice |
|---|---|---|---|---|
| join + leave under load | 120 | 1,051 | 0 | 0 |
| SIGKILL × 3 policies | 60 each | 746 / 414 / 274 | 0 | 0 |
| 3 SIGKILL + 3 zombies (SIGSTOP 4 s, SIGCONT) | 40 | 2,554 (1 of them acknowledged by a zombie after it resumed) | 0 | 0 |
| 8 SIGKILL + 8 zombies | 40 | 5,821 (7 of them acknowledged by zombies after they resumed) | 0 | 0 |

## Per host

| | workerd | CellB on Node | CellB in the browser | mixed |
|---|---|---|---|---|
| placement today | first claimant; rendezvous only for drain successors | first claimant | tabs: `shard % tabs` (most shards move on a join); cluster tabs: first claimant | first claimant |
| move one object | inside a drain only (`hand_off_actor`) | `ObjectHost.close()` releases one object; no API to drain one and route its waiting calls | as Node | needs the same protocol on both |
| lease | 20 s, compile-time constant | `--lease-ttl` | as Node | the slowest decides |
| fast detection | none: "a peer whose lease expired is dead; nothing else is" (`registry.rs:88-89`) | relay and peer sockets exist; a close is not a signal | Web Locks (same origin), relay socket | needs both |
| fenced by a replaced record | at once (`keeper.rs:190-192`) | only at `validUntil` | as Node | |
| notify callers | none | none | Web Locks presence exists for tabs | |
| state on another node | yes | yes | yes (#974) | yes (#974) |

## What it takes

**cellb.dev** (filed):
1. [cellb.dev#503](https://github.com/statewalker/cellb.dev/issues/503): a placement function for claims and routing: weighted rendezvous over the serving nodes, the
   weight in the node record, the same hash as workerd; tabs' `shardOwner` moved to it;
2. [cellb.dev#504](https://github.com/statewalker/cellb.dev/issues/504): a per-object drain: finish in-flight calls, release, wake on the target, route the calls that
   waited; sweep on every membership change;
3. [cellb.dev#505](https://github.com/statewalker/cellb.dev/issues/505): fast failover: a closed peer connection (confirmed by a refused reconnect) fences the dead
   node's record. A node treats its own fenced record as `LeaseLost`, fences others only while its
   own record is live, and suspects nobody after its own loop stalled;
4. [cellb.dev#506](https://github.com/statewalker/cellb.dev/issues/506): a stale route after a clean leave in a mixed cluster (`fragment-do-limits`: 20 of 300 calls
   failed): re-locate on a refused forward instead of failing;
5. [cellb.dev#507](https://github.com/statewalker/cellb.dev/issues/507): owner events for the host's runtime: `moved` (an object released, its new target) and `down`
   (a node fenced or gone), plus a Web Lock per node for tab nodes.

**workerd** (upstream Cloudflare; noted here, not filed: this session was asked to note the workerd work, and filing it on Cloudflare's tracker is the human's call): its lease timing is a compile-time
`Timing::DEFAULT`; it has no per-object hand-off outside shutdown and no placement hook for
claims; it treats no connection drop as a signal. **(inference)** Until those change, a mixed
cluster gets fast failover from the CellB nodes fencing a dead workerd node's record, which
workerd honours. A dead CellB node is fenced the same way by any survivor. A workerd survivor
does not trigger fencing itself.

**The platform** (spec #977): the link layer above, in `core.app-runtime`, with call ids on writes
([#988](https://github.com/statewalker/statewalker-root/issues/988), under #977).

## Proposed amendment to the ADR's point 10

To replace the body of point 10 in
[generic-fragment-do-and-run-time-loaded-code](../adr/2026-12-20-generic-fragment-do-and-run-time-loaded-code.md)
(root PR #986), once the ADR is accepted:

> 10. **Placement, rebalancing and failover** (the human, 2026-12-20; designed and measured in
>     #978, [cluster-rebalancing-and-failover](../research/cluster-rebalancing-and-failover.md)).
>     - **Placement.** An object's target is a weighted rendezvous pick (SHA-256 of
>       `name \0 node`, score `-weight / ln u`) over the serving nodes of the bucket's node
>       records; the weight is the host's capacity from point 9. Calls are routed to the target.
>       A node that leads an object whose target is another node drains it: in-flight calls
>       finish, the object is released as on a clean stop, it is woken on its target, and the
>       calls that waited follow it. Every node sweeps its objects on each membership change.
>     - **Failure detection.** The bucket stays the only authority: a commit is acknowledged only
>       once its batch is in and the leader record names its session. A node whose process is
>       gone (its peer connection closed, confirmed by a refused reconnect) has its node record
>       fenced by a survivor, so its objects are claimed at once, not after its lease. A silent
>       node is fenced only by its lease. A node fences another only while its own record is live
>       and its own loop did not stall. Every node reads its own record at each lease renewal at
>       least, and drops its objects as soon as it finds the record fenced. That bounds how long
>       a wrongly fenced node may serve stale reads or repeat effects to one renewal interval.
>     - **Callers.** Each host gives its app runtimes owner events (`moved`, `down`); in a browser
>       also a Web Lock per node. The runtime's link layer keeps the adapters' links per instance
>       through weak references, invalidates them on those events, re-resolves, and retries a
>       call once only if it is a read or a write with a call id, which the instance stores with
>       its effect.
>     - **State.** An instance's databases (its supervisor's registry and alarm, its facet's
>       tables) and its alarm-index entry move with it; an alarm due while nobody owns the object
>       is fired by the survivor that adopted the entry.
>
>     Measured: every object on its target 1.3 s after a node joined and 2.3 s after a clean
>     leave; after a SIGKILL every object answered again in 0.5 s (16 s with the 20 s lease); no
>     acknowledged write lost and none applied twice under kills and paused-then-resumed nodes.
