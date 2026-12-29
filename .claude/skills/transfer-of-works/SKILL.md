---
name: transfer-of-works
description: "Record the state of all ongoing works and move them to sessions in another account. Use when the human asks for a \"transfer of works\" (sending side), or for a \"restore of works\" in the new account (receiving side), with or without the transfer ticket."
argument-hint: "nothing or \"record\" to send; \"restore\" to receive"
---

# Transfer of works

You move every **ongoing work** from the sessions of one Claude account to sessions of another. A work is one line of work with something left to do: usually a ticket with its sessions, branches and pull requests. It has at least one of: a session with something left, a claim, a branch or pull request in progress, a scheduled task. A ticket that nobody has started is not one: it is on GitHub already, and `node tools/status.mjs` shows it to the new account.

The two accounts share **GitHub and nothing else**. The receiving side cannot open this account's sessions, containers, project chats and threads, project memory, project files, private artifacts, scheduled tasks, connectors or environment. So a work is transferred when a session that sees only GitHub can continue it.

One GitHub issue carries the transfer: the **transfer ticket**, `Transfer of works <YYYY-MM-DD>`, in `statewalker/statewalker-root`. It is an index. The state of each work stays on that work's own ticket.

## Which side are you on?

| The human says | Do |
|---|---|
| "transfer of works" | [SEND.md](SEND.md), all steps |
| "transfer of works: record", or asks only to save the state | [SEND.md](SEND.md), steps 1 to 5: everything is recorded and pushed, and the sessions here keep their works |
| nothing: the usage watch found 80% of the weekly limit spent | `docs/process/usage-watch.md`, "At 80%: record the works" |
| "restore of works", or "transfer of works" with a transfer ticket (`#<n>` or its link) | [RECEIVE.md](RECEIVE.md) |

## Rules for both sides

- **`statewalker-root` and most projects are public.** Tickets, notes and branches hold no secret, no personal detail and nothing from a private repository (`statewalker-sites` and any other private one): name the private place and what to look for there. A secret is transferred as its **name** and what needs it; the human enters the value in the new account.
- **One owner per work.** A work has either a session here or a session there, never both. The status lines on its ticket say which (`docs/agents/issue-tracker.md`, "Claiming a ticket").
- **A transfer publishes nothing.** It merges no project pull request, releases no package and deletes no branch. Holds the human gave (a release hold, a "not yet") travel with the work, in the human's words.
