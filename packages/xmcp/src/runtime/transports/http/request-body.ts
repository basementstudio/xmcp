import { readRequestBody } from "@modelcontextprotocol/server";

export async function readMcpBody(
  request: Request
): Promise<{ parsedBody?: unknown } | Response> {
  if (request.method !== "POST") return {};
  const body = await readRequestBody(
    request.clone(),
    HTTP_CONFIG.bodySizeLimit
  );
  if (body.tooLarge) return new Response(null, { status: 413 });
  try {
    return { parsedBody: JSON.parse(body.text) };
  } catch {
    return {};
  }
}
