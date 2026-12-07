const OTEL_API_KEY = Symbol.for("opentelemetry.js.api.1");
const TRACER_NAME = "xmcp";

export const SPAN_KIND_SERVER = 1;
export const SPAN_STATUS_ERROR = 2;

export type SpanAttributes = Record<string, string>;

interface Span {
  setStatus(status: { code: number }): unknown;
  end(): void;
}

interface Tracer {
  startSpan(
    name: string,
    options: { kind: number; startTime: number; attributes: SpanAttributes },
    context?: unknown
  ): Span;
}

interface OtelGlobalApi {
  trace?: { getTracer(name: string): Tracer };
  context?: { active(): unknown };
}

export interface Tracing {
  tracer: Tracer;
  activeContext(): unknown;
}

export function getRegisteredTracing(): Tracing | undefined {
  const registry = globalThis as Record<symbol, OtelGlobalApi | undefined>;
  const api = registry[OTEL_API_KEY];
  if (!api?.trace) return undefined;

  const contextManager = api.context;
  return {
    tracer: api.trace.getTracer(TRACER_NAME),
    activeContext: () => contextManager?.active(),
  };
}
