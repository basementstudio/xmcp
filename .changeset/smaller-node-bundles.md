---
"xmcp": minor
---

Import `getRequestContext` and the `RequestContext` type from `xmcp/request-context` to avoid bundling unrelated exports. Node servers that include Express now ship compressed MIME and character encoding tables.
