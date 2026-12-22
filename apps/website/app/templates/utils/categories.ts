import type { TemplateItem } from "./content";
import { isTypeLabel } from "./detail";
import { slugifyCategory } from "./slug";

export function collectUniqueCategories(templates: TemplateItem[]): string[] {
  const seen = new Map<string, string>();
  for (const template of templates) {
    const label = template.primaryFilterTag ?? template.category;
    if (!label) continue;
    const trimmed = label.trim();
    if (trimmed.length === 0 || isTypeLabel(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

export function resolveCategory(templates: TemplateItem[], slug: string) {
  const categories = collectUniqueCategories(templates);
  const match = categories.find(
    (category) => slugifyCategory(category) === slug
  );
  const filtered = templates.filter((template) => {
    const label = template.primaryFilterTag ?? template.category;
    return label ? slugifyCategory(label) === slug : false;
  });
  return { categories, match, filtered };
}
