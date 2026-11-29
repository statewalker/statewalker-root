# Can the httpeers server's RustFS give GitHub Actions keyless deploys through web-identity STS?

Research for `statewalker/statewalker-root#474`, 2026-11-29. Statements marked **(inference)** are
this note's own reasoning; **(verified)** marks what was run, not only read. No RustFS server was
started and no GitHub token was exchanged: GitHub mints its tokens only inside a workflow run, so
the end-to-end exchange is untested.

Sources read:
- httpeers at `333faa4` (2026-11-29): `deploy/docker-compose.yml`, `deploy/Caddyfile`,
  `.github/workflows/site.yml`, `site/README.md` (Publishing), `site/scripts/setup-publish-secrets.sh`,
  `tools/publish/`;
- [rustfs/rustfs](https://github.com/rustfs/rustfs) at the tags `1.0.0-rc.5` (`40a2470`,
  2026-09-01), `1.0.0-rc.6` (`5cd5831`, 2026-09-10) and `1.0.7` (`03c8a17`, 2026-11-26), and the
  image tags on [Docker Hub](https://hub.docker.com/r/rustfs/rustfs/tags);
- the [openidconnect](https://crates.io/crates/openidconnect) crate 4.0.1, the version in RustFS
  rc.5's `Cargo.lock`;
- GitHub's live discovery document,
  [`token.actions.githubusercontent.com/.well-known/openid-configuration`](https://token.actions.githubusercontent.com/.well-known/openid-configuration)
  (fetched 2026-11-29), and GitHub's [OIDC reference](https://docs.github.com/en/actions/reference/security/oidc)
  and [OIDC concepts](https://docs.github.com/en/actions/concepts/security/openid-connect);
- AWS's [`AssumeRoleWithWebIdentity`](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRoleWithWebIdentity.html)
  reference; rclone's [S3 backend](https://rclone.org/s3/).

## Answer

- **Not with the pinned version.** The server runs `rustfs/rustfs:v1.0.0-rc.5`. It has an
  `AssumeRoleWithWebIdentity` handler, but it can only register an OIDC provider whose discovery
  document has an `authorization_endpoint`. GitHub's has none, so the provider never registers and
  every exchange fails **(verified)**, §1.
- **Yes from `1.0.0-rc.6` (2026-09-10), so in every stable `1.0.x`** (`1.0.7` is current, image
  2026-11-26). These accept "workload" issuers without browser endpoints when the provider is set
  `RUSTFS_IDENTITY_OPENID_HIDE_FROM_UI=on`, and still check signature, issuer, audience and
  expiry, §2. Upgrading RustFS is the price.
- **Binding claims to a site's prefix** works through RustFS's claim-to-policy mapping: map
  `repository_id` to a policy name (`RUSTFS_IDENTITY_OPENID_CLAIM_NAME=repository_id`, prefix
  `gh-repo-`), and give policy `gh-repo-<id>` the same prefix rights the per-site keys have today.
  A repository with no such policy is refused. Environment, ref and workflow bind through a
  `jwt:sub` condition in that policy **(inference from the source, untested)**, §3.
- **Alternatives if the upgrade is not wanted:** a small exchange endpoint that verifies GitHub's
  token and calls RustFS's signed `AssumeRole` with a session policy (works on rc.5); or keep one
  key per site, as today, §4.

## 1. RustFS `1.0.0-rc.5` (the pinned version)

- The server pins `image: rustfs/rustfs:v1.0.0-rc.5` ("Pinned, never `latest`: this is a release
  candidate", `httpeers/deploy/docker-compose.yml`), with only `RUSTFS_ACCESS_KEY`,
  `RUSTFS_SECRET_KEY`, `RUSTFS_VOLUMES`, `RUSTFS_ADDRESS` and the console off. No OIDC is
  configured. `s3.httpeers.net` is a plain `reverse_proxy rustfs:9000` (`httpeers/deploy/Caddyfile`),
  so an STS `POST /` would reach RustFS unchanged **(inference)**.
- rc.5 has the action: `handle_assume_role_with_web_identity` takes `WebIdentityToken`,
  `DurationSeconds` (clamped to 900–43,200 s, default 3,600), an optional `Policy`, and needs no
  SigV4; `POST /` is let through unauthenticated for it
  ([`rustfs/src/admin/handlers/sts.rs`](https://github.com/rustfs/rustfs/blob/1.0.0-rc.5/rustfs/src/admin/handlers/sts.rs),
  [`rustfs/src/admin/router.rs`](https://github.com/rustfs/rustfs/blob/1.0.0-rc.5/rustfs/src/admin/router.rs)).
  The response is AWS's XML shape, so AWS SDKs and a `curl` parse it.
- It verifies the token against a configured provider found by the token's `iss`
  (`verify_web_identity_token` in
  [`crates/iam/src/oidc.rs`](https://github.com/rustfs/rustfs/blob/1.0.0-rc.5/crates/iam/src/oidc.rs)).
  The provider's metadata is parsed into openidconnect's `ProviderMetadataWithLogout`, whose
  `authorization_endpoint` is a required field in openidconnect 4.0.1 (`src/discovery/mod.rs`).
- GitHub's discovery document has `issuer`, `jwks_uri`, `subject_types_supported`,
  `response_types_supported: ["id_token"]`, `claims_supported`,
  `id_token_signing_alg_values_supported: ["RS256"]` and `scopes_supported`, and no
  `authorization_endpoint` (fetched 2026-11-29).
- **(verified)** Deserializing that document with openidconnect 4.0.1 into
  `ProviderMetadataWithLogout` fails with ``missing field `authorization_endpoint` ``; the same
  document with an `authorization_endpoint` added parses. So on rc.5 GitHub cannot be a provider,
  and an exchange would answer "no OIDC provider configured for issuer" **(inference from the
  code path)**.
- rc.5 also carries the lesson from two advisories (GHSA-5qfg-mf7r-jp3w, GHSA-3473-5353-xhwh):
  `AssumeRoleWithWebIdentity` "was reachable through unauthenticated `POST /` routing and could
  issue temporary credentials from crafted web identity input"
  ([`.agents/skills/security-advisory-lessons/references/advisory-patterns.md`](https://github.com/rustfs/rustfs/blob/1.0.0-rc.5/.agents/skills/security-advisory-lessons/references/advisory-patterns.md)).
  Turning STS on is a new unauthenticated surface, and a reason to run a current version
  **(inference)**.

## 2. RustFS `1.0.0-rc.6` and later: workload issuers

- Commit `c9c6bb7` "fix(oidc): support workload discovery and JWKS negotiation (#7348)",
  2026-09-07, is in `1.0.0-rc.6` and every `1.0.x` (`git tag --contains`). It adds a
  `WorkloadProviderMetadata` path.
- The contract, from
  [`docs/operations/oidc-provider-requirements.md`](https://github.com/rustfs/rustfs/blob/1.0.7/docs/operations/oidc-provider-requirements.md)
  ("STS workload providers") at `1.0.7`: "For workload identity tokens exchanged through
  `AssumeRoleWithWebIdentity`… set `RUSTFS_IDENTITY_OPENID_HIDE_FROM_UI=on`… when discovery omits
  `authorization_endpoint`." Discovery then needs only `issuer`, `jwks_uri` and
  `id_token_signing_alg_values_supported`, all in GitHub's document. "Signature, issuer, audience,
  and expiration verification remain enforced." `RUSTFS_IDENTITY_OPENID_CLIENT_ID` is "the
  intended token audience"; `aud` must contain it or one of `RUSTFS_IDENTITY_OPENID_OTHER_AUDIENCES`.
- So, on `1.0.x`, GitHub's issuer fits the workload contract **(inference: the fields match; not
  run against a server)**. The setting is per provider, in the RustFS environment (the
  `ENV_IDENTITY_OPENID_*` names in
  [`crates/config/src/constants/oidc.rs`](https://github.com/rustfs/rustfs/blob/1.0.7/crates/config/src/constants/oidc.rs)):

  ```
  RUSTFS_IDENTITY_OPENID_ENABLE=on
  RUSTFS_IDENTITY_OPENID_CONFIG_URL=https://token.actions.githubusercontent.com
  RUSTFS_IDENTITY_OPENID_CLIENT_ID=https://s3.httpeers.net   # the audience the workflow asks for
  RUSTFS_IDENTITY_OPENID_HIDE_FROM_UI=on
  RUSTFS_IDENTITY_OPENID_CLAIM_NAME=repository_id
  RUSTFS_IDENTITY_OPENID_CLAIM_PREFIX=gh-repo-
  ```

- Later fixes that matter here, all before `1.0.7`: "recover providers after startup discovery
  failures (#8475)" (a GitHub outage at RustFS start no longer leaves STS off until a restart),
  "revoke STS sessions with a claim-only parent", and inline session policy support (#9614)
  (`git log 1.0.0-rc.5..1.0.7`).
- Upgrading from rc.5 to `1.0.7` is the cost; what changes in the storage format between them was
  not researched. The image tags drop the `v` (`rustfs/rustfs:1.0.7`, Docker Hub, 2026-11-26).

## 3. Binding GitHub claims to a site's prefix

What a GitHub token carries, from GitHub's [OIDC reference](https://docs.github.com/en/actions/reference/security/oidc):
`aud` ("By default, this is the URL of the repository owner… You can set a custom audience"),
`sub`, `repository`, `repository_id`, `repository_owner_id`, `ref`, `environment`, `workflow`,
`job_workflow_ref` and more. `sub` is `repo:ORG/REPO:environment:NAME` for a job with an
environment, `repo:ORG/REPO:ref:refs/heads/BRANCH` otherwise, or `…:pull_request`. Repositories
created after 2026-07-15, or opted in, use the immutable form
`repo:octo-org@123456/octo-repo@456789:ref:refs/heads/main`. The claims in `sub` can be changed
per repository or organization with `include_claim_keys`.

How RustFS turns a verified token into rights (`1.0.7`):
- **Policy names come from claims.** Without a role policy, values of the claim named by
  `CLAIM_NAME` become policy names, each prefixed by `CLAIM_PREFIX`
  (`map_policies_and_groups` in
  [`crates/iam/src/federation/mapper.rs`](https://github.com/rustfs/rustfs/blob/1.0.7/crates/iam/src/federation/mapper.rs)).
  Names must be made of `[A-Za-z0-9_:.-]`, and "login is rejected… when a name from… a separate
  `RUSTFS_IDENTITY_OPENID_CLAIM_NAME` claim… does not exist" (requirements table, row 8;
  `select_oidc_policies` in
  [`rustfs/src/admin/service/federated_identity.rs`](https://github.com/rustfs/rustfs/blob/1.0.7/rustfs/src/admin/service/federated_identity.rs)).
- So `repository` (`statewalker/cellb.dev`, with a `/`) cannot be a policy name; `repository_id`
  can. With the settings above, a token from repository 123 maps to policy `gh-repo-123`. A token
  from any repository without such a policy is refused **(inference from the code and docs)**.
  `repository_id` survives renames and transfers, unlike the name **(inference)**.
- **The audience is not a boundary.** Any workflow on GitHub can ask for any audience
  (`core.getIDToken(audience)`), so `CLIENT_ID` only stops tokens minted for other services; the
  policy-name lookup is the boundary **(inference)**.
- **Policy `gh-repo-<id>`** does not exist yet: it must be created for each repository, with the
  same statements as the policy `site/scripts/setup-publish-secrets.sh` creates today (named after
  the site user): `s3:ListBucket` on `arn:aws:s3:::sites` with `s3:prefix` limited to the site's
  prefixes, and `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` on `sites/<domain>/*`. A
  repository with several sites (cellb.dev and its demo subdomains) lists every prefix in its one
  policy.
- **Environment, ref, workflow.** The issued session keeps `sub` (and `email`,
  `preferred_username`, `groups`, `roles`) as claims, not `environment` or `ref`
  (`build_oidc_token_claims`, same file). At request time string claims become condition values
  under their own name (`rustfs/src/auth.rs`, around line 780), and a `jwt:sub` condition key reads
  the value named `sub` (`KeyName::name` strips `jwt:`, in
  [`crates/policy/src/policy/function/key_name.rs`](https://github.com/rustfs/rustfs/blob/1.0.7/crates/policy/src/policy/function/key_name.rs)).
  So a statement with `"Condition": {"StringEquals": {"jwt:sub":
  "repo:statewalker/cellb.dev:environment:site"}}` should limit writes to jobs in that
  environment **(inference, untested)**. The environment's protection rules on GitHub (deployment
  branches `main`, reviewers) then bind the ref. To bind the workflow too, add `job_workflow_ref`
  to the repository's `sub` with `include_claim_keys` and match it in the same condition
  **(inference)**.
- **In the workflow**: `permissions: id-token: write`, request a token for the audience from
  `ACTIONS_ID_TOKEN_REQUEST_URL`, `POST https://s3.httpeers.net/` with
  `Action=AssumeRoleWithWebIdentity&Version=2011-06-15&WebIdentityToken=…&DurationSeconds=900`,
  and hand the three returned values to rclone (`RCLONE_CONFIG_HTTPEERS_ACCESS_KEY_ID`,
  `…_SECRET_ACCESS_KEY`, `…_SESSION_TOKEN`; rclone's S3 backend has `session_token`,
  [docs](https://rclone.org/s3/#s3-session-token)) **(inference: not run)**. The
  `HTTPEERS_S3_*` secrets of `.github/workflows/site.yml` would go away.

## 4. Alternatives

- **A token-exchange endpoint** (works on rc.5): a small service (beside `sites`, behind Caddy)
  verifies GitHub's token against GitHub's JWKS, looks up `repository_id` (and `sub`) in a table
  of domains, and calls RustFS's SigV4-signed `AssumeRole` (in rc.5's `sts.rs`) with an inline
  session policy limited to that site's prefix, returning the short-lived keys. Full control over
  which claims bind, at the cost of code we own that holds RustFS credentials allowed to mint
  sessions **(inference)**.
- **MinIO's STS.** RustFS's STS copies MinIO's interface (the `jwt:*` condition keys, `CLAIM_NAME`,
  `ROLE_POLICY`), so moving to MinIO would buy nothing over upgrading RustFS **(inference)**. Not
  researched further.
- **Keep one key per site**, as today: `setup-publish-secrets.sh` makes a RustFS user per site
  with a prefix-scoped policy and sets the two repository secrets; rerunning it rotates the key.
  Long-lived, but scoped to one prefix, and it needs no RustFS change. Moving the secrets into a
  protected GitHub environment limits which branches can use them.

## Open

- Whether upgrading RustFS from `1.0.0-rc.5` to `1.0.x` keeps the stored sites as they are, and
  the upgrade steps.
- An end-to-end run on `1.0.7`: a GitHub token exchanged, the `gh-repo-<id>` mapping, a foreign
  repository refused, and the `jwt:sub` condition enforced.
