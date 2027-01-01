# Cloudflare OS, Lovable and the platform

> Dec 31, 2026. Kept copy of [the live page](https://claude.ai/artifact/6Yt2KUPoozzgf3t4maFjtq), taken 2027-01-01.

The platform already has most of what is under Lovable: a coding agent, builds, a preview, data, schedules, git, releases. It lacks what makes Lovable easy for someone who reads no code: starting from a sentence, pointing at the page, an agent that tries the page itself, and accounts for the app’s own users. Cloudflare OS is the better model for safety, Lovable for the way of working. Open Lovable has ideas but no code worth taking.

I recommend nine steps, starting with “start from a sentence”. Nothing is built until Mikhail chooses.

## The three products

|  | Cloudflare OS | Lovable | Open Lovable |
| --- | --- | --- | --- |
| Made for | Colleagues in one company who make small private apps | Anyone who wants a web or phone app online | A demo by Firecrawl: a page, often a copy of an existing site, made in a chat |
| What the agent writes | One script for the page, one Durable Object class for the server. The page can import no npm package except `capnweb` | A full web app (TanStack Start) with npm packages, or a phone app | A React page with Vite and Tailwind, no server part |
| Where the app is seen | Inside the workspace, by people with an account | At its own address, public by default on the Free and Pro plans | In a sandbox at Vercel or E2B, set to end after 15 or 30 minutes |
| Data and users | A small database per app; users are the workspace’s accounts | A database, files and sign-in for the app’s own users, with rules on who sees which row | None |
| How a person corrects it | In the chat; an app can tell the agent what is selected in it | In the chat, or by clicking an element, editing its text, drawing on it or leaving a comment | In the chat |
| How the agent checks its work | It calls the app’s own functions. I found no browser or screenshot among its agent’s tools | It reads logs, runs tests, and uses the app in a remote browser: clicks, forms, screenshots, phone size | It reads Vite’s errors |
| Trying a change safely | Changes stay in the chat until accepted, then become a commit | Drafts: a copy of the app, usually with its own database and example data | None |
| Protection | The app starts with no access. It may read public sites and write to none. Writes to outside services wait for approval | Security checks after each change and before publishing; keys stay on the server | Its server has no sign-in, on an API that can run commands |
| Passing an app on | Blueprints: the code without the data, with later updates | Copies (“remix”), templates, two-way sync with GitHub | A ZIP file |
| Licence | Apache 2.0 | Closed; the code of your app is yours to export | MIT |

**Cloudflare OS against Lovable.** Cloudflare OS limits what an app can be, and gets safety and speed from it. Lovable allows any web app, and pays with checks, database rules and a hosted service. The platform can offer both: its scripts and notebooks are close to the first, web apps with their own Worker ([root#1176](https://github.com/statewalker/statewalker-root/issues/1176)) to the second.

**Open Lovable’s code should not be reused.** It keeps one sandbox and one conversation for the whole server, guesses which file to edit partly from words in the request, and needs Firecrawl plus Vercel or E2B. Two of its ideas are useful: starting from an existing site, and taking a brand’s colours and fonts from its address.

## What the platform has and lacks

| Feature | On the platform today | Missing |
| --- | --- | --- |
| Start from a sentence | Partly: New Project with templates (dashboard, report, scripts, small API), and an agent in a chat beside it | One box that makes the project, starts the agent and opens the preview. A template for a React app: the builder takes TSX and npm packages, but no template or styling comes with it |
| Point at the page | No | Selecting an element and sending it to the chat; editing a text in place |
| The agent tries the app | Partly: one check gives the build, the tests, the page’s text and its console, from the person’s open preview | Clicking, filling forms, phone width, seeing a picture of the page |
| Plan before building | No; requested in [platform#388](https://github.com/statewalker/statewalker-platform/issues/388) | A read-only mode that writes a plan to approve |
| Undo what the agent did | Yes: a checkpoint before each agent run, restored in the Git view | The button under the answer itself |
| Data, files, schedules, keys | Yes, for scripts. A Worker with Durable Objects is written, not merged | The agent can’t ask for a missing key in the chat |
| AI inside the app | Partly: scripts may run the commands they are granted | A direct call to the workspace’s model, within its monthly limit |
| Publish at an address | Partly: releases, going back and export are there. Public addresses are in [platform PR 989](https://github.com/statewalker/statewalker-platform/pull/989), not merged | One Publish button; custom domains |
| Check before publishing | No | A list of what is open, exposed or outdated |
| Sign-in for the app’s users | No: a deployment is for members, or with PR 989 for everyone or people with a link | Accounts, and rules on who sees which data |
| Drafts | Partly: git branches, old versions as folders, copying a project’s data | One action that gives a branch its own preview and data |
| Start from a picture or a site | Partly: a web page’s text can be read into a file | Pictures in the chat; a site’s look and layout |
| Design system | In progress: named styles and brands ([root#1210](https://github.com/statewalker/statewalker-root/issues/1210)) | The same colours and rules given to generated apps |
| Git | Yes: branches, merge, push, pull, clone | Automatic two-way sync, which I would not add |

The platform is ahead of Lovable in some places: it runs in a browser tab, on a server or on Cloudflare, its export runs without the platform, and a breakpoint stops in the app’s own source.

## Recommended order

First finish what is under way: public addresses (PR 989) and web apps (root#1176). Steps 1 and 5 need them. Sizes are my estimates: small is one pull request, medium two or three, large needs a spec of its own.

| Step | What a person gets | How it fits the platform | Size |
| --- | --- | --- | --- |
| 1. Start from a sentence | “A booking page for my studio” gives a running app, with the chat on the left and the page on the right | A start page in Code studio that picks a template, makes the project and opens a chat with the sentence. A React template with shadcn components. The assistant layout ([root#1212](https://github.com/statewalker/statewalker-root/issues/1212)) already plans a start page: build one, not two | Medium |
| 2. Undo and plan | “Undo” under each answer, and a plan to approve before a large change | The checkpoint exists, so the chat needs a link to it. Plan mode narrows the agent’s rights for one run, as platform#388 proposes | Small |
| 3. Point at the page | Click a button in the preview, write “make it bigger” | The preview already puts a script of ours in the page. It would send the element, and its file and line, to the chat | Medium |
| 4. The agent tries the app | It fills the form and reads the result before saying it works | The same script performs clicks and typing in the open preview. Pictures need a browser on the server, as an option later | Medium |
| 5. Publish with a check | One button: the address, who may open it, and what to fix first | A list before `deploy`: keys in the page’s code, addresses that write without a check, outdated packages, what the app was granted | Medium |
| 6. Keys and AI in the app | The agent asks for a key in a form it can’t read. The app can use the workspace’s model | A card in the chat that opens the existing form for variables. A model call for scripts, granted by an administrator and counted in the monthly limit | Medium |
| 7. Sign-in for the app’s users | Customers have accounts and see only their own bookings | Accounts per deployment, separate from the workspace’s members. The script is told who is asking. This is the largest gap, and the riskiest for security | Large |
| 8. Drafts | Try a new data structure without touching the live app | A branch, its own preview, and an instance of its own with example data. Accepting merges the branch | Large |
| 9. Start from a picture or a site | “Make it look like this” | Pictures in chat messages first. Then a site’s colours, fonts and layout, only for sites the person may copy | Medium |

Steps 1 to 4 bring most of the ease of use and touch no public surface. Step 7 decides whether the platform can make apps for customers, or only for colleagues and visitors without accounts.

## What to take from Cloudflare OS for these steps

- **Step 3:** an app tells the agent what the person is looking at (an identifier, a label and some text). It works better than pointing for data, such as “this invoice”, so do both.
- **Steps 5 and 6:** an app starts with no access, and a person introduces it to each resource. Lovable’s checks look for mistakes afterwards; this rule prevents many of them.
- **Step 8:** its read-only snapshot, a private copy of an app’s data with no network, is a safe way to show an app to someone.
- **Left to the integration plan:** writes that wait for approval while the agent goes on, and blueprints with updates. They are steps 4 and 7 of [the comparison of Cloudflare OS with the platform](2026-12-31-cloudflare-os-integration-plan.md). Its step 4, one list of the agent’s waiting changes, sits in the same place in the chat as step 2 here, so the second one built should extend the first.

## What I would leave out

Phone apps, payments, advertising, search ranking, buying domains, and making pictures or videos. These are what a hosted business sells around its builder. Comments pinned on the page and visit statistics are useful, but only after step 7.

## What was checked, and what was not

- **Lovable:** its documentation as published on 31 December 2026. I had no account, so I did not try the product: quality, speed and real limits are not checked. Its prompts and internals are not public.
- **Open Lovable:** its code at commit `806b807`, read and not run.
- **Cloudflare OS:** its code and documents at commit `f348329` (24 December 2026), read in part and not run here, with our [earlier comparison](https://github.com/statewalker/statewalker-root/blob/main/subjects/platform/research/cloudflare-os-and-camelai-compared.md). The integration thread ran it locally with a scripted model, and confirmed what is said here about its apps’ network, packages and agent tools. That accepted changes become a commit was read, not tried.
- **The platform:** its main branch at `db53c49`, from the modules’ READMEs and parts of the code. For step 3, the builder’s compiler (sucrase), run alone, writes the file and line of each element in development builds. Carrying them to the page through React is not tried.

Sources: Lovable’s pages on [the preview toolbar](https://docs.lovable.dev/features/preview-toolbar), [Plan mode](https://docs.lovable.dev/features/plan-mode), [browser testing](https://docs.lovable.dev/features/browser-testing), [drafts](https://docs.lovable.dev/features/drafts), [history](https://docs.lovable.dev/features/projects/history), [the built-in backend](https://docs.lovable.dev/features/cloud), [sign-in](https://docs.lovable.dev/features/authentication), [data access](https://docs.lovable.dev/features/database-access), [security](https://docs.lovable.dev/features/security-view), [website access](https://docs.lovable.dev/features/website-access), [secrets](https://docs.lovable.dev/features/secrets), [website import](https://docs.lovable.dev/features/projects/import-website) and [hosting](https://docs.lovable.dev/features/hosting-options); [Open Lovable](https://github.com/firecrawl/open-lovable); [Cloudflare OS](https://github.com/cloudflare/cloudflare-os).
