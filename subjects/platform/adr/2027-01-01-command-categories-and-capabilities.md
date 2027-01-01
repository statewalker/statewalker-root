# One vocabulary for the categories and tags of commands

**Status**: accepted, 2027-01-01. Asked by the human: "add categories and tags to all commands. And
review coherency of these categories and tags across all commands"
([statewalker-platform#1097](https://github.com/statewalker/statewalker-platform/issues/1097)).
Narrows point 3 of [tokens-for-external-agents](2026-12-19-tokens-for-external-agents.md). Completes
[perspectives-made-of-places](2027-01-01-perspectives-made-of-places.md).

## Context

Of 455 commands 198 had tags and 215 a category. The words grew with each fragment: 28 categories,
most of them one fragment's name, and about 60 tags. `git.inspect` held commands that write. Agents
search by these words, places and menus now select by them, and the tokens of outside agents are to
select commands by them. `agents.ask-first`, a mark for the code, has the form of a group: a token
for `agents.*` would have given commit, deploy and schedules.

## Decision

1. **A category is one broad name for each command**, of seven: Files, Notes, Assistant,
   Development, Sharing, Activity, Workspace. The first six are also the broad tags of views.
2. **A subject is a tag of one word** (`git`), each in one category. It finds and places. A command
   that only opens something on a person's page has its subject and no capability. One that opens a
   view has the broad tag of its place too (perspectives-made-of-places, point 1).
3. **A capability is a tag `<subject>.<action>`**, with more detail or none, the action one of
   `read`, `write`, `run`, `share`, `manage`. A command that does something has exactly one.
4. **Of the tags a command declares, only capabilities select commands for a token**: a capability,
   or a prefix with a star over capabilities (`git.*`, `git.write.*`). A one-word tag selects
   nothing. So no word added for a search, a menu or a place can widen a token. A command's exact id
   selects it as before, and alone for admin commands. So do the implied `level.…` and `fragment.…`
   tags, which no fragment declares. Marks (`agents.ask-first`) and the tags of outside tools
   (`outside.<server>`) are not capabilities.
5. **`read` means the command's `access` isn't `write`.** A test holds our fragments to it. For
   fragments made elsewhere the authorizer checks it as a token is used.
6. **A grant holds the commands its consent listed** (the human, 2027-01-01: "No, the person is
   asked first"). A command that matches a granted selector later, by an update or an installed
   fragment, doesn't run for that grant. It waits in the list of connected agents until the person
   allows it.
7. **The list of words is in the platform** (`scripts/command-words.ts`), and a test holds every
   command of our fragments to it. A page lists each capability with its commands, made from the
   code, so that a review sees what joins one. Fragments made elsewhere may have other subjects.

## Considered

- **A category for each fragment, as before**: thirty names in an agent's instructions, none broad.
  The subjects are told beside the categories instead.
- **Two kinds of field, one for finding and one for rights**: nothing could be mixed up, but each
  command would say twice what it is about. The action in the tag tells them apart.
- **Tags that say only the level** (`level.read`): they exist already, implied. They don't say that
  leaving a workspace, which needs no more than `read`, manages it.

- **A selector that takes what joins it later** (point 3 of tokens-for-external-agents as it was):
  rejected by the human. An installed fragment chooses its own tags, so it could add itself to a
  token given before.

## Consequences

- Tags made by other rules were renamed. No token or stored choice names a tag yet.
- statewalker-root#932 builds on points 3 to 6.
