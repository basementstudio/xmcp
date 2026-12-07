export type MessageOutcome =
  "success" | "input_required" | "request_error" | "execution_failure";

export interface ClassifiedOutcome {
  outcome: MessageOutcome;
  errorType?: string;
}

const KNOWN_METHODS = new Set([
  "initialize",
  "server/discover",
  "ping",
  "tools/list",
  "tools/call",
  "resources/list",
  "resources/read",
  "resources/templates/list",
  "resources/subscribe",
  "resources/unsubscribe",
  "prompts/list",
  "prompts/get",
  "completion/complete",
  "logging/setLevel",
  "notifications/initialized",
  "notifications/cancelled",
  "notifications/progress",
  "notifications/roots/list_changed",
  "tasks/get",
  "tasks/result",
  "tasks/list",
  "tasks/cancel",
  "subscriptions/listen",
]);

export function knownMethod(method: unknown): string {
  return typeof method === "string" && KNOWN_METHODS.has(method)
    ? method
    : "other";
}

const DATED_REVISION = /^\d{4}-\d{2}-\d{2}$/;

export function datedRevision(value: unknown): string | undefined {
  return typeof value === "string" && DATED_REVISION.test(value)
    ? value
    : undefined;
}

const USER_AGENT_CLIENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/claude-code/i, "claude-code"],
  [/^Claude-User\b/i, "claude"],
  [/codex/i, "codex"],
  [/^Cursor\b/i, "cursor"],
  [/opencode/i, "opencode"],
  [/^openai-mcp\b/i, "chatgpt"],
  [/Visual Studio Code|\bvscode\b|copilot/i, "vscode"],
  [/windsurf|codeium/i, "windsurf"],
  [/gemini/i, "gemini"],
  [/^v0\b/i, "v0"],
  [/mcp-inspector|modelcontextprotocol\/inspector/i, "mcp-inspector"],
];

const CLIENT_ID_HOSTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(^|\.)claude\.ai$/, "claude"],
  [/(^|\.)(chatgpt|openai)\.com$/, "chatgpt"],
  [/(^|\.)v0\.(app|dev)$/, "v0"],
];

const USER_AGENT_RUNTIMES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^ai-sdk\b/i, "ai-sdk"],
  [/^(node|undici|node-fetch|axios)\b/i, "node"],
  [/^(python-httpx2?|python-requests|python-urllib|aiohttp)\b/i, "python"],
  [/^Go-http-client\b/i, "go"],
  [/^Bun\b/i, "bun"],
  [/^Deno\b/i, "deno"],
  [/^curl\b/i, "curl"],
];

function firstMatch(
  rules: ReadonlyArray<readonly [RegExp, string]>,
  candidate: string | undefined
): string | undefined {
  if (!candidate) return undefined;
  return rules.find(([pattern]) => pattern.test(candidate))?.[1];
}

function clientIdHost(clientId: unknown): string | undefined {
  if (typeof clientId !== "string" || !/^https:\/\//i.test(clientId)) {
    return undefined;
  }
  try {
    return new URL(clientId).hostname;
  } catch {
    return undefined;
  }
}

export function clientName(
  userAgent: string | null | undefined,
  clientId: unknown
): string {
  const agent = userAgent?.slice(0, 256);
  return (
    firstMatch(USER_AGENT_CLIENTS, agent) ??
    firstMatch(CLIENT_ID_HOSTS, clientIdHost(clientId)) ??
    firstMatch(USER_AGENT_RUNTIMES, agent) ??
    "other"
  );
}

const REQUEST_ERROR_TYPES = new Map<number, string>([
  [-32700, "invalid_request"],
  [-32600, "invalid_request"],
  [-32601, "not_found"],
  [-32602, "invalid_request"],
  [-32002, "not_found"],
  [-32021, "invalid_request"],
  [-32022, "invalid_request"],
]);

export const URL_ELICITATION_REQUIRED = -32042;

export function outcomeOfErrorCode(code: unknown): ClassifiedOutcome {
  if (code === URL_ELICITATION_REQUIRED) return { outcome: "input_required" };
  const errorType =
    typeof code === "number" ? REQUEST_ERROR_TYPES.get(code) : undefined;
  return errorType
    ? { outcome: "request_error", errorType }
    : { outcome: "execution_failure", errorType: "internal_error" };
}

const INPUT_VALIDATION_PREFIXES = [
  "Input validation error:",
  "Invalid arguments for tool",
];

export function isInputValidationResult(content: unknown): boolean {
  if (!Array.isArray(content)) return false;
  const text = (content[0] as { text?: unknown } | undefined)?.text;
  return (
    typeof text === "string" &&
    INPUT_VALIDATION_PREFIXES.some((prefix) => text.startsWith(prefix))
  );
}
