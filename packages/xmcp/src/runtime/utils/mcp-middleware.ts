import type {
  McpServer,
  RequestTypeMap,
  ServerContext,
} from "@modelcontextprotocol/server";

import type {
  McpAuthorize,
  McpMiddleware,
  McpMiddlewareContext,
  McpMiddlewareResult,
  McpToolMetadata,
} from "@/types/mcp-middleware";

import {
  getRequestContext,
  withRequestContext,
} from "../contexts/request-context";
import {
  createAuthorizationMiddleware,
  createComponentRegistry,
  recordComponents,
} from "./mcp-authorization";
import type { AuthorizeSkill } from "./skills";
import {
  type McpToolHandler,
  resolveToolClientInfo,
} from "./transformers/tool";

export function normalizeMcpMiddleware(value: unknown): McpMiddleware[] {
  if (value === undefined) return [];
  const handlers = Array.isArray(value) ? [...value] : [value];
  if (!handlers.every((handler) => typeof handler === "function")) {
    throw new Error(
      "src/middleware.ts must export mcp as a function or an array of functions"
    );
  }
  return handlers;
}

/** Share one dispatch implementation and one request scope for every operation. */
function createMiddlewareRunner(
  middleware: readonly McpMiddleware[],
  reuseCurrentRequest = false
) {
  const chain = [...middleware];
  return (
    operation: Pick<McpMiddlewareContext, "method" | "params"> & {
      readonly tool?: { readonly metadata: McpToolMetadata };
    },
    ctx: ServerContext,
    handler: () => McpMiddlewareResult | Promise<McpMiddlewareResult>
  ) =>
    withRequestContext(
      ctx,
      resolveToolClientInfo(ctx),
      async () => {
        if (chain.length === 0) return handler();
        const context: McpMiddlewareContext = Object.freeze({
          ...getRequestContext(),
          ...operation,
          params: Object.freeze({ ...operation.params }),
        }) as McpMiddlewareContext;
        let lastIndex = -1;
        const dispatch = async (
          index: number
        ): Promise<McpMiddlewareResult> => {
          if (index <= lastIndex) {
            throw new Error("MCP middleware next() can only be called once");
          }
          lastIndex = index;
          const current = chain[index];
          return current
            ? current(context, () => dispatch(index + 1))
            : handler();
        };
        return dispatch(0);
      },
      reuseCurrentRequest
    );
}

/** Copy JSON-like metadata so freezing the view never freezes registration inputs. */
function snapshotMetadata<T>(
  value: T,
  seen = new WeakMap<object, unknown>()
): T {
  if (value === null || typeof value !== "object") return value;
  const prototype = Object.getPrototypeOf(value);
  if (
    !Array.isArray(value) &&
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    return value;
  }
  const existing = seen.get(value);
  if (existing) return existing as T;
  const copy = Array.isArray(value) ? [] : Object.create(prototype);
  seen.set(value, copy);
  for (const key of Object.keys(value)) {
    const item = snapshotMetadata(value[key as keyof T], seen);
    // Define inherited keys explicitly so setters such as __proto__ never run.
    if (key in copy) {
      Object.defineProperty(copy, key, { value: item, enumerable: true });
    } else {
      copy[key] = item;
    }
  }
  return Object.freeze(copy) as T;
}

/** Tool middleware stays inside SDK input/output validation and tool-error handling. */
export function wrapToolWithMiddleware(
  handler: McpToolHandler,
  metadata: McpToolMetadata,
  middleware: readonly McpMiddleware[]
): McpToolHandler {
  // Without middleware there is no consumer for a frozen tool snapshot.
  // Authorization may still have opened a scope before SDK validation.
  if (middleware.length === 0) {
    return (args, ctx) =>
      withRequestContext(
        ctx,
        resolveToolClientInfo(ctx),
        async () => handler(args, ctx),
        true
      );
  }

  const run = createMiddlewareRunner(middleware, true);
  const tool = Object.freeze({ metadata: snapshotMetadata(metadata) });
  return (args, ctx) =>
    run(
      {
        method: "tools/call",
        params: { name: tool.metadata.name, arguments: args },
        tool,
      },
      ctx,
      () => handler(args, ctx)
    ) as ReturnType<McpToolHandler>;
}

const requestMethods = new Set([
  "tools/list",
  "prompts/get",
  "prompts/list",
  "resources/read",
  "resources/list",
  "resources/templates/list",
  "completion/complete",
] as const);
type RequestMethod = typeof requestMethods extends Set<infer M> ? M : never;
type RequestHandler = (
  request: RequestTypeMap[RequestMethod],
  ctx: ServerContext
) => McpMiddlewareResult | Promise<McpMiddlewareResult>;

/**
 * McpServer installs listing/completion handlers lazily during registration and
 * has no public handler getter. Decorate that public registration seam only
 * while registering components, then restore it even if registration fails.
 * This retains SDK catalog/URI/completion behavior and runs the chain once,
 * including ResourceTemplate list/read/complete callbacks and generated UI resources.
 *
 * An `authorize` policy runs before user middleware. Its tools/call check wraps
 * the SDK handler itself, so a denied tool is rejected before argument
 * validation, exactly like an unknown tool.
 */
export function registerWithMcpMiddleware(
  server: McpServer,
  middleware: readonly McpMiddleware[],
  register: (authorizeSkill?: AuthorizeSkill) => void,
  authorize?: McpAuthorize
): void {
  const protocol = server.server;
  const original = protocol.setRequestHandler;
  const registry = authorize ? createComponentRegistry() : undefined;
  const authorization =
    authorize && registry
      ? createAuthorizationMiddleware(authorize, registry)
      : undefined;
  const run = createMiddlewareRunner(
    authorization ? [authorization, ...middleware] : middleware
  );
  const authorizeToolCall = authorization
    ? createMiddlewareRunner([authorization])
    : undefined;
  protocol.setRequestHandler = ((
    method: string,
    ...registration: unknown[]
  ) => {
    if (registration.length === 1 && typeof registration[0] === "function") {
      const handler = registration[0] as RequestHandler;
      if (requestMethods.has(method as RequestMethod)) {
        registration[0] = (
          request: RequestTypeMap[RequestMethod],
          ctx: ServerContext
        ) =>
          run(
            { method: request.method, params: request.params ?? {} },
            ctx,
            () => handler(request, ctx)
          );
      } else if (method === "tools/call" && authorizeToolCall && registry) {
        registration[0] = (
          request: RequestTypeMap["tools/call"],
          ctx: ServerContext
        ) => {
          const tool = registry.tools.get(request.params.name);
          // Unknown tools keep the SDK's own error.
          if (!tool) return handler(request as never, ctx);
          return authorizeToolCall(
            {
              method: "tools/call",
              params: {
                name: request.params.name,
                arguments: request.params.arguments ?? {},
              },
              tool: { metadata: tool.metadata },
            },
            ctx,
            () => handler(request as never, ctx)
          );
        };
      }
    }
    Reflect.apply(original, protocol, [method, ...registration]);
  }) as typeof original;
  try {
    if (registry) {
      const authorizeSkill: AuthorizeSkill = async (ctx, uri, operation) => {
        const component = registry.resources.get(uri);
        return (
          !component || (await authorize!(ctx, component, operation)) === true
        );
      };
      recordComponents(server, registry, snapshotMetadata, () =>
        register(authorizeSkill)
      );
    } else {
      register();
    }
  } finally {
    protocol.setRequestHandler = original;
  }
}
