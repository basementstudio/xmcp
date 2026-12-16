---
"@xmcp-dev/posthog": minor
---

Add PostHog MCP analytics for xmcp. `setup` instruments each server with `@posthog/mcp`, and the HTTP middleware keeps the session and client identity on stateless requests and flushes events after each response. Set `sessionHeader: false` to leave stateless HTTP responses without the session token.
