/**
 * The JSON-RPC id an x402 response must carry. In a batch the response answers
 * the paid `tools/call`, so it takes that call's id; the first message's id
 * would be matched by the client to an unrelated request.
 */
export function extractRequestId(
  body: unknown,
  toolName?: string
): string | number | null {
  const messages: unknown[] = Array.isArray(body) ? body : [body];
  const call = toolName
    ? messages.find(
        (message) =>
          (message as { method?: unknown } | null)?.method === "tools/call" &&
          (message as { params?: { name?: unknown } }).params?.name === toolName
      )
    : undefined;
  const id = ((call ?? messages[0]) as { id?: string | number | null } | null)
    ?.id;
  return id ?? null;
}
