---
"xmcp": minor
---

HTTP endpoints now reject requests carrying an Origin header by default. Set http.cors.origin to the exact browser origins you trust and rebuild. Fetch-based adapters enforce bodySizeLimit before parsing JSON. Move tool, prompt and resource registration out of setup into component files so authorization and middleware apply.
