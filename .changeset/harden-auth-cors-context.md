---
"xmcp": patch
---

Harden HTTP auth, CORS and request context. The Cloudflare JWT middleware only accepts algorithms that match the configured key, and a Cloudflare worker whose middleware fails to load now rejects requests instead of serving them without it. The Next.js and NestJS auth guards require a token when `requiredScopes` is set, and the NestJS guard accepts any `Bearer` casing and rejects expired tokens. A CORS `origin` array no longer falls back to `*` or to its first entry. `headers()` no longer returns another request's headers when called outside a request.
