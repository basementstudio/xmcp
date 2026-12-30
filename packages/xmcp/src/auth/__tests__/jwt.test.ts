import assert from "node:assert/strict";
import { describe, it } from "node:test";
import jwt from "jsonwebtoken";
import { jwtAuthMiddleware } from "../jwt";

const secret = "test-secret";
const token = jwt.sign({ sub: "user-1" }, secret);

function run(headerValue: string | undefined) {
  const middleware = jwtAuthMiddleware({ secret });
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
  const req: any = { header: () => headerValue };
  middleware(req, res as any, () => {
    nextCalled = true;
  });
  return { status, nextCalled, sub: req.user?.sub };
}

describe("jwtAuthMiddleware", () => {
  it("accepts the Bearer scheme in any case", () => {
    for (const scheme of ["Bearer", "bearer", "BEARER", "bEaReR"]) {
      assert.deepEqual(run(`${scheme} ${token}`), {
        status: undefined,
        nextCalled: true,
        sub: "user-1",
      });
    }
  });

  it("rejects a missing header, another scheme and a bad token", () => {
    const wrongSignature = jwt.sign({ sub: "user-1" }, "different-secret");
    for (const header of [
      undefined,
      `Basic ${token}`,
      token,
      "bearer nope",
      "BEARER ",
      `bEaReR ${wrongSignature}`,
    ]) {
      assert.deepEqual(run(header), {
        status: 401,
        nextCalled: false,
        sub: undefined,
      });
    }
  });
});
