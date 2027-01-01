# Our commands in the agent’s shell: what the prototype shows

> Dec 30, 2026. Kept copy of [the live page](https://claude.ai/artifact/6snMBd98aeaAvZMrehBgGB), taken 2027-01-01.

It was worth finishing, and it is now part of the platform. On ten test tasks, an agent with our commands in its shell sent 21 requests and 90,000 input tokens, against 29 requests and 230,000 without them. The gain is in work over many documents. A question about one text file gains nothing and costs about 200 tokens more per request.

The model was scripted: I wrote the steps for both ways, and the chat application ran them. So the numbers show what a good plan costs, not whether a real model finds it. No model was signed in where I worked.

## What an agent can do

This line searches, reads the Word and PDF files it finds, and keeps the lines that matter, in one step:

```
search "late fees" --limit 5 | jq -r '.results[].uri' | doc-text | grep -i penalty
```

- Every command open to agents runs by the end of its id: `system.files/move` is `files-move`. It answers JSON, and `--help` tells its arguments.
- `doc-text` writes Word, Excel, PowerPoint and PDF files as Markdown.
- The rules stay. A command runs as the member’s agent, and a blocked one is refused. One that asks the member first is refused in the shell, and the agent is told to call it as a tool.
- `node` runs a script file with no network, unless the operator allows an address. The member is asked before each run.

## Ten tasks, measured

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
- Open: the ten tasks with a real model, to see whether it writes such lines by itself. That needs a signed-in model.
