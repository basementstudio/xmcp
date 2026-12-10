---
"@xmcp-dev/x402": patch
---

Nano: calls to the node at a `nano.rpc` URL are abandoned after 10 seconds (`NANO_RPC_TIMEOUT_MS`), response body included, so a node that accepts the connection and stops answering fails the payment instead of holding the paid tool call open. When it stops answering during `process`, the error names the block hash, because the block may already be on the ledger: retrying with the same `payload.block` or its `payload.blockHash` cannot pay twice. A function passed as `nano.rpc` is unchanged.
