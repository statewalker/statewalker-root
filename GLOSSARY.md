# Glossary

Ecosystem-wide terms. Project-local terms live in each project's own glossary
(`docs/agents/domain.md`).

**Root project**: this repository, `statewalker-root`. Holds the plan, the knowledge and the
skills; no product code. Every session starts here.
_Avoid_: umbrella (the archived repository whose tools moved here), home repo (the pattern's name).

**Project**: one repository under `github.com/statewalker` listed in `repos.json`, usually a pnpm
monorepo of several packages.
_Avoid_: repo (fine in prose about git), monorepo (says how, not what).

**Package**: one `package.json` inside a project. **Library**: a package published to npm.
**App**: a private package that runs or deploys. **Example**: a small private runnable package
showing one library feature. **Proto**: a throwaway prototype that may break.

**Layer**: a project's position in the dependency order of its published packages (L0 = depends on
no other project). Published packages depend only on lower layers; changes merge and release
bottom-up. Private packages may reach sideways (cellb.dev → statewalker-knowledge, webrun-vcs).

**Session**: one agent conversation working one ticket, on its own branch in its own checkout of
this repository: its container in the cloud, its workspace's worktree locally.

**Workspace**: locally, `ws/<feature>/`: a worktree of this repository plus worktrees of the
projects a session changes, all on one branch, linked by one `pnpm-workspace.yaml` so changes
across projects build and test together before any release (`tools/ws.mjs`).

**Version pull request**: the "version packages" pull request CI opens from a project's pending
changesets; merging it publishes the versions it applies. The release path of every publishing
project (`docs/process/README.md` §4).
_Avoid_: cascade (umbrella's retired local release of a project and all its dependents).

**Merge gate**: the short review every pull request passes before it merges. It blocks only
critical findings; everything else is fixed when cheap or filed, and the merge then happens
without a human approval step (`docs/process/merging.md`).
_Avoid_: review loop (the per-pull-request process it replaces).

**Health review**: the periodic, per-project review of what merged since the previous one, at
every severity, plus a survey of the project's architecture. It files tickets in the project's
tracker; it never blocks a merge or a release.

**Critical finding**: a review finding whose merge would cause concrete harm right away that a
later follow-up cannot safely repair, backed by the file and line and a specific failure scenario or a
reproduction.
The one kind of finding that blocks a merge (`docs/process/review-rubric.md`).
_Avoid_: blocker, showstopper.

**Deferred bug**: a known bug in a project, not yet fixed: an open issue labelled `bug` in the
project's own tracker, whatever filed it (a merge-gate follow-up, a health review, a session that
found it while working).

## Project sites

**Project site**: a project's public documentation website, built from the project's own `site/`
folder (its `site.json`, Markdown content, its own code and its own site design): its goal, how to
use it, its architecture and APIs, examples and demos.
**Hub site**: statewalker.com, the site that links every project site; it is also the showcase
site for the blocks.
_Avoid_: docs site (ambiguous with a project's `docs/` folder); hub alone (an httpeers hub is the
Node daemon of `@statewalker/httpeers-hub`).

**Site kit**: the published tool every project site is built and checked with: one Astro +
Starlight project behind a CLI (`sw-site`), the Observable cells, the generators' contract and a
base site design. A site folder is its input, never an Astro project itself.
_Avoid_: site template, scaffold (nothing is copied into a site); site generator for the new kit
(it names the paused isomorphic kit, `@statewalker/site-generator`).

**Site design**: a site's own look and layouts, kept beside its content (`site/design/`): a
Starlight plugin of CSS tokens, component and layout overrides and a code theme. It never reads
content; content never imports it. Each site has its own.
_Avoid_: site theme (the paused kit's npm theme packages).
**Page generator**: a module a site names in `site.json` (`generators`) that writes pages, data, files and
sidebar entries before the build (cellb.dev's conformance pages, the hub's directory).

**Notebook page**: a Markdown source of a project site, with cells, from which one page is built.
A **cell** there is an opt-in fence (```` ```js cell ````, `ts cell`, `tsx cell`) or a `${…}` in
prose, run with Observable's semantics; other fences are static.
_Avoid_: notebook alone when the page is meant (a Notebook Kit document is also a notebook).

**Live cell**: a cell of a notebook page that runs in the visitor's browser and shows its result.
**Snippet**: code a page shows without running it, cut from a file the site's checks build or run,
never typed into the page.
_Avoid_: code example (say live cell or snippet).

**Demo**: a deployed app that a project site links to or embeds, showing several features together.
An **Example** (above) shown on a site is a runnable package, not a page cell.

## Platform

**Fragment**: the unit of extension and of distribution of the platform: one
`defineFragment({ id, version, … })` object, with no manifest files. It declares its settings,
the tokens it `requires` from other fragments, an optional server part (methods run in the
fragment instance, its own Durable Object), an optional client half (UI components), and what it
`contributes` to the app runtime (`provide` of tokens, `command` handlers). Fragments meet only
through tokens the app runtime resolves; only the runtime calls a fragment's server methods. It
has its own identity and version, and is installed, upgraded and removed as a whole (and can be
blocked per app runtime). The enable and disable states of the
[fragment-lifecycle](subjects/platform/adr/2026-11-20-fragment-lifecycle.md) ADR are not in the
code yet.
Eclipse calls this a plug-in; an Eclipse "fragment" (a partial bundle attached to a host) is a
different thing.
_Avoid_: plug-in, module (informal synonyms at most; never as names in code or docs).

**Server part**: the `server` methods of a fragment's definition, run in its fragment instance
(one Durable Object per app runtime and fragment, with its own SQLite storage). Only the app
runtime calls them, from the fragment's contributions. A fragment has no other kind of server code.
_Avoid_: server half.

**Agent half**: the agent plugins a fragment carries, if any; they come and go with the fragment.
Not in the code on statewalker-platform main (2026-12-18): a fragment reaches agents through its
commands' `agent`/`mcp` exposures instead.

**Agent plugin**: a package of skills, tools and agent definitions for AI harnesses, in the Agent
Plugins format. A different thing from a fragment: a fragment may carry agent plugins, but is not
one.

**Client half**: the `client` of a fragment's definition: its UI components (a source module and
the component names it exports), loaded by the shell. Commands, providers and view types come
from `contributes`, not from the client half.

**Aspect**: one application-wide dimension that every fragment may fill: server, client, agent.
The per-aspect configuration files of the
[fragment-manifest](subjects/platform/adr/2026-11-18-fragment-manifest-and-extension-points.md) ADR
are gone: a fragment is one `defineFragment` object.
_Avoid_: layer (a project's place in the dependency order), half (the part of one fragment in one
aspect).

**Extension point**: a named, schema-typed place, declared by one fragment within one aspect, where
other fragments may contribute (menus in a UI fragment, data sources in a server fragment).
_Avoid_: hook, slot (a slot is the runtime mechanism behind it).

**Extension**: one fragment's contribution to an extension point.
_Avoid_: plug-in.
_Since 2026-12-16 ([porcelain-layer](subjects/platform/adr/2026-12-16-porcelain-layer.md))_: the
platform's code base has no extension points; fragments make **contributions** with `provide()`.

**Contribution**: what a fragment registers with the kernel's registry from its `contributes`: a
provider (`provide(token, …)`), a command or a view type; removed together with the fragment.

**Porcelain**: the programming surface fragments and views use, the library `core.sdk`:
the workspace, its projects and resources, their adapters, the tokens and the fragment format.
Everything but storage sits above it.
_Avoid_: workspace API (ambiguous).

**Workspace (platform)**: the root of the porcelain, one per app runtime, addressed
`workspace://<user>/<name>`: its projects, its resources and the adapters provided at its level.
Not the root's process meaning (a local folder of worktrees, above).

**Project (platform)**: a named root of resources in a workspace: a folder holding
`.project/manifest.json` anywhere in the workspace's composite file system, or one declared by the
runtime configuration (`name`, `title`, `mountPoint`, options); addressed `project://<name>`; its
`name` never changes. Projects do not nest
([projects-natures-builders-and-history](subjects/platform/adr/2026-12-17-projects-natures-builders-and-history.md)).

**Project manifest**: `.project/manifest.json`, a project's configuration a person writes: name,
natures, the fragments it asks for, builders and their output folder, project-scope settings. Never
access, never derived state.

**Nature**: what kind of project a project is (a web app, a wiki, an Astro site…), contributed by a
fragment as a detector by convention and turned on or off by the manifest; it decides which
behaviour, fragments and builders apply.

**Builder**: a fragment's incremental build for a nature (a bundle, client modules, a site),
triggered by the project's change stream, its state in the fragment instance, its output in the
manifest's output folder.

**Checkpoint**: a snapshot of a project taken before an agent runs, kept in a hidden repository in
the git fragment's instance storage, never in the user's `.git`.

**Resource**: a thing addressed by URI in a project, `resource://<mountPoint>/<path>`, with a MIME
type; what it can do is the adapters provided for it.
_Avoid_: file (one kind of resource).

**Resource view**: a derived representation of a resource, an address with parameters
(`resource+<view>://…?params`), opened by the provider that declares the view. It is found
synchronously, opened asynchronously, and gives a rendition
([resource-views](subjects/platform/adr/2026-12-16-resource-views.md)).
_Avoid_: view adapter.

**Rendition**: what a resource view gives, `{ mime, body }`, where the body is a string, bytes or
JSON. It is cloneable, so it crosses the app runtime's boundary unchanged. It is never a stream or
an in-process object; those are adapters.

**View context**: what a view's `open(params, context)` gets for opening the other views of the
same resource it is made from (a chain, such as ast → minified). It is resolved by priority at each
link, and a cycle is an error.

**Well-known view**: a view name the platform lists (`text`, `html`, `thumb`, `meta`, `ast`), which
several fragments may provide, chosen by priority. Any other view is named `<fragment id>.<name>`.

**Adapter token**: a typed string key (`adapterToken`) under which an adapter is looked up on a
workspace, project or resource handle; the lookup walks up to the parent.
_Avoid_: adapter class, key class.

**Provider**: a contribution that creates an adapter for a token at one level, with an optional
MIME or extension condition and a priority; its `create` may decline.

**Platform**: the core and the shell that load, run and manage fragments; empty without them.
_Avoid_: kernel (one of its packages today), framework.

**Feature (platform)**: a code-free, versioned definition that includes fragments and other
features (with version ranges, each optionally marked optional), requires others without including
them, and sets setting defaults for the fragments it includes. It sits in the host's catalog beside
fragments, like an Eclipse feature. A fragment's own `requires` is a dependency, never an inclusion.
_Avoid_: bundle, package, plug-in set.

**Application**: a code-free template for an app runtime: a top-level feature plus a brand and a
default layout, like an Eclipse product. An app runtime created from it keeps a reference to it (id
and version), not a copy, and stores the user's changes as an overlay; a newer version is offered
to the app runtime, never forced. Each SandClaw application is one.
_Avoid_: app on its own (the repository term above: a private package), product, distribution.

**App runtime**: one Durable Object that defines one workspace and runs the fragments it uses: its
mounts, projects, access filters, settings, vault references, l10n and the fragments it references.
A user may have several (`<user>/<name>`). Its states: created (by the user, from an application or
blank; no fragment instances yet), active (a client attached, an alarm fired, an agent called),
asleep (evicted by the runtime when idle; its instances sleep on their own and keep their storage)
and removed (by an owner: hidden and restorable for 30 days by default, then deleted together
with its fragment instances and their storage). Upgrade is a
transition, not a state: the user accepts a newer application or fragment version, and the
instances migrate their data on their next activation. "Active app runtime" is what is running
now.
_Avoid_: session (agent and login sessions), environment, runtime on its own (the software, below).

**Runtime configuration**: the stored, serialized form of an app runtime, like a `.code-workspace`
file: one JSON document holding the application reference, the user's **overlay** (features and
fragments added or excluded, mounts, project roots, app-runtime settings, l10n; secrets only as `vault:`
references) and the host-written **resolved** section (the flattened fragments with exact versions,
placement and contribution snapshots).
_Avoid_: config file, manifest (a fragment's).

**Host**: a place where app runtimes and their fragment instances run: the browser (CellB), a
server (workerd, or CellB on Node or Bun), or the cloud (Cloudflare Workers). It holds a **catalog** of the fragment
and feature versions available there; an app runtime's fragments are resolved against it at create,
upgrade and install, and the result is stored in its runtime configuration's `resolved` section.
_Avoid_: runtime (the software, not the place), target.

**Surface**: a piece of UI described by an A2UI message stream, usually from outside the client
(an agent or a server part) and rarely declared statically by a client half, rendered only from
catalog components.
_Avoid_: generated UI (fine in prose), spec.

**Declarative view type**: a view type written as plain data over a copy of a view object's
values: which keys subscribers write and which only the app writes, how it loads from its params,
its components, actions and autosave (`@statewalker/webrun-views/declarative`). Used for objects
reloaded from a resource, such as an editor; `defineViewType` stays for objects with their own
logic. Defined in webrun-views' GLOSSARY.md.

**Schema form**: the inputs generated from a JSON Schema object's properties (`formFromSchema` in
webrun-views), bound under a data path, with the conversions of each value to and from its input.
The schema says what to ask, not how the surrounding surface looks; FSM process asks use it.

**Catalog component**: a component a fragment defines once, with typed props and events, that
surfaces may name; privileged code, reviewed like any fragment code.
_Avoid_: widget.

**Component catalog**: the set of catalog components a surface may use: the platform's base
catalog plus those of the installed fragments.

**Zone**: a named region of the workbench layout where views are placed: left side, right side,
bottom panel, centre.
_Avoid_: area, region, slot (the runtime mechanism behind extension points).

**Device mode**: the layout regime the shell picks from its available width: desktop, compact or
mobile. Each mode keeps its own saved layout.
_Avoid_: breakpoint (the threshold, not the regime), form factor.

**Runtime**: the software that runs Workers and Durable Objects: CellB, CellD, workerd or wrangler,
Cloudflare. The platform runs on a runtime; a host is where one runs.
_Avoid_: platform (the layer above), engine.

**System code**: the platform's own code on top of a runtime, client and server: the kernel and
the core fragments that define extensions, commands, agent sessions, the user's security and
capability model, l10n and branding, and the UI that installs and manages fragments.
_Avoid_: core (alone, ambiguous), framework.

**Sandboxed code**: code that is neither system code nor an installed fragment, such as code
written by the user or an agent and built on the fly from files, or a peer's app; never trusted,
so it runs only inside a sandbox.
_Avoid_: user code (also covers fragments the user wrote), plugin.

**Sandbox**: an execution environment isolated from system code and fragments, such as an iframe
on a random origin with its own runtime or virtual Node, reaching the system only through a broker.
_Avoid_: container (one possible implementation), playground.

**Kernel**: the minimal part of the platform that loads fragments, routes extensions to the
extension points' owners, runs the lifecycle and places fragments on hosts; it declares no
extension points of its own. Since 2026-12-16, in the platform's code base, the library
`core.sdk` (the porcelain, its registry of contributions and the fragment format).
_Avoid_: platform (the whole), core (alone, ambiguous).

**Core fragment**: a fragment that ships with the platform as system code, under the reserved
`system.` id prefix; it cannot be uninstalled. Since 2026-12-16 the workspace's services (settings,
vault) are adapters the app runtime provides, not core fragments.
_Avoid_: built-in plugin, system plugin.

**Profile**: the user's own stored state on one host, shared by all their app runtimes there:
personal settings, saved layouts, identity keys and the vault. An app runtime's settings override
the profile's.
_Avoid_: account (implies a server-side user), workspace.

**Principal**: who a request acts for: a user or a team, each a public-key identity (a user's key
from their profile, a team's from the identity layer), proven by a Biscuit token scoped to one app
runtime; a purely local, single-user CellB takes the profile's key implicitly. An agent acts under a narrowed token of a user, never with more rights than that user.
_Avoid_: account, owner (a role, below), subject.

**Access list**: an app runtime's list of principals with their role: owner (changes access,
installs and removes fragments and features, removes the app runtime), editor (reads, writes, runs
commands) or viewer (reads), stored as the levels admin, write and read. A principal may be a user
or a team. Finer path rules narrow these roles.
_Avoid_: ACL (fine in prose), permissions.

**Path rule**: a rule in an app runtime's configuration that makes a resource URI (and everything
under it), or a glob of URIs, hidden, read-only or writable for a user, a team or a role. Rules
for the whole runtime sit beside the access list; a project's own sit on its declaration, relative
to its root. A hidden path does not exist for that principal: it is missing from listings and
derived views, and reading it answers 404. Enforced by the app runtime, never the client.
_Avoid_: ACL entry, permission, filter.

**Envelope**: what the app runtime attaches to each call to a fragment instance:
`{ appRuntime, principal, teams, role }`, telling the instance who the call is for. Cloneable,
never a token; absent principal means the runtime's own work.
_Avoid_: context (the instance's `ServerContext` holds the envelope), session.

**Consent**: an app runtime's decision about one fragment: allow, ask or block. Set by the owner,
stored in that runtime only; block refuses the fragment's install and removes it if installed.
_Avoid_: permission, trust.

**Vault**: the encrypted part of a profile that holds secrets, unlocked by the user.
_Avoid_: keychain, keystore, secret store.

**Fragment instance**: the Durable Object of one fragment in one app runtime, named
`<app runtime>/<fragment id>`, holding that fragment's data for that app runtime only. When the app
runtime wakes, it stands in for its instances lazily and reaches one only when it is called; a
fragment may opt in to eager activation.
_Avoid_: Fragment DO (the earlier model: one Durable Object per fragment), main DO, root object.

**Fragment supervisor**: the generic Durable Object class (`FragmentDO`) every host deploys once; each
of its objects is one fragment instance, which loads its fragment's server part from the archive
store as one dynamic worker and runs it in a facet, and keeps the alarm, the envelope, access and
the key registry itself (ADR generic-fragment-do-and-run-time-loaded-code). The app runtime's object
is the runtime supervisor (`AppRuntimeDO`), loading the runtime halves the same way.
_Avoid_: Fragment DO for an instance (an instance is an object of the supervisor class).

**Code id**: the name under which a supervisor loads code: `<fragment id>@<server hash>` for a
fragment instance, `runtime@<repository version>` for an app runtime. A new code id restarts the
facet on the new code; its storage stays.

**Repository version**: the set of archive hashes an app runtime has installed; installing,
upgrading or removing a fragment makes a new one.
_Avoid_: catalog version (the catalog is the host's list of available fragments).

**Fragment host**: the multi-project runtime on a CellB host (browser or server) that loads the
server halves of all enabled fragments side by side and wires them together; Cloudflare has none.
_Avoid_: container, plugin host (Theia's, a different thing).

**Home**: the one host where an app runtime and all its fragment instances live and keep their
data; every device that uses the app runtime routes to it.
_Avoid_: origin (a browser term), owner.

**Route table**: the user's mapping from app runtimes to their homes; app runtimes not listed are
at home on the local host.
_Avoid_: registry, placement map.

**Command**: a named, typed operation a fragment offers, with its input, output and errors; the one
representation behind bus calls, agent tools, HTTP endpoints and MCP.
_Avoid_: action, endpoint, tool (each is one exposure of a command).

**Declared error**: an error a command lists in its contract, by code and with a schema for its
data; callers see its code, its data and a translated message. Any other failure reaches callers
as `internal`.
_Avoid_: exception, error type.

**Change token**: a typed key under which an adapter announces that something it serves changed,
for views and other adapters in the same runtime to follow.
_Avoid_: event (the server part's own events), signal.

**Exposure**: one way a command is offered beyond the internal bus: to agents as a tool, over HTTP,
through MCP, or to the task queue; each is chosen per command.
_Avoid_: export, publish.

**Handler**: the code that answers a command when it is called.
_Avoid_: listener (the substrate's word), processor (that serves tasks).

**Task**: a durable message asking for work, published under a subject; the sender does not wait,
and may ask for a reply. A command call is not a task: its caller waits for the result.
_Avoid_: job, message, request.

**Subscription**: a named, durable interest in the tasks published under matching subjects; each
matching task is delivered to it at least once.
_Avoid_: listener, consumer, queue.

**Lease**: a time-limited, renewable hold on one task by one subscription's processor; it expires
if not renewed, and the task is delivered again.
_Avoid_: lock, claim (the act of taking one).

**Processor**: the work that serves a subscription's tasks, one lease at a time, with cancellation
and progress; a command's handler can be one.
_Avoid_: executor (in the AI harness, where session code runs), worker, handler.

**Job**: long work a command starts that outlives the page: a Workflow instance started through the
platform, with its starter, progress, log and cancel, listed in the app runtime's job index
([jobs-as-workflows](subjects/platform/adr/2026-12-18-jobs-as-workflows.md)). Until 2026-12-18 it
meant one attempt to process a task under a lease.
_Avoid_: task, run (an FSM process's), workflow (the code a job runs).

**Workflow**: Cloudflare's durable program model: a `WorkflowEntrypoint` whose `run(event, step)` is
made of workflow steps; one run of it is a workflow instance. workerd and CellB run it with workerd's
engine, Cloudflare with its own; each stores every completed step's result and replays `run()` to
resume.
_Avoid_: FSM process, pipeline.

**Workflow step**: one durable unit of a workflow (`step.do`, `step.sleep`, `step.waitForEvent`);
its result is stored once it completes. It runs at least once, so it must be safe to run twice.
_Avoid_: task, step (alone: an FSM run's).

**Script**: a program a fragment ships for a host to run as an operating-system process. No host
runs scripts since `host-jobs.node` was deleted; a later runner would serve a workflow step.
_Avoid_: task.

**FSM process**: a process of the FSM process engine built on `@statewalker/fsm`: a chart of
states with the code that gives it behaviour, run, recorded and debugged. Its terms (run,
instance, step, trigger, input request, ...) live in
[statewalker-fsm's `GLOSSARY.md`](https://github.com/statewalker/statewalker-fsm/blob/protos/GLOSSARY.md);
root documents write "FSM process", never "process" alone, and never use Task, Job, Handler, Script or
Session for its concepts.
_Avoid_: process (alone: the `process` subject, or an operating-system process), workflow.

## Product

**StateWalker**: the open technology blocks of the ecosystem (CellB, the platform, the AI harness,
VCS, HTTPeers, files, data, search, sites), published MIT under `github.com/statewalker`.
_Avoid_: StateWalker for the applications or the commercial offer (that is SandClaw).

**SandClaw**: the open-source applications assembled on the platform from StateWalker's blocks,
under `github.com/sandclaw-ai`, and the brand that sells managed services and on-premise packages.
_Avoid_: Sandclaw (spelling), product (say the application's name or the offer).

**Managed service**: a pre-configured, domain-specific service that SandClaw runs for a customer,
such as storage, a git server, an HTTPeers relay or hub, model access, telemetry or identity.
_Avoid_: hosted service (Host already names where server halves run), SaaS.

**On-premise package**: the same set of managed services, configured to install on the customer's
own machines.
_Avoid_: self-hosted edition, distribution.

**Showcase site**: a thematic site that presents blocks, applications or prototypes to developers
and measures their interest; there are three, one for each.
_Avoid_: landing page, project site (a block's documentation site, above).

**Prototype**: a browser-only application shown on a showcase site to test developers' interest,
before any promotion.
_Avoid_: demo (a deployed app a project site links to, above), POC.

**Promotion**: the decision, made on measured interest, to develop a prototype or block in the open
and package it as a SandClaw offer.
_Avoid_: graduation, launch.
