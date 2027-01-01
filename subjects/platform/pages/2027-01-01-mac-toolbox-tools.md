# Mac Toolbox: which tools to add to the platform

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/KbAY8J5CeH8AMLRftEg1dc), taken 2027-01-01.

Build the tools that need no AI first: **PDF documents, then pictures, then other documents**. Recordings to text, searchable scans and translation follow. People demonstrably pay for these sets, they work on files the platform already stores, searches and gives to agents, and the libraries tried for them run on our hosts. Leave out the Mac utilities, the video downloader and, as products of their own, the small developer tools.

Two rules were set on 1 January 2027:

- **No GPL-like packages** (GPL, LGPL, AGPL), not even as an optional install. This rules out FFmpeg, libheif for HEIC photos, 7-Zip and LibreOffice.
- **Tools without AI first**, for PDFs, pictures and documents.

The revenue figures show that people pay, not what we would earn. Most belong to leaders with years of distribution.

## Toolbox itself

[Toolbox](https://mactoolbox.app/) is 102 small tools in one native Mac app, sold once for $19 to $39. One person makes it. Since version 2.0 it has an MCP server, so that Claude, Cursor or Codex can run [36 of the tools](https://mactoolbox.app/mcp).

| Measure | Value |
| --- | --- |
| Launched | 20 October 2026 |
| Revenue since launch | $40,630 |
| Revenue, last 30 days | $20,907, up 46% on the month before |
| Customers | “950+” paying, according to the maker |
| Profit margin | 58% |
| For sale at | $150,000 |
| Where buyers come from | The maker’s X account, then Google search |

Source: [TrustMRR](https://trustmrr.com/startup/toolbox), read on 1 January 2027. It reads revenue from the payment provider; customers, channels and the sale offer are the maker’s own words. Nobody publishes which of the 102 tools sell the app.

Two comparisons matter more than the total:

- **The bundle sells, single gadgets fade.** The same maker’s OmniNotch, 20 tools in the Mac’s notch, made [$3,200 in its first 30 days](https://indiemakerlist.com/leaderboard/mac-apps/) and now makes [$603 a month](https://trustmrr.com/startup/omninotch). Small single-purpose PDF converters on TrustMRR show [$2](https://trustmrr.com/startup/purepdf) to [$97](https://trustmrr.com/startup/pdfs-build) a month.
- **Toolbox stops at the Mac.** It says itself that ChatGPT cannot use it, because ChatGPT connects only to online MCP servers. Our commands are reachable online, on the customer’s own server, by a whole team.

## What people pay for

| Need | Who earns from it | Strength of the evidence |
| --- | --- | --- |
| PDF and scans | CamScanner: [77% of its maker’s 1.44 billion yuan in 2024](https://thebambooworks.com/intsig-scans-global-financial-markets-for-cash-with-hong-kong-ipo/), about $150M. Two PDF readers are in the [top 10 grossing Mac productivity apps](https://app.appfigures.com/top-apps/mac-app-store/united-states/productivity?profile=product.281119837992). iLovePDF: [284M visits a month](https://www.semrush.com/website/ilovepdf.com/overview/) | Strong |
| Signing | Docusign: [$3.2 billion a year, 1.8M customers](https://www.docusign.com/company/news-center/docusign-announces-fourth-quarter-and-fiscal-year-2026-financial-results-announces-20-billion-increase-to-share-repurchase-program) | Strong, but for legal proof and workflow, not for a picture of a signature |
| Redaction | Redactable: [$49 a month for 50 documents](https://redactable.com/pricing) | A high price; its sales are not known |
| Speech to text | Otter: [about $100M a year](https://sacra.com/c/otter/). Wispr Flow: [$100M](https://www.arr.club/wispr). Descript: [about $55M](https://sacra.com/c/descript/). MacWhisper: [about $2.6M in all](https://profitable.app/gumroad) by one developer | Strong, several independent sellers |
| Text to speech | ElevenLabs: [$500M a year](https://futurumgroup.com/?p=89522) | Strong, but for the voices, which we would only resell |
| Translation | DeepL: [$200M a year, 200,000 business customers](https://www.saasrise.com/arr/deepl) | Strong |
| Background removal | Photoroom: [about $94M in 2024](https://sacra.com/c/photoroom). remove.bg: [69M visits a month](https://www.semrush.com/website/remove.bg/overview/) | Strong, mostly online sellers of goods |
| Video editing and captions | VEED: [$50M a year; Submagic: $8M](https://www.arr.club/compare/submagic-vs-veed). CapCut is the [third grossing Mac app](https://app.appfigures.com/top-apps/mac-app-store/united-states/top-overall?profile=product.281741872265) | Strong, for editors rather than converters |
| QR codes | Egoditor: [€30M a year, 300,000 payers, 2021](https://omr.com/de/daily/egoditor-exit-qr-code-generator/) | Strong, for codes that can be changed and counted; plain ones are free |
| Screen recording | Screen Studio: [about $30,000 a month](https://macapps.report/market) | Good, for a polished native app |
| Cleaning a Mac | CleanMyMac: [first grossing Mac utility](https://app.appfigures.com/top-apps/mac-app-store/united-states/utilities) | Strong, but impossible for us |
| Image conversion | CloudConvert: [34M visits a month; iLoveIMG: 37M](https://www.semrush.com/website/tinywow.com/competitors/) | Much use, little known revenue |
| JSON, Base64, hashes, UUIDs | No seller of these alone found | Weak; free everywhere |

The Otter, Descript and Photoroom figures are Sacra’s estimates. MacWhisper’s is a sales count times a list price, and many of those copies were free. Wispr Flow, DeepL, VEED and Submagic come from sites that collect announced figures. Docusign’s are its own accounts.

Within PDF, one provider shows what is used most. Smallpdf reports [compress 34%, sign 19%, PDF to Word 16%, other conversions 12%](https://smallpdf.com/pdf-statistics) of its use. The same page gives conversions as 28% elsewhere, so take the order, not the numbers.

## The set to build

| Order | Fragment | Commands | What exists already | Size |
| --- | --- | --- | --- | --- |
| 1 | `org.statewalker.pdf-tools` | Merge, split, reorder, rotate; compress; pictures to PDF and back; password; redact for good; fill a form, place a signature | The viewer and text reading (`pdf`) | Medium |
| 2 | Commands in `org.statewalker.image` | Compress, resize, crop, rotate, convert (PNG, JPEG, WebP, AVIF), remove location and camera data, blur an area, watermark | The viewer and thumbnails | Small |
| 3 | Documents | Markdown to PDF, and other conversions that keep the layout without LibreOffice | Editors and readers of Word, PowerPoint and Markdown | Medium |
| 4 | `org.statewalker.transcripts` | Transcribe audio or video with times; save as Markdown or subtitles. The recording then becomes a document for search, wikis and reports | Jobs, search, collections, reports | Medium |
| 5 | `org.statewalker.pdf-tools` | Make a scan searchable | Text recognition (`ocr`) | Small |
| 6 | `org.statewalker.translate` | Translate a Word, PowerPoint, Markdown or subtitle file into a copy that keeps its layout | Agents already edit Word and PowerPoint files in place | Small |
| Later | `org.statewalker.media` | Cut, mute, take the sound out | Nothing | Medium; compressing video only in the page |

Why this order:

1. **PDF first.** It has the widest paid use, and every other document fragment gains from it. Redaction is what companies pay most for, and it fits a server the customer runs.
2. **Pictures and documents next.** They are much used, need no model and cost nothing to run.
3. **Recordings to text** bring a new kind of source into the assistant, the wikis and the reports. They need a speech model.
4. **Translation last.** The demand is proven and our part is small, since the owner’s model does the translating.

Each tool is an ordinary command. People find it in a file’s menu, agents and MCP clients call it, it runs on many files as a job, and it always writes a new file. That is also Toolbox’s rule: originals never change.

## Do the libraries run everywhere?

Yes for the twelve jobs tried. The same code passed in Node 22, Bun and workerd, and in CellB on Node, on Bun and in Chromium. Times are from workerd on a cloud machine.

| Job | Library and licence | Download, compressed | Time |
| --- | --- | --- | --- |
| Merge two PDFs of 50 pages, rotate | @cantoo/pdf-lib, MIT | 0.26 MB | 0.06 s |
| Password on a PDF | the same |  | 0.3 s |
| PDF page to picture, 150 dpi | PDFium, already in the platform | 2.2 MB | 0.04 s |
| 12-megapixel JPEG to a smaller JPEG and WebP | jSquash, Apache-2.0 | 0.26 MB | 1.4 s |
| Decode a 12-megapixel HEIC photo | libheif, LGPL-3.0 | 0.5 MB | 0.5 s |
| Cut and mute a video without re-encoding | Mediabunny, MPL-2.0 | 0.2 MB | 0.02 s |
| Cut a WAV recording | the same |  | 0.03 s |
| Compress 2 s of 720p video | ffmpeg.wasm, GPL-2.0 or later | 12 MB | 1.6 s |
| Typeset a 26-page PDF from text | Typst, Apache-2.0 | 11 MB | 0.3 s |
| Write and read a QR code | uqr, MIT; zxing-wasm, MIT | 0.4 MB | 0.03 s |
| ZIP with a password | zip.js, BSD-3-Clause | small | 0.02 s |
| Open a 7z archive | 7-Zip, LGPL with the unRAR restriction | 0.7 MB | 0.02 s |

Speech was tried apart, with Whisper base (77 MB, through Transformers.js, Apache-2.0). 11 seconds of speech took 1.2 s in Node, 1.1 s in Bun and 4.4 s in Chromium, and the text was right. It was not tried inside a Worker. There, the better way is Cloudflare’s Workers AI, [$0.0005 a minute](https://developers.cloudflare.com/workers-ai/platform/pricing/), or an outside speech service.

What limits each environment:

- **Cloudflare was not tried.** A Durable Object has 128 MB of memory there. The picture job took 233 MB of WebAssembly memory as written, the HEIC one 102 MB and ffmpeg 100 MB. Large pictures and video have to run in the page there, or in Cloudflare’s own services. Its [video service](https://developers.cloudflare.com/stream/transform-videos/bindings/index.md) is in open beta.
- **workerd run by yourself** keeps others waiting while a long job computes, as text recognition does today.
- **Node and Bun** can compress video much faster with Mediabunny’s server package: 10 s of 720p in 2.1 s. It installs 357 MB of native code.
- **Large engines.** ffmpeg (35 MB) and Typst (28 MB) pass the 25 MB limit of a shipped file, so they must be cut in parts.
- **Small repairs.** HEIC, 7z, ffmpeg and Typst needed changes to how they load before workerd accepted them.
- **Licences.** ffmpeg.wasm is GPL; the HEIC and 7z libraries are LGPL. None of them is used. A video can still be compressed in the page, with the browser’s own codecs.

PDF compression, redaction, a filled form with a signature and an invisible text layer were tried afterwards, and pass in Node and workerd. Background removal was not tried.

## All 102 tools

| Group | Already there, at least in part | In the proposed set, or later | Leave out |
| --- | --- | --- | --- |
| Video (15) |  | Trim, Mute, Media Info, Merge, Compress, Convert, Resize, Crop, Speed, Frames, GIF, Burn In Subtitles, Replace Audio | Download Video (sites’ terms, and it needs yt-dlp), Record Screen |
| Audio (5) |  | Extract, Trim, Convert, Clean Up | Record Audio, until transcripts need it |
| Pictures (13) |  | Compress, Convert, Resize, Rotate, Remove Metadata, Redact, Blur Faces, Remove Background, Watermark | Screenshot, Beautify, Annotate, Color Picker |
| Documents (23) | PDF to Word and Convert Documents, by text and not by layout | Merge, Split, Organize, Delete, Extract, Crop, Compress, Add and Remove Password, PDF to Images, Images to PDF, Searchable, Redact, Fill, Sign, Markdown to PDF, Scan (from photos) | Word, PowerPoint, Excel and Web Page to PDF: a faithful result needs LibreOffice or a browser |
| Text and speech (9) | Extract Text, Summarize, Ask a Document | Transcribe, Translate | Text to Speech, Capture Text, Word Counter, Case Converter |
| Files (5) |  | Zip and Unzip, Find Duplicates, Batch Rename, QR Code: small commands, when a use case asks | Organize Downloads (needs macOS) |
| Mac (18) |  |  | 15 need macOS itself; Network Speed Test, Dead Pixel Test and Storage Explorer could run elsewhere but add little |
| Developer (14) | Diff Checker; agents already have a shell for most others |  | The rest: free everywhere |

## What would show that the order is right

No source says which tools people would pay us for. Before building beyond the PDF set, the showcase can measure it: one public page per tool, free for small files, with the number of uses and of requests for the paid offer. Toolbox finds buyers through such pages in Google search too.
