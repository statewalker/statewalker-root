# Common rules for all fragments, and places in an application

**Status**: accepted, 2026-12-31. The human chose "Common rules, then places" after a review of the
kitchen sink as one application. Spec
[statewalker-root#1246](https://github.com/statewalker/statewalker-root/issues/1246).

## Context

The kitchen sink runs 52 fragments, and its View menu lists 41 views of equal rank. The frame is one
(menus, dialogs, keys, themes), but each fragment decides alone what the frame does not: Git and the
Preview follow the open file's project while Scripts does not; a note is removed with Undo in one
view and for good in another; a missing model is told in four ways; entries that fragments offer on
a folder stand together at the end of its menu. Each fragment is right by itself, so no test of a
fragment finds it.

## Decision

1. **Seven rules hold for every fragment.** A view about a project follows the open file's project,
   unless pinned. What can't work yet says why, in shared words, with the button that solves it. A
   removal offers Undo, and only what can't be undone asks first. What a person made is found by
   Search. A view has one place, one icon and a noun as its name. A menu entry stands in the group
   of its kind. One command has one name.
2. **A rule is held by a check** on the declarations where a program can tell, with a list of known
   offenders that only gets shorter; else by a step of a use case.
3. **An application may name places** (`Application.places`): each has a name, an icon and the
   commands of its views, and remembers its own arrangement. A fragment names no place, since it does
   not know the application. A view that no place names is found under All Views. A view's own
   `place` in its layout (`main`, `side`, `aside`, `below`) is another thing and keeps its name.
4. **Without places an application is drawn as before.**

## Considered

- **Rules alone**: the list of 41 views stays.
- **Everything a person makes is a file** (todos, saved answers, a trash): the deepest change, and
  data has to move. Its parts are decided one by one (statewalker-platform#902, #903).
- **Only smaller applications**: they keep the differences between their fragments.
- **A place named by the fragment**: two fragments would disagree on the list, and an application
  could not order it.

## Consequences

- The seven rules are in the guide for authors, and a review looks for a rule behind each new
  finding (`docs/process/app-review.md`).
- Deleting a file goes on asking until there is a trash.
- Several views become parts of others: settings, tabs of a parent, or menu entries.
