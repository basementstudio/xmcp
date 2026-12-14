// Run from packages/xmcp with node --import tsx bench/runtime.mts.
// Measure warm stateless registration and Fetch requests without network or tool I/O.
// Append --middleware to include authorization, pass-through middleware and tags.
// Append --legacy to send client identity in headers on a 2025 HTTP request.
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

import { z } from "zod/v4";

import type { McpMiddleware } from "../src/types/mcp-middleware";

const withMiddleware = process.argv.includes("--middleware");
const legacy = process.argv.includes("--legacy");
const version = legacy ? "2025-06-18" : "2026-07-28";
const legacyHeaders = {
  "x-mcp-client-name": "bench",
  "x-mcp-client-version": "1",
  "user-agent": "bench",
  "accept-encoding": "gzip",
  "accept-language": "en",
  "cache-control": "no-cache",
  host: "localhost",
  origin: "http://localhost",
  "x-forwarded-host": "localhost",
  "x-forwarded-proto": "http",
  "x-request-id": "123",
  "x-correlation-id": "abc",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
  "sec-fetch-dest": "empty",
};
const mcp: McpMiddleware = (_ctx, next) => next();
const sampleCount = 9;
const sampleMs = 100;
const warmupRuns = 30;

// As with dynamic imports, each loader resolves to the same module on every request.
const tools: Record<string, () => Promise<unknown>> = {};
Object.assign(globalThis, {
  HTTP_CONFIG: {},
  SERVER_INFO: { name: "runtime-bench", version: "1" },
  IS_CLOUDFLARE: false,
  INJECTED_MIDDLEWARE: withMiddleware
    ? async () => ({ mcp, authorize: () => true })
    : undefined,
  INJECTED_TOOLS: tools,
  INJECTED_PROMPTS: {},
  INJECTED_RESOURCES: {},
});

const { xmcpHandler } = await import("../src/runtime/adapters/fetch/index");
const { createServer } = await import("../src/runtime/utils/server");

function makeTool(index: number, complete: boolean) {
  const shape = {
    query: z.string().min(1),
    page: z.number().int().positive().default(1),
    limit: z.number().int().max(100).optional(),
    order: z.enum(["asc", "desc"]),
    tags: z.array(z.string()).optional(),
  };
  const tool = {
    metadata: {
      name: "search" + index,
      description: "Search records",
      ...(withMiddleware && {
        tags: ["public", "search"],
        annotations: { readOnlyHint: true },
        _meta: { vendor: { categories: ["demo"] } },
      }),
    },
    schema: complete ? z.object(shape) : shape,
    default: ({ query, page }: { query: string; page: number }) => query + page,
  };
  return async () => tool;
}

async function request(method: "tools/call" | "tools/list") {
  const call = method === "tools/call";
  const response = await xmcpHandler(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": version,
        ...(legacy
          ? legacyHeaders
          : {
              "mcp-method": method,
              ...(call ? { "mcp-name": "search0" } : {}),
            }),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params: {
          _meta: legacy
            ? undefined
            : {
                "io.modelcontextprotocol/protocolVersion": version,
                "io.modelcontextprotocol/clientCapabilities": {},
                "io.modelcontextprotocol/clientInfo": {
                  name: "bench",
                  version: "1",
                },
              },
          ...(call
            ? { name: "search0", arguments: { query: "test", order: "asc" } }
            : {}),
        },
      }),
    })
  );
  const text = await response.text();
  assert.equal(response.status, 200, text);
  return text;
}

function parseResult(text: string) {
  const data = legacy ? text.match(/^data: (.+)$/m)?.[1] : text;
  assert.ok(data, text);
  return JSON.parse(data).result;
}

async function measure(run: () => Promise<unknown>) {
  for (let i = 0; i < warmupRuns; i++) await run();
  const results = [];
  for (let sample = 0; sample < sampleCount; sample++) {
    // Let legacy SSE streams finish cleanup outside the timed window.
    await setImmediate();
    const start = performance.now();
    let count = 0;
    do {
      await run();
      count++;
    } while (performance.now() - start < sampleMs);
    results.push(((performance.now() - start) * 1000) / count);
  }
  return results.sort((a, b) => a - b)[Math.floor(sampleCount / 2)].toFixed(1);
}

console.log(
  process.version,
  version,
  `median µs/op, ${sampleCount} × ${sampleMs} ms`,
  withMiddleware ? "with middleware" : "without middleware"
);
for (const complete of [false, true]) {
  for (const count of [1, 10, 100]) {
    for (const key of Object.keys(tools)) delete tools[key];
    for (let i = 0; i < count; i++) {
      tools[`src/tools/search${i}.ts`] = makeTool(i, complete);
    }
    const call = () => request("tools/call");
    const list = () => request("tools/list");
    assert.equal(parseResult(await call()).content[0].text, "test1");
    const listing = parseResult(await list()).tools;
    assert.equal(listing.length, count);
    assert.equal(listing.at(-1).name, `search${count - 1}`);

    console.log(
      complete ? "object" : "fields",
      count,
      "setup",
      await measure(createServer),
      "call",
      await measure(call),
      "list",
      await measure(list)
    );
  }
}
