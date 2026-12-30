---
"@xmcp-dev/x402": patch
---

Refuse a Nano payment whose block the node reports no arrival time for (`local_timestamp` 0 or missing) when `maxPaymentAge` is set, instead of skipping the age check.
