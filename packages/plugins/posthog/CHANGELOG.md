# @xmcp-dev/posthog

## 0.1.0

### Minor Changes

- ad28e4d: Add PostHog MCP analytics for xmcp. `setup` instruments each server with `@posthog/mcp`, and the HTTP middleware keeps the session and client identity on stateless requests and flushes events after each response. Set `sessionHeader: false` to leave stateless HTTP responses without the session token.
