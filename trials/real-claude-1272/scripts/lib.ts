// What both trials share: the application on CellB on Node with its page in Chromium, its owner's
// model at MODEL_ENDPOINT, the documents, screenshots, and the record of what was answered.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { servePageFiles } from "@statewalker/core.host/page";
import { createVault, vaultAgent } from "@statewalker/core.shell.browser/vault";
import {
  cellbHost,
  devLogin,
  freePort,
  type HostApp,
  servePage,
  viaFetch,
} from "@statewalker/devkit.app.node/hosts";
import { chromium, type Page } from "playwright-core";

export type Json = any;
// the office fragment's dependency, wherever the application stands
const { strToU8, zipSync } = createRequire(
  new URL("../../../fragments/org.statewalker.office/package.json", import.meta.url),
)("fflate");
export const OUT = process.env.OUT ?? "/tmp/real-claude";
export const MODEL = process.env.MODEL ?? "sonnet";
const ENDPOINT = process.env.MODEL_ENDPOINT ?? "http://127.0.0.1:8790/v1";
/** Steps to run, by a part of their name; all when absent. */
const ONLY = process.env.ONLY?.split(",");

export interface Row {
  step: string;
  kind: string;
  asked?: string;
  expected?: string;
  answer?: string;
  calls?: string[];
  seconds: number;
  error?: string;
  shots: string[];
  more?: Json;
}

export interface Trial {
  page: Page;
  run(command: string, args?: object): Promise<Json>;
  write(path: string, content: string | Uint8Array): Promise<void>;
  read(path: string): Promise<string>;
  shot(name: string): Promise<void>;
  /** Runs a step, records it at once, and goes on when it fails. */
  step(name: string, kind: string, work: (row: Row) => Promise<void>): Promise<void>;
  /** Waits for a job to end; throws what it failed with. */
  job(job: string, minutes?: number): Promise<Json>;
}

export const uri = (path: string) => `resource://notes/${path}`;
export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function trial(
  app: HostApp,
  name: string,
  application: string,
  work: (t: Trial) => Promise<void>,
) {
  mkdirSync(OUT, { recursive: true });
  const reached = await fetch(`${ENDPOINT}/models`).catch(() => undefined);
  if (!reached?.ok) throw new Error(`No model endpoint at ${ENDPOINT}`);
  // early: it says so when there is no Chromium; without the flag, a screenshot cuts the frames of
  // the sites' own addresses
  const args = ["--disable-site-isolation-trials"];
  const browser = process.env.CHROME
    ? await chromium.launch({ args, executablePath: process.env.CHROME })
    : await chromium
        .launch({ args, channel: "chrome" })
        .catch(() => chromium.launch({ args }))
        .catch((e) => {
          throw new Error(`No Chrome or Chromium here; name one with CHROME=/path. ${e.message}`);
        });
  const RT = `alice/${name}`;
  await app.buildWorkerd({ devLogin: true });
  await app.buildWeb();
  const data = `${app.root}data/real`;
  rmSync(data, { recursive: true, force: true });
  rmSync(`${data}-project`, { recursive: true, force: true });
  const host = await cellbHost(app, `${data}-project`, data, { DEBUG_API: "1" });
  const port = await freePort();
  const server = await servePage(app, port, host.fetch, host.connect);
  const rows: Row[] = [];
  try {
    const login = devLogin(host.fetch);
    const api = viaFetch(host.fetch, login);
    const run = (id: string, args: object = {}) => api("runtime", RT, "run", id, args);
    await api("runtime", RT, "create", { id: RT, owner: "alice", application });
    const { header } = await createVault("pw");
    await api("profile", "alice", "vaultCreate", header);
    const { port: storage } = await host.connect(RT, "storage" as never, await login("alice"));
    servePageFiles(
      storage as never,
      async () => {
        throw new Error("no storages here");
      },
      vaultAgent(async () => "pw"),
    );
    await run("system.agents/set-key", { key: "local-claude-cli" });
    for (const [key, value] of Object.entries({
      "system.agents/provider": "openai",
      "system.agents/endpoint": ENDPOINT,
      "system.agents/model": MODEL,
      "system.agents/fast-model": process.env.FAST_MODEL ?? MODEL,
      "org.statewalker.assistant/policy-write": "allow",
    }))
      await run("system.workbench/set-setting", { key, value, scope: "user" });

    const context = await browser.newContext({
      viewport: { width: 1920, height: 1000 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => console.log("page error:", e.message));
    const row = (step: string, kind: string): Row => ({ step, kind, seconds: 0, shots: [] });
    let now = row("start", "start");
    const t: Trial = {
      page,
      run,
      async write(path, content) {
        await run("system.files/write", {
          uri: uri(path),
          ...(typeof content === "string"
            ? { text: content }
            : { base64: Buffer.from(content).toString("base64") }),
        });
      },
      read: async (path) => (await run("system.files/read", { uri: uri(path) })).text as string,
      async shot(file) {
        await page.waitForTimeout(1200);
        for (const toast of await page.getByRole("button", { name: "Close toast" }).all())
          await toast.click({ timeout: 1500 }).catch(() => {});
        // twice as dense only as it is taken: frames of another address are cut otherwise
        const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
        const cdp = await context.newCDPSession(page);
        await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
        const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
        writeFileSync(`${OUT}/${name}-${file}.png`, Buffer.from(data, "base64"));
        await cdp.send("Emulation.clearDeviceMetricsOverride");
        now.shots.push(`${name}-${file}.png`);
      },
      async step(step, kind, work) {
        if (ONLY && kind !== "setup" && !ONLY.some((o) => step.includes(o))) return;
        now = row(step, kind);
        const mine = now;
        const at = Date.now();
        try {
          await work(mine);
        } catch (e) {
          mine.error = String((e as Error).message ?? e).slice(0, 2000);
          await page.screenshot({ path: `${OUT}/${name}-failed-${rows.length}.png` }).catch(() => {});
        }
        mine.seconds = Math.round((Date.now() - at) / 1000);
        rows.push(mine);
        writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ model: MODEL, rows }, null, 1));
        console.log(`${mine.error ? "FAILED" : "ok"}\t${mine.seconds}s\t${step}\t${mine.error ?? ""}`);
      },
      async job(job, minutes = 20) {
        const end = Date.now() + minutes * 60_000;
        for (;;) {
          const state = await run("system.jobs/get", { job });
          if (state.error) throw new Error(JSON.stringify(state.error));
          if (state.ended !== undefined) return state;
          if (Date.now() > end) throw new Error(`The job was still running after ${minutes} minutes`);
          await pause(500);
        }
      },
    };
    await page.goto(`http://127.0.0.1:${port}/?runtime=${encodeURIComponent(RT)}`);
    await page.evaluate(() => (window as Json).pm.booted);
    await work(t);
    // what the platform counted, when it counts
    const usage = await run("system.agents/usage").catch(() => undefined);
    writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ model: MODEL, rows, usage }, null, 1));
  } finally {
    await browser.close();
    server.close();
    await host.close();
  }
}

const xml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const zip = (parts: Record<string, string>) =>
  zipSync(Object.fromEntries(Object.entries(parts).map(([n, x]) => [n, strToU8(x)])));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const types = (parts: string) =>
  `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${parts}</Types>`;
const rels = (...of: [string, string, string][]) =>
  `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${of.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join("")}</Relationships>`;
export function docx(paragraphs: [string, number?][]): Uint8Array {
  const body = paragraphs
    .map(
      ([text, level]) =>
        `<w:p>${level === undefined ? "" : `<w:pPr><w:outlineLvl w:val="${level}"/></w:pPr>`}<w:r>${level === undefined ? "" : '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>'}<w:t>${xml(text)}</w:t></w:r></w:p>`,
    )
    .join("");
  return zip({
    "[Content_Types].xml": types(
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    ),
    "_rels/.rels": rels(["r1", "officeDocument", "word/document.xml"]),
    "word/document.xml": `${HEAD}<w:document ${W}><w:body>${body}</w:body></w:document>`,
  });
}
export function xlsx(sheet: string, rows: string[][]): Uint8Array {
  const M = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const cells = rows
    .map(
      (row, r) =>
        `<row r="${r + 1}">${row.map((text, c) => `<c r="${"ABCDEF"[c]}${r + 1}" t="inlineStr"><is><t>${xml(text)}</t></is></c>`).join("")}</row>`,
    )
    .join("");
  return zip({
    "[Content_Types].xml": types(
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
    ),
    "_rels/.rels": rels(["r1", "officeDocument", "xl/workbook.xml"]),
    "xl/workbook.xml": `${HEAD}<workbook ${M} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${sheet}" sheetId="1" r:id="r1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": rels(["r1", "worksheet", "worksheets/sheet1.xml"]),
    "xl/worksheets/sheet1.xml": `${HEAD}<worksheet ${M}><sheetData>${cells}</sheetData></worksheet>`,
  });
}
