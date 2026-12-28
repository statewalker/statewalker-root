// A site's key on a real storage: it cannot touch another site's folder. Needs Docker; without it
// the test is skipped, except in CI, where it must run. For the RustFS that serves the sites and
// for the stable one they would move to. About half a minute.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { sitePolicy, previewHostPattern } from "../lib/site-keys.mjs";
import { rustfsStorage } from "../lib/site-storage-rustfs.mjs";

const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" });
const available = spawnSync("docker", ["info"], { stdio: "ignore" }).status === 0;

for (const image of ["rustfs/rustfs:v1.0.0-rc.5", "rustfs/rustfs:1.0.7"]) {
  test(`a site's key stays in its own folder: ${image}`, { skip: !available && !process.env.CI && "no Docker" }, async (t) => {
    const name = `site-keys-${randomBytes(4).toString("hex")}`;
    const root = { accessKeyId: "root-user", secretAccessKey: randomBytes(16).toString("hex") };
    t.after(() => {
      spawnSync("docker", ["rm", "-fv", name], { stdio: "ignore" });
      spawnSync("docker", ["network", "rm", name], { stdio: "ignore" });
    });
    docker("network", "create", name);
    docker(
      "run", "-d", "--name", name, "--network", name, "--network-alias", "storage",
      "-e", `RUSTFS_ACCESS_KEY=${root.accessKeyId}`, "-e", `RUSTFS_SECRET_KEY=${root.secretAccessKey}`,
      "-e", "RUSTFS_VOLUMES=/data", "-e", "RUSTFS_ADDRESS=0.0.0.0:9000", "-e", "RUSTFS_CONSOLE_ENABLE=false", image,
    );
    const storage = rustfsStorage({ endpoint: "http://storage:9000", bucket: "pages", root, network: name });
    for (let i = 0; ; i++) {
      try {
        storage.ensureBucket();
        break;
      } catch (error) {
        if (i === 20) throw error;
        await sleep(1000);
      }
    }
    storage.ensureBucket(); // again: it is there already

    const site = { user: "one-site", secret: randomBytes(16).toString("hex") };
    const preview = { user: "vcs-preview", secret: randomBytes(16).toString("hex") };
    storage.createKey({ ...site, policy: sitePolicy(["one.example"], "pages") });
    storage.createKey({ ...preview, policy: sitePolicy([previewHostPattern("vcs", "example")], "pages") });

    /** What the pair can do with an object that exists. */
    const can = (pair, key) => {
      const out = storage.rc(
        `rc alias set root "$ENDPOINT" "$ROOT_AK" "$ROOT_SK" >/dev/null
         rc alias set site "$ENDPOINT" "$SITE_USER" "$SITE_SK" >/dev/null
         echo theirs | rc pipe "root/$BUCKET/$KEY" >/dev/null
         if rc cat "site/$BUCKET/$KEY" >/dev/null 2>&1; then echo read; fi
         if rc ls "site/$BUCKET/\${KEY%/*}/" >/dev/null 2>&1; then echo list; fi
         echo mine | rc pipe "site/$BUCKET/$KEY" >/dev/null 2>&1 || true
         if [ "$(rc cat "root/$BUCKET/$KEY")" = mine ]; then echo write; fi
         rc object remove "site/$BUCKET/$KEY" >/dev/null 2>&1 || true
         if ! rc cat "root/$BUCKET/$KEY" >/dev/null 2>&1; then echo delete; fi`,
        { ROOT_AK: root.accessKeyId, ROOT_SK: root.secretAccessKey, SITE_USER: pair.user, SITE_SK: pair.secret, KEY: key },
      );
      return out.split("\n").filter(Boolean).join(" ");
    };
    const everything = "read list write delete";
    assert.equal(can(site, "one.example/index.html"), everything);
    assert.equal(can(site, "two.example/index.html"), "");
    assert.equal(can(site, "one.example.org/index.html"), "");
    assert.equal(can(preview, "pr-7-vcs.example/index.html"), everything);
    assert.equal(can(preview, "pr-7-webrun-vcs.example/index.html"), "");
    assert.equal(can(preview, "pr-7-other.example/index.html"), "");
    assert.equal(can(preview, "vcs.example/index.html"), "");

    // Made again, the old secret stops working.
    storage.check({ ...site, key: "one.example/.site/publish-probe" });
    storage.createKey({ user: site.user, secret: randomBytes(16).toString("hex"), policy: sitePolicy(["one.example"], "pages") });
    assert.throws(() => storage.check({ ...site, key: "one.example/.site/publish-probe" }));
  });
}
