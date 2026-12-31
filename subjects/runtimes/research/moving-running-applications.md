# Can a running application move between a browser tab, a server and the cloud, and back?

Research for [#1215](https://github.com/statewalker/statewalker-root/issues/1215), 2026-12-31. The
trials ran on statewalker-platform `a24ff8d` with CellB 0.33.0, and on workerd 2026-12-17. Their
scripts, the changes they need in the platform and their outputs are in
[moving-running-applications/](moving-running-applications). They are throwaway code. Statements
marked **(inference)** were not measured.

The two uses to serve:

1. **Out:** start an application in the browser, move it running to an always-on server, close the
   laptop, and it goes on.
2. **In:** take an application from the server into the browser, work offline, bring it back.

## Answer

**Yes. The data formats already allow it, and a move of the Notes application worked in both
directions.** It went from a tab to a server that was already running and serving another person,
then into a second browser. Notes, files and the search index came along. An export job that had
done 2 of its 6 steps in the tab did the other 4 on the server, and no step ran twice.

What is missing is a safe operation that does this. Today only whole projects or whole
CellB fragments can move. Nothing takes a chosen set of objects out of a running project, or adds
one to it and starts its alarms.

The operation is shared between the two projects:

| CellB: moving objects safely | Platform: moving an application |
|---|---|
| Stop a chosen set of objects while the others keep running | Say which objects make up an application, or a part of it |
| Export them with facets, alarms, names and Workflow instances | Carry the installed fragments' code, or refuse when versions differ |
| Import them into a running host and arm their alarms | Files outside the objects: picked folders, the tab's own folders (OPFS) |
| Ensure one writer: a move number (epoch) and a hand-over record | Sign-in on the new host, the person's profile, open pages, addresses |
| Send calls to objects that now live elsewhere | The commands and screens: Move to, Take offline, Bring back |

**Recommended rule: one place at a time.** An application is active on one host. Taking it offline
checks it out: the server keeps its last copy, closed, and says where the application is. Nothing
has to be merged in the normal case.

## What exists today

| Piece | What it does | What it lacks for this |
|---|---|---|
| One storage format on CellB (Node, browser) and `workerd serve` | The same SQLite file opens on all three | |
| `exportCells()`, `importCells`, `exportCellFiles`, `importCellFiles` (cellb.dev#199) | Move a whole project between browser and Node | The whole project only; import before the runtime starts |
| CellB's fragment hosts, `FragmentHost` on Node and `joinFragmentShards()` in tabs: `exportData(id, { handOver })`, `importData`, `reactivate` (cellb.dev#199, #261) | Move one CellB fragment into a host that is running, block the source, or roll back. The start for step 1 below | A whole fragment, and it must be disabled; alarms after an import were not checked; the platform does not run its fragments this way |
| A shared bucket (`workerdBucket`): Node, tabs and workerd in one cluster | One object moves between live nodes, and nodes call each other's objects, tabs through a relay | A node must reach the bucket to write: offline, its lease ends and its objects stop |
| `exportRuntime`, `importRuntime` in the platform | Make a copy under a new id | Only fragments that define `export` give data: files, scripts, deploy. Notes exports, search indexes, chats and jobs are left out |
| `migrateFrom` ([migrate-from-cloudflare](https://github.com/statewalker/cellb.dev/blob/main/packages/cellb/docs/migrate-from-cloudflare.md)) | Pulls objects from Cloudflare into CellB on first use | From Cloudflare only; Workflows, KV, R2, D1 and full-text tables do not move |

The bucket path was checked again here: `workerd-cluster.spec.ts` and `workerd-bucket.spec.ts` in
cellb.dev passed (3 tests), with two tabs, Node and workerd calling each other's objects.

## Trial 1: the whole application

`move-trial.ts`, with the Notes application. The tab refuses new calls, its objects are read, its runtime closes. Those of
`alice/notes` are chosen by name, and their files and alarm rows are written into the data
directory of a server that is already serving `bob/notes`.

| | CellB server | workerd server |
|---|---|---|
| Files moved for the application | 8 (460 KB) | 8 (460 KB) |
| Reading them in the tab | 20 ms | 27 ms |
| Reading, closing the tab's runtime and handing over | 2.1 s | 2.1 s |
| First call on the server | 126 ms | 91 ms |
| Notes, file, search | all there | all there |
| Job stopped at step 2 of 6 | finished, each step once | finished, each step once |
| Second browser opens on the moved objects | 330 ms | 355 ms |

Most of the 2.1 s is the runtime closing; the cause was not looked into. After the hand-over the tab refused
every call.

**The trial's order is not safe to copy.** It read the objects while the runtime was still open,
and closed it after. That worked because the job was waiting between two steps. A job step or an
alarm that writes between the reading and the closing would be missing from the copy, and could run
again on the target. The real operation has to stop the objects first, then read them.

What the trial showed to be missing:

- **Alarms do not start by themselves.** Rows written into the alarm index of a running host are
  not noticed. The job waited, for 12 to 15 s, until somebody called the application. Use 1 needs
  the import to go through the runtime.
- **Workflow instances have other ids on our workerd host.** The platform's workerd configuration
  names their namespace `miniflare-workflows-<name>`; CellB adds the project's name in front. The
  trial renamed the file and computed the new id. The two should use one name.
- **Nothing says which Workflow instances belong to an application.** The trial took all of them.
  The fragments' job lists have to give their ids.
- **Leaving a live server is not solved.** For the way back the trial stopped the whole server.
- **The profile stayed behind.** The person's settings, vault, own mounts and list of
  applications are in a separate object that all their applications share. Overwriting the target's
  would lose data, so it has to be merged or left.

## Trial 2: a part of the application

`part-trial.ts` moves one fragment's object to a second host and sends calls across, both ways, over
HTTP. The change is small: every call between the runtime and a fragment goes through one place in
the code (`cellEnv`), with plain data only.

| Calls crossing between hosts, per action | Search moved | Files moved |
|---|---|---|
| Write a file | 1 | 16 |
| Read a file | 0 | 8 |
| Add a note | 1 | 19 |
| List the notes | 0 | 16 |
| Search | 4 | 0 |

Everything worked while both hosts were up. With the second host gone, adding notes and reading
files went on without search, and search failed with "Something went wrong". Without Files, almost
nothing worked.

- **Good parts to move:** those that do long work and are called rarely, such as search, agents,
  builds, text recognition and single process runs.
- **Keep the runtime and Files together.** At 50 ms a call, one after another, adding a note would
  take about a second **(inference)**.
- A tab cannot accept connections, so it has to open one to the server and serve calls over it.
  CellB's relay does this for a cluster already.
- Views need a clear state for a part that is away, instead of a general error.

## Trial 3: Cloudflare

On Cloudflare we do not control the storage files.

- **Leaving is possible.** Cloudflare can now
  [export one object's SQLite database](https://developers.cloudflare.com/durable-objects/observability/export-database/),
  through its API or the `cf` command. The page allows two exports at once and 10 starts a minute
  per account, and warns that recent acknowledged writes may be missing from an active object. So
  the object has to be stopped by our own code first. The page does not mention alarms or facets.
- **There is no import.** An object can only be filled from inside, by its own code.
  `load-from-inside.mjs` did this on workerd with the 12 runtime and fragment objects of
  trial 1's server: every table was loaded and its rows counted, in 9 to 98 ms an object, with one
  exception.
- **The exception is the search's index for exact text** (a full-text table with no stored
  content). It cannot be read back or written, so search has to rebuild it after a move.
- **A running Workflow cannot go to Cloudflare** **(inference)**: its state belongs to Cloudflare's
  own engine, and we found no way to load it. Such jobs would finish before the move, or start
  again after it.

Nothing was tried on a real Cloudflare account.

## Proposed design

**A move, step by step.** Each move has an id, and each application a move number that goes up by
one.

1. The target checks that it can take the application: same fragment versions, storages it can
   open, room, permission.
2. The source stops taking calls for the chosen objects, lets those under way finish, and keeps a
   closed copy.
3. The target stores the objects, checks their digests, and keeps them closed.
4. The source records the hand-over. From here it never opens the application by itself.
5. The target opens it with the next move number and arms its alarms. Pages reconnect there.

If the connection breaks before step 4, the source opens again. After step 4 only the target may
open, and the source asks it by the move's id. The old copy stays until the person deletes it.

**Offline and both sides changed.** The server shows "On Mikhail's laptop since 14:02", with Take
back. If the laptop is lost, Take back opens the server's last copy under the next move number. If
the laptop returns later, its number is too old to replace the server's version, so its work is
kept as a second application. The person compares the files with the existing compare and
folder-sync fragments. There is no automatic merge.

**Files outside the application.** A folder picked on the laptop, or one in the tab's own storage,
is not in the objects. The person chooses: copy it into the application, or leave it, in which case
it is available only while a page on that computer is open (the platform does this already).

**Sign-in.** Each host has its own keys. The mover needs an account on the server, and permission
to add applications there. Tokens given out by the old host stop working.

**Offline start.** The applications have no ServiceWorker that keeps their page, so today a page
that is already open works offline, but a reload does not. Use 2 needs the page and its code kept
in the browser. The browser should also be asked not to clear the storage
(`navigator.storage.persist`).

## Order of work

1. **CellB:** export and import of a chosen set of objects on running hosts, in Node and in the
   browser, with alarms, facets, Workflow instances, the move number and the hand-over record.
2. **Platform, whole application between a tab and a CellB server,** both ways: the list of its
   objects, versions, profile, outside folders, sign-in, pages, commands. This gives both uses.
3. **Offline start** of an application's page.
4. **Parts of an application:** calls between hosts, the tab's connection to the server, views when a
   part is away.
5. **Cloudflare:** loading from inside in every fragment object, leaving through our own code or
   Cloudflare's export, search rebuilding its index, a rule for running jobs.

Steps 1 and 2 are the same whether parts come later or not, because the unit in CellB is a set of
objects.

## Alternatives not recommended first

- **One shared bucket for the laptop and the server.** Objects move one by one while both are
  online, and it exists. But the laptop cannot write offline, every commit goes over the network, and the
  browser holds keys to the bucket. It suits several servers in one cluster.
- **Both sides active, changes merged later.** Every fragment would need merge rules for its own
  tables, and jobs and agents would act twice.
- **Extending `exportRuntime`.** Each fragment would need its own export code, and jobs would still be
  lost. It stays useful for copies.
