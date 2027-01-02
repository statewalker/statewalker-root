# Git in a folder of the computer keeps its history in the workspace, and a failure says why

**Status**: accepted, 2027-01-01. The human chose "Keep the history in the workspace" on a decision
card. Built in [statewalker-platform#1156](https://github.com/statewalker/statewalker-platform/pull/1156).

## Context

Chrome (156 in parts, 159 whole) lets no page write in a `.git` of a folder picked from the computer.
Making a repository there failed, and the caller saw only "Something went wrong": an undeclared
throw is `internal`, a generic message, by point 10 of the
[declaration API](2026-12-20-fragment-declaration-api.md).

## Decision

1. **The workspace's database keeps the `.git`s of a picked folder**, by the folder's key in the
   browser, and the storage lays them over the folder's files. Every file operation finds them, so no
   fragment treats such a folder apart. Git on the computer does not see them; a bundle takes the
   history out.
2. **A history is never dropped without a word.** It stays when the folder is unmounted. When a
   browser gives the folder a new key, the histories whose files are in it are offered to an
   administrator, and copied; the old copy stays.
3. **A `.git` made by a program on the computer stays the folder's own**: read, not written.
4. **Point 10 is amended.** The generic message names the command and a reference to the log. Who
   administers the runtime also gets the reason, without paths and keys, in the direct reply and in
   their own list in Problems. Agents, other members, visitors and shared views never do.
5. **A storage says its refusals in words for the person** (`StorageError`), and every command may
   answer with them (`storage-refused`).

## Considered

- **Laying the `.git`s over the files in the git fragment alone.** Built first: a rename, the trash and
  the path rules did not know of them, and lost or opened the history.
- **The repository under another name in the folder.** Chrome allows it, but git on the computer would
  not find it without settings of its own.

## Consequences

- A folder renamed or deleted outside the app loses its history from view.
- Each workspace has a history of its own for the same folder.
