#!/bin/sh
# The three lab changes to an installed @statewalker/cellb 0.30.0 (run in the folder holding node_modules).
D=node_modules/@statewalker/cellb/dist
# cellb.dev#649: ctx.exports for a service binding to the project's own entrypoint
sed -i 's/entrypointStub(target, env, s\.props)/entrypointStub(target, env, s.props, runtime.exports)/' $D/project/wrangler.js
# cellb.dev#651: let stubs pass between projects of one runtime (only for `node.ts separate`)
sed -i 's/^export function checkContract(value, path, call) {/&\n    return undefined;/' $D/project/service-bindings.js
# cellb.dev#648: a request that accepts text/html is a navigation, inside a browser worker
sed -i 's/const nav = req.headers.get("sec-fetch-mode") === "navigate";/const nav = req.headers.get("sec-fetch-mode") === "navigate" || (typeof WorkerGlobalScope !== "undefined" \&\& (req.headers.get("accept") ?? "").includes("text\/html"));/' $D/bindings/assets.js
