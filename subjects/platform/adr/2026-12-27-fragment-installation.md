# Agents propose fragments, only the owner installs them

**Status**: accepted, 2026-12-27. Decided by the human on
[statewalker-root#967](https://github.com/statewalker/statewalker-root/issues/967) (agents propose, the owner accepts, versions stay pinned on
26 December; the commands and rules on 27 December). Amends
[fragment-lifecycle](2026-11-20-fragment-lifecycle.md) (no enabled and disabled states, which settles
the lifecycle part of [#900](https://github.com/statewalker/statewalker-root/issues/900)) and narrows point 5 of
[tokens-for-external-agents](2026-12-19-tokens-for-external-agents.md) for the owner's commands below.
Amended on 29 December 2026 by
[fragment-repositories-and-builds](2026-12-29-fragment-repositories-and-builds.md).

## Context

The app runtime can install, upgrade and remove fragments while it runs, and it records proposals to
install. It has no consent screen, a proposal can name only a fragment the host already has, and
`install` takes the newest uploaded archive. An installed fragment can read everything in its app, so
who may install is a question of trust.

## Decision

1. **The commands, in the fragment `system.fragments`:**

   | Command | Who |
   | --- | --- |
   | `list`, `search`, `inspect` | members and agents |
   | `propose` (install, update or removal, with a reason) | editors and agents |
   | `install`, `update`, `remove`, `rollback`, `block`, `add-index`, `remove-index` | the owner only |

2. **Agents never receive the owner's commands**, not even by exact id.
3. **The owner gets exactly what was shown.** `install` and `update` take the version and the manifest
   hash from the consent screen. Versions stay pinned until the owner accepts another.
4. **The consent screen shows** the publisher and signature, the version, the reason and who proposed
   it, the fragments that come along, the permissions in their two groups
   ([fragment-manifest](2026-12-27-fragment-manifest.md)), and for an update what changed. Until
   fragments are isolated, it says that the fragment can read everything in the app. An update that
   adds a permission needs a new consent.
5. **There is no enable or disable.** Removal keeps the data, so removing and reinstalling does the
   same job.
6. **Rollback returns to the previous version when both have the same `dataVersion`.** The previous
   archive stays on the host until the next update succeeds.
7. **Removal keeps the data.** Deleting it is a separate choice with its own confirmation. A fragment
   that others need cannot be removed before them.
8. **The Fragments view is part of `system.fragments`**, which ships with the host.

## Considered options

- **Only the owner acts, with no proposals.** Rejected: agents could not help find or prepare one.
- **Automatic updates.** Rejected: one bad or stolen release would reach every runtime at once.
- **Trusted agents install from chosen publishers.** Not now: it can open once signing works
  ([#211](https://github.com/statewalker/statewalker-root/issues/211)).
- **A copy of the data before every update.** Rejected: it costs storage and loses what was written
  since the update.

## Consequences

- Fragments get operations they lack today: proposals for fragments the host does not have, and the
  owner's commands behind consent. The view is [#844](https://github.com/statewalker/statewalker-root/issues/844).
- The platform has no step that converts a fragment's data. Until [#842](https://github.com/statewalker/statewalker-root/issues/842) adds one, new code
  must keep reading older data, and `dataVersion` only blocks an unsafe return.
