import {
  McpServer,
  ProtocolError,
  ProtocolErrorCode,
  SUBSCRIPTION_ID_META_KEY,
  type ServerContext,
} from "@modelcontextprotocol/server";
import { z } from "zod/v3";

import type {
  EventDeliveryMode,
  EventOccurrence,
  EventPollHandler,
  EventStreamHandler,
  EventStreamItem,
  StreamedEvent,
} from "@/types/event";
import type {
  McpAuthorize,
  McpAuthorizeContext,
  McpEventMetadata,
} from "@/types/mcp-middleware";

import {
  getRequestContext,
  withRequestContext,
} from "../contexts/request-context";
import { toMcpMetadata } from "./component-metadata";
import {
  assertNameHeader,
  assertParamHeaders,
  findParamHeaderDeclarations,
  type ParamHeaderDeclaration,
} from "./event-headers";
import { canStreamEvents } from "./event-loader";
import { paginate } from "./offset-cursor";
import {
  type ToolSchemaInput,
  toolSchemaToStandardSchema,
} from "./schema-compat";
import type { EventFile } from "./server";
import { pathToName } from "./tools";
import { resolveToolClientInfo } from "./transformers/tool";

export const EVENTS_EXTENSION = "io.modelcontextprotocol/events";

const EVENTS_PAGE_SIZE = 50;
const JSON_SCHEMA_TARGET = "draft-2020-12";

const DEFAULT_HEARTBEAT_MS = 30_000;
const MIN_HEARTBEAT_MS = 5_000;
const MAX_HEARTBEAT_MS = 55_000;

const EventErrorCode = {
  NotFound: -32023,
  Unsupported: -32026,
} as const;

const listEventsParamsSchema = z
  .object({ cursor: z.string().optional() })
  .passthrough()
  .optional();

const subscriptionFields = {
  name: z.string(),
  arguments: z.record(z.unknown()).optional(),
  cursor: z.string().nullable().optional(),
  maxAgeMs: z.number().int().nonnegative().optional(),
};

const pollEventsParamsSchema = z
  .object({
    ...subscriptionFields,
    maxEvents: z.number().int().positive().optional(),
  })
  .passthrough();

const streamEventsParamsSchema = z
  .object({
    ...subscriptionFields,
    heartbeatMs: z.number().int().positive().optional(),
  })
  .passthrough();

type SubscriptionParams = z.infer<typeof pollEventsParamsSchema> &
  z.infer<typeof streamEventsParamsSchema>;

type SubscriptionMethod = "events/poll" | "events/stream";

interface EventDefinition {
  name: string;
  metadata: McpEventMetadata;
  descriptor: Record<string, unknown>;
  paramHeaders: ParamHeaderDeclaration[];
  validateArguments: (value: unknown) => Promise<Record<string, unknown>>;
  poll?: EventPollHandler;
  stream?: EventStreamHandler;
}

function toStandardSchema(
  value: unknown,
  field: "schema" | "payloadSchema",
  eventName: string
) {
  if (value === undefined) return toolSchemaToStandardSchema({});
  if (typeof value !== "object" || value === null) {
    throw new Error(
      `Invalid ${field} for event "${eventName}". Expected a zod schema or Record<string, z.ZodType>`
    );
  }
  return toolSchemaToStandardSchema(value as ToolSchemaInput);
}

function toEventDefinition(
  path: string,
  eventModule: EventFile
): EventDefinition {
  const name = eventModule.metadata?.name ?? pathToName(path);
  const { description, _meta } = toMcpMetadata({
    ...eventModule.metadata,
    name,
  });
  const inputSchema = toStandardSchema(eventModule.schema, "schema", name);
  const payloadSchema = toStandardSchema(
    eventModule.payloadSchema,
    "payloadSchema",
    name
  );
  const poll =
    typeof eventModule.poll === "function" ? eventModule.poll : undefined;
  const stream =
    typeof eventModule.stream === "function" && canStreamEvents()
      ? eventModule.stream
      : undefined;
  const delivery: EventDeliveryMode[] = [
    ...(poll ? (["poll"] as const) : []),
    ...(stream ? (["push"] as const) : []),
  ];

  const metadata: McpEventMetadata = Object.freeze({
    name,
    ...(description === undefined ? {} : { description }),
    ...(eventModule.metadata?.tags === undefined
      ? {}
      : { tags: Object.freeze([...eventModule.metadata.tags]) }),
    ...(_meta === undefined ? {} : { _meta: Object.freeze({ ..._meta }) }),
  });

  const inputJsonSchema = inputSchema["~standard"].jsonSchema.input({
    target: JSON_SCHEMA_TARGET,
  });

  return {
    name,
    metadata,
    paramHeaders: findParamHeaderDeclarations(name, inputJsonSchema),
    descriptor: {
      name,
      ...(description === undefined ? {} : { description }),
      delivery,
      inputSchema: inputJsonSchema,
      payloadSchema: payloadSchema["~standard"].jsonSchema.output({
        target: JSON_SCHEMA_TARGET,
      }),
      ...(_meta === undefined ? {} : { _meta }),
    },
    validateArguments: async (value) => {
      const result = await inputSchema["~standard"].validate(value);
      if (result.issues) {
        const details = result.issues
          .map(({ message, path }) =>
            path?.length ? `${path.join(".")}: ${message}` : message
          )
          .join("; ");
        throw new ProtocolError(
          ProtocolErrorCode.InvalidParams,
          `Invalid arguments for event "${name}": ${details}`
        );
      }
      return result.value as Record<string, unknown>;
    },
    poll,
    stream,
  };
}

function eventNotFound(name: string) {
  return new ProtocolError(EventErrorCode.NotFound, `Unknown event: ${name}`, {
    kind: "event",
  });
}

function deliveryUnsupported(name: string, mode: EventDeliveryMode) {
  return new ProtocolError(
    EventErrorCode.Unsupported,
    `Event "${name}" does not offer ${mode} delivery`,
    { feature: "deliveryMode", value: mode }
  );
}

function toOccurrence(
  name: string,
  { eventId, timestamp, data, _meta }: EventOccurrence
) {
  return { eventId, name, timestamp, data, ...(_meta ? { _meta } : {}) };
}

function isStreamedEvent(item: EventStreamItem): item is StreamedEvent {
  return "eventId" in item;
}

function toErrorObject(error: unknown) {
  if (error instanceof ProtocolError) {
    return {
      code: error.code,
      message: error.message,
      ...(error.data === undefined ? {} : { data: error.data }),
    };
  }
  return {
    code: ProtocolErrorCode.InternalError,
    message: error instanceof Error ? error.message : "Internal error",
  };
}

function grantHeartbeatMs(requested: number | undefined): number {
  return Math.min(
    MAX_HEARTBEAT_MS,
    Math.max(MIN_HEARTBEAT_MS, requested ?? DEFAULT_HEARTBEAT_MS)
  );
}

function whenAborted(
  signal: AbortSignal
): Promise<IteratorReturnResult<undefined>> {
  const done = { done: true as const, value: undefined };
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(done);
    signal.addEventListener("abort", () => resolve(done), { once: true });
  });
}

async function streamEvents(
  definition: EventDefinition,
  stream: EventStreamHandler,
  args: Record<string, unknown>,
  params: SubscriptionParams,
  ctx: ServerContext
) {
  const subscriptionMeta = { [SUBSCRIPTION_ID_META_KEY]: ctx.mcpReq.id };
  const { signal } = ctx.mcpReq;
  const heartbeatMs = grantHeartbeatMs(params.heartbeatMs);
  let cursor = params.cursor ?? null;
  let open = true;
  let heartbeat: ReturnType<typeof setTimeout> | undefined;

  const send = async (method: string, payload: Record<string, unknown>) => {
    clearTimeout(heartbeat);
    const _meta = {
      ...(payload._meta as Record<string, unknown> | undefined),
      ...subscriptionMeta,
    };
    await ctx.mcpReq.notify({ method, params: { ...payload, _meta } });
    if (open) {
      heartbeat = setTimeout(() => {
        send("notifications/events/heartbeat", { cursor }).catch(() => {});
      }, heartbeatMs);
    }
  };

  const iterator = stream(args, {
    cursor,
    maxAgeMs: params.maxAgeMs,
    signal,
  })[Symbol.asyncIterator]();
  const aborted = whenAborted(signal);
  const nextItem = () => {
    const pending = iterator.next();
    pending.catch(() => {});
    return Promise.race([pending, aborted]);
  };
  const deliver = async (item: EventStreamItem) => {
    if (isStreamedEvent(item)) {
      if (item.cursor !== undefined) cursor = item.cursor;
      await send("notifications/events/event", {
        ...toOccurrence(definition.name, item),
        cursor,
      });
      return;
    }
    cursor = item.cursor;
    if (item.truncated) {
      await send("notifications/events/active", {
        cursor,
        truncated: true,
        heartbeatMs,
      });
    }
  };
  let finished = false;

  try {
    const first = await nextItem().catch((error: unknown) => {
      finished = true;
      throw error;
    });
    if (first.done) {
      finished = !signal.aborted;
      return { _meta: subscriptionMeta };
    }
    const start = isStreamedEvent(first.value) ? undefined : first.value;
    if (start) cursor = start.cursor;
    await send("notifications/events/active", {
      cursor,
      truncated: start?.truncated ?? false,
      heartbeatMs,
    });
    if (!start) await deliver(first.value);

    try {
      while (!signal.aborted) {
        const next = await nextItem().catch((error: unknown) => {
          finished = true;
          throw error;
        });
        if (next.done) {
          finished = !signal.aborted;
          break;
        }
        await deliver(next.value);
      }
    } catch (error) {
      if (!signal.aborted) {
        await send("notifications/events/terminated", {
          error: toErrorObject(error),
        }).catch(() => {});
      }
    }
  } finally {
    open = false;
    clearTimeout(heartbeat);
    if (!finished) {
      Promise.resolve(iterator.return?.()).catch(() => {});
    }
  }

  return { _meta: subscriptionMeta };
}

export function addEventsToServer(
  server: McpServer,
  eventModules: Map<string, EventFile>,
  authorize?: McpAuthorize
): McpServer {
  if (eventModules.size === 0) return server;

  const definitions = [...eventModules].map(([path, eventModule]) =>
    toEventDefinition(path, eventModule)
  );
  const definitionsByName = new Map<string, EventDefinition>();
  for (const definition of definitions) {
    if (definitionsByName.has(definition.name)) {
      throw new Error(`Event "${definition.name}" is defined more than once`);
    }
    definitionsByName.set(definition.name, definition);
  }

  const authorizationContext = (
    method: McpAuthorizeContext["method"],
    params: Record<string, unknown>
  ) =>
    Object.freeze({
      ...getRequestContext(),
      method,
      params: Object.freeze(params),
    }) as McpAuthorizeContext;

  const isAllowed = async (
    definition: EventDefinition,
    context: McpAuthorizeContext,
    operation: "list" | "subscribe"
  ) =>
    !authorize ||
    (await authorize(
      context,
      { type: "event", name: definition.name, metadata: definition.metadata },
      operation
    )) === true;

  const resolveSubscription = async (
    method: SubscriptionMethod,
    params: SubscriptionParams,
    ctx: ServerContext
  ) => {
    const headers =
      ctx.mcpReq.envelope === undefined
        ? undefined
        : getRequestContext().http?.headers;
    if (headers) assertNameHeader(headers, params.name);
    const definition = definitionsByName.get(params.name);
    const rawArguments = params.arguments ?? {};
    const context = authorizationContext(method, {
      name: params.name,
      arguments: Object.freeze({ ...rawArguments }),
    });
    if (!definition || !(await isAllowed(definition, context, "subscribe"))) {
      throw eventNotFound(params.name);
    }
    if (headers) {
      assertParamHeaders(headers, rawArguments, definition.paramHeaders);
    }
    const args = await definition.validateArguments(rawArguments);
    return { definition, args };
  };

  server.server.registerCapabilities({
    extensions: { [EVENTS_EXTENSION]: {} },
  });

  server.server.setRequestHandler(
    "events/list",
    { params: listEventsParamsSchema },
    (params, ctx) =>
      withRequestContext(ctx, resolveToolClientInfo(ctx), async () => {
        const context = authorizationContext(
          "events/list",
          params?.cursor === undefined ? {} : { cursor: params.cursor }
        );
        const decisions = await Promise.all(
          definitions.map((definition) =>
            isAllowed(definition, context, "list")
          )
        );
        const allowed = definitions.filter((_, index) => decisions[index]);
        const { page, nextCursor } = paginate(
          allowed,
          params?.cursor,
          EVENTS_PAGE_SIZE
        );
        return {
          events: page.map(({ descriptor }) => descriptor),
          ...(nextCursor === undefined ? {} : { nextCursor }),
        };
      })
  );

  server.server.setRequestHandler(
    "events/poll",
    { params: pollEventsParamsSchema },
    (params, ctx) =>
      withRequestContext(ctx, resolveToolClientInfo(ctx), async () => {
        const { definition, args } = await resolveSubscription(
          "events/poll",
          params,
          ctx
        );
        if (!definition.poll)
          throw deliveryUnsupported(definition.name, "poll");
        const result = await definition.poll(args, {
          cursor: params.cursor ?? null,
          maxEvents: params.maxEvents,
          maxAgeMs: params.maxAgeMs,
          signal: ctx.mcpReq.signal,
        });
        return {
          events: result.events.map((event) =>
            toOccurrence(definition.name, event)
          ),
          cursor: result.cursor ?? null,
          truncated: result.truncated ?? false,
          hasMore: result.hasMore ?? false,
          ...(result.nextPollMs === undefined
            ? {}
            : { nextPollMs: result.nextPollMs }),
        };
      })
  );

  server.server.setRequestHandler(
    "events/stream",
    { params: streamEventsParamsSchema },
    (params, ctx) =>
      withRequestContext(ctx, resolveToolClientInfo(ctx), async () => {
        const { definition, args } = await resolveSubscription(
          "events/stream",
          params,
          ctx
        );
        if (!definition.stream) {
          throw deliveryUnsupported(definition.name, "push");
        }
        return streamEvents(definition, definition.stream, args, params, ctx);
      })
  );

  return server;
}
