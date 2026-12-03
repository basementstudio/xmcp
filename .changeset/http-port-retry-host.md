---
"xmcp": patch
---

HTTP transport: when the configured port is busy, the next ports are now checked on the configured `http.host` instead of `127.0.0.1`. With `host: "0.0.0.0"`, a port that looked free on loopback but was taken on the wildcard address made the server exit with `EADDRINUSE`; it now moves on to a port it can actually bind. A host that cannot be bound at all now fails startup with that error instead of leaving it unhandled.
