import { McpServer } from "@modelcontextprotocol/server";
import { ZodRawShape } from "zod/v3";

import { getX402Registry, isPaidHandler } from "@/plugins/x402";
import type { McpMiddleware } from "@/types/mcp-middleware";
import { ToolMetadata } from "@/types/tool";

import { toMcpMetadata } from "./component-metadata";
import { uIResourceRegistry } from "./ext-apps-registry";
import { wrapToolWithMiddleware } from "./mcp-middleware";
import { isReactFile } from "./react";
import {
  assertObjectInputSchema,
  isStandardFieldSchema,
  type ToolSchemaInput,
  toolSchemaToStandardSchema,
} from "./schema-compat";
import { ToolFile } from "./server";
import type { McpToolHandler } from "./transformers/tool";
import { transformToolHandler } from "./transformers/tool";
import { flattenMeta, hasUIMeta } from "./ui/flatten-meta";
import { splitUIMetaNested } from "./ui/split-meta";

/** Validates if a value is a valid Zod schema object */
export function isZodRawShape(value: unknown): value is ZodRawShape {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  for (const val of Object.values(value)) {
    if (typeof val !== "object" || val === null) return false;
    if (!("parse" in val) || typeof val.parse !== "function") return false;
  }
  return true;
}

export function pathToName(path: string): string {
  const fileName = path.split("/").pop() || path;
  return fileName.replace(/\.[^/.]+$/, "");
}

/** Ensures toolConfig has its own annotations object with a title */
export function ensureAnnotations(
  toolConfig: Pick<ToolMetadata, "name" | "annotations">
): void {
  toolConfig.annotations = { ...(toolConfig.annotations ?? {}) };
  if (toolConfig.annotations.title === undefined) {
    toolConfig.annotations.title = toolConfig.name;
  }
}

/** Loads tools and injects them into the server */
export function addToolsToServer(
  server: McpServer,
  toolModules: Map<string, ToolFile>,
  middleware: readonly McpMiddleware[] = []
): McpServer {
  toolModules.forEach((toolModule, path) => {
    const { default: handler, metadata, schema, outputSchema } = toolModule;
    const toolConfig: ToolMetadata = Object.assign(
      { description: "No description provided" },
      metadata
    );
    if (!Object.hasOwn(toolConfig, "name")) toolConfig.name = pathToName(path);

    if (toolConfig.enabled === false) return;

    // Register paid tools in x402 registry if plugin is installed
    if (isPaidHandler(handler)) {
      const registry = getX402Registry();
      if (registry) {
        registry.set(toolConfig.name, handler.__x402);
      }
    }

    // A schema is either a `{ field: zodSchema }` map or a complete schema.
    let toolSchema: ToolSchemaInput = {};
    if (isStandardFieldSchema(schema)) {
      assertObjectInputSchema(schema, toolConfig.name);
      toolSchema = schema;
    } else if (isZodRawShape(schema)) {
      toolSchema = schema as unknown as ToolSchemaInput;
    } else if (schema !== undefined && schema !== null) {
      console.warn(
        `Invalid schema for tool "${toolConfig.name}" at ${path}. Expected a zod schema or Record<string, z.ZodType>`
      );
    }

    let toolOutputSchema: ToolSchemaInput | undefined;
    if (outputSchema !== undefined && outputSchema !== null) {
      if (isStandardFieldSchema(outputSchema)) {
        toolOutputSchema = outputSchema;
      } else if (isZodRawShape(outputSchema)) {
        toolOutputSchema = outputSchema as unknown as ToolSchemaInput;
      } else {
        throw new Error(
          `Invalid outputSchema for tool "${toolConfig.name}" at ${path}. Expected a zod schema or Record<string, z.ZodType>`
        );
      }
    }

    // Make sure tools has annotations with a title
    ensureAnnotations(toolConfig);

    let toolSpecificMeta =
      toolConfig.tags === undefined
        ? toolConfig._meta
        : toMcpMetadata(toolConfig)._meta;
    const isReact = isReactFile(path);
    const uiWidget = hasUIMeta(toolSpecificMeta) || isReact;

    if (uiWidget) {
      const mcpuiResourceUri = `ui://app/${toolConfig.name}.html`;

      const ui = { ...toolSpecificMeta?.ui };
      ui.resourceUri ||= mcpuiResourceUri;
      const uiSplit = splitUIMetaNested({ ...toolSpecificMeta, ui });
      toolSpecificMeta = uiSplit.toolMeta;
      const resourceSpecificMeta = uiSplit.resourceMeta;

      // Ensure CSP resource domains includes esm.sh
      resourceSpecificMeta.ui = resourceSpecificMeta.ui || {};
      resourceSpecificMeta.ui.csp = resourceSpecificMeta.ui.csp || {};
      resourceSpecificMeta.ui.csp.resourceDomains =
        resourceSpecificMeta.ui.csp.resourceDomains || [];

      if (
        !resourceSpecificMeta.ui.csp.resourceDomains.includes("https://esm.sh")
      ) {
        resourceSpecificMeta.ui.csp.resourceDomains.push("https://esm.sh");
      }

      uIResourceRegistry.add(toolConfig.name, {
        name: toolConfig.name,
        uri: mcpuiResourceUri,
        handler,
        mimeType: "text/html;profile=mcp-app",
        _meta: resourceSpecificMeta,
        toolPath: isReact ? path : undefined,
      });
    }

    const flattenedToolMeta = toolSpecificMeta
      ? flattenMeta(toolSpecificMeta)
      : {};
    const meta = uiWidget ? flattenedToolMeta : undefined;
    let transformedHandler;

    if (isReact) {
      transformedHandler = async (args: any, extra: any) => ({
        content: [{ type: "text", text: "" }],
        _meta: meta,
        structuredContent: {
          args,
        },
      });
    } else {
      transformedHandler = transformToolHandler(
        handler,
        meta,
        toolOutputSchema,
        toolConfig.name
      );
    }

    const toolConfigFormatted = {
      title: toolConfig.annotations?.title,
      description: toolConfig.description,
      // Assemble Standard Schemas so user schemas work regardless of which
      // zod instance or major created them.
      inputSchema: toolSchemaToStandardSchema(toolSchema),
      outputSchema: toolOutputSchema
        ? toolSchemaToStandardSchema(toolOutputSchema, { strict: true })
        : undefined,
      annotations: toolConfig.annotations,
      icons: toolConfig.icons,
      _meta: flattenedToolMeta, // Use flattened metadata for MCP protocol
    };

    server.registerTool(
      toolConfig.name,
      toolConfigFormatted,
      wrapToolWithMiddleware(
        transformedHandler as McpToolHandler,
        {
          name: toolConfig.name,
          description: toolConfigFormatted.description,
          annotations: toolConfigFormatted.annotations,
          icons: toolConfigFormatted.icons,
          tags: toolConfig.tags,
          _meta: toolConfigFormatted._meta,
        },
        middleware
      ) as never
    );
  });

  return server;
}
