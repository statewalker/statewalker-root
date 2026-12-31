---
name: review-app
description: "Review an application by its use cases: one agent explores it as a person would, another repeats each finding without being told what was wrong, and what is confirmed is fixed and becomes a check. Use when an application, or a change of its screens, has to be explored, tested or validated by use cases, and for the weekly run of docs/process/app-review.md."
argument-hint: "the application and the stories, for example \"kitchen-sink A D\""
---

# Review an application

You lead a review. The process, its rules and its measures are in
[`docs/process/app-review.md`](../../../docs/process/app-review.md): read it first. This file says how a run is done.

Paths below are from this folder. `<run>` is a new folder outside every repository, one per story.

## 1. Prepare

1. Note the commit under review. Run the application's own checks (`node scripts/run.ts views` where it has them) and read their lists of what is known: a finding that is there is not a new one.
2. Build the application and start it as it is given to people, on a host that several pages share, never in the tab. For the kitchen sink of statewalker-platform: `node scripts/run.ts serve node 8101` in `apps/kitchen-sink`.
3. Choose the stories: the combinations of `docs/use-cases.md`, at most two for a weekly run. Take those whose fragments changed since the last run, then those that were explored longest ago. Add one variation (a phone, the keyboard alone, another language).
4. Write `<run>/known.md` for the explorer: the open issues of the application, each with its title and the headings of its text (`### …`). Titles alone are not enough: one issue often holds several findings.
5. Write `<run>/goals.md`: the use cases of the story with their steps and "Done when", and what must hold between them.

## 2. Explore

Start one agent per story and person with [`EXPLORER.md`](EXPLORER.md), its fields filled. It has the page, the use cases and the titles of the open issues, and no source code. When it is done: `node scripts/findings.mjs check <run>`; it completes what is missing.

## 3. Judge

`node scripts/findings.mjs judge <run>` writes `to-judge.json`: each finding's steps and a question, without what the explorer saw. Start a new agent with [`JUDGE.md`](JUDGE.md), on a new workspace. Give it neither `findings.json` nor your own opinion.

Then write `same` in each entry of `verdicts.json`: true when the judge's `seen` tells what the finding's `seen` tells. Read the two texts only; look at the pictures when they are not enough. `node scripts/findings.mjs count <run>` tells the share that is confirmed.

- **Confirmed** (the same seen, and a problem): look for it in the texts of the open issues, then it is filed, or added there when it says something new.
- **Seen, and no problem**: it is not filed, unless you can name the rule of the use case that it breaks.
- **Not seen**: repeat it once yourself from a new workspace. What comes only sometimes is filed with how often it came; the rest is dropped.

## 4. File, fix, keep

Follow the process page's sections "File and fix" and "Keep". An issue has the steps in words, what happens, what a person expects, the picture, and the cause once you found it in the code.

## 5. Record

Comment on the run's ticket what "Record" of the process page asks for. Stop the server and the pages you started.
