import type { FixId } from "./fixes";

export type Severity = "error" | "warning" | "info";
export type Source = "input" | "protocol" | "schema" | "transport" | "client";

interface Rule {
  severity: Severity;
  source: Source;
  title: string;
  remedy: string;
  fix?: FixId;
}

const pasteHelp =
  "Paste a server card, CLI inspect or list output, a list result, JSON-RPC messages or curl -i output.";

export const rules = {
  "too-large": {
    severity: "error",
    source: "input",
    title: "Input is larger than 1 MiB",
    remedy: "Paste one response at a time, or trim long lists.",
    fix: "cli",
  },
  "no-json": {
    severity: "error",
    source: "input",
    title: "No JSON object or array found",
    remedy: pasteHelp,
    fix: "cli",
  },
  "json-syntax": {
    severity: "error",
    source: "input",
    title: "JSON syntax error",
    remedy:
      "Paste the complete response body. Check quotes, commas and brackets, or copy the output of the CLI with --json.",
    fix: "cli",
  },
  "json-incomplete": {
    severity: "error",
    source: "input",
    title: "JSON ends before it closes",
    remedy:
      "The paste is cut off. Copy the full output; the CLI prints complete results with --json.",
    fix: "cli",
  },
  unrecognized: {
    severity: "warning",
    source: "input",
    title: "Document type not recognized",
    remedy: pasteHelp,
    fix: "cli",
  },
  credential: {
    severity: "warning",
    source: "input",
    title: "Possible credential in the input",
    remedy:
      "Nothing leaves this tab, but rotate the secret if this text was shared anywhere, and redact it before copying the input elsewhere.",
  },
  "partial-page": {
    severity: "info",
    source: "input",
    title: "Only the first page is included",
    remedy:
      "The result has nextCursor. The CLI's list command follows pagination and returns every item.",
    fix: "cli",
  },
  "inspect-empty": {
    severity: "warning",
    source: "input",
    title: "Server details are null",
    remedy:
      "The server did not report serverInfo or a protocol version. Re-run inspect and read stderr for connection errors.",
    fix: "cli",
  },
  html: {
    severity: "error",
    source: "transport",
    title: "Response is an HTML page, not MCP",
    remedy:
      "The URL serves a website or an error page. Point the client at the MCP endpoint, which is /mcp unless http.endpoint changes it.",
    fix: "http",
  },
  "stray-lines": {
    severity: "error",
    source: "transport",
    title: "Non-JSON text between messages",
    remedy:
      "On STDIO, stdout must carry only JSON-RPC. Write logs to stderr, or enable silent mode in xmcp.",
    fix: "stdio",
  },
  "http-redirect": {
    severity: "warning",
    source: "transport",
    title: "Endpoint redirects",
    remedy:
      "Configure the client with the final URL. Clients may refuse to follow redirects for POST or drop credentials on the way.",
    fix: "connect",
  },
  "http-401": {
    severity: "error",
    source: "transport",
    title: "Authentication required (401)",
    remedy:
      "Send the credentials the server expects. If WWW-Authenticate names resource_metadata, use a client that supports MCP OAuth.",
    fix: "auth",
  },
  "http-403": {
    severity: "error",
    source: "transport",
    title: "Request forbidden (403)",
    remedy:
      "Check credentials and scopes. xmcp also answers 403 when a request carries an Origin that http.cors.origin does not list.",
    fix: "cors",
  },
  "http-404": {
    severity: "error",
    source: "transport",
    title: "Endpoint not found (404)",
    remedy:
      "Check the path. xmcp serves MCP at /mcp unless http.endpoint changes it.",
    fix: "http",
  },
  "http-405": {
    severity: "info",
    source: "transport",
    title: "HTTP method not allowed (405)",
    remedy:
      "Expected when a server has no standalone SSE stream. Send JSON-RPC messages with POST.",
    fix: "transport",
  },
  "http-406": {
    severity: "error",
    source: "transport",
    title: "Accept header rejected",
    remedy: "Send Accept: application/json, text/event-stream with every POST.",
    fix: "transport",
  },
  "http-413": {
    severity: "error",
    source: "transport",
    title: "Request body too large (413)",
    remedy:
      "Send a smaller request, or raise http.bodySizeLimit and any body parser limit in front of xmcp.",
    fix: "http",
  },
  "http-415": {
    severity: "error",
    source: "transport",
    title: "Content type rejected",
    remedy: "Send Content-Type: application/json with a JSON-RPC body.",
    fix: "transport",
  },
  "http-5xx": {
    severity: "error",
    source: "transport",
    title: "Server error (5xx)",
    remedy:
      "Check the server logs. If a proxy answered, confirm it forwards POST bodies and streamed responses.",
    fix: "connect",
  },
  "content-type": {
    severity: "warning",
    source: "transport",
    title: "Unexpected Content-Type",
    remedy:
      "Answer MCP POST requests with application/json or text/event-stream, matching the body you send.",
    fix: "transport",
  },
  "session-required": {
    severity: "error",
    source: "transport",
    title: "Server requires a session",
    remedy:
      "This server is stateful. Send the Mcp-Session-Id from the initialize response on later requests, or use a stateless transport.",
    fix: "transport",
  },
  "session-header": {
    severity: "info",
    source: "transport",
    title: "Server issued a session ID",
    remedy:
      "Clients must repeat Mcp-Session-Id on every later request. xmcp's stateless HTTP transport does not issue one.",
    fix: "transport",
  },
  "parse-error": {
    severity: "error",
    source: "transport",
    title: "Server could not parse the request",
    remedy:
      "Send one complete JSON-RPC object per POST, encoded as UTF-8 JSON.",
    fix: "transport",
  },
  "jsonrpc-version": {
    severity: "error",
    source: "protocol",
    title: 'jsonrpc must be "2.0"',
    remedy: 'Set jsonrpc to the string "2.0" on every message.',
    fix: "jsonrpc",
  },
  "message-shape": {
    severity: "error",
    source: "protocol",
    title: "Not a request, notification or response",
    remedy:
      "Requests have method and id, notifications have method only, and responses have id with result or error.",
    fix: "jsonrpc",
  },
  "id-type": {
    severity: "error",
    source: "protocol",
    title: "Invalid message id",
    remedy:
      "Use a string or integer id. Only error responses to unreadable requests may use null.",
    fix: "jsonrpc",
  },
  "result-and-error": {
    severity: "error",
    source: "protocol",
    title: "Response has both result and error",
    remedy: "Return exactly one of result or error.",
    fix: "jsonrpc",
  },
  "result-shape": {
    severity: "error",
    source: "protocol",
    title: "Result is not an object",
    remedy:
      "MCP results are JSON objects. Return {} when there is nothing to report.",
    fix: "jsonrpc",
  },
  "error-shape": {
    severity: "error",
    source: "protocol",
    title: "Malformed error object",
    remedy: "Use an integer code and a string message.",
    fix: "jsonrpc",
  },
  "method-typo": {
    severity: "error",
    source: "protocol",
    title: "Method name has the wrong form",
    remedy: "MCP methods use slash-separated names such as tools/list.",
    fix: "jsonrpc",
  },
  "method-unknown": {
    severity: "warning",
    source: "protocol",
    title: "Unknown method",
    remedy:
      "Peers answer methods they do not implement with -32601. Check the spelling and the negotiated revision.",
    fix: "jsonrpc",
  },
  "request-without-id": {
    severity: "error",
    source: "protocol",
    title: "Request has no id",
    remedy:
      "Without an id the message is a notification and never gets a response. Add a string or integer id.",
    fix: "jsonrpc",
  },
  "notification-with-id": {
    severity: "error",
    source: "protocol",
    title: "Notification has an id",
    remedy: "Remove the id. Notifications never get a response.",
    fix: "jsonrpc",
  },
  "duplicate-id": {
    severity: "warning",
    source: "protocol",
    title: "Request id reused",
    remedy: "Give each request in a session its own id.",
    fix: "jsonrpc",
  },
  "orphan-response": {
    severity: "warning",
    source: "protocol",
    title: "Response id matches no request",
    remedy: "A response must echo the id of the request it answers.",
    fix: "jsonrpc",
  },
  "method-not-found": {
    severity: "warning",
    source: "protocol",
    title: "Method not found (-32601)",
    remedy:
      "The peer does not implement this method. Check the name and the capabilities it declared.",
    fix: "lifecycle",
  },
  "invalid-params": {
    severity: "warning",
    source: "protocol",
    title: "Invalid params (-32602)",
    remedy: "Compare the request arguments with the tool's inputSchema.",
    fix: "schema",
  },
  "error-response": {
    severity: "info",
    source: "protocol",
    title: "Error response",
    remedy: "Read the error message for the server's reason.",
    fix: "jsonrpc",
  },
  "init-params": {
    severity: "error",
    source: "protocol",
    title: "initialize request is missing fields",
    remedy:
      "Send protocolVersion, capabilities and clientInfo with a name and version.",
    fix: "lifecycle",
  },
  "version-missing": {
    severity: "error",
    source: "protocol",
    title: "protocolVersion is missing",
    remedy: "The initialize result must name the negotiated revision.",
    fix: "lifecycle",
  },
  "version-format": {
    severity: "error",
    source: "protocol",
    title: "protocolVersion is not a revision date",
    remedy: "Revisions are dates such as 2025-11-25.",
    fix: "lifecycle",
  },
  "version-unknown": {
    severity: "warning",
    source: "client",
    title: "Revision unknown to current SDKs",
    remedy:
      "The TypeScript SDK negotiates 2024-11-05 through 2026-07-28. Clients disconnect when a server picks a revision they do not support.",
    fix: "lifecycle",
  },
  "version-modern-initialize": {
    severity: "error",
    source: "protocol",
    title: "initialize answered with a 2026 revision",
    remedy:
      "initialize negotiates 2025-era revisions. 2026-07-28 and later are negotiated through server/discover.",
    fix: "http",
  },
  "version-old": {
    severity: "info",
    source: "client",
    title: "Oldest supported revision",
    remedy:
      "2024-11-05 predates tool annotations (2025-03-26) and structured output (2025-06-18). Clients on this revision ignore them.",
    fix: "lifecycle",
  },
  "version-changed": {
    severity: "info",
    source: "protocol",
    title: "Server picked another revision",
    remedy:
      "The server answered with a different revision than the client offered. The client disconnects if it does not support it.",
    fix: "lifecycle",
  },
  "capabilities-missing": {
    severity: "error",
    source: "protocol",
    title: "capabilities is missing",
    remedy: "Return a capabilities object, even an empty one.",
    fix: "lifecycle",
  },
  "capability-shape": {
    severity: "error",
    source: "protocol",
    title: "Capability is not an object",
    remedy:
      "Declare each capability as an object, such as tools: { listChanged: true }.",
    fix: "lifecycle",
  },
  "capability-undeclared": {
    severity: "error",
    source: "protocol",
    title: "Items listed without a declared capability",
    remedy:
      "Clients call tools/list, prompts/list or resources/list only when the server declares the matching capability.",
    fix: "lifecycle",
  },
  "server-info": {
    severity: "error",
    source: "protocol",
    title: "serverInfo needs a name and version",
    remedy:
      "Set both. xmcp reads the name from template.name and the version from package.json.",
    fix: "serverInfo",
  },
  "discover-shape": {
    severity: "error",
    source: "protocol",
    title: "server/discover result is incomplete",
    remedy:
      "Return supportedVersions as an array of revisions and a capabilities object.",
    fix: "http",
  },
  "list-shape": {
    severity: "error",
    source: "protocol",
    title: "List is not an array of objects",
    remedy:
      "Return tools, prompts, resources and resourceTemplates as arrays of objects.",
    fix: "jsonrpc",
  },
  "tool-name-missing": {
    severity: "error",
    source: "protocol",
    title: "Tool has no name",
    remedy: "Give every tool a non-empty string name.",
    fix: "metadata",
  },
  "tool-name-duplicate": {
    severity: "error",
    source: "protocol",
    title: "Duplicate tool name",
    remedy: "Rename one tool so each name is unique within the server.",
    fix: "metadata",
  },
  "tool-name-spec": {
    severity: "warning",
    source: "protocol",
    title: "Tool name breaks the naming guidance",
    remedy:
      "Use 1 to 128 characters: ASCII letters, digits, underscore, hyphen and dot. No spaces.",
    fix: "toolNames",
  },
  "tool-name-client": {
    severity: "warning",
    source: "client",
    title: "Tool name rejected by some model APIs",
    remedy:
      "Clients that forward names to OpenAI or Anthropic tool calling accept only 1 to 64 letters, digits, underscores and hyphens.",
    fix: "metadata",
  },
  "tool-description": {
    severity: "warning",
    source: "client",
    title: "Tool has no description",
    remedy:
      "Models choose tools by description. Say what the tool does and when to use it.",
    fix: "metadata",
  },
  "input-schema-missing": {
    severity: "error",
    source: "schema",
    title: "inputSchema is missing",
    remedy:
      'Every tool needs an inputSchema. Use { "type": "object" } for a tool without arguments.',
    fix: "schema",
  },
  "input-schema-type": {
    severity: "error",
    source: "schema",
    title: 'inputSchema type must be "object"',
    remedy: "Put arguments under properties of an object schema.",
    fix: "schema",
  },
  "output-schema-invalid": {
    severity: "error",
    source: "schema",
    title: "outputSchema is not a JSON Schema object",
    remedy:
      'Describe the result with a JSON Schema such as { "type": "object" }.',
    fix: "output",
  },
  "output-schema-type": {
    severity: "error",
    source: "schema",
    title: 'outputSchema type must be "object" before 2026-07-28',
    remedy:
      "The negotiated revision only accepts object output schemas. Wrap list or scalar results in an object property for its clients.",
    fix: "output",
  },
  "output-schema-client": {
    severity: "info",
    source: "client",
    title: "outputSchema is not an object schema",
    remedy:
      "Valid from 2026-07-28. Clients on earlier revisions need an object, so xmcp wraps the schema and its values under result for them.",
    fix: "output",
  },
  "schema-properties": {
    severity: "error",
    source: "schema",
    title: "properties is not an object",
    remedy: "Map each argument name to its JSON Schema.",
    fix: "schema",
  },
  "schema-property": {
    severity: "error",
    source: "schema",
    title: "Property schema is not an object",
    remedy:
      'Describe each property with a JSON Schema such as { "type": "string" }.',
    fix: "schema",
  },
  "schema-required": {
    severity: "error",
    source: "schema",
    title: "required is not an array of names",
    remedy: "List required property names as strings.",
    fix: "schema",
  },
  "schema-required-unknown": {
    severity: "warning",
    source: "schema",
    title: "required names an undefined property",
    remedy: "Add the property to properties or remove it from required.",
    fix: "schema",
  },
  "schema-combinator": {
    severity: "warning",
    source: "client",
    title: "Top-level combinator in inputSchema",
    remedy:
      "OpenAI function calling rejects oneOf, anyOf, allOf, enum and not at the top level. Move the choice into a property.",
    fix: "schema",
  },
  "annotations-shape": {
    severity: "error",
    source: "protocol",
    title: "Annotations have the wrong types",
    remedy: "Hints such as readOnlyHint are booleans and title is a string.",
    fix: "annotations",
  },
  "feature-annotations": {
    severity: "info",
    source: "client",
    title: "Annotations need 2025-03-26 or later",
    remedy:
      "The negotiated revision predates tool annotations, so clients may ignore them.",
    fix: "annotations",
  },
  "feature-output": {
    severity: "info",
    source: "client",
    title: "outputSchema needs 2025-06-18 or later",
    remedy:
      "The negotiated revision predates structured output, so clients may ignore it.",
    fix: "output",
  },
  "prompt-name": {
    severity: "error",
    source: "protocol",
    title: "Prompt has no name",
    remedy: "Give every prompt a non-empty string name.",
    fix: "prompts",
  },
  "prompt-duplicate": {
    severity: "error",
    source: "protocol",
    title: "Duplicate prompt name",
    remedy: "Rename one prompt so each name is unique within the server.",
    fix: "prompts",
  },
  "prompt-arguments": {
    severity: "error",
    source: "protocol",
    title: "Prompt arguments are malformed",
    remedy:
      "arguments is an array of objects with a string name and an optional boolean required.",
    fix: "prompts",
  },
  "resource-uri": {
    severity: "error",
    source: "protocol",
    title: "Resource uri is missing or has no scheme",
    remedy: "Use an absolute URI with a scheme, such as config://app.",
    fix: "resources",
  },
  "resource-name": {
    severity: "error",
    source: "protocol",
    title: "Resource has no name",
    remedy: "Give every resource and template a non-empty string name.",
    fix: "resources",
  },
  "template-uri": {
    severity: "error",
    source: "protocol",
    title: "Resource template has no uriTemplate",
    remedy:
      "Set uriTemplate to an RFC 6570 template such as users://{id}/profile.",
    fix: "resources",
  },
  "card-schema": {
    severity: "warning",
    source: "protocol",
    title: "Card $schema is missing or unexpected",
    remedy: "Point $schema at the v1 server card schema. xmcp sets it for you.",
    fix: "card",
  },
  "card-name": {
    severity: "error",
    source: "protocol",
    title: "Card name is missing",
    remedy: "Set name to a namespaced identifier such as com.example/mcp.",
    fix: "card",
  },
  "card-name-format": {
    severity: "warning",
    source: "protocol",
    title: "Card name is not namespaced",
    remedy:
      "Use a reverse-DNS namespace and a server name, such as com.example/mcp.",
    fix: "card",
  },
  "card-version": {
    severity: "error",
    source: "protocol",
    title: "Card version is missing",
    remedy:
      "Set version to the server's release version. xmcp reads it from package.json.",
    fix: "card",
  },
  "card-description": {
    severity: "warning",
    source: "client",
    title: "Card has no description",
    remedy:
      "Discovery tools show the description. Set template.description in xmcp.config.ts.",
    fix: "card",
  },
  "card-remotes": {
    severity: "error",
    source: "protocol",
    title: "Card lists no remotes or packages",
    remedy: "List at least one remote with a type and url.",
    fix: "card",
  },
  "card-remote-type": {
    severity: "error",
    source: "protocol",
    title: "Remote type is not recognized",
    remedy: "Use streamable-http, or sse for legacy servers.",
    fix: "card",
  },
  "card-remote-sse": {
    severity: "warning",
    source: "client",
    title: "Remote uses legacy HTTP+SSE",
    remedy:
      "Streamable HTTP replaced HTTP+SSE in 2025-03-26. Newer clients expect type streamable-http.",
    fix: "card",
  },
  "card-remote-url": {
    severity: "error",
    source: "protocol",
    title: "Remote url is not an absolute HTTP(S) URL",
    remedy: "Use the full endpoint URL, such as https://example.com/mcp.",
    fix: "card",
  },
  "card-remote-http": {
    severity: "warning",
    source: "client",
    title: "Remote uses plain HTTP",
    remedy:
      "Remote clients expect HTTPS. Serve the card from your deployed HTTPS origin.",
    fix: "card",
  },
  "card-remote-local": {
    severity: "warning",
    source: "client",
    title: "Remote points at a local address",
    remedy:
      "xmcp builds the card from the request host. Fetch it from the deployed host so it advertises a public URL.",
    fix: "card",
  },
} as const satisfies Record<string, Rule>;

export type RuleId = keyof typeof rules;

export const severityOrder: Record<Severity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

export const severityLabel: Record<Severity, string> = {
  error: "Error",
  warning: "Warning",
  info: "Note",
};

export const sourceLabel: Record<Source, string> = {
  input: "Pasted input",
  protocol: "Protocol",
  schema: "Schema",
  transport: "Transport",
  client: "Client compatibility",
};
