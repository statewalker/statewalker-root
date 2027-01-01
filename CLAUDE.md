# statewalker-root — agent instructions

The root project of the statewalker ecosystem. **Every development session starts here.** This
repository holds no product code: it holds the plan (GitHub issues), the knowledge (glossary, ADRs,
process docs, research), the shared agent skills (`.claude/skills/`), and the map of the projects
below. Code changes are committed in the project's own repository, never here.

The work is organized by **subject** ([`GLOSSARY-MAP.md`](GLOSSARY-MAP.md)):
- **`docs/`** is how we work: process, agents, cross-subject ADRs. It is also the home of the
  `process` subject.
- **`subjects/<s>/`** is what each subject builds: README, `adr/`, `research/`, `roadmap.md`,
  `handoffs/`.
- **Projects:** every project belongs to one subject (`subjects/subjects.json`).
- **State:** where each subject stands and what comes next is never in a file. Run
  `node tools/status.mjs` (`docs/process/subjects.md`).

## Start of every session — read only what the step needs

0. **Get the state:** `node tools/status.mjs <subject…>` for the subjects the request touches, or
   with no arguments when the human asks where things stand. Then read those subjects' `README.md`
   and the current handoff note of the ticket you will work (`docs/process/subjects.md` §3).
1. Read the ticket you were given and **claim it** (`docs/agents/issue-tracker.md`, "Claiming a
   ticket") before any other write. No ticket? Show the human the state of the subject they mean
   and the frontier, and ask which ticket to take (they can type `/ask-matt` to route the request).
   To add a subject or a project, follow `docs/process/subjects.md` §4 and §5.
2. Pick the ticket's route in `docs/process/README.md` §1, and follow "Start a session" (Cloud or
   Local) in `docs/process/sessions.md`. Read the other process docs when a step reaches them, not
   up front: the merge gate (`docs/process/merging.md`) before merging, `docs/process/handoffs.md`
   before writing a handoff, `docs/process/README.md` §3–§4 for cross-project changes and releases,
   `docs/agents/skill-overrides.md` before running a vendored skill, and `docs/process/sessions.md`
   ("Pull requests into this repository", "End a session") before opening the root pull request
   and before ending the session.
3. Get the projects the ticket touches, from `repos.json`:
   - **cloud**: work in the checkouts of the projects selected for the session (the harness clones
     them beside this repository; before the first commit in each, check `git branch
     --show-current` and, if it is not the session branch, `git checkout -b <session-branch>`);
     clone unselected public projects into
     `repos/<name>` (gitignored) for reading only, since pushes and API calls need the project
     selected or attached;
   - **local**: work in worktrees under `ws/<feature>/`; `repos/` holds clean clones that are
     never edited (`docs/process/sessions.md`).

   Read each project's own `CLAUDE.md` / `README.md` before changing it, and list its open
   deferred bugs; fix those in the code you touch in the same pull request when cheap
   (`docs/process/prevention.md`).

## Precedence

This file and `docs/` win over a project's own agent docs and over the vendored skills where they
disagree. In particular, **issues are placed by subject**, whatever a project's docs say: an issue
about one project alone (a bug, a design question, an improvement, a review follow-up, a health
review's finding) goes to **that project's tracker**; plans and the process go to
**`statewalker/statewalker-root`**: Wayfinder maps and their tickets, specs and the tickets they
break into (even for one project), `area:root` tickets, health-review record tickets and
escalations (`docs/agents/issue-tracker.md`).
The vendored-skill overrides in `docs/agents/skill-overrides.md` apply.

## Projects

All under `github.com/statewalker/<name>`. `repos.json` is the source of truth for which projects
exist and what each holds; each project's subject is in `subjects/subjects.json`
(`GLOSSARY-MAP.md` is its readable twin); dependency layers, inventory, apps and known problems
are in `docs/projects.md`. A project's published packages depend only on lower layers, so changes
land and release bottom-up. Private packages may reach sideways: cellb.dev's depend on
statewalker-knowledge and webrun-vcs, so cellb.dev must come after them. `statewalker-ci` holds the
shared CI workflows and release-planning scripts (`statewalker/.github` resolves to it).

Archived, do not change: `statewalker-content`, `statewalker-ai-legacy`, `umbrella` (its
repository-management tools now live in this repository's `tools/`). The private project
(statewalker-sites) must be selected for a cloud session even to read it.

`tools/` manages the projects from one machine, plain Node with no dependencies
(`tools/README.md`): `repos.mjs` (clone, pull, status, check against the organization), `ws.mjs`
(per-feature workspaces), `packages.mjs` (what is unpublished, what is behind npm, dependency
order).

**Package names** put the family first: `@statewalker/{family}.{domain}[.{aspect}]`. The platform's
libraries are family `core` (`core.sdk`, `core.host`), statewalker-fsm's `fsm` (`fsm.process`); `{domain}` is a hyphenated slug
(`app-runtime`, never `app.runtime`); `{aspect}` is one segment from a fixed list: none (headless,
React-free logic), `view` (renderer contracts without React), `view-react`/`view-shadcn` (renderers),
`browser`/`node`/`workerd` (platform halves; `core.shell.browser`, the page, may use React). The directory matches the unscoped name
(`packages/core.host.node`). A fragment's own package mirrors its id: `@statewalker/system.<name>`
for a core fragment (id `system.<name>`), `@statewalker/fragment.<name>` for another of ours (id
`org.statewalker.<name>`); every key it declares is `<fragment id>/<local key>`, and its `api.ts`
exports `ID`. Infrastructure libraries keep their family prefix (`webrun-*`, `vcs-*`, `httpeers-*`,
`indexer-*`, `shared-*`). Published `{domain}.{aspect}[.{modifier}]` names (`settings.view.react`)
keep theirs until their next release, and other projects keep that rule until they choose a family
([platform ADRs](subjects/platform/adr/2026-12-14-fragment-and-key-naming.md),
[library-package-families](subjects/platform/adr/2026-12-14-library-package-families.md)).

## StateWalker and SandClaw

Decided in ADR [blocks-sandclaw-and-managed-services](docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md):
**StateWalker** (`github.com/statewalker`) is the open technology blocks, published MIT; no code or
configuration for running managed services (billing, accounts, operations) goes into a
`statewalker` repository — the plans, tickets and research for the offer stay here, under subject
`product`. **SandClaw** (`github.com/sandclaw-ai`) is the open-source applications assembled from
published `@statewalker/*` packages, and the brand that sells managed services and on-premise
packages (`GLOSSARY.md`, "Product"); `sandclaw` and httpeers' PeerShare apps move there when their
ticket is worked. **What gets built** is decided by developers' measured interest in the showcase
prototypes (**promotion**), planned on the map
[statewalker-root#193](https://github.com/statewalker/statewalker-root/issues/193); the platform and
harness plans order their work by what it needs.

## Rules

- **Releases only through CI** (npm trusted publishing from each project's `ci.yml`): changesets
  open a "version packages" pull request, and merging it, through the merge gate like any other,
  publishes (`docs/process/README.md` §4). Never `npm publish` or `pnpm publish` by hand, from any
  machine: a publish outside the standard `publish` job is a release-path bypass, a critical
  finding. The one exception (a human creates a new package on npm, once): §4, "A new package".
- **Lower layers first.** A change spanning layers merges and releases bottom-up: the lower
  project's version pull request merges and publishes before the upper project moves to the new
  version (`docs/process/README.md` §3).
- **Code goes to the project's repository** as a pull request, one per repository, linked from
  the ticket; project pull requests reference a root ticket in full,
  `statewalker/statewalker-root#<n>` (a bare `#<n>` there points at the project's own issues), and
  a ticket in the same project as `#<n>`. Knowledge goes here, as a pull request (`docs/process/sessions.md`).
- **Before merging any pull request**, pass the merge gate in `docs/process/merging.md`,
  automatically: once CI is green, one separate reviewer agent reports only critical findings
  (the classes and evidence bar of `docs/process/review-rubric.md`) and high findings in the
  changed lines; you judge each one real or speculative; fix critical always, re-verified on the
  fix diff only, for at most three passes; fix high when cheap, otherwise file one follow-up issue
  in the pull request's own repository; post one record comment per pass; then **merge
  automatically** once no critical finding is open, every high finding is fixed or filed, and
  checks are green. Only the human, in their own message, overrides a critical finding. No
  exceptions: the version pull requests that publish pass the same gate.
- **Tests first.** A bug fix carries a regression test; new behaviour carries tests (`/tdd`).
- **Picking your own work:** escalated bug tickets before feature tickets, oldest first
  (`docs/process/prevention.md`).
- **Git guardrails.** `.claude/settings.json` runs a hook that refuses force-pushing `main`,
  `git reset --hard` and deleting branches. Never work around it; the human runs such commands
  themselves.
- **Do not create files that track state.** Tickets, maps, specs and progress are GitHub issues
  and issue comments, not files: `tools/status.mjs` reads them. Handoffs are dated, write-once
  notes in the subject's `handoffs/` (`subjects/<s>/handoffs/`, or `docs/handoffs/` for the process;
  rules in `docs/process/handoffs.md`), linked from a one-line comment on the ticket. Notes of
  finished work, or replaced ones, move unchanged to the sibling `handoffs.archive/`.
- **Checkpoint as you go.** Any session can be interrupted. At each milestone (pull request
  opened or merged, release, decision, child session, blocker), comment `Progress: …` on the
  ticket with links. Comment `Waiting on human: …` the moment the human is needed. File what is
  left as issues. A new session must be able to rebuild the state from GitHub and the root alone.
  Write a handoff note only for what issues can't hold (`docs/agents/issue-tracker.md`,
  "Checkpoints"; `docs/process/handoffs.md`).
- **Keep a copy of every page you show the human.** A plan, comparison or HTML prototype published
  on claude.ai is also committed here, in `subjects/<s>/pages/`, and pushed before the session ends
  (`docs/process/pages.md`).
- **Name every issue you ask the human about.** Wherever you ask the human something (a question
  in chat, a `Waiting on human:` comment, a decision sent to the orchestrating session), give each
  issue, pull request and option a one-line description beside its number:
  `statewalker-fsm#493 (where the original keeps its record of dependent runs)`, never a bare
  number. The human does not remember issues by number and must know what they are answering.
- **The root records only what continuation needs.** When a subject advances, update its root
  files only where a new session needs it to continue on its own: dated entry points, ADRs,
  research, a handoff note. Never repeat what the code, a project's docs or a ticket already holds
  (`docs/process/subjects.md` §6).
- **Every root issue has a subject:** a `subject:<s>` label on plans and standalone issues; a
  map's or spec's tickets inherit it (`docs/agents/issue-tracker.md`).

## Agent skills

### Issue tracker

GitHub issues, placed by subject (**Precedence** above): plans, Wayfinder maps, specs and the
process on `statewalker/statewalker-root`; an issue about one project alone in that project's
tracker. Always name the repository explicitly (`-R statewalker/<repo>`, or `owner`/`repo` in MCP
tools): sessions run inside project clones, where `gh` would otherwise pick the project.
Pull-request operations name the pull request's own repository. Before creating any issue, check
it is not already filed (update the existing one only if the new finding changes its scope). See
`docs/agents/issue-tracker.md`.

### Triage labels

The five default labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`,
`wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context by subject. `GLOSSARY-MAP.md` lists the subjects. `GLOSSARY.md` and `docs/adr/`
hold the terms and decisions that span subjects, and the process ones. `subjects/<s>/adr/` holds a
subject's own decisions, and each project keeps its own. See `docs/agents/domain.md`.

### Vendored skills

Which skills only a human can start, and where this repository overrides the vendored skills
(ADR file names, Wayfinder labels and research, `/implement-spec` claims, triage readiness,
handoffs, reviews): `docs/agents/skill-overrides.md`. Read it before running any of them.
