# Vercel MCP observability

This example sends xmcp's MCP spans to the [MCP observability](https://vercel.com/docs/observability/mcp) tab on Vercel. `src/middleware.ts` registers `@vercel/otel`; xmcp writes one span per MCP message through it.

Deploy it to Vercel, then in **Settings → Tracing** turn tracing on and add a sampling rule for `/mcp` at 100%. Call `greet` and `fail` from any MCP client and open **Observability → MCP** to see successful and failed tool calls.

To build locally from the repository root:

```sh
pnpm install
pnpm build
pnpm --filter vercel-observability build
pnpm --filter vercel-observability start
```

The MCP endpoint is `http://localhost:3001/mcp`. Without Vercel's tracing endpoint, `@vercel/otel` exports nothing locally.
