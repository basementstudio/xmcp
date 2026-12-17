import type { McpServerSetup } from "@/types/mcp-middleware";

export function normalizeServerSetup(
  value: unknown
): McpServerSetup | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "function") {
    throw new Error("src/middleware.ts must export setup as a function");
  }
  const setup = value as McpServerSetup;
  return (server) => {
    server.registerTool = rejectRegistration;
    server.registerPrompt = rejectRegistration;
    server.registerResource = rejectRegistration;
    return setup(server);
  };
}

function rejectRegistration(): never {
  throw new Error(
    "Cannot register components in setup. Use xmcp component files so authorization and middleware apply."
  );
}
