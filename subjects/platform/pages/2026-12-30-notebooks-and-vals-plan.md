# Notebooks and vals: state and plan

> Dec 30, 2026. Kept copy of [the live page](https://claude.ai/artifact/FNAZaJ2u3XpcoperM4v6jp), taken 2027-01-01.

Most of the parts exist, but they are not connected. Notebooks build into pages, yet no application includes that builder. Vals (we call them scripts) are written and tested, but not merged. Nothing deploys a built project to run on its own. The plan connects them in Code studio and adds one new fragment, for deployments.

## How it works today

### Notebooks and sites

- A notebook is a Markdown file whose `js`, `ts`, `jsx`, `tsx`, `ojs` or `sql` blocks are cells, or an Observable Notebook Kit HTML file. The fragment `org.statewalker.build-notebooks` turns each into one HTML page that runs its cells in the browser.
- **Rebuild:** each notebook is its own build task. Saving one rebuilds that page alone.
- **A site like Observable Framework:** half there. I built a test page and opened it in Chromium. Reactive cells, `Inputs`, `Plot`, `FileAttachment` and importing a local `.js` file work. These do not:
  - the stylesheet address is wrong (404), so pages have no style;
  - `${…}` in the text stays as text;
  - `run=false` blocks run anyway, and `echo` does not show the code;
  - links to other `.md` files lead nowhere;
  - there is no menu between pages, and no import of TypeScript files.
- cellb.dev has a fuller notebook site (menu, search, data loaders, SQL, static export). It is private to its own platform, so its parts are to be moved, not reused as they are.
- “Sites” in the Chat application are something else: Markdown pages that the assistant writes from your files.

### Editors and active cells

- Two editors: the Markdown source editor with a preview, and the rich-text editor. Both show the result of a cell in place, and the code is edited next to it.
- There, only blocks marked `js cell` run. In a built page, plain `js` blocks run too. The two need one rule.
- Those cells run in a closed frame with no network. They get the note’s tables and properties, but no project files and no npm packages.
- Code studio has no rich-text editor, so its Markdown preview shows cells as code only.

### Indexing and search

- **By words** (full text), **by meaning** (vectors) and **by parts of words** (n-gram, off by default) are three indexes per project. They follow each file change by themselves.
- **Similar documents** and **regular expressions** are separate commands. The n-gram index makes regular expressions faster.
- A Markdown notebook is indexed section by section, with its source, so the code of its cells is found too. The results of cells are not indexed.
- A built site has no search of its own.

### Data in notebooks

- CSV, JSON, images and other files of the project are copied beside the pages, and `FileAttachment("data/sales.csv")` reads them.
- There are no data loaders (files made by code at build time) on the platform. cellb.dev has them.

### Vals

- The fragment `org.statewalker.scripts` ([spec #1143](https://github.com/statewalker/statewalker-root/issues/1143)) runs TypeScript files by hand, on a schedule, or as a page or API. Each project has its own SQLite database and blobs, variables, secrets, versions and logs. It works on CellB, workerd, a browser tab and Cloudflare’s local server.
- Its nine pull requests wait for their place in the merge queue.
- **With notebooks:** nothing connects them yet. A val’s page replaces the build output in the preview, instead of standing behind it.

### Data sources on the server

- A val reaches its own database and blobs, its project’s files, public addresses, and commands that the owner allows.
- Storages such as S3, Azure Blob and Google Drive are mounted as folders for the platform, but a val cannot use one that is outside its project. There are no named connections to databases.

### Debugging

- **Pages:** the preview has a console, and breakpoints that stop in the browser’s developer tools. For notebooks the place in the source is missing, since the builder writes no source map.
- **Vals:** the log, the input, the answer, and the error at its line. There are no breakpoints.

### Versions with git

- A project is a git repository, with branches, comparisons, versions opened as folders, and push and pull. Vals keep their last 20 builds with the commit of each. Notebook builds are not tied to a commit.

### Deployment

- Installable fragments can be built and installed. Nothing deploys a site or a val to run apart from the project it was written in.

## The proposed application

One project holds both sides, with one rule about folders:

| Part of the project | What it becomes | Where it runs |
| --- | --- | --- |
| Notebooks (`*.md`) and their data | Static pages with a menu | Visitor’s browser |
| Modules that cells import (`*.ts`) | JavaScript beside the pages | Visitor’s browser |
| Vals (scripts) | One server bundle, answering `/api/…` | Worker with a Durable Object |
| Data loaders (`data/sales.csv.ts`) | The data file, made at build time or on a schedule | Worker with a Durable Object |
| Data sources, by name | A connection that vals use | Server only; secrets never reach the page |

Code studio is where it is written, previewed, debugged and put in git. **Deploy** takes one build and starts it as an application of its own:

- It gets its own Durable Object, database, variables, secrets and address. It shares nothing with the project it came from.
- It is a fixed version, tied to a git commit. A new deploy replaces it, and one can go back.
- It runs with a small runtime only: no editors, no builders, no files of the workspace.
- The first target is the server the platform runs on. The second is an exported folder that `wrangler` or CellB starts without the platform.

## Vals as data loaders

A val named `data/weather.json.ts` makes the file `data/weather.json`, and a cell reads it with `FileAttachment("data/weather.json")`.

- **It runs** when the data is missing, when its code changes, on demand, and on a schedule such as every hour. Vals already have schedules, so none of that is new.
- **What it returns is the file:** text, bytes, a web response, or any value as JSON.
- **The result is kept in the project’s data,** not among its sources. An hourly refresh then makes no git change and rebuilds no page.
- **The page** gets the last good result when it loads. A failed run keeps the previous data and shows in Problems.
- **Once deployed,** the loader goes on with the deployment’s own schedule and secrets.

A simpler form works as soon as the vals are merged: a scheduled val that may write in `data/` writes `weather.json` itself, and the notebook is rebuilt with it. Each run then changes a file of the project.

Planned in [#1162](https://github.com/statewalker/statewalker-root/issues/1162).

## Code studio’s three kinds of projects

| Kind | What the person writes | State | When |
| --- | --- | --- | --- |
| Web app | A page and a Worker, with Durable Objects | Builds; its Worker does not run in the preview ([#381](https://github.com/statewalker/statewalker-platform/issues/381)) | After the first deployments, on the same mechanism |
| Notebooks and vals | Markdown, small functions, presets | Parts exist | This plan |
| Platform fragments | Server part, views, help | Builds and installs from git | Next iterations, with agents |

## Order of the work

1. **Notebook sites in Code studio:** menu, styles, `${…}`, links, TypeScript modules, preview. Started now.
2. **Editing cells:** the preview in the editor runs the same cells as the site, with the project’s data and npm packages; errors and breakpoints at the line of the notebook.
3. **Vals behind notebooks:** pages first, then the project’s val for the other addresses.
4. **Data loaders,** run by the vals’ runner.
5. **Named data sources:** databases, web services with a secret, folders of any mounted storage.
6. **Deployments:** the new fragment, for members of the workspace.
7. **Search inside a deployed site, and no outside CDN.**
8. **Public address and visitors.** This needs your decision on sign-in and host names.
9. **Export** as a folder that runs with no platform.
10. **Templates** (dashboard, report, small API) and one test of the whole path on every host.

Steps 3 to 6 need the vals merged. Steps 1, 2 and 7 do not.

## Next iterations

- **Agents** already have commands to write, run and fix vals. They would get the same for notebooks, data and deployments, plus guides for each kind of project.
- **The wiki** does not use notebooks. It indexes the documents of a project and answers questions with their sources. It could write its answers and reports as notebooks, built and deployed like any other.
- **A deployed application as a fragment,** installed in a workspace instead of having its own address.
- **Developing fragments** in Code studio with agents: develop, debug, test, deploy.

## Open points

- Who may open a deployed application from outside, and under which host names (step 8).
- Which databases come first as data sources. My proposal: the project’s own SQLite, Postgres over HTTP, and any web service.
