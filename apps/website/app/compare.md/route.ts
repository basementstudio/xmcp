import { description, getComparisons, heading } from "../compare/guides";
import { SITE_URL } from "@/lib/base-url";
import { estimateTokens } from "@/lib/estimate-tokens";

export const revalidate = false;
export function GET() {
  const text = [
    `# ${heading}`,
    description,
    ...getComparisons().map(
      (post) =>
        `- [${post.title}](${SITE_URL}/blog/${post.slug}): ${post.description ?? post.summary ?? ""}`
    ),
  ].join("\n\n");
  return new Response(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      "X-Content-Type-Options": "nosniff",
      Link: `<${SITE_URL}/compare>; rel="canonical"`,
      "x-markdown-tokens": String(estimateTokens(text)),
    },
  });
}
