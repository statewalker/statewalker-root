# The StateWalker platform and its fragments

2027-01-02. Live page: https://claude.ai/artifact/Qy6nFkNGdKXVKfnZ9qZSvf (copy of 2027-01-02, platform main 85aad98).

## What the platform is for

StateWalker brings features to your work, so that you no longer carry your work from one application to another. Your files, data, people and AI agents stay in one workspace. An editor, a search, a wiki or a build tool joins that workspace as a **fragment**: one feature packed on its own, with its commands, its views and its storage.

An application is a list of fragments. Choose some and you have a notes application; choose others and you have a code studio, a research desk or a product of your own.

Three things set it apart:

- **One set of actions for people and AI.** A command is written once. A person runs it from a menu, the assistant as a tool, another program over an API, all under the same access rules.
- **Each feature keeps to itself.** Each fragment stores its data in a place that only its own server code can open.
- **The same code runs in many places.** An application runs in a browser tab with no server, on a server of your own, or on workerd, the open-source engine of Cloudflare Workers.

Today the repository holds 71 fragments, about 520 commands and 12 applications. The screenshots come mostly from the *kitchen sink*, an application that holds 67 of those fragments and a small household project to try them on. What is not merged yet is marked **in development**.

### The fragments by category

| Category | What you can do |
| --- | --- |
| Workspace | Keep files of many storages in one tree, arrange the page around your work, undo and restore |
| Documents and media | Read and edit Word, Excel, PowerPoint, PDF, Markdown, pictures, recordings, web pages |
| Document tools | Merge, sign, black out, convert, translate, transcribe and recognize text |
| Data | Ask data files in SQL, draw charts, build pages from queries, fill tables from documents |
| Drawings and maps | Draw plans, diagrams and maps, see a floor plan in 3D |
| Versions and sharing | Use git, compare files and folders, keep folders the same, share with other machines |
| Development | Write, build, test, run and deploy web apps, notebooks, scripts and new fragments |
| Assistant and knowledge | Search everything, talk to an agent, make reports, wikis and sites with sources |
| Notes, processes and people | Keep linked notes and to-dos, run processes with approvals, invite a team |

## Workspace: one place for files, views and people

Everything starts from files. They stay ordinary files that other programs can read, and every other fragment meets there.

### Files of many storages in one tree

The explorer shows the workspace’s own storage, a folder of your computer, folders of a server and S3 buckets side by side, and every file command works across them. Two panes stand next to each other for moving files between places. A deleted file goes to the trash, and most actions offer Undo.

![The kitchen sink as it opens: places on the left, the explorer, and a welcome page with a live chart](2027-01-02-platform-and-its-fragments/files.webp)

*The kitchen sink as it opens: places on the left, the explorer, and a welcome page.*

Fragments: `files`, `explorer`, `s3`. **In development:** Azure Blob Storage, Google Drive and Cloudflare R2 as storages.

### Places and perspectives

An application groups its views into places, such as Files, Notes, Ask, Build, Share and Activity. A *perspective* is another set of places for one kind of work: Household, Research and Development come ready. You can move views, save your own perspective and share it with the team. The assistant can propose one too.

![Choosing a perspective: each has its own places](2027-01-02-platform-and-its-fragments/perspectives.webp)

*Choosing a perspective: each has its own places.*

Fragments: `workbench`, `household`, `research`, `development`.

### Settings, look, language and help

All fragments put their settings in one dialog, for yourself or for everyone. You choose a style, an accent colour, and a light or dark theme. The interface speaks English, and French, German and Russian where a fragment is translated; it also works from right to left. F1 opens the help page of the view in front.

![One settings dialog for all fragments, with the style and the accent colour](2027-01-02-platform-and-its-fragments/settings.webp)

*One settings dialog for all fragments, with the style and the accent colour.*

![The same page in four styles, light and dark, on a wide and a narrow screen](2027-01-02-platform-and-its-fragments/styles.webp)

*The same page in four styles, light and dark, on a wide and a narrow screen.*

![Help opens beside the work and explains the view in front](2027-01-02-platform-and-its-fragments/help.webp)

*Help opens beside the work.*

Fragments: `workbench`, `l10n`, `help`.

### Background work

A long task runs as a job. You see its progress, read its log, cancel it, and get a notification when it ends.

![The Jobs panel: what runs, how far it is, and what is done](2027-01-02-platform-and-its-fragments/jobs.webp)

*The Jobs panel: what runs, how far it is, and what is done.*

Fragment: `jobs`.

### New fragments while the application runs

The Fragments view lists what the application runs. An owner adds more from git repositories, and sees everything an install brings before agreeing.

![The Fragments view: what the application runs, and repositories to install more from](2027-01-02-platform-and-its-fragments/fragments.webp)

*The Fragments view: what the application runs, and repositories to install more from.*

Fragment: `fragments`.

## Documents and media: open, read and edit

Each kind of file opens in its own viewer or editor, drawn in the page. No document is sent to an outside service to be shown.

### Word

Word documents are edited in place, with their styles, lists and tables. A second editor, DOCX Editor, is one click away in Open With. The assistant changes a document by command, and makes new ones from Markdown.

![A Word offer with its table, open in DOCX Editor](2027-01-02-platform-and-its-fragments/word.webp)

*A Word offer with its table, open in DOCX Editor.*

Fragment: `office`.

### Excel and CSV

Workbooks open with their sheets, number formats and charts. People read them here; the assistant can change cells by command, and [SQL](https://github.com/statewalker/statewalker-platform/tree/main/fragments/org.statewalker.sql-tables) asks them as tables.

![An Excel budget with its number formats, sheets and chart](2027-01-02-platform-and-its-fragments/excel.webp)

*An Excel budget with its number formats, sheets and chart.*

Fragment: `office`.

### PowerPoint

Presentations open with their thumbnails and speaker notes. PPTX Editor changes texts, shapes and the order of slides.

![A presentation in PPTX Editor: thumbnails, the slide and the speaker notes](2027-01-02-platform-and-its-fragments/powerpoint.webp)

*A presentation in PPTX Editor: thumbnails, the slide and the speaker notes.*

Fragment: `office`.

### PDF

The viewer has thumbnails, bookmarks, search, zoom and selectable text. Words found by the search are marked in the opened page.

![A manual in the PDF viewer](2027-01-02-platform-and-its-fragments/pdf.webp)

*A manual in the PDF viewer.*

Fragment: `pdf`.

### Markdown and rich text

A Markdown file opens as rich text, edited as it looks: titles, tables, check boxes, code, and blocks moved by a handle. The other editor shows the source beside a live preview. Both keep the same plain file. A note can hold live parts: a chart, a drawing, or a cell of code with its result.

![A diary in Markdown, edited as rich text](2027-01-02-platform-and-its-fragments/rich-text.webp)

*A diary in Markdown, edited as rich text.*

![The same file as source, with its live preview](2027-01-02-platform-and-its-fragments/markdown.webp)

*The same file as source, with its live preview.*

Fragments: `portable-text`, `markdown`.

### Pictures, recordings and web pages

- **Pictures** (PNG, JPEG, GIF, WebP) open with their size and format. Fragment: `image`.
- **Recordings and videos** play with their text below; a click on a phrase plays from there. Fragment: `transcripts`.
- **Web pages** are kept as Markdown with their address and date, and can be read again later to see what changed. Pasted text and EPUB books become documents too. Fragment: `web-pages`.

![A recording found by a phrase said in it, playing from that place](2027-01-02-platform-and-its-fragments/recording.webp)

*A recording found by a phrase said in it, playing from that place.*

![An EPUB book, read like any other document](2027-01-02-platform-and-its-fragments/e-book.webp)

*An EPUB book, read like any other document.*

## Document tools: make a new file from the ones you have

These tools cover the daily jobs people often buy a separate program for. Each starts from a file’s menu, makes a new file and leaves the original as it was. The assistant can run them too.

### PDF tools

Merge, split, reorder and compress PDFs. Fill in forms and sign by hand. Protect a file with a password. Black out words or areas: the text under the black box is really taken out. The hand signature is a picture, not a digital signature.

![An area of a PDF marked to be blacked out](2027-01-02-platform-and-its-fragments/black-out.webp)

*An area of a PDF marked to be blacked out.*

![A form with a signature placed on it](2027-01-02-platform-and-its-fragments/sign.webp)

*A form with a signature placed on it.*

Fragment: `pdf-tools`.

### Picture tools

Make photos smaller, convert, crop and turn them, hide faces or numbers, add a text or a logo, and copy photos without the place and camera stored in them.

![An area of a picture marked, to hide it or to crop to it](2027-01-02-platform-and-its-fragments/hide-in-a-picture.webp)

*An area of a picture marked, to hide it or to crop to it.*

Fragment: `image-tools`.

### Convert and join documents

Save a document as PDF, Word, PowerPoint or Markdown, or join several of different types into one, each as a chapter.

![Joining a Markdown text, a workbook and a presentation into one PDF](2027-01-02-platform-and-its-fragments/join.webp)

*Joining a Markdown text, a workbook and a presentation into one PDF.*

Fragment: `document-tools`.

### Text from scans and recordings

Scanned pages and pictures give their text, and a scan becomes a PDF you can search. A recording becomes a text with times, or subtitles. Both run on the application’s own host with the models it ships, so nothing is sent away unless the owner chooses a speech service.

![A scanned page whose words can now be searched](2027-01-02-platform-and-its-fragments/scan.webp)

*A scanned page whose words can now be searched.*

Fragments: `ocr`, `transcripts`.

### Translation

A Word, PowerPoint, Markdown, text or subtitle file is translated into a new file beside it, with its layout, links and tables kept. When the original changes, the translation can be brought up to date. It uses the workspace’s language model.

![A Word offer and its German translation, with the same layout](2027-01-02-platform-and-its-fragments/translation.webp)

*A Word offer and its German translation, with the same layout.*

Fragment: `translate`.

## Data: questions, charts and pages from your files

A CSV, Excel, Parquet, JSON or Arrow file is a database here, with nothing to import. The engine is DuckDB, and it runs in the page or on the host.

### Data files asked in SQL

Open a file as tables, write a query with names completed as you type, and see the rows as a table or a chart. Several files join in one database, and an answer can be saved as a file. Agents and scripts ask the same questions by command.

![A query over a CSV file and a workbook joined in one database, its answer as a chart](2027-01-02-platform-and-its-fragments/sql.webp)

*A query in a database of a CSV file and a workbook, its answer as a chart.*

Fragment: `sql-tables`.

### Charts

Any table becomes bars, lines, areas or dots: in a tab, in a note, or in an answer of the assistant. The numbers are one click away.

![A line chart inside a note](2027-01-02-platform-and-its-fragments/chart.webp)

*A table of a note, shown as a chart.*

Fragment: `charts`.

### Pages made of queries

A `.sql` file becomes a page with titles, numbers, charts, tables, choices and a search, as in [SQLPage](https://sql-page.com). Forms on it add or change data through a script of the project.

![A page made of SQL queries over an Excel budget](2027-01-02-platform-and-its-fragments/sql-page.webp)

*A page made of SQL queries over an Excel budget.*

![A page with a search and a form that adds a row](2027-01-02-platform-and-its-fragments/sql-form.webp)

*A page with a search and a form that adds a row.*

Fragment: `sql-pages`.

### Tables filled from documents

Describe a table in words, such as “supplier, date, total”, and name the files. A language model reads them and fills the table. Each value keeps the words of the file that prove it, code checks them, and what can’t be proved stays empty. The result is a table for SQL, charts and notebooks.

![The definition of a table to fill from offers: its files and its fields, described in words](2027-01-02-platform-and-its-fragments/extraction.webp)

*The definition of a table to fill from offers: its files, and its fields described in words.*

Fragment: `extractions`. **In development:** automatic updates, use by agents and scripts, and CSV and SQL outputs.

## Drawings and maps

One editor of shapes serves diagrams, plans, pictures and maps, and several people and agents can work in it at once.

### Drawings

Draw shapes, texts, arrows and free lines. Everyone undoes their own changes only. A drawing shows inside a note, and a click edits it there. A GeoJSON file opens in the same editor, even with a million shapes, since the page loads only what it shows.

![A drawing with its tools](2027-01-02-platform-and-its-fragments/drawing.webp)

*A drawing with its tools.*

![The same drawing, edited inside a note](2027-01-02-platform-and-its-fragments/drawing-in-a-note.webp)

*The same drawing, edited inside a note.*

![A GeoJSON map of a village, open in the drawing editor](2027-01-02-platform-and-its-fragments/village.webp)

*A GeoJSON map of an invented village, open in the drawing editor.*

Fragment: `drawing`.

### Floor plans in 3D

Draw walls and doors, and see the same plan as a model in three dimensions that follows each change. This fragment adds its own kinds of shapes to the drawing editor, and others can do the same.

![A floor plan as a model in three dimensions](2027-01-02-platform-and-its-fragments/house-3d.webp)

*A floor plan as a model in three dimensions.*

Fragment: `floor-plan`.

### SVG pictures

SVG files open in the same editor. Only the shapes you touch change in the file, so what another program wrote stays.

![An SVG sign with one of its groups selected](2027-01-02-platform-and-its-fragments/svg.webp)

*An SVG sign with one of its groups selected.*

Fragment: `svg`.

### Maps without outside servers

**In development**, built and waiting to be merged. A region of the world map is copied once to your own host, and then drawn from there, with no request to a map service. A map with your markers is a file of the project, and shows inside a note. Layers of your own data (GeoJSON files, SQL tables) come next.

![In development: a map with markers, drawn from a copy of the base map on the application's own host](2027-01-02-platform-and-its-fragments/map.webp)

*In development: a map with markers, drawn from a copy of the base map on the application’s own host.*

![In development: the same map inside a note](2027-01-02-platform-and-its-fragments/map-in-a-note.webp)

*In development: the same map inside a note.*

Fragments: `map-archives`, `maps`.

## Versions and sharing: keep every state, and send it where it is needed

### Git without leaving the page

Commit, compare, branch, merge, clone, push and pull from the files panel and the editors. A checkpoint is saved before the assistant works, so its changes can be taken back. Any version opens as a read-only folder beside the project.

![The Git panel: changes to commit, the history, remotes and checkpoints](2027-01-02-platform-and-its-fragments/git.webp)

*The Git panel: changes to commit, the history, remotes and checkpoints.*

Fragment: `git`.

### Versions of one document

Save versions of a Word or other office document, without git. Compare the text of two of them, or go back to one.

![Two versions of a Word document compared](2027-01-02-platform-and-its-fragments/versions.webp)

*Two versions of a Word document compared.*

Fragment: `doc-versions`.

### Compare files and folders

Two files stand side by side with their differences marked. Two or three folders show in one tree, and differences are copied either way.

![Two folders compared in one tree](2027-01-02-platform-and-its-fragments/folders.webp)

*Two folders compared in one tree.*

Fragment: `compare`.

### Folders kept equal

Two folders on any two storages are kept the same, both ways. A change is copied a second later, marks in the explorer tell what is in step, and a file changed on both sides waits for your choice.

![A folder kept the same as its copy on another storage](2027-01-02-platform-and-its-fragments/sync.webp)

*A folder kept the same as its copy on another storage.*

Fragment: `folder-sync`.

### From one person’s machine to another’s

Share a project by a link and keep both copies in step; git merges the changes of the two sides. You can also share a service that runs on your own machine, such as a site you develop, with guests you invite. That sharing stops when you close the page.

![A folder received from another person, in step with theirs](2027-01-02-platform-and-its-fragments/file-sync.webp)

*A folder received from another person, in step with theirs.*

Fragments: `file-sync`, `peershare`, over the connections of `peers`.

## Development: build, run and publish inside the platform

A person or an agent writes code in a project, sees it run, and publishes it, without a local toolchain.

### Code, builds and preview

The code editor completes names, shows errors and renames across files for TypeScript and JavaScript. Builds run in the page or on the host. The preview follows each change, with a console and breakpoints, and you can pick an element of the page to talk about it with the assistant.

![Code studio: a test that fails after an edit, beside the page it tests](2027-01-02-platform-and-its-fragments/tests.webp)

*Code studio: a test that fails after an edit, beside the page it tests.*

Fragments: `typescript`, `build`, `build-bundle`, `build-modules`, `build-astro`, `build-tests`, `preview`, `javascript`.

### Notebooks

A notebook is a text file whose cells recompute when what they use changes, as in Observable. Cells draw charts, ask for inputs, and query data files in SQL. A folder of notebooks builds into a site.

![A notebook about sales: its source, its preview and the published page](2027-01-02-platform-and-its-fragments/notebook.webp)

*A notebook about sales: its source, its preview and the published page.*

Fragment: `build-notebooks`.

### Scripts that run on their own

One file of a project runs on the server: it answers web requests, runs at set times, or keeps its data in its own SQLite database. Each save is a version, and each run has its log.

![A script that counts visits in its own database, with its answer, its log and its schedule](2027-01-02-platform-and-its-fragments/scripts.webp)

*A script that counts visits in its own database, with its answer, its log and its schedule.*

Fragment: `scripts`.

### Web applications with a server part

A project can be a whole web application with its own Worker and Durable Objects, run in the preview with its data and logs at hand.

![A guest book with a Durable Object: its log, its code and its page](2027-01-02-platform-and-its-fragments/web-app.webp)

*A guest book with a Durable Object: its log, its code and its page.*

Fragment: `workers`.

### Publishing

A built site or application becomes a release at its own address. Releases stay, so going back is one click. An owner decides which ones visitors may open without signing in.

![Two releases of a site: the published page beside the one in work](2027-01-02-platform-and-its-fragments/release.webp)

*Two releases of a site: the published page beside the one in work.*

Fragment: `deploy`.

### Fragments made inside

A project can be a new fragment of the platform. Build it, test it, and install it into the application you are working in.

![A shopping list, written as a fragment in Code studio and running in the same application](2027-01-02-platform-and-its-fragments/own-fragment.webp)

*A shopping list, written as a fragment in Code studio and running in the same application.*

Fragments: `build-fragment`, `fragments`.

### Tools for agents that develop

Agents check a project, edit its files, read the page they built and press its buttons, all by command. A sentence can become a project with a chat at work on it, and a button hands a failing build to the chat. A script nobody has reviewed runs in an isolated frame, which reaches only the one folder, the commands and the addresses it was given.

![An isolated script that reads the notes through a command it was allowed](2027-01-02-platform-and-its-fragments/sandbox.webp)

*An isolated script that reads the notes through a command it was allowed.*

Fragments: `developer`, `sandbox`.

## Assistant and knowledge: ask your files and keep the answers

These fragments need a language model, which the owner chooses and gives a key for. Search works without one.

### Search

One search finds files by words, parts of words and meaning, in Office documents, PDFs and web pages too. The model of meaning is small and runs with the application. A result opens the document at the words found.

![A search for one word: the workbook and the Word document that hold it, and a file found by meaning](2027-01-02-platform-and-its-fragments/search.webp)

*A search for one word: the workbook and the Word document that hold it, and a file found by meaning.*

Fragment: `search`.

### The assistant

The assistant works with the same commands people use, so it can read, change and build whatever the fragments offer. For reading, writing and administration, or for a single command, the owner chooses Allow, Review, Ask or Block. By default it reads freely and asks before a command that writes. A checkpoint of the project is kept before each run, so its work on files can be undone. In plan mode it shows what it would do first.

![A conversation about three roof offers; the answers are Claude's, from sample documents](2027-01-02-platform-and-its-fragments/chat.webp)

*Questions about three roof offers. The model is Claude, the documents are invented samples.*

Fragments: `assistant`, `agents`, `chat`.

### Tools of outside services

The assistant can use the tools of other services through MCP servers. A *connection* limits it to one thing in the service, such as one repository, with chosen tools. Each conversation starts with no connection, and the assistant has to ask for one.

![The assistant asks for a connection, and says why](2027-01-02-platform-and-its-fragments/ask-connection.webp)

*The assistant asks for a connection, and says why.*

Agents from outside, such as Claude Code, work the other way round: they connect to the workspace and use its commands. What one of them changed can be taken back in one step.

Fragments: `mcp-servers`, `assistant`. **In development:** a record of everything an agent has read, restricted data that stops what would be sent outside, and a GitHub connection.

### Collections and reports

A collection is a chosen set of files to ask questions about, with each answer pointing at its sources. From it come reports: a summary, questions and answers, a timeline, a comparison, a quiz or a mind map. Every quotation is checked against the file, word for word.

![A collection of documents about one cabin](2027-01-02-platform-and-its-fragments/collection.webp)

*A collection of documents about one cabin.*

![A timeline written by Claude from sample documents, each line with its sources](2027-01-02-platform-and-its-fragments/timeline.webp)

*A timeline written by Claude from the sample documents, each line with its sources.*

Fragments: `collections`, `reports`, `summaries`.

### LLM wikis

Choose files and a tree of topics, and the assistant writes linked Markdown pages you can edit, as DeepWiki does for code. Every statement links the exact words it rests on, and a report lists what was rewritten, removed or found to disagree. When a source changes, the pages concerned are written again; a page you edited is only marked. The result publishes as a site. A lighter form, the Wiki view, answers questions about one folder with its sources beside the answer.

![A wiki about a renovation, written by Claude, and the site built from it](2027-01-02-platform-and-its-fragments/wiki-site.webp)

*A wiki about a renovation, written by Claude from sample documents, and the site built from it.*

Fragments: `wiki`, `sites`.

## Notes, processes and people

### Linked notes and tasks

Notes link to each other, with backlinks, tags, a note for each day and a map of the links. Each note is a Markdown file. All notes can be exported as they were at one moment. A todo list stands beside them, and the assistant can add to it.

![A note and the map of the notes around it](2027-01-02-platform-and-its-fragments/links-map.webp)

*A note and the map of the notes around it.*

![Short notes, written beside the work](2027-01-02-platform-and-its-fragments/notes.webp)

*Short notes, written beside the work.*

Fragments: `notes`, `notes-export`, `todos`.

### Processes

A process, such as an approval, is a chart of states chosen from a library. A run waits for people, who answer its requests in forms, and can hand steps to an agent. An owner debugs a run step by step.

![A review that waits for a person's approval](2027-01-02-platform-and-its-fragments/processes.webp)

*A review that waits for a person’s approval.*

![The same run in the debugger](2027-01-02-platform-and-its-fragments/debugger.webp)

*The same run in the debugger.*

Fragment: `fsm-process`.

### Team

Invite people by a link and give each a role: viewer, editor or owner. The Team view shows who is here now. People sign in with a key their browser keeps, and a passkey lets them in on another device. Chat between people is a view of a Matrix client, for teams that run a Matrix server.

![The Team view: who has access, and with which role](2027-01-02-platform-and-its-fragments/team.webp)

*The Team view: who has access, and with which role.*

Fragments: `members`, `matrix`.

### Small examples to learn from

`hello`, `tally` and `planner` are short fragments that show how to write one.

## What is in development now

State of 2 January 2027. None of this is in the main version yet, except where said.

| Work | What it will let you do | State |
| --- | --- | --- |
| Maps | Base maps copied to your own host, map files, maps in notes | Built and tested, waiting to be merged |
| Entry without an invite | Anybody opens the application and works in their own space; the browser comes first, the server is optional | First step merged, off by default; the next steps are built |
| Several named applications | Each person has several applications, with limits on storage | Waiting to be merged |
| Gates for agents | A record of what was read, restricted data, a GitHub connection, closed network for installed fragments | Connections merged; the rest is built |
| Extractions, continued | Tables that follow their files, and go out as CSV or SQL | Waiting to be merged |
| More storages | Azure Blob Storage, Google Drive, Cloudflare R2 | Waiting to be merged |
| Moving a running application | Between a browser, a server and the cloud | A first command exists; the rest is designed |

![In development: starting at once, in the browser or on the server, without an invite](2027-01-02-platform-and-its-fragments/enter.webp)

*In development: starting at once, in the browser or on the server, without an invite.*

## What can be built on top

An application is a list of fragments with a name, a look and a layout. The repository holds twelve, and the same code runs in a browser tab or on a server.

| Application | What it is |
| --- | --- |
| Kitchen sink | Almost every fragment in one workspace; most pictures here show it |
| Files | A file manager and editor over several storages |
| Notes | Linked notes written as rich text |
| Research | The documents of one subject, questions about them, and pages made from them |
| Assistant | A todo list, a counter and a chat with an agent; a small application to learn from |
| Chat | Conversations with an agent about your files and wikis |
| Code studio | Development of sites, notebooks, web applications and fragments |
| Processes | Business processes, their requests and their debugger |
| File sync | A folder shared with another person, both copies kept in step |
| PeerShare | Services on your own machine, shared with people you invite |
| Sandbox | A script you don’t trust, run in isolation |
| Template | The smallest application, to copy and start from |

Three ways lead from here to an application of your own:

1. **Arrange what exists.** Choose the fragments, the places, the colours and the name. No new logic is needed.
2. **Add your own fragment.** A document type, a connection to a company system or a calculation becomes commands and views, and at once the search, the assistant, the permissions and the other fragments can use them.
3. **Build inside a running application.** Write a script, a page of queries, a notebook or a whole fragment in Code studio, and publish it from there.

Some examples of what these parts can become: a document room for a law office with black-out and comparison, a research desk with sources and reports, a dashboard over a folder of Excel files, a knowledge base that follows a code repository, or a workflow with forms and approvals.

## Architecture: what the platform gives every fragment

A fragment declares what it adds, and the platform does the rest: storage, access checks, live views on every open page, menus, tools for agents, background work and the page itself. This part is for people who decide whether to build on it, or who write the fragments.

### One fragment, its server and client parts

A fragment is one package whose parts run in three places. A small one needs only the first two.

1. **The server part** keeps the data. It is a *Durable Object*: a small named object with its own SQLite storage, one for each workspace and fragment. It sleeps when nobody uses it and wakes with its data as it was. It can spread over more objects, one for each run or each document, and start long work.
2. **The runtime part** runs in the *app runtime*, one object for each workspace. It holds the fragment’s commands, its adapters (the typed doors to its data) and the state of its open views.
3. **The client part** is optional: React components in the page, for what the standard components can’t draw, such as an editor or a 3D model.

Each fragment also has a contract, one file named `api.ts`. It is the only file other fragments import, so fragments never depend on each other’s code.

![One fragment has parts in three places: the page, the app runtime and its server part](2027-01-02-platform-and-its-fragments/diagram-parts.webp)

Page in the browser · Client part, if needed · React components of its own · Standard components · draw every view (shadcn/ui)\
Agents and programs · The built-in assistant · Outside agents, over MCP · Programs, over the JSON API\
views as A2UI, commands back\
commands\
App runtime, one for each workspace · Runtime part · Commands, adapters, · state of the open views · Other fragments · meet it through commands, · adapters and changes · Checks on every call · Who calls, what they may do, · and if the input is right\
typed calls\
typed calls\
Server part · A Durable Object with · an SQLite storage of its own · Their server parts · Objects of their own, whose · storage nobody else opens

### Commands: one action for every caller

A command has a typed input, a typed output, its declared errors and an access level: read, write or admin. This is a real one, from the example fragment `hello`:

```ts
export const Greet = command("greet", {
  title: "Greet",
  expose: ["agent", "mcp"],
  input: { name: Name },
  output: Greeting,
});
```

From these lines the platform makes a menu item or button for people, a tool for the built-in assistant, a tool for outside agents over MCP (the protocol agents use for tools), and a call for programs over a JSON API described in OpenAPI. The input is checked before the code runs and the output after it.

Every command also has one of seven categories and a tag such as `git.read`. Agents find the command they need by these words instead of reading about 500 descriptions.

### Workspaces, projects and resources, with adapters

A workspace is a tree, and everything in it has an address.

| Level | What it is | Example of what can be attached |
| --- | --- | --- |
| Workspace | All that one application holds for its people | Settings, language, members, the search |
| Mount | A storage connected to the workspace: its own database, a disk folder, a folder of your computer, an S3 bucket | How files are read and written there |
| Project | A folder with a purpose: a web app, a site of notebooks, a wiki | Its builders, its git history |
| Resource | One file, or anything else with an address and a type | Its text, its outline, its editors, its preview |

An **adapter** is a typed object that a fragment attaches to one of these levels. Code asks for what it needs, and the platform finds who provides it: “the text of this resource” is answered by the PDF fragment for a PDF and by the Office fragment for a Word file. That is why search, translation and the assistant read a new kind of file as soon as a fragment that knows it is installed.

### Views: shared state, drawn by any client

A view is an object in the runtime, not in the page. It is sent to each client as **A2UI**, a description of components as data: a column, a text, a field, a button. Three things follow:

- **Two tabs or two people see the same view, live.** When the data changes, the runtime sends only the difference.
- **An agent can read a view** as a person does, since it receives the same description.
- **The look is one.** The page draws every view with one library of [shadcn/ui](https://ui.shadcn.com) components (buttons, menus, dialogs, tables, trees, toolbars), so fragments by different authors look alike. React components of a fragment use the same library.

On top of it an application sets its brand: a name, a logo, a colour, one of four styles, light and dark, left-to-right and right-to-left. No fragment changes for that.

### Long work, and changes that reach everyone

Builds, reports, imports and transcriptions run as **Workflows**: work in steps, where each finished step is kept, so a restart goes on from the last one. They appear as jobs, with progress, a log and a way to cancel them.

A fragment announces a change when it has written its data. Every view that shows it loads again, and other fragments react: a changed file is searched, built, compared and synchronized without one fragment calling another.

### Where it runs

| Host | For | State |
| --- | --- | --- |
| A browser tab | Work with no server; the data stays in the browser | Tested on every change |
| CellB on Node or Bun | A server of your own; CellB is our runtime for Durable Objects | Tested on every change, and used for the kitchen sink on a server |
| workerd | A server of your own, on Cloudflare’s open-source engine | Tested on every change |
| Cloudflare | The cloud | Tested with Cloudflare’s local tool, wrangler; no production deployment yet |
| A mesh of peers | Machines that share with each other without putting the application on a public server; browsers need a small relay server to find each other, and some traffic passes through it | Used by file sync and PeerShare |

### Security model

![Every call passes the same checks: a token, rights, then the command](2027-01-02-platform-and-its-fragments/diagram-call.webp)

Caller · A person, an agent · or another program\
1\. Token · Signed, says who it is; · can be narrowed, · never widened\
2\. Rights · The role, the rules on · folders, and for agents · what they may do\
3\. Command · Input checked, code · runs, output checked\
an agent has to ask\
The person · says yes or no\
Server part · storage of its own

Every call is checked against who makes it, in the runtime, whatever the page or the agent claims.

- **Signed tokens that only shrink.** A token says who you are. Its holder can narrow it, for an agent or for a link, without asking anyone, and nobody can widen it.
- **Three roles.** A viewer reads, an editor changes, an owner also decides who has access. Rules on folders can hide them or make them read-only, for one person, a role or agents alone.
- **An agent never has more rights than its person.** Each of its calls is allowed, kept for review, asked about or blocked. By default it reads freely, asks before it writes, and can’t administer.
- **Deletions ask a person first**, by default also for agents connected from outside. An owner who lets agents write freely lets them move files to the trash too; deleting for good always asks. Most deletions come back with Undo or from the trash.
- **Secrets in a vault.** Keys of models and storages are sealed with the owner’s password or passkey. The server stores them closed, and a page of the owner opens them when they are needed. They are never shown again, nor given to a model.
- **Outside services in pieces.** A connection to an outside tool server can be limited to one repository, some tools and answers without private fields. Each conversation starts with no connection, and its person gives it some.

### How code is kept apart

| Code | Where it runs | What it can reach |
| --- | --- | --- |
| A fragment’s server part | An object of its own | Its own storage; files and other data only through the runtime, with the caller’s rights |
| The server part of a fragment installed later | A part of that object loaded on its own, with separate storage | No secret or setting of the server |
| A script of a project | A Worker of its own for each script | The project’s files to read, its own data and the public internet; writing files, commands and the language model only as the owner grants |
| The preview of a project, a shared service | A web address of its own | Nothing of the application’s page, its storage or its session |
| A script nobody has reviewed | A frame on a random address | Nothing by default; one folder, some commands or sites when granted |

Known limits today:

- **Install only fragments you trust.** The runtime part of an installed fragment works inside the workspace and can do there what the workspace can. It can’t reach other workspaces.
- **Its own React components run as the owner.** They are off by default, and an application must turn them on.
- **On CellB with Node or Bun, loaded code runs in the server’s process.** So project scripts and installing fragments stay off there until the operator allows them. A browser tab, workerd and Cloudflare keep such code apart from the machine.

### Write your own fragment

Copy the `hello` fragment, or start a fragment project inside Code studio: write it, test it, build it and install it into the running application, without Node or npm on your machine. Its data stays when you upgrade it.

Fragments are shared through git repositories, as packages are in a Linux distribution. An owner adds a repository, searches it, sees everything an install brings along, and agrees once. A perspective is shared the same way: it is a fragment that only says which views stand together.

The [guide for fragment authors](https://github.com/statewalker/statewalker-platform/blob/main/docs/guide/README.md) explains each part with code, and the [list of modules](https://github.com/statewalker/statewalker-platform/blob/main/docs/modules.md) describes every fragment. The code is open source under the MIT license.
