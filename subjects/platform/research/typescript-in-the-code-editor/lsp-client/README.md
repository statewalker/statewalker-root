# Trial: CodeMirror's LSP client with TypeScript 6 in a Durable Object

The code behind "An LSP client over TypeScript 6" in
[`../../typescript-in-the-code-editor.md`](../../typescript-in-the-code-editor.md). A trial, not a
design: it uses none of the platform's packages, and its project is two small files.

```sh
npm install
sh build.sh
node src/run.mjs node thin       # hosts: node, workerd, browser; servers: thin, volar
```

It needs Playwright and its Chromium where Node finds them (`NODE_PATH=$(npm root -g)` when
Playwright is installed globally).

- `src/thin.js`: a small LSP adapter over TypeScript's `LanguageService`. `src/volar.js`: Volar's
  language server with its TypeScript plugins, in memory.
- `src/worker-*.js`: the Durable Object that gives each WebSocket its server. The same `worker.js` runs
  on every host.
- `src/page.js`: a CodeMirror editor with `languageServerExtensions()`; it opens a file, reads the
  errors, completes, hovers, goes to a definition, edits, and prints the times.
- `src/run.mjs`: starts the host, and the page in Chromium. On CellB in a browser the messages pass over a
  worker's `postMessage`, so the client needs no WebSocket of its own.
