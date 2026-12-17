import { track } from "@vercel/analytics";

export type GitHubPlacement =
  "desktop_nav" | "mobile_nav" | "footer" | "quickstart" | "template_source";

export type Tool = "openapi" | "playground" | "diagnostics" | "starter";
export type ToolAction = "generate" | "copy" | "download" | "run" | "validate";

export function trackGitHubClick(placement: GitHubPlacement, slug?: string) {
  track("github_click", slug ? { placement, slug } : { placement });
}

export function trackToolAction(tool: Tool, action: ToolAction) {
  track("tool_action", { tool, action });
}
