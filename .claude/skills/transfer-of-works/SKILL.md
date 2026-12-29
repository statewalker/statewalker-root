---
name: transfer-of-works
description: "Record the state of all ongoing works and move them to sessions in another account. Use when the human asks for \"handoff notes\" of the active sessions or a \"transfer of works\" (sending side), with or without sessions to skip, or for a \"restore of works\" in the new account (receiving side), with or without the transfer ticket."
argument-hint: "\"record\" for handoff notes only, or nothing to send; \"skip <sessions>\" with either; \"restore\" to receive"
---

# Transfer of works

You move every **ongoing work** from the sessions of one Claude account to sessions of another. A work is one line of work with something left to do: usually a ticket with its sessions, branches and pull requests. It has at least one of: a session with something left, a claim, a branch or pull request in progress, a scheduled task. A ticket that nobody has started is not one: it is on GitHub already, and `node tools/status.mjs` shows it to the new account.

The two accounts share **GitHub and nothing else**. The receiving side cannot open this account's sessions, containers, project chats and threads, project memory, project files, private artifacts, scheduled tasks, connectors or environment. So a work is transferred when a session that sees only GitHub can continue it.

One GitHub issue carries the transfer: the **transfer ticket**, `Transfer of works <YYYY-MM-DD>`, in `statewalker/statewalker-root`. It is an index. The state of each work stays on that work's own ticket.

## Which side are you on?

| The human says | Do |
|---|---|
| "transfer of works" | [SEND.md](SEND.md), all steps |
| "handoff notes" (for all or the active sessions), "transfer of works: record", or asks only to save the state | [SEND.md](SEND.md), steps 1 to 5: everything is recorded and pushed, and the sessions here keep their works |
| any of these with "skip <sessions>", "always skip <session>", "stop skipping <session>" | the same, with "Sessions to skip" below |
| nothing: the usage watch found 80% of the weekly limit spent | `docs/process/usage-watch.md`, "At 80%: record the works" |
| "restore of works", or "transfer of works" with a transfer ticket (`#<n>` or its link) | [RECEIVE.md](RECEIVE.md) |

`/handoff` is something else: it hands over the one session it runs in.

## Sessions to skip

The human chooses the sessions that take no part, for example private ones. A skipped session gets no message and its transcript is not read; its work is not recorded, released or stopped. Its child sessions are skipped with it.

- **Named in the command** ("handoff notes, skip the billing one and #1106"): match a session by title, ticket, link or number in the list. When a name fits several sessions or none, ask before anything is sent.
- **Not named:** [SEND.md](SEND.md) step 2 shows a numbered list, and the human answers with the numbers to skip.
- **Kept until undone:** a skipped session goes on the **skip list** and stays there until "stop skipping <session>", because the automatic run would otherwise put it on GitHub. Only "skip <session> this time" leaves it off the list. "always skip <session>" adds one without starting a run. Every run applies the list, the automatic one too.
- **One list per account:** the line `Skip list:` in the prompt of the "Usage watch" scheduled task (session links with titles, or `none`). Read it with `list_triggers` (`all_in_account: true`) and change it with `update_trigger`. When there is no such task, or it cannot be changed, tell the human at once that the skip is **not** kept for later runs. Never put the list in this repository or on a ticket.
- **Settle the skips before the first message.** Nothing is sent to any session before the list is read and, in a run the human started without naming sessions, they have answered.
- **Skipped after it was recorded:** take its work off every open transfer ticket of this account, and tell the human what remains public: the ticket's edit history, the comments, and what the session pushed.
- **On GitHub, name no skipped session** and nothing about it: the title alone can be private. The transfer ticket says only how many were skipped. The names go in the reply to the human, with a warning for each that shows unpushed work: the new account cannot restore it.

## Rules for both sides

- **`statewalker-root` and most projects are public.** Tickets, notes and branches hold no secret, no personal detail and nothing from a private repository (`statewalker-sites` and any other private one): name the private place and what to look for there. A secret is transferred as its **name** and what needs it; the human enters the value in the new account.
- **One owner per work.** A work has either a session here or a session there, never both. The status lines on its ticket say which (`docs/agents/issue-tracker.md`, "Claiming a ticket").
- **A transfer publishes nothing.** It merges no project pull request, releases no package and deletes no branch. Holds the human gave (a release hold, a "not yet") travel with the work, in the human's words.
