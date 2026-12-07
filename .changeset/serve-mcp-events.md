---
"xmcp": minor
---

Serve event types through the MCP Events extension (`io.modelcontextprotocol/events`). Files under `src/events` (configurable with `paths.events`) export `metadata`, `schema`, `payloadSchema`, and a `poll` and/or `stream` function. They are published through `events/list`, with poll delivery on `events/poll` and push delivery on `events/stream`. On 2026-07-28 HTTP requests, the `Mcp-Name` header and the `Mcp-Param-*` headers of arguments marked with `x-mcp-header` are checked against the body. Webhook delivery is not supported yet.

`src/events` is now read by default: files there that export `poll` or `stream` are served to MCP clients, and other files are skipped with a warning. Set `paths.events` to `false` if the directory is not for events.
