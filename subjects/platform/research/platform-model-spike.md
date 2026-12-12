# Platform model spike: the model under test

**Question:** can the platform as described below run as one small model, unchanged on workerd
and CellB, replacing the adapter mechanisms, porcelain designs, fragment formats and
runtime/profile pieces now spread over statewalker-platform, statewalker-shared and this
repository's research?

**Answer:** yes, as a throwaway prototype. The verdicts are on the spike ticket,
statewalker/statewalker-root#747. The code, how to run it and the map of what it consolidates are
on statewalker-platform branch
[`prototype/platform-model`](https://github.com/statewalker/statewalker-platform/tree/prototype/platform-model/prototypes/platform-model)
([README](https://github.com/statewalker/statewalker-platform/blob/prototype/platform-model/prototypes/platform-model/README.md),
[NOTES.md](https://github.com/statewalker/statewalker-platform/blob/prototype/platform-model/prototypes/platform-model/NOTES.md)).

The rest of this note is the human's description of the model, kept as written, typos included.
It is the input the prototype was built against, so it is not corrected here.

---

## Platform (the human's note, 2026-12-12)

Platform is based on Durable Objects executed by Cloudflare Workers (workerd.dev, cellb.dev).

Individual functionalities are implementedv in their own packages / libraries etc. 
The plateform is designed around Workers and Durable Objects, allowing to implement a distributed system, with multiple instances of the same functionality running in different DOs.
So the same application could be running in multiple DOs by different users at the same time, each one with its own state and configuration.

Each fragment (plugin / feature in Eclipse world) is implemented as a Durable Object.
The application runtime is also a Durable Object, maintaining the state of a running application, including its workspaces / projects / resources.
Fragments contribute dynamically new functionality to the runtime by registring workspace/project/resource adapters.

### Profile
Owner (user) profile is a Durable Object, containing user's settings and vaults

* Settings are key/value storage for user's settings, such as preferred model, default workflow, etc.
* Vault - a vault is an encrypted storage for user's variables and secrets.

Values for settings and vaults could be stored in DO DB or kv-storage

### Application

Application is a template, defining references to
* App Fragments, composing an application; App Fragments reference all instsallable packages
* Brandings / themes / configurations

## Application Fragment

Application Fragment is an installable unit.
Each Application Fragment is managed by a Durable Object (or a DO Fragment), defining a specific feature or functionality of an application.

It contains client / server parts. The server part is a normal DO, while the client part is a static asset bundle (HTML, JS, CSS) that can be served to the user. Each fragment can have its own configuration and settings.

### Workspace

Workspace / Projects / Resources are adaptable units, allowing to add dynamic functionality to the runtime. 
They allow to resolve projects / resources by URIs. 
The same resource (one URI) could have multiple representations, implemented via adapters. For example, a file resource could be represented as a text file, a PDF file, or an image file, depending on the adapter used to access it.

Adapters are registered by fragments and allow to add dynamic functionality to the runtime.

Workspaces are independent from Durable Objects / Workers etc. But they are used by the Application Runtime and Application Fragments to provide a consistent way to access and manage resources.

### Application Runtime

Application Runtime is a Durable Object, maintaining the state of a running application, including its workflows, agents, and other runtime data.

Each runtime has references to:
* Owner profile - DO starting this application runtime
* Application - it references to the template, from which this runtime was instantiated
* Workspace - a runtime configuration referencing projects, resources etc; it contains adapters, registered by fragments and allowing to add dynamic functionality to the runtime. By default the Application Runtime registers adapters, allowing to access to the user's profile, settings / preferences, vault etc.
* Fragments - references to Fragment DOs; 

## AppFragment Class

Some of fragments may inherit from the AppFragment class. 

AppFragment class allows to inject adapters in the Application Runtime Workspace / Projects / Resources. 
For example a Files Fragment may inject a Files Adapter, allowing to access to the user's files in the runtime. A Chat Fragment may inject a Chat Adapter, allowing to access to the user's chat history in the runtime. A Workflow Fragment may inject a Workflow Adapter, allowing to access to the user's workflows in the runtime.



### Scenarios

I would like to implement an app, running on Workerd and CellB (browser+Nodejs). It should have:
* A profile DO, managing user's settings and vaults
* Application runtime:
  - It instantiates workspace / projects / resources.
  - Registers a composite FilesApi adapter with a temporary in-memory FilesApi implementation; external fragments should be able tocontribute / plug their FilesApi via adapters (ex: s3, OPFS/FilesAccessAPI, gdrive, dropbox, etc.)
  - Registers resources adapters, allowing to read/write text files, JSON, CSV, images, using the resources's mime types. External fragments should allow to contribute resource adapters to deal with other mime types (ex: PDF, DOCX, XLSX, etc.)
  - Registers automatically the current user's info, his settings and vault as workspace adapters. 
  - Registers commands, allowing to manipulate resources
* Browser Files Fragment - it should allow to activate the Local File System Access API and OPFS
* S3 Files Fragment - it should allow to add/remove/connect external s3 buckets to the runtime. It should use workspace adapters for vaults and settings to store and use buckets URLs and credentials.
* Nodejs Files Fragment - it should allow to add/remove/connect external filesystems to the runtime.
* Notebook Fragment - it should allow to create and manage notebooks, allowing to read/write Markdown files. It should contribute a resource adapter allowing to manipulate notebook files as Portable Text.

## Issues to solve

How to contribute runtime (in-memory) adapters (like Portable Text AST) to workspaces / projects / resources? These adapters should be contributed by fragments, but they should be available to the runtime and other fragments.
Maybe it make sense to split contributions like in Theia - there are internal (run-time) plugins, having access to in-memory objects and using the internal Theia API, and VSCode compatible plugins, having a strict splitting to server and client parts, communicating via RPC. The Fragment DOs with client/server parts looks more like VSCode plugins. But the AppFragment class mentioned above suppose to register run-time in-memory adapters. 
A possible approach is to implement JS Proxies, allowing to delegate calls from one DO to another (implementing an adapter). 
This requires exploration and experimentation. The goal is to have a consistent way to contribute adapters to the runtime, allowing to add dynamic functionality to the runtime, without having to modify the runtime itself.

Unclear:
* UI and A2UI - how fragments define their UI and how they contribute to the runtime UI. 
* 