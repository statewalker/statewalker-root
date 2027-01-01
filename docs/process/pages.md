# Pages: plans, comparisons and prototypes shown to the human

A session often shows its work as a live page on claude.ai: a Claude Doc (a plan, a comparison, a
review) or an HTML artifact (a clickable design). Only its account can open it, and nothing else
keeps it. So **every such page is also kept here**, by the session that made it, before the session
ends. The human asked for this on 2027-01-01.

## Where and in what form

`subjects/<s>/pages/`, in the subject the page is about (`docs/pages/` for the process or several
subjects):

| Live page | Kept as |
|---|---|
| Claude Doc | `YYYY-MM-DD-<slug>.md`, its Markdown export. Its pictures and diagrams go in the folder `YYYY-MM-DD-<slug>/` |
| HTML artifact | `YYYY-MM-DD-<slug>/index.html`, as published, with the files it loads |

1. **The date** is the day the page was made; it stays when the page is updated.
2. **Under the title** of a Markdown copy, one line: the date, the link to the live page, the day of
   the copy. An HTML copy stays unchanged.
3. **Pictures:** the Markdown export drops them. Take them from the Word export (a zip,
   `word/media/`), as WebP at most 1600 pixels wide, about 100 KB each. Give each the text it has
   on the page.
4. **Links** to another page kept here point at its copy.
5. **The index:** one line in `pages/README.md` with the live link, what the page is and its ticket.
   `node tools/check-docs.mjs` fails when a page is missing from it. The first page of a subject
   also creates this index and a line under "Other knowledge" in the subject's README.
6. **Commit and push it** in a pull request here, as any other knowledge (`sessions.md`).

When the live page changes in substance, take the copy again in the same place; git keeps the
earlier one.

## This repository is public

Read the page before copying it. Leave out secrets, names and addresses of servers, people's
private details, security problems that are not fixed yet, and legal or commercial remarks that
were meant for the human. Put one neutral line in their place ("one more point is on the live page
only"), and tell the human what was left out.

## What a page is not

A page is a snapshot. A decision it led to is an ADR, a cited answer to a ticket's question is a
research note, and the work it proposes is tickets. Link them; do not repeat them.
