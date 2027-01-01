import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import {
  InMemoryTransport,
  McpServer,
  UriTemplate,
} from "@modelcontextprotocol/server";
import { z } from "zod/v3";
import { addResourcesToServer } from "../resources";
import { loadResourceModules } from "../resource-loader";

test("resource template parameters are percent-decoded", async (t) => {
  const received: string[] = [];
  const handler = ({ userId }: { userId: string }) => {
    received.push(userId);
    return "profile";
  };
  const { resourceModules } = await loadResourceModules({
    "(users)/[userId]/profile.ts": async () => ({ default: handler }),
    "(accounts)/by/[userId]/index.ts": async () => ({
      default: handler,
      schema: { userId: z.string().email() },
    }),
  });
  const server = new McpServer({ name: "resource-parameters", version: "1" });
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

  const names = ["42", "Ada Lovelace", "محمد", "a/b", "50%25"];
  for (const userId of names) {
    const uri = new UriTemplate("users://{userId}/profile").expand({ userId });
    await client.readResource({ uri });
  }
  assert.deepEqual(received.splice(0), names);

  // The schema validates the decoded value.
  await client.readResource({ uri: "accounts://by/ada%40example.com" });
  assert.deepEqual(received.splice(0), ["ada@example.com"]);

  // A value that is not valid percent-encoding is passed on as it is.
  await client.readResource({ uri: "users://100%/profile" });
  assert.deepEqual(received.splice(0), ["100%"]);
});
