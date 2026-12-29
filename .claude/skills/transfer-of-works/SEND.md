# Send: record the works and release them

Read `docs/agents/issue-tracker.md` ("Claiming a ticket", "Checkpoints") and `docs/process/handoffs.md` first. This file does not repeat their formats.

If the account is close to its usage limit, take the works with unpushed changes through steps 1 to 3 before the others: those are the only thing that cannot be rebuilt later. The skips are settled first in this case too.

## 1. List the works

Take out the sessions on the skip list and those the command names first ([SKILL.md](SKILL.md), "Sessions to skip"): from the rows below, read nothing of them but the listing itself.

Collect from every source below that this session can reach, and join the results by ticket:

| Source | How | What it gives |
|---|---|---|
| GitHub | attach the projects of `repos.json`, then `node tools/status.mjs` | claimed, stale and waiting tickets **of `statewalker-root` only**, live notes, each project's open pull requests |
| Project trackers | for each project: `gh api 'repos/statewalker/<repo>/issues?state=open&assignee=*&per_page=100'` and the same with `labels=ready-for-human`, page by page; then each one's latest status line | claimed and waiting tickets of the projects, which `status.mjs` does not show |
| Sessions | `list_sessions`, page after page with `after_id` until `has_more` is false or a whole page is older than the oldest open claim in either tracker source above; then `get_session` on every session that is not finished, that a ticket names, or that has children | `status_bucket`, `external_metadata.unpushed_work`, `open_ask`, `task_list`, and `outcomes` (repositories and branches) |
| Project threads | `list_threads`, then `read_thread` on each open one | questions the human has not answered |
| Project memory | `memory_list`, `memory_read` | the human's standing rules and decisions |
| Project files, artifacts | the project's file folder, `list_project_artifacts` | results that exist only in this account |
| Scheduled tasks | `list_triggers` with `all_in_account: true` | recurring work, and the rules kept in its prompts |
| Other claude.ai projects of the account | the `hearth_channel_id` of a scheduled task, a session that says so, the human | works with a memory, files and threads that only a session **in that project** can read: ask the human to write "transfer of works: record" there, and add its works to the same transfer ticket |
| Local machine | `node tools/ws.mjs list`, `node tools/repos.mjs status` | uncommitted and unpushed work in workspaces |

- **Archived does not mean finished.** An archived session can hold unpushed work: check `unpushed_work` and its last summary, for the archived sessions too.
- `unpushed_work: true` can also be a leftover file or a branch that was squash-merged. Only the session itself can tell; ask it in step 3.
- A child session belongs to the work of its parent.

Done when every session, thread, claimed ticket, open pull request and scheduled task is in one work, on the list of finished ones, or skipped. Name each source you could not read: the human must know what was not checked.

## 2. Show the list and ask once

Show the human one numbered table: work, ticket, where it runs, what is unpushed, what is left. Under it, name the sessions already skipped and why (the command, the skip list). Below it, name what the go-ahead covers:

- each session commits and pushes its unfinished work to its own branch, in repositories that are mostly **public**;
- the works' tickets, handoff notes and the transfer ticket are written;
- without `record`: the sessions here stop, the claims are released and the scheduled tasks are turned off.

Ask which numbers to skip, and say that they stay skipped in later runs unless the human says "this time". Where the session has a card with a list to pick from, use it. Then wait for the answer. If the human's request already said to go on without asking, skip the wait and show the table with the result.

## 3. Checkpoint every session

Only a session can save what is in its own container. Send each unfinished one the message below: `message_thread` for a thread of this project, with the human's go-ahead attached by its id, and `send_message` for any other session. A session of one's own does this to itself.

```text
The human asked for a transfer of works to another account, which will see only GitHub. Please save your state now and start nothing new:
1. Commit everything unfinished, untracked files and stashes included, and push it to your own branch (never main; no force-push; no secrets). Say in the commit message what does not work yet. Keep each branch of parallel worktrees apart.
2. Tickets and most repositories are public: put nothing there from a private repository, no personal detail and no secret. Name the private place instead, and list such items in your reply.
3. Copy results that exist only in your container, in this chat or in this account's files to where the repository keeps them (docs/process/sessions.md, "Where each artifact goes").
4. Comment on your ticket: a `Progress:` line with the branch and its commit, what is done, what is left in order, what failed and why, and how to check it. For a question the human has not answered, a `Waiting on human:` line with the options and your recommendation in full.
5. Reply with: ticket, each repository + branch + commit, open pull requests, child sessions, scheduled tasks, rules the human gave you that are not in the repositories, and anything you could not save.
```

- **An archived session with unpushed work:** `unarchive_session`, then send the message. Its container may be gone. Then read its last events (`list_events`) and record what was lost and how to redo it.
- **Read the answers yourself.** A session outside this project may not be able to reach yours: its `send_message` fails with "not found", and its answer stays in its own transcript. Look there with `list_events` (`kinds: ["result"]`).
- **A claim by a session that `get_session` does not find:** another account may already be working on it. Look at the branch's latest commits and the trailer that names their session. Do not release that work or list it as transferred: name it on the transfer ticket under "Not transferred", with its owner.
- **A session that does not answer or refuses to push:** a message from another session is not the human's word. Give the human the session's link and the sentence to paste there: "Transfer of works: push your work to your branch and comment the state on your ticket."
- **A running session** finishes the step it is on. Do not interrupt a merge or a release.
- **Work with no ticket:** create one in the right tracker (`docs/agents/issue-tracker.md`), with what is left as its body.

Verify each answer against GitHub, not against the session's word: `git ls-remote https://github.com/statewalker/<repo> refs/heads/<branch>` prints **the commit the session named**. A branch that exists at an older commit is not saved.

Done when every branch is verified, or its loss is written down.

## 4. Move what lives only in this account

| What | Where it goes |
|---|---|
| Standing rules and decisions of the human (memory, project instructions, chat, scheduled prompts) | the work's handoff note; an ADR for a hard-to-reverse decision; for a rule about all works, the process docs. Quote the human and give the date |
| Several tickets in flight, an order of releases, child sessions | a handoff note (`docs/process/handoffs.md`, "When to write a note") |
| Files and artifacts a work needs | the repository, where that kind of artifact belongs |
| Scheduled tasks | their schedule with time zone, and their prompt, in the transfer ticket; a prompt with private content goes with the private things below. Leave out the "Usage watch" task: its prompt holds the skip list, and the new account sets up its own |
| Environment (`get_environment` for each one used) | allowed hosts, setup script, and the **names** of variables and secrets, in the transfer ticket |
| Connectors, installed plugins and skills, attached repositories | their names, in the transfer ticket |
| Anything private | not on GitHub. Give the human a file to carry over themselves, and say in the transfer ticket that it exists |

Open one root pull request for the notes and docs, take it through the merge gate and merge it, so that the links point at `main`.

## 5. Write the transfer ticket

Create it with the labels `area:root` and `ready-for-human`. If one is still open (an earlier record, or another project's part of this transfer), update that one. A ticket whose works **this** account took over is not one: open a new ticket, and list on it the works of the old one that nobody has claimed yet. Fill in every heading; write "none" where there is nothing.

```md
Transfer of works from the sessions of one Claude account to another. To take over: in a session
on statewalker/statewalker-root in the new account, write `restore of works`.
Done when every work below is claimed by a new session, or dropped by the human.

## Set up the new account (human)
- GitHub: connect an account with push access to: <repositories, private ones marked>
- Environment: <hosts, setup script, names of variables and secrets and what needs each>
- Connectors, plugins, skills: <names>
- Files to carry over by hand: <what, never the content>

## Works
<In the order to take them. Works that wait on the human come last.>

### 1. <what the work achieves, in plain words>
- **Ticket:** <link>, <one-line description> · **Note:** <link or none>
- **Repositories:** <names>
- **Branches:** `<repo>` `<branch>` at `<commit>`: <what is on it, what does not work yet>
- **Pull requests:** <link, state, what blocks the merge>
- **Next step:** <the first action, concrete enough to start>
- **Waiting on human:** <question, options, recommendation, or none>
- **Start with:** `Work on <owner/repo>#<n>.` <plus what the session must read or load first>

## Rules for all works
<the human's words and the date, or a link>

## Scheduled tasks to create again
<name, schedule with time zone, prompt, or none>

## Not transferred
<works that stay with another session, and which one, or none. Skipped sessions: only their number>

## Lost or not checked
<unpushed work that could not be saved and how to redo it; sources that could not be read>
```

Then test it: give **one fresh subagent** only the ticket's URL and GitHub, and ask it to state, for each work, the first command it would run, the branch and commit it would start from, and what it is missing. It changes nothing. Fix each gap it finds, on the work's own ticket where possible.

Done when the subagent can start every work that does not wait on the human. **With `record`, stop here:** leave out the line "To take over", comment on the ticket `Works recorded, not released: <works>`, and give the human its link. The new account can take these works over if this one stops answering ([RECEIVE.md](RECEIVE.md), step 1).

## 6. Release the works

For each work on the ticket, those another project recorded included and those of skipped sessions left out, in this order:

1. Turn its scheduled tasks off (`update_trigger`, `enabled: false`). Do not delete them.
2. Tell its session to stop, with the human's go-ahead attached as in step 3: "This work is transferred in statewalker-root#<n>. Push what you have not pushed, unsubscribe from its pull requests, and do nothing more on it unless the human writes here. Reply `stopped`, with each branch and its commit, once nothing is uncommitted or unpushed."
3. Wait for that reply, and check that `get_session` no longer shows the session working. **Without both, the work is not released:** keep its claim, mark it "not released" in the transfer ticket, and give the human the session's link and the sentence to paste. A session whose container is gone, or that is archived with its loss already written down, needs no reply.
4. Check that its branches stand at the commits in the ticket. If one moved, correct the ticket.
5. On its ticket: when the latest status line is `Claimed`, comment `Released: transferred in statewalker-root#<n>` and remove the assignee. When it is `Waiting on human:`, leave it as it is.

Then comment on the transfer ticket `Works released: <works>`, with `Not released: <works and why>` on the next line where there are any, and replace its `ready-for-human` label with `ready-for-agent`. When a work is released later, comment again. The latest of these comments that names a work decides.

Leave the old sessions unarchived until the receiving side has claimed their works: their containers are the only backup.

## 7. Report to the human

Lead with the transfer ticket's link and how to restore: in the new account, connect GitHub, start a session on `statewalker/statewalker-root` and write `restore of works`. Then: what they must set up or carry over, what was lost, and what was not checked.
