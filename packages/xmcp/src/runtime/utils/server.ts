import { Implementation, McpServer } from "@modelcontextprotocol/server";
import { ZodRawShape } from "zod/v3";

import type {
  EventMetadata,
  EventPollHandler,
  EventStreamHandler,
} from "@/types/event";
import { PromptMetadata } from "@/types/prompt";
import { ResourceCompletions, ResourceMetadata } from "@/types/resource";
import { ToolMetadata } from "@/types/tool";

import { filterComponents } from "./component-visibility";
import { loadEventModules, reportEventLoadIssues } from "./event-loader";
import { addEventsToServer } from "./events";
import { createExecutionLogger } from "./execution-logger";
import { uIResourceRegistry } from "./ext-apps-registry";
import { normalizeAuthorize } from "./mcp-authorization";
import {
  normalizeMcpMiddleware,
  registerWithMcpMiddleware,
} from "./mcp-middleware";
import { loadPromptModules, reportPromptLoadIssues } from "./prompt-loader";
import { addPromptsToServer, PromptArgsRawShape } from "./prompts";
import {
  loadResourceModules,
  reportResourceLoadIssues,
} from "./resource-loader";
import { addResourcesToServer } from "./resources";
import { normalizeServerSetup } from "./server-setup";
import { addSkillsToServer } from "./skills";
import { loadToolModules, reportToolLoadIssues } from "./tool-loader";
import { addToolsToServer } from "./tools";
import { UserPromptHandler } from "./transformers/prompt";
import { UserResourceHandler } from "./transformers/resource";
import { UserToolHandler } from "./transformers/tool";
import type { StandardFieldSchema } from "./schema-compat";

export type ToolFile = {
  metadata: ToolMetadata;
  schema: ZodRawShape | StandardFieldSchema;
  outputSchema?: ZodRawShape | StandardFieldSchema;
  default: UserToolHandler;
};

export type PromptFile = {
  metadata: PromptMetadata;
  schema: PromptArgsRawShape;
  default: UserPromptHandler;
};

export type ResourceFile = {
  metadata: ResourceMetadata;
  schema: ZodRawShape;
  complete?: ResourceCompletions;
  default: UserResourceHandler;
};

export type EventFile = {
  metadata?: EventMetadata;
  schema?: ZodRawShape | StandardFieldSchema;
  payloadSchema?: ZodRawShape | StandardFieldSchema;
  poll?: EventPollHandler;
  stream?: EventStreamHandler;
};

export const injectedTools = INJECTED_TOOLS as Record<
  string,
  () => Promise<ToolFile>
>;

export const injectedPrompts = INJECTED_PROMPTS as Record<
  string,
  () => Promise<PromptFile>
>;

export const injectedResources = INJECTED_RESOURCES as Record<
  string,
  () => Promise<ResourceFile>
>;

// Older compilers do not inject skills.
export const injectedSkills =
  typeof INJECTED_SKILLS === "undefined" ? [] : (INJECTED_SKILLS ?? []);

export const injectedEvents: Record<string, () => Promise<unknown>> =
  typeof INJECTED_EVENTS === "undefined" ? {} : (INJECTED_EVENTS ?? {});

export const INJECTED_CONFIG = SERVER_INFO as Implementation & {
  instructions?: string;
};

/* Loads all modules and injects them into the server */
// would be better as a class and use dependency injection perhaps
export async function configureServer(
  server: McpServer,
  toolModules: Map<string, ToolFile>,
  promptModules: Map<string, PromptFile>,
  resourceModules: Map<string, ResourceFile>,
  eventModules: Map<string, EventFile> = new Map()
): Promise<McpServer> {
  // Shared setup also serves STDIO and adapters that do not mount HTTP middleware.
  const middlewareModule = await INJECTED_MIDDLEWARE?.();
  const middleware = normalizeMcpMiddleware(middlewareModule?.mcp);
  const authorize = normalizeAuthorize(middlewareModule?.authorize);
  const setup = normalizeServerSetup(middlewareModule?.setup);
  // Older compilers do not inject this optional feature flag.
  const executionLogger =
    typeof OBSERVABILITY_CONFIG !== "undefined" && OBSERVABILITY_CONFIG.enabled
      ? createExecutionLogger()
      : undefined;
  if (executionLogger) middleware.unshift(executionLogger.middleware);
  uIResourceRegistry.clear();

  // Older compilers do not inject this optional configuration.
  const components =
    typeof COMPONENTS_CONFIG === "undefined" ? undefined : COMPONENTS_CONFIG;

  registerWithMcpMiddleware(
    server,
    middleware,
    (authorizeSkill) => {
      addToolsToServer(
        server,
        filterComponents(toolModules, components),
        middleware
      );
      addPromptsToServer(server, filterComponents(promptModules, components));
      addResourcesToServer(
        server,
        filterComponents(resourceModules, components),
        executionLogger?.registerResource
      );
      addSkillsToServer(
        server,
        injectedSkills,
        components,
        executionLogger?.registerResource,
        authorizeSkill
      );
      addEventsToServer(
        server,
        filterComponents(eventModules, components),
        authorize
      );
    },
    authorize
  );
  await setup?.(server);
  return server;
}

export async function loadTools() {
  const { toolModules, skippedTools } = await loadToolModules(injectedTools);
  reportToolLoadIssues(skippedTools);
  return toolModules;
}

export async function loadPrompts() {
  const { promptModules, skippedPrompts } =
    await loadPromptModules(injectedPrompts);
  reportPromptLoadIssues(skippedPrompts);
  return promptModules;
}

export async function loadResources() {
  const { resourceModules, skippedResources } =
    await loadResourceModules(injectedResources);
  reportResourceLoadIssues(skippedResources);
  return resourceModules;
}

export async function loadEvents() {
  const { eventModules, skippedEvents } =
    await loadEventModules(injectedEvents);
  reportEventLoadIssues(skippedEvents);
  return eventModules;
}

/** Creates the SDK server from the injected server info and cache hints. */
export function createMcpServer(): McpServer {
  const { instructions, ...serverInfo } = INJECTED_CONFIG;
  // Older compilers do not inject this optional configuration.
  const cacheHints =
    typeof CACHE_HINTS_CONFIG === "undefined" ? undefined : CACHE_HINTS_CONFIG;
  return new McpServer(serverInfo, { instructions, cacheHints });
}

export async function createServer() {
  const server = createMcpServer();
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
  return configureServer(
    server,
    toolModules,
    promptModules,
    resourceModules,
    eventModules
  );
}
