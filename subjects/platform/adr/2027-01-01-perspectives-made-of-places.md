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

Each fragment already names a group of the View menu for its view. That group alone puts 31 of the
34 views into the place they were given by hand.

## Decision

1. **The group of the View menu is the kind of a view.** A place may take kinds (`takes`) beside
   the views it names. This amends the earlier decision that a fragment names no place: it still
   names none, but what it says of its view is enough to find one.
2. **A perspective is the places of one use case.** The workspace's application brings one. Each
   installed application that names places brings another. "Everything" shows every kind, when no
   other perspective does.
3. **Who decides where a view stands:** the person, else the perspective, else the kind.
4. **A perspective hides and never removes.** Files, project, settings, rights, commands and agents
   are the same in all of them. Nothing but the person's click switches.
5. **The choice is the member's**, and with one perspective nothing shows that there are any.

## Considered

- **Only places that take kinds**: everybody meets every use case. It is the first step of this.
- **Perspectives as in Eclipse**, in place of places: each needs the files, the search and the chats
  again, so the lists are long and alike.
- **A workspace for each use case**: chats, todos and the team are not shared.
- **Menus that differ between perspectives**: left out. Actions that disappeared were a complaint
  about Eclipse's perspectives.

## Consequences

- The groups of the View menu are now an interface: a new one needs a place that takes it.
- An application is made of places from the start if others are to be installed beside it.
