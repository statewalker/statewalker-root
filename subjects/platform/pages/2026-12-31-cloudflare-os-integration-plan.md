# Cloudflare OS and the platform: comparison and integration plan

> Dec 31, 2026. Kept copy of [the live page](https://claude.ai/artifact/1YGUAGkobRdsNEeeH4mNbJ), taken 2027-01-01.

Take Cloudflare OS’s safety model, connect the two over MCP, and do not rebuild it on the platform. It is simpler and safer for agents and small apps made on demand. The platform is ahead on files, editors, places to run and extension.

## In common and different

Both run on Durable Objects, load code at run time in isolated Workers, build their agent on pi, and let agents call the same functions people use. They differ in what they are for: Cloudflare OS is one finished product for a company’s staff, and the platform is a base that many applications are made from.

|  | Cloudflare OS | Platform |
| --- | --- | --- |
| Unit | A gadget: `client.js`, `server.js`, a private database | A fragment: commands, views, adapters, a server part, translations |
| Who writes it | The agent, for one person or team | A developer, or an agent in Code studio |
| Default access of an agent | Nothing. A person hands it each resource | Every file and command its member may use, less what path rules hide |
| A write by the agent | In a chat, queued. The agent goes on and the person decides later | Allow, Ask or Block. Ask stops the turn until someone answers |
| Isolation of added code | Server part and page both sandboxed, page with no network | Server part isolated but with free network. Its own React views run in the page |
| Documents | Rows inside a gadget, edited in that gadget | Files in folders, S3, git and other storages, with editors for each kind |
| Code Mode | Yes: the agent writes JavaScript against typed objects | No: tool calls, and a shell whose commands are the platform’s |
| Outside services | About 20 connectors with their own approval rules | MCP servers and storages |
| Apps seen by the public | No, only people with an account | Being added (statewalker-root#1166) |
| Where it runs | Cloudflare. Its own workerd setup for servers is “coming soon” | Browser tab, Node, workerd, CellB, and Cloudflare (local trials only so far) |
| Size | About 56,000 lines in the backend, 20,000 of them in one file | About 45,000 lines in the core packages, 150,000 in the fragments |
| Licence | Apache-2.0, few outside contributions taken | MIT |

## What Cloudflare OS does better

**Safer**

- **An added app has few ways to send data out.** A gadget’s page has no network, and its server only reads public sites. Our guide says to install only fragments you trust as much as the application itself: their server part may call any address, and in Code studio and the kitchen sink their React views run with the owner’s session.
- **An agent starts with no access.** In my trial its code could not see the connected Notes app until I put the connection into the message.
- **Sharing checks the viewer.** Someone who opens a live shared gadget must be able to read, with their own account, what the gadget read. We have nothing like it.
- **Sensitive data closes the doors.** Once a workspace has read data marked restricted, web access stops and every write waits for a person.

**Simpler**

- **A small app is two files.** A method on the server is called from the page as if it were local, and the agent can call it too. Our smallest fragment has several files, a README and tests.
- **One place to decide.** Pending code changes and pending outside writes sit in one box above the message field, with Accept and Discard.

**Nicer**

- **It opens on a question:** “What are we working on?”, one field, three examples. Our applications open on panels and menus.
- **It explains access in plain words** before connecting a service: what it can do, and what still waits for you.
- **Answers can hold a small live view,** drawn in a sandboxed frame while the text streams.

**Easier to develop**

- **A command line made from the API**, with a search by task, that drives a whole agent turn from a script.
- **Written rules for connector authors,** with points where the agent must stop and show its design.

## Where the platform is ahead

- **Files are first class.** Word, Excel, PDF, Markdown and code open in editors, with git, search and folders on several storages.
- **It runs without Cloudflare,** a browser tab included.
- **It can be extended.** A fragment adds commands, views and menus to the whole application. A gadget only fills its own frame.
- **Long work** runs as Workflows people can follow and cancel.
- **Other agents can use it,** since every application is an MCP server. Cloudflare OS is only an MCP client.

Cloudflare OS has gaps of its own. A gadget may still put data into the address of a public site it reads, unless that data was marked restricted. A connected gadget used outside a chat writes at once, as the workspace’s owner. Its MCP connector does not simulate a queued write, so the agent does not see it when it reads back.

## Working together

**Connecting them over MCP makes sense, and it nearly works today.** I ran both here. An agent in Cloudflare OS read a plan in our Notes app, queued a new note, and went on. The note appeared in Notes when I approved it.

It needed a small throwaway bridge, which shows what is missing on our side:

1. Our MCP server speaks only the 2026-07-28 version and refuses the older handshake (2025-06-18) that Cloudflare OS sends.
2. Our tools do not say which ones only read, so each read would wait for approval too.
3. A person cannot sign in to our MCP server yet (statewalker-root#932). The bridge carried the token itself.

The other direction is closed for now: Cloudflare OS offers no MCP server.

### Should it run on top of the platform?

**No, not as fragments.** Its backend already owns users, chats, storage, sharing and approvals, all of which our runtime owns too. Rebuilding it on ours would mean rewriting its core and following a project that changes every day.

**Yes, beside the platform.** Our earlier trials ran it on CellB in Node and in a browser tab, and its interface works in a frame. It can become an external application managed by a fragment once statewalker-root#1040 is built. I would do that only when a customer asks for it, because it brings second accounts and a second set of files.

### What can be reused as code?

**The connectors, perhaps.** Each is a separate Worker with one contract, Apache-2.0, and we have no such connectors. To use one, the platform must play the part of their backend: keep the approval queue and check observers. The packages are not published on npm, and the contract file changed 6 times between 14 and 24 December. So this deserves one trial, not a commitment.

## Plan of integration

Nine steps in three stages, in the order I recommend. Nothing is started. Each step is one ticket unless noted, and platform pull requests wait for the current queue.

### Stage A: connect them, and close our open doors

| Step | What changes in the platform | Done when | Needs |
| --- | --- | --- | --- |
| **OS 1. MCP for today’s clients** | The MCP server also answers the 2025-06-18 handshake, and marks the commands that only read | Cloudflare OS uses the Notes app with no bridge, except for sign-in | Nothing |
| **OS 2. Network of installed fragments** | The host enforces the addresses a fragment lists in its manifest. Today they are only shown | A fragment that calls another address is refused on every host that installs fragments, or the host says it cannot enforce it | Nothing |
| **OS 3. Sign-in for outside agents** | statewalker-root#932, already specified | A person connects Cloudflare OS or Claude to a runtime by signing in | OS 1 |

### Stage B: agents that are safer and wait less

| Step | What changes in the platform | Done when | Needs |
| --- | --- | --- | --- |
| **OS 4. Changes to review** | A third way beside Allow and Ask: *Review*. File changes go to a draft layer the agent reads back. Calls to outside tools are queued. One list to accept or discard | An agent finishes a task with ten changes and nobody at the screen, and the person accepts eight | A decision record, two or three tickets |
| **OS 5. Access by introduction** | A conversation can start with only the folders, commands and services put into it. The agent may ask for one more | An agent told to read another folder cannot, asks, and gets it with one click | Extends the limit to chosen files we have |
| **OS 6. Installed views in a frame** | React views of installed fragments run in a sandboxed frame on an origin of their own, with only their own commands | Such a view cannot read the session or call another fragment | Decision record. Builds on the sandbox fragment |

### Stage C: grow

| Step | What changes in the platform | Done when | Needs |
| --- | --- | --- | --- |
| **OS 7. Blueprints** | “Share as a template” copies a project’s code without its data. A copy can take later versions as a git merge it previews first | Bob changes his copy, Alice publishes a new version, Bob merges it | Uses the git and templates we have |
| **OS 8. One of their connectors** | A trial: their GitHub connector runs beside the platform, with our review list as its approval queue | An agent opens an issue after approval. Then decide: reuse theirs, or write ours | OS 4 |
| **OS 9. Check the viewer** | A shared view over an outside service opens only for people who can read that data themselves | A member without access to the repository is refused the view | OS 8 |

### Covered by other plans

- The start page and the column of recent chats: statewalker-root#1212.
- Building an app from a sentence, undo under each answer, publishing: [the Lovable comparison](2026-12-31-cloudflare-os-and-lovable.md), its steps 1 to 9.
- Running Cloudflare OS beside the platform: statewalker-root#1040.

## Lessons

| Lesson | Where it goes |
| --- | --- |
| Asking at every write teaches people to allow everything. Let the agent finish, then review the whole | OS 4 |
| Rights belong to the task, not to the person who started it | OS 5 |
| A sandbox counts only if the network is closed too | OS 2, OS 6 |
| Sharing an app is also sharing what it has read | OS 9 |
| A small app should need two files | Lovable step 1, with a simple template |
| Say in one sentence what a connection can do and what will still ask | Wording in OS 4 and OS 5 |
| Give agents a way to drive the product without a browser | Later: a command line made from our OpenAPI document |

**Not to copy:** apps that keep their documents to themselves, a single backend that holds everything, and dropping files as the common ground between applications.

## What was checked

- Cloudflare OS at commit `f348329` (24 December 2026): code and documents read, and run here on workerd in its local mode.
- The platform at `db53c49` (31 December 2026): code and documents read, Notes app run on Node.
- The agent’s model was a scripted stand-in. So this says nothing about how well either agent works with a real model.
- Not tried: the connectors to Google, GitHub and others, sharing between two people, and a deployment on Cloudflare.

## Sources

- [Cloudflare OS repository](https://github.com/cloudflare/cloudflare-os): `README.md`, `docs/observers.md`, `docs/blueprints.md`, `workshop-backend/src/overseer.ts`, `agent.ts` and `fetch-loopback.ts`, `workshop-shared/src/gatekeeper.ts`, `mcp-shared/src/client.ts`
- Platform: `docs/reference/run-time-loading.md`, `core.host/src/edge/mcp.ts`, `core.host.workerd/src/fragment-supervisor.ts`, the READMEs of the assistant, agents and MCP fragments
- Earlier notes in statewalker-root: `cloudflare-os-and-camelai-compared.md`, `external-applications-as-fragments.md`, `cloudflare-os-in-a-tab.md`
