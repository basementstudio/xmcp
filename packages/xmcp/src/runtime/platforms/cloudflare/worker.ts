import {
  type AuthInfo,
  createMcpHandler,
  preloadSchemas,
} from "@modelcontextprotocol/server";

import { httpRequestContextProvider } from "@/runtime/contexts/http-request-context";
import { withMcpSpans } from "@/runtime/otel";
import { isWebOriginAllowed } from "@/runtime/transports/http/cors/origin";
import { readMcpBody } from "@/runtime/transports/http/request-body";
import { extractClientInfoFromMessages } from "@/runtime/utils/client-info";
import { createServer } from "@/runtime/utils/server";
import type { WebMiddleware, WebMiddlewareContext } from "@/types/middleware";

import homeTemplate from "../../templates/home";
import { addCorsHeaders, handleCorsPreflightRequest } from "./cors";
import type { Env, ExecutionContext } from "./types";

const httpConfig = HTTP_CONFIG as {
  port: number;
  host: string;
  bodySizeLimit: number;
  endpoint: string;
  maxSubscriptions?: number;
  debug: boolean;
};

const templateConfig = TEMPLATE_CONFIG as {
  name?: string;
  description?: string;
  homePage?: string;
};

const middleware = INJECTED_MIDDLEWARE as
  (() => Promise<{ default?: WebMiddleware | WebMiddleware[] }>) | undefined;

let resolvedMiddlewarePromise: Promise<WebMiddleware[]> | null = null;

async function resolveWebMiddleware(): Promise<WebMiddleware[]> {
  if (!middleware) {
    return [];
  }

  if (!resolvedMiddlewarePromise) {
    resolvedMiddlewarePromise = middleware().then(
      (module) => normalizeWebMiddleware(module?.default),
      (error) => {
        resolvedMiddlewarePromise = null;
        throw error;
      }
    );
  }

  return resolvedMiddlewarePromise;
}

function normalizeWebMiddleware(defaultExport: unknown): WebMiddleware[] {
  if (Array.isArray(defaultExport)) {
    return defaultExport.filter(isWebMiddleware);
  }

  if (isWebMiddleware(defaultExport)) {
    return [defaultExport];
  }

  if (
    defaultExport &&
    typeof defaultExport === "object" &&
    "middleware" in defaultExport &&
    typeof (defaultExport as { middleware?: unknown }).middleware === "function"
  ) {
    return [(defaultExport as { middleware: WebMiddleware }).middleware];
  }

  return [];
}

function isWebMiddleware(value: unknown): value is WebMiddleware {
  return typeof value === "function";
}

async function runWebMiddleware(
  request: Request
): Promise<{ response?: Response; authInfo?: AuthInfo }> {
  const webMiddleware = await resolveWebMiddleware();

  if (webMiddleware.length === 0) {
    return {};
  }

  const context: WebMiddlewareContext = {
    auth: undefined,
    setAuth: (auth) => {
      context.auth = auth;
    },
  };

  for (const handler of webMiddleware) {
    const result = await handler(request, context);
    if (result instanceof Response) {
      return { response: result, authInfo: context.auth };
    }
  }

  return { authInfo: context.auth };
}

/**
 * Log a message if debug mode is enabled
 */
function log(message: string, ...args: unknown[]): void {
  if (httpConfig.debug) {
    console.log(`[Cloudflare-MCP] ${message}`, ...args);
  }
}

// Warm up the SDK's schema validators at isolate start instead of on the
// first request.
preloadSchemas();

// A fresh McpServer is built per request; no state survives between requests.
// responseMode "json" preserves the Worker's JSON-only response semantics.
const mcpHandler = createMcpHandler(withMcpSpans(createServer), {
  legacy: "stateless",
  responseMode: "json",
  maxSubscriptions: httpConfig.maxSubscriptions,
  onerror: (error) => log("MCP handler error:", error),
});

/**
 * Handle MCP requests
 */
async function handleMcpRequest(
  request: Request,
  requestOrigin: string | null,
  _ctx: ExecutionContext,
  authInfo?: AuthInfo
): Promise<Response> {
  const requestId = crypto.randomUUID();
  const body = await readMcpBody(request);
  if (body instanceof Response) return addCorsHeaders(body, requestOrigin);
  const requestPayload = body.parsedBody;
  const clientInfo = extractClientInfoFromMessages(requestPayload);

  // Convert Web Request headers to a format compatible with httpRequestContext
  const headers: Record<string, string | string[] | undefined> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });

  // Use the http request context provider to maintain request isolation
  return httpRequestContextProvider(
    { id: requestId, headers, clientInfo },
    async () => {
      try {
        const response = await mcpHandler.fetch(request, {
          authInfo,
          parsedBody: requestPayload,
        });
        return addCorsHeaders(response, requestOrigin);
      } catch (error) {
        console.error("[Cloudflare-MCP] Error handling MCP request:", error);
        const errorResponse = new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: "Internal server error",
            },
            id: null,
          }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
        return addCorsHeaders(errorResponse, requestOrigin);
      }
    }
  );
}

/**
 * Cloudflare Workers fetch handler
 */
export default {
  async fetch(
    request: Request,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const requestOrigin = request.headers.get("origin");

    log(`${request.method} ${pathname}`);

    const mcpEndpoint = httpConfig.endpoint?.startsWith("/")
      ? httpConfig.endpoint
      : `/${httpConfig.endpoint || "mcp"}`;

    if (pathname === mcpEndpoint && !isWebOriginAllowed(request)) {
      return new Response(null, { status: 403 });
    }
    if (request.method === "OPTIONS") {
      return handleCorsPreflightRequest(requestOrigin);
    }

    // Health check endpoint (no auth required)
    if (pathname === "/health") {
      const response = new Response(
        JSON.stringify({
          status: "ok",
          transport: "cloudflare-workers",
          mode: "stateless",
          auth: "none",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      );
      return addCorsHeaders(response, requestOrigin);
    }

    // Home page (no auth required)
    if (pathname === "/" && request.method === "GET") {
      const html = homeTemplate(
        mcpEndpoint,
        templateConfig.name,
        templateConfig.description
      );
      const response = new Response(html, {
        status: 200,
        headers: { "Content-Type": "text/html" },
      });
      return addCorsHeaders(response, requestOrigin);
    }

    // MCP endpoint
    if (pathname === mcpEndpoint) {
      try {
        const { response, authInfo } = await runWebMiddleware(request);
        if (response) {
          return addCorsHeaders(response, requestOrigin);
        }
        return handleMcpRequest(request, requestOrigin, _ctx, authInfo);
      } catch (error) {
        console.error("[Cloudflare-MCP] Middleware error:", error);
        const response = new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: "Internal server error",
            },
            id: null,
          }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
        return addCorsHeaders(response, requestOrigin);
      }
    }

    // 404 for unknown paths
    const response = new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
    return addCorsHeaders(response, requestOrigin);
  },
};
