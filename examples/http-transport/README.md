# HTTP transport

From the repository root, install dependencies with `pnpm install`, then build the
local framework and compiler with `pnpm build`.

```sh
cd examples/http-transport
pnpm build
pnpm start
```

The server listens at `http://localhost:3001/mcp`.

The example accepts JSON bodies up to 1 MiB. It allows the browser inspector at `http://localhost:6274` and clients that send no `Origin`. Set `http.cors.origin` to your inspector's exact origin if it differs. Origin checks do not authenticate clients.

## Subscription streams

This example sets `http.maxSubscriptions: 0` because its component roster is
fixed. With the server running, a modern subscription request is refused before
opening a long-lived stream:

```sh
curl --max-time 10 -i http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: subscriptions/listen' \
  -d '{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"subscription-example","version":"1.0.0"}},"notifications":{"toolsListChanged":true}}}'
```

Expect HTTP `200` with JSON-RPC error `-32603` and message `Subscription limit
reached`. The curl timeout bounds the demonstration if the option is removed;
it is not a server-side subscription lifetime limit.

Ordinary list/tool calls and tool progress streaming still work. Set a positive
integer to allow that many concurrent subscriptions per HTTP handler, or omit
the field to use the SDK default. Rebuild and restart after changing the config.
The limit applies independently to each process or serverless instance. It does
not stop an accepted stream from reaching a serverless platform's duration limit.

The same config is used by `pnpm exec xmcp build --vercel`, which produces
`dist/vercel.js` for the platform to invoke. No Vercel-specific default is applied.

## Multi-message prompts

`src/prompts/classify-sentiment.ts` returns a full prompt result with two example
exchanges followed by the supplied text. Every message declares its own role;
xmcp preserves their order. Fetch the conversation with:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":1,"method":"prompts/get","params":{"name":"classify-sentiment","arguments":{"text":"This was wonderful"}}}'
```

The result includes a description and five messages with roles `user`,
`assistant`, `user`, `assistant`, `user`. To return just the conversation, a
handler can return a `PromptMessage[]` directly. Both `PromptMessage` and
`GetPromptResult` are exported as types from `xmcp`.

## Resource-template completion

`src/resources/(users)/[userId]/profile.ts` exports `complete.userId` to suggest
user IDs. Request suggestions using the URI template, including its braces:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":4,"method":"completion/complete","params":{"ref":{"type":"ref/resource","uri":"users://{userId}/profile"},"argument":{"name":"userId","value":"a"}}}'
```

The response suggests `alice`. Read `users://alice/profile` with `resources/read`
to fetch the profile. The existing `team-greeting` prompt continues to support
`completable()` for its arguments.

## Component metadata

The `greet` tool, `review-code` prompt, and `app-config` resource include inline
icons and tags. Request `tools/list`, `prompts/list`, or `resources/list` to see
`icons` and `_meta["xmcp/tags"]`:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":5,"method":"tools/list","params":{}}'
```

`src/tools/experimental-greeting.ts` has `enabled: false`, so it is absent from
the list. Calling it directly returns a not-found error:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"experimental-greeting","arguments":{}}}'
```

Change `enabled` to `true`, rebuild, and restart to make the tool available.
The same metadata options work for prompts, static resources, and resource
templates. Disabling a UI tool also omits its generated UI resource.

## Component visibility

`xmcp.config.ts` excludes the `internal` tag. The `internal-dashboard` tool has
that tag and declares a UI resource. Neither appears in `tools/list` or
`resources/list`; direct requests also fail:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"internal-dashboard","arguments":{}}}'

curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":8,"method":"resources/read","params":{"uri":"ui://app/internal-dashboard.html"}}'
```

Both responses contain a not-found error. Remove the exclusion, rebuild and
restart to expose the tool and UI resource. You can also set
`components.include: { names: ["greet"], tags: ["configuration"] }` to include
only the greeting tool and tagged configuration resource. Names and tags match
exactly; an exclusion always wins, and `enabled: false` stays disabled.

## Request context

`src/tools/request-context.ts` reads `getRequestContext()` inside an async helper.
It returns the current client identity, xmcp's HTTP request ID, and a selected
header. The same accessor supplies the live cancellation signal without changing
the tool's arguments.

Call it using an independent HTTP request:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -H 'x-mcp-client-name: context-example' \
  -H 'x-mcp-client-version: 1.0.0' \
  -H 'x-request-label: demo' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"request-context","arguments":{}}}'
```

Repeat the client identity headers on every legacy HTTP request that needs them.
Removing those headers makes `clientInfo` null in the example's response; each
HTTP request gets its own ID. The runtime does not recover identity from an
earlier request. Modern clients can supply identity in their per-request protocol
metadata.

The accessor is available in tool handlers and their async helpers. Calling it
at module initialization or outside that request scope throws. HTTP details are
absent when a tool runs over STDIO.

## Request-local values and progress

`src/tools/request-progress.ts` normalizes a list of strings. Its helper reads and
updates the completed count with `context.get()` and `context.set()`, then sends
progress with `context.progress()`. Every tool invocation starts with empty local
values, including concurrent calls and later retries.

Supply a progress token to receive progress notifications in the HTTP response:

```sh
curl -N http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"request-progress","arguments":{"items":[" first ","second"]},"_meta":{"progressToken":"normalize-demo"}}}'
```

The response includes progress values `0`, `1`, and `2` with a total of `2`,
followed by the normalized result. Omitting `_meta.progressToken` still runs the
tool successfully and sends no progress notifications. SDK clients can opt in
with their `callTool` request option `onprogress`.

The tool also calls `context.log()`, which follows the SDK's logging capability
and level checks. xmcp's default server does not enable MCP logging, so this call
is a no-op in the example; it does not write to stdout or stderr.

## Structured results

Two tools show structured output from MCP 2026-07-28:

- `src/tools/list-tags.ts` returns an array as `structuredContent`.
- `src/tools/list-forecast.ts` declares a complete `z.array(...)` output schema
  and returns the array directly.

With the server running, call `list-forecast` as a modern client:

```sh
curl -s http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' \
  -H 'Mcp-Name: list-forecast' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list-forecast","arguments":{"days":2},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"structured-example","version":"1.0.0"}}}}'
```

The result's `structuredContent` is the forecast array. Clients on earlier
protocol revisions receive it as `{ "result": [...] }`.

## Cache hints

`xmcp.config.ts` sets `cacheHints` so clients on protocol revision 2026-07-28
may reuse the tool, prompt, and resource listings for five minutes, and
`src/resources/(config)/app.ts` sets a one-minute `cacheHint` for its contents.
With the server running, a modern `tools/list` request returns the hint:

```sh
curl -s http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/list' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"cache-example","version":"1.0.0"}}}}'
```

Expect `"ttlMs":300000` and `"cacheScope":"private"` in the result.
