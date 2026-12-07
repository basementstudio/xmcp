import assert from "node:assert";
import net from "node:net";
import { afterEach, mock, test } from "node:test";

import { findAvailablePort } from "../port-utils";

const WILDCARD_HOST = "0.0.0.0";

const openServers: net.Server[] = [];

function listen(port: number, host: string): Promise<net.Server | null> {
  const server = net.createServer();
  return new Promise((resolve) => {
    server.once("error", () => resolve(null));
    server.listen(port, host, () => {
      openServers.push(server);
      resolve(server);
    });
  });
}

function closeServer(server: net.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

// Occupies `count` consecutive ports on `host` and returns the first one.
async function occupyConsecutivePorts(
  host: string,
  count: number
): Promise<number> {
  for (;;) {
    const first = await listen(0, host);
    assert.ok(first, `could not bind an ephemeral port on ${host}`);
    const start = (first.address() as net.AddressInfo).port;
    const rest: net.Server[] = [];
    for (let offset = 1; offset < count; offset++) {
      const server = await listen(start + offset, host);
      if (!server) break;
      rest.push(server);
    }
    if (rest.length === count - 1) return start;
    await Promise.all([first, ...rest].map(closeServer));
  }
}

afterEach(async () => {
  mock.restoreAll();
  mock.reset();
  await Promise.all(openServers.splice(0).map(closeServer));
});

test("findAvailablePort returns the start port when it is free", async () => {
  const start = await occupyConsecutivePorts(WILDCARD_HOST, 1);
  await closeServer(openServers.pop()!);

  assert.strictEqual(await findAvailablePort(start, WILDCARD_HOST), start);
});

test("findAvailablePort probes the configured host on every retry", async () => {
  mock.method(console, "log", () => {});
  const start = await occupyConsecutivePorts(WILDCARD_HOST, 2);
  const listenSpy = mock.method(net.Server.prototype, "listen");

  await findAvailablePort(start, WILDCARD_HOST);

  const probedHosts = listenSpy.mock.calls.map((call) => call.arguments[1]);
  assert.deepStrictEqual(
    probedHosts,
    probedHosts.map(() => WILDCARD_HOST)
  );
  assert.ok(probedHosts.length >= 3);
});

test("findAvailablePort returns a port the configured host can bind", async () => {
  mock.method(console, "log", () => {});
  const start = await occupyConsecutivePorts(WILDCARD_HOST, 2);

  const port = await findAvailablePort(start, WILDCARD_HOST);

  assert.ok(port >= start + 2);
  assert.ok(
    await listen(port, WILDCARD_HOST),
    `port ${port} is still in use on ${WILDCARD_HOST}`
  );
});

test("findAvailablePort rejects when the host cannot be bound", async () => {
  // TEST-NET-1 is never assigned locally, so binding fails with
  // EADDRNOTAVAIL instead of EADDRINUSE.
  await assert.rejects(findAvailablePort(3001, "192.0.2.1"), {
    code: "EADDRNOTAVAIL",
  });
});
