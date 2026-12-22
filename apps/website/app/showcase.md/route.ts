import { markdownResponse } from "@/lib/markdown-response";
import { getShowcaseItems } from "@/utils/content";

export const revalidate = false;

export function GET() {
  const sections = getShowcaseItems().map((item) =>
    [
      `## ${item.name}`,
      item.tagline,
      item.tag && `Category: ${item.tag}`,
      `Connection: \`${item.connection}\``,
      item.repositoryUrl && `[Source repository](${item.repositoryUrl})`,
    ]
      .filter(Boolean)
      .join("\n\n")
  );
  return markdownResponse(
    "/showcase",
    [
      "# Community MCP servers",
      "Explore MCP servers built with xmcp by developers worldwide.",
      ...sections,
      "## Showcase your MCP server",
      "Add a Markdown entry with a description and connection URL, include a square logo, run the checks, and submit your entry for review.",
      "[Submission guide](https://github.com/basementstudio/xmcp/blob/main/apps/website/README.md#showcase-submissions) · [Contribute on GitHub](https://github.com/basementstudio/xmcp/tree/main/apps/website/content/showcase)",
    ].join("\n\n")
  );
}
