import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "node:net";
import { test } from "node:test";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import {
  CLIENT_INFO,
  createClient,
  REQUEST_OPTIONS,
} from "../harness/client-options.js";
import { FIXTURE_TIMEOUT_MS } from "../harness/constants.js";
import { createFixture } from "../harness/fixture.js";
import { startHttpServer } from "../harness/targets/http.js";

test(
  "standalone HTTP finishes running requests on SIGTERM",
  { timeout: FIXTURE_TIMEOUT_MS },
  async (context) => {
    const fixture = await createFixture({
      kind: "http",
      moduleType: "module",
      files: {
        // Finishing only after the signal arrives keeps the test free of sleeps.
        "src/tools/until-sigterm.ts": `import { once } from "node:events";
import { setImmediate } from "node:timers/promises";
import { z } from "zod";
export const metadata = { name: "until-sigterm", description: "Runs until SIGTERM" };
export const schema = { stuck: z.boolean(), sequence: z.number().optional() };
export default async function untilSigterm({ stuck, sequence }: { stuck: boolean; sequence?: number }) {
  const signal = once(process, "SIGTERM");
  console.log("E2E_TOOL_STARTED", sequence);
  await signal;
  console.log("E2E_SIGTERM_RECEIVED");
  if (stuck) await new Promise(() => {});
  // Let the first response flush while the second call is still running.
  if (sequence === 2) await setImmediate();
  return sequence ? "finished-" + sequence : "finished";
}
`,
      },
    });
    let passed = true;
    context.after(async () => {
      if (passed) await fixture.dispose();
      else context.diagnostic(`Retained failed fixture: ${fixture.directory}`);
    });

    async function withRunningCall(
      mode: "auto" | "legacy",
      stuck: boolean,
      check: (
        server: Awaited<ReturnType<typeof startHttpServer>>,
        call: Promise<unknown>
      ) => Promise<void>
    ) {
      const server = await startHttpServer(fixture, `${mode}-${stuck}`);
      const client = createClient(mode);
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL(server.url))
        );
        const call = client.callTool(
          { name: "until-sigterm", arguments: { stuck } },
          REQUEST_OPTIONS
        );
        // Checked later; a dropped request must not surface as unhandled first.
        call.catch(() => {});
        await server.waitForOutput(/E2E_TOOL_STARTED/);
        await check(server, call);
      } catch (error) {
        passed = false;
        throw error;
      } finally {
        await client.close();
        await server.close();
      }
    }

    // Closing the MCP handler aborts only 2026-07-28 requests, so cover both.
    for (const mode of ["auto", "legacy"] as const) {
      await context.test(`${mode} request completes, then exits 0`, () =>
        withRunningCall(mode, false, async (server, call) => {
          const stopped = server.close();
          const result = (await call) as { content: unknown };
          assert.deepEqual(result.content, [
            { type: "text", text: "finished" },
          ]);
          await stopped;
          // null means the harness had to SIGKILL a server that kept waiting.
          assert.equal(await server.completion, 0);
        })
      );
    }

    await context.test(
      "pipelined calls on one socket both complete",
      async () => {
        const server = await startHttpServer(fixture, "pipeline");
        const { host, port } = new URL(server.url);
        const socket = connect(Number(port), "127.0.0.1");
        try {
          // Send both requests together without waiting for the first response.
          const requests = [1, 2].map((id) => {
            const body = JSON.stringify({
              jsonrpc: "2.0",
              id,
              method: "tools/call",
              params: {
                name: "until-sigterm",
                arguments: { stuck: false, sequence: id },
              },
            });
            return [
              "POST /mcp HTTP/1.1",
              "Host: " + host,
              "Content-Type: application/json",
              "Accept: application/json, text/event-stream",
              "Content-Length: " + Buffer.byteLength(body),
              "",
              body,
            ].join("\r\n");
          });
          let responses = "";
          socket.setEncoding("utf8");
          socket.on("data", (chunk) => {
            responses += chunk;
          });
          const closed = once(socket, "close");
          socket.write(requests.join(""));
          await Promise.all([
            server.waitForOutput(/E2E_TOOL_STARTED 1/),
            server.waitForOutput(/E2E_TOOL_STARTED 2/),
          ]);
          await Promise.all([server.close(), closed]);
          assert.equal(await server.completion, 0);
          assert.deepEqual(responses.match(/finished-\d/g), [
            "finished-1",
            "finished-2",
          ]);
        } finally {
          socket.destroy();
          await server.close();
        }
      }
    );

    await context.test("a second signal exits without waiting", () =>
      withRunningCall("auto", true, async (server, call) => {
        const stopped = server.close();
        await server.waitForOutput(/E2E_SIGTERM_RECEIVED/);
        await Promise.all([stopped, server.close()]);
        assert.equal(await server.completion, 0);
        await assert.rejects(call);
      })
    );

    await context.test(
      "the time limit ends stuck calls and subscriptions",
      () =>
        withRunningCall("auto", true, async (server, call) => {
          const subscription = await fetch(server.url, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              accept: "application/json, text/event-stream",
              "mcp-protocol-version": "2026-07-28",
              "mcp-method": "subscriptions/listen",
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: "subscription",
              method: "subscriptions/listen",
              params: {
                notifications: { toolsListChanged: true },
                _meta: {
                  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                  "io.modelcontextprotocol/clientInfo": CLIENT_INFO,
                  "io.modelcontextprotocol/clientCapabilities": {},
                },
              },
            }),
          });
          // server.close() would SIGKILL before the limit, so signal it directly.
          server.kill("SIGTERM");
          // The final result is how a subscriber can tell this from a dropped stream.
          assert.match(await subscription.text(), /"resultType":"complete"/);
          assert.equal(await server.completion, 0);
          await assert.rejects(call);
        })
    );
  }
);
