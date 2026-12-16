import type { McpServerSetup } from "@/types/mcp-middleware";

export function normalizeServerSetup(
  value: unknown
): McpServerSetup | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "function") {
    throw new Error("src/middleware.ts must export setup as a function");
  }
  return value as McpServerSetup;
}
