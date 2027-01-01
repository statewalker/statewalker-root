# Review of the platform’s fragment UIs

> Dec 28, 2026. Kept copy of [the live page](https://claude.ai/artifact/6t6LV2ha3uA6ph2Jqz71CW), taken 2027-01-01.

Each fragment works on its own; the trouble starts when an application puts several together. Fragments do not share the project a person is working on, their problems, or their settings pages, so the person carries that state from panel to panel. The files explorer comes first because every other fragment depends on it.

## What is fixed

All 14 findings are fixed and merged, together with the files explorer. Finding numbers are those of the table “Findings by scenario” below, which describes the applications as they were before the fixes.

| Change | Findings | Where |
| --- | --- | --- |
| Any storage mounts in any folder, one tree of folders, the same parameters in Settings | Files explorer | Merged: [#772](https://github.com/statewalker/statewalker-platform/pull/772), [#774](https://github.com/statewalker/statewalker-platform/pull/774) |
| Dialogs and Settings on the page that asked, room for the editor, clearer names, problems and previews that follow the project | 1, 2, 3, 4, 7, 12, 13, 14 and part of 5 and 10 | Merged: [#778](https://github.com/statewalker/statewalker-platform/pull/778) |
| Quick notes are Markdown files; the assistant opens on Chat and keeps its old conversation | 8, 9 | Merged: [#779](https://github.com/statewalker/statewalker-platform/pull/779) |
| Preview, Git and Search follow the project of the file in front; a view can stay on one project | 6 and the rest of 5 | Merged: [#780](https://github.com/statewalker/statewalker-platform/pull/780) |
| One place to answer a process’s question, and typed start parameters | 11 and the rest of 10 | Merged: [#780](https://github.com/statewalker/statewalker-platform/pull/780) |

## Files explorer

A storage can be mounted at any path today, but a person has to find three different places to do it, and the tree does not show where the storage went.

| Need | Today | Change |
| --- | --- | --- |
| See one tree of all folders | Each storage is a separate root. A storage at `cloud/team` is not shown inside `cloud` | One tree from `/`; storages appear at their path, inside the folder that holds them |
| Mount in a folder | No button on a folder. Local folder and browser storage are in the File menu, S3 in the File menu and the toolbar menu, the rest in Settings | A Mount button on every folder and on the explorer’s toolbar, listing every storage the host has |
| Reconnect | Only Grant Access, only for a folder of this computer. For S3, only Test, which does not reopen the connection | Reconnect on every storage, and on the error row when one is unavailable |
| Change a storage’s parameters | Only S3 has a form. For the others, unmount and mount again | One form per storage type, opened from the explorer |
| Same parameters in Settings | Mounts edits only the name and the path. S3 has a page of its own | Mounts opens the same form for every storage |
| In-memory storage | Not offered | Offered, marked as lost when the server restarts |

## Findings by scenario

High means the task fails or misleads, medium means it slows the person down.

| # | Scenario | Finding | Severity |
| --- | --- | --- | --- |
| 1 | Use the same app on a desk and a phone | Settings and questions such as Rename open on every device of the person at once. Closing one closes it everywhere. A dialog left open covers the app the next time it is opened | High |
| 2 | Create a web page project in Code studio and preview it | The project is built, yet Preview still says “No project to preview” until the page is reloaded. A second project is missing from its list too | High |
| 3 | Fix a type error in Code studio | The editor marks the error in `main.ts`; the Problems view says “No problems” | High |
| 4 | Ask the assistant with no model set | “The owner has not chosen a model provider”, with no link to the setting. On the plain Node host: “unavailable: this host does not run agents”, after the message was sent | High |
| 5 | Open Code studio for the first time | Five views open, all empty, and the editor gets about a quarter of the width: long lines are cut | Medium |
| 6 | Work on one project | Git, Preview, Builds and Search each choose the project on their own. Git showed `notes` while Preview showed `web` | Medium |
| 7 | Share or search a folder | File sync, Sandbox and Search ask the person to type a `resource://` address. No folder picker | Medium |
| 8 | Write a note | Notes has two kinds of note, quick notes kept in the fragment and files, plus the daily note. The “New Note” button makes the first kind, which is not a file | Medium |
| 9 | Chat in Code studio | The View menu has Chat and Chats, two different views with different conversations | Medium |
| 10 | Start a process | The form shows raw field names (`employee`, `urgent`) and a text box where a yes or no is meant | Medium |
| 11 | Answer a process | One question appears in the run, in its own panel, in a toast and in the bell | Medium |
| 12 | Change settings in Chat | Eight of the 22 groups listed are Agent policy pages, one per fragment. Sites is titled “Org › Statewalker › Sites”, an internal id | Medium |
| 13 | Read tabs at the sides | Side views show an icon and no name: Git, Problems, Tally and Todos are told apart by icon only | Medium |
| 14 | Use a screen reader | axe reports controls nested in the dock’s tabs, an unnamed note field, an untitled preview frame, and low contrast on the settings scope switch | Medium |

## Suggested changes to the fragments

The first four remove the cause of most findings above, because they give fragments something to share.

1. **Storage types.** A storage describes its parameters once; the explorer, its forms and Settings are generated from that. Work on this has started, with the files explorer.
2. **A current project.** One adapter holds the project the person works on and announces changes. Git, Preview, Builds and Search follow it, with a pin for the exceptions (findings 2 and 6).
3. **A shared list of problems.** Fragments contribute problems and the Problems view shows them all. TypeScript, notebooks and sites join the builders (finding 3).
4. **Dialogs that belong to one page.** A question opened by a click is shown on the page that asked. Only an agent’s question goes to every device (finding 1).
5. **An empty state with an action.** A view says what is missing and offers the button that fixes it, such as “Choose a model”. An application then opens only the views that have something to show (findings 4 and 5).
6. **A shared folder field.** One picker component replaces typed addresses (finding 7).
7. **Layout hints from the application.** The application names the main view, which gets the width; the rest open as folded sides (findings 5 and 13).
8. **One chat and one kind of note.** Chat replaces the assistant’s simple view, and a quick note becomes a file. This changes what the Notes fragment stores, so it needs your decision (findings 8 and 9).

## Skills for reviewing a UI by scenario

I suggest a skill of our own that borrows the method of the first two, because none of the public ones knows how to start our applications or judge how fragments combine. I read the public pages of these skills, not their full source: read the source before installing one.

| Skill | What it does | Use here |
| --- | --- | --- |
| [ux-audit](https://tessl.io/registry/skills/github/jezweb/claude-skills/ux-audit) | Walks a live app as a fixed persona, with a log of every interaction, stress cases and layout checks | Best match for scenarios |
| [cognitive-walkthrough](https://www.skills.sh/mastepanoski/claude-skills/cognitive-walkthrough) | Follows one task and looks for where a new user gets stuck | Good for first use of a fragment |
| [evaluate](https://claudeskills.info/skills/ghaida/intent/evaluate/) | Scores usability heuristics, then walks a task with four questions per step | Good for comparing before and after |
| [dogfood](https://tessl.io/registry/skills/github/vercel-labs/agent-browser/dogfood) | Explores an app to find bugs, with steps and screenshots for each | Good for bugs, needs its own browser tool |
| ui-ux-pro-max | Rules for contrast, targets, forms and navigation | Already in statewalker-root; use it for the visual pass |

Our own skill would hold the scenarios per application, start the application, record each step, and end with three checks for combined fragments: do they follow the same project, do they show the same facts, and does each one lead to the next step.

## What was run

The review ran statewalker-platform at commit `963907d` in Chromium, on the Node host.

- **Walked through by scenario:** Files, Notes, Code studio, Chat, Assistant and Processes, at 1440 px, and their first screens at 390 px.
- **Only opened:** File sync, PeerShare, Sandbox and Template.
- **Not covered:** Wiki, Sites, Team and Jobs with real content, the Office, PDF and Matrix viewers, agents with a real model, and sharing between two peers. Dark theme and other languages were not checked either.
