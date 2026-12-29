# The usage watch

A Claude account has a weekly usage limit. Once it is spent, every session of the account stops
where it is, and nothing can save its work any more. So a scheduled task reads the weekly usage,
and **at 80%** it records every ongoing work on GitHub, handoff notes included, so that another
account can restart them. The record is the `transfer-of-works` skill in its `record` mode; this
page says when it starts by itself.

**The human's standing go-ahead** (2026-12-29): "Add instructions to the statewalker-root project
allowing to create handoff notes for all active sessions to be able to restart all processes in
another account. This operation of handoff notes generations should be activated automatically when
the token consumption achieve ~80% of weekly limits." It covers `record` only: sessions commit and
push unfinished work to their own branches, tickets and notes are written. It does not cover
releasing the works, stopping sessions or turning off their scheduled tasks: those wait for the
human's "transfer of works".

## Schedule and control

- **Scheduled task** "Usage watch", every 6 hours, on the human's claude.ai account. It wakes one
  long-lived **host session** kept for this alone, so that each check stays small. The host needs
  `statewalker-root` as a source. In a claude.ai project, make it a thread of the project: only
  that can read the project's memory and message its threads.
- **One per account.** The limit belongs to the account, so one watch covers all its projects. A
  new account needs its own: `restore of works` creates it (`RECEIVE.md`, step 2).
- **Pause** it in claude.ai's scheduled tasks, or ask a session to disable it (`update_trigger`,
  `enabled: false`).

To set it up, in the host session:

1. Check that the usage can be read (step 1 below). If no reading comes back, tell the human and
   create nothing.
2. `list_triggers` with `all_in_account: true`: an enabled "Usage watch" means it is done already.
3. Show the human the account's sessions as a numbered list and ask which ones to always skip, for
   example private ones. Create the task without waiting, with `Skip list: not asked yet`, and put
   the answer in its prompt when it comes (`none` when there is nothing to skip).
4. `create_trigger`, bound to the host session (the default), `cron_expression: 0 */6 * * *`, name
   `Usage watch`, with this prompt:

   ```text
   Usage watch. In the statewalker-root checkout, bring main up to date and follow "Each check" in docs/process/usage-watch.md. Standing go-ahead of the human: <link or id of their message>. Stay silent when there is nothing to do.
   Skip list: <links and titles of the sessions, or "none", or "not asked yet">
   ```

## Each check

1. **Read the usage.** Call `get_session` without arguments for this session's id, then
   `list_events` on it with `kinds: ["rate_limit_event"]` and `limit: 100`. Every turn that calls
   the model writes one, so the newest is this turn's; check its `created_at`. If the page has
   none, page back once with `before_id`. In its `rate_limit_info`,
   `unifiedWindows.seven_day.utilization` is the share of the week that is spent, for the whole
   account, from 0 to 1, and `resetsAt` is when the week ends (Unix seconds).

   These fields are not documented, so they can change. **No reading is not a low reading:** after
   two checks in a row without one, tell the human that the watch is blind, and that
   [their usage page](https://claude.ai/settings/usage) shows the number.
2. **Act on it:**

   | Weekly usage | Do |
   |---|---|
   | under 60% | nothing |
   | 60% to 79% | `send_later` one more check in 2 hours, or in 1 hour from 70%, unless one is already waiting |
   | 80% or more | record the works (below), unless this week is recorded already |
   | 90% or more, already recorded | refresh the record once (below) |

3. **After a reset:** when the `reset` time of a ticket **that the watch created** has passed, and
   none of its works was released or taken over, comment that the week is over and close it as not
   planned. Its branches and notes stay. Leave every other transfer ticket open, marker or not.

## At 80%: record the works

1. **Once per week.** Search the open and closed transfer tickets for this week's marker,
   `<!-- usage-watch: reset=<resetsAt> -->`. Found: this week is recorded.
2. Run `.claude/skills/transfer-of-works/SEND.md`, steps 1 to 5 (`record`). Do not wait at step 2:
   the go-ahead above answers it. The **skip list** applies (`SKILL.md`, "Sessions to skip"): a
   session on it is left out. If the list is missing, unreadable or `not asked yet`, ask the human
   which sessions to skip before you send anything.
   Attach the human's message to each `message_thread`, or quote it with its date where it cannot be
   attached. From 90%, take the sessions with unpushed work first.
3. Add this to the message of step 3:

   ```text
   The account has used <n>% of its weekly limit, which resets at <time>. After saving your state, go on with your work, and until the reset leave nothing unpushed at the end of a turn: push, and comment `Progress:` on your ticket when the next step changed. If the limit stops you, then before you continue read the latest comments of your ticket: when another session has claimed it, or a comment says `taken over from`, stop, and leave its branch alone.
   ```

4. End the transfer ticket's body with the marker line, so that this week is not recorded again. On
   a ticket the watch created, also write `<!-- usage-watch: created -->`.
5. Tell the human, in one message: the usage and the reset time, the transfer ticket, what was
   skipped, what could not be saved, and that `restore of works` in the other account takes the works over.

**Refresh at 90%:** first add what started after the record: repeat step 1 of `SEND.md` for newer
sessions and claims, send them the message of step 3, add their works to the ticket, and name them
in a new `Works recorded, not released:` comment. Then, for each work on the ticket whose session is not on the skip list, compare the
branch's commit with `git ls-remote`, and correct the ticket's commit and next step from the work's latest `Progress:`
comment. Message only a session that shows unpushed work. Then add the line
`<!-- usage-watch: refreshed=<resetsAt> -->` to the ticket: it means that the refresh is done.
