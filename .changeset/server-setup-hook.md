---
"xmcp": minor
---

Add an optional `setup` export to `src/middleware.ts`. It receives each `McpServer` after its components and the `mcp` and `authorize` chains are registered, so libraries that instrument the server can wrap it on HTTP, STDIO, and the adapters.
