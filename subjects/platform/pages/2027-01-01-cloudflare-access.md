# Cloudflare Access with CellB and our public keys

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/9DsSNGq43BkZerXt4kse7n), taken 2027-01-01.

Cloudflare Access makes sense for CellB, and it is compatible with our public keys as long as each keeps its own job. Access says which human is at the door (a company account, an email, groups). Our key says which person and device acts inside, and carries the rights. Access cannot replace the keys, and the keys do not need Access.

The CellB part is merged and comes with the next CellB release: [cellb.dev PR 716](https://github.com/statewalker/cellb.dev/pull/716). Nothing is built in the platform.

## How Access works

1. A visitor opens an address that Access protects. Access sends them to a login: Google, GitHub, a company provider, or a code by email.
2. Access then adds a signed token to every request (`Cf-Access-Jwt-Assertion`). It names the application, the person’s email and an end date.
3. The server checks the signature against [the team’s public keys](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/).
4. A Worker on Cloudflare can skip the check and read [`ctx.access.getIdentity()`](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), which gives the email, name and groups.

The server does not have to run on Cloudflare. A Cloudflare Tunnel can put Access in front of a CellB server anywhere.

## What CellB gains

| Case | Before | With PR 716 |
| --- | --- | --- |
| A Worker written for Cloudflare that reads `ctx.access` | Always undefined, so it refuses everybody | Works unchanged |
| A CellB server behind a real Access | Each application had to check the token | CellB checks it, and answers 403 to anybody who goes around Access |
| Local development | No way to pretend to be signed in | The same `access.dev` block as `wrangler dev` |

This is the host’s choice and never the project’s, so a test identity left in a configuration file signs nobody in on a server.

## Is it compatible with our keys?

|  | Cloudflare Access | Our keys |
| --- | --- | --- |
| Identity | An email, in one Cloudflare team | A public key, with a name on the host |
| Who vouches for it | Cloudflare and the login provider | Nobody: the person proves they hold the key |
| What travels | A token that works for whoever holds it, until it ends | A signature on a one-minute challenge, then a one-hour token |
| Narrower rights, for an agent or one workspace | No | Yes |
| Works offline, in a tab, on a private server | No | Yes |
| A person leaves the company | Removed in one place | Each host has to remove the key |

**They run together.** They use different headers, so neither disturbs the other. I ran the platform’s sign-in, device and invite tests through a stand-in for Access: 31 of 32 pass. The last one moves the clock two days ahead, so the Access token had expired and was refused, as it should be.

**Access’s identity must not become ours.** Its user number changes when somebody is removed and added again, and an email can pass to another person. Access lists should go on holding keys.

**Our keys cannot log people in to Access directly.** Access takes outside logins through [OpenID Connect](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/generic-oidc/) or SAML, built around an email. A host of ours could act as such a provider, but that adds a service to run for little gain.

## Problems found

1. **Invite links break on the first visit.** The secret of our invite and device links is after the `#`. In a browser test with an imitation of Access’s redirects, a login page in between lost it, and the login page could also see it. Opening the link again after login works. The secret should be kept before the login, or the invite page left outside Access.
2. **The platform cannot use `ctx.access` once deployed on Cloudflare.** Its Worker has static assets, and Cloudflare [does not pass `ctx.access`](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) to those. It must check the token itself, which also works on every other host.
3. **Protect the address, not the Worker.** Access set on a Worker refuses WebSockets, which our pages need. Access set on a hostname allows them.
4. **A key outlives the company account.** If Access only lets a new browser in once, somebody who leaves keeps a working key. The host has to ask for Access’s token at each hourly sign-in too.
5. **Outside agents and public sites** have no browser login. They need a service token or an exception in Access.

## How to add it to the platform

This is step 4 of [User login and identities](2027-01-01-login-and-identities.md), which comes after safer keys and passkeys.

1. The host names a team and an application in its settings. Without them nothing changes.
2. On a new browser, a valid Access token takes the place of the invite: it gives the person a name, or adds this browser to the name they have. The browser makes its own key, as today.
3. Each sign-in asks for both the key and a current Access token. Somebody removed from the company loses entry when their Access token and our one-hour token end.
4. Access’s groups become teams in our tokens.

I would start it when a company wants to use a host. Until then, a private host can already stand behind Access with PR 716 and no change to the platform, if people open their invite link a second time after the login.

## What was not tested

Nothing ran behind a real Access account. The tests use a stand-in for Cloudflare’s servers, and the shape of `ctx.access` was compared with `wrangler dev`. A real test needs a Zero Trust team name, an application and a tunnel to a CellB server.
