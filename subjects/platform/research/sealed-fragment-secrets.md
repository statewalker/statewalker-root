# Can fragment secrets reach server halves on Node, wrangler and celld without being stored in clear?

Research for statewalker/statewalker-platform#103 and statewalker/statewalker-platform#111,
2026-12-04. The question came up when both tickets stopped on "secrets must never be written to
disk". The human asked to compare with the vault of the Theia-based sandbox applications.

## Sources

- **statewalker-shell-theia** at `main` (2026-12-04): `packages/theia-secret-vault` (README,
  `src/common/secret-vault.ts`, `vault-key-store.ts`), and its user `theia-files-mounts` (S3 keys).
- **statewalker-platform** at `97847bf` (`main` before the change): `fragments/system.profile/src/vault.ts`
  and `secrets.ts`, `apps/notes/scripts/launch.mjs`, `apps/notes/src/fragment-servers.ts`.
- **The implementation**: statewalker/statewalker-platform#143 (branch
  `claude/platform-secrets-103-111`, at `ca20de7` when this note was written):
  `apps/notes/scripts/sealed-vars.mjs`, `launch.mjs`, `placement.mjs`, `src/server-secrets.ts` and
  `tests/secrets.e2e.test.ts`. Until that pull request merges, sealed vars is not on `main`.
- **@statewalker/cellb 0.21.1** as installed: `dist/project/node-load.js`, `fragment-host.js`,
  `wrangler.js`.
- **wrangler 4.166.0** as installed: `getVarsForDev` and `loadDotEnv` in `wrangler-dist/cli.js`.
- **celld 0.6.3** (CI's version): `celld dev --help`, and an experiment (below).

Statements marked **(inference)** are this note's own reasoning, not a source's claim.

## The Theia vault

`theia-secret-vault` replaces browser-only Theia's `KeyStoreService` stub, which drops every secret.
It uses envelope encryption, and nothing in its folder of a `FilesApi` is in clear:

- `vault.key.json` holds a random AES-GCM-256 **data key**, wrapped by a **password key** (PBKDF2,
  SHA-256, 600 000 iterations, random salt).
- `secrets.json` holds the whole map of secrets as one AES-GCM ciphertext, with a fresh IV on every
  write. The vault's random `id` is the additional data, so a file swapped in from another vault
  fails to decrypt and is reported, never emptied.
- Once unlocked, the data key is held **non-extractable**: page code can use it but never read it.
  "Remember on this device" keeps the password key, non-extractable, in IndexedDB, never the
  password text.
- Writes re-read the file and run one at a time, in a tab and across tabs (Web Locks).
- What it says it does not protect against: any script on the origin can ask an unlocked vault to
  decrypt. At rest, without the password or a remembered key, the secrets cannot be read.

## The platform already has the same vault

system.profile's vault (`vault.ts`) follows the same design. Its header says so ("after sandclaw's
`SecretVault`"): a random AES-GCM data key seals the secrets in the profile, wrapped by a PBKDF2
password key and by one key per passkey (WebAuthn PRF). A remembered data key is kept
non-extractable in IndexedDB, and changes run under Web Locks. `FragmentSecrets.bindings(id)` gives
the host a fragment's own declared values, and gives nothing while the vault is locked.

So the secrets are already encrypted at rest in the page. What #103 and #111 lacked was the last
hop: from the page to a server half that runs outside the page.

## Why the last hop wrote secrets to disk

Every server runtime takes its env vars from files it writes or keeps:

- **CellB on Node** reads vars only from the project's `wrangler.jsonc` `vars` (`loadTimeEnv`). A
  project given as a `FilesApi` source folder is first copied out to `os.tmpdir()/cellb-project-*`
  for esbuild (`copyOut`, `node-load.js:190`), and kept there until the project closes. So the
  triage's in-memory overlay would have left the secrets in clear under `/tmp`. The fragment host
  refuses built folders.
- **wrangler** reads vars from the config, `.dev.vars`, `.env` files, or `--var` on the command
  line. It reads them from the process environment only for names declared in `secrets.required`,
  or for every variable with `CLOUDFLARE_INCLUDE_PROCESS_ENV`.
- **celld 0.6.3** takes vars from the config or a `.dev.vars` beside it (`CELLD_VARS_FILE` was
  removed). Experiment: a var given only through a `.dev.vars` named pipe, never a file, was found
  in clear in `<project>/.celld/dev/objects.sqlite3`, in the deployment's bindings. The launch's
  `LAUNCH_SECRET` is kept there today in the same way.

## Answer: the vault's envelope, applied to the last hop ("sealed vars")

Built in statewalker/statewalker-platform#143 (`apps/notes/scripts/sealed-vars.mjs`).

The Theia vault's idea fits: what is stored is ciphertext, and the key lives only in the memory of
whoever must read it. For the last hop:

- The launcher holds one random AES-GCM-256 key per fragment, in memory only, for its lifetime. It
  is never a var, a file, a command-line argument or a log line.
- Each secret becomes a var `sealed:v1:<iv>:<ciphertext>`. Its additional data is
  `<fragment id>\0<name>`, so a sealed value moved to another name or fragment does not open, as
  the Theia vault binds `secrets.json` to its `id`. Every seal uses a fresh IV.
- The server half runs from a generated project: the source's config with `main` replaced by a
  generated `entry.mjs`, plus the sealed vars. The entry imports the fragment's module and
  subclasses its Durable Object classes and its default handler. Using the key the launcher puts
  on every forwarded request (`x-launch-key`), it opens the sealed vars and gives the fragment's
  code an ordinary env. The header is taken off before a Durable Object's `fetch` sees it, and the
  launcher replaces any `x-launch-key` sent from outside.
- What any runtime writes (CellB's project folder, wrangler's config, celld's state database) holds
  ciphertext only. Once the launcher stops, its keys are gone, and nothing kept can be opened.

The same code serves all three runtimes, and needs no change to cellb, wrangler or celld. Locally,
it passes on `node`, `wrangler` and `celld` in `apps/notes/tests/secrets.e2e.test.ts` (CI's runtime
jobs run it on #143), which also
searches the launch's data folder and every temporary folder it made for the values, and checks
the logs. A mutation that stores the values unsealed makes that check fail.

## Limits

- Like the Theia vault, it protects data at rest, not a running process. The server half holds the
  values in memory, and the key travels on loopback requests. Requests between the launcher and a
  dev server stay on `127.0.0.1` **(inference: the same exposure `LAUNCH_SECRET` has today)**.
- A secret is in the env once a request has reached that isolate. A Durable Object's constructor,
  an alarm, or an RPC call before any request sees none. notes-export reads its key on each
  request. A fragment that reads a secret earlier would need the key delivered another way
  **(inference)**.
- It is the launcher's mechanism (local and CI). On Cloudflare itself, secrets come with
  statewalker-root#266 (Workers secrets).

## Rejected alternatives

- A cellb change (`FragmentHost.add(id, source, { vars })`, or bundling a FilesApi without copying
  it). It is clean for Node, but it needs a lower-layer release first and does not help celld.
- Named pipes for `wrangler.jsonc` / `.dev.vars`. POSIX only, and the launcher blocks if the writer
  dies. It also does not help celld, which persists the value anyway.
- Plain values in wrangler's child environment (`secrets.required`). It works for wrangler alone
  and would leave three mechanisms instead of one.
