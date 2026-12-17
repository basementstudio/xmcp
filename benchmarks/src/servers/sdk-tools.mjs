import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { toolDescription, toolName, toolResultText } from "../workload.mjs";

const inputSchema = z.object({ a: z.number().int(), b: z.number().int() });

export function createServerFactory(toolCount) {
  return () => {
    const server = new McpServer({ name: "bench-sdk", version: "1.0.0" });
    for (let index = 0; index < toolCount; index++) {
      server.registerTool(
        toolName(index),
        {
          description: toolDescription(index),
          inputSchema,
          annotations: { readOnlyHint: true, idempotentHint: true },
        },
        async ({ a, b }) => ({
          content: [{ type: "text", text: toolResultText(a, b) }],
        })
      );
    }
    return server;
  };
}
