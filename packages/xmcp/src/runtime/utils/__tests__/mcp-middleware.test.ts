import assert from "node:assert/strict";
import { test } from "node:test";

import { Client } from "@modelcontextprotocol/client";
import {
  CLIENT_INFO_META_KEY,
  InMemoryTransport,
  inputRequired,
  McpServer,
  ResourceTemplate,
  type ServerContext,
} from "@modelcontextprotocol/server";
import { z } from "zod/v3";

import type { McpMiddleware } from "@/types/mcp-middleware";

import {
  getRequestContext,
  withRequestContext,
} from "../../contexts/request-context";
import {
  normalizeMcpMiddleware,
  registerWithMcpMiddleware,
  wrapToolWithMiddleware,
} from "../mcp-middleware";
import { transformToolHandler } from "../transformers/tool";

function serverContext(): ServerContext {
  return {
    mcpReq: {
      id: "call",
      signal: new AbortController().signal,
      envelope: { [CLIENT_INFO_META_KEY]: { name: "test", version: "1" } },
    },
  } as unknown as ServerContext;
}

test("tools without middleware reuse the authorization scope and skip metadata snapshots", async () => {
  const ctx = serverContext();
  const handler = wrapToolWithMiddleware(
    () => {
      assert.equal(getRequestContext().get("value"), "from authorization");
      return { content: [] };
    },
    {
      name: "example",
      get description(): string {
        return assert.fail("unused metadata was read");
      },
    },
    []
  );
  await withRequestContext(ctx, undefined, () => {
    getRequestContext().set("value", "from authorization");
    return handler({}, ctx);
  });
  assert.throws(
    getRequestContext,
    /only be used while handling an MCP request/
  );
});

test("metadata snapshots preserve aliases, cycles and inherited key names", async () => {
  const shared = { label: "original" };
  const meta: Record<string, unknown> = {
    ["__proto__"]: shared,
    alias: shared,
  };
  meta.self = meta;
  const handler = wrapToolWithMiddleware(
    () => ({ content: [] }),
    { name: "example", description: "Test tool", _meta: meta },
    [
      (ctx, next) => {
        assert.equal(ctx.method, "tools/call");
        const copy = ctx.tool.metadata._meta!;
        assert.equal(Object.getPrototypeOf(copy), Object.prototype);
        assert.ok(Object.hasOwn(copy, "__proto__"));
        assert.equal(copy["__proto__"], copy.alias);
        assert.equal(copy.self, copy);
        assert.ok(Object.isFrozen(copy.alias));
        assert.deepEqual(copy.alias, { label: "original" });
        return next();
      },
    ]
  );
  shared.label = "changed";
  await handler({}, serverContext());
});

test("middleware runs in order and shares one request scope with the tool and async helpers", async () => {
  const trace: string[] = [];
  const ctx = serverContext();
  const handler = wrapToolWithMiddleware(
    transformToolHandler(async (_args, extra) => {
      await Promise.resolve();
      trace.push("tool");
      assert.equal(getRequestContext().get("value"), "from middleware");
      assert.deepEqual(getRequestContext().clientInfo, extra.clientInfo);
      getRequestContext().set("value", "from tool");
      return "result";
    }),
    { name: "example", description: "Test tool" },
    [
      async (context, next) => {
        trace.push("first before");
        assert.equal(context.method, "tools/call");
        assert.deepEqual(context.params, { name: "example", arguments: {} });
        assert.strictEqual(context.signal, ctx.mcpReq.signal);
        assert.ok(Object.isFrozen(context));
        context.set("value", "from middleware");
        const result = await next();
        assert.equal(getRequestContext().get("value"), "from tool");
        assert.equal(context.get("value"), "from tool");
        trace.push("first after");
        return { ...result, _meta: { stamped: true } };
      },
      async (_context, next) => {
        trace.push("second before");
        const result = await next();
        trace.push("second after");
        return result;
      },
    ]
  );
  assert.deepEqual(await handler({}, ctx), {
    content: [{ type: "text", text: "result" }],
    _meta: { stamped: true },
  });
  assert.deepEqual(trace, [
    "first before",
    "second before",
    "tool",
    "second after",
    "first after",
  ]);
  assert.throws(
    getRequestContext,
    /only be used while handling an MCP request/
  );
});

test("middleware can return a result without calling later middleware or the tool", async () => {
  const result = {
    content: [{ type: "text" as const, text: "denied" }],
    isError: true,
  };
  const handler = wrapToolWithMiddleware(
    () => assert.fail("tool ran"),
    { name: "example", description: "Test tool" },
    [() => result, () => assert.fail("later middleware ran")]
  );
  assert.strictEqual(await handler({}, serverContext()), result);
});

for (const source of ["middleware", "tool"] as const) {
  test(`preserves ${source} exceptions and restores request scope`, async () => {
    const error = new Error(source);
    const handler = wrapToolWithMiddleware(
      () => {
        throw error;
      },
      { name: "example", description: "Test tool" },
      [
        (context, next) => {
          assert.strictEqual(context.signal, getRequestContext().signal);
          if (source === "middleware") throw error;
          return next();
        },
      ]
    );
    await assert.rejects(
      async () => handler({}, serverContext()),
      (caught) => caught === error
    );
    assert.throws(
      getRequestContext,
      /only be used while handling an MCP request/
    );
  });
}

for (const concurrent of [false, true]) {
  test(`rejects calling next twice (${concurrent ? "concurrently" : "sequentially"}) without executing the tool twice`, async () => {
    let calls = 0;
    const handler = wrapToolWithMiddleware(
      () => {
        calls++;
        return { content: [] };
      },
      { name: "example", description: "Test tool" },
      [
        async (_context, next) => {
          if (concurrent) return (await Promise.all([next(), next()]))[0];
          await next();
          return next();
        },
      ]
    );
    await assert.rejects(
      async () => handler({}, serverContext()),
      /next\(\) can only be called once/
    );
    assert.equal(calls, 1);
  });
}

test("normalizes absent, single, and array exports and snapshots the array", () => {
  const middleware: McpMiddleware = (_ctx, next) => next();
  assert.deepEqual(normalizeMcpMiddleware(undefined), []);
  assert.deepEqual(normalizeMcpMiddleware(middleware), [middleware]);
  const source = [middleware];
  const normalized = normalizeMcpMiddleware(source);
  source.length = 0;
  assert.deepEqual(normalized, [middleware]);
  assert.deepEqual(normalizeMcpMiddleware([]), []);
});

test("rejects invalid middleware exports instead of silently ignoring them", () => {
  for (const value of [null, {}, "invalid", [() => {}, null], [false]]) {
    assert.throws(
      () => normalizeMcpMiddleware(value),
      /must export mcp as a function or an array/
    );
  }
});

test("wraps SDK template callbacks once, preserves listing parameters, and restores registration", async (t) => {
  const server = new McpServer({ name: "middleware-test", version: "1" });
  const original = server.server.setRequestHandler;
  const events: string[] = [];
  const middleware: McpMiddleware = async (ctx, next) => {
    events.push(ctx.method + " before");
    assert.strictEqual(ctx.signal, getRequestContext().signal);
    assert.equal(ctx.get("value"), undefined);
    ctx.set("value", "request value");
    if (ctx.method === "resources/list")
      assert.equal(ctx.params.cursor, "page");
    const result = await next();
    assert.equal(ctx.get("callback"), ctx.method);
    events.push(ctx.method + " after");
    return result;
  };
  function callback(method: string) {
    assert.equal(getRequestContext().get("value"), "request value");
    getRequestContext().set("callback", method);
    events.push(method + " callback");
  }
  registerWithMcpMiddleware(server, [middleware], () => {
    server.registerResource(
      "template",
      new ResourceTemplate("test://items/{id}", {
        list: async () => {
          callback("resources/list");
          return { resources: [{ name: "one", uri: "test://items/one" }] };
        },
        complete: {
          id: async () => {
            callback("completion/complete");
            return ["one"];
          },
        },
      }),
      {},
      async (uri) => {
        callback("resources/read");
        return { contents: [{ uri: uri.href, text: "one" }] };
      }
    );
  });
  assert.strictEqual(server.server.setRequestHandler, original);
  const client = new Client({ name: "test", version: "1" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  await client.ping();
  assert.deepEqual(events, []);
  const listing = await client.listResources({ cursor: "page" });
  assert.equal(listing.resources[0].uri, "test://items/one");
  const read = await client.readResource({ uri: "test://items/one" });
  assert.ok("text" in read.contents[0]);
  assert.equal(read.contents[0].text, "one");
  const completion = await client.complete({
    ref: { type: "ref/resource", uri: "test://items/{id}" },
    argument: { name: "id", value: "o" },
  });
  assert.deepEqual(completion.completion.values, ["one"]);
  assert.deepEqual(
    events,
    ["resources/list", "resources/read", "completion/complete"].flatMap(
      (method) => [method + " before", method + " callback", method + " after"]
    )
  );
  assert.throws(
    getRequestContext,
    /only be used while handling an MCP request/
  );
});

test("restores the SDK registration method after setup fails", () => {
  const server = new McpServer({ name: "middleware-test", version: "1" });
  const original = server.server.setRequestHandler;
  const failure = new Error("registration failed");
  assert.throws(
    () =>
      registerWithMcpMiddleware(server, [], () => {
        throw failure;
      }),
    (error) => error === failure
  );
  assert.strictEqual(server.server.setRequestHandler, original);
});

test("passes interim input requests and opaque state through middleware without normalization", async () => {
  const interim = Object.freeze(
    inputRequired({
      requestState: "opaque-state:round-2",
      inputRequests: {
        approval: inputRequired.elicit({
          message: "Approve?",
          requestedSchema: {
            type: "object",
            properties: { confirmed: { type: "boolean" } },
            required: ["confirmed"],
          },
        }),
        summary: inputRequired.createMessage({
          messages: [
            { role: "user", content: { type: "text", text: "Summarize" } },
          ],
          maxTokens: 100,
        }),
      },
    })
  );
  const expected = structuredClone(interim);
  const observed: unknown[] = [];
  const passthrough: McpMiddleware = async (_ctx, next) => {
    const result = await next();
    observed.push(result);
    return result;
  };
  const handler = wrapToolWithMiddleware(
    transformToolHandler(
      () => interim,
      { "ui/resourceUri": "ui://example" },
      { count: z.number() },
      "multi-round"
    ),
    { name: "multi-round", description: "Test tool" },
    [passthrough, passthrough]
  );
  const result = await handler({}, serverContext());
  assert.strictEqual(result, interim);
  assert.deepEqual(result, expected);
  assert.equal(observed.length, 2);
  for (const value of observed) assert.strictEqual(value, interim);
  assert.equal("content" in result, false);
  assert.equal("structuredContent" in result, false);
  assert.equal("_meta" in result, false);
});

for (const alreadyAborted of [false, true]) {
  test(`preserves the original cancellation signal and reason (${alreadyAborted ? "before entry" : "during execution"})`, async () => {
    const controller = new AbortController();
    const reason = new Error("client cancelled this request");
    const ctx = serverContext();
    ctx.mcpReq.signal = controller.signal;
    const entered = Promise.withResolvers<void>();
    const trace: string[] = [];
    const observer =
      (name: string): McpMiddleware =>
      async (context, next) => {
        assert.strictEqual(context.signal, controller.signal);
        try {
          return await next();
        } finally {
          assert.strictEqual(getRequestContext().signal, controller.signal);
          assert.equal(context.signal.aborted, true);
          assert.strictEqual(context.signal.reason, reason);
          trace.push(name);
        }
      };
    const handler = wrapToolWithMiddleware(
      transformToolHandler(async (_args, extra) => {
        assert.strictEqual(extra.signal, controller.signal);
        assert.strictEqual(getRequestContext().signal, extra.signal);
        entered.resolve();
        if (!extra.signal.aborted) {
          await new Promise<void>((resolve) =>
            extra.signal.addEventListener("abort", () => resolve(), {
              once: true,
            })
          );
        }
        trace.push("tool");
        extra.signal.throwIfAborted();
        return "unreachable";
      }),
      { name: "cancelled", description: "Test tool" },
      [observer("outer"), observer("inner")]
    );
    if (alreadyAborted) controller.abort(reason);
    const pending = handler({}, ctx);
    await entered.promise;
    if (!alreadyAborted) controller.abort(reason);
    await assert.rejects(
      async () => pending,
      (error) => error === reason
    );
    assert.deepEqual(trace, ["tool", "inner", "outer"]);
    assert.throws(
      getRequestContext,
      /only be used while handling an MCP request/
    );
  });
}
