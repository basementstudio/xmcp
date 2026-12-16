import { AsyncLocalStorage } from "node:async_hooks";
import {
  encodeSessionId,
  instrument,
  MCP_SESSION_HEADER,
  newSessionId,
  type McpAnalytics,
  type MCPAnalyticsOptions,
} from "@posthog/mcp";
import type { PostHog } from "posthog-node";
import type { McpServerSetup, Middleware } from "xmcp";

type WaitUntil = (promise: Promise<unknown>) => void;

export interface PostHogAnalyticsOptions extends MCPAnalyticsOptions {
  client: PostHog;
  waitUntil?: WaitUntil;
  sessionHeader?: boolean;
}

export interface PostHogAnalytics {
  setup: McpServerSetup;
  middleware: Middleware;
}

interface InitializeMessage {
  method?: unknown;
  params?: {
    protocolVersion?: unknown;
    clientInfo?: { name?: unknown; version?: unknown };
  };
}

interface VercelRequestContext {
  get?: () => { waitUntil?: WaitUntil } | undefined;
}

const VERCEL_REQUEST_CONTEXT = Symbol.for("@vercel/request-context");
const SESSIONLESS_PROTOCOL_REVISION = "2026-07-28";
const DRAFT_PROTOCOL_REVISION = "draft";
const DATED_REVISION = /^\d{4}-\d{2}-\d{2}$/;

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function isSessionlessRevision(revision: string | undefined): boolean {
  if (revision === DRAFT_PROTOCOL_REVISION) return true;
  return (
    revision !== undefined &&
    DATED_REVISION.test(revision) &&
    revision >= SESSIONLESS_PROTOCOL_REVISION
  );
}

function sessionTokenForInitialize(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  const message = body as InitializeMessage;
  if (message.method !== "initialize") return;
  const protocolVersion = nonEmptyString(message.params?.protocolVersion);
  if (isSessionlessRevision(protocolVersion)) return;
  return encodeSessionId({
    sessionId: newSessionId(),
    clientName: nonEmptyString(message.params?.clientInfo?.name),
    clientVersion: nonEmptyString(message.params?.clientInfo?.version),
    protocolVersion,
  });
}

function vercelWaitUntil(): WaitUntil | undefined {
  const registry = globalThis as Record<
    symbol,
    VercelRequestContext | undefined
  >;
  return registry[VERCEL_REQUEST_CONTEXT]?.get?.()?.waitUntil;
}

function deploymentBuild(): Pick<MCPAnalyticsOptions, "serverBuild"> {
  const commit = nonEmptyString(process.env.VERCEL_GIT_COMMIT_SHA);
  return commit ? { serverBuild: commit } : {};
}

export function posthogAnalytics({
  client,
  waitUntil,
  sessionHeader = true,
  ...options
}: PostHogAnalyticsOptions): PostHogAnalytics {
  const requestAnalytics = new AsyncLocalStorage<McpAnalytics[]>();
  const instrumentOptions = { ...deploymentBuild(), ...options };

  const setup: McpServerSetup = (server) => {
    const analytics = instrument(server, client, instrumentOptions);
    requestAnalytics.getStore()?.push(analytics);
  };

  const middleware: Middleware = (request, response, next) => {
    if (typeof next !== "function") return;
    if (
      sessionHeader &&
      request.method === "POST" &&
      !request.headers[MCP_SESSION_HEADER]
    ) {
      const token = sessionTokenForInitialize(request.body);
      if (token) {
        request.headers[MCP_SESSION_HEADER] = token;
        response.setHeader(MCP_SESSION_HEADER, token);
      }
    }

    const instrumented: McpAnalytics[] = [];
    const keepAlive = waitUntil ?? vercelWaitUntil();
    response.on("close", () => {
      if (instrumented.length === 0) return;
      const flushed = Promise.allSettled(
        instrumented.map((analytics) => analytics.flush())
      );
      keepAlive?.(flushed);
    });
    requestAnalytics.run(instrumented, next);
  };

  return { setup, middleware };
}
