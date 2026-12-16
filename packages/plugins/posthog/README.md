# @xmcp-dev/posthog

Send MCP analytics to PostHog from every server xmcp creates. `@xmcp-dev/posthog` instruments each server with [`@posthog/mcp`](https://posthog.com/docs/mcp-analytics), so PostHog captures `$mcp_initialize`, `$mcp_tools_list`, and `$mcp_tool_call` with the agent's stated intent, plus resource reads and exceptions.

```sh
pnpm add @xmcp-dev/posthog @posthog/mcp posthog-node
```

```ts
import { PostHog } from "posthog-node";
import { posthogAnalytics } from "@xmcp-dev/posthog";

const posthog = new PostHog(process.env.POSTHOG_API_KEY!, {
  host: process.env.POSTHOG_HOST,
});

const analytics = posthogAnalytics({ client: posthog });

export default analytics.middleware;
export const setup = analytics.setup;
```

`setup` instruments each server. On stateless HTTP that is one server per request. `middleware` handles the HTTP side:

- On `initialize` from a `2025-11-25` client, it adds PostHog's `Mcp-Session-Id` token to the response. xmcp streams that response, so the token can't be added from inside the server. The client sends the token on every request, which keeps the session and client name and version across stateless requests without server-side state. `2026-07-28` clients don't get a token; PostHog groups their calls through its `conversation_id` argument.
- After each response, it flushes the events that request captured.

If `src/middleware.ts` already has a default export, add `analytics.middleware` to the array. Remove any hand-written `$mcp_tool_call` middleware, or tool calls are counted twice.

## Options

`posthogAnalytics` accepts every [`instrument()` option](https://posthog.com/docs/mcp-analytics) from `@posthog/mcp`, such as `identify`, `beforeSend`, and `sendInitializeEvent`, plus:

| Option          | Description                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `client`        | Your `posthog-node` client. Required. Call `posthog.shutdown()` when the process exits.                                                                                                                |
| `waitUntil`     | Keeps the function running until the flush ends. Defaults to the Vercel request context when present.                                                                                                  |
| `sessionHeader` | Adds the `Mcp-Session-Id` token on `initialize`. Defaults to `true`. Set `false` to leave stateless HTTP responses unchanged; 2025-11-25 clients then lose client name and version after `initialize`. |

`serverBuild` defaults to `VERCEL_GIT_COMMIT_SHA` when that variable is set.

On Vercel (`xmcp build --vercel`) the flush runs in the platform's `waitUntil`, so the function stays alive until events are sent. On other hosts that freeze after the response, pass their `waitUntil`.

To attribute events to a user, pass `identify`. It receives the MCP request and the SDK context, where `http.authInfo` holds the verified token.

## Captured data

By default PostHog records tool arguments, results, and error messages, and adds `context`, `llm_model`, and `conversation_id` arguments to every listed tool. Turn each off with `captureParameters: false`, `captureResponses: false`, `captureErrorMessages: false`, `context: false`, `captureModel: false`, or `enableConversationId: false`.

## Transports

The middleware runs in xmcp's HTTP server, including Vercel builds. STDIO, Cloudflare Workers, and the framework adapters run `setup` but not the HTTP middleware, which does nothing there, so events leave on `posthog-node`'s own flush interval and stateless adapters keep no client name on later requests.

See the [runnable PostHog example](https://github.com/basementstudio/xmcp/tree/main/examples/posthog-http).
