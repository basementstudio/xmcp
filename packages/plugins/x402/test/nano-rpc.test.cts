import assert from "node:assert/strict";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import {
  createNanoRpc,
  hashNanoStateBlock,
  NANO_RPC_TIMEOUT_ERROR,
  nanoBlockNotConfirmedError,
  nanoPublishTimeoutError,
  publicKeyToNanoAddress,
  publishNanoPayment,
  type NanoRpc,
  type NanoStateBlock,
} from "../src/nano.js";

// Calls to the Nano node are bounded in time, so a node that stops answering
// fails the payment instead of holding the tool call open. Imports only
// src/nano.ts; the node is a local HTTP server.

// Short enough for the suite, long enough for a loopback answer
const TEST_TIMEOUT_MS = 200;
// A node that hangs must fail the test, not stall the run
const TEST_GUARD = { timeout: 5_000 };

async function withNode(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
  run: (url: string) => Promise<void>
): Promise<void> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => resolve(body));
  });
}

test(
  "createNanoRpc posts the call as JSON and returns the node's answer",
  TEST_GUARD,
  async () => {
    let received: unknown;
    await withNode(
      async (request, response) => {
        assert.equal(request.method, "POST");
        assert.equal(request.headers["content-type"], "application/json");
        received = JSON.parse(await readBody(request));
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({ confirmed: "true" }));
      },
      async (url) => {
        const rpc = createNanoRpc(url, TEST_TIMEOUT_MS);
        const answer = await rpc({
          action: "block_info",
          hash: "AB".repeat(32),
        });
        assert.deepEqual(answer, { confirmed: "true" });
        assert.deepEqual(received, {
          action: "block_info",
          hash: "AB".repeat(32),
        });
      }
    );
  }
);

test(
  "createNanoRpc gives up on a node that never answers",
  TEST_GUARD,
  async () => {
    await withNode(
      () => {
        // Accepts the request and never responds
      },
      async (url) => {
        const rpc = createNanoRpc(url, TEST_TIMEOUT_MS);
        const started = Date.now();
        await assert.rejects(rpc({ action: "block_info" }), {
          message: NANO_RPC_TIMEOUT_ERROR,
        });
        assert.ok(Date.now() - started < 2_000);
      }
    );
  }
);

test(
  "createNanoRpc gives up on a node that stops in the middle of its answer",
  TEST_GUARD,
  async () => {
    await withNode(
      (_request, response) => {
        response.writeHead(200, { "content-type": "application/json" });
        response.write('{"confirmed":');
        // The rest of the body never comes
      },
      async (url) => {
        const rpc = createNanoRpc(url, TEST_TIMEOUT_MS);
        await assert.rejects(rpc({ action: "block_info" }), {
          message: NANO_RPC_TIMEOUT_ERROR,
        });
      }
    );
  }
);

test(
  "createNanoRpc still reports an HTTP error as such",
  TEST_GUARD,
  async () => {
    await withNode(
      (_request, response) => {
        response.statusCode = 503;
        response.end();
      },
      async (url) => {
        const rpc = createNanoRpc(url, TEST_TIMEOUT_MS);
        await assert.rejects(rpc({ action: "block_info" }), {
          message: "Nano RPC responded with HTTP 503",
        });
      }
    );
  }
);

// --- publishing a signed block through a node that stops answering ---

const WALLET =
  "nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3";
const WALLET_PUBLIC_KEY =
  "E89208DD038FBB269987689621D52292AE9C35941A7484756ECCED92A65093BA";
const PAYER = publicKeyToNanoAddress("AB".repeat(32));
const PRICE_RAW = (10n ** 28n).toString(); // 0.01 XNO
const PAYER_BALANCE = 5n * 10n ** 30n;

const BLOCK: NanoStateBlock = {
  type: "state",
  account: PAYER,
  previous: "CD".repeat(32),
  representative: PAYER,
  balance: (PAYER_BALANCE - BigInt(PRICE_RAW)).toString(),
  link: WALLET_PUBLIC_KEY,
  link_as_account: WALLET,
  signature: "AB".repeat(64),
  work: "0123456789abcdef",
};
const HASH = hashNanoStateBlock(BLOCK);

/** A node that takes the block on `process` and then times out the answer */
function nodeThatTimesOutOnProcess() {
  let published = false;
  const rpc: NanoRpc = async (body) => {
    if (body.action === "process") {
      published = true;
      throw new Error(NANO_RPC_TIMEOUT_ERROR);
    }
    if (body.hash === HASH) {
      if (!published) return { error: "Block not found" };
      return {
        block_account: PAYER,
        balance: BLOCK.balance,
        confirmed: "true",
        subtype: "send",
        contents: { ...BLOCK },
      };
    }
    if (body.hash === BLOCK.previous) {
      return {
        block_account: PAYER,
        balance: PAYER_BALANCE.toString(),
        confirmed: "true",
        contents: { type: "state", balance: PAYER_BALANCE.toString() },
      };
    }
    return { error: "Block not found" };
  };
  return { rpc };
}

test("a publish the node did not answer names the block, so the payer retries instead of paying again", async () => {
  const { rpc } = nodeThatTimesOutOnProcess();
  const usedBlocks = new Set<string>();
  const options = {
    block: BLOCK,
    payTo: WALLET,
    amount: PRICE_RAW,
    rpc,
    usedBlocks,
    wait: async () => {},
  };

  const first = await publishNanoPayment(options);
  assert.deepEqual(first, {
    valid: false,
    error: nanoPublishTimeoutError(HASH),
  });
  assert.equal(usedBlocks.size, 0);

  // The node did take the block: sending the same block again is verified by
  // its hash and paid once
  const retry = await publishNanoPayment(options);
  assert.equal(retry.valid, true);
  assert.equal(retry.valid && retry.blockHash, HASH);
  assert.deepEqual([...usedBlocks], [HASH]);

  const again = await publishNanoPayment(options);
  assert.deepEqual(again, {
    valid: false,
    error: "Nano block has already been used",
  });
});

test("an RPC error that is not a timeout during publish is reported unchanged", async () => {
  const rpc: NanoRpc = async (body) => {
    if (body.action === "process")
      throw new Error("Nano RPC responded with HTTP 502");
    if (body.hash === BLOCK.previous) {
      return {
        block_account: PAYER,
        balance: PAYER_BALANCE.toString(),
        confirmed: "true",
        contents: { type: "state", balance: PAYER_BALANCE.toString() },
      };
    }
    return { error: "Block not found" };
  };
  const result = await publishNanoPayment({
    block: BLOCK,
    payTo: WALLET,
    amount: PRICE_RAW,
    rpc,
    usedBlocks: new Set<string>(),
  });
  assert.deepEqual(result, {
    valid: false,
    error: "Nano RPC responded with HTTP 502",
  });
});

test("a read-back that times out after the node published the block names the block, so the payer does not pay again", async () => {
  let published = false;
  const rpc: NanoRpc = async (body) => {
    if (body.action === "process") {
      published = true;
      return { hash: HASH };
    }
    if (body.hash === HASH) {
      if (!published) return { error: "Block not found" };
      throw new Error(NANO_RPC_TIMEOUT_ERROR);
    }
    if (body.hash === BLOCK.previous) {
      return {
        block_account: PAYER,
        balance: PAYER_BALANCE.toString(),
        confirmed: "true",
        contents: { type: "state", balance: PAYER_BALANCE.toString() },
      };
    }
    return { error: "Block not found" };
  };
  const usedBlocks = new Set<string>();
  const result = await publishNanoPayment({
    block: BLOCK,
    payTo: WALLET,
    amount: PRICE_RAW,
    rpc,
    usedBlocks,
    wait: async () => {},
  });
  assert.deepEqual(result, {
    valid: false,
    error: nanoBlockNotConfirmedError(HASH),
  });
  assert.ok(!result.valid && result.error.includes(HASH));
  assert.equal(usedBlocks.size, 0);
});
