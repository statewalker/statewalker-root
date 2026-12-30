# What would it take to offer Val Town's functions on the platform?

Research for `statewalker/statewalker-root#1141`, 2026-12-29. Read and run:

- Val Town's [documentation](https://docs.val.town/llms-full.txt), [limits](https://www.val.town/limits),
  [announcement](https://blog.val.town/winding-down), and its repositories
  [vt](https://github.com/val-town/vt), [plugins](https://github.com/val-town/plugins),
  [vtlsp](https://github.com/val-town/vtlsp), [sdk](https://github.com/val-town/sdk) and
  [deno-http-worker](https://github.com/val-town/deno-http-worker);
- statewalker-platform `a895ff7`, cellb.dev `main` of the same day.

**(run)** marks what was run here, **(inference)** this note's own reasoning; the rest was read.

## Short answer

- **Val Town is closing.** Code is read-only since 10 December 2026, everything stops on
  10 January 2027, and the team plans to open its source on 1 February 2027. Its founder says it
  "couldn't compete in the cloud computing space".
- **The platform already has most of the parts.** Files, git, builds, an editor, agents, MCP, jobs,
  SQLite per instance, alarms and a loader for code given at run time are there. No fragment joins
  them into "save a file, it runs".
- **Real vals run unchanged (run).** Seven of Val Town's own templates and examples ran on CellB in
  Node and on workerd, with small stand-ins for its standard library.
- **Three things are missing in the platform itself:** a public address for user code, secrets that
  work while nobody has the page open, and email.
- **Recommendation:** build one fragment for private use first (scripts, crons and small tools for the
  runtime's members). It needs no change to the platform's core. Decide on public addresses after.

## What Val Town is

A **val** is a folder of TypeScript files, always deployed. Saving makes a new version in about
100 ms. A file can have a trigger:

| Trigger | The file exports | Val Town gives |
| --- | --- | --- |
| HTTP | `(Request) => Response` | an address `<name>.val.run`, or the owner's domain |
| Cron | a function; it gets `lastRunAt` | an interval or a cron expression, in UTC |
| Email | a function; it gets the message | an address `<name>@valtown.email` |

Each val also has a SQLite database, blobs, environment variables, logs, and access rules. People
copy each other's vals ("remix"), branch them and send pull requests. An agent (Townie), an MCP
server and a command line do all of this too.

Vals ran on Deno. Its team [joined Cloudflare](https://deno.com/blog/cloudflare) and ends its work
on the runtime after another year, so copying the runtime makes no sense. The seven vals below used
only one thing of Deno's: `Deno.env.get`.

## What the platform has for each function

| Val Town | On the platform today | What is missing |
| --- | --- | --- |
| Folder of files | A Project in `system.files` | A manifest entry for triggers |
| Editor with types | `org.statewalker.typescript` | Types of npm packages (statewalker-platform#394) |
| Deploy on save | `org.statewalker.build` and `build-bundle` rebuild on change | Rules for `npm:` and `https:` imports; running the result |
| Running code | Worker Loader, given to a server part as `ctx.loader` | A runner. statewalker-platform#381 asks for one too |
| HTTP address | `/runtimes/<user>/<name>/fragments/<id>/…` | See "Public addresses" |
| Cron | One alarm per fragment instance (`ctx.alarm`) | Cron expressions, and a list of what is due |
| Email | Nothing. CellB has no email events and no `send_email` | All of it |
| SQLite per val | SQLite of a keyed instance (`ctx.storage`) | A view to browse it |
| Blobs | Files of the Project, or `ctx.files` | A small API with Val Town's names |
| Secrets | The owner's vault | See "Secrets" |
| Logs | Jobs keep a log and progress (`system.jobs`) | Logs per run of a val, and how long they stay |
| Versions, branches | `org.statewalker.git` | Pull requests and "remix" as one action |
| Townie | `system.agents`, `org.statewalker.assistant` | Nothing but the new commands |
| MCP server | `POST …/mcp`, from commands exposed to it | Sign-in for outside clients (#932) |
| Who may open it | Access lists and path rules | Applying them to a val's address |
| Teams | `system.members` | — |
| Public gallery | Nothing | Left out here: it is a service to operate, not a block |

## The trial (run)

[`val-town-on-the-platform/`](val-town-on-the-platform/README.md) has one Durable Object per val. It
keeps the val's database, blobs, log and alarm, and loads the val's bundle in a Worker of its own.

| Val | Uses | CellB, Node | workerd |
| --- | --- | --- | --- |
| `templates/basic-html-starter` | static files | works | works |
| `templates/react-hono-starter` | Hono, React in the page | server answers | server answers |
| `templates/hono-jsx-starter` | Hono, state in memory | works | works |
| `templates/form-to-sqlite` | SQLite, a form | row stored and listed | row stored and listed |
| `templates/uptime-monitor-email-alert` | cron, blob, email | first run ends well | first run ends well |
| `templates/rss-to-email-digest` | cron, an npm package on Node's modules | reads the live feed | reads the live feed |
| `examples/cached-api-proxy` | cron, blob, a secret | 503 while the cache is empty, as written | the same |

- **Speed:** bundling took 6 to 56 ms with native esbuild. The first answer of a val took 73 to
  130 ms on CellB and 10 to 18 ms on workerd (246 ms for the very first, with the host's start). Later
  answers took 2 to 10 ms.
- **A val must be loaded inside its first call.** `form-to-sqlite` creates its table while its module
  loads. Loaded before the call, it failed, since no storage is attached yet. The bundle therefore
  imports each entry when it is first called.

**What this does not show.** The vals were chosen from Val Town's own templates, so they are tidy.
The two that send email had no reason to, so no email was sent. The API key of the last one was not
given. Hono 5.0.6 was used where some vals ask for 4. No page was opened in a browser. Not tried: Val Town's sign-in, streamed answers, WebSockets,
vals that import other people's vals, the browser tab, Cloudflare. The platform builds with
esbuild-wasm, which #969 measured 10 to 20 times slower than native.

## How it could be built

One fragment, `org.statewalker.vals` as a working name:

1. **A val is a Project** whose manifest lists its triggers: a file, and `http` or a cron expression.
   Its history is its git repository.
2. **It is built by `build-bundle`**, with rules for `npm:` imports and for `esm.town/v/std/*`, which
   the fragment's own small library replaces.
3. **Each val has a keyed instance** of the fragment. The instance holds its triggers, log and alarm,
   and starts the loaded Worker for each run. The alarm is set to the next cron due.
4. **The val's own database is a second instance.** In the trial the val's SQL reached the log's
   tables too, because both were in one database.
5. **The Worker gets only what the call hands it**: SQL, blobs, email, its variables. It gets no
   token of the platform.
6. **Commands** run a file, read logs, query the database, set a trigger. Exposed to agents and MCP,
   they are what Townie and Val Town's MCP server did.
7. **Views:** the vals and their triggers, the log, the data.

The runner of points 3 to 5 is close to what statewalker-platform#381 needs, a live Worker behind
code studio's preview. They should share it **(inference)**.

### Public addresses

This is the largest gap, and a decision rather than a task. Today:

- the edge asks for a platform token on every route of a runtime, so a webhook or a visitor gets a 401;
- a fragment's `fetch` never receives `Authorization` or cookies, and cannot set cookies, so a val
  could not sign its own visitors in;
- the request and the answer pass whole, not streamed;
- there is no host name per val. User code on the workbench's own origin would share its origin with
  the workbench, so each val needs an origin of its own.

#1040 has the same open questions for whole applications (origins, routing, authentication). One
answer should serve both.

### Secrets

The vault opens only from its owner's page, and an opened secret stays in memory until the runtime
sleeps. A cron at night would find it locked. The ADR
[external-application-declaration](../adr/2026-12-23-external-application-declaration.md) decided on
secrets kept encrypted on the host for external applications. Vals need the same store. It is not
built, and where the host's key comes from is open.

### Trust

- On CellB in Node, a loaded Worker is a thread of the same process. With `nodejs_compat`, it can read
  the host's variables unless a flag prevents it
  ([run-time loading](https://github.com/statewalker/statewalker-platform/blob/main/docs/reference/run-time-loading.md)).
  Vals written by the runtime's own members fit there. Vals from strangers do not **(inference)**.
- workerd and Cloudflare run each in an isolate of its own.
- A val can call any public address. A runaway cron needs a limit on time, memory and runs.

## Order

| Step | Gives | Needs |
| --- | --- | --- |
| 1. The fragment, in code studio | Save and run, crons, SQLite, blobs, logs; members only | Nothing new in the core |
| 2. Secrets on the host | Crons and tools that call outside services | The host's key (#1040) |
| 3. Public addresses | Webhooks, sites, APIs | The decision on origins (#1040) |
| 4. Import from Val Town | Its users' code and data | Step 1, and a user to try it with |
| 5. Email in and out | Email triggers and alerts | A provider, or Cloudflare's; none on CellB |

Step 1 alone is useful: small automations over a person's own files, on their own machine or in a
tab. That is also what Val Town could not offer **(inference)**. A tab runs crons only while it is open.

## Should we?

- **For:** the code is small, the parts exist, and the function is easy to show. Val Town's users are
  looking for a place now.
- **Against:** Val Town had these functions, users and four years, and closes for commercial reasons.
  A public service of the same kind would meet the same market. ADR
  [blocks-sandclaw-and-managed-services](../../../docs/adr/2026-11-27-blocks-sandclaw-and-managed-services.md)
  keeps running services out of StateWalker anyway.
- So: a fragment people run themselves, shown as a prototype, not a hosting service.
- **Not worth racing for:** an importer before 10 January. After that date the API and `esm.town` stop,
  so vals that import others' code break unless it was copied.
- **On 1 February,** read Val Town's source, if it is published as announced: its licence, and how it
  handles versions, logs and triggers.

What can be reused now: `vt` and `plugins` are MIT, and the skills in `plugins` describe the functions
well. `vtlsp`'s packages are ISC, and `deno-http-worker` names its licence (MIT) in `package.json` only.
How `vtlsp` and the `sdk` could serve the code editor is in
[typescript-in-the-code-editor](typescript-in-the-code-editor.md).
