# Fragments compared with the storybooks

> Dec 31, 2026. Kept copy of [the live page](https://claude.ai/artifact/X16r7NA8SeFHGxPCL9sm7z), taken 2027-01-01.

## In short

Most of what the storybooks explored already works in the platform, because an earlier wave of work brought it over (sharing, team, chat, notices, settings). The largest gaps were in everyday file work: deleting, naming and copying files. Next came the approvals of an agent’s actions and a few links between chat and files. These are fixed and merged (pull request 972). Four ideas are features of their own, with a ticket each to decide on.

**What was compared.** `statewalker-sandbox` holds one storybook, `peershare-ui-protos` (sharing local services). Its screens come from a larger one in `sandclaw`, `ui-protos.app`: 35 stories files, each with a design page. Both were compared. The comparison rests on the design pages and on the fragments’ code at commit de123af; the fragments were not yet run side by side with the stories.

## What was missing, and its fix

All rows but “Finish one todo” are built for [the ticket #900](https://github.com/statewalker/statewalker-platform/issues/900). Finishing one todo is part of [the work on use cases run by agents](https://github.com/statewalker/statewalker-platform/issues/911).

| Scenario in the storybook | Before | Fix |
| --- | --- | --- |
| **A name that can’t be used** (Files/File management, `rename-error`): the reason shows under the field, the dialog stays open | The dialog closes, then an error notice says `Not a name` or that the file exists; what was typed is lost | Ask again with the reason; select the name without its extension |
| **Delete** (`delete-to-trash`, `delete-permanent`, Commander `delete-confirm`): what goes, with the number of files in a folder | Raw `resource://` addresses, no count of what a folder holds | Names, places and counts in plain words |
| **Copy or move several files** (Commander `copy-dialog-clashes`, `failed-item`): one choice for all clashes; one failure does not stop the rest; a file is replaced only by a complete copy | One question per clash; stops at the first failure; the old file is removed before the copy starts, so a failed copy loses it | All three |
| **A kind of file nothing can show** (Files/Viewers `unsupported`): says so, offers Download | Opens as unreadable text in the text editor, which can also save it | A page that says so, with Download |
| **Ask about this file** (Files/Folder zone, Viewers) | The chat about a file exists, only under its editor and behind a setting | A menu item on files in the explorer |
| **Bring a file into a question** (Chats/Composer `with-context`, `outside-file`) | Only by typing `@` | Drag it from the explorer into the message |
| **Keep an answer** (Notes, `cited`; Assistant) | Copy and paste | “Save as note” under an answer |
| **Approve what an agent does** (Chats/Assistant panel, Agents/Agent tools): plain words, and “allow for this conversation” | `Allow system.files/write?` with raw JSON, always in English, asked every time | The command’s title and its values in the reader’s language; allow for the conversation |
| **Repeated notices** (Workspace/Notifications): one line with a count | A line each time | Merge them |
| **Finish one todo** (Todos) | Only “clear all” | Tick one off |
| **Connect a bucket** (Files/Storage settings `test-cors`): a rule ready to copy | A hint without the rule | The rule, on a help page, with a place for the page’s address |
| **Sharing, small texts** (PeerShare) | The warning about cookies lacks its consequence; a refused proxy key does not say what to do | Complete the two texts |

## Large features, to decide

| Storybook | Today | Why not now |
| --- | --- | --- |
| **Trash with Undo**, kept 30 days ([#902](https://github.com/statewalker/statewalker-platform/issues/902)) | Delete is final | Touches search, folder synchronization, git and access rules, which must all leave the trash alone |
| **Todos are the `- [ ]` lines of any file**, in one list ([#903](https://github.com/statewalker/statewalker-platform/issues/903)) | A separate list; ticking works inside a Markdown file | Changes what a todo is |
| **Tasks and outputs**: every agent task with the files it made, and Undo ([#904](https://github.com/statewalker/statewalker-platform/issues/904)) | A list of jobs | Needs a record of which files a turn wrote |
| **Staged storage test**: address, keys, bucket, listing, writing ([#905](https://github.com/statewalker/statewalker-platform/issues/905)) | One check that lists the bucket | Needs a write test for each kind of storage |

## Layout and appearance, for the exploration of the interface

- **Workspace/Layout:** side bars that are locked in place until unlocked, keep their width, and turn into overlays between 640 and 1023 pixels; one view at a time on a phone.
- **Workspace/Settings:** a full page with search and a list of sections, and on a phone a list that opens sub-pages. Today it is a dialog.
- **Settings, appearance section:** text size and density, kept per browser.
- **Files/Viewers:** the same header for every viewer.
- **Agents/Tasks and outputs, `collapsed`:** one closed line that says what runs and what waits for an answer.

## Covered

| Topic | Fragments |
| --- | --- |
| Sharing services: health, invitation with QR code, guests, revoking, joining, all failure pages (PeerShare, Mesh/Set up/Services) | `peershare`, `httpeers` |
| Join by invitation, link a device, team, invitations log, identity and devices | `system.access`, the shell’s sign-in pages |
| Chat: `@` file names, queued messages, stop, retry, search, list by day, first questions | `chat`, `assistant` |
| Allow, ask or block for each command; outside tools; models and their use | `assistant`, `mcp-servers`, `system.agents` |
| Answers with sources, collections, what the search has read, contents of the indexes, sites | `wiki`, `collections`, `indexer`, `sites` |
| Two file panes, viewers for PDF, Word, tables and images, note editor with a conflict answer | `system.explorer`, `pdf`, `office`, `image`, `markdown` |
| The bell and its list, settings with search and direct links, data kept in the browser | `system.workbench`, the shell |

## Not compared yet

How an answer was found (`How it was answered`), a folder’s mark for what the assistant may read, and the machine installer.
