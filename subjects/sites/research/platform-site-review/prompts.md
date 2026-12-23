# Prompts of the platform site review

Each reviewer got the common part and its own. Paths name the session's checkouts.

## Common part

You review the documentation site of the StateWalker Platform (platform.statewalker.com), as one independent reviewer with one point of view. Read only: never edit files, push, or post to GitHub. Do not spawn sub-agents.

- Checkout: /home/user/statewalker-platform (main). Site configuration: site/site.json (navigation, which Markdown becomes which page). Concept pages: site/content/*.md. Repository Markdown rendered in place: docs/architecture.md (/parts/), docs/modules.md, docs/guide/, docs/reference/, packages|fragments|apps/*/README.md. Writing rules: docs/module-readme.md, docs/guide/WRITING.md, site/README.md ("Writing"). Built HTML: site/dist/.
- Glossary: /home/user/statewalker-root/GLOSSARY.md, and the platform terms in docs/guide/legend.md.
- The message every page should support: the platform is an isomorphic execution environment for rich applications, where features come to the context: people don't move their context from one application to another.
- Rules of the owner: READMEs describe the package (what it does, how to use it, examples, architecture) and never mention ADRs, tickets, pull requests or history. The site is for people: plain, concrete prose; the glossary's terms.
- Parts of READMEs between generated markers come from `pnpm run docs`: report the generator's source, not the output.
- If you see what looks like an unfixed security problem, put it under a separate heading "Private" and do not elaborate elsewhere.
- docs/reference/{core.sdk,http-api,run-time-loading}.md and fragments/org.statewalker.file-sync/README.md are being changed by an open pull request (617); mark findings there [617].

Output: write your findings to the file named below, as a Markdown table | # | severity (high: misleads a reader or breaks a task; medium: slows a reader; low: polish) | file:line | what is wrong, with the evidence | concrete fix, with the replacement text when it is prose |. Group a repeated problem as one row listing every place. Report real problems only, no praise, best first, at most 40 rows. Your final message: the counts per severity and the five most important findings, under 200 words.

## Coherence and organization

Point of view: COHERENCE AND ORGANIZATION. Write to /tmp/review/1-coherence.out.md.
Read site.json, every page of site/content, docs/architecture.md, docs/modules.md, docs/reference/README.md, docs/guide/README.md, and the first 40 lines of the other guide and reference pages, fragments/README.md, apps/README.md, README.md. Do the pages tell one story? Check how the sections are split, the order a newcomer reads them in, what the home page leads to, how a reader finds things (sidebar, previous/next, links between pages, "Next:" lines, search titles). Look for duplicated explanations (docs/platform-architecture.md against /architecture/ and /parts/; "Architecture" twice in the navigation; Build a fragment against the guide; home page card sets that repeat each other), orphan pages (Markdown on the site that nothing links to; docs/ files that no page renders), one thing under two names ("server half" / "server part", and so on), stale names, and statements that contradict each other between pages.

## Correctness, part A: concept pages, reference

Point of view: CONTENT CORRECTNESS, part A. Write to /tmp/review/2-correctness-a.out.md.
Check the claims of site/content/*.md, docs/architecture.md, docs/modules.md, README.md, docs/reference/*.md against the code (packages/*/src, fragments/*/src, apps/*, package.json scripts): API names and signatures, commands, paths, hosts, package names, counts ("six hosts", "three classes", "200 lines"), what each host supports, links, what is said to be planned or a prototype but exists, or the reverse. Known already, verify and include: docs/architecture.md says an adapter publishes a change; usually the server part announces it with emit(changed(...)).

## Correctness, part B: guide, READMEs

Point of view: CONTENT CORRECTNESS, part B. Write to /tmp/review/2-correctness-b.out.md.
Check docs/guide/*.md (all pages; also the status markers and docs/guide/README.md) against the code: API names and signatures, code snippets (each says which file it comes from: the lines must be there; compare them by script), commands (is the script there? does the port match?), file paths, status markers. Then, for packages|fragments|apps/*/README.md, check the hand-written parts of these by sampling the claims most likely to be wrong: commands to run, option names, file paths (check every path by script). Also list, by grep, every README that mentions an ADR, a ticket, a pull request, `statewalker-root#`, `#<number>` or history ("since", "used to", "was moved"), with line numbers. Known already, verify and include: docs/guide/08 calls archives and supervisors planned though they exist.

## Wording

Point of view: HUMANIZE. Write to /tmp/review/3-humanize.out.md.
First read /home/user/statewalker-root/.claude/skills/humanizer/SKILL.md in full and use it in its "review only" mode. Read as someone who reads on a phone and has not seen the platform. Scope: site/content/*.md, docs/architecture.md, docs/modules.md, docs/guide/README.md, 01 to 09, docs/reference/*.md, packages/*/README.md, fragments/README.md, apps/README.md, and a skim of ten fragment and app READMEs. Not docs/guide/10-for-agents.md (written for agents), not front matter `agentSummary`. Look for filler, hype, lists that say nothing, repeated summaries, staged contrasts, sentences too dense to follow (several parentheses, unexplained terms before their definition), paragraphs over about six lines on a phone, words a newcomer cannot know at that point. Give the exact old text and the exact new text for each row, so it can be applied by search and replace, and change no fact. Prefer the pages a newcomer reads first.

## Design

Point of view: UI AND UX. Write to /tmp/review/4-ui.out.md.
First read /home/user/statewalker-root/.claude/skills/ui-ux-pro-max/SKILL.md and its references/quick-reference.md (priorities 1, 2, 5, 6, 9); search it with its scripts/search.py when useful.
Full-page screenshots of every page are in /tmp/shots/out/<page with _ for />.<360|390|768|1440>.<light|dark>.jpg, and measurements in /tmp/shots/out/metrics.json (overflowing tables and code, small targets, visible h1s). Long ones must be cropped and scaled before you look at them (ImageMagick or python PIL, output to /tmp/shots/crops/); look at real pixels at 390 and 1440, light and dark, of at least: home, why, architecture, parts, runs-everywhere, elements, compared, build-a-fragment, demos, modules, one package, one fragment and one app README, guide, two guide pages, reference, one reference page, an API index and an API entry. The design is site/design/ (tokens.css, theme.css, components/). Site served at http://localhost:4400 (do not rebuild or restart it); Playwright is at /tmp/kit/node_modules/playwright (Node 24: /opt/node24/bin/node), for focus states, the phone menu, search and touch targets.
Judge: the hero, the cards (five cards leave one alone on a row), diagrams on a phone (readable? a way to enlarge them?) and in dark mode, wide tables on a phone, code blocks, header navigation (what is missing on a phone), sidebar length, the double title on guide pages, touch targets, contrast, focus rings, spacing, empty or broken areas, favicon. For each, name the file to change and give the CSS or markup.

## Live demos

Point of view: LIVE DEMOS. Write to /tmp/review/5-demos.out.md.
You are a developer who has never seen the platform, first on a phone (390x844, touch), then on a desktop (1440x900). Site served at http://localhost:4400 (do not rebuild or restart it). Use Playwright from /tmp/kit/node_modules/playwright with /opt/node24/bin/node, scripts and screenshots in /tmp/shots/demos/. Open every page with cells: /why/, /architecture/, /runs-everywhere/, /elements/, /demos/. Sources: site/content/*.md, site/lib/demos/, site/lib/tab-host.ts, site/lib/check.ts.
Use every control of every demo as a person would (tap, type, repeat, wrong input, remove then add again, reload), in light and dark. For each demo judge: does it say what it shows and what to do before it runs; is there a loading state, and how long until it is ready (measure); is the result visible next to its control without scrolling on the phone; is the output explained in words a newcomer understands (raw JSON, object ids); does it work on a phone (size, overflow, targets of at least 24px and preferably 44px); keyboard use, focus and screen-reader labels, live regions; console errors; what a failure or a page without JavaScript shows. The table's rows must name the demo.
