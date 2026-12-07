import type {
  McpRequestContext,
  McpServer,
} from "@modelcontextprotocol/server";

import { getRegisteredTracing, type SpanAttributes } from "./api";
import { clientName, datedRevision } from "./attributes";
import { traceServerMessages } from "./message-spans";

const RPC_ROUTE = "mcp";

function callerAttributes(ctx: McpRequestContext): SpanAttributes {
  const headers = ctx.requestInfo?.headers;
  const attributes: SpanAttributes = {
    "vercel.rpc.route": RPC_ROUTE,
    "vercel.rpc.client.name": clientName(
      headers?.get("user-agent"),
      ctx.authInfo?.clientId
    ),
    "vercel.rpc.auth.outcome": ctx.authInfo ? "authorized" : "anonymous",
  };
  const revision = datedRevision(headers?.get("mcp-protocol-version"));
  if (revision) attributes["mcp.protocol.version"] = revision;
  return attributes;
}

function instrument(server: McpServer, ctx: McpRequestContext): void {
  try {
    const tracing = getRegisteredTracing();
    if (tracing) traceServerMessages(server, tracing, callerAttributes(ctx));
  } catch {
    return;
  }
}

export function withMcpSpans(
  createServer: () => Promise<McpServer>
): (ctx: McpRequestContext) => Promise<McpServer> {
  return async (ctx) => {
    const server = await createServer();
    instrument(server, ctx);
    return server;
  };
}
