import { getGuidePosts } from "@/utils/blog";

export const heading = "Compare MCP server frameworks";
export const description =
  "See the same tool in the official TypeScript SDK, TypeScript FastMCP, mcp-handler and xmcp. Compare transports and authentication, migrate a FastMCP tool or decide whether to stay with Python.";

const slugs = [
  "best-mcp-server-frameworks",
  "xmcp-vs-mcp-handler",
  "mcp-server-python-vs-typescript",
];

export function getComparisons() {
  const posts = getGuidePosts();
  return slugs.map((slug) => {
    const guide = posts.find((post) => post.slug === slug);
    if (!guide) {
      throw new Error(`Missing or hidden comparison guide: ${slug}`);
    }
    return guide;
  });
}
