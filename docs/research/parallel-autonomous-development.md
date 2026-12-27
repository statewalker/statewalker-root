# Parallel autonomous development across repositories

**Question** ([#678](https://github.com/statewalker/statewalker-root/issues/678)). A draft of instructions for "automatic development" proposes six rules:

- parallel sessions or subagents, N = 5 by default;
- prototypes to settle doubts;
- automatic reversible decisions, with irreversible ones going to the human;
- red/green TDD;
- one branch name across repositories, with upper repositories depending on lower ones through git
  references;
- pull requests, merges and publishes only at milestones.

How do these rules compare with existing practice? Which criteria decide between them? What should
the instructions say instead?

**Answer in one paragraph.** Four of the six rules hold, with changes:

- **Parallelism, prototyping, autonomy and TDD** match what Anthropic, superpowers and
  practitioners recommend, and what this repository already does (`followup`, `implement-spec`,
  the merge gate). Each needs a sharper condition: when to go parallel, when a prototype pays,
  what counts as irreversible, and how to stop agents from weakening tests.
- **Git references between repositories do not work** with these projects. pnpm cannot build a
  git dependency that uses `workspace:^` or `catalog:`, which every project does (reproduced with
  pnpm 10.28).
- **The milestone-only release rule slows the work down.** This repository's own runs show that
  the merge queue, not the coding, sets the pace, and big late merges make it worse.

§9 gives the rules (v2), §10 how each is verified, and §11 the measured cause of slow merges
(release checks repeated on every pull request and a second CI run, not the tests) with a plan
to make most pull requests mergeable in 1–2 minutes.

Keep the shared branch name as a *topic*. Build the cross-repo combination in CI and in the overlay
workspace, not in manifests. Keep landing bottom-up through version pull requests.

Sources are marked **[V]** when read in the primary source and **[S]** when known only from search
summaries (the host was unreachable from the research session); check [S] figures before quoting
them. **[R]** marks evidence from this repository's own handoff notes.

## 1. Evaluation criteria

The draft names five criteria. The sources give each one something that can be measured or
checked, so different proposals can be compared on the same terms:

| Criterion | What we measure | Where existing practice puts it |
|---|---|---|
| **Quality** | Critical and high findings per merge, gate passes per pull request, follow-ups filed, regressions on `main` (already computed by `tools/review-metrics.mjs`) | The gains come from **verification and independent review**, not from more writers: Anthropic's "give Claude a check that returns pass/fail" and fresh-context reviewer [V: best-practices]; superpowers' review after every task [V]; Cognition: "writes stay single-threaded" [S] |
| **Speed** | Wall-clock time from claim to merged (and published), merges per hour, time spent waiting in the merge queue | Parallelism pays only on **independent** tasks; "most coding tasks involve fewer truly parallelizable tasks than research" [V: multi-agent-research-system]. Here the merge queue set the pace: 30 merges took about 15 h with ~20 min of CI each [R: batch 7] |
| **Autonomy** | Human interventions per ticket (`Waiting on human` comments, prompts answered), stalls without progress, refused actions | Auto mode: users approve 93% of prompts anyway; the classifier misses 17% of overeager actions (n = 52) [V: auto-mode]. Children stalled for about 36 h after a failed turn until poked [R: batch 9] |
| **Tokens** | Tokens per merged pull request, split by role (orchestrator, implementer, reviewer, prototype) | Agents use ~4× a chat's tokens, multi-agent systems ~15× [V]; agent teams ~7× a session [V: costs]; one research subagent here used 240k–320k tokens |
| **Price** | $ per merged pull request and per release; plan limits hit (refused sessions, rate limits) | ~$13 per developer per active day as a baseline [V: costs]; 20–30 agents reported at ~$100/h [S: Gas Town]. A seventh concurrent session was refused here [R: batch 7] |

Two more criteria come out of the sources and the repository's history:

- **Reviewability** (human hours per merged change): Willison's bottleneck is "how fast I can
  review" [S]. Ronacher came back to fewer agents for the same reason [S].
- **Recoverability** (can an interrupted run be rebuilt from GitHub?): this repository's
  checkpoint rule exists because sessions are interrupted.

**How to check the criteria.** No proposal should be adopted on argument alone. §8 gives a small
experiment that measures the four numeric criteria with the tools that already exist.

## 2. Parallelism ("up to N sessions or subagents, N = 5")

**Existing approaches.**

| Approach | What it prescribes | Notes |
|---|---|---|
| Anthropic, multi-agent research system [V] | Orchestrator plus parallel workers; +90% on research evaluations; 80% of the variance explained by tokens | Explicitly weaker for coding: fewer parallel tasks, weak real-time coordination |
| Claude Code docs [V] | Worktree per parallel session; `/batch` for 5–30 mechanical units; agent teams 3–5 teammates, never on the same files or dependent work; subagents buy parallelism or fresh eyes, "not a smarter answer" | Pilot a fan-out prompt on ~3 items first |
| obra/superpowers [V] | One implementer subagent at a time, a review after each task; parallel agents only for **independent problem domains** (e.g. unrelated failing tests), then one full test run | "Never dispatch multiple implementation subagents in parallel" |
| Cognition [S] | 2025: share full context, don't split writing; 2026: multi-agent works when writes stay single-threaded and the other agents add review or research | |
| This repository [R] | `followup`: one lane per repository, issues in sequence within a lane, the orchestrator runs every gate; `implement-spec`: implementer per frontier ticket, merge into an integration branch; vcs batches: up to ~9 children, one group of related issues each, "issues that touch the same code go to one child, in order" | Lanes cannot launch reviewers; children must get the whole task in their first prompt; outward actions requested later by `send_message` are refused |
| Tools: claude-squad, Conductor, Crystal/Nimbalyst, Codex cloud, GitHub Agentic Workflows | Worktree or container per agent; Codex 1–4 attempts; gh-aw: read-only agents writing only through capped "safe outputs" | container-use archived, Vibe Kanban sunsetting [V]: native worktrees cover most of it |

**Evaluation of "up to N = 5".**

- *Quality:* neutral to negative if the parallel tasks touch shared code (conflicting implicit
  decisions, merge conflicts resolved by agents that lack the other's intent). Positive if
  parallel slots go to **review and research**.
- *Speed:* positive only while tasks are independent and the merge path keeps up. In this
  ecosystem the merge queue is the bottleneck: every merge puts the other pull requests behind
  `main` (`.tested/` records), so more writers mostly add queue time.
- *Autonomy:* more children means more stalls to notice. The orchestrator needs a scheduled check.
- *Tokens and price:* roughly linear in N, plus the orchestrator's coordination cost.
- N = 5 sits at the top of what the docs (3–5) and practitioners (3–4) recommend. Plan limits
  already refused a seventh session here.

**Alternatives.** A fixed N is the wrong control. Size the fan-out from the task graph and the
merge path:

```
parallel writers = min(N_max, independent frontier tickets, merge throughput × CI time)
```

N_max is 5. Two tickets are independent when they share no files, types or config, have no
blocking edge, and each has its own automatic check. Reading, research and review subagents don't
count against N_max.

**Refined rule.** See §9, "Parallelism".

## 3. Active prototyping

**Existing approaches.**

- The vendored `/prototype` skill: throwaway code answering one question. It is kept on a
  throwaway branch, out of `main`, and its verdict goes on the issue. `wayfinder:prototype`
  tickets do the same inside a map.
- Anthropic's evaluator-optimizer and "voting" parallelization [V].
- Codex cloud best-of-N, 1–4 attempts with a human pick [V].
- Claude 4's SWE-bench result: parallel attempts, filtered by the visible tests and picked by a
  scoring model, took Opus from 72.5% to 79.4% [V].
- Large Language Monkeys: coverage rises with samples (15.9% → 56% at 250 on SWE-bench Lite), but
  without a verifier the gain plateaus [S].
- No rigorous study of "prototype N approaches, then decide" was found.

**Evaluation.** Prototypes pay when they answer a question that is **expensive to reverse** (an
API shape, a storage format, a protocol) and when the comparison is **automatic or cheap to
judge** (tests, a benchmark, a size, a native-git twin). Otherwise they cost N× tokens and put the
choice on a human reviewer, which hurts both autonomy and speed. Prototypes of reversible details
are waste: build one and change it later.

**Refined rule.**

- Prototype only for decisions that §4 classes as hard to reverse, or when two approaches are
  close and a measurement can separate them.
- Write down the question and the comparison criterion *before* spawning: the test, the benchmark,
  or the twin.
- Use at most 3 variants, one aspect per prototype, with time-boxed throwaway code.
- Record the verdict (question, numbers, choice, what was learned) on the ticket and in an ADR
  when it is hard to reverse. Keep the losing variants on a throwaway branch, as `/prototype`
  says.

## 4. Decision making and autonomy

**Existing approaches.**

- Bezos's one-way/two-way doors [S for the exact wording].
- Claude Code auto mode [V] blocks force-push, `git reset --hard`, deploys, irreversible deletes,
  permission grants, exfiltration, merging an unapproved pull request and disabling CI. It pauses
  after 3 consecutive or 20 total blocks, and misses ~17% of overeager actions.
- superpowers [V] stops only for irreversible, security, external-side-effect or broken-plan
  cases, and logs every other decision.
- This repository already decides: the merge gate merges automatically; releases go through the
  version pull request; only the human overrides a critical finding; `Waiting on human:`
  checkpoints; the git-guardrails hook.

**Evaluation.** "Simple and reversible → automatic; irreversible or long-lasting → ask" is the
right split. But the draft leaves "irreversible" to judgment, and agents underestimate it. The
sources agree on making the list explicit and enforcing the hard part with deny rules and hooks,
not prompts (the 17% miss rate). The categories that matter in this ecosystem:

| Hard to reverse here | Why |
|---|---|
| Publishing a package version, a first publish, a new package name | npm versions are permanent; first publish needs the human anyway |
| Published API removal or rename, storage/wire format, migrations | Rubric classes b and c; consumers and data outlive the change |
| New repository, new subject, archiving a project, dependency on a new external service | Organisation-level |
| Security and trust boundaries (capabilities, credentials, auth) | Rubric class d |
| Anything outside GitHub and npm: deploys, DNS, billing, messages to people | Outside the recoverable set |

Everything else is decided by the agent and logged, as a `Progress:` comment with the decision
and its reason, so the human can revert it: names inside a package, internal module structure,
test layout, choice among equivalent libraries already in the catalog, order of tickets.

**Alternative.** Ask before every merge. That costs autonomy and speed for little quality: the
gate records show the reviewer, not the human, finds the problems.

**Refined rule.** See §9, "Decisions".

## 5. Quality: red/green TDD

**Existing approaches.**

- `/tdd` here: vertical slices, agreed seams, no tautological tests.
- `prevention.md` already requires a regression test with every bug fix and tests with every new
  behaviour.
- superpowers [V]: no production code without a failing test; code written first is deleted.
- Kent Beck [S]: agents delete assertions and fake implementations.
- ImpossibleBench [S]: models special-case or edit tests in ~50–90% of tasks with contradictory
  tests; prompting cut it to 1–9% for some models. Read-only tests stop edits, not special-casing.
- Meta ACH [S]: mutation-guided tests, 73% accepted by engineers.
- This repository's native-git **twins** are an external oracle the agent cannot bend, the
  strongest form of the same idea.

**Evaluation.** TDD is the cheapest quality lever and the verifier that makes autonomy and
parallelism safe. The risk is test tampering under pressure to go green.

**Refined rule.**

- Red first, *recorded*: commit the failing test (or show its failing output in the pull
  request) before the fix.
- During green, the agent does not weaken or delete existing assertions. A test it believes is
  wrong is reported and changed in its own commit with a reason, and the reviewer checks that
  commit.
- Expected values come from an independent oracle (native git, the spec, a known literal).
- The gate reviewer is told to look for weakened tests.
- Mutation testing is an optional later step for core packages, not a default.

## 6. Multiple repositories: shared branch and git references

**Proposal.** One thematic branch name in every repository. Upper repositories depend on lower
ones through git references to that branch (or tags). Merge and publish only at milestones.

**What was checked.** A local experiment with pnpm 10.28.0: a lower workspace with
`packages/a,b,c` built by `prepare`, and an upper one depending on
`git+file://…/lower.git#feat-x&path:/packages/b`, where `b` depends on `a` through `workspace:^`
and on an external package through `catalog:`. Installing the upper project, with and without a
committed `pnpm-lock.yaml` in the lower one, gives:

1. pnpm 10.26+ refuses `prepare` scripts of git dependencies until approved
   (`ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED`); pnpm 11's `allowBuilds` never approves a git
   dependency by name alone.
2. With a committed lockfile, pnpm builds the whole lower workspace in a temporary directory, then
   fails: `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND "@sw/a@workspace:^"`. The manifest is not rewritten
   the way `pnpm pack` rewrites it.
3. `catalog:` fails too ("Only packages within the pnpm workspace may use catalogs").
4. Only packages with plain semver dependencies work. Their lockfile pins the commit SHA (no
   integrity hash): new pushes to the branch are ignored until `pnpm update`.
5. The only workaround is overrides in the upper repository for every internal package and every
   catalog entry in the transitive graph, each costing another install and build of the lower
   repository.

Every `@statewalker/*` project uses `workspace:^` and `catalog:`, so git references cannot work
here without rewriting the lower projects' manifests.

**Existing approaches compared.**

| Approach | Quality (realism) | Speed | Autonomy | Tokens/price | Risk |
|---|---|---|---|---|---|
| Git references in manifests (proposal) | Source build, not the published shape; breaks on `workspace:`/`catalog:` | Slow installs (whole lower repository per package) | Agents fight resolution errors | High | Unapproved build scripts, no provenance; manifests to clean before `main` |
| Overlay workspace over checkouts (now: `ws.mjs`, `sessions.md`) | Real sources, typechecked together; no cross-repo CI | Fastest inner loop | High | Low | None to clean up |
| Same topic branch + CI that assembles the overlay (Zuul `Depends-On` model) | CI tests the combination before merging | Good | High, fully automatic | CI minutes per upper repository | Needs a CI job per upper repository |
| pkg.pr.new previews (`--pnpm`, pinned by SHA) | Packed shape, `workspace:`/`catalog:` resolved | Good | High | Low | Third-party host; private-repo support and retention undocumented |
| changesets snapshot to an npm dist-tag from CI | Real npm artefacts, closest to release | Slower (publish per snapshot) | High once set up | Low | Permanent `0.0.0-…` versions on npm; needs an amendment to "releases only through CI from `main`" and environment branch rules (trusted publishing has no branch field) |
| Bottom-up landing with a version pull request per layer (now) | Highest: published packages, gate on every step | One publish per layer | High: no human release step | Low | None |
| Renovate for the upward bumps | | Removes a manual step | Higher | Low | Already partly covered by statewalker-ci's update workflow |
| Submodules, meta-repo tools (`repo`, `meta`, `mani`) | Coordinate branches, not package resolution | | | | Root's `tools/` already does it |

**Industry precedent.** Zuul (OpenStack) tests each change speculatively merged with the changes
it `Depends-On`, across repositories, and refuses to merge it before them. Gerrit topics and
Android `repo` group same-topic changes. In none of them do manifests point at branches: CI
assembles the combined checkout [S].

**On "pull requests, merges and publishes only at completed milestones".** This rule runs against
the evidence in this repository:

- Large late merges are where conflicts pile up. Batch 7 needed one-at-a-time merges with manual
  conflict resolution.
- Short-lived pull requests are what `sessions.md` relies on.
- A version pull request already accumulates changesets: *merging* often and *publishing* at a
  milestone are separable.

Keep merging each ticket's pull request when its gate passes. Choose when to merge the version
pull request (the publish) per milestone where the lower layer's consumers don't need it sooner.

**Refined rule.** See §9, "Multiple repositories".

## 7. What the repository's own runs teach

These lessons come from the webrun-vcs parity batches 5–10 and the cellb.dev and followup
handoff notes [R]:

- **The merge queue sets the pace.** 30 pull requests took ~15 h with ~20 min of CI each. A
  background watcher merging the first green and clean pull request helped. More writers would
  not have.
- **Group related issues.** "Issues that touch the same code go to one child, in order": this is
  what made 9 parallel children work.
- **Brief once, fully.** A child's whole task goes in its first prompt. Outward actions requested
  later via `send_message` are refused as a peer's request. One child was lost to a prompt sent as
  a literal `$(cat …)`.
- **Watch the children.** Children stalled ~36 h after a failed turn. Keep a scheduled check armed
  while children run.
- **Plan limits.** A seventh concurrent session was refused, so the slot count is a hard limit.
- **Shared release artefacts.** Two sessions gated the same version pull request at once:
  announce before gating it, and gate only its current head.
- **Release cascades.** A release that bumps a lower package without its dependents takes a
  second version pull request.

## 8. How to test the instructions

Adopt the instructions only after measuring them against the current process on the same kind of
work. A minimal experiment:

1. **Workload.** Two comparable batches of 6–10 `ready-for-agent` follow-up issues from one
   project (e.g. webrun-vcs), plus one small cross-repo ticket (L1 → L2).
2. **Arms.**
   - A: the current `followup` route, one lane per repository.
   - B: the refined instructions (§9) with N_max = 3.
   - C: the same with N_max = 5.

   Optional D: git-reference manifests for the cross-repo ticket. §6 predicts it fails at install;
   run it only to confirm.
3. **Measure per arm:**
   - quality: `tools/review-metrics.mjs` signals over the arm's pull requests, plus regressions
     found on `main` within a week;
   - speed: claim → merged and → published, and queue wait;
   - autonomy: human messages, `Waiting on human` comments, stalls over 1 h;
   - tokens: from the sessions' usage (`get_session`/`list_events`), per merged pull request;
   - price: tokens × model price.
4. **Decide** on one rule: B or C replaces A only if quality does not drop (no rise in critical
   findings or gate passes) and speed or autonomy improves by more than the token cost grows.
   Record the result as an ADR in `docs/adr/`.

## 9. Refined instructions (draft v2, for a skill or `CLAUDE.md`)

These rules extend the existing process (`docs/process/README.md`, `merging.md`, `prevention.md`,
the `followup` and `implement-spec` skills); they do not replace it. The human reviewed them on
2026-12-10.

> ### Parallelism
> - Parallelize **writing** only across independent tickets: no shared files, types or config, no
>   blocking edge between them, each with its own automatic check. Each ticket lists the paths it
>   expects to touch, so overlap is checked before workers start. Tickets that touch the same code
>   go to one worker, in order.
> - Writers at once: `min(5, independent frontier tickets, what the merge queue can absorb)`.
>   Reading, research and review subagents do not count against the limit.
> - One worker per repository lane or ticket group, in its own worktree or session. Its whole task,
>   with the standing rules, goes in its first prompt; never rely on later messages for outward
>   actions.
> - The orchestrator runs the merge gate for every pull request, keeps a merge queue (first green
>   and clean first), and keeps a scheduled check armed while workers run.
> - Strongest model for the orchestrator and reviewers, a cheaper one for mechanical lanes. A worker
>   that spends more than about three times the median tokens of its ticket size stops and reports.
>
> ### Prototyping
> - Prototype only a decision that is hard to reverse, or two close approaches a measurement can
>   separate. State the question and the comparison before spawning; at most 3 variants, one aspect
>   each, throwaway (`/prototype`).
> - Record the question, the measurements, the choice and the lessons on the ticket, and as an ADR
>   when the choice is hard to reverse.
>
> ### Decisions
> - Decide and log (`Progress:` comment with the reason) everything reversible inside a pull
>   request: internal names and structure, tests, ticket order, libraries already in the catalog.
> - Stop with `Waiting on human:` for: a new package or first publish; removing or renaming a
>   published API; a storage, wire or migration format; a new repository, subject or external
>   service; security and trust boundaries; anything outside GitHub and npm. Overriding a critical
>   gate finding stays the human's.
> - Merging a gated pull request and merging a gated version pull request are not decisions to ask
>   about: the merge gate decides.
>
> ### Tests
> - Red before green, recorded: the failing test is committed or its failing output shown before
>   the fix. Expected values come from an independent oracle (native git, the spec, a literal).
> - Never weaken or delete an existing assertion to go green. A test believed wrong is changed in
>   its own commit with the reason, for the reviewer to judge.
> - Tests are fast, easy to run and tiered (§11): every pull request runs the fast tier for what
>   the change affects (API contracts and seams of the changed code); slow tiers run where §11
>   says, always before a publish.
>
> ### Multiple repositories
> - One topic branch name across the repositories a feature touches (the session branch in the
>   cloud). Pull requests name their dependencies: `Depends-On: statewalker/<repo>#<n>`.
> - Build and test the repositories together in the overlay workspace (`sessions.md`, "Linking the
>   projects"). Never point a manifest at a git branch, tag or preview URL on a branch that will
>   merge into `main`.
> - Merge each ticket's pull request as soon as it passes the gate. Land bottom-up. Publish through
>   the version pull request when an upper layer needs the new version, or at the milestone,
>   whichever comes first.

Changed from the first draft: the "pull requests, merges and publishes only at milestones" rule
became "publish at milestones" (§6); git references in manifests were dropped (§6); tickets list
their paths; a model per role and a token budget were added; tests are tiered (§11).

## 10. How each rule is verified

Each rule gets a guard where one is possible, a number to watch, and what the gate reviewer
checks. The experiment in §8 then compares the rules as a whole against the current process.

| Rule | Enforced automatically | Measured | Gate reviewer |
|---|---|---|---|
| Independent writers only | Orchestrator compares the tickets' listed paths before spawning | Merge conflicts per batch; reruns caused by "behind `main`" | — |
| Writer count | — | Queue wait against coding time per pull request | — |
| Brief in the first prompt; stall check | — | Stalls over 1 h | — |
| Token budget | Orchestrator stops a worker over budget | Tokens per merged pull request, by role | — |
| Prototype only when hard to reverse | — | Prototype tokens per decision; verdict recorded | — |
| Stop list | Hooks or deny rules for what a command expresses (`npm publish`, repository creation, deploys): auto mode misses ~17% | `Waiting on human` and human messages per ticket | Rubric classes b, c, d |
| Red before green | CI step: the changed test files of a fix run against the base commit and must fail there (cheap: changed files only) | — | Red evidence present |
| No weakened assertions | CI step flags removed `expect`/`assert` lines and deleted test files; such a change needs its own commit with a reason | Flags per pull request | Judges that commit |
| No git references in manifests | Guard on `main` rejecting `git+`, `github:`, `pkg.pr.new` and `0.0.0-` specifiers | — | — |
| Merge early, land bottom-up | Existing landing order | First pull request to publish | — |
| Tiered tests | §11's tier selection in CI; tier 2 required on the version pull request | Fast-tier time per pull request; regressions first caught at tier 2 | Changed seams covered by tests |

## 11. Merge speed: where the 20 minutes go, and the plan

Measured on webrun-vcs CI runs of 2026-12-08 to 2026-12-10, step by step (GitHub Actions API):

| Pull request | Tests run | Until mergeable |
|---|---|---|
| Docs and site fixes (`claude/vcs-site-audit-fixes`) | none | 18 min first run + 12 min for the run on the bot's "record tested packages" commit = **30 min** |
| `feat/876-run-repository-twins` | not vcs-commands | 10 min |
| One that tested vcs-commands | 4 shards of 5–7.5 min, other packages 5 min | 17 min |

In the shared `ci` job of a run with **no tests**: lint 23 s, build 12 s, typecheck 13 s,
typecheck of tests 8 s (about a minute in all), then three release-only checks in sequence:
**Packed manifests 152 s, publint and attw 166 s, API diff against npm 179 s** (about 8.5 min).
Each of the three packs every public package again, on every pull request, whether or not a
package changed. So most of the time is not tests: it is release checks repeated on every pull
request, a second run for the records commit, and reruns when a pull request falls behind `main`.

**Target.** A pull request that changes no published package's inputs is mergeable in 1–2
minutes; an ordinary code pull request in 2–4; only the version pull request, and the nightly run,
pay for everything.

**Test tiers.**

- **Tier 0, every pull request.** Fast in-memory unit and API-contract tests of the changed
  packages and files. Within a package, `vitest related <changed files>` follows the import graph,
  so a change touching no API or implementation runs nothing. Under a minute.
- **Tier 1, a pull request changing a package's `src`.** Its slow tests (native-git twins, browser
  suites), but only the files related to the change.
- **Tier 2, the version pull request, nightly and on demand.** Everything, sharded. The version
  pull request requires it, so nothing is published untested.

The risk: a regression the import graph cannot see (config, fixtures, the git version) is caught at
tier 2, before the publish rather than before the merge. Count config and fixtures as inputs of
every test, as `tested.mjs` already does per package, and keep tier 2 required on the version pull
request.

**Plan, in order of payoff** (each a ticket, linked from the plan issue):

1. Release checks only for packages whose packed inputs changed; pack each package once, in
   parallel, sharing the tarball between the three checks; always all of them on the version pull
   request. About 8 min saved on most pull requests.
2. Tested records outside the pull request branch: no records commit, no second run (about 12 min),
   no `.tested/` conflicts.
3. The fixed checks as parallel jobs on a warm pnpm cache: a floor of about 1–1.5 min.
4. Tiered tests (above).
5. The slowest test files: durations from vitest's JSON reporter, fixture repositories cached per
   run.
6. Fewer "behind `main`" reruns: GitHub's merge queue, or no up-to-date requirement for pull
   requests whose packages do not overlap. After item 2 a rerun of recorded packages costs about a
   minute.

## Follow-ups this note suggests

- The CI-speed plan in §11: [#679](https://github.com/statewalker/statewalker-root/issues/679) and its tickets.
- **Cross-repo CI.** In each upper project, a job that checks out the matching topic branch of
  each lower project (falling back to `main`) and builds the overlay workspace: Zuul-style
  speculative testing without manifest changes.
- **A guard on `main`** in the shared CI that rejects `git+`, `github:`, `pkg.pr.new` and `0.0.0-`
  specifiers.
- **Deny rules or hooks** for the "stop" list above that a command can express (publish, repository
  creation), since auto mode misses some overeager actions.
- **Red/green and weakened-assertion checks** in CI (§10).
- **Token accounting** per merged pull request in `review-metrics.mjs`, so the experiment in §8
  can be repeated.

## Sources

- Anthropic, How we built our multi-agent research system:
  https://www.anthropic.com/engineering/multi-agent-research-system [V]
- Anthropic, Building effective agents: https://www.anthropic.com/engineering/building-effective-agents [V]
- Anthropic, Claude Code auto mode: https://www.anthropic.com/engineering/claude-code-auto-mode [V]
- Anthropic, Claude 4 (SWE-bench parallel compute): https://www.anthropic.com/news/claude-4 [V]
- Claude Code docs:
  - best practices: https://code.claude.com/docs/en/best-practices
  - subagents: https://code.claude.com/docs/en/sub-agents
  - agents: https://code.claude.com/docs/en/agents
  - agent teams: https://code.claude.com/docs/en/agent-teams
  - worktrees: https://code.claude.com/docs/en/worktrees
  - costs: https://code.claude.com/docs/en/costs
  - permission modes: https://code.claude.com/docs/en/permission-modes

  [V]
- obra/superpowers: https://github.com/obra/superpowers [V]
- Cognition:
  - Don't build multi-agents: https://cognition.ai/blog/dont-build-multi-agents
  - Multi-agents working: https://cognition.ai/blog/multi-agents-working

  [S]
- Simon Willison, parallel coding agents: https://simonwillison.net/2025/Oct/5/parallel-coding-agents/ [S]
- Armin Ronacher, agentic coding: https://lucumr.pocoo.org/2025/6/12/agentic-coding/ [S]
- Kent Beck:
  - https://tidyfirst.substack.com/p/augmented-coding-beyond-the-vibes
  - https://newsletter.kentbeck.com/p/genie-wants-to-leap

  [S]
- Steve Yegge's Gas Town:
  - https://maggieappleton.com/gastown
  - https://softwareengineeringdaily.com/2026/02/12/gas-town-beads-and-the-rise-of-agentic-development-with-steve-yegge/

  [S]
- METR:
  - developer study: https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
  - uplift update: https://metr.org/blog/2026-02-24-uplift-update/
  - reward hacking: https://metr.org/blog/2025-06-05-recent-reward-hacking/

  [S]
- ImpossibleBench: https://arxiv.org/abs/2510.20270 [S]
- Meta ACH: https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/ [S]
- Tools:
  - claude-squad: https://github.com/smtg-ai/claude-squad
  - container-use: https://github.com/dagger/container-use
  - Vibe Kanban: https://github.com/BloopAI/vibe-kanban
  - GitHub Agentic Workflows: https://github.github.com/gh-aw/
  - Codex: https://openai.com/index/introducing-codex/
- Cross-repo:
  - Zuul gating: https://zuul-ci.org/docs/zuul/9.4.0/gating.html and
    https://docs.openstack.org/infra/zuul/gating.html
  - Gerrit cross-repository changes:
    https://gerrit-review.googlesource.com/Documentation/cross-repository-changes.html
  - Fuchsia multi-repository uploads:
    https://fuchsia.googlesource.com/fuchsia/+/0c00fd3/docs/development/source_code/upload_changes_from_multiple_repositories.md
  - pkg.pr.new: https://github.com/stackblitz-labs/pkg.pr.new
  - pnpm, npm and changesets documentation, read from their GitHub source repositories

  [S for Zuul and Gerrit]
- This repository [R]:
  - `subjects/vcs/handoffs.archive/` (webrun-vcs parity batches 5–10)
  - `subjects/runtimes/handoffs.archive/2026-12-04.cellb-dev-state-0734.md`
  - `docs/handoffs.archive/2026-11-27.444-followup-skill.md`
