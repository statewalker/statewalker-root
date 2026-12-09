# How does Craft Anything go from observing software to rebuilding it?

Asked by the human in a session on 2026-12-06 (no ticket). Source read: the repository
`storytold/craft-anything` at `bb3209f` (2026-12-04, version 0.7.0), mainly
`crates/ai/src/rebuild/`. The product page, getartcraft.com/apps/craft-anything, could not be
reached from the sandbox (DNS refused), so nothing here comes from it. Statements marked
**(inference)** are this note's own reasoning.

## Question

How does Craft Anything (ArtCraft's "see how any software works, then build your own") go from
observing a target to a specification and an implementation? What are its specification and task
formats, how is a build tested, and how does the improvement loop work?

## Short answer

- It is an **orchestrator around an external coding agent**, not a code generator: a pure-Rust
  engine (desktop app in egui, a CLI and an MCP server, about 320 tools) studies the target,
  hands a brief to a coding agent (Claude Code first, others through ACP), checks the result
  against the original with its own tools, and sends the measured differences back.
- The loop is **Study → Build → Check → Refine → Ready**, in one worker
  (`rebuild/mod.rs`, `Worker::run`).
- There is **no separate specification document**. The spec is (1) the recorded evidence of the
  original (`capture/`, with measured design tokens and layouts), (2) a prompt assembled from
  data tables, (3) machine-checked **contracts** the build must meet (`--screenshot`,
  `--self-test`, `mechanics.json`), and (4) a ledger of unknowns.
- **The original is the oracle**: the build is measured by the same instruments as the original,
  and a check is good enough only with no unknowns, every claim passing and similarity of at least
  90%.
- The loop stops by rule: good enough, 6 refinements, 2 builder turns that changed nothing,
  10 non-working check rounds, or a spending limit.

## Findings

### The product

- Made by ArtCraft (bundle id `ai.storyteller.*`), MIT or Apache-2.0, "early alpha"; one of about
  16 "Craft" apps sharing `storytold/craft-libs`. A managed paid tier is next on its roadmap.
- Builders: Claude Code (the person's own signed-in `claude`), Copilot, Grok, Kimi and other ACP
  agents; an API-key mode exists but its status says it has never run live.
- Two modes: **Clean room** (default) uses only what a visitor or user sees, refusing tools that
  look inside; the README says it is "not an operating-system sandbox". **Deep** reads the
  original's code and files (built-in decompiler, optionally Ghidra).

### Study: observation

`rebuild/study.rs` records the target into the project's `capture/`:

- **Website**: opened in a private browser and captured at three widths: `screenshot-<w>.png`,
  `noise-<w>.png` (parts that change by themselves, left out of comparisons), `capture.json`
  (design tokens: colours, fonts, spacing, content widths; the layout measured per width:
  padding, gap, items per row; an outline with positions, headings, links, forms, visible text),
  `routes/` for other pages, opened menus and tabs as states, and a `.har` network recording a
  tool turns into a stand-in backend. Deep adds the HTML and a `how-it-works.md` (JavaScript
  modules, routes, requests, ten seconds of the start page's activity).
- **Program or game**: a static first look (`capture/README.md`); with consent, runtime study: a
  window picture, its control tree (`ui-tree.json`), console runs (`runs/`).

### The specification

1. **The brief** (`rebuild/brief.rs`, `brief()`): the request, the target, a description of the
   capture, the kind's goal (`TargetKind`: website, app, game, in `kinds/mod.rs`), the stack's
   steps from a data table (`stacks.toml`), a fixed five-step "How to work" and a `RULES` block
   (change only `app/`; don't copy logos or text; ask only about choices that change the result;
   never start dev servers; end with a 3-5 sentence summary). It says to take values "from
   capture.json as exact values": the measurements are the requirements.
2. **Contracts**, each checked by code:
   - `--screenshot <file.png>` (apps, games): draw about 120 frames, save the window, exit.
   - `--self-test <file.json>` (games): play the core loop with scripted input and report
     `{"version":1,"steps":[{"step":"move","passed":true,"detail":"walked 3.1 m"},…]}` for
     `move`, `act`, `hud`.
   - `app/mechanics.json` and `MECHANICS.md` (Deep): every gameplay value with a `source` (a
     function address, a file, an evidence id) or `"estimated": true`. Schemas in
     `docs/schemas/`.
3. **Unknowns** (`core_unknown_add`): question, probes that would settle it, severity; closed
   with a resolution and evidence ids. "Missing evidence is never proof."
4. **Evidence records** (`crates/evidence`): every tool result is content-addressed (SHA-256 of
   canonical JSON) with a confidence (Observed, Derived, Inferred), an authority, limitations and
   coverage.

### Tasks and state

- The builder keeps a 3-7 step TodoWrite checklist in plain words, shown live.
- For investigation alone, the MCP skill (`crates/setup/src/skill.md`) asks for a brief, a plan
  (todo, doing, done, blocked), hypotheses with predictions, findings tied to evidence ids and a
  handoff note.
- Questions and approvals go through a file inbox (`core_person_ask`, `core_action_approve`):
  edits outside `app/` and command kinds not seen before in the project ask the person.
- A project folder holds `craft.json` (request, target, status, every check result),
  `capture/`, `app/`, `checks/round-N/`, `investigation.cany/` and `inbox/`.

### Checks: testing the build

Each check returns a `CheckResult` (`crates/engine/src/workspace.rs`): `passed`, `similarity`,
`unknowns` and `claims`. `good()` requires all four: it works, no unknowns, every claim passes,
similarity at least the bar (90). Checks run in order and the first failure stops the rest; WASM
plugins can add checks. The builder can run the same checks mid-turn (`rebuild_check`).

| Kind | Checks |
|---|---|
| Website | `WebVisualCheck`: serve `app/dist` on loopback, capture it the same way at the same widths and routes, compare pictures (`web_pixels_compare`: layout similarity and SSIM averaged, noise masked), plus structure likeness, exact design differences, text overlap with missing headings and words, the requested language, accessibility floor claims (no sideways scroll on a phone), opened states |
| App | build; console runs (no arguments, `--help`, `--version`: same exit, at least 80% of the output's words); non-blank screenshot (likeness to the person's pictures is advisory); mechanics in Deep |
| Game | build, screenshot, self-test (each core-loop step a claim), mechanics, credits in Deep |

The mechanics check says outright that it verifies only the sheet's provenance: "No runtime
measurement was compared with these values."

### The improvement loop

- After a check that isn't good enough, the next prompt is `kind.refine(check)`: how alike it
  is, where both sets of pictures and measurements are, "fix the biggest visible differences
  first", then the exact values the check names.
- Stops: good enough; `max_rounds` = 6 refinements; **stall**: 2 builder turns in a row that left
  `app/` unchanged (a fingerprint, `workspace/progress.rs`); 10 check rounds in a row without a
  working build, counted across runs; an exhausted plan limit; 25 failed build commands in a row
  (API backend).
- Notes the person adds mid-run go first and reset the counters; follow-ups resume the agent's
  saved session; results of an unchanged build are kept rather than re-run.

### How the project develops itself

- `docs/ROADMAP.md` (about 4,600 lines): items `R<milestone>.<n>` with an owner, a status and
  `- [ ]` changes claimed inline (`— claimed: <name>, branch …`); architecture rules: traits plus
  registries, catalogues as data, headless first, versioned files with schemas, decisions on typed
  fields rather than English text.
- `docs/STATUS.md`: what works *and how it was checked*, including what was never run live;
  `docs/tool-status.md` audits every tool; `docs/pitfalls.md` records each mistake with a rule.
- `AGENTS.md` is shared by every Craft repository and changed only by RFC. Its test rules: assert
  relations, not values chosen; one integration binary per crate; never skip a test to pass a
  check. Its clean-room rule separates the agent that operates a proprietary app (writes only a
  behaviour specification) from the agent that writes code. The product itself does not split
  them: one agent reads the capture and builds.

### Weak points (inference)

- Websites are judged on looks and layout; behaviour gets only opened states and the stand-in
  backend.
- A game's self-test is written by the builder, so the agent grades itself; mechanics are never
  measured at runtime.
- The kind of project is chosen by phrase matching (with hand-written Spanish and Estonian rules);
  prompts are long English strings in Rust.

## Implications for statewalker (inference)

- The same pattern as webrun-vcs's native-git twins: an external oracle decides the expected
  result, and the difference is the next task. Craft Anything applies it to user interfaces by
  measuring both sides with one instrument.
- Worth borrowing for the AI harness and the showcase prototypes: build contracts the harness
  checks (`--screenshot`, `--self-test` with a JSON report), an unknowns ledger in which missing
  evidence never passes, and stopping by rule (no-change turns, a round limit) rather than by the
  agent saying it is done.
- STATUS's "verified by" column is close to the root's rule of reporting only what ran.

## Sources

- `storytold/craft-anything` at `bb3209f`: `README.md`, `AGENTS.md`,
  `crates/ai/src/rebuild/{mod,study,brief}.rs`, `crates/ai/src/rebuild/kinds/{mod,website,app,game,screenshot,self_test,mechanics,runs}.rs`,
  `crates/ai/src/rebuild/stacks.toml`, `crates/engine/src/workspace.rs`,
  `crates/engine/src/workspace/progress.rs`, `crates/evidence/src/{lib,unknown}.rs`,
  `crates/setup/src/skill.md`, `docs/schemas/*.json`, `docs/ROADMAP.md`, `docs/STATUS.md`,
  `docs/tool-status.md`, `docs/pitfalls.md`.
