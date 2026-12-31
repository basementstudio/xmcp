import { x402Provider } from "@xmcp-dev/x402";

export default x402Provider({
  wallet: process.env.X402_WALLET!,
  facilitator: process.env.X402_FACILITATOR ?? "https://x402.org/facilitator",
  debug: true,
  defaults: {
    price: 0.01,
    currency: "USDC",
    network: "base-sepolia",
  },
  // Sign a receipt for each paid call when a key is given
  receipts: process.env.X402_RECEIPT_KEY
    ? {
        kid: process.env.X402_RECEIPT_KID ?? "did:web:localhost#receipts-1",
        privateKey: process.env.X402_RECEIPT_KEY,
      }
    : undefined,
  nano: {
    wallet: process.env.X402_NANO_WALLET,
    rpc: process.env.X402_NANO_RPC,
    // Keep used Nano block hashes across restarts when a path is given
    claimsFile: process.env.X402_NANO_CLAIMS_FILE,
    requireBinding: process.env.X402_NANO_REQUIRE_BINDING === "true",
    // Offer x402 v2 terms (nano:mainnet, amount) to unpaid calls
    x402Version: 2,
  },
});
