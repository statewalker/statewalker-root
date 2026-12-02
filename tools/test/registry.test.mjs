// registry: the shape of repos.json ({ "<name>": { url, description } }) and the problems
// check-docs reports about it. No network.
// Run: node --test tools/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { registry, registryProblems } from "../lib/registry.mjs";

const table = [
  "| Layer | Project | What it holds |",
  "|---|---|---|",
  "| L0 | statewalker-shared | Foundation: adapters, baseclass |",
  "| L1 | webrun-files | FilesApi: node, browser, mem |",
  "",
].join("\n");
const entry = (name, description) => ({ url: `https://github.com/statewalker/${name}.git`, description });

test("registry: every entry of repos.json has a url and a description", () => {
  const reg = registry();
  assert.ok(Object.keys(reg).length > 0);
  for (const [name, e] of Object.entries(reg)) {
    assert.equal(e.url, `https://github.com/statewalker/${name}.git`);
    assert.equal(typeof e.description, "string");
    assert.ok(e.description.length > 0, name);
  }
});

test("registryProblems: a registry matching the docs/projects.md table has none", () => {
  const repos = {
    "statewalker-shared": entry("statewalker-shared", "Foundation: adapters, baseclass"),
    "webrun-files": entry("webrun-files", "FilesApi: node, browser, mem"),
  };
  assert.deepEqual(registryProblems(repos, table), []);
});

test("registryProblems: the old string shape is reported", () => {
  const repos = { "statewalker-shared": "https://github.com/statewalker/statewalker-shared.git" };
  assert.deepEqual(registryProblems(repos, table), [
    "repos.json: statewalker-shared is not { url, description }",
    "docs/projects.md: webrun-files is in the project table but not in repos.json",
  ]);
});

test("registryProblems: a foreign url, a missing description and a stale description", () => {
  const repos = {
    "statewalker-shared": { url: "https://github.com/someone/statewalker-shared.git", description: "Foundation: adapters, baseclass" },
    "webrun-files": { url: "https://github.com/statewalker/webrun-files.git" },
    "webrun-wire": entry("webrun-wire", "Request/Response over byte channels"),
  };
  assert.deepEqual(registryProblems(repos, table), [
    "repos.json: statewalker-shared -> https://github.com/someone/statewalker-shared.git",
    "repos.json: webrun-files has no description",
    "repos.json: webrun-wire is not in docs/projects.md's project table",
  ]);
});

test("registryProblems: a description differing from the table is reported", () => {
  const repos = {
    "statewalker-shared": entry("statewalker-shared", "Foundation"),
    "webrun-files": entry("webrun-files", "FilesApi: node, browser, mem"),
  };
  assert.deepEqual(registryProblems(repos, table), [
    `repos.json: statewalker-shared's description "Foundation" differs from docs/projects.md's "Foundation: adapters, baseclass"`,
  ]);
});
