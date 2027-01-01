# Our commands in the agent’s shell: what the prototype shows

> Dec 30, 2026. Kept copy of [the live page](https://claude.ai/artifact/6snMBd98aeaAvZMrehBgGB), taken 2027-01-01.

It was worth finishing, it is now part of the platform, and a real model uses it. On ten test tasks, Claude Sonnet with our commands in its shell sent 28 requests and 183,000 input tokens, against 48 requests and 323,000 without them, in half the time (113 against 219 seconds). All answers were right both ways. The gain is in work over many documents. A question about one short file gains nothing.

I measured twice. On 30 December the steps were scripted: I wrote them for both ways, so the numbers show what a good plan costs. On 1 January a real model chose its own steps for the same ten tasks. Each task ran once each way, so single rows can differ by chance.

## What an agent can do

This line searches, reads the Word and PDF files it finds, and keeps the lines that matter, in one step:

```
search "late fees" --limit 5 | jq -r '.results[].uri' | doc-text | grep -i penalty
```

- Every command open to agents runs by the end of its id: `system.files/move` is `files-move`. It answers JSON, and `--help` tells its arguments.
- `doc-text` writes Word, Excel, PowerPoint and PDF files as Markdown.
- The rules stay. A command runs as the member’s agent, and a blocked one is refused. One that asks the member first is refused in the shell, and the agent is told to call it as a tool.
- `node` runs a script file with no network, unless the operator allows an address. The member is asked before each run.

## Ten tasks with Claude Sonnet

It ran through the Claude CLI on a laptop, with the chat application and the same files. Input tokens are estimated as characters divided by four, without what the CLI adds to each request.

| Task | Requests without | Requests with | Tokens without | Tokens with | Seconds without | Seconds with |
| --- | --- | --- | --- | --- | --- | --- |
| Table of 12 contracts’ end dates, written to a file | 8 | 4 | 67,665 | 57,055 | 48 | 18 |
| Which of 12 contracts have a late fee above 2 % | 6 | 3 | 47,415 | 21,056 | 25 | 14 |
| A clause found by search, quoted from 5 documents | 6 | 3 | 45,788 | 15,760 | 27 | 14 |
| Total of one item in 6 workbooks | 6 | 3 | 36,497 | 15,706 | 25 | 14 |
| Contracts of the companies that open tasks name | 5 | 3 | 33,460 | 17,771 | 21 | 12 |
| What changed between two versions of a contract | 4 | 3 | 32,116 | 16,148 | 12 | 10 |
| How many files mention a name, by folder | 5 | 3 | 25,170 | 13,181 | 34 | 14 |
| Open tasks in text files (control) | 4 | 2 | 17,460 | 8,655 | 15 | 6 |
| One fact of one Word file | 2 | 2 | 8,879 | 8,649 | 6 | 5 |
| One short note, read (control) | 2 | 2 | 8,243 | 8,643 | 6 | 6 |

- **It finds the commands by itself.** In the five tasks whose steps I read, it used `doc-text` in a loop or a pipe every time. Without it, it unpacked the Word and Excel files by hand with `unzip` in all five, in four of them with Python too, and then still called our search or reading tools.
- **The saving is 43 % of the input tokens**, less than the 61 % of the scripted steps, and 54 % of what the model writes.
- **The checking program marked one answer wrong**, for late fees above 2 %, without our commands. I read that answer and it is right: it names the three companies and adds that two others are at exactly 2 %.
- **All 20 runs together** cost about $2.30 by the CLI’s own estimate.

## The same ten tasks, scripted

Input tokens are estimated as characters divided by four, summed over all requests of a task. The files were 13 Word contracts, 6 workbooks and 4 notes.

| Task | Requests without | Requests with | Tokens without | Tokens with |
| --- | --- | --- | --- | --- |
| Table of 12 contracts’ end dates, written to a file | 4 | 2 | 64,501 | 8,605 |
| Which of 12 contracts have a late fee above 2 % | 3 | 2 | 37,278 | 8,734 |
| Total of one item in 6 workbooks | 4 | 3 | 27,450 | 12,912 |
| Contracts of the companies that open tasks name | 3 | 2 | 21,784 | 8,542 |
| What changed between two versions of a contract | 3 | 2 | 18,650 | 8,518 |
| One fact of one Word file | 3 | 2 | 18,182 | 8,683 |
| How many files mention a name, by folder | 3 | 2 | 17,128 | 8,503 |
| A clause found by search, quoted from 5 documents | 2 | 2 | 8,832 | 8,629 |
| One short note, read (control) | 2 | 2 | 8,198 | 8,591 |
| Open tasks in text files (control) | 2 | 2 | 8,168 | 8,562 |

- The two tasks that read 12 contracts give most of the gain. Without them it is 43 % fewer tokens, not 61 %.
- In the tasks on one or two files, much of the gain is that the agent need not look for the reading command first. Giving agents that command as a tool from the start would gain about as much.

## Problems found

- **A safety check had stopped working.** On CellB on Node or Bun, a loaded script runs inside the server’s process, so scripts must be approved by the operator. Newer CellB versions made the check take such a server for workerd. A script then ran after the member’s yes alone. This is repaired in [pull request 159](https://github.com/statewalker/statewalker-ai/pull/159).
- **`node` never ran in our applications**, because it looked for a file above the project. This is repaired in the same pull request. It now runs on workerd, and on CellB on Node it is refused without the operator’s approval. I did not run it on Cloudflare.
- **`awk -F'|'` gives a wrong total and no error.** It is a fault of the shell library, still in its latest version. The agent is told to write `-F'[|]'` ([issue 158](https://github.com/statewalker/statewalker-ai/issues/158)).
- **A very long document is cut** at 100,000 characters. `doc-text` says so and fails, and the agent reads the sections one by one.

## Compared with Cloudflare’s Code Mode

In [Code Mode](https://developers.cloudflare.com/agents/tools/codemode/how-it-works/) the model writes a JavaScript function against the tools. It is the better idea for longer logic, and it can stop for an approval and go on by running the script again. But it needs an isolate for each run, which CellB on Node does not keep apart from the server, and Cloudflare still calls it experimental. The shell runs on every host that runs our agents. For longer logic, our own scripts ([#1153](https://github.com/statewalker/statewalker-root/issues/1153)) are the place.

## Where it stands

- The statewalker-ai part is released. A second repair, [pull request 161](https://github.com/statewalker/statewalker-ai/pull/161), covers two more places that took newer CellB on Node for workerd: network requests and Python.
- The platform’s part is merged in [pull request 869](https://github.com/statewalker/statewalker-platform/pull/869), with tests on CellB and workerd.
- The ten tasks were repeated with a real model on 1 January 2027, and nothing is left open here.
