# Anonymous people start in their browser, and a server withholds code until a keeper trusts them

**Status**: accepted, 2027-01-02. The human chose "Everything but code on the server" for visitors, on
[the design](https://claude.ai/artifact/GRxemqxWFCKEe9toFUmpnj)
([kept copy](../pages/2027-01-02-entry-without-an-invite.md)), and asked that the same runs "purely in
the browser" as "the main scenario". Specs
[#1358](https://github.com/statewalker/statewalker-root/issues/1358) and
[#1376](https://github.com/statewalker/statewalker-root/issues/1376). It builds on
[a person's key and passkeys](2027-01-01-a-persons-key-and-passkeys.md) and
[the first visitor keeps a new server](2027-01-01-the-first-visitor-keeps-a-new-server.md).

## Context

Whoever opened an application without an invite met a page that let them do nothing. Applications ran
in a browser tab and moved to a server already, but under a name that the tab and the server did not
share, and only for people the server knew.

## Decision

1. **The browser comes first.** "Start in This Browser" is the main button of a page that knows nobody.
   A server is for sharing, collaboration and scaling, and runs the same application.
2. **A browser's key makes its name.** The tab and every host derive the same name from the key, so an
   application keeps its owner, its ID and its address when it moves. Who has another name on a host
   gets this one added to it.
3. **A server lets anybody in only when its settings say so** (`AUTH_OPEN`). A visitor then may do
   everything except run code that people write or choose, until a keeper trusts them. Signing in with
   a passkey does not change that, since anybody can make one. Nor do they invite people to the
   server, own somebody else's application or make one under another's name: each of these would
   give trust, or the rights of somebody trusted.
4. **Visitors bring their own applications** where the settings allow arrivals (`AUTH_ARRIVALS`), within
   their limits: three applications and 200 MB, unless a keeper sets others.
5. **Each application has an ID, a name and one owner.** The address holds the ID. Only the owner
   deletes an application, to be restored or for good; everybody else leaves it.
6. **Signing in joins the visitor's name to the person.** The applications move nowhere and change no
   owner: the person answers to both names, and the visitor's name is never given again.
7. **The host keeps the lists** (applications, members, use by day, keys) in the SQLite of the object
   that holds its people. They are indexes: each application and each profile still decides for itself.
8. **Keepers see names, sizes and dates, not contents.** They delete applications, keys and accounts.
   Only visitors whom nobody can recognize are cleaned up, and only once a keeper asked for it.

## Considered

- **Visitors in their browser only, and nothing on a server.** What they make would be lost with the
  browser, and they could share nothing.
- **Everything for visitors, as for invited people.** Code of strangers would run beside that of others.
- **Changing the owner when somebody signs in.** Every address, access list and index would change; a
  second name on the person gives the same with none of it.

## Consequences

- One tab at a time holds a browser's applications, and clearing the browser's data deletes them.
- A deleted person's open session lasts until its token ends, an hour at most, and opens nothing of
  what was deleted.
- The daily numbers are never changed afterwards, so that they can be relied on later.
