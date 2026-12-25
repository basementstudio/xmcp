import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";

// Bound startup and requests if the built server regresses.
const TEST_TIMEOUT_MS = 15_000;
// All outbound fetches in the child are intercepted; no hosted browser is used.
const preload = `globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.origin !== "https://staticbox.co") throw new Error("Unexpected provider origin");
  if (request.headers.get("Authorization") !== "Bearer test-provider-key") throw new Error("Incorrect provider key");
  const call = request.method + " " + url.pathname;
  const extra = { message: "test-provider-key" };
  if (call === "GET /api/browser/handoff") return Response.json({ active: true, done: true, note: "test-provider-key" });
  const body = await request.json();
  if (call === "POST /api/browser/handoff") {
    if (body.note !== "Please sign in, then press Done.") throw new Error("Incorrect default note");
    return Response.json({ view_url: "https://box.staticbox.co/v/link", expires: "2026-12-25T13:51:05.856Z", ...extra });
  }
  if (body.url !== "https://example.com") throw new Error("Incorrect page URL");
  if (call === "POST /api/browser/navigate") return Response.json({ url: "https://example.com/", title: "Example Domain", snapshot: "test-provider-key" });
  if (call === "POST /api/browser/read") return Response.json({ url: "https://example.com/", title: "Example Domain", status: 200, format: "text", chars: 7, truncated: false, content: "Example", ...extra });
  throw new Error("Unexpected call " + call);
};`;

for (const protocolVersion of ["2025-03-26", "2026-07-28"]) {
  test(
    `built HTTP server authenticates requests and executes all three tools with MCP ${protocolVersion}`,
    { timeout: TEST_TIMEOUT_MS },
    async (context) => {
      const child = spawn(
        process.execPath,
        [
          "--import",
          `data:text/javascript,${encodeURIComponent(preload)}`,
          "dist/http.js",
        ],
        {
          env: {
            ...process.env,
            MCP_API_KEY: "test-client-key",
            STATICBOX_API_KEY: "test-provider-key",
          },
          stdio: ["ignore", "pipe", "pipe"],
        }
      );
      context.after(async () => {
        if (child.exitCode === null && child.signalCode === null) {
          const exited = once(child, "exit");
          child.kill();
          await exited;
        }
      });
      const endpoint = await new Promise<string>((resolve, reject) => {
        let output = "";
        let errors = "";
        child.stderr.on("data", (data) => {
          errors = (errors + data).slice(-2000);
        });
        child.stdout.on("data", (data) => {
          output += data;
          const match = output.match(/http:\/\/[^\s]+\/mcp/);
          if (match) resolve(match[0]);
        });
        child.once("error", reject);
        child.once("exit", (code) =>
          reject(new Error(`Server exited: ${code}. ${errors}`))
        );
      });
      const request = (
        method: string,
        params: Record<string, unknown>,
        key = "test-client-key"
      ) =>
        fetch(endpoint, {
          method: "POST",
          signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "x-api-key": key,
            ...(protocolVersion === "2026-07-28"
              ? {
                  "mcp-protocol-version": protocolVersion,
                  "mcp-method": method,
                  ...(typeof params.name === "string"
                    ? { "mcp-name": params.name }
                    : {}),
                }
              : {}),
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method,
            params: {
              ...params,
              // Current stateless clients repeat negotiation metadata on every request.
              ...(protocolVersion === "2026-07-28"
                ? {
                    _meta: {
                      "io.modelcontextprotocol/protocolVersion":
                        protocolVersion,
                      "io.modelcontextprotocol/clientCapabilities": {},
                      "io.modelcontextprotocol/clientInfo": {
                        name: "staticbox-smoke",
                        version: "1.0.0",
                      },
                    },
                  }
                : {}),
            },
          }),
        });
      const rpc = async (method: string, params: Record<string, unknown>) => {
        const response = await request(method, params);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("mcp-session-id"), null);
        const text = await response.text();
        assert.doesNotMatch(text, /test-provider-key/);
        return JSON.parse(
          text.startsWith("{")
            ? text
            : text
                .split("\n")
                .find((line) => line.startsWith("data: "))!
                .slice(6)
        );
      };
      assert.equal((await request("tools/list", {}, "wrong")).status, 401);
      if (protocolVersion === "2025-03-26") {
        const initialized = await rpc("initialize", {
          protocolVersion,
          capabilities: {},
          clientInfo: { name: "staticbox-smoke", version: "1.0.0" },
        });
        assert.ok(initialized.result.capabilities.tools);
      }
      const listed = await rpc("tools/list", {});
      assert.deepEqual(
        listed.result.tools.map((tool: { name: string }) => tool.name).sort(),
        ["get-sign-in-status", "read-page", "request-sign-in"]
      );
      const outputs: Record<string, unknown> = {};
      for (const name of [
        "read-page",
        "request-sign-in",
        "get-sign-in-status",
      ]) {
        const params = {
          name,
          arguments:
            name === "get-sign-in-status" ? {} : { url: "https://example.com" },
        };
        assert.equal((await request("tools/call", params, "")).status, 401);
        const called = await rpc("tools/call", params);
        assert.equal(called.result.isError, undefined, JSON.stringify(called));
        outputs[name] = JSON.parse(called.result.content[0].text);
      }
      assert.deepEqual(outputs, {
        "read-page": {
          url: "https://example.com/",
          title: "Example Domain",
          status: 200,
          truncated: false,
          content: "Example",
        },
        "request-sign-in": {
          pageUrl: "https://example.com/",
          viewUrl: "https://box.staticbox.co/v/link",
          expiresAt: "2026-12-25T13:51:05.856Z",
        },
        "get-sign-in-status": { active: true, done: true },
      });
      const invalid = await rpc("tools/call", {
        name: "read-page",
        arguments: { url: "file:///etc/passwd" },
      });
      assert.ok(invalid.error || invalid.result?.isError);
    }
  );
}
