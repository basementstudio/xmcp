# Events over HTTP

Publishes an `order.created` event type through the
[MCP Events extension](https://modelcontextprotocol.io/extensions/events/overview).
`src/events/order-created.ts` exports `poll` and `stream`, so clients can use
poll or push delivery. `src/orders.ts` simulates an order feed that places one
order every five seconds. The cursor is the order's sequence number, so the
server keeps no state between requests.

From the repository root, install dependencies with `pnpm install`, then build the
local framework and compiler with `pnpm build`.

```sh
cd examples/events-http
pnpm build
pnpm start
```

The server listens at `http://localhost:3001/mcp`. The requests below use the
`2026-07-28` protocol revision; set this once:

```sh
META='"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"events-example","version":"1.0.0"},"io.modelcontextprotocol/clientCapabilities":{"extensions":{"io.modelcontextprotocol/events":{}}}}'
```

## Discover the extension

The server declares `io.modelcontextprotocol/events` under
`capabilities.extensions`:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: server/discover' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"server/discover\",\"params\":{$META}}"
```

## List event types

`events/list` returns each event type with its delivery modes and the JSON
schemas of its arguments and payload:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: events/list' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"events/list\",\"params\":{$META}}"
```

## Poll

Start with `cursor: null`. The result has no events and the current cursor:

```sh
curl http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: events/poll' \
  -H 'Mcp-Name: order.created' \
  -H 'Mcp-Param-Min-Total: 100' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"events/poll\",\"params\":{\"name\":\"order.created\",\"arguments\":{\"minTotal\":100},\"cursor\":null,$META}}"
```

Wait a few seconds and poll again with the returned `cursor` in place of `null`.
The result holds the orders placed since then, a new `cursor`, and
`nextPollMs`. A cursor older than an hour returns the oldest retained orders with
`truncated: true`.

`minTotal` is marked with `x-mcp-header` in `src/events/order-created.ts`, so a
request that passes it also sends `Mcp-Param-Min-Total`. Drop that header, or
change `Mcp-Name`, and the server answers with error `-32020` (`HeaderMismatch`).

## Stream

`events/stream` keeps the response open as Server-Sent Events. It confirms with
`notifications/events/active`, sends `notifications/events/event` for each
order, and sends `notifications/events/heartbeat` when nothing else went out for
`heartbeatMs`:

```sh
curl -N http://localhost:3001/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: events/stream' \
  -H 'Mcp-Name: order.created' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"events/stream\",\"params\":{\"name\":\"order.created\",\"arguments\":{},\"cursor\":null,\"heartbeatMs\":10000,$META}}"
```

Stop `curl` to end the subscription. Reconnect with the last `cursor` you
received to resume without missing orders.
