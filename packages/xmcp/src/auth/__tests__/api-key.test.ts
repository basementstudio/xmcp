import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it, mock } from "node:test";
import { apiKeyAuthMiddleware } from "../api-key";

function run(headerValue: string | undefined) {
  const middleware = apiKeyAuthMiddleware({ apiKey: "secret-key" });
  let status: number | undefined;
  let nextCalled = false;
  const res = {
    status(code: number) {
      status = code;
      return this;
    },
    json() {
      return this;
    },
  };
  const req = { header: () => headerValue };
  return Promise.resolve(
    middleware(req as any, res as any, () => {
      nextCalled = true;
    })
  ).then(() => ({ status, nextCalled }));
}

describe("apiKeyAuthMiddleware static key", () => {
  it("accepts the matching key", async () => {
    assert.deepEqual(await run("secret-key"), {
      status: undefined,
      nextCalled: true,
    });
  });

  it("rejects wrong key of equal length and of different length", async () => {
    assert.equal((await run("secret-kez")).status, 401);
    assert.equal((await run("secret")).status, 401);
    assert.equal((await run(undefined)).status, 401);
  });

  it("compares the key with crypto.timingSafeEqual", async () => {
    const spy = mock.method(crypto, "timingSafeEqual");
    try {
      await run("secret-kez");
      assert.equal(spy.mock.callCount(), 1);
    } finally {
      spy.mock.restore();
    }
  });
});
