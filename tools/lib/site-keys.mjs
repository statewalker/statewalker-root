// What tools/site-keys.mjs creates, as data: the RustFS policies of a project's site keys and the
// GitHub environments they go into (statewalker-root#511; ADR
// subjects/sites/adr/2026-12-04-per-project-site-deploys.md; statewalker-ci's site.yml reads them).

/** Where the sites live unless --variables names another place. */
export const DEFAULT_TARGET = { endpoint: "https://s3.httpeers.net", bucket: "sites", previewZone: "httpeers.net", domains: {} };
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const USER = /^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/;

/** The host pattern of a project's pull request previews: site.yml's `pr-<n>-<preview-name>.<zone>`. */
export function previewHostPattern(name, zone = DEFAULT_TARGET.previewZone) {
  if (!NAME.test(name ?? "")) throw new Error(`not a preview name: '${name}' (lowercase letters, digits, hyphens)`);
  return `pr-*-${name}.${zone}`;
}

function checkPrefix(prefix) {
  if (!HOST.test(prefix.replace(/^pr-\*-/, ""))) throw new Error(`not a host name: '${prefix}'`);
}

// A policy's `*` matches any characters, `-` and `/` included, so `pr-*-vcs.httpeers.net/*` alone
// also reaches `pr-12-webrun-vcs.httpeers.net/` (another project's previews) and
// `pr-3-x.httpeers.net/a-vcs.httpeers.net/` (a path under any preview). These deny both: a
// `pr-<n>-` host whose name only ends in `-<name>`, and `-<name>.httpeers.net/` past a `/`.
function previewOverreach(prefix) {
  const preview = /^pr-\*-(.*)$/.exec(prefix);
  return preview ? [`pr-*-*-${preview[1]}`, `pr-*/*-${preview[1]}`] : [];
}

/** List, read, write and delete inside each prefix of the bucket, and nowhere else. */
export function sitePolicy(prefixes, bucket = DEFAULT_TARGET.bucket) {
  if (prefixes.length === 0) throw new Error("not a host name: no prefixes");
  prefixes.forEach(checkPrefix);
  const denied = prefixes.flatMap(previewOverreach);
  const deny = denied.length === 0 ? [] : [
    {
      Effect: "Deny",
      Action: ["s3:ListBucket"],
      Resource: [`arn:aws:s3:::${bucket}`],
      Condition: { StringLike: { "s3:prefix": denied.map((p) => `${p}/*`) } },
    },
    {
      Effect: "Deny",
      Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      Resource: denied.map((p) => `arn:aws:s3:::${bucket}/${p}/*`),
    },
  ];
  return {
    Version: "2012-10-17",
    Statement: [
      ...deny,
      {
        Effect: "Allow",
        Action: ["s3:ListBucket"],
        Resource: [`arn:aws:s3:::${bucket}`],
        Condition: { StringLike: { "s3:prefix": prefixes.map((p) => `${p}/*`) } },
      },
      {
        Effect: "Allow",
        Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
        Resource: prefixes.map((p) => `arn:aws:s3:::${bucket}/${p}/*`),
      },
    ],
  };
}

export const USAGE = `Usage: node tools/site-keys.mjs <owner/repo> --domain <host> [--domain <host>...]
         [--preview-name <name>] [--user <rustfs user>] [--branch main] [--ssh <user@host>] [--dry-run]
         [--variables <github-variables.json> --environment <GitHub environment> [--preview-environment <GitHub environment>]]`;

/**
 * The storage, bucket and names of another environment, from the file httpeers' `deploy/env` writes
 * for it: the variables statewalker-ci's workflows publish with, so keys and publishing agree.
 */
export function targetOf(variables) {
  const domains = JSON.parse(variables.SITES_DOMAINS ?? "{}");
  return {
    endpoint: variables.SITES_S3_ENDPOINT ?? DEFAULT_TARGET.endpoint,
    bucket: variables.SITES_S3_BUCKET ?? DEFAULT_TARGET.bucket,
    domains,
    previewZone: renamed(DEFAULT_TARGET.previewZone, domains),
  };
}

/** A host under the environment's names: the longest renamed domain it is, or is under, wins. */
export function renamed(host, domains) {
  const from = Object.keys(domains)
    .filter((name) => host === name || host.endsWith(`.${name}`))
    .sort((a, b) => b.length - a.length)[0];
  return from === undefined ? host : host.slice(0, host.length - from.length) + domains[from];
}

export function parseArgs(argv) {
  const args = { domains: [], branch: "main", ssh: process.env.SITE_KEYS_SSH, dryRun: false };
  const value = (i, flag) => {
    if (argv[i + 1] === undefined) throw new Error(`${flag} needs a value\n${USAGE}`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--domain") args.domains.push(value(i++, a));
    else if (a === "--preview-name") args.previewName = value(i++, a);
    else if (a === "--user") args.user = value(i++, a);
    else if (a === "--branch") args.branch = value(i++, a);
    else if (a === "--ssh") args.ssh = value(i++, a);
    else if (a === "--variables") args.variables = value(i++, a);
    else if (a === "--environment") args.environment = value(i++, a);
    else if (a === "--preview-environment") args.previewEnvironment = value(i++, a);
    else if (a === "--dry-run") args.dryRun = true;
    else if (a.startsWith("-")) throw new Error(`unknown option ${a}\n${USAGE}`);
    else if (args.repo === undefined) args.repo = a;
    else throw new Error(`unexpected argument ${a}\n${USAGE}`);
  }
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(args.repo ?? "")) throw new Error(`the repository must be owner/name\n${USAGE}`);
  if (args.domains.length === 0) throw new Error(`at least one --domain is needed\n${USAGE}`);
  for (const d of args.domains) if (!HOST.test(d)) throw new Error(`not a host name: '${d}'`);
  if (!args.ssh && !args.dryRun) throw new Error(`which server? --ssh <user@host>, or SITE_KEYS_SSH\n${USAGE}`);
  // GitHub's secrets cannot be read back: another place's keys never replace today's by default.
  if (args.variables && !args.environment) throw new Error(`--variables needs --environment: which GitHub environment gets the keys?\n${USAGE}`);
  if (args.variables && args.previewName !== undefined && !args.previewEnvironment) {
    throw new Error(`--variables with --preview-name needs --preview-environment\n${USAGE}`);
  }
  args.environment ??= "site-publish";
  args.previewEnvironment ??= "site-preview";
  for (const e of [args.environment, args.previewEnvironment]) if (!NAME.test(e)) throw new Error(`not an environment name: '${e}'`);
  const name = args.repo.split("/")[1].toLowerCase();
  args.user ??= `${name}-site`;
  if (!USER.test(args.user)) throw new Error(`not a RustFS user name: '${args.user}'`);
  if (args.previewName !== undefined) {
    previewHostPattern(args.previewName);
    args.previewUser = `${args.user.replace(/-site$/, "")}-preview`;
  }
  return {
    repo: args.repo,
    domains: args.domains,
    user: args.user,
    previewName: args.previewName,
    ...(args.previewUser ? { previewUser: args.previewUser } : {}),
    branch: args.branch,
    ssh: args.ssh,
    environment: args.environment,
    previewEnvironment: args.previewEnvironment,
    ...(args.variables ? { variables: args.variables } : {}),
    dryRun: args.dryRun,
  };
}

/** One entry per key: its environment, RustFS user, prefixes, policy and the object it checks it can write. */
export function setupPlan(args, target = DEFAULT_TARGET) {
  const domains = args.domains.map((domain) => renamed(domain, target.domains));
  const plan = [
    {
      environment: args.environment,
      branchPolicy: args.branch,
      user: args.user,
      prefixes: domains,
      policy: sitePolicy(domains, target.bucket),
      probe: `${domains[0]}/.site/publish-probe`,
    },
  ];
  if (args.previewName !== undefined) {
    const pattern = previewHostPattern(args.previewName, target.previewZone);
    plan.push({
      environment: args.previewEnvironment,
      user: args.previewUser,
      prefixes: [pattern],
      policy: sitePolicy([pattern], target.bucket),
      probe: `${pattern.replace("*", "0")}/.site/publish-probe`,
    });
  }
  return plan;
}
