# First visit with a passkey: set up a server and invite people from the app

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/5x8jGvy3UmwKnZH9VCm7bk), taken 2027-01-01. Tickets: #1332.

Yes, we can have EmDash’s first visit: open the page, give a name, create a passkey, and you own the server. Passkeys (WebAuthn) are already in the platform. What is missing is the way in for the first person, and a screen to invite the others.

The proposal differs from EmDash in one point: the first visit needs a set-up link that only the person who runs the server can see. Nothing here is built yet.

## Your question about the private key

Yes, each person keeps a private key made as it is now. The browser makes it, and it never leaves that browser. The server receives only the public key, so nobody is sent a private key.

The passkey does not replace it. It is the proof that lets a new browser add a key of its own to your name:

|  | Passkey | Key of the browser |
| --- | --- | --- |
| Kept in | The phone, the computer or a password manager | That browser only |
| Used | When you arrive on a new browser | At each hourly sign-in, without asking you |
| Lost | Use another passkey or a signed-in browser | Sign in with the passkey, and a new key is made |

## What EmDash does at the first visit

1. The admin page shows a set-up wizard: title of the site, email, then a passkey.
2. The first person to finish it becomes the admin.
3. The admin invites others under Users, by email or by copying a link. The link works once, for seven days, and the invited person creates a passkey on that page.

I read its [set-up code](https://github.com/emdash-cms/emdash/blob/main/packages/core/src/astro/routes/api/setup/admin.ts). It makes sure that the browser that starts the wizard also finishes it, and it refuses a second admin. I found no check of who the first visitor is. Whoever opens a new public site first can own it, unless something in front of the site, such as Cloudflare Access, keeps others out.

For us that would be a larger risk. The owner of a kitchen sink can run scripts on the server.

## Proposed first visit

1. **Installing prints a set-up link.** The server also writes it in its log at each start, until somebody has used it. It works once.
2. **You open the link.** The page says “Set up this server” and asks for your name.
3. **You press “Create a passkey”.** The browser makes your private key, then asks for your fingerprint, face or PIN. Where passkeys are not possible, you can continue without one and add it later.
4. **You are in, as the keeper of the server.** The page offers to invite people.

Somebody who opens the address without the link reads that the server is not set up yet, and where its owner finds the link. They can do nothing else.

A server that already has people, such as yours, needs no set-up. One command names an existing person as keeper.

## Proposed invitations

**Settings > People**, for keepers only:

- The list of people, with their last sign-in and the invites that wait.
- **Invite**: a name, and a link to copy and send as you like. No mail service is needed.
- **New link** for somebody who lost their browser and has no passkey.
- **Make Keeper**, and **Block**, which ends a person’s access everywhere on the server within the hour. The last keeper cannot be blocked or removed.

**The invited person** opens the link, sees their name and who invites them, and presses “Create a passkey”. “Continue without a passkey” stays below it.

Inviting somebody to one workspace stays where it is, in View > Share > Team.

## The sign-in page

Today it tells everybody that they need an invite, whatever their case. It would say this instead:

| Who opens it | What they see |
| --- | --- |
| Nobody has set the server up | “This server is not set up yet”, and where the set-up link is |
| Somebody who has a passkey | “Sign In with a Passkey” as the main button |
| Somebody new | “New here? Open the invite link you were sent”, with the field for pasting it below |
| The one who runs the server, locked out | A link to the help page with the command that makes a new link |

## Steps

| Step | What changes | Depends on |
| --- | --- | --- |
| 1. Clearer sign-in page | The texts and the order of the buttons | Nothing |
| 2. Passkey on arrival | The invited person creates it while joining | Nothing |
| 3. Keepers and the set-up link | First visit without an invite command | Your choice below |
| 4. Settings > People | List, invite, new link, block | Step 3 |

Steps 1 and 2 are useful whatever you choose.

## Your choice

**Who becomes the owner of a new server?**

- **Whoever has the set-up link (recommended).** One more copy and paste when installing, and no stranger can take the server.
- **The first visitor, as in EmDash.** Nothing to copy, but between the start and your first visit anybody who finds the address can take it.
- **Keep the invite command.** Only steps 1 and 2 are built, and people are still invited from a terminal.

## Details for the builder

- The set-up link carries a token signed with the host’s key, like an invite but without a name. It stays after `#`, so it does not reach proxies’ logs.
- People, keepers, invites and blocks are kept in one Durable Object of the host. It takes over from the list of names in a file, so Cloudflare gets the same guard as our own server.
- Being a keeper is checked on the server at each of these actions. It gives no access to other people’s workspaces.
- On Cloudflare the deployment command prints the set-up link, because there is no server log to read at hand.
- A public key stays the person of one name for good, as decided when passkeys were added.
