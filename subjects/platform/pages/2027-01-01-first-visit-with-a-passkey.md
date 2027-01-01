# First visit with a passkey: set up a server and invite people from the app

> Jan 1, 2027. Kept copy of [the live page](https://claude.ai/artifact/5x8jGvy3UmwKnZH9VCm7bk), taken 2027-01-01, after the choice was made. Tickets: #1332.

Yes, we can have EmDash’s first visit: open the page, give a name, create a passkey, and you own the server. Passkeys (WebAuthn) are already in the platform. What is missing is the way in for the first person, and a screen to invite the others.

Chosen on January 1, 2027: the first visitor becomes the owner, as in EmDash. A set-up link or a secret code for the first visit can come later.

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

For us this is a larger risk, since the owner of a kitchen sink can run scripts on the server. So open a new server as soon as it runs.

## The first visit

1. **Installing prints the address.** Open it at once: whoever opens it first becomes its keeper.
2. **You open the address.** The page says “Set up this server” and asks for your name.
3. **You press “Create a passkey”.** The browser makes your private key, then asks for your fingerprint, face or PIN. Where passkeys are not possible, you can continue without one and add it later.
4. **You are in, as the keeper of the server.** The page offers to invite people.

Once somebody has come, everybody else sees the sign-in page. If the first visit is cut off, the same browser goes on with it, and nobody else can.

A server that already has people, such as yours, never takes a first visitor. One command names an existing person as keeper.

## Invitations

**Settings > People**, for keepers only:

- The list of people, with their last sign-in and the invites that wait.
- **Invite**: a name, and a link to copy and send as you like. No mail service is needed.
- **New link** for somebody who lost their browser and has no passkey. Whoever holds this link enters as that person, so a keeper could use it too. The person would notice, because their own browsers stop working.
- **Make Keeper**, and **Block**, which ends a person’s access everywhere on the server within the hour. The last keeper cannot be blocked or removed.

**The invited person** opens the link, sees their name and who invites them, and presses “Create a passkey”. “Continue without a passkey” stays below it.

Inviting somebody to one workspace stays where it is, in View > Share > Team.

## The sign-in page

Today it tells everybody that they need an invite, whatever their case. It would say this instead:

| Who opens it | What they see |
| --- | --- |
| Nobody has set the server up | “Set up this server”: a name, then a passkey |
| Somebody who has a passkey | “Sign In with a Passkey” as the main button |
| Somebody new | “New here? Open the invite link you were sent”, with the field for pasting it below |
| The one who runs the server, locked out | Which command makes a new link |

## Steps

| Step | What changes | Depends on |
| --- | --- | --- |
| 1. Clearer sign-in page | The texts and the order of the buttons | Nothing |
| 2. Passkey on arrival | The invited person creates it while joining | Nothing |
| 3. Keepers and the first visitor | First visit without an invite command | Step 2 |
| 4. Settings > People | List, invite, new link, block | Step 3 |

All four are built, in two pull requests: steps 1 and 2, then steps 3 and 4.

## The choice

**Who becomes the owner of a new server?**

- **Whoever has the set-up link.** One more copy and paste when installing, and no stranger can take the server.
- **The first visitor, as in EmDash (chosen).** Nothing to copy, but between the start and your first visit anybody who finds the address can take it.
- **Keep the invite command.** Only steps 1 and 2 are built, and people are still invited from a terminal.

## Details for the builder

- A set-up link, if it comes later, carries a token signed with the host’s key, like an invite but without a name. It stays after `#`, so it does not reach proxies’ logs.
- People, keepers, invites and blocks are kept in one Durable Object of the host. Our own server keeps its list of names in a file in front of it.
- Being a keeper is checked on the server at each of these actions. Being one opens nobody’s workspace.
- Blocking somebody, or taking the role from a keeper, also ends the links they made.
- A public key stays the person of one name for good, as decided when passkeys were added.
