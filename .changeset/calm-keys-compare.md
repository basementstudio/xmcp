---
"xmcp": patch
---

Compare the static key in `apiKeyAuthMiddleware` with `crypto.timingSafeEqual` instead of `!==`.
