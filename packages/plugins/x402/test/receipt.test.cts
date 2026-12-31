import assert from "node:assert/strict";
import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { test } from "node:test";
import { x402Provider } from "../src/provider.js";
import {
  createReceiptSigner,
  verifyReceipt,
  type X402SignedReceipt,
} from "../src/receipt.js";
import { x402Registry } from "../src/registry.js";

const KID = "did:web:api.example.com#receipts-1";
const WALLET = "0x1111111111111111111111111111111111111111";
const PAYER = "0x2222222222222222222222222222222222222222";
const TRANSACTION = `0x${"ab".repeat(32)}`;

// Not every supported Node.js version, or its type definitions, has ML-DSA
const generate = generateKeyPairSync as unknown as (type: string) => {
  publicKey: KeyObject;
  privateKey: KeyObject;
};
let keys: ReturnType<typeof generate> | undefined;
try {
  keys = generate("ml-dsa-65");
} catch {}
const options = keys ? {} : { skip: "ML-DSA is not supported here" };

const pem = (key: KeyObject) =>
  key.export({ type: "pkcs8", format: "pem" }) as string;
const publicPem = () =>
  keys!.publicKey.export({ type: "spki", format: "pem" }) as string;
const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const payment = {
  network: "eip155:84532",
  resourceUrl: "mcp://tool/greet",
  payer: PAYER,
  transaction: TRANSACTION,
};
const issue = (includeTransaction?: boolean) =>
  createReceiptSigner({
    kid: KID,
    privateKey: pem(keys!.privateKey),
    includeTransaction,
  })(payment);
const check = (signature: string, kid = KID) =>
  verifyReceipt({ format: "jws", signature }, { kid, publicKey: publicPem() });

function signed(header: object, payload: unknown): string {
  const input = `${encode(header)}.${encode(payload)}`;
  const signature = sign(null, Buffer.from(input), keys!.privateKey);
  return `${input}.${signature.toString("base64url")}`;
}

test("a receipt can be checked with a PEM or JWK public key", options, () => {
  const receipt = issue();
  const payload = verifyReceipt(receipt, { kid: KID, publicKey: publicPem() });

  assert.equal(payload.resourceUrl, "mcp://tool/greet");
  assert.equal(payload.payer, PAYER);
  assert.equal(payload.network, "eip155:84532");
  assert.ok(Math.abs(payload.issuedAt - Date.now() / 1000) < 5);
  assert.equal("transaction" in payload, false);
  // Canonical JSON: sorted keys
  assert.deepEqual(Object.keys(payload), Object.keys(payload).sort());

  const jwk = keys!.publicKey.export({ format: "jwk" });
  assert.deepEqual(
    verifyReceipt(receipt, { kid: KID, publicKey: jwk }),
    payload
  );
  assert.equal(check(issue(true).signature).transaction, TRANSACTION);
});

test("a changed or foreign receipt is refused", options, () => {
  const { signature } = issue();
  const [header, , mac] = signature.split(".");
  const claims = { ...check(signature) };

  const changed = encode({ ...claims, payer: WALLET });
  assert.throws(() => check(`${header}.${changed}.${mac}`), /wrong signature/);
  assert.throws(() => check(signature.slice(0, -4)), /wrong signature/);
  assert.throws(() => check(`${signature}=`), /not base64url/);
  assert.throws(() => check(signature, "did:web:other#key"), /unknown key id/);
  assert.throws(
    () =>
      verifyReceipt(
        { format: "jws", signature },
        {
          kid: KID,
          publicKey: generate("ml-dsa-65").publicKey.export({ format: "jwk" }),
        }
      ),
    /wrong signature/
  );
  for (const receipt of [
    undefined,
    null,
    {},
    { format: "eip712", signature },
  ]) {
    assert.throws(
      () => verifyReceipt(receipt, { kid: KID, publicKey: publicPem() }),
      /not a JWS receipt/
    );
  }
});

test(
  "the header and content are checked, not only the signature",
  options,
  () => {
    const alg = "ML-DSA-65";
    const claims = check(issue().signature);
    const otherJwk = generate("ml-dsa-65").publicKey.export({ format: "jwk" });
    const privateJwk = keys!.privateKey.export({ format: "jwk" });

    assert.deepEqual(check(signed({ alg, kid: KID }, claims)), claims);
    for (const header of [
      { alg: "none", kid: KID },
      { alg: "ML-DSA-44", kid: KID },
      { alg },
      { alg, kid: KID, crit: ["x"] },
      { alg, kid: KID, jwk: otherJwk },
      { alg, kid: KID, jwk: privateJwk },
    ]) {
      assert.throws(() => check(signed(header, claims)), /Invalid receipt/);
    }
    for (const payload of [
      [],
      { ...claims, version: 2 },
      { ...claims, payer: undefined },
      { ...claims, issuedAt: "now" },
    ]) {
      assert.throws(
        () => check(signed({ alg, kid: KID }, payload)),
        /Invalid receipt/
      );
    }
  }
);

test("a key of another type stops the server from starting", () => {
  const { privateKey } = generateKeyPairSync("ed25519");
  assert.throws(
    () =>
      x402Provider({
        wallet: WALLET,
        receipts: { kid: KID, privateKey: pem(privateKey) },
      }),
    /expected an ML-DSA-65 key, got ed25519/
  );
  assert.throws(
    () =>
      x402Provider({ wallet: WALLET, receipts: { kid: KID, privateKey: "x" } }),
    /could not read the key/
  );
});

/** Pay for the `greet` tool and return the `x402/payment-response` metadata */
async function pay(
  receipts: { kid: string; privateKey: string } | undefined,
  settled: object
) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) =>
    Response.json(
      String(url).endsWith("/verify")
        ? { isValid: true, payer: PAYER }
        : settled
    );
  x402Registry.register("greet", { price: 0.01, network: "base-sepolia" });
  try {
    const provider = x402Provider({ wallet: WALLET, receipts });
    const body = await new Promise<string>((resolve, reject) => {
      const res = { end: (chunk: string) => resolve(chunk) };
      const req = {
        body: {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "greet",
            _meta: { "x402/payment": { x402Version: 1, payload: {} } },
          },
        },
      };
      const next = () =>
        res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: {} }));
      Promise.resolve(provider(req as any, res as any, next)).catch(reject);
    });
    return JSON.parse(body).result._meta["x402/payment-response"];
  } finally {
    globalThis.fetch = realFetch;
  }
}

test(
  "a settled call carries a receipt only when it is turned on",
  options,
  async () => {
    const receipts = { kid: KID, privateKey: pem(keys!.privateKey) };
    const settled = {
      success: true,
      transaction: TRANSACTION,
      network: "base-sepolia",
      payer: PAYER,
    };

    const response = await pay(receipts, settled);
    const receipt: X402SignedReceipt =
      response.extensions["offer-receipt"].info.receipt;
    const payload = verifyReceipt(receipt, {
      kid: KID,
      publicKey: publicPem(),
    });
    assert.equal(payload.resourceUrl, "mcp://tool/greet");
    assert.equal(payload.network, "eip155:84532");
    assert.equal(payload.payer, PAYER);

    assert.deepEqual(await pay(undefined, settled), settled);
    const failed = await pay(receipts, { ...settled, success: false });
    assert.equal(failed.extensions, undefined);
  }
);
