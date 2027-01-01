# User login and identities: the platform, EmDash and Cloudflare OS

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/HH3qZrrL5oEJsJsRisWZvf), taken 2027-01-01.

The platform signs people in with a key kept in their browser, and stores no password and no email. That base is sound and worth keeping. It lacks three things the other two have: an easy way back in after losing the browser, sign-in through a company or Google account, and a place to see and block people.

The main proposal is to add **passkeys** (from EmDash) and **sign-in providers** (from both) as further ways to prove who you are, on top of the existing key. Nothing about access lists, roles or tokens has to change for that.

## How the platform does it today

**Who a person is.** A name on the host (`alice`) and a public key. Access lists and path rules hold the key, never the name ([principals](https://github.com/statewalker/statewalker-platform/blob/3e3acf1935bd7b0d9dd3584f7965d2fc6e96f43c/packages/core.sdk/src/access/levels.ts)).

**How they log in**

1. The host’s keeper, or a workspace owner where the host allows it, makes a link that works once. It gives a name, and for an owner’s invite also a role.
2. The person opens it. Their browser makes an Ed25519 key pair and takes the name.
3. From then on the page signs in by itself: it signs a one-minute challenge, and the host answers with a session token for one hour ([sign-in code](https://github.com/statewalker/statewalker-platform/blob/3e3acf1935bd7b0d9dd3584f7965d2fc6e96f43c/packages/core.host/src/edge/sign-in.ts)).
4. To add another device, they open a link from the first one, compare six digits on both screens and say yes on both. A name can have up to 20 devices.

**Where things are stored**

| What | Where |
| --- | --- |
| Private key | The browser’s IndexedDB. The page can sign with it but cannot read it out |
| Name, public keys of the devices, last sign-ins, personal settings | One Durable Object per user on the host, the [profile](https://github.com/statewalker/statewalker-platform/blob/3e3acf1935bd7b0d9dd3584f7965d2fc6e96f43c/packages/core.host/src/profile-cell.ts) |
| The person’s secrets (vault) | The same profile, encrypted. Only the browser can open it, with a password or a passkey |
| Who may open a workspace, and its path rules | That workspace’s own Durable Object |
| Session token | The page’s memory only. It is a Biscuit token signed by the host and narrowed to one workspace before the workspace sees it |
| The host’s signing key | A secret of the deployment (`AUTH_SECRET_KEY`) |

**The applications have no login of their own.** Notes, Files, Code studio and the others use the host’s sign-in, so one name opens all applications of one host. An application running in the browser tab needs no login. Visitors of a public site need no account: the site is open to everyone or to people with a secret link.

## The three compared

|  | The platform | EmDash | Cloudflare OS |
| --- | --- | --- | --- |
| A person is | A public key, with a name on the host | A database row with a unique email | An email or a username, which names their Durable Object |
| Login | Key in the browser, after an invite | Passkey first. Also Google, GitHub, Microsoft, Bluesky accounts, an emailed link | Username and password by default. Also Google, GitHub, Cloudflare |
| Company sign-in | None | Cloudflare Access, with groups mapped to roles | Cloudflare Access |
| Where users are stored | One Durable Object per user | SQL tables of the site | One Durable Object per user, plus a directory object |
| Session | One-hour signed token in memory | Cookie that scripts of other subdomains cannot set, user record read at each request | Token in `localStorage`; no expiry is set for browser sessions |
| Lost device | Another device, or a recovery link from the keeper | Another passkey, or an emailed link | Sign in again with the password or provider |
| New people | Invite link | Invite, or anyone from an allowed email domain | Open sign-up, which an admin can close |
| Managing people | No screen for the whole host | List, roles, disable a user | List, activity, audit of what admins looked at |
| Outside agents | Decided, not built | OAuth and personal tokens with scopes | Command line for admins only |

EmDash’s facts come from its [authentication guide](https://github.com/emdash-cms/emdash/blob/510a0c13bae162b2b9d379a23542c8d35fe1f54c/docs/src/content/docs/guides/authentication.mdx) and code. Those of Cloudflare OS come from [its sign-in notes](https://github.com/cloudflare/cloudflare-os/blob/f348329877d85e98087aa80f5ff984f1d20b2b67/docs/oauth-signin.md), [admin notes](https://github.com/cloudflare/cloudflare-os/blob/f348329877d85e98087aa80f5ff984f1d20b2b67/docs/admin-access.md) and code.

## What is already better in the platform

- **Nothing to steal on the server.** There are only public keys there, no password hashes.
- **Tokens are narrow.** A workspace, or a fragment installed in it, gets a token that works nowhere else. An agent gets one that can only do less than its person.
- **Each device can be removed by itself**, and it then loses access within the hour.
- **It works without the internet or a third party**: on a laptop, in a tab, on a private server.

## Weak points found

1. **The only key can disappear.** A browser may clear a site’s storage by itself. [Safari does this](https://webkit.org/?p=14403) for sites that have not been used for some time, unless storage is marked persistent. The platform asks for that mark only from a button in the settings, not when the key is made.
2. **Recovery loses what others shared.** With a recovery link the person keeps their own workspaces, but everybody else has to share theirs again, because access lists hold the old key. This was deliberate: the keeper may be giving the name to somebody else.
3. **Nobody can be blocked on the whole host.** The keeper has no list of people, and can only act workspace by workspace.
4. **Teams exist in access lists, but nothing fills them.** The sign-in never puts a team in a token ([platform#639](https://github.com/statewalker/statewalker-platform/issues/639) has part of this).
5. **A fifth point**, not fixed yet, is on the live page only.

These come from reading the code. I did not attack a running server.

## What to adapt

The common idea: today only “another of your devices” can let a new browser in. Let a passkey or a company account do the same. The new browser still gets its own key, so daily use stays silent and the rest of the platform does not notice.

| Step | Taken from | What changes for people | Size |
| --- | --- | --- | --- |
| 1. Keep the key safe | Our own gap | The browser is asked to keep the key when it is made. The page suggests a second device or a passkey. Recovery offers “same person, new browser”, which keeps what was shared | Small |
| 2. Passkeys | EmDash | “Sign in with a passkey” on any device that syncs them, and no keeper needed after a loss. The same passkey can open the vault, which already supports one | Medium |
| 3. People screen for the keeper | Both | List of people, last sign-in, block somebody and end their sessions, limits on sign-in attempts | Medium |
| 4. Sign-in providers | Both | Cloudflare Access first, then Google, GitHub and Microsoft. Allowed email domains replace single invites, and company groups become teams | Large |
| 5. OAuth for outside agents | EmDash has it working | Claude or an IDE connects by itself. Already decided in [root#932](https://github.com/statewalker/statewalker-root/issues/932); EmDash is a useful reference | Already planned |

I recommend this order. Steps 1 and 2 help everybody, including private servers. Step 4 matters once a company wants to use a host, and would move up if you have one in view.

### Rules to copy with them

- A passkey belongs to one domain. EmDash has a one-time link that carries your sign-in to a new domain; we need the same for moving a host.
- Link a provider’s account by its own account number. Trust an email only when the provider has verified it, as EmDash does for Microsoft.
- Keep the last way in: no removal of the last device or passkey, and no blocking of the last keeper.
- Check Access’s signed token on each request to sign in, with its audience and issuer, as both do.

## What not to adapt

- **Passwords** (Cloudflare OS). They would bring back hashes, resets and phishing.
- **Email as the identity** (both). Addresses change and get reassigned. Keep the key, and attach the email to it as one way in.
- **Session tokens in `localStorage`** (Cloudflare OS). Any script on the page can copy them, and ours stay in memory.
- **Access as the only way in** (EmDash’s Access mode switches everything else off). Here it should be one option among others.
- **Emailed links**, for now. They need a mail service on each host. Passkeys cover most of the need.

## Open question

The same person has a different key on each host, so what is shared with them on one host does not follow them to another. EmDash offers Bluesky accounts as an identity that does. This can wait until applications really move between hosts.

## Versions read

Platform `3e3acf1`, EmDash `510a0c1` (the open source CMS, [emdash-cms/emdash](https://github.com/emdash-cms/emdash)), Cloudflare OS `f348329`.
