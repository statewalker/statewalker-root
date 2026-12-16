# Typed views of a resource: what the prototype showed

Answer to the Wayfinder prototype
[statewalker-root#705](https://github.com/statewalker/statewalker-root/issues/705) (map
[#699](https://github.com/statewalker/statewalker-root/issues/699)): how resources expose typed views
of their file. The prototype is in the platform's code base, as ADR
[prototype-is-the-platform](../adr/2026-12-14-prototype-is-the-platform.md) asks, built test-first:
[statewalker/statewalker-platform#239](https://github.com/statewalker/statewalker-platform/pull/239),
branch `claude/705-resource-views`. It changes `packages/core.kernel` and
`apps/platform-model`, and its findings are in `apps/platform-model/NOTES.md` §37. The decisions are
the human's. Each section ends with the recommended answer to confirm or change.

Already settled by ADR [porcelain-layer](../adr/2026-12-16-porcelain-layer.md) (#703):
- a view is an address with parameters, `resource+<view>://…?params`, opened through
  `resource.view(name, params)`;
- the view's provider is picked by priority, and there are no view adapters;
- adapters are typed string tokens with a synchronous parent-walk lookup;
- fragments contribute with `provide(token, { level, mime, extensions, priority, view, create })`.

This note covers what that ADR left open.

## The examples, as built

The test `apps/platform-model/test/resource-views.test.ts` runs every example through a real app
runtime (the Files application), over the JSON API's `open(viewUri)`.

**One TypeScript file** (`resource://notes/geo.ts`):

| View URI | What it gives | Made from |
|---|---|---|
| `resource+text://…` | `{ mime: "text/typescript", body: <source> }` | the file (system.files) |
| `resource+ast://…` | the Lezer syntax tree as JSON, `{ type, from, to, children }` | `text` |
| `resource+javascript://…` | the source with its types cut out; comments and lines kept | `text` + `ast` |
| `resource+minified://…` | tokens only: no comments, one space where two words would merge | `text` + `ast` |
| `resource+markdown://…` | the top-level declarations with their `/** … */` docs, then the source | `text` + `ast` |

The test imports the JavaScript and the minified JavaScript as modules and calls them. A write to the
file recomputes every view.

**One PNG** (128×64, real):

| View URI | What it gives |
|---|---|
| `resource+meta://…` | `{ format: "PNG", width: 128, height: 64 }` |
| `resource+thumb://…?w=16` | a 16×8 JPEG: decoded with jpeg-js in the test, colours checked, under a tenth of the PNG's size |
| `resource+thumb://…?w=32` | another rendition, cached apart from the first |

The JavaScript views come from a new fragment, `org.statewalker.javascript`, which has views only.
It uses Lezer's JavaScript grammar in its TypeScript dialect, already in the lockfile through
CodeMirror. Its type stripper is a prototype: it refuses enums, namespaces, parameter properties and
decorators by name instead of printing wrong JavaScript, and a real compiler fragment would replace
it by priority. The image fragment decodes PNGs with `DecompressionStream`, which every runtime has,
scales them by box averages and encodes the JPEG with jpeg-js.

## 1. The adapter contract: sync or async, streams, MIME- or class-keyed

**What the prototype does.** Lookup stays synchronous: a provider's `create(resource)` returns the
adapter or `undefined` to decline. Opening is asynchronous:

```ts
interface View<R> { open(params: Record<string, string>, context: ViewContext): Promise<R> }
interface ViewContext { open<R>(view: ViewToken<R> | string, params?: Record<string, string>): Promise<R> }
```

Only the kernel calls `open`; everyone else goes through `resource.view(name, params).open()`, or
`.openWith(providerId)` for Open With. The result is a **cloneable** `Rendition`,
`{ mime, body }`, whose body is a string, bytes (`Uint8Array`) or JSON.

**What it showed.**
- A view's result leaves the runtime as it is: `open` on the JSON API, and the runtime's boundary
  is structured-clone only. An in-process object cannot be a view. Lezer's `Tree` was the first
  candidate for `ast` and did not survive the boundary, so the tree is JSON. Rich in-process
  objects stay **adapters** (`FileContent`, `Outline`), reached with `get(token)`, not with view URIs.
- Streams are not needed in the view contract. The byte stream already exists below it
  (`FilesApi.read`, the edge's content route). A view's result is derived, its size bounded by its
  params (a thumbnail's `w`), and cached whole. A stream cannot be cached or shared by two readers
  of a chain, and every link would have to read it again.
- Keys: a view is keyed by its **name** (`"thumb"`) and matched by the provider's condition (MIME
  or extension). There are no class keys, as ADR porcelain-layer decided. One gap: view names are
  bare words, while every other key is `<fragment id>/<local key>` (ADR fragment-and-key-naming).
  Bare names are the point for well-known renditions that several fragments provide by design
  (`text`, `html`, `thumb`, `meta`, `ast`). A URI scheme cannot hold `/`, so a fragment's own view
  would be `resource+org.statewalker.javascript.minified://…`.

**Recommended answer.** Synchronous lookup and asynchronous `open(params, context)`; results are
cloneable `Rendition`s; no streams in views. The well-known view names are listed by the platform
(`core.kernel`), and any other view is named `<fragment id>.<name>`.

## 2. Chained views (AST → minified JS)

**What the prototype does.** A view opens the views it is made from through its `ViewContext`
(`context.open(Text)`), never through the files fragment directly. The chain is
`text → ast → javascript | minified | markdown`.

**What it showed.**
- Each link is picked by priority on its own. A fragment that provides a better `ast` (a TypeScript
  compiler, oxc) at a higher priority replaces that link in every chain that uses it, with no change
  to the minifier (kernel test "a higher-priority provider of a link replaces it").
- The context carries the chain, so a view met twice is an error that names the cycle
  (`View cycle on resource://p/a.txt: a -> b -> a`). Without it, two views opening each other with
  shared in-flight promises would hang forever.
- `ResourceView.open` used to take the best provider and then look it up again by adapter id, so a
  declining best provider was not passed over. It now tries the view's providers in order.
- `requires: [Text]` (a fragment needing a view) was checked as an adapter id and always failed. It
  now checks that some provider of that view exists.

**Recommended answer.** Chains go through the `ViewContext` only, a cycle is an error, and every link
is resolved by priority.

## 3. Caching and invalidation when the file changes

**What the prototype does.** Caching is **opt-in**, `provide(…, { cache: true })`:
- the kernel keeps one result per (provider, view, params, resource version, registry revision);
- the promise is shared while in flight, so two readers compute once;
- a failure is not kept;
- a result computed while the file changed is stored for the version it started from only.

Invalidation is the resource's version (`resource.changed()`, which `FileContent.write` calls)
together with the registry's revision (installing or removing a fragment). In a page attached with
`attachWorkspace`, the runtime's `resource-changed` events bump the same versions, so the page's
caches follow.

**What it showed.**
- Caching cannot be the default. The markdown `html` view reads the fragment's theme setting, which
  the key does not see, so a cached `html` would keep the old theme. Only a view that depends on its
  file alone may say `cache: true`. The JavaScript views and the image's `meta` and `thumb` do.
- The open point already in NOTES.md ("changes from outside the runtime") now covers views too. A
  write that does not go through the runtime (another runtime on the same S3 bucket, an editor on a
  mounted folder) does not bump the version, so cached views stay stale until the runtime sleeps.
- Not built:
  - a memory bound (the cache is per resource handle, unbounded);
  - dependencies on *other* resources: a view that reads an imported file is not invalidated when
    that file changes.

**Recommended answer.** Opt-in `cache: true`, keyed by (provider, view, params, version, revision).
Two follow-ups for the files fragment and the kernel:
- versions from storage (`stats().lastModified` or an etag) rather than an in-memory counter;
- a bounded cache (LRU per workspace).

Cross-resource dependencies wait until a view needs them; when one does, it would open the other
resource's views through the context, which can record the dependency.

## 4. How a fragment contributes a view

**What the prototype does.**

```ts
provide(Minified /* adapterToken<View<Rendition>>("org.statewalker.javascript/minified") */, {
  level: "resource",
  mime: ["text/typescript", "text/javascript"],
  extensions: [".ts", ".js"],
  view: MinifiedView, // viewToken<Rendition & { body: string }>("minified")
  cache: true,
  create: () => ({ open: async (_params, views) => ({ mime: "text/javascript", body: minify(…) }) }),
})
```

**What it showed.**
- Every view still needs **two tokens**:
  - the adapter's id, which removal (`removeSource`) and Open With use;
  - the view's name, which the URI uses.

  That is boilerplate in each fragment (image, markdown, files, javascript).
- `needs` (below) and `cache` fit `provide()` as plain options; no new contribution kind was needed.

**Recommended answer.** Keep `provide()`. Optionally add a helper,
`provideView(ViewToken, { mime, extensions, priority, cache, needs, open })`, which derives the
adapter id `<fragment id>/<view>` and removes the second token. This is not built; the human decides.

## 5. How workbench editors and viewers pick a view instead of reading bytes

**What the prototype does.**
- **`needs`.** A provider may declare the views it reads, for example
  `provide(CodeEditor, { view: Editor, needs: [Text], … })`. It is then offered only for resources
  that have those views, whatever their MIME type. A fragment that gives PNGs a `text` view makes
  them editable as text without touching the editor (kernel test "a provider that needs views is
  offered only where they exist").
- **View URIs in the workbench.** `OpenResource { uri: "resource+minified://notes/geo.ts" }` opens a
  read-only rendition viewer (`editor:<view uri>`) showing what the view gives: text in the code
  editor, JSON pretty-printed, bytes summarised. It reloads when the view's file changes, which the
  test checks.
- **"Open as…".** `ViewsOf { uri }` lists the views a resource offers (`text`, `ast`, `javascript`,
  `minified`, `markdown`, `editor` for `geo.ts`), so a menu can open each one by its URI.

**What it showed.**
- The text editor still takes **every** file, last (its provider has no condition). Moving it to
  `needs: [Text]` is the step that makes editors pick views rather than bytes. It removes the text
  editor from Open With for binaries and for types the files fragment does not know
  (`application/octet-stream`). That behaviour change is for the human, so it is not in the pull
  request.
- Views are read-only. Editing stays on the file (`FileContent.write`) and on the editor's view
  object. A view that can be written back (editing a JSON tree and saving it as text) would need a
  `save` on the view, and none of the examples needs one.

**Recommended answer.**
- Editors and viewers declare the views they read with `needs`, and the text editor moves to
  `needs: [Text]` together with a `text` view for every text-like type the files fragment knows.
- View URIs open in the workbench as read-only renditions.
- Views stay read-only.

## Other findings

- **jpeg-js and the browser host.** jpeg-js calls `Buffer` when bundled as CommonJS, which the
  browser host does not have. The scenario's images are text stand-ins, so CI does not reach that
  path. On the browser host the JPEG thumbnail needs a codec from the page (`OffscreenCanvas`)
  registered at a higher priority: the same priority mechanism, with a host-specific provider.
- **An intermittent browser scenario failure.** In one of four local runs, scenario step 10 read a
  stale markdown outline right after the "Saved" status. That step is not touched by this change,
  and every rerun passed.

## Decisions asked of the human

1. Views are synchronous to find and asynchronous to open, with cloneable `Rendition` results and no
   streams (§1).
2. View names: a platform list of well-known bare names, and `<fragment id>.<name>` for everything
   else (§1).
3. Chains go through `ViewContext`, with cycles as errors (§2).
4. Caching is opt-in (`cache: true`), keyed by version and revision. Storage-based versions and a
   bounded cache become follow-up tickets (§3).
5. Fragments contribute with `provide()`, and a `provideView` helper may be added (§4).
6. Editors declare `needs`, and the text editor moves to `needs: [Text]`, which changes Open With for
   binaries. View URIs open read-only in the workbench, and views stay read-only (§5).
