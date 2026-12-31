// The page a review keeps open: no web page may give it a step, and a signal ends it. Needs
// Playwright, so it is skipped where there is none.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { request } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../../.claude/skills/review-app/scripts/page.mjs", import.meta.url),
);
const PORT = 9473;
let playwright = true;
try {
  createRequire(import.meta.url).resolve("playwright");
} catch {
  playwright = false;
}

const post = (headers) =>
  new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port: PORT, path: "/step", method: "POST", headers },
      (res) => resolve(res.resume().statusCode),
    );
    req.on("error", reject).end(JSON.stringify({ what: "x", code: "return 1" }));
  });

test("only page.mjs gives steps, and a signal ends the page", { skip: !playwright }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "review-app-"));
  const page = spawn(process.execPath, [script, "open", "about:blank", dir, "--port", `${PORT}`]);
  const ended = once(page, "exit");
  try {
    await once(page.stdout, "data");
    const json = { "content-type": "application/json" };
    assert.equal(await post({ ...json, origin: "http://example.com" }), 403);
    assert.equal(await post({ ...json, host: `evil.example:${PORT}` }), 403);
    assert.equal(await post({ "content-type": "text/plain" }), 415);
    assert.equal(await post(json), 200);
    page.kill("SIGTERM");
    const late = setTimeout(() => page.kill("SIGKILL"), 5000);
    const [, signal] = await ended;
    clearTimeout(late);
    assert.notEqual(signal, "SIGKILL");
  } finally {
    page.kill("SIGKILL");
  }
});
