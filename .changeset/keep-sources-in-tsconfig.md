---
"init-xmcp": patch
---

Keep the project's sources in the build when `tsconfig.json` has no `include`. Init added one with only `xmcp-env.d.ts`, so `nest build` and `tsc` finished without an error and wrote no JavaScript.
