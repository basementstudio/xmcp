# PostHog example

Set `POSTHOG_API_KEY` to your PostHog project token and `POSTHOG_HOST` to your PostHog host. An empty key disables analytics. Connect a client, list tools, and call `greet` to see `$mcp_initialize`, `$mcp_tools_list`, and `$mcp_tool_call` in PostHog.

From the repository root:

```sh
pnpm install
pnpm exec turbo run build --filter=xmcp --filter=@xmcp-dev/compiler --filter=@xmcp-dev/posthog
pnpm install --frozen-lockfile
cp examples/posthog-http/.env.example examples/posthog-http/.env
# Fill in .env before starting.
pnpm --filter posthog-http build
pnpm --filter posthog-http start
```

The MCP endpoint is `http://localhost:3001/mcp`.

Builds do not require hosted credentials. Live validation requires your own PostHog project.
