import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { addResourcesToServer } from "../resources";
import { loadResourceModules } from "../resource-loader";

const metadata = { name: "report", mimeType: "application/json" };

// The same handler as a static resource and as a resource template.
async function connect(
  t: TestContext,
  handler: () => unknown,
  withMetadata = true
) {
  const module = { default: handler, ...(withMetadata && { metadata }) };
  const { resourceModules } = await loadResourceModules({
    "(static)/report.ts": async () => module as never,
    "(template)/report/[id]/index.ts": async () =>
      ({
        ...module,
        metadata: withMetadata && { ...metadata, name: "by-id" },
      }) as never,
  });
  const server = new McpServer({ name: "resource-result", version: "1" });
  addResourcesToServer(server, resourceModules);
  const client = new Client({ name: "test", version: "1" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return async (uri: string) => (await client.readResource({ uri })).contents;
}

for (const uri of ["static://report", "template://report/1"]) {
  test(`${uri} returns the declared MIME type with text`, async (t) => {
    const read = await connect(t, () => "{}");
    assert.deepEqual(await read(uri), [
      { uri, mimeType: "application/json", text: "{}" },
    ]);
  });

  test(`${uri} fills in only what a content item leaves out`, async (t) => {
    const read = await connect(t, () => ({
      contents: [
        { text: "{}" },
        { uri: "other://logo", mimeType: "image/png", blob: "AAAA" },
        { uri: "other://icon", blob: "AAAA" },
      ],
    }));
    assert.deepEqual(await read(uri), [
      { uri, mimeType: "application/json", text: "{}" },
      { uri: "other://logo", mimeType: "image/png", blob: "AAAA" },
      { uri: "other://icon", blob: "AAAA" },
    ]);
  });

  test(`${uri} has no MIME type when none is declared`, async (t) => {
    const read = await connect(t, () => "plain", false);
    assert.deepEqual(await read(uri), [{ uri, text: "plain" }]);
  });
}

test("a result shared by several URIs gets the URI of each read", async (t) => {
  const shared = { contents: [{ text: "{}" }] };
  const read = await connect(t, () => shared);
  for (const uri of ["template://report/1", "template://report/2"]) {
    assert.equal((await read(uri))[0].uri, uri);
  }
});
