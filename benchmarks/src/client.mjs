import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { serverEnvironment } from "./process.mjs";
import { LEGACY_REVISION } from "./profiles.mjs";
import { callArguments, toolName, toolResultText } from "./workload.mjs";

function createClient(protocol) {
  const mode = protocol === LEGACY_REVISION ? "legacy" : { pin: protocol };
  return new Client(
    { name: "xmcp-benchmarks", version: "1.0.0" },
    { versionNegotiation: { mode } }
  );
}

export async function connectStdio({ protocol, args, cwd }) {
  const client = createClient(protocol);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args,
    cwd,
    env: serverEnvironment(),
    stderr: "ignore",
  });
  await client.connect(transport);
  return { client, pid: transport.pid };
}

export async function connectHttp({ protocol, url }) {
  const client = createClient(protocol);
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  return client;
}

export function negotiatedProtocol(client) {
  return client._negotiatedProtocolVersion ?? null;
}

export async function listAllTools(client) {
  const names = [];
  let cursor;
  let pages = 0;
  do {
    const page = await client.listTools(cursor ? { cursor } : undefined);
    pages++;
    names.push(...page.tools.map((tool) => tool.name));
    cursor = page.nextCursor;
  } while (cursor);
  return { names, pages };
}

export function listMatches(names, toolCount) {
  if (names.length !== toolCount) return false;
  const listed = new Set(names);
  for (let index = 0; index < toolCount; index++) {
    if (!listed.has(toolName(index))) return false;
  }
  return true;
}

export async function callValidated(client, sequence, toolCount) {
  const args = callArguments(sequence);
  const result = await client.callTool({
    name: toolName(sequence % toolCount),
    arguments: args,
  });
  return (
    result.isError !== true &&
    result.content?.length === 1 &&
    result.content[0].type === "text" &&
    result.content[0].text === toolResultText(args.a, args.b)
  );
}

export async function runRequests({
  client,
  toolCount,
  total,
  concurrency,
  offset,
}) {
  const latencies = [];
  let errors = 0;
  let validationFailures = 0;
  let next = 0;
  const errorMessages = new Set();
  async function worker() {
    while (next < total) {
      const sequence = offset + next++;
      const started = performance.now();
      try {
        const valid = await callValidated(client, sequence, toolCount);
        latencies.push(performance.now() - started);
        if (!valid) validationFailures++;
      } catch (error) {
        errors++;
        errorMessages.add(String(error?.message ?? error).slice(0, 200));
      }
    }
  }
  const started = performance.now();
  await Promise.all(Array.from({ length: concurrency }, worker));
  return {
    latencies,
    errors,
    validationFailures,
    wallMs: performance.now() - started,
    errorMessages: [...errorMessages].slice(0, 5),
  };
}
