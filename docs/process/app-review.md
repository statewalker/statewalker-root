# Reviewing an application

How an application is explored, validated and fixed: programs check on each pull request what can be
said as a rule, and agents look for the rest, story by story. Chosen by the human in
[statewalker-root#1203](https://github.com/statewalker/statewalker-root/issues/1203). A site is reviewed by
[site-review.md](site-review.md), a project's code by [health-review.md](health-review.md).

One loop: **describe, check, explore, judge, fix, keep.** What agents find once, a program finds from then on.

## 1. Describe

`docs/use-cases.md` of statewalker-platform holds what people come to do, each with a "Done when" that a
command can read, and the stories that combine them. A new fragment is named in one of them. When a goal has
no use case, write it before exploring.

## 2. Check, on each pull request

| Check | What it catches | Where, in statewalker-platform |
| --- | --- | --- |
| Rules on declarations | a setting or a command that does not say what it does, a view the help does not explain, one icon for two things | `tests/declaration-rules.test.ts` |
| Every view and dialog opened | what does not open, names, contrast, internal ids on the screen, sideways overflow, lost focus | `node scripts/run.ts views` in `apps/kitchen-sink` |
| Use cases as scripts | a goal that cannot be reached, a result that the next step does not find | `apps/kitchen-sink/tests/agent.test.ts`, `the-roof.test.ts` |

Each compares with a list of what is known to be wrong. The list only gets shorter: a check fails on a new
finding, and on a listed one that is mended until it leaves the list. Nobody adds to a list to pass,
except when a new rule or a new check is introduced.

## 3. Explore and judge

The skill [`review-app`](../../.claude/skills/review-app/SKILL.md) does it. Two agents that do not share a view:

- the **explorer** is one person of the use cases and follows one story on the screen, with no source code.
  Each step is recorded with its code and a picture;
- the **judge** gets the steps and a question, not what was wrong. It repeats them in a new workspace and says
  what it sees.

Only what the judge confirms goes on. An explorer that reports what nobody else sees costs more than it finds.

One story takes about 25 minutes and two agents, and needs about 400,000 tokens
([the first run](https://github.com/statewalker/statewalker-root/issues/1207)). So a run takes two stories at most.

## 4. File and fix

1. After the duplicate check, one issue per **cause** in the application's own tracker, with the steps, the
   picture and the severity.
2. Who decides: a defect, a missing name or message, a wrong word is fixed without asking. The layout, a name
   that people know already, and what a feature does go to the human.
3. Order: what blocks or misleads is fixed one by one. What only slows is collected per fragment into one ticket.
4. A fix has its test first, and passes the [merge gate](merging.md). The agent that fixes is not the one that
   judges: repeat the finding's steps on the fixed application with a new judge.
5. After two attempts that failed, the finding stays an issue with what was tried.

## 5. Keep

Each confirmed finding ends as one of these, named in its issue:

- a **rule** that would have found it, when others of its kind can exist (first choice);
- a step of a use case's **script**, when it broke a goal;
- the fragment's own **test**, when it is about that fragment alone;
- nothing, with the reason, when only a person can see it.

A check is never weakened, skipped or given a longer list to pass.

## 6. Record

One comment on the run's ticket: the commit, the stories and the variation, how many findings, how many
confirmed, their issues, and what it cost (agents, minutes, tokens). The measures:

| Measure | Wanted | Otherwise |
| --- | --- | --- |
| Findings that the judge confirms | 80% or more | change the explorer's prompt before the next run |
| Fixed findings that come back | none | its check was missing or too narrow: add it |
| Confirmed findings that ended as a check | most | look for the rule that several of them share |
| Use cases that reach their "Done when" | all | that use case comes first in the next run |
