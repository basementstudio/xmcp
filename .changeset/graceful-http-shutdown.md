---
"xmcp": patch
---

Let running requests finish when the standalone HTTP server receives `SIGTERM` or `SIGINT`, for up to 10 seconds. A second signal exits immediately.
