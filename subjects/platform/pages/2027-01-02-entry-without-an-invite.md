# Entry without an invite, and each person’s applications

2027-01-02 · [live page](https://claude.ai/artifact/GRxemqxWFCKEe9toFUmpnj) · copied 2027-01-02

Anybody who opens the address gets in at once. The browser makes a key, and the server keeps that person’s applications under it. Signing in stays optional: it joins the key, and all its applications, to an identity.

## The choice: what a visitor may run

One more point is on the live page only.

| Option | What a visitor gets | Risk and cost |
| --- | --- | --- |
| **Everything except code on the server** (recommended) | Files, editors, documents, search, queries, their own model key. Not: scripts, tests, site builds, deployments, public addresses, your model keys | Bounded by the limits below |
| In their browser only | The whole application runs in the tab, scripts too. It moves to the server when they sign in | Nothing on the server, but lost with the browser, and the admin does not see it |
| Everything, as for invited people | All of it | Not recommended |

Signing in does not change this, because anybody can make a passkey. A keeper marks a person as **trusted**, and then code runs for them. Everybody invited so far counts as trusted.

## How people enter

![Everybody starts with a key, and signing in adds that key to a person. Open the address and press Start: no invite is asked for. The browser makes a key, and the server keeps its public half. The applications of the key have a name and an ID, and are kept 30 days without use. Optionally, sign in with a passkey, later OpenID: the key joins the person, who has many keys, and all their applications are in one list.](2027-01-02-entry-without-an-invite/ways-in.webp)

A browser that has a key already goes straight to its last application, without any page in between.

## Starting in the browser alone

The main way in needs no server. **Start in This Browser** runs the application in the page, without an account and without a network. The server is there for sharing, collaboration and scaling, and the same application runs in both places.

- **One name.** The name is made from the browser's key, such as `gentle-sparrow-uq3ug6`. The server gives a visitor the same name, so an application keeps its owner and its ID when it moves.
- **Moving.** File > Move This Application… takes it to the server, with its files and its work half done. It can be taken back.
- **One list.** The menu shows the applications on the server and those in this browser.
- **Limits.** What a visitor brings counts towards their storage and their number of applications. Their code waits for a keeper's trust on the server, and runs again in the browser.
- **One tab at a time** holds a browser's applications. They are lost with the browser's data, so moving one to the server is also how to keep it safe.

## The tables

One Durable Object of the host keeps them in its SQLite. It is the object that holds the list of people today. The content of an application stays in that application’s own objects.

| Table | Columns | One row is |
| --- | --- | --- |
| `keys` | public key, label, registered, last used, generated name | a browser that has entered |
| `identities` | id, name, display name, email, keeper, trusted, blocked, created, last seen | a person who signed in |
| `sign_ins` | identity, kind (passkey, OpenID), provider, subject | a way to prove who the person is |
| `identity_keys` | key, identity, since | a key that belongs to a person; a key has at most one |
| `applications` | id, name, kind, owner, created, last active, removed | an application |
| `application_members` | application, key or identity, role | who may open it |
| `usage` | application, day, measure, amount | what an application used in a day |

An **anonymous key** is one without a row in `identity_keys`.

## Applications

- **The list.** A menu with the application’s name, at the top of the page, shows all your applications: name, kind, last use, who else is in. You switch, create, rename and remove there.
- **The name** is generated, such as “Quiet Harbour”, and you can change it at any time.
- **The ID** has 12 random letters and digits and never changes. It is shorter than a UUID, and the server checks that a new one is free.
- **The address** shows it by itself once an application is open: `https://server.example/#app=k3v9x2m7q4tb`. A bookmark opens that application, and Back returns to the one before.
- **The ID is no secret.** Whoever opens a link to an application they are not a member of sees that they have no access, and can ask its owner.

**Removing** always asks first:

| You are | What the question offers | The data |
| --- | --- | --- |
| The owner, or the only member | Delete, Delete for Good, Cancel | Delete keeps it restorable for 30 days; Delete for Good destroys it at once. Other members are named in the question |
| Another member | Leave, Cancel | Stays for the others |

## Signing in

There are two cases, and both keep the applications.

1. **A visitor makes their first passkey.** The anonymous person becomes an identity. Nothing moves: applications, settings and saved secrets stay.
2. **A visitor signs in as somebody who exists.** The browser’s key joins that identity, and the key’s applications change owner and appear in the full list. The page says which ones were added.

In the second case, settings of the visitor give way to those of the identity. Secrets saved under the visitor’s own passphrase have to be entered again, since the server cannot read them.

What others shared with the visitor stays theirs. The identity then answers to both keys, and the generated name is never given to anybody else. This keeps the rule that a key is one person for good.

On a shared computer, signing in also takes over what an earlier visitor made in that browser. So the page lists the applications it adds, and each can be removed.

OpenID (Google, Microsoft, GitHub through a provider, or your own server) needs a client registered with each provider. Passkeys work already, so OpenID comes as a later step.

## Limits and cleaning up

These are starting values, and a keeper can change each of them.

| Limit | Visitor | Signed in |
| --- | --- | --- |
| Applications | 3 | 20 |
| Storage, all applications together | 200 MB | 2 GB |
| Kept without any use | No end, until a keeper turns the clean-up on | No end |
| New visitors from one network address | 10 an hour |  |

- **A full storage** refuses new writes. Reading and deleting still work.
- **Nobody is removed by surprise.** The clean-up is off until a keeper turns it on, and proposes 90 days without any activity.
- **Keys nobody uses** go with the clean-up, together with their applications. One that belongs to a person is never removed by itself.
- **A robot leaves nothing behind.** A key is registered only when somebody presses Start, and the application is made at that moment.

## What the admin sees

The admin is the keeper that exists today. Settings > People grows into three searchable lists:

- **Applications:** name, ID, kind, owner, members, last use, storage, model tokens. Delete one or several.
- **People:** identities with their keys, ways to sign in, applications and total use. Trust, block, or delete the whole account.
- **Keys:** anonymous ones with their last use. Delete one with its applications.

**Clean up** removes the applications of anonymous keys not used for a number of days you type. It shows how many and how much storage before you confirm. The same rule can run every night.

A keeper sees names, sizes and dates. They do not open anybody’s application by being a keeper.

## Resources used

Each application reports what it used, per day, to the `usage` table. A person sees their applications and the sum. A keeper sees everybody’s.

| Measure | Today |
| --- | --- |
| Storage in bytes | Each object knows the size of its database |
| Model tokens | Counted already, per day, member and model |
| Requests, and bytes in and out | To count where requests enter |
| Time in use | To count while a page or a job is connected |
| Rows read and written | CellB reports them for each query; to add up |
| Processor time | Not known per application on your server, where all share one process |

The daily rows are never changed afterwards, so a bill can be made from them later. Prices, plans and payment are not part of this work.

## Steps

Filed as #1359 to #1365, under the spec #1358.

1. **Enter without an invite.** Start button, generated key and name, the limit on new visitors, and no code on the server for who is not trusted. A server is open only when its settings say so.
2. **Applications.** The tables, the list, names, creating and switching, the ID in the address.
3. **Removing.** Leave, delete, delete for good, and who owns what.
4. **Signing in joins the key.** Both cases above.
5. **Resources used.** Measured and shown to each person, with the storage limits.
6. **The admin’s lists.** Search, delete, trust, clean up by hand and every night.
7. **OpenID.** One provider first, chosen by you.

Steps 1 to 6 need nothing from you once the choice above is made. Addresses in use today keep working, and applications that exist get an ID and a name.
