# Gatekeepers for the platform’s agents

2027-01-01. Live page: https://claude.ai/artifact/YAfUhnwsj2GicqcXF4AfBg (copy of 2027-01-01). Ticket: [#1348](https://github.com/statewalker/statewalker-root/issues/1348). The trial is in [2027-01-01-gatekeepers-for-agents/source/](2027-01-01-gatekeepers-for-agents/source/README.md).

**The idea fits the platform, and about half of it is there.** What is missing is the gate itself: today a connected service is open to agents as far as its key reaches. I propose to add a gate in front of outside services first, then conversations that start with no outside access.

## How Cloudflare OS does it

A Gatekeeper is a separate Worker for one service. It holds the sign-in, gives the agent an object with a few typed methods for **one resource** (a repository, an issue, a document), and passes every read and write by the workspace.

Its code does most of what the announcement says, with these differences:

| Promise | What the code does (24 December 2026) |
| --- | --- |
| Agents start with no access | True for services. Reading public web pages is open from the start, and an administrator can give everyone web search and a shared library |
| Agents never hold secrets | True. GitHub’s own token is broad, though (`repo`): the limit to one repository is the Gatekeeper’s |
| Typed, narrow capabilities | True. On GitHub: a repository, an issue or a pull request. Issues without the source code, the example in the announcement, is not offered |
| Mask fields | Rare. The Microsoft calendar shows only busy times, or titles and places too, or everything, as chosen for each connection. I found no general way to hide fields |
| Log every read | True, with the resource it came from |
| Approve sensitive actions | True. Every write waits in a list, and the connector’s author says which kinds a person may approve for good. Merging a pull request never is |
| Sensitive data closes the doors | Built, but only BigQuery marks its data so. Then web pages close and every write waits for a person |
| MCP portals | One server of the portal at a time, or chosen tools of it. Arguments are not limited, so a GitHub server there still reaches every repository |

The last row matters most for us: our agents reach services through MCP.

## What the platform has, and what is missing

For files the platform is already as strict as Cloudflare OS. For outside services it is not.

| Part | The platform today | Missing |
| --- | --- | --- |
| Secrets | Keys stay in the owner’s vault. The agent never sees one, even if the server repeats it | Keys of other members ([#860](https://github.com/statewalker/statewalker-platform/issues/860)), sign-in with OAuth ([#861](https://github.com/statewalker/statewalker-platform/issues/861)) |
| Limits on files | A chat can be held to chosen files by its token, whatever the agent is told | Nothing |
| Limits on services | All tools of a server, for everything its key reaches | **A grant for one resource** |
| Access at the start | Every command its person may use, under the policy | **A start with nothing outside**, and a way to ask for more |
| Approval | Allow, Review, Ask or Block, for a level or one command, with one list of waiting changes | The same choice for one resource |
| Hidden fields | Files a person may not see drop out of answers | Fields in a service’s answers |
| Record of reads | Each answer lists the files read. The log of calls holds the last 500, in memory | **A lasting list**, services included |
| Sensitive data | Nothing | A mark that stops what leaves afterwards |
| Shared views | Chats belong to one person | A check of each viewer, once apps over services are shared |

## How it fits the platform

The gate is a fragment that turns a service into **connections**. A connection is what a person gives to an agent: one resource of a service, the tools allowed on it, the fields left out, and what its writes do.

![The gate between an agent in a chat and a service. The agent’s token names the connection it was given. The gate fixes the repository, hides fields, writes down each read, holds writes for review and marks restricted data. A person gives the connection and accepts writes, and the vault gives the gate the key.](2027-01-01-gatekeepers-for-agents/gate.webp)

Agent in a chat · Its token names what it · was given: “Issues of · acme/shop”\
Gate: a connection · Fixes the repository · Hides fields, such as e-mail · Writes down each read · Holds writes for review · Marks restricted data\
Service · GitHub, a tracker, · any MCP server\
Person: gives a connection, accepts writes\
Vault with the key

Three things make it fit without new machinery:

- **Each tool of a connection is an ordinary command.** The search, the policy, the approvals and the review list work on it unchanged.
- **What is fixed is not an argument.** The agent does not see the repository as something to choose, so it can’t name another one.
- **The chat’s token lists its connections**, as it lists chosen files today. An agent can narrow its token, never widen it.

This completes your idea that capabilities are commands chosen by tags. The tag says what may be done (`git.read`), and the connection says on what (this repository).

### The trial

I wrote a small gate over the platform’s MCP fragment, with a stand-in for a GitHub server. Its three checks pass on Node:

1. As it is today, the agent read the issues of a second repository, e-mail addresses included.
2. With a narrowed token it was refused that tool and every other command, and could not give itself more.
3. Through the gate it got the issues of one repository without the addresses, and the read was written down. After that read, a web search was stopped before anything left.

One limit showed: a field can be hidden only where the service answers with data. Many MCP servers answer with plain text, and there the gate has to refuse or show everything.

## Plan

I recommend steps 1 and 2 together: a gate that the agent can walk around protects nothing. Nothing is started.

| Step | What changes | Done when |
| --- | --- | --- |
| **Gate 1. Connections** | The owner makes connections from an outside MCP server: fixed arguments, chosen tools, hidden fields, and Allow, Review or Ask for its writes. The server’s other tools are no longer offered to agents | An agent given the issues of one repository can’t read another |
| **Gate 2. Nothing outside at the start** | A chat begins with no connection. The person adds one from the message field, or the agent asks for one and says why | An agent asks for a repository, gets it with one click, and goes on |
| **Gate 3. What was read** | Each conversation keeps a lasting list of the files and resources read, and when | A week later the person sees which issues an answer used |
| **Gate 4. Restricted data** | A connection or a folder can be marked restricted. Once a conversation has read it, every call that goes outside waits for a person | After such a read, a web search asks first |
| **Gate 5. GitHub, made by hand** | A connector with its own typed commands: issues, pull requests, files, each granted apart. It shows a change before it is accepted, and merging always asks | An agent works on issues with no access to the code |
| **Gate 6. Network of installed fragments** | The host enforces the addresses a fragment declares (step 2 of the [earlier plan](2026-12-31-cloudflare-os-integration-plan.md)) | A fragment can’t reach a service past the gate |

Gates 1 to 4 carry out step 5 of the earlier plan, and Gate 5 replaces its step 8. Checking each viewer of a shared app (step 9) waits until such apps exist.

One more point is on the live page only.

### What not to copy

- **Their connectors as code.** The GitHub one has about 13,500 lines and needs their kit of the same size. Neither is published on npm, and they expect Cloudflare OS around them.
- **Writes shown as already done.** Their connectors answer later reads as if a waiting write had happened. Each needs a second implementation of every write. Our agent is told that the write waits, which is enough for now.
- **A connector for each service.** One general gate covers every MCP server. Only the services used most deserve one made by hand.

## What was checked

- Cloudflare OS at commit `f348329`, still its latest on 1 January 2027: the code was read, not run again. Its connectors were not tried with real accounts.
- The platform at `b29c8de`: code read, and the trial run on Node only, with a stand-in server and no model.

### Sources

- [Announcement of Cloudflare OS](https://blog.cloudflare.com/cloudflare-os/)
- [Its repository](https://github.com/cloudflare/cloudflare-os): `workshop-shared/src/gatekeeper.ts`, `workshop-backend/src/overseer.ts`, `docs/observers.md`, `docs/unified-fetch.md`, and the READMEs of the GitHub, MCP and MCP portal gatekeepers
- [The platform](https://github.com/statewalker/statewalker-platform): `core.sdk/src/access`, and the fragments assistant, mcp-servers and chat
