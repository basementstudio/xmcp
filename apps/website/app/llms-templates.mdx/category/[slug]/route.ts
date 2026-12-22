import { notFound } from "next/navigation";
import {
  collectUniqueCategories,
  resolveCategory,
} from "@/app/templates/utils/categories";
import { getCategoryCopy } from "@/app/templates/utils/category-copy";
import { getTemplates } from "@/app/templates/utils/content";
import { humanizeMetadataName } from "@/app/templates/utils/detail";
import { templateListMarkdown } from "@/app/templates/utils/markdown";
import { slugifyCategory } from "@/app/templates/utils/slug";
import { SITE_URL } from "@/lib/base-url";
import { markdownResponse } from "@/lib/markdown-response";

export const revalidate = false;

export function generateStaticParams() {
  return collectUniqueCategories(getTemplates()).map((label) => ({
    slug: slugifyCategory(label),
  }));
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/llms-templates.mdx/category/[slug]">
) {
  const { slug } = await params;
  const { match, filtered } = resolveCategory(getTemplates(), slug);
  if (!match) notFound();

  const copy = getCategoryCopy(slug, humanizeMetadataName(match));
  const text = [
    `# ${copy.title}`,
    copy.description,
    "## Prerequisites",
    copy.prerequisites,
    "## Templates",
    templateListMarkdown(filtered),
    "## Related guides",
    copy.links
      .map(({ label, href }) => `- [${label}](${SITE_URL}${href}.md)`)
      .join("\n"),
  ].join("\n\n");
  return markdownResponse(`/templates/category/${slug}`, text);
}
