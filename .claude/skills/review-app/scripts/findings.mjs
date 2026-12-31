#!/usr/bin/env node
// The findings of an exploration, as the judge gets them and as they are counted.
//
//   node findings.mjs check <folder>     are findings.json and its steps complete?
//   node findings.mjs judge <folder>     writes <folder>/to-judge.json: each finding's steps and its
//                                        question, without what the explorer saw or thinks of it
//   node findings.mjs count <folder>     compares with <folder>/verdicts.json
//
// <folder>/findings.json is a list of { id, useCase, person, steps: [numbers of steps.jsonl],
// question, seen, expected, severity, kind }; verdicts.json one of { id, seen, problem, severity,
// why, same }. `same`, whether the judge saw what the explorer saw, is written by whoever leads.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const SEVERITIES = ["blocks", "misleads", "slows", "minor"];
const WANTED = ["id", "useCase", "person", "question", "seen", "expected", "severity", "kind"];

/** What is missing or wrong in the findings, given the record's steps. */
export function problemsOf(findings, steps) {
  const numbers = new Set(steps.map((s) => s.n));
  const ids = new Set();
  return findings.flatMap((f, i) => {
    const name = f.id ?? `finding ${i + 1}`;
    const problems = WANTED.filter((k) => !f[k]).map((k) => `${name}: no ${k}`);
    if (ids.has(f.id)) problems.push(`${name}: there are two`);
    ids.add(f.id);
    if (f.severity && !SEVERITIES.includes(f.severity))
      problems.push(`${name}: its severity is one of ${SEVERITIES.join(", ")}`);
    if (!f.steps?.length) problems.push(`${name}: no steps`);
    for (const n of f.steps ?? []) if (!numbers.has(n)) problems.push(`${name}: no step ${n}`);
    return problems;
  });
}

/** What the judge gets: who, what they did, and what to look at. */
export function forJudge(findings, steps) {
  const byNumber = new Map(steps.map((s) => [s.n, s]));
  return findings.map((f) => ({
    id: f.id,
    useCase: f.useCase,
    person: f.person,
    steps: f.steps.map((n) => {
      const { what, code } = byNumber.get(n);
      return { what, code };
    }),
    question: f.question,
  }));
}

/** How many the judge confirmed: they saw the same, and call it a problem. */
export function countOf(findings, verdicts) {
  const byId = new Map(verdicts.map((v) => [v.id, v]));
  const of = (test) => findings.filter((f) => test(byId.get(f.id))).map((f) => f.id);
  const confirmed = of((v) => v?.same && v.problem);
  return {
    findings: findings.length,
    confirmed,
    noProblem: of((v) => v?.same && !v.problem),
    notSeen: of((v) => v && !v.same),
    notJudged: of((v) => !v),
    share: findings.length ? Math.round((100 * confirmed.length) / findings.length) : 0,
  };
}

const json = (folder, name) => JSON.parse(readFileSync(join(folder, name), "utf8"));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, folder = "."] = process.argv.slice(2);
  const findings = json(folder, "findings.json");
  const record = join(folder, "steps.jsonl");
  const steps = existsSync(record)
    ? readFileSync(record, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line))
    : [];
  const problems = problemsOf(findings, steps);
  if (command !== "count" && problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  if (command === "check") console.log(`${findings.length} findings, complete`);
  else if (command === "judge") {
    writeFileSync(
      join(folder, "to-judge.json"),
      `${JSON.stringify(forJudge(findings, steps), null, 2)}\n`,
    );
    console.log(join(folder, "to-judge.json"));
  } else if (command === "count")
    console.log(JSON.stringify(countOf(findings, json(folder, "verdicts.json")), null, 2));
  else {
    console.error("findings.mjs check | judge | count <folder>");
    process.exit(2);
  }
}
