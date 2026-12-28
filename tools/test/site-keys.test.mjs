// lib/site-keys.mjs: what tools/site-keys.mjs asks RustFS and GitHub for, as data.
// Run: node --test tools/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs, previewHostPattern, sitePolicy, setupPlan, targetOf } from "../lib/site-keys.mjs";

process.env.SITE_KEYS_SSH = "deploy@server.test";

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
  const allow = policy.Statement.filter((s) => s.Effect === "Allow");
  assert.deepEqual(allow[1].Resource, ["arn:aws:s3:::sites/pr-*-vcs.httpeers.net/*"]);
});

// The server's evaluation, as IAM's: `*` is any characters, `/` and `-` included; a Deny wins.
const glob = (pattern) => new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
function canWrite(policy, key) {
  const arn = `arn:aws:s3:::sites/${key}`;
  const hits = policy.Statement.filter((s) => s.Action.includes("s3:PutObject") && s.Resource.some((r) => glob(r).test(arn)));
  return hits.length > 0 && hits.every((s) => s.Effect === "Allow");
}
function canList(policy, prefix) {
  const hits = policy.Statement.filter((s) => s.Action.includes("s3:ListBucket") && s.Condition.StringLike["s3:prefix"].some((p) => glob(p).test(prefix)));
  return hits.length > 0 && hits.every((s) => s.Effect === "Allow");
}

test("a preview key writes its own previews only, whatever `*` matches", () => {
  const vcs = sitePolicy([previewHostPattern("vcs")]);
  for (const key of ["pr-12-vcs.httpeers.net/index.html", "pr-1-vcs.httpeers.net/docs/a/b.html", "pr-0-vcs.httpeers.net/.site/publish-probe"]) {
    assert.ok(canWrite(vcs, key), key);
  }
  for (const key of [
    "pr-12-webrun-vcs.httpeers.net/index.html",
    "pr-3-other.httpeers.net/x-vcs.httpeers.net/page.html",
    "pr-3-other.httpeers.net/pr-1-vcs.httpeers.net/page.html",
    "vcs.statewalker.com/index.html",
  ]) {
    assert.ok(!canWrite(vcs, key), key);
  }
  assert.ok(canList(vcs, "pr-12-vcs.httpeers.net/"));
  assert.ok(!canList(vcs, "pr-12-webrun-vcs.httpeers.net/"));
  const webrunVcs = sitePolicy([previewHostPattern("webrun-vcs")]);
  assert.ok(canWrite(webrunVcs, "pr-12-webrun-vcs.httpeers.net/index.html"));
  assert.ok(!canWrite(webrunVcs, "pr-12-x-webrun-vcs.httpeers.net/index.html"));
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
    ssh: "deploy@server.test",
    environment: "site-publish",
    previewEnvironment: "site-preview",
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

test("for another environment, the keys reach its bucket and its names", () => {
  const target = targetOf({
    SITES_S3_ENDPOINT: "https://s3.eu.example.org",
    SITES_S3_BUCKET: "pages",
    SITES_DOMAINS: JSON.stringify({ "statewalker.com": "example.com", "httpeers.net": "mesh.example.net" }),
  });
  assert.equal(target.endpoint, "https://s3.eu.example.org");
  const args = parseArgs(["a/vcs", "--domain", "vcs.statewalker.com", "--preview-name", "vcs", "--dry-run"]);
  const [publish, preview] = setupPlan(args, target);
  assert.deepEqual(publish.prefixes, ["vcs.example.com"]);
  assert.deepEqual(preview.prefixes, ["pr-*-vcs.mesh.example.net"]);
  const text = JSON.stringify([publish.policy, preview.policy]);
  assert.ok(text.includes("arn:aws:s3:::pages/vcs.example.com/*"));
  assert.ok(!/statewalker|httpeers|:::sites/.test(text));
});

test("another environment's keys never replace today's by default", () => {
  const base = ["a/vcs", "--domain", "vcs.example", "--variables", "v.json"];
  assert.throws(() => parseArgs(base), /needs --environment/);
  assert.throws(() => parseArgs([...base, "--environment", "next", "--preview-name", "vcs"]), /needs --preview-environment/);
  const args = parseArgs([...base, "--environment", "site-publish-next", "--preview-name", "vcs", "--preview-environment", "site-preview-next"]);
  assert.deepEqual(setupPlan(args).map((k) => k.environment), ["site-publish-next", "site-preview-next"]);
});

test("the server is never guessed", () => {
  const kept = process.env.SITE_KEYS_SSH;
  delete process.env.SITE_KEYS_SSH;
  try {
    assert.throws(() => parseArgs(["a/vcs", "--domain", "vcs.example"]), /which server\?/);
  } finally {
    process.env.SITE_KEYS_SSH = kept;
  }
});
