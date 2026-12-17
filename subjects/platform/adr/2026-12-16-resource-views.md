# Resource views: contract, chains, caching, contributions and editors

**Status**: accepted, 2026-12-16. Decided by the human on the Wayfinder prototype
[statewalker-root#705](https://github.com/statewalker/statewalker-root/issues/705) (map
[#699](https://github.com/statewalker/statewalker-root/issues/699)), round 1: "yes to all for #704 and
#705". That accepted every recommendation of the research note
[resource-views](../research/resource-views.md). The prototype is in the platform's code base,
[statewalker/statewalker-platform#239](https://github.com/statewalker/statewalker-platform/pull/239),
and its findings are in `apps/platform-model/NOTES.md` §37. This ADR amends
[porcelain-layer](2026-12-16-porcelain-layer.md), decisions 5 (views), 7 (`provide()`) and 8
(`requires`).

## Context

ADR porcelain-layer settled that a **resource view** is an address with parameters,
`resource+<view>://…?params`, opened through `resource.view(name, params)` by the provider of that
view picked by priority, with no view adapters. It left open:
- the view contract (sync or async, streams);
- chained views;
- caching and invalidation when the file changes;
- how a fragment contributes a view;
- how workbench editors pick a view instead of reading bytes.

The prototype answered them with two examples, run through a real app runtime:
- a TypeScript file read as text, a syntax tree, JavaScript, minified JavaScript and Markdown;
- a PNG read as a smaller JPEG and as metadata.

## Decision

1. **Contract.** A view's provider is found synchronously (its `create` may decline, and the next
   provider is tried). The view opens asynchronously: `open(params, context): Promise<R>`. Only the
   kernel calls it. Everyone else uses `resource.view(name, params).open()`, or `.openWith(provider)`
   for Open With. The result is **cloneable**: a `Rendition` `{ mime, body }`, whose body is a
   string, bytes or JSON, because it crosses the runtime's boundary unchanged. Views have **no
   streams**: byte streams stay below them (`FilesApi.read`, the edge's content route). Rich
   in-process objects are adapters, not views.
2. **Names.** The platform lists the **well-known view names** (`text`, `html`, `thumb`, `meta`,
   `ast`), which several fragments may provide by design, chosen by priority. Any other view is
   named `<fragment id>.<name>` (`resource+org.statewalker.javascript.minified://…`; a URI scheme
   takes no `/`).
3. **Chains.** A view opens the views it is made from only through its **view context**
   (`context.open(Text)`), never the files directly. Each link is resolved by priority on its own.
   The context carries the chain, and the kernel records the views waiting on each other while they
   are in flight, so a cycle is an error naming it, never a hang.
4. **Caching.** Caching is opt-in: a provider whose result depends on its resource alone says
   `cache: true`. The kernel keeps one result per (provider, view, params, resource version, registry
   revision):
   - the promise is shared while in flight;
   - a failure is dropped;
   - a result computed across a write is kept for the old version only.

   Invalidation is the resource's version (`resource.changed()`, and in an attached page the
   runtime's `resource-changed` events) and the registry's revision (a fragment added or removed).
   Two follow-ups:
   - versions from storage, for writes made outside the runtime
     ([statewalker-platform#243](https://github.com/statewalker/statewalker-platform/issues/243));
   - a bounded cache per workspace
     ([statewalker-platform#244](https://github.com/statewalker/statewalker-platform/issues/244)).
5. **Contributions.** Fragments contribute views with `provide(token, { level, mime, extensions,
   priority, view, cache, needs, create })`. A helper,
   `provideView(ViewToken, { …, open(resource, params, context) })`, derives the adapter id
   `<fragment id>/<view name>`, so a view needs one token
   ([statewalker-platform#245](https://github.com/statewalker/statewalker-platform/issues/245)).
   A fragment's `requires` may name a view token: some provider of that view must be present.
6. **Editors pick views.** An editor or viewer declares the views it reads (`needs: [Text]`). It is
   offered only for resources that have those views, whatever their MIME type. The text editor moves
   to `needs: [Text]`, and the files fragment gives a `text` view to every text-like type
   ([statewalker-platform#246](https://github.com/statewalker/statewalker-platform/issues/246)). That
   removes the text editor from Open With for binaries. A view URI opens in the workbench as a
   read-only rendition that follows its file, and `ViewsOf` lists what "Open as…" offers. Views are
   read-only: edits go to the file (`FileContent.write`) through the editor's view object.

## Consequences

- ADR porcelain-layer's decisions 5, 7 and 8 are amended (its "Amendment, 2026-12-16: resource views").
- The glossary gains **Rendition**, **View context** and **Well-known view**, and its **Resource
  view** entry links here.
- Built already by statewalker/statewalker-platform#239:
  - decisions 1, 3 and 4;
  - `needs`, `requires` of a view, `ViewsOf` and the rendition viewer.
- Left for the follow-ups (#243–#246):
  - the well-known names list and the name check (decision 2);
  - `provideView`;
  - the text editor on `needs: [Text]`.
- On the browser host, a page codec gives image thumbnails, since jpeg-js needs `Buffer` there
  ([statewalker-platform#247](https://github.com/statewalker/statewalker-platform/issues/247)).
- #707 (moving the files fragments and views onto the porcelain) continues from this.

## Amendment, 2026-12-17: `editor` is a well-known view name

By statewalker/statewalker-platform#284 (statewalker/statewalker-root#836, step 9), the kernel
checks decision 2 at assembly: a view a fragment provides is well-known or `<fragment id>.<name>`.
The well-known names are `text`, `html`, `thumb`, `meta`, `ast` and **`editor`**, the view every
editing fragment gives (core.a2ui's `Editor`), which decision 2's list left out.
