# Extract structured data from files: plan

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/Sq7pWBnSejjyPhHqEt5Wpj), taken 2027-01-01.

A small file, `<name>.extraction.json`, names the files by masks and describes the fields to find in them. The owner’s model fills typed Parquet tables from those files, with the exact words behind each value. SQL queries, query pages, notebooks and scripts then read these tables as they read any data file today. Only a file whose text changed, or a field whose description changed, is asked again.

Most of the machinery exists in the platform: text of PDF, Word, Excel and scanned files, file masks, typed answers from a model, resumable jobs, token limits, checked quotes, DuckDB. The work is one new fragment, `org.statewalker.extractions`.

## What a person writes

One definition holds one or more tables, all filled from the same reading of a file. This one gives a table with one row per invoice, and a table with one row per invoice line.

```json
{
  "title": "Supplier invoices",
  "files": ["house/invoices/**/*.pdf", "!house/invoices/drafts"],
  "about": "Invoices for the building work. Amounts without a currency are in euros.",
  "tables": {
    "invoices": {
      "fields": [
        { "name": "supplier", "type": "text", "required": true,
          "description": "Legal name of who issued the invoice, not the customer" },
        { "name": "issued", "type": "date", "description": "Date of issue, not the due date" },
        { "name": "total", "type": "decimal", "description": "Total to pay, tax included" },
        { "name": "currency", "type": "choice", "options": ["EUR", "USD", "CHF"] },
        { "name": "paid", "type": "boolean", "description": "Whether it says it was paid" }
      ]
    },
    "lines": {
      "each": "one line of the table of goods and services, subtotals left out",
      "fields": [
        { "name": "item", "type": "text", "description": "What was sold, as written" },
        { "name": "amount", "type": "decimal", "description": "Price of the line before tax" }
      ]
    }
  }
}
```

- **`files`** follows the rules of collections (`*.collection.json`): `<project>/<path>`, `*`, `**`, and `!` to leave out.
- **`about`** is told to the model once, for all fields: the domain, the units, what to assume.
- **`each`** says what one row is. Without it, a file gives one row.
- **A field** has a `name` (the SQL column), a `type`, a `description` (its prompt) and, if useful, `options`, `example`, `required`, `unit`, `minimum`, `maximum` and `list: true`.

The list of fields is the interface for people and forms. Code turns it into a JSON Schema for the model and into column types for the table, so the two cannot disagree. A JSON Schema can also be imported as fields. It is not the format itself, because it is long to write by hand and has no decimal type.

| Type | Asked of the model as | Column in the table |
| --- | --- | --- |
| text | string | VARCHAR |
| integer | integer | BIGINT |
| decimal | string of digits, checked by code | DECIMAL(18, 2), or the digits asked |
| boolean | boolean | BOOLEAN |
| date, datetime | string, ISO 8601, checked by code | DATE, TIMESTAMP |
| choice | enum of `options` | VARCHAR |
| any, with `list: true` | array | JSON |

Every field may be empty. The model is told to answer `null` when the file does not say, never “Not found”, so that sums and filters work.

## What is stored

The results are Parquet files in a folder beside the definition, with a database file that names them. `invoices.extraction.json` gives the folder `invoices/`:

| File | Rows | Columns |
| --- | --- | --- |
| `invoices.parquet`, `lines.parquet` | The data, one file per table | The fields, then `_file` and `_row` |
| `_evidence.parquet` | One per value found | `table`, `_file`, `_row`, `field`, `quote`, `section`, `page`, `checked` |
| `_files.parquet` | One per file that the masks choose | `_file`, `state` (done, partly, no text, failed), `problem`, `model`, `at`, `tokens` |
| `invoices.database.json` | One entry per table above | Lets a query, a query page or a notebook in the folder find them by name |

`_file` and `_row` join the tables:

```sql
select i.supplier, sum(l.amount) as spent
from invoices i join lines l using (_file)
where i.issued >= date '2026-01-01'
group by all
order by spent desc
```

**Why Parquet.** I wrote the same rows both ways and asked DuckDB for their types:

|  | Parquet | JSON lines |
| --- | --- | --- |
| Column with no value yet | keeps its type | type `NULL` |
| No row yet | all columns are there | no columns, so queries fail |
| Amounts | DECIMAL(18,2) | DOUBLE |
| Text that looks like a date | stays text | becomes DATE |
| 100,000 rows of 8 columns | 1.5 MB, 0.44 s to write | 14.7 MB, 0.08 s to write |

Parquet is written by [hyparquet-writer](https://github.com/hyparam/hyparquet-writer) (MIT, plain JavaScript, one dependency), so DuckDB is not needed to write. This matters on Cloudflare, where the platform has no SQL engine on the server.

`"save": "jsonl"` or `"csv"` suits tables that are read in git diffs. The rows are then sorted by file, so a changed document changes only its own lines. Arrow can follow if something needs it: DuckDB reads Parquet directly.

**The answers themselves** are kept in the fragment’s own storage (its Durable Object), one record per file and table. The Parquet files are made from them, and can be made again in another format without asking the model.

## How it runs

1. **List the files** that the masks choose. Take their text from the existing chain, which reads PDF, Word, Excel, web pages and scans.
2. **Look up** what is kept under three fingerprints: the file’s text, the field’s definition, and `about`. Ask only for what is missing.
3. **Ask the model** once per file, for all missing fields, with a schema. A long file is read in parts. Rows are joined, and of a single value the first one with a checked quote is taken. Parts that disagree are asked once more, with their quotes side by side.
4. **Check by code**: types, options, limits, and that the quoted words are in the file. A wrong answer is asked again once with the error, then left empty with the reason in `_files`.
5. **Write** the tables, and announce the change, so open queries and pages reload.

| What changed | What is asked again |
| --- | --- |
| Text of a file | That file |
| A file is renamed, copied or saved with the same text | Nothing |
| A file is removed, or no longer matches | Nothing, its rows go |
| A field is added or reworded, one row per file | That field, in every file |
| The same, in a table with `each` | That table, in every file, because rows cannot be matched one to one |
| `about` is reworded | Every file |
| Order of fields, `save`, title | Nothing |
| Another model is chosen | Nothing until asked. `_files` says which model made each row |

**Updates are automatic once two say yes**, as for scripts that use the model. The definition says `"update": "auto"`, and an administrator allows it with a monthly token limit. Otherwise anyone who can edit a file could spend the owner’s tokens. Files rest for two minutes first, so a document being written is not read at every save. Before the first run, and before a field is reworded, the view tells how many files and tokens it would take.

**A plain request reads the files, not an agent.** One request with a schema costs less, can be kept under a fingerprint, and gives a hostile document no tools to misuse. The assistant helps around it: it writes the definition from a sentence and a few sample files, runs it, and answers questions from the tables.

**A job does the work, in the way summaries do it**, not a project’s builder. A build runs at every save, inside one project, and others wait for its end. This work takes minutes, costs tokens and may cross projects. Its problems are shown in the Problems view with those of the builds.

## Ways to call it

| From | How |
| --- | --- |
| A definition file | Open it: a grid with files as rows and fields as columns. Add a column by its name and prompt, click a value to see its words in the document |
| A command, also for agents and MCP | `run` a definition, `try` fields on a few files and keep nothing, `suggest` fields from samples, `status` |
| A script (val) | `await ai.extract("docs/*.pdf", fields)` answers rows, which the script returns as a data file or puts in its database |
| Code of another fragment | `extractRows(model, { text, tables })`, a function without storage |

**Databases.** DuckDB reads the Parquet files as tables, so no database is needed for SQL, query pages and notebooks. To feed another application, `"to"` names a data source that the project already has (Turso, D1, Postgres). For each changed file, one transaction deletes its rows and inserts the new ones.

## What others do

[MikeOSS](https://github.com/open-legal-products/mike) (MIT, read at its state of 30 December 2026) is the closest in use. Its “tabular review” has documents, or folders of documents, as rows:

- **A column** is a name, a prompt and one of nine formats: text, bulleted list, number, percentage, monetary amount, currency, yes/no, date, tag with its options. [Each format but text adds a sentence to the prompt](https://github.com/open-legal-products/mike/blob/main/backend/src/modules/tabular/tabular.prompt.ts).
- **Help with prompts**: ready ones chosen by the column’s name (“Governing Law”), or one drafted by the model from the name. Sets of columns are saved as reusable skills.
- **One request per row for all missing columns**, [answered as one JSON line per column](https://github.com/open-legal-products/mike/blob/main/backend/src/modules/tabular/tabular.extract.ts), so cells fill one by one.
- **Each cell** has a value, a colour flag, the reasoning, and quotes with page numbers.
- **What it lacks for our goal**: a cell is text, whatever its format (“1 January 2024”, “$1,234.56”, “Not Found”), exported to Excel. I found no check of the quotes before they are stored, and nothing that asks again when a document changes.

| Project | What is taken from it |
| --- | --- |
| [CocoIndex](https://github.com/cocoindex-io/cocoindex) (Apache 2.0) | The closest to the incremental part: files by masks, a typed schema, rows in Postgres. An answer is kept under the file’s content, the code, the model and the schema, and a deleted file takes its rows along |
| [LangExtract](https://github.com/google/langextract) (Apache 2.0) | Each value tied to its place in the text, and marked when it is not there. Several passes over long texts |
| [DocETL](https://github.com/ucbepic/docetl) (MIT) | Rules checked on answers, with a new try. Its advice: the simpler the schema, the better the answers |
| [Knowledge Table](https://github.com/devsentient/knowledge-table) (MIT, last change October 2024) | A grid as in MikeOSS with typed columns, and rules such as “one of these values” |
| [Unstract](https://github.com/Zipstack/unstract) (AGPL 3.0) | Loads results into databases. Its licence does not suit our MIT packages, so none of its code is used |
| [LlamaExtract](https://developers.llamaindex.ai/llamaparse/extract/guides/options/index.md) (a service) | The choice of what a row is: the document, a page, or a line of a table. Here `each` |
| [Databricks](https://docs.databricks.com/aws/en/sql/language-manual/functions/ai_extract) and [Snowflake](https://docs.snowflake.com/sql-reference/functions/ai_extract) `ai_extract` | The same idea as a SQL function: fields with a description, and scores on request (Databricks also gives types and citations) |
| [NotebookLM Data Tables](https://blog.google/technology/google-labs/notebooklm-data-tables/) | A table asked for in words, then exported to Google Sheets |

DeepWiki’s open copy ([deepwiki-open](https://github.com/AsyncFuncAI/deepwiki-open)) writes pages, not tables: I found no extraction of fields in its server code. Our own wiki could gain in the other direction, with tables and charts made from extracted data.

## Steps

Each step is a ticket. Steps 4 to 6 can go side by side.

1. **The function.** Definition format, field types, schema, checks of types and quotes, long files. Measured with real Claude on about 20 documents with known answers.
2. **The fragment.** `run`, `try` and `status`, the job, kept answers, Parquet tables, evidence and database file. Queries, pages and notebooks work from here on.
3. **Automatic updates.** Changes followed, permission and monthly limit, estimates, problems shown.
4. **The grid.** Columns added by prompt, a value’s words shown in the document, export, `suggest`.
5. **Agents and scripts.** Commands exposed, a skill, `ai.extract`.
6. **Other targets.** JSON lines, CSV, and the SQL data sources.
7. **Later, if wanted.** Values corrected by hand and kept over updates, one row from several files, the same supplier under two names joined.

## Risks and what was not tried

- **No model was asked.** Accuracy and cost are unknown until step 1 is measured. That needs the Claude CLI on Mikhail’s computer, as the other trials do.
- **The Parquet files were read by DuckDB 2.0.1 for Node**, not by the WebAssembly build inside the platform. Step 2 tests that one.
- **A right quote can carry a wrong value.** Code checks that the digits of a number are in its quote. It cannot tell the due date from the date of issue, which is what the description and the grid are for.
- **Results can reveal files.** A file that some readers of the results folder may not open is left out, with a warning, as builds already do.
- **Extracting from its own results** would never end, so the results folder is always left out of the masks.
- **One more point**, about a third party's rights, is on the live page only.

## Sources

Read on 1 January 2027: parts of the source code of MikeOSS, CocoIndex, DocETL, LangExtract, Knowledge Table and deepwiki-open, and the pages of the other products linked above. In the platform: `org.statewalker.summaries`, `sql-tables`, `scripts`, `collections`, `build` and `system.agents`, at main 8e3a93b6. Related plan: [Data files as SQL tables](2026-12-31-data-files-as-sql-tables-plan.md).
