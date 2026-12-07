import { McpServer } from "@modelcontextprotocol/server";
import {
  configureServer,
  createMcpServer,
  loadEvents,
  loadPrompts,
  loadResources,
  loadTools,
} from "@/runtime/utils/server";

/**
 * Initializes and configures the MCP server with tools, prompts, and resources
 */
export async function initializeMcpServer(): Promise<McpServer> {
  const toolModulesPromise = loadTools();
  const promptModulesPromise = loadPrompts();
  const resourceModulesPromise = loadResources();
  const eventModulesPromise = loadEvents();
  const [toolModules, promptModules, resourceModules, eventModules] =
    await Promise.all([
      toolModulesPromise,
      promptModulesPromise,
      resourceModulesPromise,
      eventModulesPromise,
    ]);

  const server = createMcpServer();

  await configureServer(
    server,
    toolModules,
    promptModules,
    resourceModules,
    eventModules
  );

  return server;
}
