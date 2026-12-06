// lib/site-keys.mjs: what tools/site-keys.mjs asks RustFS and GitHub for, as data.
// Run: node --test tools/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs, previewHostPattern, sitePolicy, setupPlan } from "../lib/site-keys.mjs";

test("a publish policy reaches only the listed domains' prefixes", () => {
  const policy = sitePolicy(["vcs.statewalker.com", "old.httpeers.net"]);
  assert.deepEqual(policy.Statement[0], {
    Effect: "Allow",
    Action: ["s3:ListBucket"],
    Resource: ["arn:aws:s3:::sites"],
    Condition: { StringLike: { "s3:prefix": ["vcs.statewalker.com/*", "old.httpeers.net/*"] } },
  });
  assert.deepEqual(policy.Statement[1], {
    Effect: "Allow",
    Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
    Resource: ["arn:aws:s3:::sites/vcs.statewalker.com/*", "arn:aws:s3:::sites/old.httpeers.net/*"],
  });
});

test("a preview key reaches only this project's pull request hosts", () => {
  assert.equal(previewHostPattern("vcs"), "pr-*-vcs.httpeers.net");
  const policy = sitePolicy([previewHostPattern("vcs")]);
  assert.deepEqual(policy.Statement[1].Resource, ["arn:aws:s3:::sites/pr-*-vcs.httpeers.net/*"]);
});

test("domains and names that could widen a policy are refused", () => {
  for (const bad of ["*", "a/b", "", "a b", "../x", "x*.com", '"x"']) {
    assert.throws(() => sitePolicy([bad]), /not a host name/, bad);
  }
  for (const bad of ["", "a*", "a.b", "A", "a/b"]) {
    assert.throws(() => previewHostPattern(bad), /preview name/, bad);
  }
});

test("arguments: repository, domains, user and preview name", () => {
  const args = parseArgs([
    "statewalker/webrun-vcs",
    "--domain", "vcs.statewalker.com",
    "--domain", "old.httpeers.net",
    "--preview-name", "vcs",
  ]);
  assert.deepEqual(args, {
    repo: "statewalker/webrun-vcs",
    domains: ["vcs.statewalker.com", "old.httpeers.net"],
    user: "webrun-vcs-site",
    previewName: "vcs",
    previewUser: "webrun-vcs-preview",
    branch: "main",
    ssh: "kotelnikov@163.172.46.87",
    dryRun: false,
  });
  assert.equal(parseArgs(["statewalker/x", "--domain", "x.com", "--user", "abc", "--dry-run"]).user, "abc");
  assert.equal(parseArgs(["statewalker/x", "--domain", "x.com", "--dry-run"]).dryRun, true);
  assert.equal(parseArgs(["statewalker/x", "--domain", "x.com"]).previewName, undefined);
  assert.throws(() => parseArgs(["--domain", "x.com"]), /owner\/name/);
  assert.throws(() => parseArgs(["statewalker/x"]), /--domain/);
  assert.throws(() => parseArgs(["statewalker/x", "--domain", "x.com", "--bogus"]), /unknown/);
  assert.throws(() => parseArgs(["statewalker/x", "--domain", "x.com", "--user", "a b"]), /user/);
});

test("the plan: one publish key, an optional preview key, each into its environment", () => {
  const plan = setupPlan(parseArgs(["statewalker/webrun-vcs", "--domain", "vcs.statewalker.com", "--preview-name", "vcs"]));
  assert.deepEqual(
    plan.map(({ environment, user, prefixes, probe }) => ({ environment, user, prefixes, probe })),
    [
      { environment: "site-publish", user: "webrun-vcs-site", prefixes: ["vcs.statewalker.com"], probe: "vcs.statewalker.com/.site/publish-probe" },
      { environment: "site-preview", user: "webrun-vcs-preview", prefixes: ["pr-*-vcs.httpeers.net"], probe: "pr-0-vcs.httpeers.net/.site/publish-probe" },
    ],
  );
  assert.equal(plan[0].branchPolicy, "main");
  assert.equal(plan[1].branchPolicy, undefined);
  assert.equal(setupPlan(parseArgs(["statewalker/x", "--domain", "x.com"])).length, 1);
});

test("a publish domain is a plain host name, never a pattern", () => {
  assert.throws(() => parseArgs(["statewalker/x", "--domain", "pr-*-x.httpeers.net"]), /not a host name/);
});
