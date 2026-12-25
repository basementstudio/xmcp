import { z } from "zod";

// Opening a page waits for navigation and bot checks, so allow more than a plain API call.
const REQUEST_TIMEOUT_MS = 90_000;
const API_URL = "https://staticbox.co/api/browser";

export const pageUrl = z
  .url({ protocol: /^https?$/ })
  .describe("Public http(s) URL to open in the hosted browser");

export const pageResponse = z.object({
  url: z.string(),
  title: z.string(),
  status: z.number().nullish(),
  truncated: z.boolean(),
  content: z.string(),
});
export const navigationResponse = z.object({ url: z.string() });
export const signInResponse = z.object({
  view_url: z.url(),
  expires: z.string(),
});
export const signInStatusResponse = z.object({
  active: z.boolean(),
  done: z.boolean(),
});

type ToolResult = {
  isError?: boolean;
  content: { type: "text"; text: string }[];
};

export type StaticBoxResult<T> =
  { ok: true; data: T } | { ok: false; error: string };

export function toolResult<T>(result: StaticBoxResult<T>): ToolResult {
  return {
    ...(result.ok ? {} : { isError: true }),
    content: [
      {
        type: "text",
        text: JSON.stringify(result.ok ? result.data : { error: result.error }),
      },
    ],
  };
}

function describeStatus(status: number) {
  if (status === 401) return "Check STATICBOX_API_KEY.";
  if (status === 402)
    return "The trial or paid period has ended. Sign in at https://staticbox.co to keep the box.";
  if (status === 422) return "The browser could not complete this action.";
  return "Try again later.";
}

export async function staticboxRequest<T extends z.ZodType>(
  path: "read" | "navigate" | "handoff",
  responseSchema: T,
  body?: Record<string, unknown>
): Promise<StaticBoxResult<z.infer<T>>> {
  const key = process.env.STATICBOX_API_KEY?.trim();
  if (!key)
    return {
      ok: false,
      error: "Set STATICBOX_API_KEY before using this example.",
    };
  try {
    const response = await fetch(`${API_URL}/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok)
      return {
        ok: false,
        error: `StaticBox returned HTTP ${response.status}. ${describeStatus(response.status)}`,
      };
    const parsed = responseSchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, error: "StaticBox returned an unexpected response." };
  } catch {
    return {
      ok: false,
      error: "StaticBox could not be reached or returned invalid JSON.",
    };
  }
}
