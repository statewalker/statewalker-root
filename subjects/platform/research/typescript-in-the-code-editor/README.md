# Trial: types of packages, and TypeScript 7.1 in WebAssembly

The code behind [`../typescript-in-the-code-editor.md`](../typescript-in-the-code-editor.md). A trial,
not a design: it uses none of the platform's packages.

```sh
npm install
node --expose-gc types.mjs none              # TypeScript 6.0.3 alone
node --expose-gc types.mjs npm @valtown/sdk  # its declarations from the npm registry
node --expose-gc types.mjs esm @valtown/sdk  # the same from esm.sh
node --expose-gc types.mjs npm all           # five packages at once
node wasm-lsp.mjs                            # TypeScript 7.1's language server, one completion
```

`types.mjs` prints one line: the requests and bytes, the time to fetch, the time of the first
completion, the heap TypeScript uses, whether the expected completion was found, and the file's errors.
The packages: `preact`, `react`, `hono`, `zod`, `@valtown/sdk`. It takes the latest versions, so its
numbers move with them.
