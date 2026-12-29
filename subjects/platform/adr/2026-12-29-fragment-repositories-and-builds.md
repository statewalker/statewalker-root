# A workspace lists its git repositories, the first that has a fragment wins, and builds are commits

**Status**: accepted, 2026-12-29. Decided by the human on 29 December for
[statewalker-root#966](https://github.com/statewalker/statewalker-root/issues/966), in the project's chat:
the points marked **(H)** are the human's own. The others are the session's, made to carry them out, and are open to
change. Amends
[fragment-archives-in-git-repositories](2026-12-27-fragment-archives-in-git-repositories.md) (points 1,
4, 6 and 7, and a rejected option), [fragment-installation](2026-12-27-fragment-installation.md)
(points 1, 3, 4 and 6) and [fragment-manifest](2026-12-27-fragment-manifest.md) (point 6, and which
builder makes releases).

## Context

The decisions of 27 December say how a release looks in git and who installs it. They left open where a
host looks, in which order, and how a fragment written inside the platform gets there. The builder of
[#1102](https://github.com/statewalker/statewalker-root/issues/1102) wrote a folder that somebody had to
upload, or commit again elsewhere.

## Decision

### Repositories

1. **(H)** Each application platform has a list of git repositories, as a Linux distribution has. An
   install of a fragment or an application looks there for it and for everything it needs. **The first
   repository that answers the request wins.**
2. **(H)** A repository can also be a folder of any mounted storage (a local folder, the browser's private
   storage, memory, S3), and can hold git bundles. Each user can have repositories of their own.
3. The session reads "first" as the order of the list, and "answers" as having a version that fits every
   range, the platform and the host: the first such repository gives its newest such version. One that
   has the fragment only in versions that do not fit is passed over. An installed fragment stays tied to
   its repository.
   The order is the workspace's list, then the owner's own, then the application's. An index names
   repositories, so it is a repository in the list, and `add-repository`, `remove-repository` and
   `repositories` replace `add-index` and `remove-index`. `install` also updates.
4. Only `index.json` of an index is read. The versions come from the tags of the fragment's repository,
   which webrun-vcs lists over HTTPS, and the platform's range from each version's manifest. **This
   reverses an option rejected on 27 December** ("versions read from the tags, with no index"), for hosts
   on a server. A host in a browser still cannot list a repository on GitHub or GitLab that way: it needs
   a bundle or a mounted folder, or `fragments/<id>.json`, which nothing reads yet.
5. A repository may hold several fragments. One for each stays the advice for publishing.

### Builds

6. **(H)** A built fragment lives in a git repository of its own, independent of the sources' one. The
   build is written into it and committed at its end on a new branch, with no output folder and no second
   copy of the files. Earlier branches go, except those the platform uses.
7. **(H)** By default that repository is a folder of the project, `.git-dist`. It is a bare repository.
   Searches, folder synchronization, agents and the sources' git leave it out.
8. **(H)** A stable version is a tag and is never removed. It needs committed sources, and names their
   commit in its metadata: `source` in `fragment.json`.
9. **The owner agrees once to a project's builds.** From then on each new build replaces the one that
   runs, as long as it needs no further host binding (the *enforced* permissions). What it adds to the
   *declared* ones (network addresses, admin commands, commands for agents, fragments it uses) is not
   asked about again. This is the one exception to "the owner gets exactly what was shown" and to "an
   update that adds a permission needs a new consent", and the consent screen says that builds are taken
   without asking. It ends when a stable version is installed.
10. The version before an update is kept for a rollback, as decided on 27 December. A development build
    that was replaced is removed at once, and a rollback goes to the release before the builds.
11. The host keeps its own copy of what is installed, so it starts when a repository is away.

### Applications

12. **An application is installed into the open workspace**, as a package group of a Linux distribution
    is: a release whose manifest names its fragments, with the views it opens and its defaults for their
    settings. The brand stays the workspace's own. This is Claude's choice, agreed with the project's
    coordinator and not decided by the human. It can change: a new workspace for each installed
    application can use the same release format.
13. **What came along with a fragment leaves with the last one that needs it.** What the owner asked for
    stays. This is Claude's choice too.

## Considered options

- **A workspace of its own for each installed application.** Later, if wanted: the host has to create
  workspaces from a repository, and one page has to serve applications it was not built with.
- **The newest version over all repositories.** Rejected by the human's rule. It would also let any
  repository in the list take a fragment over with a higher number.
- **A separate option to keep the builds in memory.** Not made: a project in a storage in memory gives
  that already.
- **Loading the running code from the repository, with no copy in the host.** Rejected for now: a
  workspace would not start while its storage is away, and a build could change what runs without the
  runtime knowing.
- **The source commit in the commit's message.** The human prefers the metadata.
- **Asking for every development build.** Rejected: nobody could work that way.

## Consequences

- Whoever may change a project whose builds run in a workspace decides what runs there, agents
  included. The consent screen says so.
- Releases are not signed until [#211](https://github.com/statewalker/statewalker-root/issues/211), and the
  consent screen says that too.
- A stable version made in the platform is built with esbuild, and the release check rebuilds with
  Node's tooling, so the check does not hold for it. `source` is what a reader has to rebuild it.
- Pushing a stable version to a server is git's own `push` for now.
- **Not done yet:** installs in the shipped Code studio, whose hosts
  (Node, the page) load no code at run time. A host in a
  browser cannot read a repository on GitHub or GitLab over the network (point 4). Not tested: Cloudflare,
  and a host on a server with a repository on GitHub.
