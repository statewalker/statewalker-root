// The four applications Mikhail named, declared with application.ts. `config` paths are those of
// each upstream repository, so that check.ts can compare them with the real files.
import type { ExternalApplication } from "./application.ts";

// Cloudflare OS's connectors, by binding: what is lost where they cannot run.
const CONNECTORS = {
  GATEKEEPER_CONTEXT: "the Context Library connector",
  GATEKEEPER_SCHEDULER: "the Scheduled Tasks connector",
  GATEKEEPER_GITHUB: "the GitHub connector",
};
const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups";

export const emdash: ExternalApplication = {
  source: {
    repository: "https://github.com/statewalker/cellb.dev",
    revision: "a94875e",
    license: "MIT",
  },
  workers: {
    site: {
      config: "examples/emdash/wrangler.jsonc",
      values: { EMDASH_SITE_URL: { origin: "url" } },
    },
  },
  ingress: "site",
  origin: {},
  frames: { admin: { path: "/_emdash/admin", sandbox: SANDBOX, ancestors: "blocked" } },
  health: "/_emdash/api/setup/status",
};

export const camelrun: ExternalApplication = {
  source: {
    repository: "https://github.com/qaml-ai/run",
    revision: "d781d273a680089336f0313880bb8614bf7fb1f3",
    license: "MIT",
  },
  workers: {
    api: {
      config: "v2/self-host/wrangler.celld.jsonc",
      values: {
        ADMIN_SECRET: { generated: "admin" },
        VAULT_SECRET: { generated: "vault" },
        DEFAULT_MODEL: { setting: "defaultModel" },
        TOOL_IDENTITY_PRIVATE_JWK: { generated: "tool-identity", as: "ed25519-jwk" },
        TOOL_IDENTITY_ISSUER: { origin: "url", path: "/v2" },
        BROWSER_CDP_URL: { service: "browser" },
        BRAVE_SEARCH_API_KEY: { secret: "braveSearchKey", optional: "web search" },
      },
      // Its configuration names its own script; the host knows this Worker by another name.
      bind: {
        AI: { worker: "api", entrypoint: "AiShim" },
        BROWSER: { worker: "api", entrypoint: "BrowserShim" },
      },
      // `bash` from an external daemon instead needs three other values (CAMELFS_BACKEND, _URL and
      // _SIGNING_KEY): a second variant, which this shape does not express.
      optional: { CAMELFS_CONTAINER_DO: "bash" },
    },
  },
  ingress: "api",
  origin: {},
  services: {
    browser: { url: "browserCdpUrl", optional: "browser tools" },
  },
  health: "/v2/health",
};

export const cloudflareOs: ExternalApplication = {
  source: {
    repository: "https://github.com/cloudflare/cloudflare-os",
    revision: "d66b51e",
    license: "Apache-2.0",
  },
  workers: {
    router: {
      config: "packages/router/wrangler.jsonc",
      bind: {
        WORKSHOP_BACKEND: { worker: "backend" },
        GATEKEEPER_CONTEXT: { worker: "context" },
        GATEKEEPER_SCHEDULER: { worker: "scheduler" },
        GATEKEEPER_GITHUB: { worker: "github" },
      },
      optional: CONNECTORS,
    },
    backend: {
      config: "packages/workshop-backend/wrangler.jsonc",
      values: {
        PUBLIC_BASE_URL: { origin: "url" },
        ADMINS: { setting: "admins" },
        // The three together, or none.
        CF_AI_GATEWAY: { setting: "aiGateway" },
        CF_AI_GATEWAY_ACCOUNT_ID: { setting: "aiGatewayAccount" },
        CF_AI_GATEWAY_API_TOKEN: { secret: "aiGatewayToken", optional: "Cloudflare's models" },
      },
      // Not in its configuration: its own deploy scripts add these.
      bind: {
        GATEKEEPER_CONTEXT: {
          worker: "context",
          entrypoint: "GatekeeperVendor",
          props: { sharingDomain: "default" },
          stubs: true,
        },
        GATEKEEPER_SCHEDULER: {
          worker: "scheduler",
          entrypoint: "GatekeeperVendor",
          stubs: true,
        },
        GATEKEEPER_GITHUB: { worker: "github", entrypoint: "GatekeeperVendor", stubs: true },
      },
      optional: { ...CONNECTORS, BROWSER: "exporting a gadget to PDF" },
    },
    context: {
      config: "packages/gatekeeper-context/wrangler.jsonc",
      values: { BASE_URL: { origin: "url", path: "/gatekeeper/context" } },
    },
    scheduler: {
      config: "packages/gatekeeper-scheduler/wrangler.jsonc",
      values: { BASE_URL: { origin: "url", path: "/gatekeeper/scheduler" } },
    },
    github: {
      config: "packages/gatekeeper-github/wrangler.jsonc",
      values: {
        BASE_URL: { origin: "url", path: "/gatekeeper/github" },
        CLIENT_ID: { secret: "githubClientId", optional: "GitHub" },
        CLIENT_SECRET: { secret: "githubClientSecret", optional: "GitHub" },
      },
    },
  },
  ingress: "router",
  origin: {},
  frames: { workshop: { path: "/", sandbox: SANDBOX, ancestors: "any" } },
  health: "/",
};

// As #1048 ran it. Its self-host build is generated from `wrangler.jsonc`, which is named here so
// that check.ts can read it.
export const camelai: ExternalApplication = {
  source: {
    repository: "https://github.com/qaml-ai/camelAI",
    revision: "9af7ab6",
    license: "MIT",
  },
  workers: {
    app: {
      config: "wrangler.jsonc",
      values: {
        TOKEN_SIGNING_SECRET: { generated: "token-signing" },
        INTEGRATION_SECRET_KEY: { generated: "integrations" },
        DO_RPC_CAPABILITY_KEY: { generated: "do-rpc" },
        ADMIN_API_KEY: { generated: "admin" },
        LOCAL_ARTIFACTS_SECRET: { secret: "artifactsSecret" },
        WORKER_BASE_URL: { origin: "url" },
        LOCAL_ARTIFACTS_BASE_URL: { service: "artifacts" },
        SELFHOST_AI_PROVIDER: { setting: "aiProvider" },
        SELFHOST_AI_BASE_URL: { setting: "aiBaseUrl" },
        SELFHOST_AI_MODEL: { setting: "aiModel" },
        SELFHOST_AI_API_KEY: { secret: "aiKey" },
        // CamelRun's address itself is fixed in camelAI's code: the build has to replace it.
        AGENT_RUNTIME_V2_TENANT: { application: "com.camelai.run", value: "tenant" },
        AGENT_RUNTIME_V2_API_TOKEN: { application: "com.camelai.run", value: "apiToken" },
        AGENT_RUNTIME_V2_EVENTS_WEBHOOK_SECRET: {
          application: "com.camelai.run",
          value: "webhookSecret",
        },
      },
      bind: {
        WORKER_SELF_REFERENCE: { worker: "app" },
        AI: { module: "infra/selfhost/ai-binding.worker.js" },
        ARTIFACTS: { module: "infra/selfhost/artifacts-binding.worker.js" },
      },
      optional: {
        DISPATCHER: "serving published apps",
        DISCORD_BRIDGE: "the Discord channel",
        BROWSER: "screenshots of published apps",
        EMAIL: "sending email",
        ERROR_ANALYTICS: "error metrics",
        OBSERVABILITY_EVENTS: "usage metrics",
        PROJECT_BUILD_SANDBOX: "building apps",
        ANALYSIS_SANDBOX: "Python data analysis",
        DB_QUERY_SANDBOX: "queries on outside databases",
      },
    },
  },
  ingress: "app",
  origin: { subdomains: true },
  services: { artifacts: { url: "artifactsUrl" } },
  frames: { workspace: { path: "/", sandbox: SANDBOX, ancestors: "blocked" } },
  health: "/api/selfhost/health",
};
