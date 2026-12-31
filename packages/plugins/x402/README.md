# @xmcp-dev/x402

x402 payment protocol plugin for xmcp. Add paid tools with USDC on Base, or XNO on Nano.

## Installation

```bash
pnpm add @xmcp-dev/x402
```

## Usage

### Middleware

```typescript
// src/middleware.ts
import { x402Provider } from "@xmcp-dev/x402";

export default x402Provider({
  wallet: process.env.X402_WALLET!,
  defaults: {
    price: 0.01,
    network: "base-sepolia",
  },
});
```

### Paid tools

```typescript
// src/tools/greet.ts
import { z } from "zod";
import { type InferSchema, type ToolMetadata } from "xmcp";
import { paid } from "@xmcp-dev/x402";

export const schema = {
  name: z.string().describe("The name of the user to greet"),
};

export const metadata: ToolMetadata = {
  name: "greet",
  description: "Greet the user (paid tool - $0.01)",
};

export default paid(async function greet({ name }: InferSchema<typeof schema>) {
  return `Hello, ${name}!`;
});
```

```typescript
// src/tools/hash-string.ts
import { z } from "zod";
import { type InferSchema, type ToolMetadata } from "xmcp";
import { paid } from "@xmcp-dev/x402";

export const schema = {
  input: z.string().min(1).describe("The string to hash"),
};

export const metadata: ToolMetadata = {
  name: "hash-string",
  description: "Hash a string using SHA-256 (paid tool - $0.05)",
};

export default paid(
  { price: 0.05 },
  async function hashString({ input }: InferSchema<typeof schema>) {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
);
```

### Payment context

```typescript
// src/tools/premium-analysis.ts
import { z } from "zod";
import { type InferSchema, type ToolMetadata } from "xmcp";
import { paid, payment } from "@xmcp-dev/x402";

export const schema = {
  data: z.string().describe("Data to analyze"),
};

export const metadata: ToolMetadata = {
  name: "premium-analysis",
  description: "Premium data analysis tool",
};

export default paid(
  { price: 0.10 },
  async function premiumAnalysis({ data }: InferSchema<typeof schema>) {
    const { payer, amount, network, transactionHash } = payment();

    return {
      analysis: `Analyzed: ${data}`,
      payment: {
        paidBy: payer,
        amount: amount,
        network: network,
        txHash: transactionHash,
      },
    };
  }
);
```

## API

### `x402Provider(config)`

```typescript
interface X402Config {
  wallet: string;
  facilitator?: string;
  debug?: boolean;
  nano?: {
    wallet?: string; // nano_ address, falls back to `wallet`
    rpc?: string; // default: https://rpc.nano.to
    claimsFile?: string;
    requireBinding?: boolean;
    x402Version?: 1 | 2; // version of the unpaid offer, default 1
  };
  receipts?: {
    kid: string;
    privateKey: string; // ML-DSA-65, PEM
    includeTransaction?: boolean; // default false
  };
  defaults?: {
    price?: number;
    currency?: string;
    network?: string;
    maxPaymentAge?: number;
  };
}
```

### `paid(options?, handler)`

```typescript
interface X402ToolOptions {
  price?: number;
  currency?: string;
  network?: string;
  maxPaymentAge?: number;
  description?: string;
}
```

### `payment()`

```typescript
interface X402PaymentContext {
  payer: string;
  amount: string;
  network: string;
  asset: string;
  toolName: string;
  transactionHash?: string;
}
```

## Networks

| Network | Asset |
|---------|-------|
| `base` | USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |
| `base-sepolia` | USDC `0x036CbD53842c5426634e7929541eC2318f3dCF7e` |
| `nano` | XNO (`nano:mainnet`) |

### Nano (XNO)

```typescript
// src/middleware.ts
export default x402Provider({
  wallet: process.env.X402_WALLET!,
  nano: { wallet: process.env.X402_NANO_WALLET },
});

// src/tools/word-count.ts - 0.001 XNO per call
export default paid({ network: "nano", price: 0.001 }, handler);
```

On `nano`, `price` is in XNO (no USD conversion). There is no facilitator: the
payer publishes a send block to `nano.wallet` and sends its hash as
`payload.blockHash`. The plugin reads the block from the Nano node RPC and
accepts it when it is a confirmed send of at least the price to `nano.wallet`
that has not paid for an earlier call. No key is held.

Clients of the x402 Nano `exact` scheme (for example `@x402nano/exact`) send
the signed send block itself as `payload.block` instead of a hash. The plugin
then checks the block before sending anything (a send to `nano.wallet` of at
least the price that follows the payer's previous block, and the order
commitment when `requireBinding` is on), publishes it through `nano.rpc` with
`process`, waits for the node to confirm it, and verifies and claims it by its
hash like a `payload.blockHash` payment. The node checks the signature and
the work. A block that is already on the ledger is not published again. The
only thing the plugin ever broadcasts is a block the payer signed.

Each call to the node at a `nano.rpc` URL is abandoned after 10 seconds, so a
node that stops answering fails the payment instead of holding the tool call
open. If it stops answering while a block is being published, the error names
the block hash, and the client retries with that block instead of paying
again. Pass a function as `nano.rpc` to perform the calls yourself.

By default the block hash is a bearer proof, and used hashes are kept in
memory, so they are forgotten on restart and not shared between instances.
Two opt-in settings close those gaps:

```typescript
export default x402Provider({
  wallet: process.env.X402_WALLET!,
  nano: {
    wallet: process.env.X402_NANO_WALLET,
    // Append every used block hash to this file (flushed before the call runs)
    claimsFile: "/var/lib/my-server/nano-claims.txt",
    // Bind each payment to one 402 offer
    requireBinding: true,
  },
});
```

- `claimsFile`: each block hash that pays for a call is appended to the file
  and flushed to disk before the tool runs, and the file is read back on
  start, so a block is still refused after a restart. When the tool fails, a
  release line is appended and the block can pay again. The file is compacted
  to the live claims on start, and while running once released lines
  outnumber them. One file belongs to one server process.
- `requireBinding`: the 402 offer carries `extra.binding: "xno-binding/v1/rep"`
  and a fresh random `extra.orderId`. The payer sets the representative of its
  send block to the order commitment, the `nano_` encoding of
  `SHA-256("xno-binding/v1/rep|" + orderId + "|" + payTo + "|" + amount)` with
  `amount` in raw, sends exactly the price, and pays with
  `payload: { blockHash, orderId }`. A block seen on the public ledger then
  cannot be presented by anyone who does not hold its order id, and one block
  pays for one order.

The 402 offer for an unpaid call is x402 v1 by default: network `nano` and
the price in raw under `maxAmountRequired`. Clients of the x402 v2 Nano
`exact` scheme look for network `nano:mainnet` and `amount`. Set
`nano.x402Version: 2` to send them that offer, with the tool named in a
top-level `resource`:

```json
{
  "x402Version": 2,
  "error": "Payment required",
  "resource": {
    "url": "mcp://tool/word-count",
    "description": "Access to word-count tool",
    "mimeType": "application/json"
  },
  "accepts": [
    {
      "scheme": "exact",
      "network": "nano:mainnet",
      "amount": "1000000000000000000000000000",
      "payTo": "nano_...",
      "asset": "XNO",
      "maxTimeoutSeconds": 300,
      "extra": { "name": "XNO", "decimals": 30 }
    }
  ]
}
```

Payments of either version are accepted, and a rejected payment is answered
in its own version. Tools on Base are not affected.

### Paying a Nano tool from a client

`planNanoPayment` reads the 402 offer a tool on `nano` returned (the
`tools/call` result, its `structuredContent`, or the offer JSON) and says
what the payer's wallet has to send. `nanoPaymentPayload` then builds the
payment for the retried call from the hash of the published send. Neither
signs nor holds a key: the wallet signs and publishes the send.

```typescript
import { planNanoPayment, nanoPaymentPayload } from "@xmcp-dev/x402";

const unpaid = await client.callTool({ name: "word-count", arguments });
const plan = await planNanoPayment(unpaid, {
  maxAmountRaw: 10n ** 28n, // pay at most 0.01 XNO for one call
  allowedPayees: [process.env.EXPECTED_NANO_PAYEE!],
});

// Send exactly plan.amountRaw to plan.payTo. When the offer is bound to an
// order, plan.representative is the representative the send block must carry.
const blockHash = await wallet.send(plan); // your wallet

await client.callTool({
  name: "word-count",
  arguments,
  _meta: { "x402/payment": nanoPaymentPayload(plan, blockHash) },
});
```

An offer is refused before anything is sent when it has no `exact` entry on
`nano`, its `payTo` fails the `nano_` checksum or is not in `allowedPayees`,
its amount is above `maxAmountRaw`, or it names a binding other than
`xno-binding/v1/rep`. The payment is made in the offer's x402 version and
carries `orderId` for a bound offer.

A wallet that signs the send but does not publish it can hand the signed
block to the server instead (`payload.block`); the server publishes it
through its node. `nanoBlockPaymentPayload` checks the block against the plan
first, because a signed block is spent once the server has it:

```typescript
import { nanoBlockPaymentPayload } from "@xmcp-dev/x402";

const signed = await wallet.signSend(plan); // your wallet, not published
const { payment, blockHash } = nanoBlockPaymentPayload(plan, signed, {
  previousBalanceRaw: wallet.balanceRaw, // balance before this send
});

await client.callTool({
  name: "word-count",
  arguments,
  _meta: { "x402/payment": payment },
});
```

The block is refused, and nothing is sent, unless it is a send (not an open
block) to `plan.payTo` of exactly `plan.amountRaw` counted from
`previousBalanceRaw`, and, for a bound offer, carries `plan.representative`.
If the server answers that the block was published but is not confirmed yet,
retry with `nanoPaymentPayload(plan, blockHash)` rather than signing again.

## Signed receipts

Set `receipts` to add a signed receipt to the result of each paid call. The caller can keep it as proof that your server accepted the payment and returned a result. Receipts are off by default.

```typescript
// src/middleware.ts
import { x402Provider } from "@xmcp-dev/x402";

export default x402Provider({
  wallet: process.env.X402_WALLET!,
  receipts: {
    kid: "did:web:api.example.com#receipts-1",
    privateKey: process.env.X402_RECEIPT_KEY!,
  },
});
```

The receipt uses the JWS format of the x402 [`offer-receipt` extension](https://github.com/x402-foundation/x402/blob/main/specs/extensions/extension-offer-and-receipt.md) and is signed with ML-DSA-65, a post-quantum signature algorithm. The payment itself is signed as before. This needs Node.js 24.7 or later; without `receipts`, the supported Node.js versions stay the same.

Create a signing key, and keep it separate from your wallet key:

```bash
node -e 'console.log(crypto.generateKeyPairSync("ml-dsa-65").privateKey.export({ type: "pkcs8", format: "pem" }))'
```

The receipt is in the result under `_meta["x402/payment-response"].extensions["offer-receipt"].info.receipt`. It names the tool, the network, the payer and the time. The transaction is left out for privacy; set `includeTransaction: true` to add it. A receipt adds about 5 KB to the result.

A client checks it with `verifyReceipt`:

```typescript
import { verifyReceipt } from "@xmcp-dev/x402";

const { receipt } =
  result._meta["x402/payment-response"].extensions["offer-receipt"].info;

// Throws unless the server's key signed this receipt
const paid = verifyReceipt(receipt, {
  kid: "did:web:api.example.com#receipts-1",
  publicKey: serverPublicKey, // PEM or JWK, from a source you trust
});

// Then compare it with your own payment
if (paid.resourceUrl !== "mcp://tool/greet" || paid.payer !== myAddress) {
  throw new Error("Receipt is for another payment");
}
```

## License

MIT
