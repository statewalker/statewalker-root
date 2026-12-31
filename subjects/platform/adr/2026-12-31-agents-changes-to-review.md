# An agent's changes can wait for review while it goes on

**Status**: accepted, 2026-12-31. The human chose "Review list first" from the plan drawn after a
[comparison with Cloudflare OS](https://claude.ai/artifact/1YGUAGkobRdsNEeeH4mNbJ) (its step 4). Spec
[statewalker-root#1241](https://github.com/statewalker/statewalker-root/issues/1241). The
points below are the session's design. It amends
[platform-ai-on-statewalker-ai](2026-12-19-platform-ai-on-statewalker-ai.md): decision 5 (a fourth
choice in the policy) and decision 7 (a call that waits no longer has to stop the turn).

## Context

The policy says Allow, Ask or Block. Ask stops the agent at every write until its person answers: a
task of ten changes takes ten answers at the screen, and people learn to choose Allow for all.
Cloudflare OS puts each write in a list, lets the agent go on, and its person decides at the end.
With [#1236](https://github.com/statewalker/statewalker-root/issues/1236) (built, not merged yet) an
answer's changed files can be put back, but only after everybody has seen them, and not what was sent outside.

## Decision

1. **A fourth choice, Review**, between Allow and Ask, for a level or for one command. A stricter
   choice still wins, and a command that asks first (`commit`) still asks, unless its owner
   chose another policy for that command.
2. **A command under Review does not run.** Its call is kept: the command, its arguments and what
   it would change, as an approval shows them today. The agent is told at once that the call waits and
   that nothing ran, and goes on without its result.
3. **Its person decides, in one list**, one call at a time or all together. Calls run in the order
   they were made, as the member's agent, under the rights and the files that held for the turn, and
   under the rules of the moment they run. When one fails, those after it stay in the list, since they
   may rest on it. A call whose changes are no longer those shown is not run.
4. **The list is the member's alone**, kept by the assistant's server part, so it survives a sleep.
   No command that decides is exposed to agents. A conversation shows its own part of the list above
   its message field.
5. **The agent learns the outcome at its next turn** in that conversation: what ran, with its
   answer, what failed and what was refused.
6. **Files the agent's own tools write go to a draft**, laid over the project's files for that
   conversation alone. Its file tools and shell read the draft back; everybody else, and every
   command, sees the project as it is. The draft is accepted by file, through a checkpoint, so that
   the Undo of #1236 takes it back.
7. **An outside agent (MCP) is asked, as under Ask.** It has no conversation here in which a list
   could be shown.

## Considered

- **Write at once, review afterwards** (Allow with Undo): right for coding alone, where builds and
  tests must see the change. It does nothing for shared folders or for what is sent outside.
- **A draft that every command sees**: the search, the builds and git read the storages below the
  callers' rules, so each would need its own overlay. It waits for a need shown by use.
- **Simulating the calls that wait**, as some of Cloudflare OS's connectors do: each command would need
  a second implementation. The agent is told plainly instead.

## Consequences

- Under Review an agent can't use the result of a write in the same turn (the address of a page it
  made). It must be told so in the tool's answer.
- In Code studio, Allow with Undo stays the better choice: a build does not see a draft.
- The default of writes stays Ask until the files' draft is there; changing it is the human's choice.
