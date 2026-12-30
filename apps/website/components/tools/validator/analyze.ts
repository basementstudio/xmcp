import { maxBytes, parseInput, type HttpHead } from "./parse";
import { rules, severityOrder, type RuleId } from "./rules";

export interface Finding {
  rule: RuleId;
  where: string;
  excerpt?: string;
}

export interface Analysis {
  findings: Finding[];
  checked: [label: string, count: number][];
  recognized: number;
}

type Json = Record<string, unknown>;

const revisions = [
  "2024-11-05",
  "2025-03-26",
  "2025-06-18",
  "2025-11-25",
  "2026-07-28",
];
const firstModernRevision = "2026-07-28";

const requests = [
  "initialize",
  "ping",
  "server/discover",
  "subscriptions/listen",
  "tools/list",
  "tools/call",
  "prompts/list",
  "prompts/get",
  "resources/list",
  "resources/templates/list",
  "resources/read",
  "resources/subscribe",
  "resources/unsubscribe",
  "logging/setLevel",
  "completion/complete",
  "sampling/createMessage",
  "roots/list",
  "elicitation/create",
  "tasks/get",
  "tasks/result",
  "tasks/list",
  "tasks/cancel",
];
const notifications = [
  "notifications/initialized",
  "notifications/cancelled",
  "notifications/progress",
  "notifications/message",
  "notifications/resources/updated",
  "notifications/resources/list_changed",
  "notifications/tools/list_changed",
  "notifications/prompts/list_changed",
  "notifications/roots/list_changed",
  "notifications/elicitation/complete",
  "notifications/subscriptions/acknowledged",
  "notifications/tasks/status",
];
const methods = new Map<string, "request" | "notification">([
  ...requests.map((method) => [method, "request"] as const),
  ...notifications.map((method) => [method, "notification"] as const),
]);
const compact = (method: string) => method.toLowerCase().replace(/[^a-z]/g, "");
const compactMethods = new Map(
  Array.from(methods.keys(), (method) => [compact(method), method])
);

const capabilityKeys = [
  "tools",
  "prompts",
  "resources",
  "logging",
  "completions",
  "tasks",
  "experimental",
];
const annotationHints = [
  "readOnlyHint",
  "destructiveHint",
  "idempotentHint",
  "openWorldHint",
];
const combinators = ["oneOf", "anyOf", "allOf", "not", "enum"];
const loopbackHosts = new Set(["localhost", "0.0.0.0", "[::1]", "[::]"]);

const secretPatterns = [
  /\bbearer\s+[A-Za-z0-9._~+/-]{12,}/i,
  /\b(?:sk|rk|pk)[-_](?:live|test|proj|ant)?[-_]?[A-Za-z0-9_-]{16,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /[a-z][a-z0-9+.-]*:\/\/[^\s/:@"']+:[^\s/@"']+@/i,
  /[?&](?:api[_-]?key|access_token|token|secret|sig|signature)=[^&\s"']{6,}/i,
  /"(?:api[_-]?key|password|secret|access_token|client_secret)"\s*:\s*"[^"<\[]{6,}"/i,
];

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isId = (value: unknown) =>
  typeof value === "string" ||
  (typeof value === "number" && Number.isInteger(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";
const idKey = (id: unknown) => `${typeof id}:${String(id)}`;
const preview = (value: unknown) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text === undefined ? String(value) : text.slice(0, 160);
};

function isMessage(value: unknown) {
  return (
    isObject(value) &&
    ("jsonrpc" in value ||
      "method" in value ||
      (("result" in value || "error" in value) && "id" in value))
  );
}

function kindOf(value: unknown) {
  if (Array.isArray(value))
    return value.length > 0 && value.every(isMessage) ? "messages" : "unknown";
  if (!isObject(value)) return "unknown";
  if (isMessage(value)) return "message";
  if ("supportedVersions" in value) return "discover";
  if ("protocolVersion" in value || "serverInfo" in value) return "initialize";
  if (
    ["tools", "prompts", "resources", "resourceTemplates"].some(
      (key) => key in value
    )
  )
    return "catalog";
  if (
    "remotes" in value ||
    "packages" in value ||
    String(value.$schema ?? "").includes("server-card")
  )
    return "card";
  if ("capabilities" in value) return "initialize";
  return "unknown";
}

class Run {
  findings: Finding[] = [];
  counts = new Map<string, number>();
  capabilities?: Json;
  version?: string;
  offered?: string;
  listed = { tools: 0, prompts: 0, resources: 0 };
  annotationsAt?: string;
  outputAt?: string;
  nonObjectOutputs: { at: string; type?: string }[] = [];
  requestIds = new Map<string, string>();
  responses: { id: unknown; where: string }[] = [];
  private flagged = new Set<string>();

  flag(rule: RuleId, where: string, excerpt?: string) {
    const key = `${rule}|${where}`;
    if (this.flagged.has(key)) return;
    this.flagged.add(key);
    this.findings.push({ rule, where, excerpt });
  }

  once(rule: RuleId, where: string, excerpt?: string) {
    if (this.findings.some((finding) => finding.rule === rule)) return;
    this.flag(rule, where, excerpt);
  }

  count(label: string, amount = 1) {
    this.counts.set(label, (this.counts.get(label) ?? 0) + amount);
  }
}

function checkVersion(
  run: Run,
  version: unknown,
  at: string,
  viaInitialize: boolean
) {
  if (version === undefined) return run.flag("version-missing", at);
  if (typeof version !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(version))
    return run.flag("version-format", at, preview(version));
  run.version = version;
  if (!revisions.includes(version)) run.flag("version-unknown", at, version);
  else if (viaInitialize && version >= firstModernRevision)
    run.flag("version-modern-initialize", at, version);
  else if (version === revisions[0]) run.flag("version-old", at, version);
  if (viaInitialize && run.offered && run.offered !== version)
    run.flag("version-changed", at, `${run.offered} → ${version}`);
}

function checkCapabilities(run: Run, capabilities: unknown, at: string) {
  if (capabilities === undefined) return run.flag("capabilities-missing", at);
  if (!isObject(capabilities)) return run.flag("capability-shape", at);
  run.capabilities = capabilities;
  for (const key of capabilityKeys)
    if (key in capabilities && !isObject(capabilities[key]))
      run.flag("capability-shape", `${at}.${key}`, preview(capabilities[key]));
}

function checkInitialize(
  run: Run,
  value: Json,
  where: string,
  viaInitialize: boolean
) {
  run.count(viaInitialize ? "Initialize result" : "Server details");
  if (
    !viaInitialize &&
    (value.serverInfo === null || value.protocolVersion === null)
  )
    run.flag("inspect-empty", where);
  if (value.protocolVersion !== null)
    checkVersion(
      run,
      value.protocolVersion,
      `${where}.protocolVersion`,
      viaInitialize
    );
  checkCapabilities(run, value.capabilities, `${where}.capabilities`);
  const info = value.serverInfo;
  if (
    info !== null &&
    (!isObject(info) || !isText(info.name) || !isText(info.version))
  )
    run.flag("server-info", `${where}.serverInfo`);
}

function checkDiscover(run: Run, value: Json, where: string) {
  run.count("server/discover result");
  const versions = value.supportedVersions;
  if (
    !Array.isArray(versions) ||
    !versions.length ||
    !versions.every((version) => typeof version === "string")
  )
    run.flag("discover-shape", `${where}.supportedVersions`);
  else
    for (const version of versions)
      if (!revisions.includes(version))
        run.flag("version-unknown", `${where}.supportedVersions`, version);
  if (!isObject(value.capabilities))
    run.flag("discover-shape", `${where}.capabilities`);
  else checkCapabilities(run, value.capabilities, `${where}.capabilities`);
}

function checkInputSchema(run: Run, schema: unknown, at: string) {
  if (schema === undefined) return run.flag("input-schema-missing", at);
  if (!isObject(schema) || schema.type !== "object")
    return run.flag(
      "input-schema-type",
      `${at}.type`,
      preview(isObject(schema) ? schema.type : schema)
    );
  checkObjectSchema(run, schema, at);
  const used = combinators.filter((key) => key in schema);
  if (used.length) run.flag("schema-combinator", at, used.join(", "));
}

function checkOutputSchema(run: Run, schema: unknown, at: string) {
  run.outputAt ??= at;
  if (!isObject(schema))
    return run.flag("output-schema-invalid", at, preview(schema));
  if (schema.type === "object") return checkObjectSchema(run, schema, at);
  run.nonObjectOutputs.push({
    at,
    type: schema.type === undefined ? undefined : preview(schema.type),
  });
}

function checkObjectSchema(run: Run, schema: Json, at: string) {
  const { properties, required } = schema;
  if (properties !== undefined) {
    if (!isObject(properties))
      run.flag("schema-properties", `${at}.properties`);
    else
      Object.entries(properties).forEach(([name, property], index) => {
        if (!isObject(property) && typeof property !== "boolean")
          run.flag("schema-property", `${at}.properties[${index}]`, name);
      });
  }
  if (required !== undefined) {
    if (
      !Array.isArray(required) ||
      !required.every((name) => typeof name === "string")
    )
      run.flag("schema-required", `${at}.required`);
    else
      required.forEach((name, index) => {
        if (!isObject(properties) || !(name in properties))
          run.flag("schema-required-unknown", `${at}.required[${index}]`, name);
      });
  }
}

function checkAnnotations(run: Run, annotations: unknown, at: string) {
  const valid =
    isObject(annotations) &&
    (annotations.title === undefined ||
      typeof annotations.title === "string") &&
    annotationHints.every(
      (hint) =>
        annotations[hint] === undefined ||
        typeof annotations[hint] === "boolean"
    );
  if (!valid) run.flag("annotations-shape", at);
}

function checkTools(run: Run, tools: unknown[], where: string) {
  run.count("Tools", tools.length);
  run.listed.tools += tools.length;
  const names = new Set<string>();
  tools.forEach((tool, index) => {
    const at = `${where}[${index}]`;
    if (!isObject(tool)) return run.flag("list-shape", at);
    const { name } = tool;
    if (!isText(name)) run.flag("tool-name-missing", `${at}.name`);
    else {
      if (names.has(name)) run.flag("tool-name-duplicate", `${at}.name`, name);
      names.add(name);
      if (!/^[A-Za-z0-9_.-]{1,128}$/.test(name))
        run.flag("tool-name-spec", `${at}.name`, name);
      else if (!/^[A-Za-z0-9_-]{1,64}$/.test(name))
        run.flag("tool-name-client", `${at}.name`, name);
    }
    if (!isText(tool.description))
      run.flag("tool-description", `${at}.description`);
    checkInputSchema(run, tool.inputSchema, `${at}.inputSchema`);
    if (tool.outputSchema !== undefined)
      checkOutputSchema(run, tool.outputSchema, `${at}.outputSchema`);
    if (tool.annotations !== undefined) {
      checkAnnotations(run, tool.annotations, `${at}.annotations`);
      run.annotationsAt ??= `${at}.annotations`;
    }
  });
}

function checkPrompts(run: Run, prompts: unknown[], where: string) {
  run.count("Prompts", prompts.length);
  run.listed.prompts += prompts.length;
  const names = new Set<string>();
  prompts.forEach((prompt, index) => {
    const at = `${where}[${index}]`;
    if (!isObject(prompt)) return run.flag("list-shape", at);
    if (!isText(prompt.name)) run.flag("prompt-name", `${at}.name`);
    else {
      if (names.has(prompt.name))
        run.flag("prompt-duplicate", `${at}.name`, prompt.name);
      names.add(prompt.name);
    }
    const args = prompt.arguments;
    if (
      args !== undefined &&
      (!Array.isArray(args) ||
        !args.every(
          (arg) =>
            isObject(arg) &&
            isText(arg.name) &&
            (arg.required === undefined || typeof arg.required === "boolean")
        ))
    )
      run.flag("prompt-arguments", `${at}.arguments`);
  });
}

function checkResources(
  run: Run,
  resources: unknown[],
  where: string,
  templates: boolean
) {
  run.count(templates ? "Resource templates" : "Resources", resources.length);
  run.listed.resources += resources.length;
  resources.forEach((resource, index) => {
    const at = `${where}[${index}]`;
    if (!isObject(resource)) return run.flag("list-shape", at);
    if (templates) {
      if (!isText(resource.uriTemplate))
        run.flag("template-uri", `${at}.uriTemplate`);
    } else if (
      typeof resource.uri !== "string" ||
      !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(resource.uri)
    )
      run.flag("resource-uri", `${at}.uri`, preview(resource.uri));
    if (!isText(resource.name)) run.flag("resource-name", `${at}.name`);
  });
}

function checkCatalog(run: Run, value: Json, where: string) {
  const lists = {
    tools: (items: unknown[], at: string) => checkTools(run, items, at),
    prompts: (items: unknown[], at: string) => checkPrompts(run, items, at),
    resources: (items: unknown[], at: string) =>
      checkResources(run, items, at, false),
    resourceTemplates: (items: unknown[], at: string) =>
      checkResources(run, items, at, true),
  };
  for (const [key, check] of Object.entries(lists)) {
    if (!(key in value)) continue;
    const items = value[key];
    if (Array.isArray(items)) check(items, `${where}.${key}`);
    else run.flag("list-shape", `${where}.${key}`);
  }
  if (isText(value.nextCursor)) run.flag("partial-page", `${where}.nextCursor`);
}

function parseUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

function checkCard(run: Run, card: Json, where: string) {
  run.count("Server card");
  if (!String(card.$schema ?? "").includes("server-card"))
    run.flag("card-schema", `${where}.$schema`, preview(card.$schema));
  if (!isText(card.name)) run.flag("card-name", `${where}.name`);
  else if (!/^[A-Za-z0-9.-]+\/[A-Za-z0-9._-]+$/.test(card.name))
    run.flag("card-name-format", `${where}.name`, card.name);
  if (!isText(card.version)) run.flag("card-version", `${where}.version`);
  if (!isText(card.description))
    run.flag("card-description", `${where}.description`);
  const { remotes, packages } = card;
  const hasPackages = Array.isArray(packages) && packages.length > 0;
  if (!Array.isArray(remotes) || (!remotes.length && !hasPackages)) {
    if (!hasPackages) run.flag("card-remotes", `${where}.remotes`);
    return;
  }
  remotes.forEach((remote, index) => {
    const at = `${where}.remotes[${index}]`;
    if (!isObject(remote)) return run.flag("card-remote-url", at);
    if (remote.type === "sse") run.flag("card-remote-sse", `${at}.type`);
    else if (remote.type !== "streamable-http")
      run.flag("card-remote-type", `${at}.type`, preview(remote.type));
    const url = parseUrl(remote.url);
    if (!url || (url.protocol !== "http:" && url.protocol !== "https:"))
      return run.flag("card-remote-url", `${at}.url`, preview(remote.url));
    const host = url.hostname;
    if (
      loopbackHosts.has(host) ||
      host.endsWith(".localhost") ||
      host.startsWith("127.")
    )
      run.flag("card-remote-local", `${at}.url`, url.href);
    else if (url.protocol === "http:")
      run.flag("card-remote-http", `${at}.url`, url.href);
  });
}

function checkInitializeRequest(run: Run, params: unknown, at: string) {
  const valid =
    isObject(params) &&
    isText(params.protocolVersion) &&
    isObject(params.capabilities) &&
    isObject(params.clientInfo) &&
    isText(params.clientInfo.name) &&
    isText(params.clientInfo.version);
  if (!valid) run.flag("init-params", at);
  if (isObject(params) && isText(params.protocolVersion))
    run.offered = params.protocolVersion;
}

function checkError(run: Run, error: unknown, at: string, method?: string) {
  if (
    !isObject(error) ||
    !Number.isInteger(error.code) ||
    typeof error.message !== "string"
  )
    return run.flag("error-shape", at);
  const { code, message } = error;
  const excerpt = `${code} ${message}${method ? ` (${method})` : ""}`;
  if (/not acceptable/i.test(message)) run.once("http-406", at, excerpt);
  else if (/method not allowed/i.test(message))
    run.once("http-405", at, excerpt);
  else if (/session/i.test(message)) run.flag("session-required", at, excerpt);
  else if (/unsupported media type|content-type/i.test(message))
    run.once("http-415", at, excerpt);
  else if (/unauthori[sz]ed|invalid[_ ]token/i.test(message))
    run.once("http-401", at, excerpt);
  else if (code === -32700) run.flag("parse-error", at, excerpt);
  else if (code === -32601) run.flag("method-not-found", at, excerpt);
  else if (code === -32602) run.flag("invalid-params", at, excerpt);
  else run.flag("error-response", at, excerpt);
}

function checkResult(run: Run, result: unknown, at: string, method?: string) {
  if (!isObject(result)) return run.flag("result-shape", at);
  const kind =
    method === "initialize"
      ? "initialize"
      : method === "server/discover"
        ? "discover"
        : method?.endsWith("/list")
          ? "catalog"
          : kindOf(result);
  if (kind === "initialize") checkInitialize(run, result, at, true);
  else if (kind === "discover") checkDiscover(run, result, at);
  else if (kind === "catalog") checkCatalog(run, result, at);
  else if (kind === "card") checkCard(run, result, at);
}

function checkRequest(run: Run, message: Json, method: string, where: string) {
  const known = methods.get(method);
  if (!known) {
    const match = compactMethods.get(compact(method));
    if (match)
      run.flag("method-typo", `${where}.method`, `${method} → ${match}`);
    else run.flag("method-unknown", `${where}.method`, method);
  }
  if (!("id" in message)) {
    if (known === "request") run.flag("request-without-id", where, method);
    return;
  }
  if (known === "notification") run.flag("notification-with-id", where, method);
  if (!isId(message.id))
    run.flag("id-type", `${where}.id`, preview(message.id));
  else {
    if (run.requestIds.has(idKey(message.id)))
      run.flag("duplicate-id", `${where}.id`, preview(message.id));
    run.requestIds.set(idKey(message.id), method);
  }
  if (method === "initialize")
    checkInitializeRequest(run, message.params, `${where}.params`);
}

function checkMessage(run: Run, message: unknown, where: string) {
  run.count("JSON-RPC messages");
  if (!isObject(message)) return run.flag("message-shape", where);
  if (message.jsonrpc !== "2.0")
    run.flag("jsonrpc-version", `${where}.jsonrpc`, preview(message.jsonrpc));
  if ("method" in message) {
    if (typeof message.method !== "string")
      return run.flag("message-shape", where);
    return checkRequest(run, message, message.method, where);
  }
  const hasResult = "result" in message;
  const hasError = "error" in message;
  if (!hasResult && !hasError) return run.flag("message-shape", where);
  if (hasResult && hasError) run.flag("result-and-error", where);
  const { id } = message;
  if (!isId(id) && !(id === null && hasError))
    run.flag("id-type", `${where}.id`, preview(id));
  run.responses.push({ id, where });
  const method = isId(id) ? run.requestIds.get(idKey(id)) : undefined;
  if (hasError) checkError(run, message.error, `${where}.error`, method);
  else checkResult(run, message.result, `${where}.result`, method);
}

function checkHeads(
  run: Run,
  heads: HttpHead[],
  sse: boolean,
  hasBody: boolean
) {
  heads.forEach(({ status, headers }, index) => {
    const at = `HTTP response ${index + 1}`;
    run.count("HTTP responses");
    const excerpt = `HTTP ${status}`;
    if (status >= 300 && status < 400)
      run.flag(
        "http-redirect",
        at,
        headers.has("location") ? `${excerpt} with Location` : excerpt
      );
    else if (status === 401)
      run.once(
        "http-401",
        at,
        headers.get("www-authenticate")?.includes("resource_metadata")
          ? `${excerpt}, WWW-Authenticate names resource_metadata`
          : excerpt
      );
    else if (status === 403) run.flag("http-403", at, excerpt);
    else if (status === 404) run.flag("http-404", at, excerpt);
    else if (status === 405)
      run.once(
        "http-405",
        at,
        headers.has("allow")
          ? `${excerpt}, Allow: ${headers.get("allow")}`
          : excerpt
      );
    else if (status === 406) run.once("http-406", at, excerpt);
    else if (status === 413) run.flag("http-413", at, excerpt);
    else if (status === 415) run.once("http-415", at, excerpt);
    else if (status >= 500) run.flag("http-5xx", at, excerpt);
    if (headers.has("mcp-session-id")) run.flag("session-header", at);
  });
  const last = heads.at(-1);
  const type = last?.headers.get("content-type");
  if (!last || !type || !hasBody || last.status >= 300) return;
  const json = /json/i.test(type);
  const stream = /text\/event-stream/i.test(type);
  if ((!json && !stream) || (sse && !stream) || (!sse && stream))
    run.flag("content-type", `HTTP response ${heads.length}`, type);
}

function checkDocument(run: Run, value: unknown, where: string) {
  const kind = kindOf(value);
  if (kind === "messages")
    (value as unknown[]).forEach((message, index) =>
      checkMessage(run, message, `${where} › message ${index + 1}`)
    );
  else if (kind === "message") checkMessage(run, value, where);
  else if (kind === "initialize")
    checkInitialize(run, value as Json, where, false);
  else if (kind === "discover") checkDiscover(run, value as Json, where);
  else if (kind === "catalog") checkCatalog(run, value as Json, where);
  else if (kind === "card") checkCard(run, value as Json, where);
  else return false;
  return true;
}

function checkConsistency(run: Run) {
  const capabilities = run.capabilities;
  if (capabilities)
    for (const key of ["tools", "prompts", "resources"] as const)
      if (run.listed[key] > 0 && !(key in capabilities))
        run.flag("capability-undeclared", "capabilities", key);
  const version = revisions.find((revision) => revision === run.version);
  const legacy = version !== undefined && version < firstModernRevision;
  for (const { at, type } of run.nonObjectOutputs)
    run.flag(legacy ? "output-schema-type" : "output-schema-client", at, type);
  if (version) {
    if (run.annotationsAt && version < "2025-03-26")
      run.flag("feature-annotations", run.annotationsAt, version);
    if (run.outputAt && version < "2025-06-18")
      run.flag("feature-output", run.outputAt, version);
  }
  if (run.requestIds.size)
    for (const { id, where } of run.responses)
      if (isId(id) && !run.requestIds.has(idKey(id)))
        run.flag("orphan-response", `${where}.id`, preview(id));
}

function scanSecrets(run: Run, text: string) {
  const lines = text.split(/\r?\n/);
  const hits = lines.flatMap((line, index) =>
    secretPatterns.some((pattern) => pattern.test(line)) ? [index + 1] : []
  );
  if (hits.length)
    run.flag(
      "credential",
      "Pasted input",
      `Line ${hits.slice(0, 5).join(", ")}`
    );
}

export function analyze(text: string): Analysis {
  const run = new Run();
  if (
    text.length > maxBytes ||
    new TextEncoder().encode(text).length > maxBytes
  ) {
    run.flag("too-large", "Pasted input");
    return finish(run, 0);
  }
  scanSecrets(run, text);
  const input = parseInput(text);
  const hasBody = input.documents.length > 0 || input.html;
  checkHeads(run, input.heads, input.sse, hasBody);
  if (input.html) run.flag("html", "Response body");
  if (input.sse) run.count("SSE events", input.documents.length);
  if (input.syntax)
    run.flag("json-syntax", `Line ${input.syntax.line}`, input.syntax.message);
  if (input.unterminatedLine)
    run.flag("json-incomplete", `Line ${input.unterminatedLine}`);
  const many = input.documents.length > 1;
  let recognized = 0;
  input.documents.forEach(({ value, line }, index) => {
    const where = many ? `Document ${index + 1} (line ${line})` : "Document";
    if (checkDocument(run, value, where)) recognized++;
    else run.flag("unrecognized", where);
  });
  if (input.strayLines.length && recognized)
    run.flag(
      "stray-lines",
      "Pasted input",
      `Line ${input.strayLines.slice(0, 5).join(", ")}${input.strayLines.length > 5 ? "…" : ""}`
    );
  if (
    !input.documents.length &&
    !input.html &&
    !input.syntax &&
    !input.unterminatedLine &&
    !input.heads.length
  )
    run.flag("no-json", "Pasted input");
  checkConsistency(run);
  return finish(run, recognized + input.heads.length);
}

function location(where: string) {
  const path = where
    .replace(/^Document(?: › |\.)/, "")
    .replace(/^(Document \d+ \(line \d+\)|(?:.* › )?message \d+)\./, "$1 · ");
  return path.replace(/^message/, "Message");
}

function finish(run: Run, recognized: number): Analysis {
  return {
    findings: run.findings
      .map((finding, index) => ({ finding, index }))
      .sort(
        (a, b) =>
          severityOrder[rules[a.finding.rule].severity] -
            severityOrder[rules[b.finding.rule].severity] || a.index - b.index
      )
      .map(({ finding }) => ({ ...finding, where: location(finding.where) })),
    checked: Array.from(run.counts),
    recognized,
  };
}
