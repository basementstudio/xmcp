import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { z } from "zod";
import middleware from "../src/middleware";
import getSignInStatus from "../src/tools/get-sign-in-status";
import readPage, { schema as readSchema } from "../src/tools/read-page";
import requestSignIn, {
  schema as signInSchema,
} from "../src/tools/request-sign-in";

const originalEnv = { ...process.env };
const url = "https://example.com";
const page = {
  url: "https://example.com/",
  title: "Example Domain",
  status: 200,
  truncated: false,
  content: "Example",
};
const signInInput = z.object(signInSchema).parse({ url });
const parse = (result: { content: { text: string }[] }) =>
  JSON.parse(result.content[0].text);

beforeEach(() => {
  process.env.STATICBOX_API_KEY = "test-provider-key";
  mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected network access");
  });
});
afterEach(() => {
  mock.restoreAll();
  process.env = { ...originalEnv };
});

test("reading a page sends the provider key only to StaticBox and strips other fields", async () => {
  mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    assert.equal(input, "https://staticbox.co/api/browser/read");
    assert.equal(init.method, "POST");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("authorization"), "Bearer test-provider-key");
    assert.equal(headers.get("x-api-key"), null);
    assert.equal(init.redirect, "error");
    assert.ok(init.signal);
    assert.deepEqual(JSON.parse(init.body as string), { url });
    return Response.json({ ...page, claim_url: "secret" });
  });
  assert.deepEqual(parse(await readPage({ url })), page);
});

test("a sign-in request opens the page before it creates the link", async () => {
  const calls: unknown[] = [];
  mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    calls.push([new URL(input).pathname, JSON.parse(init.body as string)]);
    return Response.json(
      input.endsWith("/navigate")
        ? { url: "https://example.com/login" }
        : {
            view_url: "https://box.staticbox.co/v/link",
            expires: "2026-12-25T13:51:05.856Z",
          }
    );
  });
  assert.deepEqual(parse(await requestSignIn(signInInput)), {
    pageUrl: "https://example.com/login",
    viewUrl: "https://box.staticbox.co/v/link",
    expiresAt: "2026-12-25T13:51:05.856Z",
  });
  assert.deepEqual(calls, [
    ["/api/browser/navigate", { url }],
    ["/api/browser/handoff", { note: "Please sign in, then press Done." }],
  ]);
});

test("no sign-in link is created when the page cannot be opened", async () => {
  const request = mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "secret" }, { status: 422 })
  );
  const result = await requestSignIn(signInInput);
  assert.equal(result.isError, true);
  assert.equal(request.mock.callCount(), 1);
});

test("sign-in status is read without a request body", async () => {
  mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    assert.equal(input, "https://staticbox.co/api/browser/handoff");
    assert.equal(init.method, "GET");
    assert.equal(init.body, undefined);
    return Response.json({ active: true, done: false, note: "secret" });
  });
  assert.deepEqual(parse(await getSignInStatus()), {
    active: true,
    done: false,
  });
});

test("HTTP failures are redacted and never retried", async () => {
  for (const status of [401, 402, 422, 429, 500]) {
    const request = mock.method(globalThis, "fetch", async () =>
      Response.json({ message: "secret" }, { status })
    );
    const result = await readPage({ url });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, new RegExp(`HTTP ${status}`));
    assert.doesNotMatch(result.content[0].text, /secret/);
    assert.equal(request.mock.callCount(), 1);
  }
});

test("malformed and network failures do not leak secrets", async () => {
  for (const fetcher of [
    async () => Response.json({ url }),
    async () => new Response("not json"),
    async () => {
      throw new Error("test-provider-key");
    },
  ]) {
    mock.method(globalThis, "fetch", fetcher);
    const result = await readPage({ url });
    assert.equal(result.isError, true);
    assert.doesNotMatch(result.content[0].text, /test-provider-key/);
  }
});

test("missing credentials fail before fetch; schemas accept only http(s) pages", async () => {
  const request = mock.method(globalThis, "fetch", async () =>
    Response.json(page)
  );
  for (const key of ["", "   "]) {
    process.env.STATICBOX_API_KEY = key;
    assert.equal((await readPage({ url })).isError, true);
  }
  assert.equal(request.mock.callCount(), 0);
  for (const value of ["file:///etc/passwd", "javascript:alert(1)", "example"])
    assert.equal(z.object(readSchema).safeParse({ url: value }).success, false);
  assert.equal(
    z.object(signInSchema).safeParse({ url, note: "x".repeat(201) }).success,
    false
  );
});

test("MCP authentication fails closed", async () => {
  for (const [configured, supplied, allowed] of [
    ["test-client-key", "test-client-key", true],
    ["test-client-key", "wrong", false],
    ["test-client-key", undefined, false],
    ["", "anything", false],
    ["   ", "   ", false],
  ] as const) {
    process.env.MCP_API_KEY = configured;
    let executed = false;
    let status: number | undefined;
    const response = {
      status(code: number) {
        status = code;
        return this;
      },
      json() {},
    };
    await middleware(
      { header: () => supplied } as unknown as Parameters<typeof middleware>[0],
      response as unknown as Parameters<typeof middleware>[1],
      () => {
        executed = true;
      }
    );
    assert.equal(executed, allowed);
    assert.equal(status, allowed ? undefined : 401);
  }
});
