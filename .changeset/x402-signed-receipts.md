---
"@xmcp-dev/x402": minor
---

Add opt-in signed receipts for paid tool calls. With `receipts` set, the result of a paid call carries a receipt in the format of the x402 `offer-receipt` extension, signed with ML-DSA-65 (post-quantum). Clients check it with `verifyReceipt`. Needs Node.js 24.7 or later when used.
