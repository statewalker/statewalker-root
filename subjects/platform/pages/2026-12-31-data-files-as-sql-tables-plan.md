# Data files as SQL tables: plan

> Dec 31, 2026. Kept copy of [the live page](https://claude.ai/artifact/HEGiZoVLyyhXESqyEazNk6), taken 2027-01-01.

One DuckDB, compiled to WebAssembly, opens CSV, Parquet and Excel tabs as tables of one database, in the page and in Durable Objects: on workerd, on CellB in Node and Bun, and on CellB in a browser tab. The proposal is two new fragments, one for tables and queries and one for pages made of queries. Only Cloudflare is left out, by its memory limit.

## What a person does

1. Opens a CSV, TSV, JSON, Parquet, Arrow or Excel file with **Query with SQL**. The file is a table, and each Excel tab is a table of its own.
2. Adds more files, or a script that makes data. All are tables of one database, listed beside the editor with their columns and types.
3. Writes SQL with completion of tables, columns and keywords, and runs it with Ctrl+Enter. The result is a table to scroll.
4. Keeps the answer: as CSV or Parquet, as a chart, or as a block in a page.
5. Saves the query as a `.sql` file. A `.sql` file whose queries name components is shown as a page with numbers, charts, tables and choices.

## Where the engine runs

Measured on 2026-12-31 in a 4-core container, with 1 million rows (33.6 MB as CSV, 9.2 MB as Parquet). The query sums an amount by city.

| Place | Result | Sum over CSV | Sum over Parquet | Used for |
| --- | --- | --- | --- | --- |
| Page, DuckDB 1.5.4 | Works, starts in 0.9 s; 34 MB to load, about 8 MB compressed | 284 ms | 107 ms | The editor |
| Durable Object on workerd, DuckDB 2.0.0 | Works, Parquet and Excel included; first answer in 1 s, the next in 13 ms | 307 ms | 94 ms | Agents, schedules, builds |
| Durable Object on CellB in Node and Bun | Works; first answer in 1.3 s, the next in 14 to 23 ms | same engine | same engine | The same, on your server |
| Durable Object on CellB in a tab | Works; first answer in 1.4 s, the next in 20 ms | same engine | same engine | The same, with no server |
| SQLite in a Durable Object on workerd | Works once the rows are copied in, which took 1.05 s for the million | 176 ms | not read | Not used |
| Durable Object on Cloudflare | Not run there. DuckDB took 105 MB of memory with these files loaded, and [the limit is 128 MB](https://developers.cloudflare.com/workers/platform/limits/index.md) for everything |  |  | The page answers there |

- **What made it work:** workerd makes no WebAssembly from bytes as it runs, and the published DuckDB does so in two places. The build of the fragment changes those two places to use modules compiled beforehand. DuckDB itself is unchanged, but each new version of it needs the build checked again.
- **Stop works:** a query gives the thread back ten times a second, so it can be ended and the host answers others meanwhile.
- **Memory:** a query may take 512 MB. The files of one query have at most 200 MB on a server.

### SQLite in temporary Durable Objects

This is the way out if DuckDB ever has to go, or for Cloudflare. It is fast enough. What it costs: every file is copied row by row before the first question, Parquet and Excel need readers of our own, and its SQL has fewer functions (no median, no dates as a type), so a saved query would not run the same in both.

### DuckDB in the browser only

The page would load files, and the data that scripts make, from the server and query them itself. The editor does exactly this. The question is agents, since a command then has no database. Three ways:

- **Ask an open page.** The command sends the query to the person’s page and waits for the answer, as agents already read an open preview. With no page open it is refused, so schedules and builds can’t use it.
- **Write the query, not the answer.** The agent saves a `.sql` file, and it runs when somebody opens it. The agent never sees the rows, so it can’t check its work.
- **Transform in a script.** The agent writes JavaScript that makes the data as a file. This works everywhere today, without SQL.

Since DuckDB runs in Durable Objects, none of this is needed on workerd or CellB. Asking an open page stays an option for Cloudflare.

## How data becomes tables

| Source | How | Checked |
| --- | --- | --- |
| CSV, Parquet | A view over the file’s bytes, read with the person’s rights | Yes |
| JSON | The same, with DuckDB’s JSON extension | The extension loads; no file tried |
| Arrow | Loaded as a table | From memory, not from a file |
| Excel `.xlsx` | One table per tab. A 100,000-row tab was counted in 0.3 s | Yes |
| Excel `.xls` | [Not read by DuckDB](https://duckdb.org/docs/2.0/core_extensions/excel): converted first, or refused with a clear message | No |
| Script such as `data/weather.json.ts` | The file it makes is the table; it runs as it does for a page today | No |
| A SQL database named in `sources` | A script asks it and returns rows | No |

- **Tabs with a title above the table** came back empty with DuckDB’s defaults. The fragment finds where the table starts, as the trial did, and the person can correct the range.
- **Tables are kept in a file**, for example `cabin.database.json`: names, files, tabs and ranges. It goes to git and can be shared. A `.sql` file uses the database of its folder.
- **Scripts with arguments** (`weather('Paris')` inside a query) come later. The browser build offers functions that return one value, not a table, so the script would have to run before the query.
- **Stale data:** a script’s data does not follow the files it reads ([platform#946](https://github.com/statewalker/statewalker-platform/issues/946)). That should be fixed with the step on scripts.

## Safety

A query someone else wrote runs with the reader’s rights, and DuckDB can fetch any address, so a query could send data out. In the trial, DuckDB was limited to the listed files, then locked:

- the listed files could be read;
- an outside address, a file not listed, writing a file, and undoing the lock were all refused.

The limit is set before the first query runs, and DuckDB’s own requests are answered by nothing: it has no network at all.

## Pages made of queries, as SQLPage

In [SQLPage](https://sql-page.com/llms.txt) a page is a `.sql` file: one query names a component, the next gives its rows. The trial ran this idea in the page, on DuckDB:

```sql
select 'choice' as component, 'room' as name, 'Room' as label;
select 'All' as value union all (select distinct room from costs order by 1);

select 'chart' as component, 'bar' as kind, 'Spent by month' as title,
       'month' as x, 'spent' as y;
select strftime(date, '%Y-%m') as month, sum(amount) as spent
from costs where $room in ('All', room) group by 1 order by 1;
```

- **Values never join the SQL text.** `$room` is bound as a parameter. Choosing a room runs the queries again.
- **First components:** title, text, number, choice, chart, table, link. They are drawn by the platform’s own components, so charts look like the others and agents can read them.
- **No raw HTML** and no templates in SQL.
- **Reading only.** SQLPage also has forms that write. Here a form writes through a project’s script, whose SQLite keeps the rows. Whole applications defined in a cell’s SQLite stay with [root#725 (an SQLPage-like system)](https://github.com/statewalker/statewalker-root/issues/725).

## What Observable does

|  | Observable | Here |
| --- | --- | --- |
| [Framework](https://observablehq.github.io/framework/sql) | A page’s header names tables and their files, also ones made by data loaders. `sql` blocks query them with DuckDB in the browser | The same idea, with the tables in a file shared by queries, pages and notebooks |
| [Notebook Kit databases](https://observablehq.github.io/notebook-kit/databases) | SQL cells run before publishing, in DuckDB on Node, SQLite, Postgres, Snowflake, BigQuery or Databricks. Answers are saved beside the notebook | Saved answers are the best idea to take: a published page then needs neither the engine nor the source |
| [Data loaders](https://observablehq.github.io/notebook-kit/data-loaders) | Cells in Node, Python or R run ahead and are saved as JSON, CSV, Arrow, Parquet and others | Scripts already do this for JavaScript and TypeScript |

Our notebooks already have `sql` cells. They load DuckDB from the CDN, since it is over the 12 MB a site may keep per package.

## Fragments

| Part | New or changed | What it holds |
| --- | --- | --- |
| `org.statewalker.sql`-tables | New | The database file, the engine in a worker of the page, the query editor, results, export, **Query with SQL** on data files |
| `org.statewalker.sql-pages` | New | A `.sql` file shown as a page |
| `system.files` | Changed | SQL in the code editor, with completion given by a fragment |
| `org.statewalker.scripts` | Changed | Gives other fragments the data a script makes, with the caller’s rights |
| `org.statewalker.charts` | Changed | A chart of a query’s answer |
| `org.statewalker.build-notebooks` | Changed | `sql` cells use the project’s tables; DuckDB served by the site itself |

DuckDB and its extensions (Excel 0.6 MB, Parquet 3.2 MB) are served by the application, loaded the first time they are used, and work offline.

## Steps

1. **One file, one query,** in the page and in Durable Objects ([#1226](https://github.com/statewalker/statewalker-root/issues/1226)). CSV, Parquet and Excel tabs open as tables; editor with completion; results; a query command for agents; the safety limits; Stop.
2. **A database of several files** ([#1227](https://github.com/statewalker/statewalker-root/issues/1227)). The database file, adding and renaming tables, JSON and Arrow, following changed files, export.
3. **Scripts as tables** ([#1228](https://github.com/statewalker/statewalker-root/issues/1228)), with platform#946 fixed.
4. **Pages made of queries** ([#1229](https://github.com/statewalker/statewalker-root/issues/1229)).
5. **Notebooks and saved answers** ([#1230](https://github.com/statewalker/statewalker-root/issues/1230)).
6. **Agents and schedules use queries** ([#1231](https://github.com/statewalker/statewalker-root/issues/1231)).

Steps 3 to 6 need only step 2, so they can run side by side. The spec is [#1225](https://github.com/statewalker/statewalker-root/issues/1225).

Each step can be used on its own, and each comes as one pull request after the present merge queue.

## Choices

1. **One WebAssembly DuckDB everywhere:** decided by Mikhail on 2026-12-31, in the page and in Durable Objects on workerd and CellB. A container on Cloudflare can be tried later.
2. **Pages that only read:** proposed, with writing left to scripts.

## Open

- How much a phone can hold: the test page used 709 MB in total with the million rows loaded several ways, and 313 MB with small files.
- Version: this is a development release of DuckDB for WebAssembly (1.33.1-dev119.0, with DuckDB 2.0.0). The latest regular release still has DuckDB 1.5.4.
- Whether DuckDB in a Cloudflare container starts fast enough.
