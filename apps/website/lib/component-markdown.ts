import type { rehypeCode } from "fumadocs-core/mdx-plugins";
import type { remark } from "remark";
import { CONNECTION_OPTIONS } from "./mcp-clients";
import { MONETIZATION_PLUGINS, OAUTH_PLUGINS } from "./integration-links";

type Element = Extract<
  ReturnType<typeof remark.parse>["children"][number],
  { type: "mdxJsxFlowElement" | "mdxJsxTextElement" }
>;

function attribute(node: Element, name: string) {
  for (const attr of node.attributes) {
    if (attr.type === "mdxJsxAttribute" && attr.name === name)
      return attr.value;
  }
}

function code(text: string, language = "") {
  return ["```" + language, text.trimEnd(), "```"].join("\n");
}

// Read literal tab data from the MDX parser. Never evaluate author expressions.
function commands(node: Element) {
  const tabs = attribute(node, "tabs");
  const statement = typeof tabs === "object" && tabs?.data?.estree?.body[0];
  if (
    !statement ||
    statement.type !== "ExpressionStatement" ||
    statement.expression.type !== "ArrayExpression"
  ) {
    throw new Error("TerminalTabs needs a literal array for Markdown export");
  }
  return statement.expression.elements
    .map((tab) => {
      const fields = new Map<string, string>();
      if (tab?.type === "ObjectExpression") {
        for (const prop of tab.properties) {
          if (
            prop.type === "Property" &&
            prop.key.type === "Identifier" &&
            prop.value.type === "Literal" &&
            typeof prop.value.value === "string"
          )
            fields.set(prop.key.name, prop.value.value);
        }
      }
      const label = fields.get("label");
      const content = fields.get("content");
      if (!label || !content)
        throw new Error("Expected a tab label and command");
      return `**${label}**\n\n${code(content, "bash")}`;
    })
    .join("\n\n");
}

// Fumadocs uses these handlers only for getText("processed"). The HTML tree
// and fenced examples containing JSX are left intact.
export function componentMarkdown(this: ThisParameterType<typeof rehypeCode>) {
  const extensions = this.data("toMarkdownExtensions") ?? [];
  const handlers = extensions
    .flatMap((e) => e.extensions ?? [e])
    .map((e) => e.handlers);
  const original = handlers.find((h) => h?.mdxJsxFlowElement);
  if (!original) return;
  const render: NonNullable<typeof original.mdxJsxFlowElement> = (
    node: Element,
    parent,
    state,
    info
  ) => {
    const prop = (name: string) => attribute(node, name);
    switch (node.name) {
      case "TerminalTabs":
        return commands(node);
      case "TerminalPrompt": {
        const child = node.children[0];
        if (
          child?.type === "mdxFlowExpression" ||
          child?.type === "mdxTextExpression"
        ) {
          const statement = child.data?.estree?.body[0];
          if (
            statement?.type === "ExpressionStatement" &&
            statement.expression.type === "Literal" &&
            typeof statement.expression.value === "string"
          )
            return code(statement.expression.value);
        }
        break;
      }
      case "Callout": {
        const title =
          prop("title") ?? (prop("variant") === "warning" ? "Warning" : "");
        // Fumadocs can lift an inline callout to a flow node with inline children.
        const inline =
          node.children.some(
            (child) => child.type === "text" || child.type === "inlineCode"
          ) || node.type === "mdxJsxTextElement";
        const text = inline
          ? state.containerPhrasing(node, info)
          : state.containerFlow(node, info);
        return (title ? `**${title}**\n${text}` : text)
          .split("\n")
          .map((line) => `> ${line}`.trimEnd())
          .join("\n");
      }
      case "ConceptBoxes":
        return node.children
          .map((child) => state.handle(child, node, state, info))
          .join("\n");
      case "ConceptBox":
        return `- [${prop("title")}](${prop("href")}) — ${prop("description")}`;
      case "Video":
        return `[Video](${prop("src")})`;
      case "McpConnect": {
        const name = String(prop("serverName") ?? "xmcp-docs");
        const url = String(prop("serverUrl"));
        return CONNECTION_OPTIONS.map(({ label, getSnippet, getLink }) =>
          getSnippet
            ? `**${label}**\n\n${code(getSnippet(name, url))}`
            : `[${label}](${getLink?.(name, url)})`
        ).join("\n\n");
      }
      case "OAuthPlugins":
        return OAUTH_PLUGINS.map(
          ({ label, href }) => `- [${label}](${href})`
        ).join("\n");
      case "MonetizationPlugins":
        return MONETIZATION_PLUGINS.map(
          ({ label, href, paymentModel }) =>
            `- [${label}](${href}) — ${paymentModel}`
        ).join("\n");
    }
    return original[node.type]!(node, parent, state, info);
  };
  extensions.push({
    handlers: { mdxJsxFlowElement: render, mdxJsxTextElement: render },
  });
}
