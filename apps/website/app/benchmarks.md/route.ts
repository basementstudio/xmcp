import { benchmarksMarkdown } from "../benchmarks/markdown";
import { SITE_URL } from "@/lib/base-url";
import { estimateTokens } from "@/lib/estimate-tokens";

export const revalidate = false;
export function GET() {
  const text = benchmarksMarkdown();
  return new Response(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      "X-Content-Type-Options": "nosniff",
      Link: `<${SITE_URL}/benchmarks>; rel="canonical"`,
      "x-markdown-tokens": String(estimateTokens(text)),
    },
  });
}
