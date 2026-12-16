# Version control

webrun-vcs: a git-compatible VCS in TypeScript on web APIs only, with parity against native git.

Subject id `vcs`. Root issues carry the label `subject:vcs`. The ecosystem's map of subjects is [`GLOSSARY-MAP.md`](../../GLOSSARY-MAP.md).

## Where it stands

Nothing here records state: state lives in GitHub issues and in the handoff notes. Get it with:

```bash
node tools/status.mjs vcs
```

The output lists, for this subject:

- the plans (maps and specs);
- the frontier, the tickets an agent can start now;
- what waits on the human;
- the live handoff notes, and each project's open pull requests and bugs.

## Entry points (2026-12-01)

- Plan [statewalker-root#282](https://github.com/statewalker/statewalker-root/issues/282) is closed. The work continues in follow-up batches on [statewalker-root#456](https://github.com/statewalker/statewalker-root/issues/456), under the human's standing rules (portability, MessagePorts, real git compatibility). Its current handoff note, the last #456 line in [`handoffs/`](handoffs/README.md), quotes the rules and gives the batch in flight.
- Composite trees (webrun-vcs#277) wait on [statewalker-root#413](https://github.com/statewalker/statewalker-root/issues/413).
- [`roadmap.md`](roadmap.md) holds the plan's waves. The open design question is #217. The GitButler research (#414) is in [`research/gitbutler-on-webrun-vcs.md`](research/gitbutler-on-webrun-vcs.md).

## Projects

| Project | Layer | What it holds |
|---|---|---|
| [webrun-vcs](https://github.com/statewalker/webrun-vcs) | L3 | Git-compatible VCS in TypeScript; examples, demos, benchmarks, and the website (`site/`, [vcs.statewalker.com](https://vcs.statewalker.com)) |

Each project keeps its own `CLAUDE.md` and issue tracker. A decision or term that concerns one project alone goes there, not here (`docs/agents/domain.md`). webrun-vcs keeps no `docs/adr/`: its `CLAUDE.md` says its plans and decision records live in the notes archive (`$NOTES_DIR/docs/repositories-and-workspace/vcs-refactor/`).

## Decisions

None yet. Write the first one as `adr/YYYY-MM-DD-<slug>.md` and list it here (`docs/agents/domain.md`).

## Research

One cited note per question, `research/<slug>.md`, linked from the ticket that asked it.

- [git-jgit-feature-coverage](research/git-jgit-feature-coverage.md): What do native git and JGit do, and how much of it does webrun-vcs cover?
- [enroute-and-webrun-vcs](research/enroute-and-webrun-vcs.md): How could webrun-vcs work with Enroute (git on object storage), and what could it borrow from it?
- [gitbutler-on-webrun-vcs](research/gitbutler-on-webrun-vcs.md): Which GitButler features could be built on webrun-vcs and FilesApis, what each lacks, and where it belongs?
- [webrun-vcs-agent-cost-and-throughput](research/webrun-vcs-agent-cost-and-throughput.md): What did two weeks of agent work on webrun-vcs produce, and what did it cost?

## Other knowledge

- [`roadmap.md`](roadmap.md): the plan in prose. The tickets stay the source of truth.

## Handoffs

- [`handoffs/`](handoffs/README.md): the notes of work still in progress. The last line for a ticket in its index is that ticket's current note.
- [`handoffs.archive/`](handoffs.archive/README.md): the notes of finished work, and notes replaced by newer ones.

The rules for writing and archiving notes are in [`docs/process/handoffs.md`](../../docs/process/handoffs.md).
