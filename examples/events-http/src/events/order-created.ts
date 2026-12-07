import { z } from "zod";
import type {
  EventMetadata,
  EventPollHandler,
  EventStreamHandler,
  InferSchema,
} from "xmcp";

import {
  latestSequence,
  ORDER_INTERVAL_MS,
  orderAt,
  resumeAfter,
  untilOrder,
} from "../orders";

export const metadata: EventMetadata = {
  name: "order.created",
  description: "Fires when a customer places an order",
};

export const schema = {
  minTotal: z
    .number()
    .nonnegative()
    .optional()
    .describe("Only report orders at or above this total")
    .meta({ "x-mcp-header": "Min-Total" }),
};

export const payloadSchema = {
  orderId: z.string(),
  total: z.number(),
  currency: z.string(),
  createdAt: z.string().describe("ISO 8601 time the order was placed"),
};

type Arguments = InferSchema<typeof schema>;
type Payload = InferSchema<typeof payloadSchema>;

function toEvent(sequence: number) {
  const order = orderAt(sequence);
  return { eventId: order.orderId, timestamp: order.createdAt, data: order };
}

export const poll: EventPollHandler<Arguments, Payload> = (
  { minTotal = 0 },
  { cursor, maxEvents = 50, maxAgeMs }
) => {
  const { lastSeen, truncated } = resumeAfter(cursor, maxAgeMs);
  const latest = latestSequence();
  const events = [];
  let sequence = lastSeen;
  while (sequence < latest && events.length < maxEvents) {
    sequence += 1;
    if (orderAt(sequence).total >= minTotal) events.push(toEvent(sequence));
  }
  return {
    events,
    cursor: String(sequence),
    truncated,
    hasMore: sequence < latest,
    nextPollMs: ORDER_INTERVAL_MS,
  };
};

export const stream: EventStreamHandler<Arguments, Payload> = async function* (
  { minTotal = 0 },
  { cursor, maxAgeMs, signal }
) {
  const { lastSeen, truncated } = resumeAfter(cursor, maxAgeMs);
  yield { cursor: String(lastSeen), truncated };

  let sequence = lastSeen + 1;
  while (!signal.aborted) {
    await untilOrder(sequence, signal);
    if (signal.aborted) return;
    if (orderAt(sequence).total >= minTotal) {
      yield { ...toEvent(sequence), cursor: String(sequence) };
    } else {
      yield { cursor: String(sequence) };
    }
    sequence += 1;
  }
};
