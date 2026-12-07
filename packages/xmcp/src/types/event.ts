import type { ComponentMetadata } from "./component";
import type { ToolSchema } from "./tool";

export type EventSchema = ToolSchema;
export type EventPayloadSchema = ToolSchema;

export type EventDeliveryMode = "poll" | "push";

export interface EventMetadata extends Omit<ComponentMetadata, "icons"> {
  name: string;
  description?: string;
  _meta?: Record<string, unknown>;
}

export type EventData = Record<string, unknown>;

export interface EventOccurrence<TData extends EventData = EventData> {
  eventId: string;
  timestamp: string;
  data: TData;
  _meta?: Record<string, unknown>;
}

export interface EventPollContext {
  cursor: string | null;
  maxEvents?: number;
  maxAgeMs?: number;
  signal: AbortSignal;
}

export interface EventPollResult<TData extends EventData = EventData> {
  events: EventOccurrence<TData>[];
  cursor: string | null;
  hasMore?: boolean;
  truncated?: boolean;
  nextPollMs?: number;
}

export type EventPollHandler<
  TArgs = Record<string, unknown>,
  TData extends EventData = EventData,
> = (
  args: TArgs,
  context: EventPollContext
) => EventPollResult<TData> | Promise<EventPollResult<TData>>;

export interface EventStreamContext {
  cursor: string | null;
  maxAgeMs?: number;
  signal: AbortSignal;
}

export interface StreamedEvent<
  TData extends EventData = EventData,
> extends EventOccurrence<TData> {
  cursor?: string | null;
}

export interface EventStreamPosition {
  cursor: string | null;
  truncated?: boolean;
}

export type EventStreamItem<TData extends EventData = EventData> =
  StreamedEvent<TData> | EventStreamPosition;

export type EventStreamHandler<
  TArgs = Record<string, unknown>,
  TData extends EventData = EventData,
> = (
  args: TArgs,
  context: EventStreamContext
) => AsyncIterable<EventStreamItem<TData>>;
