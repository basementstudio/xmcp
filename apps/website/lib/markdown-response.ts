import { SITE_URL } from "./base-url";
import { estimateTokens } from "./estimate-tokens";

export function markdownResponse(path: string, text: string) {
  return new Response(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      "X-Content-Type-Options": "nosniff",
      Link: `<${SITE_URL}${path}>; rel="canonical"`,
      "x-markdown-tokens": String(estimateTokens(text)),
    },
  });
}
