# How should a process written by people be analysed before it is formalized or automated?

Research for [statewalker-root#1105](https://github.com/statewalker/statewalker-root/issues/1105) (Formalizer v3),
written at the human's request on 2026-12-29, completed on 2026-12-30. It sums up the experiments of those four days in
statewalker-fsm: the method they lead to, what each stage tried, and what is still open. "Written process" means a
prompt, a procedure, a runbook, a public guide or an agent skill.

**Answer.** Read the text as the retelling of a play by a narrator who leaves things out, and rebuild the play before
choosing any notation: the cast, the storylines, the scenes where storylines meet, and who learns what in each. Then
ask the owner about the gaps, let fresh readers follow single threads through the result, and rehearse it with people
who answer late, refuse or stay silent. Choose the running form last. Four findings carry this:

1. **The analysis is worth more than the notation.** Plain scripts that were given only the roles, storylines and
   scenes did as well as the unreviewed state machines in 5 of 6 makings.
2. **The grave mistakes sit between people, not inside steps.** Generated tests of the steps all passed in models that
   had up to 7 grave faults.
3. **Asking and fresh reading pay; more explanation does not.** With an interview and a review, two real processes had
   3 grave faults instead of 13. Written reasons for each choice changed no score.
4. **Where people write freely, let an agent read the whole conversation.** A state machine keeps only what it has a
   place for. Complete generated programs held 37 grave mistakes in ten played cases. A small state machine that ran
   a plan made 3 where a plain agent with the same plan made none (one pair of plays).

The evaluations are small: mostly one or two runs a variant, with AI agents as makers, judges and played people. Treat
small differences as chance.

# Part 1. The method: rebuild the play

The base is the older note
[theater-model.md](https://github.com/statewalker/statewalker-fsm/blob/claude/quirky-bohr-jqqi84/packages/fsm.process/docs/from-description-to-run/theater-model.md),
which maps theatre terms to the engine. What follows is the working procedure the experiments added.

## The vocabulary

| Theatre | In a written process | The question it makes you ask |
|---|---|---|
| **Role** | A duty with rights and obligations: "the approver" | What may only this role decide? |
| **Actor** | Whoever fills the role: a person, an agent, a system | Can one person hold two roles, or two people the same one? |
| **Character off stage** | Someone affected who never acts: the neighbour, the workers, whoever pays | Who tells them, and when? |
| **Storyline** | The life of one thing or duty: an order, a payment, a motion, a promise | How is it born, and in which states may it be left? |
| **Scene** | A place where storylines meet and something is settled | Who is present, how can it end, and who leaves knowing what? |
| **Cue** | An event: one fact, sent by one role | Who may give it? |
| **Messenger** | News from outside the scene | What if it comes early, late, twice or never? |
| **Canovaccio** (the outline improvising actors play from) | A step's contract: entry, exits, what counts as done | Is the inside left to whoever does it? |
| **Play within a play** | A part with its own end, or one copy per item | What is it given, and what does it promise back? |
| **Rehearsal** | Playing cases before real use | What do awkward people do to it? |
| **Critic** | A fresh reader who did not write it | Does it still say what the author said? |

## The steps

### 0. Is it a play at all?

One agent doing one task in one sitting needs a prompt, a skill or a list. Go on only when several of these hold:
several people or systems act; it waits for days; a mistake is costly or cannot be undone; it repeats; rules change
while old cases run; the lives of several things cross.

### 1. The cast

List everyone who acts, decides, waits, pays or is only affected, and the outside systems. Separate role from person:
"the owner's surveyor" and "the other neighbour's surveyor" are one profession and two parts. Every participant and
duty the text names gets a part, or a written reason why not.

### 2. The storylines

Find the things with a life of their own and follow each from entrance to exit. Write its first state, the moves (what
happened, and who did it) and the states it may rest in when the process is over. Every state is a fact someone could
observe. Two things that happen at once are two storylines, never one thing in two states.

### 3. The scenes

Find the places where storylines meet. For each: who is on stage, what must be true to begin, every way it can end,
which storylines each ending moves, and which scene follows. A scene is held together by a **shared fact, written once
by one role**. Each storyline reacts to that fact in its own way.

### 4. The stitching

Walk along each storyline through all its scenes. Does it arrive in each scene in the state the last one left it? Does
a reason, a condition or a choice reach the step that has to act on it? Is any storyline left hanging? Code can check
most of the joins, by playing the scenes in every order.

### 5. What passes between people

The step most often forgotten. For each decision, change and end, fill in one row:

| Fact | Who says it | Who must know | How they hear | Late, never, twice, unasked? | Against another decision? |
|---|---|---|---|---|---|

Look for these faults first; all were found in real models:

- **News waits** until somebody else has finished.
- **An unasked message has no door:** a neighbour reports a crack, and nothing receives it.
- **Affected people are never told,** most often that the matter was given up.
- **Two people become one,** so one surveyor decides what needs two.
- **Silence stops everything,** because a wait has no time limit.
- **A proposal is announced as the decision,** or an intention is taken as the act.
- **The words beside a choice are lost:** "yes, if the neighbour pays" becomes "yes" or "no".

### 6. The layers

Describe the whole from outside first: its goal, facts that would show the goal is met, what it needs, and every way
it can end. Then do the same for each scene, and only then look inside. A layer sees the next one only through its
contract.

- **Open a part only for a reason:** a person decides, it waits, it repeats, it cannot be undone, or its pieces can
  fail apart. A long text is no reason.
- **A closed part may hide how it works, never what came of it.** "Triaged" is a bad ending when the caller needs to
  know "ready", "rejected" or "needs information".
- **Fix the boundary, not the inside.** The method stays with whoever does the work.

### 7. The clocks

List deadlines, reminders, limits that start at an event, and dates that can be moved. Every wait has an end, or a
written reason why it may last for ever. Every limit holds on every later route to the act it limits.

### 8. The questions to the author

Ask only what changes where the process goes or how it ends: at most about twelve questions, each with a recommended
answer. What is not asked is written down as an assumption, never decided silently.

### 9. The critics

Three fresh readers get the author's text, the owner's answers and the result. They do **not** get a retelling
generated from the result, since that would hide its errors. Each follows one kind of thread to its end:

1. **What people say:** every request, answer, reason and refusal, through to whoever must act on it.
2. **What is promised or limited:** every deadline, limit, wait and exception, silence included.
3. **What the work makes:** every document, decision and record, and who must be shown it.

Serious findings go back to the writer. Small ones are fixed only when simple.

### 10. The rehearsal

Play whole cases with people who are late, silent, who refuse, change their minds or volunteer news. Generated paths
can't replace this, because they test what the model says, not what it forgot.

### 11. The form, last

The first product is a **map for people**: cast, storylines, scenes, and the table of step 5. The running form follows
from it:

| What the analysis shows | Form |
|---|---|
| One agent, one sitting | Prompt, skill or list; notes in a file for long work |
| Automation, no need to show the flow | Script written from the map |
| Several people who write freely | A plain agent with the map and the whole conversation, which drafts; a person who leads the case sends. Little evidence yet (stage 8) |
| Waits, approvals and limits with fixed answers | A coarse state machine whose states change only where somebody else is responsible, waits or decides; code inside |
| Storylines that really cross | One parent with parallel children that react to the same shared facts, or event handlers written from the same map |
| Work done elsewhere that must be followed | Dated facts with their source, read by an agent |

## A small example

"The manager approves the leave request. If nobody answers within three days, HR decides."

- **Cast:** employee, manager, HR. Off stage: the colleague who covers.
- **Storylines:** the request (sent, approved, refused, withdrawn) and the cover (needed, agreed).
- **Scenes:** *Asking*, *Deciding*, *Standing in*.
- **Between people:** does the manager learn that HR has decided? What if both answer? Who tells the colleague? May the
  employee withdraw after approval?
- **Clocks:** calendar or working days? How long may HR take?

Two sentences give at least six questions, and none of them shows in a drawing of the steps.

## How well each step is supported

| Step | Evidence | Strength |
|---|---|---|
| 0, 11: choose the form by need | Skills, planning, automation, people and interwoven tests | Good for one-sitting work, fair for the rest |
| 2–3: storylines and scenes | On two short texts 1 fault, against 3–5 for the version before | Fair; "layers" alone also had 1 |
| 4: scenes first, then stitch | Best quality on one large skill (3 faults), at 3.4 times the cost; a variant that checked each scene alone had 12 | Weak: not adopted |
| 5: what passes between people | The same faults in both public texts and in all four played cases | Good as a diagnosis; the remedy did not make played cases better (stage 7) |
| 6: contracts by layers | As above; parts opened "on demand" while writing lost quality | Fair |
| 8: short interview | Contradictions with the owner fell from 8–9 to 0 of 32 facts (one later variant still had 2 of 16); 12 questions did as well as about 30 | Good |
| 9: thread readers | 11 of 12 serious faults found, against 6 for the review by part | Fair: three models |
| 10: rehearsal | Ten played cases of generated programs held 37 grave mistakes; all their generated tests had passed | Good at finding; whether a writer can then mend them is not tested |

The sequence as a whole has never been tested as one procedure, and never with people doing the analysis.

# Part 2. The stages

## Stage 1. Formalizer v3: one writer, and code for the rest

- **Approach.** One agent writes a structured model; code compiles it into a state machine, generates test paths, and
  sends findings back. Earlier designs that split the analysis by aspect (first roles, then states, then data) in fixed
  separate sessions had lost at the seams.
- **Method.** Eight scenarios, 24 points each, scored by a fresh evaluator with a key the writer never sees; later four
  GOV.UK guides (80 of 96) and three invented processes.
- **Results.** Best pair of full runs: 179 and 176 of 192 for about $14 and 65 minutes each. The final version with
  interview and review: 170 and 170, for $36.02 and $39.79 and over two hours each. The targets were 175 points, $12
  and 45 minutes, so nothing was merged.
- **Lessons.** Deciding what can be decided in code pays. Every compiler fault looked like a writer's fault until traced.
  States can all be right while the data between them is wrong.

## Stage 2. Variations: how to read a text

- **Approach.** The human's idea: change one aspect at a time, compare cheaply, keep and combine the winners.
- **Tried.** Written reasons, a supervising agent, contracts by layers, roles first, long and short interviews, growing in
  versions, storylines in scenes, scenes first, separate writers, a one-page guide, and "zoom on demand".
- **Results.** The short interview was the one clear win. Storylines in scenes and layers were level behind it and were
  combined in one session, with code holding the writer to the plan. Without that check, writers drew up scenes and then
  ignored them. Thread readers replaced the review of each part alone.
- **Dropped.** Written reasons (129 against 129 of 144 points; no gain for supervisors or judges either), roles without
  storylines, versions, YAML, and parallel writers (2 to 3 times the price at this size). A proof tool found rule faults
  that all paths had passed; adding one (Z3 rather than Lean) stays open.
- **Lesson.** A plan that is not enforced is decoration.

## Stage 3. When is a state machine worth it?

| Test | Result |
|---|---|
| Large public skills, one sitting | Plain skill as good or better, 3 to 9 times cheaper |
| Several people, silence, lost sessions | State machine 97 of 98 facts, agent with a skill 92; 100 against 302 messages |
| Four automations | State machine and script both all right; to make: $2.89–4.43 against $0.29–0.49. A coarse machine later: $0.30–0.57 |
| Plans made from a prompt | Plain agent as right, at under half the cost; 40 of the 42 valid plans were simple lists |
| Following existing work from mails and sheets | Agent reading dated facts 99%, state machine 95% |

**Lesson.** A state machine controls, shows and changes a process over time. It does not make one task's result better.

## Stage 4. Real processes with several people

- **Method.** Two public texts (GOV.UK on party walls, PagerDuty on incidents), modelled with and without interview and
  review, then played by agents.
- **Results.** Grave faults 3 against 13, open points put to the owner 18 against 8 of 23, at $14.05 against $5.94.
  Interactions kept hardly moved: 34 against 32 of 48. Two of four plays ended rightly, and each held a grave mistake.
- **Lesson.** The 24-point score ranked the models with more grave faults higher in both processes. It never asked
  whether everybody who must know is told. The target itself needs changing.

## Stage 5. Interwoven processes

- **Method.** A shop checkout and a general assembly, each built four ways and run against about 200 cases.
- **Results.** Every form can reach the right behaviour. Storylines and scenes were the most readable for a fresh AI
  reader (97–100% of the decision points, the others 87–98%), with twice the text. To make, they cost about four times as
  much with their review, and about twice without it. Checking before running found only 3 of 16 planted faults.
- **Lesson.** This is where the analysis proved more useful than the machine.

## Stage 6. Parallel children kept in step by shared facts

- **Approach.** The human corrected a wrong verdict about the engine: it does run parallel subprocesses. The human's rule
  was to synchronise them by the same triggers on the same data changes.
- **Results.** 199 of 199 checkout and 200 of 200 assembly cases on the real engine, with no central scene code. It
  needed two settings changed: the limit of 16 children raised, and the unloading of resting children switched off.
  Without them the assembly got 2 of 200, and slow storage lost orders.
- **Rules found.** React to what is true now, not to the moment it changed. Where each change counts, keep a numbered
  list. Where two may decide against each other, let both write the same fact: the first wins and the other follows.
- **Limits.** About twice the price of event handlers, and not more right. 200 members took 120 ms an event.
- **By-product.** Two engine faults (statewalker-fsm#535, a resting child goes on twice and loses work;
  statewalker-fsm#536, a crash at the start leaves an unusable run). The first is mended on `main`
  (statewalker-fsm#538); the second is open.

## Stage 7. Teaching it to the Formalizer

- **Approach.** The Formalizer learned shared facts, parallel children, telling without asking, particular persons and
  doors that stay open for unasked news. The party-wall process was modelled three more times and played with the same
  two cases. What counts as better was written down before each comparison.
- **Results.** The known faults mostly went; others took their place.

  | | Stage 4 | Run 1 | Run 2 | Run 3 |
  |---|---|---|---|---|
  | Named faults left, of 7 (the maker's count) | 7 | 2 | 2.5 | 1.5 |
  | Grave mistakes in the two plays | 7 | 8 | 11 | 10 |
  | Facts held, of 24 | 21 | 21 | 16 | 21 |
  | Cost of the run | $8.30 | $10.02 | $11.06 | $13.30 |

- **One cause for six of run 3's ten:** a single "no" between two surveyors sent the matter to a third person whom
  neither had chosen. A "no" needs another round first.
- **Lesson.** More structure and more rules for the writer do not make a complete program safe for people. A program of
  thousands of lines from a text of 919 words can't be checked by reading either.

## Stage 8. The map without the program

- **Approach.** The plan (cast, storylines, stages, who must be told) became data of one or two pages for a small state
  machine that is the same for every process. Agents read and draft, and a person who leads the case sends. Its rival
  was a plain agent with the same plan as text and the same lead.
- **Results** on a text for which no model had been made (the Kubernetes security release), one equal pair of plays, two
  blind judges a side: both held the 7 facts due by then; the state machine made 3 grave mistakes, the plain agent
  none.
- **Why.** The machine took "the answer I wait for is not there" for "this person is silent", and lost what the plan had
  no place for.
- **The plain agent as a tool, rehearsed once:** 10 of 12 facts held, none broken, 2 not reached. One grave mistake: the
  acted lead changed a true draft into an untrue message, because they could not see why it was true.
- **Lesson.** Keep the interview, the plan and its check. Let the agent see everything that was said, and show the lead
  where each statement comes from. This goes on in
  [statewalker-root#1169](https://github.com/statewalker/statewalker-root/issues/1169), with one real case in which
  nothing of the agent's is sent.

# Part 3. Lessons about the experiments

- **Write the rule for judging before the first score,** and keep both the first key and the corrected one. Correcting
  the checkout key changed which design looked best.
- **Noise first.** About 3 points on a scenario and 6 on a total: most single differences meant nothing.
- **A score hides what it never asks.** Look at the faults, not only at the total.
- **Check what a test did not try.** "The engine can't" really meant "the test never used child processes".
- **Judges and fake systems have faults too.** Several failed trials were faults of the test setup.
- **Makers must not see the key.** The first engine build had seen it, so fresh makers were needed.
- **Test on a text nobody has built for.** The good results of state machines with people (stage 3) come from processes
  the Formalizer was developed on.
- **A finding must reach somebody who acts.** A reviewer had named the missing choice of the third surveyor; it was rated
  "medium" and never sent to the writer.
- **Count the cost of each call,** and stop at the limit. The first wave of variations went from $35 to about $63.

# What is still open

1. **Do people gain from the picture?** All readers so far were AI. A test with 3 to 6 people is prepared.
2. **Does any of this hold with real people?** Everybody so far was played by an AI (#1169).
3. **Can a writer mend what a rehearsal shows?** A design exists (`PLAY.md`), nothing is built.
4. **Is the method usable by hand?** Give this page to somebody with a real procedure and count what they find.

# Sources

In statewalker-fsm, under `packages/fsm.process/docs/`:

- Stages 1 and 2, on `claude/quirky-bohr-jqqi84`: `from-description-to-run/ANALYSIS.md`,
  `from-description-to-run/formalize3/README.md`, and the results in `from-description-to-run/evals/`. The figures by
  stage are in the comments of #1105. Some of stage 2 (facts of the owner kept or contradicted, faults on the two short
  texts, the cost of the first wave) were only reported in the session and can't be checked from files.
- Stage 3: `from-description-to-run/evals/large-skills/README.md` (`claude/large-skills-eval`),
  `from-description-to-run/evals/people/README.md` and `automation/README.md` (`claude/quirky-bohr-jqqi84`), `planning/README.md` (`claude/hfsm-planning`),
  `from-description-to-run/evals/from-artefacts/README.md` (`claude/from-artefacts`).
- Stage 4: `from-description-to-run/evals/real-processes/README.md` (`claude/real-processes`).
- Stage 5: `interwoven/README.md` (`claude/interwoven-processes`).
- Stage 6: `interwoven/parallel/README.md` (`claude/parallel-children`).
- Stage 7: `from-description-to-run/evals/real-processes/PARALLEL.md` (`claude/quirky-bohr-jqqi84`).
- Stage 8: `from-description-to-run/evals/small-guide/README.md` and `from-description-to-run/plain-agent/README.md`
  (`claude/quirky-bohr-jqqi84`). A longer account of the whole study is beside them, in `FINDINGS.md`.
