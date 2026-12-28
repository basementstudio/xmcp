import assert from "node:assert/strict";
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
import { z } from "zod";
export const metadata = { name: "until-sigterm", description: "Runs until SIGTERM" };
export const schema = { stuck: z.boolean() };
export default async function untilSigterm({ stuck }: { stuck: boolean }) {
  const signal = once(process, "SIGTERM");
  console.log("E2E_TOOL_STARTED");
  await signal;
  console.log("E2E_SIGTERM_RECEIVED");
  if (stuck) await new Promise(() => {});
  return "finished";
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
