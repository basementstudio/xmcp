export const ORDER_INTERVAL_MS = 5_000;
const RETENTION_MS = 60 * 60 * 1000;

export interface Order {
  orderId: string;
  total: number;
  currency: "USD";
  createdAt: string;
}

export function latestSequence(now = Date.now()): number {
  return Math.floor(now / ORDER_INTERVAL_MS);
}

export function orderAt(sequence: number): Order {
  return {
    orderId: `ord_${sequence}`,
    total: ((sequence * 37) % 500) + 5,
    currency: "USD",
    createdAt: new Date(sequence * ORDER_INTERVAL_MS).toISOString(),
  };
}

export function resumeAfter(
  cursor: string | null,
  maxAgeMs?: number
): { lastSeen: number; truncated: boolean } {
  const latest = latestSequence();
  if (cursor === null) return { lastSeen: latest, truncated: false };

  const oldestAllowed = latestSequence(
    Date.now() - Math.min(maxAgeMs ?? RETENTION_MS, RETENTION_MS)
  );
  const lastSeen = Number(cursor);
  if (!Number.isSafeInteger(lastSeen) || lastSeen > latest) {
    return { lastSeen: latest, truncated: true };
  }
  if (lastSeen < oldestAllowed - 1) {
    return { lastSeen: oldestAllowed - 1, truncated: true };
  }
  return { lastSeen, truncated: false };
}

export function untilOrder(sequence: number, signal: AbortSignal) {
  const delay = sequence * ORDER_INTERVAL_MS - Date.now();
  return new Promise<void>((resolve) => {
    if (delay <= 0 || signal.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, delay);
    signal.addEventListener("abort", finish, { once: true });
  });
}
