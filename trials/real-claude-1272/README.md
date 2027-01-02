# Tables from files with real Claude (#1272)

A trial, not for merging. `run.sh <work folder> <out folder>` fetches one commit of statewalker-platform, builds the
kitchen sink application and runs it on CellB on Node with its page in Chromium, its model at `MODEL_ENDPOINT`
(statewalker-ai's `ai-claude-cli`). It writes `tables.json`, `tables.log` and pictures. Node 24, pnpm, git and Chrome
or Playwright's Chromium (`CHROME=/path`) are needed. `ONLY=<parts of step names>` runs some steps.
