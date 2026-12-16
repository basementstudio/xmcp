import type { Implementation } from "@modelcontextprotocol/server";

import type { HttpHeaders } from "@/runtime/contexts/http-request-context";
import type { JsonRpcMessage } from "@/runtime/transports/http/base-streamable-http";
import type { McpClientInfo } from "@/types/client-info";

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const parseClientInfoCandidate = (
  candidate: unknown
): McpClientInfo | undefined => {
  if (!isObject(candidate)) {
    return undefined;
  }

  if (
    typeof candidate.name !== "string" ||
    typeof candidate.version !== "string"
  ) {
    return undefined;
  }

  const result: McpClientInfo = {
    name: candidate.name,
    version: candidate.version,
  };

  if (typeof candidate.title === "string") {
    result.title = candidate.title;
  }

  if (typeof candidate.websiteUrl === "string") {
    result.websiteUrl = candidate.websiteUrl;
  }

  if (typeof candidate.description === "string") {
    result.description = candidate.description;
  }

  return result;
};

export const mapImplementationToClientInfo = (
  implementation: Implementation | undefined
): McpClientInfo | undefined => {
  return parseClientInfoCandidate(implementation);
};

export const extractClientInfoFromMessage = (
  message: JsonRpcMessage | undefined
): McpClientInfo | undefined => {
  if (!message || message.method !== "initialize") {
    return undefined;
  }

  if (!isObject(message.params)) {
    return undefined;
  }

  return parseClientInfoCandidate(message.params.clientInfo);
};

export const extractClientInfoFromMessages = (
  payload: unknown
): McpClientInfo | undefined => {
  if (!Array.isArray(payload)) {
    return extractClientInfoFromMessage(payload as JsonRpcMessage);
  }

  for (const message of payload) {
    const clientInfo = extractClientInfoFromMessage(message);
    if (clientInfo) {
      return clientInfo;
    }
  }

  return undefined;
};

const clientInfoFields = new Map<string, keyof McpClientInfo>([
  ["x-mcp-client-name", "name"],
  ["x-mcp-client-version", "version"],
  ["x-mcp-client-title", "title"],
  ["x-mcp-client-website-url", "websiteUrl"],
  ["x-mcp-client-description", "description"],
]);

export const extractClientInfoFromHeaders = (
  headers: HttpHeaders
): McpClientInfo | undefined => {
  const candidate: Partial<McpClientInfo> = {};
  for (const key of Object.keys(headers)) {
    const field = clientInfoFields.get(key.toLowerCase());
    // Keep the first case-insensitive match, even if its value is blank.
    if (!field || Object.hasOwn(candidate, field)) continue;
    const value = headers[key];
    const first = Array.isArray(value) ? value[0] : value;
    candidate[field] =
      typeof first === "string" ? first.trim() || undefined : undefined;
  }
  return parseClientInfoCandidate(candidate);
};
