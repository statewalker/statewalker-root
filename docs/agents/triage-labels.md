# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

**Standing records take none of them.** An issue the docs keep open as a log, with no work to
deliver (the pinned [Review health](https://github.com/statewalker/statewalker-root/issues/36) issue,
`docs/process/weekly-routine.md`), carries the `standing-record` label instead. `tools/status.mjs`
never lists a standing record under "To triage"; its status lines (`Claimed`, `Waiting on human:`)
still count. Add the label only where a process doc defines the issue as such a record.
