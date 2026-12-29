# TypeScript in the code editor: what to take from Val Town and others?

Research for `statewalker/statewalker-root#1144`, 2026-12-29. Read and run:

- Val Town's [sdk](https://github.com/val-town/sdk), [codemirror-ts](https://github.com/val-town/codemirror-ts),
  [vtlsp](https://github.com/val-town/vtlsp), [codemirror-continue](https://github.com/val-town/codemirror-continue),
  [codemirror-json-schema](https://github.com/val-town/codemirror-json-schema) and
  [codemirror-codeium](https://github.com/val-town/codemirror-codeium), and its post on
  [vtlsp](https://blog.val.town/vtlsp);
- [@codemirror/lsp-client](https://github.com/codemirror/lsp-client), a
  [demo of it with VS Code's TypeScript server](https://github.com/andy0130tw/codemirror-lsp-client-demo),
  Observable's [post](https://old.observablehq.com/blog/bringing-the-typescript-language-server-to-observable),
  the [TypeScript 7.1 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/);
- statewalker-platform `main` at `a895ff7` and pull request 809 at `1916acb`.

**(run)** marks what was run here, **(inference)** this note's own reasoning; the rest was read.

## Short answer

- **The editor already has what these integrations are built around:** completions, problems, types on
  hover, go to definition; pull request 809 adds references, rename and format. It also answers each
  member only from the files they may read, which none of the libraries do. It lacks some finer
  points they have: documentation beside a completion, imports added with one, help with parameters.
- **The real gap is the types of npm packages** (statewalker-platform#394). `import ValTown from
  "@valtown/sdk"` gives no completions and no errors today. With its declarations it gives both, in
  under a second **(run)**.
- **`@valtown/sdk` needs nothing special.** It is an ordinary npm package. Its service stops on
  10 January 2027 ([val-town-on-the-platform](val-town-on-the-platform.md)), so it is a test case, not
  a dependency.
- **Do not replace the language service** by vtlsp, another server or TypeScript 7.1 now.
- **`@codemirror/lsp-client` works with TypeScript 6** on CellB in Node, CellB in a browser and workerd
  **(run)**, over a thin adapter on the service the editor already has.
- **Recommendation:** build statewalker-platform#394 with declarations from the npm registry, then
  close five small gaps in the editor.

## The editor compared

| | Platform, `main` | Platform, PR 809 | codemirror-ts | vtlsp | lsp-client |
| --- | --- | --- | --- | --- | --- |
| Where TypeScript runs | The fragment's server part, or the tab's worker | the same | The page or a worker | A container per user, Deno's server | Any LSP server |
| Completions, problems, hover, definition | yes | yes | yes | yes | yes |
| References, rename | no | yes | no | yes | yes |
| Format | no | yes | no | no | yes |
| Help with a call's parameters | no | no | no | yes | yes |
| Documentation beside a completion | no | no | yes | yes | yes |
| Import added with a completion | no | no | yes | yes | only if the server sends it with the list |
| Quick fixes | no | no | no | yes | no |
| Types of npm packages | **no** | **no** | through `@typescript/ata` | yes, Deno's cache | depends on the server |
| Same answers for agents and MCP | yes | yes | no | no | no |
| Hidden files stay hidden | yes | yes | no | by container | depends on the server |

## The five repositories

| Repository | State | Take it? |
| --- | --- | --- |
| `codemirror-ts` | Its README says Val Town builds no more features in it | No. The same design as ours. Read its completions code: it has gaps 2 and 3 below |
| `vtlsp` (`codemirror-ls`, `ls-ws-server`) | ISC. Needs a running process per user | No. Read its signature help and quick fixes |
| `codemirror-continue` | ISC, small, no dependency of its own but CodeMirror's | **Yes.** Enter continues a `/** */` comment; CodeMirror has no such command |
| `codemirror-json-schema` | MIT, a fork of a package quiet since April 2025, without its Shiki dependency | **Later**, for `.project/manifest.json`, `tsconfig.json` and `fragment.json`, once their schemas exist (#1138, #1029) |
| `codemirror-codeium` | Its README says "very experimental and unofficial" | No. It sends the text to Codeium's service |

With Val Town closing, any of them may lose its maintainers **(inference)**. `codemirror-continue` is
small enough to keep a copy of.

Suggestions by a model while typing are a separate wish. They should go through statewalker-ai like
the platform's other AI, not through Codeium's service.

**Why Val Town left the browser.** Its post gives two reasons: Deno's imports are not TypeScript's, and
fetching an npm package's dependencies file by file froze the worker. The first does not concern us.
The second does, and it decides the next section.

## Types of packages: the trial (run)

[`typescript-in-the-code-editor/`](typescript-in-the-code-editor/README.md) gives TypeScript 6.0.3, the
version the fragment uses, a package's declarations in two ways, then asks for a completion on it.

| Package | npm registry: requests, time | esm.sh: requests, time | First completion | Memory added |
| --- | --- | --- | --- | --- |
| none | 0 | 0 | 0.44 s | (50 MB alone) |
| `@valtown/sdk` | 2, 0.3 s | 54, 0.7 to 1.0 s | 0.4 to 0.5 s | 3 to 4 MB |
| `preact` | 2, 0.2 s | 6, 0.4 to 0.6 s | 0.4 to 0.6 s | 5 MB |
| `react` | 7, 1.1 s | 6, 0.7 s | 0.5 to 0.7 s | 18 MB |
| `hono` | 2, 0.1 s | 19, 0.5 s | 0.5 s | 7 to 8 MB |
| `zod` | 2, 0.4 s | 31, 0.6 s | 0.8 s | 11 to 12 MB |
| all five | 15, 0.6 s | not run | 0.7 s | 37 MB |

- Both ways gave the expected completion for every package, and a wrong assignment beside the
  `@valtown/sdk` import was reported.
- **The registry is the better source.** One package is one archive, so there is no avalanche of
  requests. TypeScript then resolves it by its own rules (`exports`, `@types/*`). With esm.sh, 12 of the
  54 requests for `@valtown/sdk` found nothing.
- cellb.dev's sandbox does this with `@typescript/ata`, file by file from jsDelivr.
- **What this does not show.** Numbers are from Node on a cloud machine, one or two runs each, at the
  packages' latest versions. Not tried: the fragment itself, workerd, a browser tab, packages with very
  large trees, private registries. A Worker has 128 MB for the libraries, the project and the packages,
  so a limit is needed.

## How to build it (statewalker-platform#394)

1. **Which packages:** those the project's files import, at the ranges of its `package.json`, else the
   latest. An `npm:` or CDN import names its package too.
2. **From where:** the project's `node_modules` when it has them, else the npm registry.
   `npmRegistrySource` of `@statewalker/webrun-modules` already fetches and unpacks a package and
   gives its files one by one. Only `package.json` and `.d.ts` files are kept.
3. **Where they live:** beside TypeScript's own libraries in the server part, as `/node_modules/…`, shared
   by all callers for registry packages. Those of the project's own `node_modules` follow the caller's
   path rules, as its other files do.
4. **Never waiting:** the editor answers at once without the types, fetches them, then checks again.
5. **Bounded:** a limit on packages, and on characters of declarations, said in the status bar when reached.
6. **A setting**, since the names of a project's packages go to the registry. On by default is a
   decision for the human; `build-modules` already sends them to esm.sh.
7. **Errors:** a package that was looked for and does not exist is then reported. Today no missing
   package is.
8. **Same versions as the build.** `build-modules` sends imports to esm.sh and `build-bundle` can take them
   from the registry. The editor and the builders should read the version from the same place, or the
   types describe other code than what runs **(inference)**.

A client library then works like any other: write the import, get completions and documentation. Server
files need Workers' types (`@cloudflare/workers-types`) by the same route. The platform's own packages
follow once they are on npm (#644).

## Small gaps to close after

In this order, each a small change to `org.statewalker.typescript`. TypeScript 6's language service has all
of them:

1. Help with a call's parameters while typing it (`getSignatureHelpItems`).
2. Documentation and full type beside the chosen completion (`getCompletionEntryDetails`, as
   `codemirror-ts` does).
3. An import added with a completion (`includeCompletionsForModuleExports`, as `codemirror-ts` does).
4. Quick fixes on a problem, and Organize Imports (`getCodeFixesAtPosition`, `organizeImports`).
5. Block comments continued by Enter (`codemirror-continue`).

Every question sends the file's whole text, on each keystroke that asks for completions. Sending only the
change, as `codemirror-ts` and LSP do, matters for large files and slow links **(inference)**. Measure
before changing it.

## An LSP client over TypeScript 6 (run)

Asked after the first version of this note: can `@codemirror/lsp-client` work with a TypeScript 6
language server on CellB (Node and browser) and workerd? **Yes.** The
[trial](typescript-in-the-code-editor/lsp-client/README.md) runs a real editor in Chromium against a
Durable Object on each host, from the same `worker.js`. Errors, completions, hover and definition work
on all three.

TypeScript 6 has no LSP server: `tsserver` speaks its own protocol. The wrappers:

| Server | TypeScript | Without a child process? |
| --- | --- | --- |
| `typescript-language-server` 6.1.0 | the project's | No, it starts `tsserver`: Node only **(inference)** |
| `@vtsls/language-server` 0.3.0 | pinned to 5.9.3 | A browser build exists only as a development release of a fork |
| `@volar/language-server` 2.4.36 with `volar-service-typescript` 0.0.72 | any below 7 | **Yes** |
| An adapter of our own over TypeScript's `LanguageService` | 6.0.3 | **Yes**, about 40 lines for the four features |

The last two were run on two small files, with TypeScript 6.0.3. One run each; a second set gave first
errors in 0.59 to 0.78 s with Volar and 0.29 to 0.44 s with the adapter, and the rest alike:

| | Volar | Adapter |
| --- | --- | --- |
| Worker, minified and compressed, TypeScript's libraries included | 1.66 MB | 1.53 MB |
| First errors: CellB on Node, workerd, CellB in a browser | 0.77, 0.94, 0.68 s | 0.51, 0.48, 0.68 s |
| Completion, `lsp-client`'s own delay included | 0.10 to 0.12 s | 0.10 to 0.12 s |
| Errors after an edit, `lsp-client`'s own delay included | 0.8 s | 0.5 s |
| Peak memory of the workerd process | 219 MB | 206 MB |
| Features announced | nearly all, quick fixes and inlay hints included | the four |

What to know before using it:

- **TypeScript must not think it is on Node** while it loads, as in the fragment (`src/not-node.ts`).
- **The transport is anything with `send` and `subscribe`.** A WebSocket and a worker's `postMessage` were
  used; the platform's commands would do too **(inference)**.
- **Open files live in the server's memory.** An evicted object forgets them, and the client does not
  reconnect by itself; `connect()` again sends the open files again.
- **`lsp-client` has no quick fixes and does not ask for a completion's documentation**
  (`completionItem/resolve`), which Volar gives only on that request.
- **Volar, as run here, makes one TypeScript program per connection**, and reads files with no idea of who
  asks. The fragment also keeps a service per caller and project (the last eight), but gives each only
  the files that caller may read. An adapter must pick the service by caller, never by project alone.
- **Not tried:** a large project, several people at once, Cloudflare itself, eviction.

**Recommendation:** if the editor moves to `lsp-client`, put a thin adapter over the fragment's own
service, and do not add Volar. Access rules, package types and the commands for agents stay as they are; the
editor gains parameter help, a rename dialog, a references panel and changes sent as edits, and the same
client can serve other languages and, later, TypeScript 7. Quick fixes stay ours to write.

## TypeScript 7 (run)

The fragment's README says the 7.x line "has no language service to import". With 7.1, out this month,
that is only partly true. Its JavaScript API (`typescript/sync`) has a small `LanguageService`:
completions, references, edits that add imports, but no hover, definition, parameter help or quick
fixes. An experimental WebAssembly build, `@typescript/typescript-wasip1-wasm`, holds the whole
language server. It ran here under Node: started in 0.1 s, answered a first completion in 0.7 to 0.9 s
and the next in 6 ms. It announces everything in the lists above.

It is not usable for the platform yet:

| | TypeScript 6.0.3 | TypeScript 7.1 WebAssembly |
| --- | --- | --- |
| Compressed size | 1.7 MB, before minifying | 13.6 MB |
| Cloudflare's limit for a Worker | fits (10 MB on the paid plan) | does not fit |
| Memory of the process, small file | not measured | about 800 MB, compiled code included |
| Status | the last JavaScript line | experimental |

Look again when it leaves experimental. The way there is the language server protocol, so
`@codemirror/lsp-client` (MIT, by CodeMirror's author, active) would then be the client to use, and not
vtlsp's. Quick fixes, and imports the server gives only for the chosen completion, would have to be
added to it: version 6.3.2 has neither. The fragment's commands would stay as they are for agents and MCP.

## Order

| Step | Gives | Size |
| --- | --- | --- |
| 1. Merge statewalker-platform#809 | References, rename, format | in review |
| 2. statewalker-platform#394 | Types of any npm package, client libraries included | the main work |
| 3. The five small gaps | What people expect from VS Code | small, one by one |
| 4. JSON Schema in the JSON editor | Help in manifests and settings | after #1138 |
| 5. TypeScript 7 in WebAssembly | One TypeScript for editor and build, faster | when stable and smaller |
