// A sketch of what a fragment's declaration would say about its external application
// (statewalker-root#1049, for the ADR of #1040). Types only: nothing here is a kernel API yet.
//
// Rule: a Worker's own wrangler configuration stays the one source of its bindings, Durable Object
// classes, migrations, assets, crons and compatibility flags. The declaration says only what
// that file cannot.

export interface ExternalApplication {
  /** Where the code comes from, pinned. */
  source: { repository: string; revision: string; license: string };
  /** The application's Workers, by a name local to this declaration. */
  workers: Readonly<Record<string, ApplicationWorker>>;
  /** The Worker that gets every outside request, its URL and headers unchanged. */
  ingress: string;
  /** The public address it needs. Always an origin of its own, served from the root.
   * `subdomains`: it also serves `*.<its host>` (what it publishes itself). */
  origin: { subdomains?: true };
  /** Programs that are not Workers. The host starts them, or a setting gives their URL. */
  services?: Readonly<Record<string, SideService>>;
  /** Pages of the application the workbench shows in a frame. */
  frames?: Readonly<Record<string, { path: string; sandbox: string; ancestors: Ancestors }>>;
  /** A path that answers 2xx when the application is up. It should reach the server's code, not
   * only its static files; Cloudflare OS has no such plain HTTP path. */
  health: string;
}

export interface ApplicationWorker {
  /** Its wrangler configuration, in the fragment's package (built, or with its sources). */
  config: string;
  /** Values for its `vars` and secrets. A name left out keeps the configuration's own value. */
  values?: Readonly<Record<string, Value>>;
  /** Bindings added to or replacing the configuration's: another Worker of this application (or
   * itself), or a module of the application that stands in for a product the host lacks. */
  bind?: Readonly<
    Record<
      string,
      {
        worker: string;
        entrypoint?: string;
        props?: Record<string, unknown>;
        /** Live objects (RPC stubs) cross this binding, which not every host allows between
         * separate Workers. */
        stubs?: true;
      }
      | { module: string }
    >
  >;
  /** Bindings it runs without (its configuration's or those of `bind`), and what is lost: the
   * host leaves out those it cannot give. */
  optional?: Readonly<Record<string, string>>;
}

/** Where a value comes from. Never the value of a secret itself. */
export type Value =
  /** Fixed by the fragment's author. */
  | string
  /** One of the fragment's `settings`, which the owner edits. */
  | { setting: string }
  /** A secret the owner gives; `optional`: what is lost without it. */
  | { secret: string; optional?: string }
  /** A random secret the host makes at installation and keeps; the same name is the same value,
   * so two Workers can share one. */
  | { generated: string; bytes?: number; as?: "ed25519-jwk" }
  /** The application's public address, or a path under it. */
  | { origin: "url" | "host"; path?: string }
  /** The address of one of its `services`. */
  | { service: string }
  /** From another fragment's application (one this fragment `requires`): its `url`, or a value the
   * fragments' own code makes there at setup, such as a tenant's token. Two applications may need
   * each other's `url`, so a host gives every address before it starts any of them. */
  | { application: string; value: string };

export interface SideService {
  /** A container image the host may start, where it has an engine. */
  image?: string;
  /** The setting that holds the URL of one that runs elsewhere. A secret it shares with the
   * application must then be the owner's (`{ secret }`), since the host cannot hand it over. */
  url?: string;
  /** What is lost without it. Left out: the application needs it. */
  optional?: string;
}

/** Whether the application lets the workbench frame it: `any` (it sends no framing header), or
 * `blocked` (the host in front of it must name the workbench in `frame-ancestors`). */
export type Ancestors = "any" | "blocked";
