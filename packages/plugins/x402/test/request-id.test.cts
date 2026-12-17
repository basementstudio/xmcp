import assert from "node:assert/strict";
import { test } from "node:test";
import { extractRequestId } from "../src/request-id.js";

// Imports only src/request-id.ts.

const paidCall = {
  jsonrpc: "2.0",
  id: 2,
  method: "tools/call",
  params: { name: "paid", arguments: {} },
};

test("a single request answers with its own id", () => {
  assert.equal(extractRequestId(paidCall, "paid"), 2);
});

test("a batch answers with the id of the paid tool call, not the first message", () => {
  const batch = [{ jsonrpc: "2.0", id: 1, method: "tools/list" }, paidCall];
  assert.equal(extractRequestId(batch, "paid"), 2);
});

test("falls back to the first message when no tool name is given", () => {
  const batch = [{ jsonrpc: "2.0", id: 1, method: "tools/list" }, paidCall];
  assert.equal(extractRequestId(batch), 1);
});

test("a missing body or id gives null", () => {
  assert.equal(extractRequestId(undefined, "paid"), null);
  assert.equal(extractRequestId([], "paid"), null);
  assert.equal(extractRequestId({ method: "tools/call" }, "paid"), null);
});
