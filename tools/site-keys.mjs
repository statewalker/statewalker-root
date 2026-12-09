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
//   node tools/site-keys.mjs statewalker/webrun-vcs --domain vcs.statewalker.com --preview-name vcs
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BUCKET, parseArgs, setupPlan } from "./lib/site-keys.mjs";

const ENDPOINT = "https://s3.httpeers.net";
const RC_IMAGE = "rustfs/rc:v0.1.37";

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
const plan = setupPlan(args);

if (args.dryRun) {
  for (const key of plan) {
    console.log(`# ${key.environment}: RustFS user ${key.user}, probe ${BUCKET}/${key.probe}`);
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "site-keys-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
// The container runs as its own user; the policies are not secret.
fs.chmodSync(tmp, 0o755);

// rc in a container; every key comes from the environment, so none reaches argv.
const rc = (script, env) =>
  run(
    "docker",
    ["run", "--rm", "-i", "-v", `${tmp}:/w:ro`, ...Object.keys(env).flatMap((k) => ["-e", k]), "--entrypoint", "sh", RC_IMAGE, "-c", script],
    { env: { ...process.env, ...env } },
  );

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
  const SITE_SK = randomBytes(32).toString("hex");
  fs.writeFileSync(path.join(tmp, `${key.user}.json`), JSON.stringify(key.policy, null, 2), { mode: 0o644 });
  const env = { ROOT_AK, ROOT_SK, SITE_USER: key.user, SITE_SK, ENDPOINT };

  console.log(`Creating RustFS user '${key.user}' with policy '${key.user}' on: ${key.prefixes.join(", ")}`);
  rc(
    `set -e
     rc alias set root "$ENDPOINT" "$ROOT_AK" "$ROOT_SK" >/dev/null
     rc admin policy create root "$SITE_USER" "/w/$SITE_USER.json"
     rc admin user add root "$SITE_USER" "$SITE_SK"
     rc admin policy attach root "$SITE_USER" --user "$SITE_USER"`,
    env,
  );

  console.log(`Checking the new pair can write ${BUCKET}/${key.probe}`);
  rc(
    `set -e
     rc alias set site "$ENDPOINT" "$SITE_USER" "$SITE_SK" >/dev/null
     echo probe | rc pipe "site/${BUCKET}/${key.probe}" >/dev/null
     rc object remove "site/${BUCKET}/${key.probe}" >/dev/null`,
    env,
  );

  console.log(`Storing the pair in ${args.repo}'s environment ${key.environment}`);
  ensureEnvironment(key);
  gh(["secret", "set", "SITES_S3_ACCESS_KEY_ID", "--env", key.environment, "-R", args.repo], key.user);
  gh(["secret", "set", "SITES_S3_SECRET_ACCESS_KEY", "--env", key.environment, "-R", args.repo], SITE_SK);
}

console.log(`Done. Publish: gh workflow run site.yml -R ${args.repo} --ref ${args.branch}
The publish job's log must no longer warn "no SITES_S3_* secrets".
Older repository secrets (HTTPEERS_S3_*) are not read by site.yml; delete them if nothing else uses them.`);
