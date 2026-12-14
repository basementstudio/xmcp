---
"@xmcp-dev/x402": patch
---

Answer a batched paid `tools/call` with that call's JSON-RPC id. The payment-required and tool-not-found responses used the id of the first message in the batch, so a batch such as `[tools/list, paid tools/call]` returned the payment error under the `tools/list` id and the client could not match it to the paid call.
