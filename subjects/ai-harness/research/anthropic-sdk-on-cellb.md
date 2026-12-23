# Can the Anthropic SDK be used, and its API offered, on CellB and workerd?

Research for [statewalker-root#1044](https://github.com/statewalker/statewalker-root/issues/1044), done on 2026-12-22.

Everything marked "ran" was run against a fake Claude endpoint, because the session had no API key. No request reached the real API. Versions: `@anthropic-ai/sdk` 1.24.0, `@statewalker/cellb` 0.24.2, workerd 2026-12-07 through `wrangler dev`, Chromium 159, `@flue/runtime` 2.3.1 with pi 1.9.0, statewalker-ai at d1a5482 (Flue 2.3.0, pi 1.4.0, CellB 0.8.8).

## Short answer

- **Use: yes.** The SDK runs unchanged in a Worker and in a Durable Object on all three hosts.
- **statewalker-ai and Flue already use it.** pi's `anthropic-messages` connector is built on this SDK (0.129.0). An agent needs only a provider entry. One gap: the harness drops thinking blocks in a tool loop ([statewalker-ai#147](https://github.com/statewalker/statewalker-ai/issues/147)).
- **Implement: feasible for agents.** An Anthropic-compatible endpoint over the session API worked as a sketch of about 50 lines. It cannot offer tools the client defines.

## 1. Calling Claude through the SDK

| Feature (ran) | CellB Node | CellB in Chromium | workerd |
|---|---|---|---|
| Message, streaming, structured output | yes | yes, with the browser option | yes |
| Tool runner, plain and streaming | yes | yes | yes |
| Token count, model list, file upload | yes | yes | yes |
| Retry on 529, typed 429 error, timeout | yes | yes | yes |
| Abort of a running stream | `APIUserAbortError` | `APIUserAbortError` | stops, but throws a plain `AnthropicError` ("Stream was cancelled.") |
| File-based memory tool | no | no | no |

The file-based memory tool (`tools/memory/node`) throws a clear error, because Worker bundles take the SDK's browser variant. `betaMemoryTool` with one's own handlers constructs on every host; its handlers were not run. The agent toolset (`tools/agent-toolset/node`) has the same browser stand-in in `package.json` (read, not run).

What to know when using it:

- **Browser:** set `dangerouslyAllowBrowser: true`. The SDK's own guard does not fire in a Dedicated Worker (there is no `window`), so without the option it sends no `anthropic-dangerous-direct-browser-access` header. The fake endpoint refused such cross-origin requests, copying the real API's rule as we know it, and every call failed with "Failed to fetch". The key is then readable in the page, so use the user's own key or a proxy.
- **Key:** pass `apiKey` from `env`. Reading it from `process.env` needs `nodejs_compat`. workerd turns that on by itself from compatibility date 2026-08-04; CellB 0.24.2 needs the flag. cellb.dev PR 520, merged on 2026-12-22 after this check, makes CellB follow the project's date.
- **Credential files:** the `profile` option and the default credential chain (config, OAuth and identity-token files) read files through a module that Worker bundles replace with a stand-in whose functions are unavailable. Pass `apiKey`, `authToken` or your own `credentials` provider instead (read, not run).
- **SDK 1.x changed the wire format:** it sends `anthropic-version: 2026-10-21` and the key as `Authorization: Bearer`. SDK 0.129 sends `2023-06-01` and `x-api-key`. A proxy or a compatible endpoint must accept both.
- **Own transport:** the `fetch` option takes a Durable Object stub's `fetch`. A client in a Worker drove a Durable Object that passed the Messages API through, streaming included, on all three hosts.

## 2. Flue and statewalker-ai

- **Flue 2.3.1** with pi's `anthropicMessagesApi()` ran a tool call to the final answer on CellB Node and in Chromium. On workerd, one run made both model calls, but `wrangler dev` then stopped answering. It did the same with the OpenAI agent, so a plain Flue app on workerd is **not confirmed**. Flue inside the harness did run there.
- **The harness** with a provider `{api: "anthropic-messages", baseUrl, secret}` ran a session that read a file and answered from it, on CellB Node, in Chromium and on workerd. In the browser there are no deployment-held keys, so that run used no key.
- **Thinking blocks** are lost between the steps of a tool loop in the harness; plain Flue keeps them.
- **No thinking or effort setting:** the gateway sends `reasoning: false` and no effort, so each model runs at its default. It also caps answers at 4096 tokens when the model entry has no `maxTokens`; models that always think spend part of that on thinking (read, not run).
- **Newer stop reasons:** pi 1.4.0 throws on a stop reason it does not know, such as `schema_enforcement_failed` (read, not run).
- **No reason to call the SDK directly in the harness.** pi stays the connector. pi 1.11.0, the latest, still pins SDK 0.129.0, so moving to SDK 1.x waits for pi.

## 3. Offering an Anthropic-compatible API

**A. An agent as a Claude endpoint.** The base URL `/v1/projects/<project>/agents/<agent>` plus the SDK's `/v1/messages`, beside the OpenAI projection. The sketch reuses `startChat`, `chatCompletion` and `chatChunks` of `@statewalker/ai-openai-compat`. SDK 1.24.0 called it for a message and a stream, on a harness in Node, Chromium and workerd. The projection itself ran in the test's Node process, over the session API's RPC.

- Maps well: text, streaming events, usage, model choice within the user's rights, and the session token as `apiKey` (SDK 1.x sends it as Bearer).
- Maps with loss: the history arrives as a transcript and each call is a new session, as in Chat Completions; text arrives per message, not per token; "ask" becomes a denial.
- Does not map: client-defined `tools`, so the SDK's tool runner and coding tools that bring their own tools cannot use it. The sketch refuses them with a 400.

**B. The model gateway as a Claude endpoint.** Clients bring their tools and the harness adds keys, rights, limits and metering. This would serve the tool runner. It does not fit today's gateway, which takes pi's normalized context and returns whole answers: thinking signatures, cache control and beta features would be lost. It needs a pass-through path, and a design.

## Suggested next steps

1. Fix the thinking blocks ([statewalker-ai#147](https://github.com/statewalker/statewalker-ai/issues/147)), with a scripted Claude endpoint in the conformance suite.
2. Add a thinking effort setting to the model configuration.
3. Build A: chosen by Mikhail on 2026-12-22, filed as [statewalker-ai#148](https://github.com/statewalker/statewalker-ai/issues/148). B is not planned; it is what tools built on the SDK would need.

## Files

[`anthropic-sdk-on-cellb/`](anthropic-sdk-on-cellb/): `worker.ts` (the SDK probe Worker), `fake.mjs` (the fake Claude endpoint) and `projection-sketch.test.ts` (runs in statewalker-ai's `packages/ai-conformance/tests`, with `CONFORMANCE_RUNTIME` as `node`, `browser` or `workerd`). Throwaway code, kept to repeat the check.
