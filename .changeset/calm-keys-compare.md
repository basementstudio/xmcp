---
"xmcp": patch
---

Compare the static key in `apiKeyAuthMiddleware` in constant time instead of with `!==`: with `crypto.timingSafeEqual` on Node, and by comparing SHA-256 digests with Web Crypto in `xmcp/cloudflare`.
