import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { apiKeyAuthMiddleware } from "../../cloudflare";

const context = { setAuth: () => {} };

async function run(headerValue?: string) {
  const middleware = apiKeyAuthMiddleware({ apiKey: "secret-key" });
  const headers = new Headers();
  if (headerValue !== undefined) headers.set("x-api-key", headerValue);
  const response = await middleware(
    new Request("https://example.com/mcp", { headers }),
    context
  );
  return response?.status;
}

describe("Cloudflare apiKeyAuthMiddleware static key", () => {
  it("accepts the matching key", async () => {
    assert.equal(await run("secret-key"), undefined);
  });

  it("rejects a wrong key of equal length, of different length, and none", async () => {
    assert.equal(await run("secret-kez"), 401);
    assert.equal(await run("secret"), 401);
    assert.equal(await run(""), 401);
    assert.equal(await run(undefined), 401);
  });

  it("compares digests instead of the raw strings", async () => {
    const spy = mock.method(crypto.subtle, "digest");
    try {
      await run("secret-kez");
      assert.equal(spy.mock.callCount(), 2);
    } finally {
      spy.mock.restore();
    }
  });
});
