---
"@xmcp-dev/compiler": patch
---

`xmcp create resource <name>` now places the file under a `(app)` scheme folder when the name and `--dir` have none, so the generated resource is registered instead of skipped.
