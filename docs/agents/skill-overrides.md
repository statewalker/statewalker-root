# Vendored skills: who starts them, and where this repository overrides them

Read this before running any vendored skill in `.claude/skills/`. Where this file and a skill
disagree, this file wins (`CLAUDE.md`, "Precedence").

## Skills only a human can start

`ask-matt`, `followup`, `grill-me`, `grill-with-docs`, `handoff`, `implement`, `implement-spec`,
`improve-codebase-architecture`, `retro`, `setup-matt-pocock-skills`, `to-questionnaire`, `to-spec`,
`to-tickets`, `triage`, `wait-what` and `wayfinder` are marked `disable-model-invocation`: the human
types them (`/wayfinder statewalker-root#4`). In a session started with only a ticket, when the
ticket's route needs one of them, read `.claude/skills/<name>/SKILL.md` and follow it, and say so in
the claim comment; for a human-in-the-loop skill (grilling, prototype review), ask the human to
type the command instead.

## Overrides of the vendored skills

- **`humanizer` and `ui-ux-pro-max` only review**, in the passes of
  [`docs/process/site-review.md`](../process/site-review.md). `humanizer` never changes a fact, a
  term of the glossary or a quoted line of code. `ui-ux-pro-max` never chooses a style, a palette
  or a font: a site's own design (`site/design/`) wins, and its suggestions for new designs are
  ignored.
- **Installing a skill with `npx skills add` reorders `skills-lock.json` and breaks the local
  source of `followup`, `review-app` and `transfer-of-works`**: after an install, restore the file and add only the new entries.

- **ADR file names are `docs/adr/YYYY-MM-DD-<slug>.md`**, not sequential numbers: this overrides
  the numbering in `domain-modeling`'s `ADR-FORMAT.md` (parallel sessions would collide on the next
  number). The same applies inside projects that adopt this convention.
- **Wayfinder tickets may carry `repo:<name>` labels** besides their `wayfinder:` label, to say
  which projects a decision concerns, and a map carries its `subject:<id>` label; this overrides
  `wayfinder`'s "only `wayfinder:` labels".
  Triage labels stay off Wayfinder tickets.
- **Wayfinder research lands as `subjects/<s>/research/<slug>.md`** (`docs/research/` for the
  process or several subjects), in the session's root pull request, not on a throwaway `research/*` branch. The charting session may resolve its own research
  tickets (through subagents), the one exception to one ticket per session.
- **Wayfinder tickets never take triage labels.** Where this repository's docs say to label a
  ticket `ready-for-human`, a Wayfinder ticket gets only the `Waiting on human: …` status comment
  (`docs/agents/issue-tracker.md`), which keeps it off the frontier until the human comments
  `Resumed`.
- **`/implement-spec` claims the spec and all its tickets**: the session comments a claim on the
  spec issue and on every child ticket it will build, the second exception to one ticket per
  session. Tickets do not close through pull requests: the session closes each one with a comment
  once its project pull request has merged (no closing keywords; they would not reach issues in
  this repository from a project repository anyway).
- **`/triage` and `/to-tickets` set `ready-for-agent` only on a ticket with explicit acceptance
  criteria**, and, for a ticket touching storage formats, migrations or sync, a migration and
  rollback note in them; otherwise the ticket stays `needs-triage` or `needs-info`
  (`docs/process/prevention.md`). This overrides `/to-tickets`' "apply `ready-for-agent` unless
  instructed otherwise".
- **Triage's `.out-of-scope/<concept>.md` files** live at this repository's root
  (`.out-of-scope/`).
- **A handoff is a note in its subject's `handoffs/`**, `YYYY-MM-DD-HHMM.<note-name>.md`, not the
  `/handoff` skill's `$TMPDIR` file, which a cloud container loses. It is written once and committed
  in the session's root pull request, with its line in that folder's `README.md`. Then a one-line
  comment on the ticket links it. Closing a ticket, or replacing its note, archives the old notes
  in the same pull request (`docs/process/handoffs.md`).
- **Reviews follow `docs/process/merging.md`**, which overrides `/code-review`'s "do not rerank"
  and its sub-agent fan-out, and the review steps of `/implement` and `/implement-spec` ("fix all
  issues", "mark ready for review"): they pass the merge gate and merge as it says.
