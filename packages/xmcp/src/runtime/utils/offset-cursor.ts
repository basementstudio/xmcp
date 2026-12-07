import { ProtocolError, ProtocolErrorCode } from "@modelcontextprotocol/server";

// The cursor is the offset of the next page. It carries everything needed to
// continue, so stateless HTTP keeps no listing state between requests.
export function encodeOffsetCursor(offset: number): string {
  return btoa(String(offset));
}

export function decodeOffsetCursor(cursor: string, total: number): number {
  let offset = Number.NaN;
  try {
    offset = Number(atob(cursor));
  } catch {
    // Reported as an invalid cursor below.
  }
  if (!Number.isSafeInteger(offset) || offset <= 0 || offset >= total) {
    throw new ProtocolError(
      ProtocolErrorCode.InvalidParams,
      `Invalid cursor: ${cursor}`
    );
  }
  return offset;
}

export function paginate<T>(
  items: readonly T[],
  cursor: string | undefined,
  pageSize: number
): { page: T[]; nextCursor?: string } {
  const start =
    cursor === undefined ? 0 : decodeOffsetCursor(cursor, items.length);
  const end = start + pageSize;
  return {
    page: items.slice(start, end),
    ...(end < items.length ? { nextCursor: encodeOffsetCursor(end) } : {}),
  };
}
