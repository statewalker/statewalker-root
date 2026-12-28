#!/usr/bin/env node
// Gives a project's site what statewalker-ci's site.yml needs to publish (statewalker-root#511):
//
//   1. reads RustFS's root key pair from /opt/httpeers/.env on the httpeers server, over ssh (it is
//      kept nowhere else, and this tool writes it nowhere);
//   2. with it, through RustFS's own client `rc` (docker image rustfs/rc), creates or re-keys one
//      RustFS user per key, whose policy reaches only that key's prefixes of the `sites` bucket:
//      the publish key the site's domains, the preview key (with --preview-name) the project's
//      `pr-*-<name>.httpeers.net` hosts;
//   3. checks each new pair can write and delete `<prefix>/.site/publish-probe` (never served);
//   4. creates the GitHub environments `site-publish` (deployment branch: --branch only) and
//      `site-preview`, and stores each pair there as SITES_S3_ACCESS_KEY_ID and
//      SITES_S3_SECRET_ACCESS_KEY.
//
// Re-running it rotates the keys and the secrets together. Secrets travel through environment
// variables and stdin, never argv or the terminal. --dry-run prints the plan and policies and
// touches nothing.
//
// Needs (a local session): ssh to the httpeers server, docker, gh logged in with admin on the
// repository. A domain outside httpeers.net also needs DNS and an exact-name block in httpeers'
// deploy/Caddyfile, which this tool does not do.
//
// The server is --ssh or SITE_KEYS_SSH. For another environment, --variables takes the
// github-variables.json that httpeers' deploy/env writes: its storage, its bucket, and its names in
// place of ours. The GitHub environments that get the keys are then named too (--environment,
// --preview-environment; statewalker-ci's SITES_TARGETS), so that today's keys stay. How a key is made is lib/site-storage-rustfs.mjs, one such file per S3 service.
//
//   node tools/site-keys.mjs statewalker/webrun-vcs --domain vcs.statewalker.com --preview-name vcs
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { DEFAULT_TARGET, parseArgs, setupPlan, targetOf } from "./lib/site-keys.mjs";
import { rustfsStorage } from "./lib/site-storage-rustfs.mjs";

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
const target = args.variables ? targetOf(JSON.parse(fs.readFileSync(args.variables, "utf8"))) : DEFAULT_TARGET;
const plan = setupPlan(args, target);

if (args.dryRun) {
  for (const key of plan) {
    console.log(`# ${key.environment}: RustFS user ${key.user}, probe ${target.bucket}/${key.probe}`);
    if (key.branchPolicy) console.log(`# deployment branch: ${key.branchPolicy}`);
    console.log(JSON.stringify(key.policy, null, 2));
  }
  process.exit(0);
}

const run = (cmd, argv, options = {}) =>
  execFileSync(cmd, argv, { encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], ...options });

for (const tool of ["ssh", "docker", "gh"]) {
  try {
    run("sh", ["-c", `command -v ${tool}`]);
  } catch {
    console.error(`${tool} is not installed; this tool runs in a local session (see its header).`);
    process.exit(1);
  }
}

console.log(`Reading the root pair from ${args.ssh}:/opt/httpeers/.env`);
const rootEnv = run("ssh", [args.ssh, 'grep -E "^S3_(ACCESS_KEY_ID|SECRET_ACCESS_KEY)=" /opt/httpeers/.env']);
const rootValue = (name) => new RegExp(`^${name}=(.*)$`, "m").exec(rootEnv)?.[1]?.trim();
const ROOT_AK = rootValue("S3_ACCESS_KEY_ID");
const ROOT_SK = rootValue("S3_SECRET_ACCESS_KEY");
if (!ROOT_AK || !ROOT_SK) {
  console.error("S3_* keys not found in /opt/httpeers/.env.");
  process.exit(1);
}

const storage = rustfsStorage({
  endpoint: target.endpoint,
  bucket: target.bucket,
  root: { accessKeyId: ROOT_AK, secretAccessKey: ROOT_SK },
});
storage.ensureBucket();

const gh = (argv, input) => run("gh", argv, { input });

function ensureEnvironment(key) {
  const body = key.branchPolicy
    ? { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } }
    : {};
  gh(["api", "-X", "PUT", `repos/${args.repo}/environments/${key.environment}`, "--input", "-", "--silent"], JSON.stringify(body));
  if (!key.branchPolicy) return;
  const existing = JSON.parse(
    gh(["api", `repos/${args.repo}/environments/${key.environment}/deployment-branch-policies`]),
  ).branch_policies.map((p) => p.name);
  if (!existing.includes(key.branchPolicy)) {
    gh([
      "api", "-X", "POST", `repos/${args.repo}/environments/${key.environment}/deployment-branch-policies`,
      "-f", `name=${key.branchPolicy}`, "-f", "type=branch", "--silent",
    ]);
  }
}

for (const key of plan) {
  const secret = randomBytes(32).toString("hex");
  console.log(`Creating the user '${key.user}' on ${target.endpoint}, limited to: ${key.prefixes.join(", ")}`);
  storage.createKey({ user: key.user, secret, policy: key.policy });
  console.log(`Checking the new pair can write ${target.bucket}/${key.probe}`);
  storage.check({ user: key.user, secret, key: key.probe });

  console.log(`Storing the pair in ${args.repo}'s environment ${key.environment}`);
  ensureEnvironment(key);
  gh(["secret", "set", "SITES_S3_ACCESS_KEY_ID", "--env", key.environment, "-R", args.repo], key.user);
  gh(["secret", "set", "SITES_S3_SECRET_ACCESS_KEY", "--env", key.environment, "-R", args.repo], secret);
}

console.log(`Done. Publish: gh workflow run site.yml -R ${args.repo} --ref ${args.branch}
The publish job's log must no longer warn "no SITES_S3_* secrets".
Older repository secrets (HTTPEERS_S3_*) are not read by site.yml; delete them if nothing else uses them.`);
