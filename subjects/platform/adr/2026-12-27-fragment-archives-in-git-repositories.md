# Fragments are published as signed releases in git repositories, one repository per fragment

**Status**: accepted, 2026-12-27. Decided by the human on
[statewalker-root#965](https://github.com/statewalker/statewalker-root/issues/965), in three steps recorded there: an archive is a folder of files with
a small index (26 December), git carries it (26 December), and the details below (27 December).
The human confirmed the three rules under point 5 on 29 December. Amends
[generic-fragment-do-and-run-time-loaded-code](2026-12-20-generic-fragment-do-and-run-time-loaded-code.md)
(point 5: which `/api` modules an archive imports) and closes what
[react-only-shell-with-shared-modules](2026-11-18-react-only-shell-with-shared-modules.md) left open
(shared modules and CSS of installed fragments). The manifest is
[fragment-manifest](2026-12-27-fragment-manifest.md); installing is
[fragment-installation](2026-12-27-fragment-installation.md).
Amended on 29 December 2026 by
[fragment-repositories-and-builds](2026-12-29-fragment-repositories-and-builds.md).

## Context

A host can already load a fragment that was built alone, from an archive its owner uploads: a
provisional `fragment.json` and one module per half, named by its hash. Nothing says how others
publish such an archive, find it, update it or trust it. The human asked for git as the carrier: it
gives integrity, signatures, small updates and existing hosting.

A trial on archives built from two platform commits measured the effect of file names. With stable
names, the update of `org.statewalker.git` was 5.6 KB. With hashes in the names it was 2.3 MB,
because git found almost nothing to share. The numbers are on [#965](https://github.com/statewalker/statewalker-root/issues/965).

## Decision

1. **One git repository per fragment, holding compiled code.** A release is one commit of
   `fragment.json` and the compiled files. File names are stable (`runtime.js`, `server.js`,
   `client.js`, `client.css`); hashes are in the manifest. Any git host serves it.
2. **A release's tag is `<fragment id>@<version>`**, for example `org.statewalker.git@1.4.0`, or
   `org.statewalker.git@1.5.0-beta.1` for a pre-release, which is offered
   only to people who ask for test versions. A host refuses a release whose tag and
   manifest differ. A tag never moves: the lock file keeps the commit and the manifest's SHA-256, so
   a moved tag is noticed and refused.
3. **The tag is signed, and its message holds the id, the version and the SHA-256 of
   `fragment.json`**, which lists the SHA-256 of every file. The content check then does not rest on
   git's SHA-1. Keys, trust and revocation are [#211](https://github.com/statewalker/statewalker-root/issues/211).
4. **Hosts update with git fetch.** A git bundle serves offline installs and browsers, which cannot
   use the git protocol directly with GitHub or GitLab. A bundle holds all releases of its fragment:
   one made from a shallow clone lacks a parent commit, and git refuses to fetch from it.
5. **Compatibility follows [semantic versioning](https://semver.org)**, for a fragment's version and
   for the platform's.
   - A requirement is a caret range by default: `^1.4.0` accepts 1.4.0 and later, but not 2.0.0.
   - Removing or changing a command, an adapter or a view that others can use needs a new major
     version.
   - Below 1.0.0, a new minor version counts as breaking, as in npm: `^0.4.0` accepts only 0.4.x.
6. **Dependencies are resolved to one version each.** The host picks the newest release
   (a pre-release only for those who asked for them) that fits its
   platform and every range. Missing fragments join the same consent, all or none. Ranges that cannot
   be reconciled refuse the install and name both fragments.
7. **The index is a git repository of its own, with two levels.** `index.json` lists the fragments
   (id, title, description, publisher, repository, latest version). `fragments/<id>.json` lists
   versions (commit, manifest hash, platform range, hosts, requirements, bundle address). Published
   entries do not change, except for a "withdrawn" mark. A host may use several indexes. An index is
   not trusted: the host checks the tag and the hashes, and an installed fragment stays tied to its
   repository.
8. **The host provides a short fixed list of modules; the archive carries everything else.**
   - Runtime and server parts import `@statewalker/core.*`, the `/api` modules of the `system.*`
     fragments bundled with the host, and the runtime's built-ins. The `/api` of any other fragment
     is packed into the archive.
   - Client halves import React, `core.shell.browser`, `core.ui.view-shadcn` and the page modules of
     `core.sdk` through the page's import map. An archive carries its prebuilt `client.css`.
   - One platform range covers them all, because the core packages are released under one version.
9. **npm is optional, for developers.** One release run builds the compiled repository and, when
   others compile against the fragment's `/api`, an npm package, from the same commit and with the
   same version. Hosts never read npm. A release refuses version 0.0.0.

## Considered options

- **A zip per version, or the npm package as the archive.** Rejected: hosts must unpack them, and npm
  ties private and offline installs to an npm server.
- **Files named by their hash.** Chosen first, then replaced: it defeats git's deltas.
- **Bundles alone, without a git server.** Rejected: an update bundle applies only to the release it
  was made from.
- **Tags named `v1.4.0`.** Not chosen: the human prefers the form that also names the fragment.
- **One repository per publisher.** Rejected: an app would download the history of every fragment.
- **Versions read from the tags, with no index.** Rejected: a browser cannot list a GitHub
  repository's tags through git, and a tag does not say which platform it fits.
- **Each host shares what it has.** Rejected: a fragment could work on one host and fail on another.

## Consequences

- `buildFragmentArchive` writes stable names and full hashes, and packs the `/api` modules the host
  does not provide. The archive store accepts such archives.
- The page already loads an installed client half and checks its hash (statewalker/statewalker-platform#724,
  merged 27 December). It links the half's imports to the shared modules itself, without an import
  map, which gives the result point 8 asks for. It is off by default and runs for the runtime's
  owner only. Missing still: `client.css`, since a page uses only its own build's styles.
- The code's lists of host modules (read 2026-12-29) are longer than point 8's: the text readers of
  `system.files` (`content`, `embeds`, `embedded-calls`) for runtime halves, and `webrun-views` and
  `webrun-views-react` for client halves. They also still give every fragment's `/api`. The work on
  the archive brings the two together.
- webrun-vcs needs a small entry point for bundles: its bundle commands add about 1.3 MB to a page.
- **Not tested yet:** packing another fragment's `/api`, sharing React with an installed client half,
  an index hosted on GitHub, a push to a hosted repository, and Cloudflare.
- Later, the platform compiles source repositories itself, for development ([#1102](https://github.com/statewalker/statewalker-root/issues/1102)).
