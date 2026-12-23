# The review of the platform's docs and site

Question: what stops a developer, on a phone or a desktop, from understanding and using the
StateWalker Platform through its docs and platform.statewalker.com, and how is such a review
repeated? Asked by [statewalker-root#975](https://github.com/statewalker/statewalker-root/issues/975).
Run on 2026-12-23. The procedure to repeat it is
[`docs/process/site-review.md`](../../../docs/process/site-review.md).

## Inputs

- statewalker-platform at d051be3, its site built with the published kit (755 pages).
- 436 full-page screenshots: every page at 390 and 1440 px, light and dark; the main ones at 360
  and 768 px too. Before and after, first screens: [before](platform-site-review/before.jpg),
  [after](platform-site-review/after.jpg).
- Skills: `humanizer` 5.0.2 (commit 772ddef05eaca885ea74a24eb3ff56c96a200a3b) and `ui-ux-pro-max`
  (commit 8b5fb8cac306bca82d2842e99231f3ff561955ef), both vendored in `.claude/skills/`.
- One reviewer agent per pass (two for correctness), read only, with
  [these prompts](platform-site-review/prompts.md).

## Findings

| Pass | High | Medium | Low | What it found most |
| --- | --- | --- | --- | --- |
| Coherence | 7 | 19 | 7 | one thing under two names, two pages called Architecture, pages the sidebar hid |
| Correctness, A and B | 15 | 43 | 15 | things called planned that exist, snippets that moved on, READMEs citing tickets and ADRs |
| Wording | 6 | 31 | 3 | dense sentences, terms used before they are explained |
| Design | 6 | 17 | 9 | no menu on a phone's home page, a cut comparison table, unreadable diagrams on a phone |
| Live demos | 6 | 21 | 5 | a page that scrolled away by itself, commands that hung, raw JSON, no loading state |

Every row is in [the findings](platform-site-review/findings.md). No reviewer reported a security
problem.

## Fixes

All in [statewalker-platform#621](https://github.com/statewalker/statewalker-platform/pull/621).
Two of them are tests, so the same defects cannot come back:

- `tests/guide-snippets.test.ts`: each line of code the guide and the home page quote is still in
  the file they name.
- `tests/readme-rules.test.ts`: no README names a ticket or an ADR, and an example that runs a
  fragment with a server part pairs the two.

`site/lib/check.ts` also fails when `/elements/` scrolls by itself, or when a demo's answer is
missing.

One name was chosen: a fragment's server code is its **server part** everywhere, as the guide
already said. The glossary said "server half"; it now follows the guide.

## Left out, and why

- [statewalker-platform#623](https://github.com/statewalker/statewalker-platform/issues/623), work
  larger than a fix: the length of the module map, two orphan documents, dark diagrams, pictures of
  the applications.
- [statewalker-platform#622](https://github.com/statewalker/statewalker-platform/issues/622), behaviour
  of fragments, not of the site: Enter in a view's field, two messages.
- [statewalker-knowledge#130](https://github.com/statewalker/statewalker-knowledge/issues/130), the site kit's cells: loading, no JavaScript,
  the Run button.
- Not tested: Safari, Firefox and a real screen reader. The container has Chromium only.

## What to do differently next time

- Write the quoted-code and README tests first: they find in seconds what took a reviewer most of
  its pass.
- Run the README examples, not only read them: several needed a change to run.
- Give the reviewers the list of files another open pull request is changing, so two sessions do not
  edit the same lines.
