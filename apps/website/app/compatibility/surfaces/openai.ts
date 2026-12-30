import type { Source, Surface } from "../types";

const customMcpGuide: Source = {
  url: "https://developers.openai.com/api/docs/guides/custom-mcp-server#how-to-use",
  title: "Add a custom MCP server",
  published: "undated",
  scope: "OpenAI developer docs",
};

const developerModeHelp: Source = {
  url: "https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt",
  title: "Developer mode and MCP apps in ChatGPT",
  published: "2026-12-17",
  scope: "OpenAI help center",
};

const pluginsAuth: Source = {
  url: "https://developers.openai.com/plugins/build/auth#client-identification",
  title: "Plugins: authentication",
  published: "undated",
  scope: "OpenAI developer docs",
};

const chatgptUi = (anchor: string): Source => ({
  url: `https://developers.openai.com/plugins/build/chatgpt-ui#${anchor}`,
  title: "Build ChatGPT UI",
  published: "undated",
  scope: "OpenAI developer docs",
});

const extendedForms: Source = {
  url: "https://developers.openai.com/plugins/build/extensions#extended-forms",
  title: "ChatGPT extensions: extended forms",
  published: "undated",
  scope: "OpenAI developer docs",
};

const mcpEvents: Source = {
  url: "https://developers.openai.com/plugins/build/mcp-events#before-you-start",
  title: "MCP Events",
  published: "undated",
  scope: "OpenAI developer docs",
};

const codexMcp = (anchor: string): Source => ({
  url: `https://learn.chatgpt.com/docs/extend/mcp?surface=cli#${anchor}`,
  title: "Codex: Model Context Protocol",
  published: "undated",
  scope: "Codex docs",
});

const codexConfigReference: Source = {
  url: "https://learn.chatgpt.com/docs/config-file/config-reference",
  title: "Codex configuration reference",
  published: "undated",
  scope: "Codex docs",
};

const codexCommit = "4cfd1fbb1c9c9caf7496ff810ce1f95a7fdd1f51";

const codexResourceTools: Source = {
  url: `https://github.com/openai/codex/blob/${codexCommit}/codex-rs/core/src/tools/handlers/mcp_resource_spec.rs#L63`,
  title: "openai/codex: MCP resource tools",
  published: "2026-12-17",
  scope: "openai/codex main after rust-v0.178.0",
};

const codexProtocolMode: Source = {
  url: `https://github.com/openai/codex/blob/${codexCommit}/codex-rs/rmcp-client/src/protocol_mode.rs#L32-L33`,
  title: "openai/codex: MCP protocol modes",
  published: "2026-12-17",
  scope: "openai/codex main after rust-v0.178.0",
};

export const OPENAI_SURFACES: Surface[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    summary:
      "Custom MCP servers added as plugins on ChatGPT web. OpenAI connects from its own infrastructure, so the server needs a public HTTPS URL or Secure MCP Tunnel. Full MCP support is limited to Business and Enterprise/Edu, on web only.",
    setup: {
      url: "https://developers.openai.com/api/docs/guides/custom-mcp-server",
      title: "Add a custom MCP server",
    },
    scope: "OpenAI developer docs, undated, and help center updated 2026-12-17",
    reviewedOn: "2026-12-17",
    support: {
      stdio: {
        status: "partial",
        note: "Not directly. A local STDIO server can be reached only through Secure MCP Tunnel.",
        sources: [developerModeHelp],
      },
      http: {
        status: "supported",
        note: "Streamable HTTP and SSE. Publishing a plugin requires a public Streamable HTTP endpoint.",
        sources: [customMcpGuide],
      },
      oauth: {
        status: "supported",
        note: "OAuth 2.1 with client ID metadata documents preferred, dynamic client registration or a predefined client. Tools can mix OAuth and no authentication.",
        sources: [customMcpGuide],
      },
      headers: {
        status: "unsupported",
        note: "ChatGPT cannot present custom API keys or static headers. Use OAuth or no authentication.",
        sources: [pluginsAuth],
      },
      resources: {
        status: "partial",
        note: "The only documented use is reading ui:// resources for MCP Apps. Nothing documents the model listing or reading other resources.",
        sources: [chatgptUi("embed-the-component-in-the-server-response")],
      },
      prompts: {
        status: "unknown",
        note: "No OpenAI page says ChatGPT lists or uses MCP prompts.",
      },
      elicitation: {
        status: "supported",
        note: "Form elicitation, plus ChatGPT's extended forms. URL mode is not documented for ChatGPT.",
        sources: [extendedForms],
      },
      mcpApps: {
        status: "supported",
        note: "ChatGPT implements the open MCP Apps standard. The older Apps SDK fields remain as optional aliases.",
        sources: [chatgptUi("start-with-mcp-apps")],
      },
      protocolRevision: {
        status: "supported",
        value: "2026-07-28",
        note: "Named on the MCP Events page, which also accepts the older initialize handshake over Streamable HTTP.",
        sources: [mcpEvents],
      },
    },
  },
  {
    id: "codex",
    name: "Codex",
    summary:
      "OpenAI's coding agent. The Codex CLI, the IDE extension and the ChatGPT desktop app share one MCP configuration in ~/.codex/config.toml, which is how the desktop app runs local servers.",
    setup: {
      url: "https://learn.chatgpt.com/docs/extend/mcp?surface=cli",
      title: "Codex: Model Context Protocol",
    },
    scope: "Codex docs, undated, and openai/codex main after rust-v0.178.0",
    reviewedOn: "2026-12-17",
    support: {
      stdio: {
        status: "supported",
        note: "Add with codex mcp add <name> -- <command> or a command entry in config.toml.",
        sources: [codexMcp("supported-mcp-features")],
        verifiedBy: "codex-cli-0-177-4",
      },
      http: {
        status: "supported",
        note: "Use a url entry in config.toml. The docs do not mention legacy SSE.",
        sources: [codexMcp("supported-mcp-features")],
        verifiedBy: "codex-cli-0-177-4",
      },
      oauth: {
        status: "supported",
        note: "Run codex mcp login <server>, with --no-browser for headless machines. Client ID metadata documents, dynamic client registration and pre-registered clients are supported.",
        sources: [codexMcp("supported-mcp-features")],
      },
      headers: {
        status: "supported",
        note: "bearer_token_env_var, static http_headers, env_http_headers and an http_headers_helper command.",
        sources: [codexMcp("streamable-http-servers")],
      },
      resources: {
        status: "supported",
        note: "The model gets tools to list and read resources. This is in the source code, not the user docs.",
        sources: [codexResourceTools],
        verifiedBy: "codex-cli-0-177-4",
      },
      prompts: {
        status: "unknown",
        note: "No Codex doc or source covers MCP prompts. Codex did not request prompts/list in our run.",
      },
      elicitation: {
        status: "supported",
        note: "Elicitation requests reach the user unless an approval policy sets mcp_elicitations to false. codex exec rejects them because nobody can answer.",
        sources: [codexConfigReference],
      },
      mcpApps: {
        status: "unknown",
        note: "No Codex doc says the CLI or IDE extension renders MCP Apps.",
      },
      protocolRevision: {
        status: "partial",
        value: "2025-06-18 over HTTP, 2026-07-28 over STDIO",
        note: "2025-06-18 over Streamable HTTP by default, and 2026-07-28 for local STDIO servers. 2026-07-28 over HTTP sits behind the mcp_2026_07_28 feature flag, which is off by default.",
        sources: [codexProtocolMode],
        verifiedBy: "codex-cli-0-177-4",
      },
    },
  },
];
