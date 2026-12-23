#!/bin/bash
. /home/user/lab/env.sh; export TOOL_IDENTITY_ISSUER=http://127.0.0.1:8787/v2
cd /home/user/qaml-ai/run/v2/dist/self-host-workerd
sed -e 's#\*:8787#127.0.0.1:8787#' -e 's#(name = "CAMELFS_BACKEND", text = "cloudflare")#(name = "CAMELFS_BACKEND", text = "http"), (name = "CAMELFS_URL", text = "http://127.0.0.1:8795"), (name = "CAMELFS_SIGNING_KEY", fromEnvironment = "CAMELFS_SIGNING_KEY")#' camelrun.capnp > lab.capnp
exec /home/user/qaml-ai/run/v2/node_modules/@cloudflare/workerd-linux-64/bin/workerd serve lab.capnp --experimental
