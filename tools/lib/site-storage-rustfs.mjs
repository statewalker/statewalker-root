// How tools/site-keys.mjs makes a limited key on a storage. One file per kind of S3 service, each
// exporting a function that returns these three; RustFS is the first.
//
//   ensureBucket()                       the bucket exists afterwards
//   createKey({ user, secret, policy })  a pair that can do what the policy allows, and no more;
//                                        an existing user gets the new secret and policy
//   check({ user, secret, key })         throws unless the pair can write and delete that object
//
// RustFS is asked through its own client `rc`, in a container. Every key reaches it through the
// environment, never argv.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const RC_IMAGE = "rustfs/rc:v0.1.37";

/** `root` is the storage's own pair, { accessKeyId, secretAccessKey }; `network` a Docker network. */
export function rustfsStorage({ endpoint, bucket, root, network }) {
  const rc = (script, env, folder) => {
    const all = { ENDPOINT: endpoint, BUCKET: bucket, ...env };
    return execFileSync(
      "docker",
      [
        "run", "--rm", "-i",
        ...(network ? ["--network", network] : []),
        ...(folder ? ["-v", `${folder}:/w:ro`] : []),
        ...Object.keys(all).flatMap((name) => ["-e", name]),
        "--entrypoint", "sh", RC_IMAGE, "-c", `set -e\n${script}`,
      ],
      { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, ...all } },
    );
  };
  const asRoot = { ROOT_AK: root.accessKeyId, ROOT_SK: root.secretAccessKey };
  const login = 'rc alias set root "$ENDPOINT" "$ROOT_AK" "$ROOT_SK" >/dev/null';

  return {
    rc,
    ensureBucket: () => rc(`${login}\nrc ls "root/$BUCKET" >/dev/null 2>&1 || rc mb "root/$BUCKET"`, asRoot),
    createKey({ user, secret, policy }) {
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), "site-keys-"));
      try {
        // The container runs as its own user; a policy is not secret.
        fs.chmodSync(folder, 0o755);
        fs.writeFileSync(path.join(folder, "policy.json"), JSON.stringify(policy, null, 2), { mode: 0o644 });
        rc(
          `${login}
           rc admin policy create root "$SITE_USER" /w/policy.json
           rc admin user add root "$SITE_USER" "$SITE_SK"
           rc admin policy attach root "$SITE_USER" --user "$SITE_USER"`,
          { ...asRoot, SITE_USER: user, SITE_SK: secret },
          folder,
        );
      } finally {
        fs.rmSync(folder, { recursive: true, force: true });
      }
    },
    check: ({ user, secret, key }) =>
      rc(
        `rc alias set site "$ENDPOINT" "$SITE_USER" "$SITE_SK" >/dev/null
         echo probe | rc pipe "site/$BUCKET/$KEY" >/dev/null
         rc object remove "site/$BUCKET/$KEY" >/dev/null`,
        { SITE_USER: user, SITE_SK: secret, KEY: key },
      ),
  };
}
