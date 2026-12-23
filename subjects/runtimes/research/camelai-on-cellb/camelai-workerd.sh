#!/bin/bash
# camelAI's self-host build on plain workerd, through its own scripts.
. /home/user/lab/env.sh; . /home/user/lab/app-env.sh; cd /home/user/qaml-ai/camelai
export SELFHOST_WORKERD_SOCKET=127.0.0.1:3001 SELFHOST_AGENT_RUNTIME_PROVISION=0 SELFHOST_RUNTIME_SWEEP=0
env | grep -E "^(AGENT_RUNTIME_V2_|GOAL_MODE)" > .env.selfhost; chmod 600 .env.selfhost
node scripts/selfhost-workerd-config.mjs --wrangler /home/user/lab/app/server/wrangler.json && exec node scripts/selfhost-workerd-serve.mjs
