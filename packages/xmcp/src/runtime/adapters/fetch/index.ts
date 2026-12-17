import { type AuthInfo, createMcpHandler } from "@modelcontextprotocol/server";

import { httpRequestContextProvider } from "@/runtime/contexts/http-request-context";
import { withMcpSpans } from "@/runtime/otel";
import { isWebOriginAllowed } from "@/runtime/transports/http/cors/origin";
import { readMcpBody } from "@/runtime/transports/http/request-body";
import { extractClientInfoFromMessages } from "@/runtime/utils/client-info";
import { createServer } from "@/runtime/utils/server";

export interface XmcpHandlerOptions {
  authInfo?: AuthInfo;
}

// The SDK creates a fresh server for each request, including legacy clients.
const handler = createMcpHandler(withMcpSpans(createServer), {
  legacy: "stateless",
  maxSubscriptions: HTTP_CONFIG.maxSubscriptions,
});

/** Handle a host framework's Web Request without owning its server. */
export async function xmcpHandler(
  request: Request,
  options: XmcpHandlerOptions = {}
): Promise<Response> {
  if (!isWebOriginAllowed(request)) {
    return new Response(null, { status: 403 });
  }
  const body = await readMcpBody(request);
  if (body instanceof Response) return body;
  const { parsedBody } = body;

  return httpRequestContextProvider(
    {
      id: crypto.randomUUID(),
      headers: Object.fromEntries(request.headers.entries()),
      clientInfo: extractClientInfoFromMessages(parsedBody),
    },
    () => handler.fetch(request, { parsedBody, authInfo: options.authInfo })
  );
}
