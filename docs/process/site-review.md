# Reviewing a site

How to review a project's docs and site from several points of view, and fix what is found. First
run on the platform's site
([log](../../subjects/sites/research/platform-site-review.md)); written to be repeated on any
statewalker site. The audit of every site is
[statewalker-root#600](https://github.com/statewalker/statewalker-root/issues/600).

## 1. Prepare

1. Claim the ticket. Note the commit under review and the pull requests open on the same files.
2. Build the project's packages, then the site: `sw-site build site`. Run `sw-site check site`: its
   problems are the first findings.
3. Serve `site/dist` and photograph every page with Playwright: 390 and 1440 px, light and dark, and
   the main pages at 360 and 768 px. Record for each page its visible `h1`s, sideways overflow,
   tables and code wider than their box, and targets under 32 px. Keep these as "before".

## 2. Review: five passes, one reviewer each

Each pass is a separate read-only agent, so one point of view does not anchor another. Give each the
common prompt and its own ([the prompts used](../../subjects/sites/research/platform-site-review/prompts.md);
replace the paths and the message the pages should support).

| Pass | Looks at | Skill |
| --- | --- | --- |
| Coherence | one story, order, navigation, duplicates, orphans, one name per thing | none |
| Correctness | every claim, command, path and snippet against the code; split it when the docs are long | none |
| Wording | plain, specific prose, terms explained before use | `humanizer`, review only |
| Design | 360, 390, 768 and 1440 px, light and dark; tables, diagrams, menu, focus, targets | `ui-ux-pro-max`, review only |
| Live demos | every control of every demo, on a phone first; loading, errors, no JavaScript | none |

A finding is a table row: number, severity (high misleads a reader or breaks a task, medium slows a
reader, low is polish), file and line, evidence, and a fix concrete enough to apply. At most 40 rows
per pass, best first. A possible security problem goes to the human privately, never into the table.

## 3. Fix

1. Check each finding against the code before applying it. Fix in the order correctness, coherence,
   wording, design, demos: a sentence that is wrong should not be polished first.
2. Turn a finding that can come back into a test or a `site/lib/check.ts` step: quoted code, rules
   for READMEs, a demo's answer.
3. Run the examples the docs give.
4. A cause in the site kit goes to statewalker-knowledge. What is not cheap becomes an issue in the
   project that owns it, after the duplicate check.
5. Build, check and photograph again. Look at the same pages beside "before".
6. One pull request per project, through the [merge gate](merging.md).

## 4. Record

- One `Progress:` comment on the ticket per pass: counts, main findings, the pull request.
- A log in `subjects/sites/research/<site>-site-review.md`: commit, skills and versions, prompts,
  findings, fixes, what was left out and why, first screens before and after.
- Link the log from #600.
