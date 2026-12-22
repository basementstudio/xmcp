import { SITE_URL } from "@/lib/base-url";
import type { TemplateItem } from "./content";

export function templateListMarkdown(templates: TemplateItem[]) {
  return templates
    .map((template) => {
      const parts = [
        `- [${template.name}](${SITE_URL}/templates/${template.slug}.md)`,
      ];
      if (template.category) parts.push(`(${template.category})`);
      if (template.description) parts.push(`— ${template.description}`);
      parts.push(`— [source](${template.repositoryUrl})`);
      return parts.join(" ");
    })
    .join("\n");
}
