#!/usr/bin/env node
// One browser page that stays open between an agent's steps, and the record of what was done on it.
//
//   node page.mjs open <url> <folder> [--port 9400] [--phone] [--dark]   keeps running
//   node page.mjs step "<what the person does>" '<code>' [--port 9400]
//   node page.mjs look [selector] [--port 9400]   the page's names and roles, as text
//   node page.mjs close [--port 9400]
//
// `code` is the body of an async function of Playwright's `page` and `context`. Each step prints what
// it returned, what went wrong on the page meanwhile and its picture, and is a line of
// <folder>/steps.jsonl: { n, what, code, result, errors, picture }.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const argv = process.argv.slice(2);
const flag = (name) => {
  const at = argv.indexOf(`--${name}`);
  return at >= 0 && argv.splice(at, 1).length > 0;
};
const option = (name, otherwise) => {
  const at = argv.indexOf(`--${name}`);
  return at < 0 ? otherwise : argv.splice(at, 2)[1];
};
const port = Number(option("port", "9400"));
const [phone, dark] = [flag("phone"), flag("dark")];
const [command, ...args] = argv;

if (command === "open") await open(...args);
else if (command === "step") await ask("step", { what: args[0], code: args[1] });
else if (command === "look") await ask("look", { selector: args[0] ?? "body" });
else if (command === "close") await ask("close", {});
else {
  console.error("page.mjs open <url> <folder> | step <what> <code> | look [selector] | close");
  process.exit(2);
}

async function ask(path, body) {
  const res = await fetch(`http://127.0.0.1:${port}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
  if (!res) {
    console.error(`no page is open on port ${port}: node page.mjs open <url> <folder>`);
    process.exit(1);
  }
  console.log(await res.text());
  if (!res.ok) process.exitCode = 1;
}

function refusal(headers, port) {
  if (headers.origin || headers.host !== `127.0.0.1:${port}`) return 403;
  return headers["content-type"] === "application/json" ? 0 : 415;
}

function playwright() {
  const from = [import.meta.url, join(process.cwd(), "package.json")];
  for (const place of from)
    for (const name of ["playwright", "playwright-core"])
      try {
        return createRequire(place)(name);
      } catch {}
  throw new Error("Playwright is not found: run this in a folder whose packages have it");
}

async function open(url, folder) {
  const { chromium, devices } = playwright();
  const dir = resolve(folder);
  mkdirSync(dir, { recursive: true });
  const record = join(dir, "steps.jsonl");
  // a page opened anew goes on with the record
  let n = existsSync(record) ? readFileSync(record, "utf8").trim().split("\n").length : 0;
  const browser = await chromium.launch();
  // a signal closes the browser first: without it there is no page to keep
  browser.on("disconnected", () => process.exit(0));
  const context = await browser.newContext({
    ...(phone ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } }),
    colorScheme: dark ? "dark" : "light",
    // what a person downloads and pastes
    acceptDownloads: true,
    permissions: phone ? [] : ["clipboard-read", "clipboard-write"],
  });
  context.setDefaultTimeout(10_000);
  let errors = [];
  const watch = (page) => {
    page.on("pageerror", (e) => errors.push(`error on the page: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
    page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  };
  context.on("page", watch);
  let page = await context.newPage();
  await page.goto(url);

  const step = async ({ what, code }) => {
    if (!what || !code) return [400, "a step has what the person does, and its code"];
    errors = [];
    let result;
    let failed = false;
    try {
      const run = new (async () => {}).constructor("page", "context", code);
      result = await run(page, context);
    } catch (e) {
      failed = true;
      result = `it could not be done: ${e.message}`;
    }
    // a tab that the step opened is where the person is now
    page = context.pages().at(-1) ?? page;
    await page.waitForTimeout(400);
    n++;
    const picture = `${String(n).padStart(3, "0")}.png`;
    await page.screenshot({ path: join(dir, picture) }).catch((e) => errors.push(e.message));
    const done = { n, what, code, result, errors: [...new Set(errors)].slice(0, 10), picture };
    appendFileSync(record, `${JSON.stringify(done)}\n`);
    const text = typeof result === "string" ? result : JSON.stringify(result, null, 1);
    return [
      failed ? 422 : 200,
      [
        `step ${n}, ${join(dir, picture)}`,
        ...(text === undefined ? [] : [text.slice(0, 6000)]),
        ...done.errors.map((e) => `! ${e.slice(0, 400)}`),
      ].join("\n"),
    ];
  };
  const look = async ({ selector }) => [
    200,
    (await page.locator(selector).first().ariaSnapshot()).slice(0, 12_000),
  ];

  let last = Promise.resolve();
  const server = createServer((req, res) => {
    // a step's code runs here, so none is taken from a web page, whatever name it reached us by
    const refused = refusal(req.headers, port);
    if (refused) return res.writeHead(refused).end("only page.mjs may ask");
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      // one at a time, in order
      last = last.then(async () => {
        if (req.url === "/close") {
          res.end("closed");
          return browser.close();
        }
        const body = JSON.parse(Buffer.concat(chunks).toString());
        const [status, text] = await (req.url === "/look" ? look(body) : step(body)).catch((e) => [
          500,
          e.message,
        ]);
        res.writeHead(status).end(text);
      });
    });
  });
  server.listen(port, "127.0.0.1", () => console.log(`open on port ${port}, record in ${dir}`));
}
