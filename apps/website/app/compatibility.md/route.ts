import { compatibilityMarkdown } from "../compatibility/markdown";
import { PAGE } from "../compatibility/data";
import { SITE_URL } from "@/lib/base-url";
import { estimateTokens } from "@/lib/estimate-tokens";

export const revalidate = false;

export function GET() {
  const text = compatibilityMarkdown();
  return new Response(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      "X-Content-Type-Options": "nosniff",
      Link: `<${SITE_URL}${PAGE.path}>; rel="canonical"`,
      "x-markdown-tokens": String(estimateTokens(text)),
    },
  });
}
