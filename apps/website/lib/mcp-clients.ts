type ClientIconKey = "cursor" | "claude" | "windsurf" | "gemini" | "codex";

export interface McpConnectProps {
  serverName?: string;
  serverUrl: string;
}

export interface ConnectionOption {
  label: string;
  icon: ClientIconKey;
  type: "copy" | "link";
  getSnippet?: (identifier: string, url: string) => string;
  getLink?: (identifier: string, url: string) => string;
}

export const CONNECTION_OPTIONS: ConnectionOption[] = [
  {
    label: "Cursor",
    icon: "cursor",
    type: "link",
    getLink: (id, url) => {
      const config = btoa(JSON.stringify({ url }));
      return `cursor://anysphere.cursor-deeplink/mcp/install?name=${id}&config=${config}`;
    },
  },
  {
    label: "Claude Code",
    icon: "claude",
    type: "copy",
    getSnippet: (id, url) => `claude mcp add --transport http "${id}" "${url}"`,
  },
  {
    label: "Claude Desktop",
    icon: "claude",
    type: "copy",
    getSnippet: (id, url) => `{
  "${id}": {
    "command": "npx",
    "args": ["-y", "mcp-remote", "${url}"]
  }
}`,
  },
  {
    label: "Windsurf",
    icon: "windsurf",
    type: "copy",
    getSnippet: (id, url) => `"${id}": {
  "command": "npx",
  "args": ["mcp-remote", "${url}"]
}`,
  },
  {
    label: "Gemini CLI",
    icon: "gemini",
    type: "copy",
    getSnippet: (id, url) => `gemini mcp add --transport http "${id}" "${url}"`,
  },
  {
    label: "Codex",
    icon: "codex",
    type: "copy",
    getSnippet: (id, url) => `[mcp_servers.${id}]
command = "npx"
args = ["-y", "mcp-remote", "${url}"]`,
  },
];
