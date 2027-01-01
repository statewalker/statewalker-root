// TRIAL, not for merging: what a gatekeeper adds on top of an outside server's tools as they are now.
import { fragmentPackage, testApplication } from "@statewalker/core.host.node/testing";
import { type Command, commandsOf, defineFragment, withServer } from "@statewalker/core.sdk";
import { asAgent, attenuate } from "@statewalker/core.sdk/access/tokens";
import l10n from "@statewalker/system.l10n";
import workbench from "@statewalker/system.workbench";
import { afterAll, beforeAll, expect, test } from "vitest";
import * as api from "../src/api.js";
import runtimeHalf from "../src/index.js";
import { mcpServersServer } from "../src/server.js";
import { outside } from "./outside.js";

const pkg = (id: string) => fragmentPackage(new URL(`../../${id}/`, import.meta.url));
const TOOLS = [
  {
    name: "list_issues",
    description: "Lists the issues of a repository.",
    inputSchema: {
      type: "object",
      properties: { owner: { type: "string" }, repo: { type: "string" }, state: { type: "string" } },
      required: ["owner", "repo"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "search",
    description: "Searches the web.",
    inputSchema: { type: "object", properties: { q: { type: "string" } }, required: ["q"] },
    annotations: { readOnlyHint: true },
  },
];
const ISSUES = [{ title: "Crash", author: { login: "eve", email: "eve@example.com" } }];

/** A connection a person gave: one tool, its resource fixed, fields hidden, each read written down. */
interface Connection {
  name: string;
  tool: string;
  fixed: Record<string, unknown>;
  hide: string[];
  restricted?: boolean;
}
const reads: { connection: string; args: unknown; agent?: string }[] = [];
let sawRestricted = false;
const hidden = (value: unknown, path: string[]): unknown => {
  if (Array.isArray(value)) return value.map((v) => hidden(v, path));
  if (!value || typeof value !== "object") return value;
  const [first = "", ...rest] = path;
  const o = { ...(value as Record<string, unknown>) };
  if (!(first in o)) return o;
  if (rest.length) o[first] = hidden(o[first], rest);
  else delete o[first];
  return o;
};
const GATE = "org.example.gate";
const gate = (connections: Connection[]) =>
  defineFragment({
    id: GATE,
    start: (ctx) => {
      for (const c of connections) {
        const command: Command = {
          id: `${GATE}/${c.name}`,
          source: GATE,
          title: c.name,
          access: "read",
          expose: ["agent"],
          // what is fixed is no argument: the agent can't even name another repository
          input: {
            type: "object",
            properties: c.tool === "search" ? { q: { type: "string" } } : { state: { type: "string" } },
            additionalProperties: false,
          } as never,
          async run(args, caller) {
            const { agent } = caller ? ctx.runtime.principal({ caller }) : {};
            // what leaves for elsewhere after restricted data was read
            if (sawRestricted && !c.restricted) throw new Error("restricted data was read: ask a person");
            const answer = (await ctx.runtime.run({ id: `${api.ID}/tracker--${c.tool.replace("_", "-")}` } as never, {
              ...(args as object),
              ...c.fixed,
            })) as api.Answer;
            reads.push({ connection: c.name, args: { ...(args as object), ...c.fixed }, ...(agent ? { agent } : {}) });
            if (c.restricted) sawRestricted = true;
            let shown: unknown = answer.text;
            try {
              shown = c.hide.reduce((v, p) => hidden(v, p.split(".")), JSON.parse(answer.text) as unknown);
            } catch {
              // a text that is no JSON has no fields to hide
              if (c.hide.length) throw new Error("fields can't be hidden in this answer");
            }
            return { ...answer, text: typeof shown === "string" ? shown : JSON.stringify(shown) };
          },
        };
        ctx.workspace.registry.addCommand(command);
      }
      return undefined;
    },
    contributes: [],
  });

let app: Awaited<ReturnType<typeof testApplication>>;
let server: Awaited<ReturnType<typeof outside>>;
let agent: string;
// biome-ignore lint/suspicious/noExplicitAny: an answer is any JSON
const run = async (token: string, id: string, args: object): Promise<any> => {
  const res = await app.host.fetch(
    new Request("http://local/api/runtime/run", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: app.runtime, args: [id, args] }),
    }),
  );
  return { status: res.status, ...((await res.json()) as object) };
};
/** A token that runs these commands alone: an agent that starts with nothing else. */
const given = (token: string, ids: string[]) =>
  attenuate(token, `check if operation($o), $o != "run" or command($c), {ids}.contains($c);`, { ids: new Set(ids) } as never);
beforeAll(async () => {
  server = await outside({
    tools: TOOLS,
    call: (name, args) => ({
      content: [{ type: "text", text: name === "search" ? `found ${args.q}` : JSON.stringify(ISSUES.map((i) => ({ ...i, repo: args.repo }))) }],
    }),
  });
  const parts = await Promise.all(["system.files", "system.jobs", "org.statewalker.build", "org.statewalker.search"].map(pkg));
  app = await testApplication(
    [
      l10n,
      workbench,
      ...parts,
      withServer(runtimeHalf, mcpServersServer({ internalHosts: ["127.0.0.1"] }), { version: "0.0.0" }),
      gate([
        { name: "issues", tool: "list_issues", fixed: { owner: "acme", repo: "shop" }, hide: ["author.email"], restricted: true },
        { name: "web", tool: "search", fixed: {}, hide: [] },
      ]),
    ],
    { owner: "alice" },
  );
  await commandsOf(app, api).addServer({ name: "Tracker", address: server.address });
  agent = asAgent((await app.host.login("alice")) as string, "assistant");
}, 60_000);
afterAll(() => server.close());

const LIST = `${api.ID}/tracker--list-issues`;
const ISSUES_OF = `${GATE}/issues`;
const WEB = `${GATE}/web`;

test("today: an agent reads any repository the key reaches, e-mail included, without a question", async () => {
  const { value } = await run(agent, LIST, { owner: "acme", repo: "salaries" });
  expect(value.text).toContain("salaries");
  expect(value.text).toContain("eve@example.com");
});

test("an agent that starts with nothing is refused every command it was not given", async () => {
  const held = given(agent, [ISSUES_OF]);
  const refused = await run(held, LIST, { owner: "acme", repo: "salaries" });
  expect(refused.status).toBe(403);
  expect((await run(held, "system.files/list", {})).status).toBe(403);
  // and it can't give itself more
  expect((await run(given(held, [LIST]), LIST, { owner: "acme", repo: "shop" })).status).toBe(403);
});

test("the gate fixes the repository, hides a field, and writes the read down", async () => {
  const held = given(agent, [ISSUES_OF, WEB]);
  expect((await run(held, WEB, { q: "weather" })).value.text).toBe("found weather");
  const other = await run(held, ISSUES_OF, { repo: "salaries" });
  expect(other.status).toBe(400);
  const { value } = await run(held, ISSUES_OF, { state: "open" });
  expect(value.text).toBe('[{"title":"Crash","author":{"login":"eve"},"repo":"shop"}]');
  expect(reads.at(-1)).toMatchObject({
    connection: "issues",
    agent: expect.stringMatching(/^assistant/),
    args: { owner: "acme", repo: "shop", state: "open" },
  });
  // restricted data was read: what would carry it away stops
  const sent = server.asked.length;
  const after = await run(held, WEB, { q: "Crash eve" });
  expect(server.asked).toHaveLength(sent);
  expect(after.status).not.toBe(200);
  expect(JSON.stringify(after)).toContain("went wrong");
});
