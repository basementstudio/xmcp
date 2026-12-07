import { ProtocolError } from "@modelcontextprotocol/server";

const HEADER_MISMATCH_ERROR_CODE = -32020;
const BASE64_SENTINEL = /^=\?base64\?(.*)\?=$/;
const BASE64_CANONICAL =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const CANONICAL_DECIMAL = /^-?\d+(\.\d+)?$/;
const HEADER_NAME_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const PRIMITIVE_TYPES = new Set(["string", "number", "integer", "boolean"]);

type Headers = Readonly<Record<string, string | readonly string[] | undefined>>;

export interface ParamHeaderDeclaration {
  property: string;
  headerName: string;
  numeric: boolean;
}

export function findParamHeaderDeclarations(
  eventName: string,
  inputSchema: Record<string, unknown>
): ParamHeaderDeclaration[] {
  const properties = (inputSchema.properties ?? {}) as Record<
    string,
    Record<string, unknown>
  >;
  const seen = new Set<string>();
  const declarations: ParamHeaderDeclaration[] = [];

  for (const [property, schema] of Object.entries(properties)) {
    const headerName = schema?.["x-mcp-header"];
    if (headerName === undefined) continue;
    const invalid = (reason: string) =>
      new Error(
        `Invalid x-mcp-header on "${property}" of event "${eventName}": ${reason}`
      );
    if (typeof headerName !== "string" || !HEADER_NAME_TOKEN.test(headerName)) {
      throw invalid("expected a header name made of token characters");
    }
    if (seen.has(headerName.toLowerCase())) {
      throw invalid(`"${headerName}" is declared more than once`);
    }
    const type = schema.type;
    if (type !== undefined && !PRIMITIVE_TYPES.has(String(type))) {
      throw invalid("only string, number, integer and boolean arguments");
    }
    seen.add(headerName.toLowerCase());
    declarations.push({
      property,
      headerName,
      numeric: type === "number" || type === "integer",
    });
  }

  return declarations;
}

function readHeader(headers: Headers, name: string): string | undefined {
  const value = headers[name.toLowerCase()];
  return Array.isArray(value)
    ? value.join(", ")
    : (value as string | undefined);
}

function decodeHeaderValue(value: string): string | undefined {
  const sentinel = BASE64_SENTINEL.exec(value);
  if (!sentinel) return value;
  if (!BASE64_CANONICAL.test(sentinel[1])) return undefined;
  try {
    const bytes = Uint8Array.from(atob(sentinel[1]), (char) =>
      char.charCodeAt(0)
    );
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

function primitiveToString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function headerMismatch(header: string, body: string) {
  return new ProtocolError(
    HEADER_MISMATCH_ERROR_CODE,
    `Bad Request: the request headers and body disagree: ${body}`,
    { mismatch: { header, body } }
  );
}

export function assertNameHeader(headers: Headers, eventName: string): void {
  const header = readHeader(headers, "mcp-name");
  if (header === undefined) {
    throw headerMismatch(
      "(missing)",
      `the body carries params.name="${eventName}" but the required Mcp-Name header is absent`
    );
  }
  const decoded = decodeHeaderValue(header.trim());
  if (decoded === undefined) {
    throw headerMismatch(
      header,
      "the Mcp-Name header carries an invalid Base64 sentinel value"
    );
  }
  if (decoded !== eventName) {
    throw headerMismatch(
      header,
      `the body carries params.name="${eventName}" but the Mcp-Name header names "${decoded}"`
    );
  }
}

export function assertParamHeaders(
  headers: Headers,
  args: Readonly<Record<string, unknown>>,
  declarations: readonly ParamHeaderDeclaration[]
): void {
  for (const { property, headerName, numeric } of declarations) {
    const bodyValue = args[property];
    const bodyString = primitiveToString(bodyValue);
    if (bodyString === undefined) continue;

    const headerKey = `Mcp-Param-${headerName}`;
    const header = readHeader(headers, headerKey);
    if (header === undefined) {
      throw headerMismatch(
        headerKey,
        `the body carries ${property}=${JSON.stringify(bodyValue)} but the ${headerKey} header is absent`
      );
    }
    const decoded = decodeHeaderValue(header.trim());
    if (decoded === undefined) {
      throw headerMismatch(
        headerKey,
        `the ${headerKey} header carries an invalid Base64 sentinel value`
      );
    }
    const matches =
      numeric &&
      typeof bodyValue === "number" &&
      CANONICAL_DECIMAL.test(decoded)
        ? Number(decoded) === bodyValue
        : decoded === bodyString;
    if (!matches) {
      throw headerMismatch(
        headerKey,
        `the ${headerKey} header decodes to ${JSON.stringify(decoded)} but the body carries ${property}=${JSON.stringify(bodyValue)}`
      );
    }
  }
}
