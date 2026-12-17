import { source } from "../../lib/source";
import { getAllBlogPosts } from "../../utils/blog";
import { getTemplates } from "../templates/utils/content";
import { FAQ_ITEMS } from "../../content/faq";
import { listLLMSections } from "../../lib/llm-sections";
import { estimateTokens } from "../../lib/estimate-tokens";
import { listSkills } from "../../lib/agent-skills";

export const revalidate = false;

type TreeNode = {
  type?: string;
  name?: unknown;
  url?: string;
  index?: TreeNode;
  children?: TreeNode[];
};

type DocSection = { title?: string; entries: string[] };

// Group docs links under the curated section titles and order from the
// meta.json files (via the page tree) instead of raw directory slugs.
function collectDocSections(): DocSection[] {
  const pagesByUrl = new Map(source.getPages().map((page) => [page.url, page]));
  const sections: DocSection[] = [{ entries: [] }];

  const entryFor = (url: string | undefined): string | null => {
    const page = url ? pagesByUrl.get(url) : undefined;
    if (!page) return null;
    const link = `- [${page.data.title}](${page.url})`;
    return page.data.description ? `${link}: ${page.data.description}` : link;
  };

  const visit = (node: TreeNode) => {
    if (node.type === "separator" || node.type === "folder") {
      sections.push({
        title: typeof node.name === "string" ? node.name : undefined,
        entries: [],
      });
      const indexEntry = entryFor(node.index?.url);
      if (indexEntry) sections[sections.length - 1].entries.push(indexEntry);
      node.children?.forEach(visit);
      return;
    }
    const entry = entryFor(node.url);
    if (entry) sections[sections.length - 1].entries.push(entry);
  };

  (source.pageTree.children as TreeNode[]).forEach(visit);
  return sections.filter((section) => section.entries.length > 0);
}

export async function GET() {
  const scanned: string[] = [];
  scanned.push("# xmcp");
  scanned.push(
    "> xmcp is a framework for building and shipping MCP servers with TypeScript. " +
      "Designed with DX in mind, it simplifies setup and removes friction in just one command — " +
      "making it easy to build & deploy AI tools on top of the Model Context Protocol ecosystem."
  );
  scanned.push("## MCP server and Agent Skills");
  scanned.push(
    [
      "- [xmcp docs MCP server](/mcp): Streamable HTTP MCP server with tools to search the docs and read the Agent Skills. Setup: [xmcp MCP server](/docs/guides/xmcp-mcp-server)",
      "- [Agent Skills index](/.well-known/agent-skills/index.json): every xmcp Agent Skill with its URL and digest",
      ...listSkills().map(
        (skill) =>
          `- [${skill.name}](/.well-known/agent-skills/${skill.dir}/SKILL.md): ${skill.description}`
      ),
    ].join("\n")
  );

  scanned.push("## Docs");

  for (const section of collectDocSections()) {
    if (section.title) {
      scanned.push(`### ${section.title}`);
    }
    scanned.push(section.entries.join("\n"));
  }

  // Include published guides even when they are outside the curated blog feed.
  scanned.push("## Blog");
  scanned.push(
    getAllBlogPosts()
      .map((post) => {
        const description = post.description ?? post.summary;
        const link = `- [${post.title}](/blog/${post.slug})`;
        return description ? `${link}: ${description}` : link;
      })
      .join("\n")
  );

  const templates = getTemplates();
  if (templates.length > 0) {
    scanned.push("## Templates");
    scanned.push(
      templates
        .map(
          (template) =>
            `- [${template.name}](/templates/${template.slug}): ${template.description}`
        )
        .join("\n")
    );
  }

  // Questions are the phrasing agents actually match on, so each one is listed
  // with its anchor instead of a single link to the page.
  scanned.push("## FAQ");
  scanned.push(
    FAQ_ITEMS.map((faq) => `- [${faq.question}](/faq#${faq.slug})`).join("\n")
  );

  scanned.push("## Pages");
  scanned.push(
    [
      "- [MCP guides](/guides): tutorials, comparisons, and troubleshooting",
      "- [Compare MCP server frameworks](/compare): TypeScript frameworks, FastMCP migration, and Python vs TypeScript",
      "- [Integrations](/integrations): service connections, authentication, and payments",
      "- [Changelog](/changelog): stable xmcp releases and release notes",
      "- [Showcase](/showcase): community MCP servers built with xmcp",
      "- [Telemetry](/telemetry): what anonymous telemetry xmcp collects and how to opt out",
    ].join("\n")
  );

  const sections = await listLLMSections();
  const sectionFiles = sections.map(
    (section) =>
      `- [${section.name}.txt](${section.path}): every ${section.name} page in one file, about ${estimateTokens(section.text).toLocaleString("en-US")} tokens`
  );

  scanned.push("## Optional");
  scanned.push(
    [
      "- [llms-full.txt](/llms-full.txt): complete documentation and blog content in one file",
      ...sectionFiles,
      "- [index.md](/index.md): site overview in markdown",
      "- [changelog.md](/changelog.md): stable xmcp release notes in markdown",
      "- [blog.md](/blog.md): blog index in markdown",
      "- [templates.md](/templates.md): templates index in markdown",
      "- [faq.md](/faq.md): frequently asked questions with full answers in markdown",
    ].join("\n")
  );

  return new Response(scanned.join("\n\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
