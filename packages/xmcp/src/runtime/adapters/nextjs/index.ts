import { randomUUID } from "node:crypto";

import { createMcpHandler } from "@modelcontextprotocol/server";

import { httpRequestContextProvider } from "@/runtime/contexts/http-request-context";
import { setHttpRequestContext } from "@/runtime/contexts/http-request-context";
import { withMcpSpans } from "@/runtime/otel";
import { isWebOriginAllowed } from "@/runtime/transports/http/cors/origin";
import { readMcpBody } from "@/runtime/transports/http/request-body";
import { extractClientInfoFromMessages } from "@/runtime/utils/client-info";
import {
  buildServerCard,
  SERVER_CARD_HEADERS,
} from "@/runtime/utils/server-card";

import { initializeMcpServer } from "./handler/server-lifecycle";

// A fresh McpServer is built per request; no state survives between requests.
// 2026-07-28 traffic is served natively, 2025-era traffic through the SDK's
// stateless fallback.
const mcpHandler = createMcpHandler(withMcpSpans(initializeMcpServer), {
  legacy: "stateless",
  maxSubscriptions: HTTP_CONFIG.maxSubscriptions,
});

/**
 * Main handler for MCP requests in Next.js runtime.
 * Validates, parses, and routes to the MCP server.
 */
export async function xmcpHandler(request: Request): Promise<Response> {
  if (!isWebOriginAllowed(request)) {
    return new Response(null, { status: 403 });
  }
  const id = randomUUID();
  const requestHeaders = Object.fromEntries(request.headers.entries());

  return httpRequestContextProvider(
    { id, headers: requestHeaders, clientInfo: undefined },
    async () => {
      try {
        const body = await readMcpBody(request);
        if (body instanceof Response) return body;
        const { parsedBody } = body;
        if (request.method === "POST") {
          setHttpRequestContext({
            clientInfo: extractClientInfoFromMessages(parsedBody),
          });
        }

        return await mcpHandler.fetch(request, {
          authInfo: request.auth,
          parsedBody,
        });
      } catch (error) {
        console.error("[Next.js MCP] Error handling MCP request:", error);
        return Response.json(
          {
            jsonrpc: "2.0",
            error: { code: -32603, message: "Internal server error" },
            id: null,
          },
          { status: 500 }
        );
      }
    }
  );
}

// Re-export auth types and handlers
export {
  type AuthConfig,
  type OAuthProtectedResourceMetadata,
  resourceMetadataHandler,
  resourceMetadataOptions,
  type VerifyToken,
  withAuth,
} from "./auth";

/**
 * MCP Server Card handler for Next.js route files (SEP-2127).
 * Mount it at `<endpoint>/server-card`, the recommended location, and
 * optionally at `/.well-known/mcp/server-card.json` for discovery scanners.
 *
 * @example
 * // app/mcp/server-card/route.ts
 * import { serverCardHandler } from "@xmcp/adapter";
 * export { serverCardHandler as GET };
 */
export function serverCardHandler(request: Request): Response {
  const card = buildServerCard({
    origin: new URL(request.url).origin,
    endpoint: HTTP_CONFIG.endpoint,
    version: SERVER_INFO.version,
    template: TEMPLATE_CONFIG,
  });
  return Response.json(card, { headers: SERVER_CARD_HEADERS });
}
