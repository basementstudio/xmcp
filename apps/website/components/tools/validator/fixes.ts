const spec = "https://modelcontextprotocol.io/specification/2025-11-25";

export const fixes = {
  cli: {
    label: "Inspect servers from the CLI",
    href: "/docs/core-concepts/external-clients#inspecting-servers-from-the-cli",
  },
  http: {
    label: "HTTP transport options",
    href: "/docs/configuration/transports#http-transport",
  },
  cors: {
    label: "Allowed origins (CORS)",
    href: "/docs/configuration/transports#cors",
  },
  stdio: {
    label: "STDIO silent mode",
    href: "/docs/configuration/transports#silent-mode",
  },
  connect: {
    label: "Verify the connection",
    href: "/docs/getting-started/connecting#verify-the-connection",
  },
  card: {
    label: "MCP Server Card",
    href: "/docs/discoverability/mcp-server-card",
  },
  serverInfo: {
    label: "Server info",
    href: "/docs/configuration/server-info",
  },
  schema: {
    label: "Tool schema definition",
    href: "/docs/core-concepts/tools#schema-definition",
  },
  metadata: {
    label: "Tool metadata",
    href: "/docs/core-concepts/tools#metadata",
  },
  annotations: {
    label: "Tool annotations",
    href: "/docs/core-concepts/tools#annotations",
  },
  output: {
    label: "Structured outputs",
    href: "/docs/core-concepts/tools#structured-outputs",
  },
  prompts: { label: "Prompts", href: "/docs/core-concepts/prompts" },
  resources: { label: "Resources", href: "/docs/core-concepts/resources" },
  auth: {
    label: "How MCP authentication works",
    href: "/docs/guides/authentication#how-mcp-authentication-works",
  },
  jsonrpc: { label: "MCP base protocol", href: `${spec}/basic` },
  lifecycle: { label: "MCP lifecycle", href: `${spec}/basic/lifecycle` },
  transport: { label: "MCP transports", href: `${spec}/basic/transports` },
  toolNames: { label: "MCP tool names", href: `${spec}/server/tools` },
} as const satisfies Record<string, { label: string; href: string }>;

export type FixId = keyof typeof fixes;

export function isExternal(href: string) {
  return href.startsWith("https://");
}
