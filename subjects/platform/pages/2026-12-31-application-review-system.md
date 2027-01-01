# A system that explores, checks and fixes applications

> Dec 31, 2026. Kept copy of [the live page](https://claude.ai/artifact/2qNejbuqXyM3t6EsUr6DvY), taken 2027-01-01.

## Recommendation

Build one loop from three layers: programmed checks on every pull request, agents that explore by use case every week, and a rule that every confirmed finding becomes a check. The checks are fast and repeat exactly, but they see only what somebody thought of. The agents see the rest, and cost more.

![Every finding ends as a check, so agents never look for it twice (The recommended loop · 6 steps)](2026-12-31-application-review-system/01-every-finding-ends-as-a-check.webp)

Most of it exists already: the use cases, commands that prove a result, browser scenarios, the merge gate and the weekly review routine. What is missing is steps 2 and 6, and the agent that judges.

## Alternatives

No single approach covers a whole application. The first two together make the recommendation; the others can join later.

| Alternative | Finds | Misses | What it needs | Verdict |
| --- | --- | --- | --- | --- |
| **A. Programmed checks** in CI: rules on declarations, every view opened, use cases as scripts | Unlabelled controls, raw ids, missing help, broken results, anything that comes back | Unclear words, wrong order of steps, detours | About two pull requests on the platform. No model | Build first |
| **B. Agents that explore by use case**, started by a weekly routine as the health reviews are | What a person would stumble on, across fragments | Differs from run to run, and some findings are wrong | A skill, a process page, sessions on your Claude account | Build second |
| **C. Playwright’s test agents**: one plans tests, one writes them, one repairs them | Flows of an application that has no tests yet | Quality of the experience. The repairing agent [skips a test](https://playwright.dev/docs/test-agents) when it believes that the application is broken, which our rules forbid | Little to install; tests tied to the page’s markup | Not now: our commands prove results better |
| **D. Random exploration with rules**, such as [Bombadil](https://antithesishq.github.io/bombadil/1-introduction.html) | Crashes and broken rules in orders of steps that nobody wrote down | Anything that is not a rule | Rules written in TypeScript; not tried here | Try after A, at night |
| **E. A fragment of the platform**: agents check applications from inside, for every author | Whether a goal can be reached through commands | How the application’s own screen looks: agents can read a project’s preview, not the workbench | A model key, new commands to see the screen | Later, as a feature for users |

## Trial on the kitchen sink application

Two small programs, with no model, found real problems within minutes. They also missed the ones that matter most to Alice, who knows Office and no programming. I then looked at 16 of the screenshots myself, as an exploring agent would.

| Layer | What ran | Found | Did not see, or got wrong |
| --- | --- | --- | --- |
| Rules on declarations | 383 commands, 92 view types and 53 settings of 49 fragments, in 7 seconds | 43 view types that no help page names; 10 icons that several fragments share; 14 settings and 6 agent commands without a description | Some are right as they are: a view of a result may need no help page |
| Every view opened | 43 commands of the View and Help menus at 1440 and 390 px, with accessibility rules, in about 3 minutes | None failed. Wrong roles in floating windows and in file panes (critical), controls nested in tabs, low contrast in Matrix, internal command names in the scripts’ grants | My own rule for unnamed buttons was wrong in all 4 views it reported: they are labelled choices |
| Screenshots read | 16 of 88 | See below | Not a full use case; the other threads do those |

Only reading the screens showed these:

- Matrix tells a visitor to run `pnpm matrix node` in a repository of ours.
- The first screen shows Markdown source to somebody who came with Office files.
- The help on a phone says to press Ctrl+P.
- File sync says that sharing is off, and offers no next step.
- Collections and Sites sit side by side under the same icon. A rule on declarations now finds this one.

**Findings come back.** The [audit of 28 December](2026-12-28-fragment-uis-review.md) reported controls nested in the dock’s tabs and counts that finding as fixed. The trial still finds them. Nothing in the tests watches for it, which is the reason for step 6.

By my own sorting of that audit’s 14 findings, general rules would catch 4, use cases as scripts another 4, and 6 need judgement.

## How the loop works

Each step uses something that the platform has, so little is new.

| Step | Uses today | New |
| --- | --- | --- |
| 1. Describe | The [use cases](https://github.com/statewalker/statewalker-platform/blob/claude/project-thread-jsdnfc/docs/use-cases.md): 20 goals, 8 stories, the people, each “Done when” with the command that proves it | Nothing |
| 2. Check | The repository tests of menus, help and places of views; the browser scenarios of each application | More rules on declarations; a run that opens every view; the use cases as scripts, one story at a time |
| 3. Explore | Cloud sessions started by the Monday routine; the five separate reviewers of the [site review](https://github.com/statewalker/statewalker-root/blob/main/docs/process/site-review.md) | A skill: start the application, play one person, record each step with a picture |
| 4. Judge | The severity scale of the use cases, the rules for issues | An agent that did not explore repeats each finding from its steps alone |
| 5. Fix | Tickets, tests first, the merge gate | Nothing |
| 6. Keep | The rule that a bug fix carries a test | The same rule for findings about the interface |

**Why a separate judge.** In a [study of 2025](https://arxiv.org/pdf/2510.17056), about 17 to 18 of 100 usability findings of an AI model were wrong, against 8 of 100 for human inspectors. Two models together found 70% of the known problems, one alone 41 to 43%. The study is small: one prototype and four inspectors. It still suggests two explorers per story, and never a fix from an unconfirmed finding.

**What is fixed without asking**

- A finding that blocks or misleads, once confirmed, becomes a pull request that merges by the usual gate.
- Findings that only slow a person down are collected into one pull request per fragment.
- A change of layout, of names that people know, or of what a feature does goes to you as a choice.
- After two failed attempts, the finding stays an issue with what was tried.
- A check is never weakened to pass. The list of known offenders may only get shorter.

**How we know that it works**

- Share of findings that the judge confirms. Below 80%, the explorer’s instructions change.
- Findings that return after a fix: none.
- Share of confirmed findings that ended as a check.
- Use cases that an agent finishes, and in how many steps.

## Order of work

Each part is useful alone, so the work can stop after any of them.

1. **Rules and the run over every view.** One pull request after the kitchen sink application is merged. It turns the trial into tests, with today’s offenders in a list.
2. **The first story as a script.** “The roof” crosses files, versions, search, members and synchronization. The other seven follow as their findings are fixed. The pattern comes from the work on agents (platform issue 911): its test carries out four use cases through commands alone, in about 10 seconds by its author’s measure.
3. **The skill and its process page** in statewalker-root, written from what the threads that explore by hand learn now.
4. **The weekly run.** Two stories a week, so that all eight are walked in a month, and a story sooner when a fragment in it changed.
5. **Later:** random exploration at night, then the fragment for authors of applications.

**Costs.** Parts 1 and 2 use CI time only. The run over the views took about 3 minutes here, most of it ten pages that each started their own host; one shared server would shorten it. Parts 3 and 4 use your Claude account. How much a story takes is not measured yet: the threads that walk the use cases now will tell.

**Open for you**

- [ ] Which system to build: the recommended loop, the programmed checks alone, or the fragment inside the platform first
- [ ] Whether the weekly run may start by itself, once parts 1 to 3 exist

## Sources

- The application tested: branch `claude/project-thread-ffj26j`, commit `9822ddd`, in Chromium with its host in the page.
- [Playwright test agents](https://playwright.dev/docs/test-agents)
- [Bombadil, introduction](https://antithesishq.github.io/bombadil/1-introduction.html)
- [Will AI also replace inspectors?](https://arxiv.org/pdf/2510.17056), the comparison of AI models and human inspectors
- [UXAgent](https://arxiv.org/html/2504.09407v3): 16 researchers found simulated users helpful for preparing studies, and did not think that they replace people
- [Deque on automated accessibility testing](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues): 57% of issues by volume, measured by the maker of the tool
