import type { TemplateConfig } from "@/config/schemas";

export const SERVER_CARD_SCHEMA =
  "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json";

export const WELL_KNOWN_SERVER_CARD_PATH = "/.well-known/mcp/server-card.json";

export const SERVER_CARD_HEADERS = {
  "Content-Type": "application/mcp-server-card+json",
  "Cache-Control": "public, max-age=3600, must-revalidate",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET",
  "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
  "Access-Control-Expose-Headers": "ETag",
} as const;

export function endpointServerCardPath(endpoint: string): string {
  return `${endpoint.replace(/\/+$/, "")}/server-card`;
}

export function buildServerCard({
  origin,
  endpoint,
  version,
  template,
}: {
  origin: string;
  endpoint: string;
  version: string;
  template?: TemplateConfig;
}): Record<string, unknown> {
  const reversedName = new URL(origin).hostname.split(".").reverse().join(".");
  const card: Record<string, unknown> = {
    $schema: SERVER_CARD_SCHEMA,
    name: `${reversedName}/mcp`,
    version,
    description: template?.description,
    title: template?.name,
    remotes: [{ type: "streamable-http", url: `${origin}${endpoint}` }],
  };
  if (template?.icons?.length) {
    card.icons = template.icons;
  }
  return card;
}
