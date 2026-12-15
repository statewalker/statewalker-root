// tools/adopt.mjs: the changesets config it writes must pass statewalker-ci's conventions check,
// which wants "format": false in a repository that formats with Biome (changesets 3.1 otherwise
// runs Biome on the changelogs, fails, and versions nothing). Run: node --test tools/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ADOPT = path.resolve(import.meta.dirname, "../adopt.mjs");

function project({ biome }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "adopt-"));
  const json = (rel, value) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), `${JSON.stringify(value, null, 2)}\n`);
  };
  json("package.json", { name: "root", private: true, version: "" });
  fs.writeFileSync(path.join(dir, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*"\n');
  json("packages/lib/package.json", { name: "@statewalker/lib", version: "0.0.0" });
  if (biome) json("biome.json", { formatter: { enabled: true } });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

test("a Biome repository gets changesets with formatting off", () => {
  const dir = project({ biome: true });
  execFileSync("node", [ADOPT, dir], { encoding: "utf8" });
  const config = JSON.parse(fs.readFileSync(path.join(dir, ".changeset/config.json"), "utf8"));
  assert.equal(config.format, false);
});
