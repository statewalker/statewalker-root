# Perspectives made of places, one for each use case

**Status**: accepted, 2027-01-01. The human chose "Perspectives made of places" from the
exploration [statewalker-root#1257](https://github.com/statewalker/statewalker-root/issues/1257)
([its page](../pages/2027-01-01-perspectives-for-use-cases/index.html)). Spec
[statewalker-root#1260](https://github.com/statewalker/statewalker-root/issues/1260).

## Context

An application names its places ([common rules and places](2027-01-01-common-rules-and-places.md)),
and only its author can. People install fragments on demand: a household, research and development
together bring 47 of the kitchen sink's 55 fragments and 30 of its 34 views. An installed view
belongs to no place, and an installed application can't bring any.

Commands already carry categories, tags and keywords, by which agents find them, and tags are to
select the commands of an outside agent's token
([tokens for external agents](2026-12-19-tokens-for-external-agents.md), decisions 3 and 4:
fragments tag, applications name groups). Of 455 commands 198 have tags, but none of the 34 that
open a view of the kitchen sink's places. Those have a group of the View menu instead, which alone
puts 31 of the 34 into the place they were given by hand.

## Decision

1. **Places are to views what categories are to commands** (the human, 2027-01-01). The command
   that opens a view carries tags, as every command may: what it is about (`git`), and one of six
   broad ones (`files`, `notes`, `assistant`, `development`, `sharing`, `activity`). A place
   selects by tag (`takes`), a tag standing for all under it, beside the views it names. A
   fragment still names no place.
2. **Menus select the same way.** A group of a menu may take tags; an item that names no group
   stands in the first group that takes its command's. So a command says once what it is about, for
   menus, places, agents and tokens.
3. **A perspective is a preset: an organization of views by places, for one use case** (the human,
   2027-01-01). It is data alone and holds no view. What a person rearranges is kept over it, and a
   reset brings it back. The workspace's application brings one. Each
   installed application that names places brings another. "Everything" has a place for each of the six
   broad tags, when no other perspective does.
4. **Who decides where a view stands:** the person, else the perspective by name, else the
   tags.
5. **A perspective hides and never removes.** Files, project, settings, rights, commands and agents
   are the same in all of them. Nothing but the person's click switches.
6. **The choice is the member's**, and with one perspective nothing shows that there are any.

## Considered

- **The group of the View menu as the kind of a view**: works today for 31 of 34, but is a second
  list of categories beside the tags, and says nothing to agents.
- **The categories of commands in place of tags**: they are names for people, without a hierarchy or
  a selector.
- **Only places that take tags**: everybody meets every use case. It is the first step of this.
- **Perspectives as in Eclipse**, in place of places: each needs the files, the search and the chats
  again, so the lists are long and alike.
- **A workspace for each use case**: chats, todos and the team are not shared.
- **Menus that differ between perspectives**: left out. Actions that disappeared were a complaint
  about Eclipse's perspectives.

## Consequences

- The six broad tags are an interface: a view without one is found under All Views alone, and a
  check fails on it.
- An application is made of places from the start if others are to be installed beside it.
