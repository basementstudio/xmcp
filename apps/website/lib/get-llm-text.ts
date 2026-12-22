import type { blogSource, source } from "./source";
import type { InferPageType } from "fumadocs-core/source";

export async function getLLMText(page: InferPageType<typeof source>) {
  const title = page.data.displayTitle ?? page.data.title;
  return [
    `# ${title} (${page.url})`,
    page.data.description,
    await page.data.getText("processed"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function getBlogLLMText(page: InferPageType<typeof blogSource>) {
  return [
    `# ${page.data.title} (${page.url})`,
    page.data.date && `Published: ${page.data.date}`,
    page.data.description,
    await page.data.getText("processed"),
  ]
    .filter(Boolean)
    .join("\n\n");
}
