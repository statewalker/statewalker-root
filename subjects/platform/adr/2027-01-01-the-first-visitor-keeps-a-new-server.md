# The first visitor keeps a new server, and keepers invite the others

**Status**: accepted, 2027-01-01. The human chose "The first visitor, as in EmDash" over a set-up
link and over the invite command alone, on
[the design](https://claude.ai/artifact/5x8jGvy3UmwKnZH9VCm7bk)
([kept copy](../pages/2027-01-01-first-visit-with-a-passkey.md)). Spec
[#1332](https://github.com/statewalker/statewalker-root/issues/1332). It builds on
[a person's key and passkeys](2027-01-01-a-persons-key-and-passkeys.md).

## Context

Only a command in the server's terminal made invites, so the one who installed a server met a page
that asked for an invite, and went back to the terminal for everybody they wanted to bring in.

## Decision

1. **On a new host, the first visitor takes a name and becomes its keeper.** Only a host that `init`
   made does this (`AUTH_SETUP`), and only while nobody has come. Nothing checks who the first
   visitor is, so a new server is to be opened as soon as it runs. A first visit that is cut off goes
   on with the same key, and nobody else takes its place.
2. **The host keeps one list of its people**: who keeps it, who is blocked, which invites wait. It is
   a profile object of its own, so no host needs a new binding or a migration.
3. **Keepers act by a signature of their browser's key**, one for each request. A session token, which
   more code sees, opens nothing here.
4. **A block, or the end of the role, also ends the links that person made.** Sessions that are open
   last until their token ends, an hour at most. The last keeper stays.
5. **On a host that has people already, the command names the keeper** (`invite --keeper`). Such a
   host never takes a first visitor.

## Considered

- **A set-up link that only the installer sees.** It closes the minutes between the start and the
  first visit, for one more copy and paste. It may come back, as a link or as a code typed at the
  first visit ([#1339](https://github.com/statewalker/statewalker-root/issues/1339)).
- **No recovery links for keepers.** Whoever holds such a link enters as that person, a keeper too. The
  one who runs the server can do as much, and the person notices: their own browsers stop working.
