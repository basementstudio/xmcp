import type {
  JSONRPCMessage,
  McpServer,
  RequestId,
  Transport,
} from "@modelcontextprotocol/server";

import {
  SPAN_KIND_SERVER,
  SPAN_STATUS_ERROR,
  type SpanAttributes,
  type Tracing,
} from "./api";
import {
  type ClassifiedOutcome,
  datedRevision,
  isInputValidationResult,
  knownMethod,
  outcomeOfErrorCode,
  URL_ELICITATION_REQUIRED,
} from "./attributes";

interface InboundMessage {
  method: string;
  id?: RequestId;
  requestedName?: unknown;
  sharesIdWithAnotherMessage: boolean;
  envelopeRevision?: string;
  startTime: number;
  parentContext: unknown;
}

interface Answer {
  id: RequestId;
  result?: {
    isError?: unknown;
    content?: unknown;
    resultType?: unknown;
    protocolVersion?: unknown;
  };
  error?: { code?: unknown };
}

type Settlement = Answer | "closed" | "notification";

const NAMED_TARGET_ATTRIBUTES: Record<string, string> = {
  "tools/call": "gen_ai.tool.name",
  "prompts/get": "gen_ai.prompt.name",
};

const SERVER_FAILURES = new Set(["execution_failure"]);
const ENVELOPE_REVISION_META_KEY = "io.modelcontextprotocol/protocolVersion";
const MAX_REQUEST_ID_LENGTH = 128;

function classify(
  message: InboundMessage,
  settlement: Settlement
): ClassifiedOutcome {
  if (settlement === "notification") return { outcome: "success" };
  if (settlement === "closed") {
    return { outcome: "request_error", errorType: "cancelled" };
  }
  if (settlement.error) return outcomeOfErrorCode(settlement.error.code);
  if (settlement.result?.resultType === "input_required") {
    return { outcome: "input_required" };
  }
  const isFailedToolCall =
    message.method === "tools/call" && settlement.result?.isError === true;
  if (!isFailedToolCall) return { outcome: "success" };
  if (isInputValidationResult(settlement.result?.content)) {
    return { outcome: "request_error", errorType: "invalid_request" };
  }
  return { outcome: "execution_failure", errorType: "internal_error" };
}

function registeredTargetName(
  message: InboundMessage,
  settlement: Settlement
): string | undefined {
  if (typeof settlement !== "object") return undefined;
  const provesRegistered =
    settlement.result !== undefined ||
    settlement.error?.code === URL_ELICITATION_REQUIRED;
  const isNamedTarget =
    message.method in NAMED_TARGET_ATTRIBUTES &&
    typeof message.requestedName === "string";
  return provesRegistered &&
    isNamedTarget &&
    !message.sharesIdWithAnotherMessage
    ? (message.requestedName as string)
    : undefined;
}

function servedRevision(
  message: InboundMessage,
  settlement: Settlement
): string | undefined {
  if (message.method === "initialize" && typeof settlement === "object") {
    return datedRevision(settlement.result?.protocolVersion);
  }
  return message.envelopeRevision;
}

function writeMessageSpan(
  tracing: Tracing,
  callerAttributes: SpanAttributes,
  message: InboundMessage,
  settlement: Settlement
): void {
  const { outcome, errorType } = classify(message, settlement);
  const target = registeredTargetName(message, settlement);
  const attributes: SpanAttributes = {
    ...callerAttributes,
    "mcp.method.name": message.method,
    "vercel.rpc.outcome": outcome,
  };

  if (message.method === "tools/call") {
    attributes["gen_ai.operation.name"] = "execute_tool";
  }
  if (target) attributes[NAMED_TARGET_ATTRIBUTES[message.method]] = target;

  const requestId = message.id === undefined ? undefined : String(message.id);
  if (requestId && requestId.length <= MAX_REQUEST_ID_LENGTH) {
    attributes["jsonrpc.request.id"] = requestId;
  }

  const revision = servedRevision(message, settlement);
  if (revision) attributes["mcp.protocol.version"] = revision;
  if (errorType) attributes["error.type"] = errorType;

  const errorCode =
    typeof settlement === "object" ? settlement.error?.code : undefined;
  if (typeof errorCode === "number") {
    attributes["rpc.response.status_code"] = String(errorCode);
  }

  const span = tracing.tracer.startSpan(
    target ? `${message.method} ${target}` : message.method,
    { kind: SPAN_KIND_SERVER, startTime: message.startTime, attributes },
    message.parentContext
  );
  if (SERVER_FAILURES.has(outcome)) {
    span.setStatus({ code: SPAN_STATUS_ERROR });
  }
  span.end();
}

function readInboundMessage(
  received: JSONRPCMessage,
  tracing: Tracing
): InboundMessage | undefined {
  if (!("method" in received)) return undefined;
  const params = (received as { params?: Record<string, unknown> }).params;
  const meta = params?._meta as Record<string, unknown> | undefined;
  return {
    method: knownMethod(received.method),
    id: "id" in received ? received.id : undefined,
    requestedName: params?.name,
    sharesIdWithAnotherMessage: false,
    envelopeRevision: datedRevision(meta?.[ENVELOPE_REVISION_META_KEY]),
    startTime: Date.now(),
    parentContext: tracing.activeContext(),
  };
}

function isAnswer(message: JSONRPCMessage): message is JSONRPCMessage & Answer {
  return !("method" in message) && "id" in message && message.id !== undefined;
}

function traceTransport(
  transport: Transport,
  tracing: Tracing,
  callerAttributes: SpanAttributes
): void {
  const pending = new Map<RequestId, InboundMessage[]>();
  const { onmessage, onclose } = transport;
  const send = transport.send.bind(transport);

  const record = (message: InboundMessage, settlement: Settlement) => {
    try {
      writeMessageSpan(tracing, callerAttributes, message, settlement);
    } catch {
      return;
    }
  };

  const track = (received: JSONRPCMessage): InboundMessage | undefined => {
    try {
      const message = readInboundMessage(received, tracing);
      if (message?.id === undefined) return message;
      const sameId = pending.get(message.id);
      if (sameId) {
        for (const other of sameId) other.sharesIdWithAnotherMessage = true;
        message.sharesIdWithAnotherMessage = true;
        sameId.push(message);
      } else {
        pending.set(message.id, [message]);
      }
      return message;
    } catch {
      return undefined;
    }
  };

  const takeAnswered = (sent: JSONRPCMessage): InboundMessage | undefined => {
    if (!isAnswer(sent)) return undefined;
    const sameId = pending.get(sent.id);
    const message = sameId?.shift();
    if (sameId?.length === 0) pending.delete(sent.id);
    return message;
  };

  transport.onmessage = (received, extra) => {
    const message = track(received);
    try {
      onmessage?.(received, extra);
    } finally {
      if (message && message.id === undefined) {
        record(message, "notification");
      }
    }
  };

  transport.send = (sent, options) => {
    const message = takeAnswered(sent);
    if (message) record(message, sent as Answer);
    return send(sent, options);
  };

  transport.onclose = () => {
    for (const messages of pending.values()) {
      for (const message of messages) record(message, "closed");
    }
    pending.clear();
    onclose?.();
  };
}

export function traceServerMessages(
  server: McpServer,
  tracing: Tracing,
  callerAttributes: SpanAttributes
): void {
  const connect = server.connect.bind(server);
  server.connect = async (transport) => {
    await connect(transport);
    traceTransport(transport, tracing, callerAttributes);
  };
}
