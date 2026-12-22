import { collectUniqueCategories } from "@/app/templates/utils/categories";
import { getTemplates } from "@/app/templates/utils/content";
import { templateListMarkdown } from "@/app/templates/utils/markdown";
import { slugifyCategory } from "@/app/templates/utils/slug";
import { SITE_URL } from "@/lib/base-url";
import { markdownResponse } from "@/lib/markdown-response";

export const revalidate = false;

export function GET() {
  const templates = getTemplates();
  const categories = collectUniqueCategories(templates);
  const lines = [
    "# xmcp Templates",
    "> Production-ready MCP server templates built with xmcp — authentication, transports, monetization, and integrations you can fork and deploy.",
  ];
  if (categories.length) {
    lines.push(
      "## Categories",
      categories
        .map(
          (label) =>
            `- [${label}](${SITE_URL}/templates/category/${slugifyCategory(label)}.md)`
        )
        .join("\n")
    );
  }
  lines.push("## All templates", templateListMarkdown(templates));
  return markdownResponse("/templates", lines.join("\n\n"));
}
