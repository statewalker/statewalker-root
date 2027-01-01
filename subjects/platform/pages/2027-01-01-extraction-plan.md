# Extract structured data from files: plan

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/Sq7pWBnSejjyPhHqEt5Wpj), taken 2027-01-01.

A small file, `<name>.extraction.json`, names the files by masks and describes the fields to find in them. The owner’s model fills typed Parquet tables from those files, with the exact words behind each value. SQL queries, query pages, notebooks and scripts then read these tables as they read any data file today. Only a file whose text changed, or a field whose description changed, is asked again. By default a small, cheap model reads every file alone. A definition can name a larger one, asked where a check fails. For rare things in many files, the definition can carry searches that choose the files first.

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

## Read every file, or search first

**Proposed: every file is read, by a small model, unless the definition carries searches.** Searching first sends less text, but it loses rows, and nobody sees which. It pays when a table is about one or a few rare things in many long files, or when only a large model answers well enough.

### What was measured

I took 510 real contracts where lawyers marked each clause ([CUAD](https://huggingface.co/datasets/theatticusproject/cuad), CC BY 4.0, 27 million characters), and 14 fields, from “governing law” (in 437 contracts) to “source code escrow” (in 13). “Found” is the share of the contracts with the clause that the search would open. “Opened” is the share of all contracts that the model then has to read. Both are averages over the fields.

| How the files are chosen | Found | Opened |
| --- | --- | --- |
| Read all | 100% | 100% |
| Ranked by full text, with the field’s name and description as the query | 90% | 58% |
| The same by meaning (vectors) | 90% | 67% |
| The same by both | 90% | 59% |
| Words and patterns guessed by a large model before it reads anything | 78% | 32% |
| Words guessed by a small local model (Qwen3.5, 4B) | 50% | 26% |
| A tenth of the files read first, and a simple classifier taught with what they gave | 90% | 54%, that tenth included |

- **The files opened are the longer ones.** The 32% that the large model’s guesses open hold 46% of all the text.
- **Rare and plainly named things are found well.** For source code escrow, 15% of the files hold 90% of the cases. For “most favoured customer” it takes 75%.
- **A table of several fields loses the gain.** At least one of the 14 guessed patterns matched in 95% of the contracts.
- **Guesses get better after reading.** I read what my patterns had missed in a sample of 51 contracts, and corrected them once for seven hard fields. On the other 459, found rose from 65% to 86%, and opened from 19% to 39%.
- **Some misses can’t be guessed.** A clause that ends a contract without cause may only say “by giving thirty days written notice”.

The large model that guessed is the one writing this plan, Claude Opus 5.6. The contracts are public, so it may have seen some of them in training.

### All the strategies

| Strategy | Gain | Price | Verdict |
| --- | --- | --- | --- |
| **1. Read every file**, all fields in one request | Nothing is missed for want of reading | All the text is sent | The default |
| **2. Several short files in one request** | The instructions are sent once | Rows can be given to the wrong file | Later, for notes and mails |
| **3. Search inside each file**, send only the pieces found | For 14 fields, the 3 best pieces of each are 48% of the text. For one field, far less | The 3 best pieces hold the clause in 83% of the cases | An option for long files |
| **4. Search across files** with the field’s description | Few files opened for rare things | See above: 59% opened for 90% found | Only to order the files, likeliest first |
| **5. Guessed searches, kept in the definition** | 32% opened, few requests to plan | 78% found, 86% on hard fields after a correction | The second mode, see below |
| **6. An agent that searches and reads as it goes** | Follows leads, and finds links between files | Each run differs, so results can’t be kept per file. On tables from the web, agents got [0 to 5% of tables fully right, missing rows being the main cause](https://arxiv.org/html/2508.07999v2) | To write the definition, not to fill the table |
| **7. Kind first**: the first page tells what a file is, the other fields are asked only of the right kind | One short request for files of no interest | A wrong kind loses the file | In the definition, as `only` |
| **8. Small model first, large one for doubtful answers** | At a target of 90% of the large model’s accuracy, [one study saves 86%](https://arxiv.org/html/2601.05536) against the large model alone | Two models to set up | Yes, where the checks of step 4 below fail |
| **9. The model writes a program**, which then reads the files | No model per file. [110 times fewer files for the model to read](https://arxiv.org/html/2304.09433v3) in one study | Good only for files of one form. Over 40% of the written programs scored under 25 of 100 | Our scripts do it already, for exports, logs and headers |
| **10. Extraction models without instructions** (GLiNER and others) | Hosted ones are [4 to 30 times cheaper](https://towardsdatascience.com/extraction-models-vs-cheap-llms-what-you-get-for-the-lower-price) | They copy words, and rarely convert or conclude. Many fill fields that should be empty | No |
| **11. Only when asked**: a field is filled when a query needs it, for the rows that query keeps | Nothing spent on data nobody reads | The first query waits for minutes | Later |

A [comparison of seven systems](https://arxiv.org/pdf/2510.27119) agrees: those that read whole documents are the most accurate on complex ones, and on long documents the one that searches first uses a half to a quarter of the text.

### How the second mode works

```json
"find": {
  "fields": ["escrow_agent", "release_conditions"],
  "patterns": ["escrow", "deposit of source code"],
  "like": ["the supplier leaves its source code with a third party"],
  "sample": 60
}
```

1. **The assistant makes the guesses once.** It tries searches with its tools (full text, meaning, pattern), reads some files, corrects the searches, and writes them in the definition, where a person can read and change them.
2. **Code applies them to every file,** with no model. A file that matches is read as in the first mode. Another gets the state `not opened` in `_files`, so “no row” and “not looked at” stay apart.
3. **A sample of the unopened files is read too,** to tell how much is missed. When 60 chosen at random give no row, fewer than 5% of the unopened files have one, with 95% confidence. When some do, the assistant corrects the searches with what it found.
4. **Updates stay incremental.** The searches are fixed, so a changed file is tested alone. New searches test every file again, and send only those that newly match.

The search commands of today answer at most 100 results, or 200 lines for a pattern, which is right for an agent and too few to list every match. This mode therefore tests the patterns on the kept text of each file, and uses the index only for `like`.

## Which model

**A small model reads everything. Where the definition names a large one, it is asked where a check fails and to confirm each “yes”.** At today’s prices, a small model that reads all the files costs far less than a large one that reads a third of them.

### Price and time

For 1,000 contracts like those of the test, one request each. A contract has 52,600 characters on average, taken as **12,000 tokens in**, and its answer as **400 tokens out**. These are the makers’ list prices of 1 January 2027, with **no batch discount, no cache discount and no reasoning tokens in any figure**. Nothing was billed.

| Model | Price per million tokens, in and out | Read every file | Found pieces only (48% of the text) | Search first (32% of the files, 46% of the text) | One file |
| --- | --- | --- | --- | --- | --- |
| [Claude Haiku 5.5](https://platform.claude.com/docs/en/about-claude/pricing) | $0.10, $0.50 | **$1.40** | $0.78 | $0.61 | about 4 s |
| [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna.md) | $0.10, $0.50 | $1.40 | $0.78 | $0.61 |  |
| [Mistral 5 Nano](https://docs.mistral.ai/inference/pricing) | $0.105, $0.30 | $1.38 | $0.72 | $0.61 |  |
| [Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/pricing) | $0.30, $2.50 | $4.60 | $2.73 | $1.96 |  |
| Claude Sonnet 5.6 | $2, $10 | $28 | $15.52 | $12.20 | about 6 s |
| Claude Opus 5.6 | $4, $20 | $56 | $31.04 | **$24.40** | about 8 s |

The two figures in bold, worked out:

|  | Haiku 5.5, every file | Opus 5.6, search first |
| --- | --- | --- |
| Text read | 12 million tokens × $0.10 = $1.20 | 5.46 million tokens × $4 = $21.84 |
| Answers | 0.4 million tokens × $0.50 = $0.20 | 0.128 million tokens × $20 = $2.56 |
| **Total, list price** | **$1.40** | **$24.40** |
| Both in batches, half price | $0.70 | $12.20 |
| If each request also reasons for 1,000 tokens | $1.90 | $30.80 |

The gap is that wide because Opus costs 40 times more per token, in and out, while searching first saves only about half of the text. The prices are on [Anthropic’s price page](https://platform.claude.com/docs/en/about-claude/pricing), and Haiku’s again in [its announcement](https://www.anthropic.com/claude-haiku-5-5). The files that a search opens are longer than the average, which is why 32% of the files hold 46% of the text.

- **Reasoning comes on top.** It is billed as output. Haiku reasons unless told not to, and on Sonnet and Opus it can’t be turned off, so the real prices are higher.
- **Discounts, not in the table.** Batches cost half at Anthropic, OpenAI and Google, for answers that can wait. A cache helps little here: only the instructions repeat from file to file.
- **Time** is the median wait and speed [that OpenRouter shows](https://openrouter.ai/compare/anthropic/claude-haiku-5.5/anthropic/claude-sonnet-5.6) for the three Claude models, for an answer of 400 tokens. With eight requests at once, 1,000 files take about 8 minutes with Haiku and 17 with Opus.
- **Haiku costs five times more** for a request over 100,000 tokens, one more reason to read long files in parts.

### Precision, as published

| Test | Small | Large |
| --- | --- | --- |
| [Short texts of about 550 tokens](https://towardsdatascience.com/extraction-models-vs-cheap-llms-what-you-get-for-the-lower-price): facts found that the text states | Mistral 5 Nano 99%, Haiku 5.5 97%, GPT-6 Luna 97% | not tested |
| Facts to conclude from several places, in 50,000 tokens of text | Haiku 5.5 82%, against 98% in short texts. It still finds the facts that the text states | not tested |
| [Hard PDFs of 26 pages](https://arxiv.org/pdf/2611.33791), with rules to interpret: score of the values (F1) | Haiku 5.5 60, GPT-6 Luna 53 | Opus 5.5 93, Sonnet 5.5 87 |
| [5,000 texts, 21 models](https://arxiv.org/html/2604.25359v1): values right | Qwen3.5-35B 83%, GPT-5 Mini 78% | GPT-5.4 83%, Claude Sonnet 4.6 81% |

Small models equal large ones on short texts and plain fields. They fall far behind on long documents with rules to apply. Two choices follow: long files are read in parts of about 10,000 tokens, which the first study found as good as smaller parts and cheaper, and each definition is tried on some 20 files with both models before it runs on all.

### Small local models, measured

Three sizes of Qwen3.5 filled 8 fields (governing law, date, six yes/no questions) on a machine with 4 processor cores and no graphics card. “Right” counts a field left empty, or answered no, when the contract does not say it. An empty answer everywhere would therefore already score 67% on the short contracts and 39% on the long ones.

|  | 0.8B | 2B | 4B |
| --- | --- | --- | --- |
| 20 short contracts, read whole: right | 77% | 85% | 89% |
| Time for one | 15 s | 34 s | 63 s |
| 12 long contracts, read whole: right | 60% | 81% | not run |
| The same, only the 2 best pieces for each field | 61% | 73% | not run |
| Time for one, whole, then pieces | 37 s, 22 s | 85 s, 53 s |  |

- **Reading whole beats pieces** for the 2B model, by 8 points. The pieces were about half of the text and saved 38% of the time.
- **The 4B model misses little and claims too much.** On the short contracts it found every “yes”, but only 59% of its “yes” answers were right.
- **A quote in the text does not prove the answer.** Of the 4B model’s values whose quote was really there, 75% were right. So the large model should also confirm what the small one found in yes/no fields, and it needs only the quote and the text around it for that.
- **A local model costs nothing per token, and time.** At 63 seconds a file, 1,000 short contracts take about 17 hours on such a machine.

The sets are small (160 and 95 answers), so differences of a few points mean nothing. Claude’s answers on the same contracts follow.

### Haiku, Sonnet and Opus, measured

**Haiku alone is about as often right as Opus alone, for a twentieth of the price.** The function of step 1 filled the same 8 fields of the same 32 contracts on 1 January 2027, through the Claude CLI: 190 requests, none failed. “A + B” means that A reads the contract, and B confirms each “yes” and repairs what failed the checks.

|  | Right, short | Right, long | “Yes” answers that are right, short | The same, long | “Yes” found, short | The same, long | 1,000 short files | 1,000 long files | One file, short, then long |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Nothing answered | 67% | 39% |  |  |  |  |  |  |  |
| Haiku 5.5 | 89% | 86% | 63% | 86% | 85% | 86% | $1.54 | $4.20 | 8 s, 18 s |
| Sonnet 5.6 | 91% | 88% | 65% | 88% | 85% | 83% | $16.65 | $44.25 | 4 s, 7 s |
| Opus 5.6 | 92% | 89% | 71% | 88% | 85% | 86% | $33.77 | $92.37 | 5 s, 10 s |
| Haiku + Sonnet | 92% | 87% | 76% | 96% | 80% | 77% | $7.84 | $17.68 | 11 s, 21 s |
| Haiku + Opus | 93% | 87% | 77% | 91% | 85% | 83% | $13.02 | $27.68 | 11 s, 21 s |
| Sonnet + Opus | 93% | 87% | 77% | 88% | 85% | 80% | $28.89 | $65.16 | 7 s, 11 s |

Prices are list prices, without discounts, for the tokens really used, reasoning included. A short contract has 4,000 to 13,000 characters, a long one 28,000 to 48,000.

- **No plan is clearly the most often right.** The best and the worst differ by 6 answers of 160 on the short contracts, and by 3 of 95 on the long ones. Another run could change their order.
- **A second model removes wrong “yes” answers.** On short contracts, 63% of Haiku’s “yes” answers are right, and 76 or 77% after Sonnet or Opus has confirmed them. That costs 4 to 8 times as much as Haiku alone.
- **It also removes some right ones.** On long contracts Haiku finds 86% of the cases, 83% once Opus confirms and 77% once Sonnet does.

**Decided on 1 January 2027: Haiku reads alone by default.** A definition can name Opus as the larger model, for tables where a wrong “yes” costs more than the request. Without one, a value that fails the checks twice is left empty, with the reason.

## How it runs

1. **List the files** that the masks choose. Take their text from the existing chain, which reads PDF, Word, Excel, web pages and scans.
2. **Look up** what is kept under three fingerprints: the file’s text, the field’s definition, and `about`. Ask only for what is missing. If the definition has searches, files that match none are left out here.
3. **Ask the model** once per file, for all missing fields, with a schema. A long file is read in parts. Rows are joined, and of a single value the first one with a checked quote is taken. Parts that disagree are asked once more, with their quotes side by side.
4. **Check by code**: types, options, limits, and that the quoted words are in the file. A wrong answer is asked again once with the error. If nothing helps, it is left empty with the reason in `_files`.
5. **Ask the larger model**, if the definition names one, about what failed twice and to confirm each “yes” of a yes/no field. It gets the quote and the text around it, not the file.
6. **Write** the tables, and announce the change, so open queries and pages reload.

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

**Plain requests fill the table, an agent prepares them.** One request with a schema costs less than an agent’s loop, can be kept under a fingerprint, and gives a hostile document no tools to misuse. The assistant helps around it: it writes the definition from a sentence and a few sample files, finds and corrects its searches, runs it, and answers questions from the tables.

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

Agreed on 1 January 2027, and filed as the spec [statewalker-root#1266](https://github.com/statewalker/statewalker-root/issues/1266) with the tickets #1267 to #1274, in the order below.

Each step is a ticket. Steps 4 to 7 can go side by side.

1. **The function.** Definition format, field types, schema, checks of types and quotes, long files. Haiku, Sonnet and Opus measured on 32 of the contracts with known answers. This settles which model reads and which one helps.
2. **The fragment.** `run`, `try` and `status`, the job, every file read by the small model and doubtful answers by the large one, kept answers, Parquet tables, evidence and database file. Queries, pages and notebooks work from here on.
3. **Automatic updates.** Changes followed, permission and monthly limit, estimates, problems shown.
4. **The grid.** Columns added by prompt, a value’s words shown in the document, export, `suggest`.
5. **Search first.** `find` in a definition, the sample of unopened files, `only` by kind of file, and the assistant’s skill to write and correct searches.
6. **Agents and scripts.** Commands exposed, a skill, `ai.extract`.
7. **Other targets.** JSON lines, CSV, and the SQL data sources.
8. **Later, if wanted.** Values corrected by hand and kept over updates, one row from several files, the same supplier under two names joined.

## Risks and what was not tried

- **The models were measured once, on 32 contracts.** The trial tells large differences, not small ones, and says nothing of invoices or notes. Each definition is still tried on some files before it runs on all.
- **The searches were measured on one kind of document.** Contracts are long and say one thing in many ways. Notes, invoices or code may be easier to search. The lawyers’ marks are also debatable in places.
- **The agent that searches and reads as it goes was not tried.** Its verdict rests on published work and on the design.
- **The Parquet files were read by DuckDB 2.0.1 for Node**, not by the WebAssembly build inside the platform. Step 2 tests that one.
- **A right quote can carry a wrong value.** Code checks that the digits of a number are in its quote. It cannot tell the due date from the date of issue, which is what the description and the grid are for.
- **Results can reveal files.** A file that some readers of the results folder may not open is left out, with a warning, as builds already do.
- **Extracting from its own results** would never end, so the results folder is always left out of the masks.
- One more point is on the live page only.

## Sources

Read on 1 January 2027: parts of the source code of MikeOSS, CocoIndex, DocETL, LangExtract, Knowledge Table and deepwiki-open, and the pages of the other products linked above. In the platform: `org.statewalker.summaries`, `sql-tables`, `scripts`, `collections`, `build` and `system.agents`, at main 8e3a93b6. Related plan: [Data files as SQL tables](2026-12-31-data-files-as-sql-tables-plan.md).

For the strategies and the models: the studies and price pages linked beside each number, read on the same day. The articles are mostly preprints, and I read their figures without repeating them.
