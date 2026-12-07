const AI_CATALOG_SPEC_VERSION = "0.9";

export function GET(request: Request) {
  const catalog = {
    specVersion: AI_CATALOG_SPEC_VERSION,
    entries: [
      {
        identifier: "urn:air:xmcp.dev:docs:mcp",
        displayName: "xmcp docs",
        type: "application/mcp-server-card+json",
        url: new URL("/mcp/server-card", request.url).href,
      },
    ],
  };

  return Response.json(catalog, {
    headers: {
      "Content-Type": "application/ai-catalog+json",
      "Cache-Control": "public, max-age=3600, must-revalidate",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
