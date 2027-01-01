# Kitchen sink: every StateWalker feature in one application

> Dec 31, 2026. Kept copy of [the live page](https://claude.ai/artifact/RZKWH1vaN1c98CfcxAgmNS), taken 2027-01-01.

## What it is

The kitchen sink is one application that holds all 52 production fragments of the StateWalker platform, with sample files to try each of them on. A fragment is one feature packed on its own: its commands, its views, its settings and, when it needs one, its part on the server. An application is a list of fragments, so this one has no code of its own.

The page opens on a small household project: a cabin with a roof to repair, a budget, a stove manual, a web page, notebooks and a script. On the left are the files, in the centre the open documents, on the right the running page and the chats, and under them the problems and the tests.

![The first view: files, the welcome text with a chart, the running page, problems](2026-12-31-kitchen-sink/01-the-first-view-files-the-welcome.webp)

## How it is composed

The application names its fragments, and the runtime puts together what each of them brings. A fragment adds commands, views, menu items, settings and file viewers; the menus and tabs a person sees are the sum of them. Remove a fragment from the list and its menus, views and commands go with it, while the fragments that do not need it keep working.

![The application is a list; the fragments hold every feature (The layers of the application, top to bottom)](2026-12-31-kitchen-sink/02-the-application-is-a-list-the.webp)

The platform runs the same fragments on each of the hosts at the bottom. This application was tried in a browser tab, on a server and on workerd, and not yet on Cloudflare.

## Documents: viewers and editors

Every kind of file opens in a tab of its own viewer, drawn in the page. No document is sent to an outside service to be shown.

### Word

A Word document is edited in place, with its styles, lists and tables. The assistant can change one by command, or make one from Markdown. Fragment: `office`.

![A Word offer open in its editor](2026-12-31-kitchen-sink/03-a-word-offer-open-in-its.webp)

### Excel and CSV

Workbooks open with their sheets, number formats and charts, to read only. A CSV file opens in the same grid. Fragment: `office`.

![An Excel budget with its two sheets](2026-12-31-kitchen-sink/04-an-excel-budget-with-its-two.webp)

### PowerPoint

A presentation opens with its slides and their thumbnails, to read only. Fragment: `office`.

![A presentation with its thumbnails](2026-12-31-kitchen-sink/05-a-presentation-with-its-thumbnails.webp)

### PDF

The PDF viewer has thumbnails, bookmarks, find, zoom, rotation, and text to select. A scanned page has no text of its own: the `ocr` fragment recognizes it on the application’s own host. Fragments: `pdf`, `ocr`.

![A PDF manual in the viewer](2026-12-31-kitchen-sink/06-a-pdf-manual-in-the-viewer.webp)

### Pictures

PNG, JPEG, GIF and WebP files open with their format and size. Fragment: `image`.

![A PNG picture with its size](2026-12-31-kitchen-sink/07-a-png-picture-with-its-size.webp)

### Markdown, as source or as rich text

The same Markdown file has two editors. One shows the source beside a live preview; the other edits the text as it looks, with its tables and check boxes. A person picks one with Open With, or for good in the settings. Fragments: `markdown`, `portable-text`.

![A Markdown note as source beside its preview](2026-12-31-kitchen-sink/08-a-markdown-note-as-source-beside.webp)

![The same note edited as rich text](2026-12-31-kitchen-sink/09-the-same-note-edited-as-rich.webp)

### Tables as charts

The `charts` fragment draws a table of a project as bars, lines, areas or dots. A chart can stand in a note, as in the first screenshot, in an answer of the assistant, or in a tab of its own.

### Code

TypeScript and JavaScript files get completions, underlined problems, type information, definitions and renaming. The `javascript` fragment adds four views of a file: its syntax tree, its JavaScript without types, a minified version and a summary.

### Web pages and e-books

The `web-pages` fragment keeps a web page as a Markdown file with its address and date, and can read it again later to say what changed. It reads EPUB books chapter by chapter.

## Versions and synchronized folders

Any file can be compared with an earlier version of itself, and any folder kept the same as another one.

### Versions of a document

The `doc-versions` fragment saves versions of Word and other office files, lists them, and restores any of them. It keeps them in a hidden repository of its own, never among the project’s files. The `compare` fragment shows two versions with their differences marked; for an office file it compares the text the file holds.

![Version 1 of the Word offer compared with the present one](2026-12-31-kitchen-sink/10-version-1-of-the-word-offer.webp)

### Git

The `git` fragment works on a real `.git` folder, so the git command line and GitHub can use the same repository. It stages, commits, branches, merges, pushes, pulls and clones. The explorer shows each repository’s branch and git’s letter on every changed file, and the editor marks the changed lines.

![A project under git, with changed files marked in the explorer and the editor](2026-12-31-kitchen-sink/11-a-project-under-git-with-changed.webp)

### Two folders compared

Two or three folders are compared in one tree, where every file says whether it is the same, changed, new, deleted or in conflict. Fragment: `compare`.

![Two folders compared: one file changed, one on one side only](2026-12-31-kitchen-sink/12-two-folders-compared-one-file-changed.webp)

### Folders kept the same

The `folder-sync` fragment pairs two folders, whatever storages they are in: a disk, an S3 bucket, the workspace’s own database. A change in one is copied to the other a second later. When both sides changed the same file, a person chooses.

![A folder synchronized with a second storage](2026-12-31-kitchen-sink/13-a-folder-synchronized-with-a-second.webp)

### Sharing with other machines

Two fragments work between machines of an HTTPeers mesh. `file-sync` shares a project by link and merges both sides through git. `peershare` lets guests reach a web service that runs on your own machine, until you close the page.

## Projects: build, test, run, deploy

A project is a folder whose files are built, tested and shown as you type, inside the application, without Node or npm on your machine.

### A web app beside its source

The `build` fragment watches the project and runs its builders after each edit. The `preview` fragment shows the result beside the source and loads it again after each build. Errors of the builders and the editor come together in Problems; `build-tests` runs only the tests that an edit reaches, and lists them in Tests.

![A web app: its source, its running page, its problems](2026-12-31-kitchen-sink/14-a-web-app-its-source-its.webp)

One builder is one fragment, so an application takes only those it needs:

| Builder | What it makes |
| --- | --- |
| `build-modules` | ES modules for the browser, file by file, with no bundler |
| `build-bundle` | one module of a server or a Worker, with its source map |
| `build-notebooks` | a web site from notebooks |
| `build-astro` | an Astro site: a Worker and its client files |
| `build-fragment` | a fragment of the platform, ready to install in a running application |
| `build-tests` | the results of the project’s Vitest tests |

### Notebooks

A notebook is a Markdown file with cells of code. The project becomes a web site with a menu, a search and charts that react to its controls. The editor shows the cells live while you write them.

![A notebook: its source, its live cells, and the built site](2026-12-31-kitchen-sink/15-a-notebook-its-source-its-live.webp)

### Scripts

A TypeScript file with a default function is a script. It runs by hand with the input you give, on a schedule, or as the answer to a request of the project’s page. Each script runs in a Worker of its own, and a project’s scripts share a small SQLite database and stored files. Fragment: `scripts`.

![A script with its input, schedule, runs and answer](2026-12-31-kitchen-sink/16-a-script-with-its-input-schedule.webp)

### Deployments

The `deploy` fragment runs a release of a project’s pages and scripts apart from the project, with its own data, variables and schedules. Changing the project changes nothing there until someone deploys again.

![The first release of the web app in Deployments](2026-12-31-kitchen-sink/17-the-first-release-of-the-web.webp)

## Search, the assistant and what they make

Search needs no language model. The assistant, the wiki’s answers, the sites and the reports use the model whose key the owner enters.

### Search

One search covers notes, code, and the text inside Word, Excel, PowerPoint and PDF files, by words, by parts of words and by meaning. Here “deposit” is found in a sheet of the budget and in the roofer’s offer. Its indexes follow the files, and each person finds only what they may read. Fragment: `search`.

![Deposit found in an Excel sheet and a Word document](2026-12-31-kitchen-sink/18-deposit-found-in-an-excel-sheet.webp)

### The assistant

Each member has their own chats with an agent. The agent has no hidden powers: it runs the same commands that people run, and each command is under Allow, Ask or Block. In the screenshot it opened a Word file and an Excel file, then answered with a table and links to both. Fragments: `chat`, `assistant`, and `agents`, which runs the model.

![A question to the assistant, the files it read and its answer](2026-12-31-kitchen-sink/19-a-question-to-the-assistant-the.webp)

This screenshot was taken with a scripted stand-in for the model. The tool calls and the files read are real; the words of the answer were written in advance.

### Tools of other services

The `mcp-servers` fragment adds the tools of outside MCP servers, such as a tracker or a wiki. The agent uses them under the same Allow, Ask or Block.

### Collections

A collection is a set of documents on one subject, from any project. It shows which documents the search has read, or why not. A chat that rests on a collection sees those documents alone. Fragment: `collections`.

![A collection of six documents](2026-12-31-kitchen-sink/20-a-collection-of-six-documents.webp)

### Reports

From a collection the assistant makes a summary, questions and answers, a timeline, a comparison table, a quiz or a mind map. Every statement rests on exact words of a document, and code checks that the words are there. Fragment: `reports`.

![The six kinds of reports over a collection](2026-12-31-kitchen-sink/21-the-six-kinds-of-reports-over.webp)

### Wiki and sites

The `wiki` fragment answers questions over a project’s folders and cites the sections it used; an answer can be saved. The `sites` fragment writes a whole site of Markdown pages from the files and topics you choose, checks each statement against its source, and can build the pages as a notebook site.

## Notes, processes and the workspace itself

### Notes and links

Quick notes are Markdown files of one folder, so the explorer and the search see them like any other. The Links panel shows what links to the open note, what it links to, and where it is named without a link. There are also tags, a map of links and a note for each day. Fragments: `notes`, and `notes-export`, which keeps dated copies.

![A note and the notes linked with it](2026-12-31-kitchen-sink/22-a-note-and-the-notes-linked.webp)

### Todos

The `todos` fragment keeps a list that the assistant can read and add to, but never clear.

### Processes

The `fsm-process` fragment runs processes described as state machines, such as a vote or a leave request. A process asks a person by opening a form addressed to them, and waits for the answer. An owner can debug a run step by step, forward and back. The kitchen sink comes with a library of examples.

![A vote that waits for an answer, with the debugger beside it](2026-12-31-kitchen-sink/23-a-vote-that-waits-for-an.webp)

### Team

Each member has a role: viewer, editor or owner. An owner adds people, changes roles, and invites people by link where the server allows it. Fragment: `members`.

![The team and the roles](2026-12-31-kitchen-sink/24-the-team-and-the-roles.webp)

### Jobs

Builds, reports and exports run as jobs. A person follows their progress, reads their log, cancels them, and is told when they end. Fragment: `jobs`.

![Finished jobs in the panel on the right](2026-12-31-kitchen-sink/25-finished-jobs-in-the-panel-on.webp)

### Settings and languages

Every fragment adds its own settings to one dialog, for one person or for the whole workspace. The interface is in English, and in French, German and Russian where a fragment has the translation. Fragments: `workbench`, `l10n`.

![The settings of all fragments in one dialog](2026-12-31-kitchen-sink/26-the-settings-of-all-fragments-in.webp)

### Fragments added while it runs

The Fragments view lists what the application runs. Where the server allows it, an owner installs more from git repositories, and sees first what an install brings. Fragment: `fragments`.

### Matrix rooms

The `matrix` fragment shows a Matrix chat client in a tab, for a Matrix server of your own.

## How the parts work together

The fragments meet mostly at the files. One fragment writes a file, the `files` fragment tells the others, and each does its own part.

![Fragments meet at the files: a change by one reaches all the others (What happens after a file changes, whoever changed it)](2026-12-31-kitchen-sink/27-fragments-meet-at-the-files-a.webp)

They also meet at four other places:

- **Commands.** A menu, a key, the assistant and an outside MCP client all run the same command, under the rights of the person who asks.
- **The selection.** The explorer says which file is picked, so any fragment’s command acts on it.
- **File views.** A fragment registers a viewer for a kind of file, and Open With lists all of them.
- **Jobs.** Any fragment’s long work appears in one list, with its progress and a way to cancel it.

### One edit in a web app

1. You change `greet.ts` in the code editor, and the file is saved.
2. `git` marks the file as changed in the explorer, and the changed lines in the editor.
3. `build-modules` builds the file again, and `preview` shows the new greeting.
4. `build-tests` runs the tests that use the file. One expected the old greeting, so it fails.
5. The failure stands in Problems with its file, and a notification leads there.

The git screenshot above shows the page after these five steps.

### One question about two documents

1. You ask the assistant whether the roofer’s offer is within the budget.
2. `git` first takes a checkpoint of the project, so whatever the agent writes can be undone.
3. The agent reads the Word file and the Excel file through the `office` fragment.
4. It answers with links, which open each document in its viewer.
5. If you save a version and then ask it to change the offer, `doc-versions` and `compare` show what it changed.

### From a notebook to a page others use

1. A notebook reads a CSV file of the project and draws a chart.
2. A form on the page sends its data to a script, which keeps it in the project’s database.
3. `build-notebooks` and `scripts` build both, and `preview` shows them as one site.
4. `deploy` makes a release, which keeps running as it is while you go on editing.

## All 52 fragments

Each name leads to the fragment’s own page in the repository, with its commands, views and settings.

### Platform

| Fragment | What it does | Works with |
| --- | --- | --- |
| [files](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.files) | Reads and writes every storage, makes and moves files, tells the others what changed | every fragment that touches a file |
| [explorer](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.explorer) | The tree of files, file panels, a file’s properties | files; carries the marks of git and folder-sync |
| [workbench](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.workbench) | Menus, tabs, dialogs, notifications, settings | every fragment with a view |
| [l10n](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.l10n) | The language of the interface | every fragment with texts |
| [help](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.help) | One help window, made of the pages each fragment brings | the views, through F1 |
| [members](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.members) | The team, its roles and invitations | the rights checked on each command |
| [jobs](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.jobs) | Long work: progress, log, result, cancel | build, reports, sites, notes-export |
| [fragments](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.fragments) | What runs here, and more of it from git repositories | build-fragment |
| [s3](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.s3) | S3 buckets as storages | files, folder-sync |
| [peers](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.peers) | Lets chosen machines of a mesh reach the workspace | file-sync |

### Documents

| Fragment | What it does | Works with |
| --- | --- | --- |
| [office](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.office) | Word (edited), Excel, CSV and PowerPoint (read) | search, assistant, compare, doc-versions |
| [pdf](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.pdf) | PDF viewer and the text of a PDF | ocr, search, assistant |
| [ocr](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.ocr) | The text of scanned pages and pictures | pdf, search |
| [image](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.image) | Picture viewer, metadata, thumbnail | explorer |
| [markdown](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.markdown) | Markdown source beside its preview | charts, notes, build-notebooks |
| [portable-text](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.portable-text) | Markdown edited as rich text | markdown |
| [typescript](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.typescript) | Completions, problems, definitions, renaming | build’s Problems view |
| [javascript](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.javascript) | Syntax tree, minified file, summary of a script | files |
| [charts](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.charts) | Charts of a table | markdown, chat, sites |
| [web-pages](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.web-pages) | Web pages, pasted text and e-books as documents | collections, compare, search |

### Versions and copies

| Fragment | What it does | Works with |
| --- | --- | --- |
| [git](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.git) | Commits, branches, merges, push and pull; checkpoints before agent runs | explorer, compare, assistant |
| [doc-versions](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.doc-versions) | Saved versions of office documents | office, compare |
| [compare](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.compare) | Two versions of a file, or two or three folders | git, doc-versions, web-pages |
| [folder-sync](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.folder-sync) | Two folders kept the same | explorer, s3 |
| [file-sync](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.file-sync) | A project shared with another machine | git, peers |
| [peershare](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.peershare) | Your local web services opened to guests | preview, sites |

### Projects

| Fragment | What it does | Works with |
| --- | --- | --- |
| [build](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.build) | Runs the builders on what changed, collects problems | all builders, preview, search, notes |
| [build-modules](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.build-modules) | Modules for the browser | build |
| [build-bundle](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.build-bundle) | One module for a server | build, scripts, build-astro |
| [build-notebooks](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.build-notebooks) | A site from notebooks | build, sites |
| [build-astro](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.build-astro) | An Astro site | build, build-bundle |
| [build-fragment](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.build-fragment) | A fragment ready to install | git, fragments |
| [build-tests](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.build-tests) | The project’s tests | build, assistant |
| [preview](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.preview) | The built page, live | build, scripts, peershare |
| [scripts](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.scripts) | TypeScript files that run, by hand, by schedule or on request | preview, git, deploy |
| [deploy](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.deploy) | Releases that run apart from the project | build, scripts, preview |

### Agents, search and knowledge

| Fragment | What it does | Works with |
| --- | --- | --- |
| [agents](https://github.com/statewalker/statewalker-platform/tree/main/fragments/system.agents) | Runs the model and each member’s agent sessions | assistant, reports, sites, fsm-process |
| [assistant](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.assistant) | The agent’s tools and their Allow, Ask or Block | every command open to agents |
| [chat](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.chat) | Many chats for each member | assistant, collections, markdown |
| [developer](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.developer) | Makes the assistant a developer: it checks a project in one step, and a button hands it a failing build | assistant, build, chat |
| [mcp-servers](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.mcp-servers) | Tools of outside MCP servers | assistant |
| [search](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.search) | Search by words, parts of words and meaning | office, pdf, ocr, assistant, wiki |
| [collections](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.collections) | Sets of documents on one subject | search, chat, reports, web-pages |
| [summaries](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.summaries) | What each file, folder and collection is about, in a few sentences; off until an owner turns it on for a project | search, collections, agents, jobs |
| [wiki](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.wiki) | Answers over a project’s folders, with sources | search, sites, agents |
| [sites](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.sites) | Sites written from your files, each statement checked | agents, build-notebooks, preview |
| [reports](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.reports) | Summaries, timelines, quizzes and tables with sources | collections, agents, jobs |

### Notes and work

| Fragment | What it does | Works with |
| --- | --- | --- |
| [notes](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.notes) | Quick notes, links, tags, a map, daily notes | markdown, assistant |
| [notes-export](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.notes-export) | Dated copies of the notes | notes, jobs |
| [todos](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.todos) | A list of things to do | assistant |
| [fsm-process](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.fsm-process) | Processes as state machines, with requests and a debugger | workbench, agents |
| [matrix](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.matrix) | A Matrix chat client in a tab | a Matrix server of yours |

## Running it, and its limits

The application runs in a browser tab, or on a server with 2 to 3 GB of memory. It is in the [main branch of the repository](https://github.com/statewalker/statewalker-platform/tree/main/apps/kitchen-sink), whose README has the commands to build and start it, and [a page on installing it in a container](https://github.com/statewalker/statewalker-platform/blob/main/apps/kitchen-sink/server/README.md).

Known limits:

- The first build of the notebooks fetches their packages. It took 28 to 40 seconds, and other people on the same server wait meanwhile.
- The assistant, the wiki’s answers, the sites and the reports need a model and its key.
- On a server, scripts and the installation of fragments are off until its operator turns them on, because their code could read the server’s files.
- Sharing between machines needs an HTTPeers mesh, and the Matrix tab needs a Matrix server.
- The code editor marks a script’s import of the scripts’ types as not found, though the script runs.
- Left out on purpose: three examples (`hello`, `tally`, `planner`) and one trial (`sandbox`).
