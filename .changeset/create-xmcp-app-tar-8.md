---
"create-xmcp-app": patch
---

Upgrade `tar` to 8, which fixes its open security advisories. `--example` now hands the downloaded archive to tar 8's `extract({ input })` instead of piping a Node stream into it.
