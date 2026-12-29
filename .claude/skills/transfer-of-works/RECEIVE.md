# Receive: restore the works in the new account

You have a transfer ticket and GitHub. Links to the other account's sessions, threads and artifacts do not open for you; what you need is meant to be on GitHub.

## 1. Check that you can work

Find the transfer ticket. The human may give it (`restore of works: #<n>`). Otherwise list the open ones in `statewalker/statewalker-root`:

```sh
gh api -X GET search/issues -f q='repo:statewalker/statewalker-root is:issue is:open in:title "Transfer of works"' --jq '.items[] | "#\(.number) \(.created_at) \(.title)"'
```

With one, take it. With several, show them to the human with their dates and works, and ask which. With none, tell the human that nothing was transferred: "transfer of works" has to run in the old account first. If only some works are wanted ("restore of works: the OCR one"), do the steps below for those and leave the ticket open.

1. Read the transfer ticket with its comments. For each work, the latest comment that names it decides: take it only after `Works released:`. A work under `Works recorded, not released:` or `Not released:` still belongs to the other account: leave it, and ask the human to finish its transfer there.
   - **The old account cannot finish it** (its usage limit is spent, or it is closed): take the recorded works over when the human says so. Ask once, for all of them. Start each from its branch's **latest** commit, which can be newer than the ticket's, and read its latest `Progress:` comment. Right after the human's answer, mark **all** the works you take over, those that will wait for a session too. On a ticket whose latest status line is `Claimed`, comment `Released: taken over from statewalker-root#<n>; the human: "<their words>"`. On `Waiting on human:`, leave that status and comment `Progress: taken over from statewalker-root#<n>`.
   - The old sessions and scheduled tasks can wake up when that limit resets. Ask the human to pause the scheduled tasks there and to archive no session yet; name the works taken over, so that they can stop those sessions.
2. Attach every repository it names, with push access. For each that fails, tell the human which one and what it blocks.
3. Compare "Set up the new account" with what you have: hosts, variable and secret names (`get_environment`), connectors. Ask for everything missing in one message.
4. For each branch, `git ls-remote https://github.com/statewalker/<repo> refs/heads/<branch>` prints the commit in the ticket. A newer commit means that something still works on it in the old account: ask the human before you take that work, unless you are taking it over as in point 1.

Done when each work is marked ready, or blocked with its reason. Go on with the ready ones.

## 2. Restore what applies to all works

- Save "Rules for all works" where this account's sessions will read it: the project's memory if there is one. Do the same with a file the human carried over.
- Recreate the scheduled tasks the human confirms. Each one runs from this account from now on.
- Set up this account's own usage watch (`docs/process/usage-watch.md`, "Schedule and control"), so that its works are recorded before its limit too.

## 3. Start one session per work

The ticket gives the order. For each ready work, start a session with its "Start with" line, the works' repositories attached: with `create_session` when you have it, through the coordinator in a project, or by giving the human the lines to paste. At most five run at once, unless the human says otherwise. Take a work yourself only when it is the only one.

Each session does the following:

1. Claims the work's ticket (`docs/agents/issue-tracker.md`). The latest status line must be `Released` or `Resumed`, or there must be none; on `Waiting on human:`, it asks the human the question first.
2. Continues on the **recorded branch**: `git fetch origin +refs/heads/<branch>:refs/remotes/origin/<branch> && git checkout -B <branch> origin/<branch>` (a cloud clone tracks only `main`, so a plain fetch does not create `origin/<branch>`). When this account can push only to its own session branch, it starts that branch from the recorded commit after the same fetch, and opens a new pull request that links and replaces the old one.
3. Runs the checks the ticket names **before** changing anything, and comments `Progress: continued from <commit>; <what the checks show>`. A result that differs from the record goes into the same comment.
4. Subscribes to its open pull requests. Subscriptions do not move between accounts.

## 4. Close the transfer

Comment on the transfer ticket as works are claimed, one line each: the work and its new session. Put the questions that wait on the human in front of them together, each with its options and recommendation.

When every work is claimed or dropped, close the ticket, and tell the human that the old sessions can be archived and the old scheduled tasks deleted, except those of works not released or listed under "Lost or not checked": archiving can delete the only copy of unpushed work.
