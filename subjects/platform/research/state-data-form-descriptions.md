# What is the best shape for a state's data and its input request?

Research for `statewalker/statewalker-root#592` (map `#586`). Sources read on 2026-12-07.
Statements marked **(inference)** are this note's own reasoning, not a source's claim. It extends
[`a2ui-for-hitl-input-requests.md`](a2ui-for-hitl-input-requests.md) (what A2UI 1.0 covers for a
stop) and does not repeat it. Versions and commits read, from shallow clones and `npm view`:

- **A2UI** `github.com/google/A2UI` (links now go to `a2ui-project/a2ui`) at `aaf3b14`
  (2026-12-04); protocol v1.0; `@a2ui/web_core` 0.17.0 (npm, 2026-12-01), Apache-2.0.
- **json-render** `github.com/vercel-labs/json-render` at `bd7e2b8` (2026-12-06); all
  `@json-render/*` packages 0.23.2 (npm, 2026-11-19), Apache-2.0; first npm version 2026-01-14.
- **JSON Forms** `github.com/eclipsesource/jsonforms` at `fe789f4` (2026-11-25);
  `@jsonforms/core` 3.8.0 on npm (MIT), `3.9.0-alpha.4` in the repo.
- **react-jsonschema-form** `github.com/rjsf-team/react-jsonschema-form` at `ae92b27`
  (2026-12-06); `@rjsf/core` 6.11.1 (Apache-2.0), `@rjsf/shadcn` 6.11.1 (MIT); v7 in beta.
- **MCP** `github.com/modelcontextprotocol/modelcontextprotocol` at `1df64b2` (2026-12-06), spec
  version 2026-07-28 (marked "latest" in `docs/docs.json`).
- Anthropic structured outputs and tool use docs (`platform.claude.com/docs/...md`), read
  2026-12-07; `@angular-devkit/core` 22.3.0 (npm tarball).
- The prototype: `statewalker/statewalker-fsm` `origin/protos` at `057ef4d` (2026-12-06),
  `protos/process-explorer-a2ui`, read with `git show`.

## Question

Every active state of the FSM process engine owns observable **state data**: what it shows people,
plus the form it asks them to fill (the **input request**). The data is stored in snapshots,
streamed as whole changed objects with versions over one client protocol, rendered by many clients
at once (browser on React/shadcn, CLI, mobile), and written by the first accepted versioned
compare-and-set; triggers watch it and propose events. It must carry display-only content
(progress, a document preview, citations), approvals (approve / revise with comment), a choice
with free text, file attachments by reference, client hints plus engine-side refusal, and it must
be answerable by an LLM. Which shape fits: **A2UI 1.0 surfaces**, **json-render specs**, **JSON
Schema plus a UI schema** (JSON Forms, react-jsonschema-form), or **our own schema**, and how does
each sit with the platform ADR
[`2026-11-20-a2ui-client-spec-layer.md`](../adr/2026-11-20-a2ui-client-spec-layer.md)?

## 1. A2UI 1.0 as the stored description

- **It is plain JSON and can be stored and re-sent.** A v1.0 `createSurface` may carry the whole
  `components` list and the initial `dataModel` in one message, applied data first
  (`specification/v1_0/docs/a2ui_protocol.md`, "`createSurface`"). A stored pair (components,
  data model) can therefore be replayed to any number of renderers. The catch is identity:
  `surfaceId` "must be globally unique for the renderer's lifetime" and re-creating it is an
  `INTEGRITY_ERROR` (same section), so the engine must mint a surface id per renderer session, not
  store one per state **(inference)**.
- **Data and layout are separated on the wire, not in meaning.** Components bind to the data
  model with `{"@path": ...}` and the data model is updated by `updateDataModel` with a JSON
  Pointer (spec, "`updateDataModel`", "Data model representation"). But the data model has **no
  schema**: `renderer_data_model.json` types each surface's model only as `"type": "object"`,
  "a standard JSON object". The shape of the answer exists only implicitly, as the set of paths
  the input components bind to, and the constraints only as `@checks` on those components. An
  agent that wants to answer without rendering has to read the component tree to learn what to
  fill **(inference)**.
- **Renderers.** Official renderers: React, Lit, Angular (`typescript/renderers/`), Flutter
  (`dart/a2ui_flutter`), SwiftUI (`swift/swiftui`), Jetpack Compose (roadmap,
  `docs/site/src/content/docs/roadmap.mdx`). **No terminal renderer**: the "A2UI CLI"
  (`dart/a2ui_cli/README.md`) is a developer tool that "validates catalog schemas and generates
  typesafe component code". `@a2ui/web_core` is "framework-agnostic" (signals-based
  `MessageProcessor`, `SurfaceModel`, `DataModel`, `DataContext`; its README), so a CLI renderer
  would reuse it for protocol state and binding, and walk the component tree turning `TextField`,
  `CheckBox`, `ChoicePicker`, `DateTimeInput` and `Button` into prompts. The hard part is layout
  components (`Row`, `Tabs`, `Modal`, `List`) and custom catalog components (a document editor, a
  state chart) that have no prompt equivalent; each needs a fallback **(inference)**.
- **Display-only content.** `Text` takes "simple Markdown (without HTML, images, or links)"
  (`catalogs/basic/v1/catalog.json`), plus `Image`, `Video`, `AudioPlayer`, `List`, `Card`,
  `Tabs`. Citations and document previews need catalog components; the prototype already has a
  `Document` component (`src/a2ui/ui.ts`).
- **Files.** Still none in the basic catalog (no file component; the A2UI proposals directory has
  only `user_initiated_functions.md` and three DSL drafts).
- **LLM-friendliness** is aimed at an LLM *generating UI*: catalogs carry `instructions` "to guide
  LLMs when generating UI layouts", and catalog schemas are constrained so they can be turned into
  "LLM-friendly DSL formats" (spec, "The component catalog", "Catalog Schema Rules"). Nothing
  aims at an LLM *answering* a surface.
- **The prototype** authors a whole `UiNode` tree on every change and sends only the components
  whose JSON changed (`src/a2ui/surface-writer.ts`, `SurfaceWriter.render`), over trimmed v0.9
  (`src/a2ui/protocol.ts`: `{ path }` bindings, flat `{ name, context }` actions, a `slot`
  extension). The tree is derived from engine state on each render and never stored **(inference
  from the code)**: it is a presentation, not the state's data.

## 2. json-render

- **What it is.** "A framework for generative UI": a catalog of components and actions defined
  with Zod (`defineCatalog`), a JSON spec `{ root, elements: { id: { type, props, children,
  slots, visible, repeat, watch } }, state }`, renderers that map catalog types to components
  (`defineRegistry`), and `catalog.prompt()`, which writes a system prompt describing the catalog
  for a model (`README.md`; `apps/web/content/docs/specs.mdx`, `catalog.mdx`).
- **Data binding**: `$state`, `$item`, `$index`, two-way `$bindState` on a component's value prop,
  `$cond`/`$then`/`$else`, `repeat` over a state array, all with JSON Pointer paths
  (`data-binding.mdx`). **Validation**: per-field `checks` (`required`, `email`, `minLength`,
  `pattern`, `min`, `matches`, `requiredIf`, …, plus registered synchronous custom functions) and
  `validateOn` (`validation.mdx`). **Watchers**: `watch` maps a state path to an action that fires
  when it changes (`watchers.mdx`), the client-side cousin of our triggers.
- **Renderers**: React, Vue, Svelte, Solid, React Native, shadcn (36 components), Next, TanStack
  Start, React PDF, React Email, chat cards (Slack, Teams, Discord, Google Chat), **Ink (terminal,
  with `TextInput`, `Select`, `MultiSelect`, `ConfirmInput`, `Tabs`, `Markdown`, `ProgressBar`)**,
  image, Remotion, and a SwiftUI package since 0.23.0 (`README.md`, `api/ink.mdx`,
  `CHANGELOG.md`). That is the widest set of targets of any option here, the terminal included.
- **Same gaps as A2UI for our use**: `state` is untyped JSON; the answer's shape is implied by
  `$bindState` paths; no file component in the catalog docs; no versioning or server refusal; the
  LLM prompt teaches a model to *write specs*, not to answer them. Its A2UI and OpenAPI pages are
  marked "Concept … illustrative" (`a2ui.mdx`, `openapi.mdx`).
- **Maturity**: 0.x (0.23.2), Apache-2.0, a Vercel Labs product, first published 2026-01-14,
  very active (four `@json-render/mcp` features merged 2026-12-06, among them MCP Elicitation and
  Tasks helpers). Pre-1.0, single-vendor governance.
- **ADR**: decision 1 deprecates `render.core`/json-render and its "Considered options" reject it
  as a definition or wire layer. Adopting it would reopen the ADR.

## 3. JSON Schema plus a UI schema

- **The pattern**: the data is described by a JSON Schema; layout is a separate, optional hint.
  JSON Forms' UI schema is a tree of layouts and `Control { scope: "#/properties/x" }` elements
  with `rules` (`effect` SHOW/HIDE/ENABLE/DISABLE on a schema condition)
  (`packages/core/src/models/uischema.ts`); react-jsonschema-form's `uiSchema` is a per-field
  map of widget and option hints. Without a UI schema both generate a default form from the data
  schema alone.
- **Renderers**: JSON Forms has React (Material, "vanilla" which is still React-based), Angular
  (+ Material), Vue (vanilla, Vuetify) (`packages/`); react-jsonschema-form is React only, with
  themes for MUI, antd, Chakra, Fluent, Mantine, Bootstrap, daisyUI and **shadcn**
  (`packages/shadcn`). Neither has a mobile or terminal renderer.
- **Terminal**: no maintained generic "JSON Schema to inquirer/enquirer prompts" package was
  found on npm (searches for such names returned 404s or unrelated packages). The closest
  precedent is Angular's schematics: `@angular-devkit/core`'s schema registry reads `x-prompt` and
  picks the prompt from the schema (a boolean becomes a confirmation, an `enum` a list)
  (`src/json/schema/registry.js`). A flat-object subset maps onto `@inquirer/prompts` (9.0.0,
  MIT, active) in a few hundred lines **(inference)**.
- **Validation**: both validate with Ajv (`@jsonforms/core` depends on `ajv` 8;
  `@rjsf/validator-ajv8`, and a `@rjsf/validator-cfworker` on `@cfworker/json-schema`, which runs
  on Workers). The **same schema validates on the engine** before a compare-and-set is accepted,
  so client hints and engine refusal come from one source **(inference)**.
- **Files**: react-jsonschema-form's file widget puts the file's content into form data as a
  data URL (`format: "data-url"`, `docs/usage/widgets.md`, "File widgets"): inline content, the
  opposite of "by reference". A reference is plain data (`{ "type": "string", "format": "uri" }`,
  or an object with id, name, media type, size) with a custom widget that uploads first.
- **LLM-friendliness is the strongest here.** Tools and structured outputs take JSON Schema:
  Claude's tool `input_schema` "is a JSON Schema object", and structured outputs follow "JSON
  Schema, with some limitations": `oneOf`, `not`, recursion, numeric and string constraints
  (`minimum`, `minLength`, …) and `additionalProperties` other than `false` are unsupported
  (`structured-outputs.md`, "JSON Schema limitations"), and a schema using them is refused ("If
  you use an unsupported feature, you'll receive a 400 error with details"). So an LLM can fill a
  form given its schema, but only a copy cut down to that subset; the engine still checks the full
  constraints on every write **(inference)**.
- **MCP already asks people through JSON Schema.** MCP's elicitation (`client/elicitation.mdx`,
  2026-07-28) sends a `message` and a `requestedSchema`, "a restricted subset of JSON Schema":
  flat objects of strings (`email`, `uri`, `date`, `date-time`), numbers, booleans, single-select
  enums (with titles through `oneOf`/`const`), multi-select arrays; the answer is `{ action:
  accept | decline | cancel, content }`. Clients "generate appropriate input forms" and validate
  from it. This is the same problem (a server asks a person through a client it does not control)
  solved with schema-only data and no layout.
- **Maturity**: JSON Forms 3.x (MIT, EclipseSource, commercial support), react-jsonschema-form
  6.x (Apache-2.0, community org, v7 in beta); JSON Schema itself is a standard every option
  already uses internally (A2UI catalogs are JSON Schema; json-render catalogs are Zod).
- **ADR**: a JSON Schema for state data is a data contract, not a UI layer. Rendering it with JSON
  Forms or react-jsonschema-form in the browser *would* be a second declarative UI layer beside
  A2UI and conflict with decision 1; rendering it through an A2UI surface generated from the
  schema does not **(inference)**.

## 4. Our own schema-based definition

What we would invent on top of a JSON Schema data contract (each item **(inference)**, based on the
gaps in the earlier note and the requirements above):

- an **envelope**: request id, state id, version (for compare-and-set), addressee/role, deadline,
  status (open, answered, withdrawn);
- **request kinds** as schema conventions with known renderings: `approval` (`decision: approve |
  revise`, `comment` required on revise), `choice` with an "other" free-text escape (an `anyOf` of
  an enum and a string, or a pair of fields), `questions`, `files`, `edit-document`;
- **display blocks** that are not inputs: progress, markdown, document preview, citations (source,
  locator, quote), each a small typed object rather than a component tree;
- a **file reference type** (`{ ref, name, mediaType, size }`) and the upload path outside the
  stream;
- **presentation hints** with a fallback: an optional UI schema-like layout (order, grouping,
  widget hints such as `x-widget: textarea`), plus an optional A2UI surface for rich browser views;
- **refusal**: an error object per path (`{ path, code, message }`) the engine writes into the
  state data when it refuses a write, so every client shows it.

The data model and validation are not invented: JSON Schema (2020-12) plus Ajv/`@cfworker/json-schema`
does them. What is ours is the envelope, the kinds, display blocks and the mapping to each renderer.

## 5. Comparison

| | A2UI 1.0 surface | json-render spec | JSON Schema + UI schema | Own definition (JSON Schema data + kinds + optional A2UI) |
| :--- | :--- | :--- | :--- | :--- |
| Serializable, storable | yes; one `createSurface` rebuilds it, but surface ids are per renderer lifetime | yes (`{ root, elements, state }`) | yes, plain JSON | yes, plain JSON, designed for snapshots |
| Data vs presentation | split on the wire; data model untyped, answer shape implicit in bindings | same; `state` untyped | clean: schema is the data, UI schema optional | clean by design; presentation optional and derived |
| Browser (React/shadcn) | our own renderer on `@a2ui/web_core` (ADR) | React + shadcn package | JSON Forms (React/Angular/Vue), rjsf with a shadcn theme | through A2UI, generated from the schema |
| CLI | none; write one on `web_core`, layout and custom components have no prompt form | Ink renderer exists | none maintained; Angular `x-prompt` precedent; easy on `@inquirer/prompts` for flat forms | prompts from the schema directly (no layout needed) |
| Mobile | Flutter, SwiftUI, Compose | React Native, SwiftUI | none | through A2UI's mobile renderers, or native from schema |
| Validation | `@checks` on components, `callAgentFunction`; no refusal of a submitted action | per-field `checks`, sync only; no server refusal | JSON Schema, same validator client and engine | JSON Schema plus engine refusal object per path |
| File references | none | none | data-URL inline (rjsf); a `uri` field + custom widget | a reference type, upload outside the stream |
| Display-only content | rich (Markdown `Text`, media, custom components) | rich (Markdown, tables, charts) | weak (labels, descriptions only) | typed display blocks; rich view through A2UI |
| LLM answering | poor: must read a component tree | poor: must read a spec | strong: tool/structured-output schemas, MCP elicitation | strong (same schema) |
| Maturity, license, governance | v1.0 current, Apache-2.0, Google-started open project, web_core 0.x | 0.23, Apache-2.0, Vercel Labs, pre-1.0 | JSON Schema standard; JSON Forms 3.x MIT; rjsf 6.x Apache-2.0 | ours to maintain; standards underneath |
| Platform ADR | is the ADR's UI layer | deprecated and rejected by the ADR | data schema fits; JSON Forms/rjsf as browser renderers conflict | fits: data contract below, A2UI as the only UI layer |

## Answer

None of the three external options is a complete state-data description on its own: A2UI and
json-render describe **presentation** with an untyped data model, and JSON Schema describes
**data** with almost no presentation. The ADR already fixes A2UI 1.0 as the only declarative UI
layer and rejects json-render; JSON Schema is compatible with it as long as no JSON Schema form
renderer is put in the browser. **(inference)** The best shape is layered: the state data is
**JSON Schema-described data** (the input request's answer schema, kept to a subset that Claude's
structured outputs and MCP elicitation both accept, plus our envelope with id, version, kind,
addressee, deadline, display blocks, file references and per-path refusals), stored in snapshots
and validated by the engine on every compare-and-set; each client derives its view from it, the
CLI and agents directly from the schema, and the browser and mobile through an **A2UI surface
generated from the schema**, which a state may override with a hand-authored surface for rich
display (documents, editors, charts) as long as its bindings point into the same data. The A2UI
surface is then a view of the state data, never its definition, which also removes the
surface-id and reattach problems: a surface is rebuilt per renderer from the stored data.
