// The review-app skill's findings: what the judge gets, and how verdicts are counted.
import assert from "node:assert/strict";
import { test } from "node:test";
import { countOf, forJudge, problemsOf } from "../../.claude/skills/review-app/scripts/findings.mjs";

const steps = [
  { n: 1, what: "I open the offer", code: "a", result: "gone", errors: ["x"], picture: "001.png" },
  { n: 2, what: "I press Restore", code: "b", picture: "002.png" },
];
const finding = (id, more = {}) => ({
  id,
  useCase: "D1 step 4",
  person: "Alice",
  steps: [1, 2],
  question: "What does the first line say?",
  seen: "my date is lost",
  expected: "it is kept",
  severity: "blocks",
  kind: "defect",
  ...more,
});

test("the judge is not told what the explorer saw or thinks", () => {
  const [entry] = forJudge([finding("A1")], steps);
  assert.deepEqual(entry, {
    id: "A1",
    useCase: "D1 step 4",
    person: "Alice",
    steps: [
      { what: "I open the offer", code: "a" },
      { what: "I press Restore", code: "b" },
    ],
    question: "What does the first line say?",
  });
});

test("a finding that cannot be repeated or weighed is named", () => {
  assert.deepEqual(problemsOf([finding("A1")], steps), []);
  assert.deepEqual(
    problemsOf([finding("A1", { steps: [1, 7], severity: "high" }), finding("A1", { question: "" })], steps),
    [
      "A1: its severity is one of blocks, misleads, slows, minor",
      "A1: no step 7",
      "A1: no question",
      "A1: there are two",
    ],
  );
});

test("confirmed is seen the same, and a problem", () => {
  const verdicts = [
    { id: "A1", same: true, problem: true },
    { id: "A2", same: true, problem: false },
    { id: "A3", same: false, problem: true },
  ];
  assert.deepEqual(countOf(["A1", "A2", "A3", "A4"].map((id) => finding(id)), verdicts), {
    findings: 4,
    confirmed: ["A1"],
    noProblem: ["A2"],
    notSeen: ["A3"],
    notJudged: ["A4"],
    share: 25,
  });
});
