# Editors for Word documents and presentations

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/HWmp6RDtfGCtvB9GC5WQHm), taken 2027-01-01.

**Word: keep today’s editor (Extend) as the default and try the free part of DOCX Editor beside it.** It takes over all our commands, is about eight times faster to type in on a 326-page file, and edits more: headers and footers, footnotes, page setup, find and replace. It can’t replace ours outright, because tracked changes and comments are paid, and its free part hides deleted text and comments.

**Presentations: add an editor, since today we only show them.** Two free ones work. PPTX Editor is faster and easier to drive from our own buttons, but shows a chart as an empty box. pptx-react-viewer draws charts, and is slower with a heavier screen. I would try PPTX Editor first and keep today’s viewer for reading.

**For review of Word documents, the free choice is Docxodus.** It was the only editor tested that did all our commands and also recorded and accepted tracked changes, but it takes 8 seconds to open the 326-page file.

I ran each engine alone in Chromium, outside the platform. Saved files were checked part by part, and a few were opened in LibreOffice; none was opened in Microsoft Word.

## Licenses

DOCX Editor and PPTX Editor come from one company, EigenPal, and only their basic editors are free. Three other editors are free in full.

| Engine | For | Free part | Paid part, not usable here |
| --- | --- | --- | --- |
| [Extend react-docx](https://www.npmjs.com/package/@extend-ai/react-docx) 0.16.1 and react-pptx 0.6.5 (today) | Word, PowerPoint | All of it, MIT | None |
| [DOCX Editor](https://www.docx-editor.dev/) 2.47.0 | Word | Editor, React and Vue parts, Markdown export: Apache 2.0 | Tracked changes, comments, working together, printing, PDF export, chart drawing, spell check, document API |
| [PPTX Editor](https://www.pptx-editor.dev/) 0.10.0 | PowerPoint | Editor, React and Vue parts: Apache 2.0 | Charts, comments, working together, PDF export, glow and 3-D effects, document API |
| [Docxodus](https://github.com/JSv4/Docxodus) 17.4.0 | Word | All of it, MIT | None |
| [open-docx-editor](https://github.com/janderson12345/open-docx-editor) 0.9.4 | Word | All of it, MIT | None |
| [pptx-react-viewer](https://www.npmjs.com/package/pptx-react-viewer) 5.30.0 | PowerPoint | All of it, Apache 2.0 | None |

- **The paid code sits in the same repository.** Its license forbids any production use, also inside a company, and passing it on. An `npm install` of `@docx-editor.dev/pro`, `editor-api`, `docx-to-pdf` or `telemetry` (or the `@pptx-editor.dev` ones) would bring it in.
- One more point is on the live page only.
- **No GPL in any of them.** Two details: pptx-react-viewer brings `mtx-decompressor` under MPL 2.0, which asks only for changes to its own files to be published. One font of DOCX Editor’s font package (TeX Gyre Adventor) has a TeX license and can be left out.

Most of DOCX Editor’s [examples](https://github.com/eigenpal/docx-editor/tree/main/examples/) use the paid packages. Three run on the free part alone: unsupported-content-trial (own drawing for content the editor doesn’t know), `anchor-navigation` (go to a paragraph and highlight it) and `document-refresh` (replace the open document and keep the place, with Undo). `docx-to-markdown` converts with free code, but its demo page also loads the paid package.

## What each Word editor can do

DOCX Editor’s free part adds the most for editing. The two MIT editors also cover review.

|  | Extend (today) | DOCX Editor, free part | Docxodus | open-docx-editor |
| --- | --- | --- | --- | --- |
| Text, lists, styles, links, pictures, tables | Yes | Yes | Yes | Yes |
| Merge and split table cells | No | Yes | Yes | Yes |
| Headers and footers | Shown | Edited in the page | Edited in the page | Edited in the page |
| Footnotes | Shown | Added and edited | Added and edited | Edited |
| Page setup | No | Yes | Yes | Yes |
| Find and replace | No | Yes | Yes | Yes |
| Tracked changes | Shown | Insertions in red, deletions hidden; answering is paid | Recorded, accepted, rejected | Recorded, accepted, rejected |
| Comments | Shown | Hidden, kept in the file; the rest is paid | Added, answered | Added, answered, resolved |
| Compare two documents | No | No | Yes | Not checked |
| PDF export | No | Paid | Not checked | Yes |
| Languages of its screen | Ours | 15 | Not checked | Not checked |

For the three alternatives this table joins my tests with their documentation. I tested typing, saving and the commands listed below; the open-docx-editor column is mostly its documentation.

Weak points seen in the trial:

- **DOCX Editor:** mainly one author, with a release almost every day, so updates will need regular work.
- **Docxodus:** it runs .NET in the browser, which makes it heavy. It drew our sample offer’s table without the colored rows.
- **open-docx-editor:** first published in November 2026 by one person. It is the lightest and the richest on paper, but too young to depend on today.
- **Extend:** typing does nothing in a paragraph that mixes tracked changes, a comment, a field, a formula and a note. Each of these alone is fine, and the other three editors typed in the mixed paragraph.

## Our commands

All our commands can stay, with the same names, buttons and keys. I ran each one except those for table rows and columns.

| Our commands | DOCX Editor | Docxodus |
| --- | --- | --- |
| Bold, italic, underline, strike | Same | Same |
| Four alignments, bullets, numbers | Same | Same |
| Undo, redo | Same | Same |
| Paragraph style, link, picture, table | Same; checked in the saved file | Same; checked in the saved file |
| Add and delete table rows and columns | In its API, not run | In its API, not run |
| Save, drafts, conflict questions | Ours; it only returns the file | Ours; it only returns the file |
| Agents: read, edit and create a document | Not affected | Not affected |

The agents’ commands don’t use the editor in the page: they change the file directly, so they work the same whichever editor is open. What changes is the small layer that connects our buttons to the engine. Our own merge on save (about 1,400 lines) may no longer be needed with another engine, since the alternatives kept the whole file by themselves.

open-docx-editor is made to be shown with its whole screen. Its commands are exported without types, and I didn’t test them one by one.

## What a save keeps

None of the four lost anything in the test files. They held tracked changes, a comment, a bookmark, a form control, a field, a formula, a picture, a footnote, a header, a footer and a table with merged cells.

| Engine | Parts of the file left untouched after one edit |
| --- | --- |
| Extend with our merge (today) | 21 of 22 |
| open-docx-editor | 21 of 22 |
| Docxodus | 14 of 22 |
| DOCX Editor | 3 of 22 |

Extend was measured on an edit of a plain paragraph, the others on the mixed one, where Extend can’t type. DOCX Editor writes most parts again, with the same content. Ours and open-docx-editor change only the text part, which is the safest for a file that comes from elsewhere.

One thing to fix before we offer “Accept change” with today’s engine: Extend accepts a simple insertion, but our merge then puts the tracked insertion back into the saved file. No button offers this yet, so nobody meets it today.

## Presentations

Both free editors kept everything in the test file after an edit: chart, table, picture, group, notes, transition and animation. The choice is between speed and charts. I tested opening, typing, saving and the drawing of charts; the rest of this table comes from their documentation and code.

|  | Extend (today) | PPTX Editor, free part | pptx-react-viewer |
| --- | --- | --- | --- |
| Edit text, shapes, tables, pictures | No | Yes | Yes |
| Add, copy, move, delete slides | No | Yes | Yes |
| Speaker notes | Not shown in the page | Edited | Edited |
| Transitions and animations | No | Edited | Edited |
| Charts | Drawn | Empty box, kept in the file; drawing is paid | Drawn, 23 kinds |
| Comments, working together, PDF export | No | Paid | Yes |
| Driven by our own buttons | No editing | Yes, over 90 commands | Partly; it comes with its own ribbon |
| Age | Version 0.6 | Version 0.10, since November 2026 | Version 5.30, since March 2026 |

- **New commands it would bring:** new slide, duplicate, move and delete slide, text box, shape, line, picture, order, align, group, notes, transition, animation. Bold, lists, alignment, link, undo and redo keep the names we use for Word.
- **A warning from pptx-react-viewer itself:** saving an edited slide “can alter minor markup”. I saw no loss in the test file.

![PPTX Editor with a slide: title, an empty dashed box where the chart is, a table, shapes, and the speaker notes below](2027-01-01-office-editors/pptx-editor.webp)

PPTX Editor, free part: the chart is an empty box.

![pptx-react-viewer with the same slide: the chart is drawn as three bars, under a ribbon like PowerPoint's](2027-01-01-office-editors/pptx-react-viewer.webp)

pptx-react-viewer: the same slide with its chart, under its own ribbon.

## Speed and resources

Today’s editor is fine up to some 30 pages and slows down on very long files.

![On 326 pages, DOCX Editor answers a key in 28 ms, today’s editor in 219 ms. Opening: Extend 2,077 ms, DOCX Editor 935, Docxodus 8,293, open-docx-editor 6,495](2027-01-01-office-editors/long-word-file.webp)

Own measures, 1 January 2027: a file of 300 chapters, Chromium, 4 cores, median of 3 runs. Extend runs with our merge. The key time of open-docx-editor is one run, 25 seconds after opening.

In the first seconds after opening this file, open-docx-editor needs almost 4 seconds per key, because it still lays out pages in the background. Docxodus does part of its work when the cursor leaves a paragraph, which its key time doesn’t include.

On usual files all of them feel immediate, except that Docxodus takes 1.4 to 2.4 seconds to open.

| File and engine | Opens, ms | One key, ms | Saves, ms | Memory added, MB | Download, MB |
| --- | --- | --- | --- | --- | --- |
| **Word, 1 page** |  |  |  |  |  |
| Extend (today) | 623 | 13 | 303 | 68 | 15.1 |
| DOCX Editor | 598 | 16 | 104 | 76 | 5.1 |
| Docxodus | 1,404 | 3 | 49 | 204 | 8.7 |
| open-docx-editor | 262 | 4 | 44 | 40 | 0.5 without fonts |
| **Word, 33 pages** |  |  |  |  |  |
| Extend (today) | 864 | 38 | 499 | 71 | 14.3 |
| DOCX Editor | 660 | 18 | 135 | 89 | 5.1 |
| Docxodus | 2,388 | 7 | 59 | 230 | 8.7 |
| open-docx-editor | 483 | 10 | 44 | 54 | 0.5 without fonts |
| **PowerPoint, 3 slides** |  |  |  |  |  |
| Extend (today) | 277 | View only | View only | 39 | 6.2 |
| PPTX Editor | 182 | 20 | 21 | 48 | 3.0 |
| pptx-react-viewer | 310 | 43 | 85 | 33 | 3.3 |
| **PowerPoint, 200 slides** |  |  |  |  |  |
| Extend (today) | 867 | View only | View only | 82 | 6.2 |
| PPTX Editor | 469 | 26 | 143 | 101 | 3.0 |
| pptx-react-viewer | 640 | 44 | 172 | 63 | 3.3 |

The download is counted once, compressed; the browser keeps it afterwards. open-docx-editor takes its fonts from a public server by default, and they can be served from ours.

## Other tools looked at

| Tool | Why it is out |
| --- | --- |
| [SuperDoc](https://github.com/superdoc-dev/superdoc) | AGPL 3.0, or a paid license |
| ONLYOFFICE Docs | AGPL 3.0, needs its own server ([comparison](https://revise.io/blog/best-docx-editor-sdks)) |
| [docx4j-editor](https://github.com/plutext/docx4j-editor) | GPL 3.0 or a paid license |
| Syncfusion, Apryse, Nutrient, TX Text Control, Revise | Paid ([comparison](https://revise.io/blog/best-docx-editor-sdks)) |
| Tiptap | The core is MIT, but its Word import, pages and tracked changes are paid ([comparison](https://revise.io/blog/best-docx-editor-sdks)) |
| Collabora Online | Needs a server that runs LibreOffice; its ready-made builds are under their own license ([list](https://presenton.ai/blogs/open-source-powerpoint-alternatives)) |
| [Casual Docs](https://github.com/CasualOffice/docs) | Apache 2.0 and MIT, a fork of the old free DOCX Editor with tracked changes and comments. It is a whole application with a server, not a part to embed |
| [OpenDoc](https://github.com/CasualOffice/opendoc) | Apache 2.0, a Rust engine with tracked changes. Not on npm yet, and a page can’t hand it a document |
| [Casual Slides](https://github.com/CasualOffice/slides) | Apache 2.0, first release (0.1), an application rather than a part |

## Proposed steps

1. **Presentations first.** Put PPTX Editor’s free part behind an “Edit” button, as a fragment of its own, and keep today’s viewer for reading. Files with charts get a note that charts are kept but not drawn while editing. If that is not good enough, swap in pptx-react-viewer.
2. **Word, as a second editor.** Offer DOCX Editor in “Open with”, connected to our existing buttons. When a document holds tracked changes or comments, open it in today’s editor.
3. **Fix today’s Word editor in two places:** typing in a mixed paragraph, and our merge undoing an accepted change. Then “Accept”, “Reject” and comments can be offered with Extend itself, within its limits (simple changes, one paragraph).
4. **Guard the license.** A check in the build refuses EigenPal’s paid packages and any GPL package, and versions are fixed exactly.
5. **Look again in three months** at open-docx-editor. If it is still active, it could replace both Word editors.
