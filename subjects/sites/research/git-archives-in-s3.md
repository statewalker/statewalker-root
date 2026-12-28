# Can git archive the sites, and can git repositories live in S3?

Asked by Mikhail on 2026-12-28, for [#1117](https://github.com/statewalker/statewalker-root/issues/1117).
Measured the same day on a local RustFS `1.0.0-rc.5`, the version in production.

## Answer

- **Yes, git repositories can be stored in RustFS** and used with plain `git push` and `git clone`.
- **Yes, git bundles suit the sites' history**: far smaller than our backup for pages of text, and
  each is one ordinary file that `git` alone opens.
- **They don't replace the backup** (httpeers `deploy/backup`): that one also holds databases, keys
  and settings, encrypted, and it copies the whole bucket exactly. An archive in the same RustFS is
  lost with the server, so the bundles must go through the backup too.

## Git repositories in S3

Three ways, all tried:

| Way | Result | Good for |
|---|---|---|
| [git-remote-s3](https://pypi.org/project/git-remote-s3/) 0.4.2 (`git push s3://bucket/repo`), with `AWS_ENDPOINT_URL` set to RustFS | push, clone, and a history of 264 commits came back whole (`git fsck`). Two pushes at once: one was refused, nothing lost | archives, private mirrors |
| Bundles made with `git bundle create`, copied with any S3 tool | the history was rebuilt from 12 incremental bundles, same commit | archives kept by a script |
| A bare repository after `git update-server-info`, copied into a bucket anyone may read | `git clone http://…` works, read only | publishing a repository from a site |

What to know about git-remote-s3:

- It keeps **one bundle per branch and replaces it on each push**: the branch's whole history is sent
  every time (9.4 MB for statewalker-fsm's `main`). Fine for an archive, wasteful for a busy large
  repository.
- Its lock needs S3's conditional writes (`If-None-Match`). RustFS rc.5 has them: a second write of an
  existing object was refused. Another S3 service must be checked for this first.
- There is no web page, pull request, review or CI. GitHub stays the place of work.

[git-remote-object-store](https://docs.rs/crate/git-remote-object-store/latest) names RustFS among its
services and has a second storage format that sends only what is new. Not tried.

## The sites' history as bundles

The pages of httpeers.com that links lead to (59 files, 3.4 MB), 12 versions: two that were really
published, ten with a line changed in every page and its style and script links renamed. Sizes on disk
after 12 versions:

| Kept as | Size |
|---|---|
| 12 incremental bundles | 1.0 MB |
| one git repository | 1.3 MB |
| restic, our backup | 7.9 MB |

git stores a changed page as its difference from the last one; restic stores small changed files again
in full. **Not measured:** sites made of large binary files (the CellB sandbox, 79 MB), where git gains
little. A normal backup keeps 14 days, 8 weeks and 12 months; the bundles keep every version.

git does not keep dates of files, empty folders or S3 metadata. Our sites server needs none of them.

## Recommendation

1. **In the daily backup**, after the sites are copied, commit each changed site into a repository of
   its own and write an incremental bundle. The bundles are small files that never change, so the
   encrypted backup takes them off the server at almost no cost. Pull request previews are left out.
2. **A command brings one site back at a date**, or lists its versions.
3. **The same for our GitHub repositories**, weekly: today nothing of ours keeps them if GitHub or the
   account is lost.

Ticket: [#1131](https://github.com/statewalker/statewalker-root/issues/1131).
