# Trial: a gate over an outside MCP server

`gatekeeper.test.ts` ran on 2027-01-01 in statewalker-platform at `b29c8de`, with Node 24. It is a trial, not code to merge: the gate, its connections and its list of reads are in the test itself.

1. Copy it into `fragments/org.statewalker.mcp-servers/tests/`.
2. Build what it uses: `pnpm -r --filter "@statewalker/fragment.mcp-servers..." --filter "@statewalker/core.host.node..." run build`.
3. In that fragment, run `pnpm exec vitest run tests/gatekeeper.test.ts`.

It uses the stand-in server of that folder (`outside.ts`) and no model. Three checks passed.
