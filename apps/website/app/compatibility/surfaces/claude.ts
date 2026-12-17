import type { Source, Surface } from "../types";

const localServersHelp: Source = {
  url: "https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop",
  title: "Getting started with local MCP servers on Claude Desktop",
  published: "undated",
  scope: "Claude help center",
};

const mcpbDocs: Source = {
  url: "https://claude.com/docs/connectors/building/mcpb",
  title: "Desktop extensions (MCPB)",
  published: "undated",
  scope: "Claude connector docs",
};

const mcpAppsGettingStarted: Source = {
  url: "https://claude.com/docs/connectors/building/mcp-apps/getting-started#try-an-example-mcp-app-in-claude-desktop",
  title: "MCP Apps: getting started",
  published: "undated",
  scope: "Claude connector docs",
};

const customConnectorsHelp: Source = {
  url: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
  title: "Get started with custom connectors using remote MCP",
  published: "undated",
  scope: "Claude help center",
};

const buildingConnectors = (anchor: string): Source => ({
  url: `https://claude.com/docs/connectors/building#${anchor}`,
  title: "Building connectors",
  published: "undated",
  scope: "Claude connector docs",
});

const unlistedConnectorHeaders: Source = {
  url: "https://claude.com/docs/connectors/custom/add-unlisted#authenticate-with-request-headers",
  title: "Add an unlisted connector: request headers",
  published: "undated",
  scope: "Claude connector docs",
};

const connectorElicitation: Source = {
  url: "https://claude.com/docs/connectors/building/elicitation#specification-version-to-target",
  title: "Elicitation: specification version to target",
  published: "undated",
  scope: "Claude connector docs",
};

const interactiveConnectorsHelp: Source = {
  url: "https://support.claude.com/en/articles/13454812-use-interactive-connectors-in-claude",
  title: "Use interactive connectors in Claude",
  published: "undated",
  scope: "Claude help center",
};

const claudeCodeMcp = (anchor: string, scope = "Claude Code docs"): Source => ({
  url: `https://code.claude.com/docs/en/mcp#${anchor}`,
  title: "Connect Claude Code to tools via MCP",
  published: "undated",
  scope,
});

export const CLAUDE_SURFACES: Surface[] = [
  {
    id: "claude-desktop-local",
    name: "Claude Desktop, local servers",
    summary:
      "Servers you add to claude_desktop_config.json or install as a desktop extension (.mcpb). They run on your machine. Remote servers go through connectors instead.",
    setup: {
      url: localServersHelp.url,
      title: localServersHelp.title,
    },
    scope: "Claude help center and connector docs, undated",
    reviewedOn: "2026-12-17",
    support: {
      stdio: {
        status: "supported",
        note: "Local servers run over STDIO from the config file or a one-click desktop extension. They are not available in claude.ai, and organizations can turn extensions off.",
        sources: [mcpbDocs, localServersHelp],
      },
      http: {
        status: "unknown",
        note: "No official page documents url entries in claude_desktop_config.json. The official route for remote servers is connectors.",
      },
      oauth: {
        status: "unknown",
        note: "Anthropic documents OAuth for remote connectors only.",
      },
      headers: {
        status: "unknown",
        note: "Local servers take credentials as environment variables or extension settings. No page covers HTTP headers for local entries.",
      },
      resources: {
        status: "unknown",
        note: "No Claude Desktop page describes resources from local servers in chat.",
      },
      prompts: {
        status: "unknown",
        note: "No Claude Desktop page describes prompts from local servers in chat.",
      },
      elicitation: {
        status: "unknown",
        note: "Anthropic's elicitation docs cover remote connectors and Code sessions, not local servers in chat.",
      },
      mcpApps: {
        status: "partial",
        note: "Apps from local servers render inline. App tools, entry points and embedded websites need a remote server.",
        sources: [mcpAppsGettingStarted],
      },
      protocolRevision: {
        status: "unknown",
        note: "No official page names the revision Claude Desktop chat uses with local servers.",
      },
    },
  },
  {
    id: "claude-connectors",
    name: "Claude connectors",
    summary:
      "Remote servers added as custom connectors in claude.ai, Claude Desktop and the mobile apps. Anthropic's cloud connects to your server, so it needs a public HTTPS URL.",
    setup: {
      url: customConnectorsHelp.url,
      title: customConnectorsHelp.title,
    },
    scope: "Claude help center and connector docs, undated",
    reviewedOn: "2026-12-17",
    support: {
      stdio: {
        status: "unsupported",
        note: "Connectors connect from Anthropic's cloud, not your device. Use Claude Desktop local servers for STDIO.",
        sources: [customConnectorsHelp],
      },
      http: {
        status: "supported",
        note: "Streamable HTTP is recommended. Legacy HTTP+SSE still works but is being deprecated. The server must be publicly reachable, and Free plans get one custom connector.",
        sources: [buildingConnectors("choose-where-the-server-runs")],
      },
      oauth: {
        status: "supported",
        note: "Follows the 2025-03-26, 2025-06-18 and 2025-11-25 authorization specs with client ID metadata documents, dynamic client registration or your own client. client_credentials is not supported. On Team and Enterprise, only owners add connectors.",
        sources: [buildingConnectors("choose-how-users-authenticate")],
      },
      headers: {
        status: "supported",
        note: "Up to four request headers on any plan. Custom header names need Anthropic's approval, Team and Enterprise share one credential per organization, and you can't combine an Authorization header with OAuth.",
        sources: [unlistedConnectorHeaders],
      },
      resources: {
        status: "supported",
        note: "Text and binary resources are supported. Resource subscriptions are not.",
        sources: [buildingConnectors("decide-what-the-server-exposes")],
      },
      prompts: {
        status: "supported",
        note: "Listed as something a connector can expose. Anthropic does not describe the chat UI for them.",
        sources: [buildingConnectors("decide-what-the-server-exposes")],
      },
      elicitation: {
        status: "partial",
        note: "Form and URL elicitation appear only on revision 2026-07-28 when the call declares elicitation. Don't rely on it on 2025-11-25 or older.",
        sources: [connectorElicitation],
      },
      mcpApps: {
        status: "supported",
        note: "Inline apps work for all users on web, desktop and mobile. Side panels and full-site views are still rolling out, and Team and Enterprise owners can turn UI rendering off.",
        sources: [interactiveConnectorsHelp],
      },
      protocolRevision: {
        status: "supported",
        value: "2026-07-28",
        note: "Claude probes with server/discover and falls back to initialize, so keep serving older revisions from the same endpoint.",
        sources: [connectorElicitation],
      },
    },
  },
  {
    id: "claude-code",
    name: "Claude Code",
    summary:
      "Anthropic's terminal coding agent. It keeps its own server list, added with claude mcp add, and does not read the Claude Desktop config file.",
    setup: {
      url: "https://code.claude.com/docs/en/mcp",
      title: "Connect Claude Code to tools via MCP",
    },
    scope: "Claude Code docs, undated, and changelog through 2.1.352",
    reviewedOn: "2026-12-17",
    support: {
      stdio: {
        status: "supported",
        note: "Add with claude mcp add <name> -- <command>. Import Claude Desktop servers with claude mcp add-from-claude-desktop.",
        sources: [claudeCodeMcp("option-3-add-a-local-stdio-server")],
        verifiedBy: "claude-code-2-1-348",
      },
      http: {
        status: "supported",
        note: "Use --transport http. SSE is deprecated but still supported.",
        sources: [claudeCodeMcp("option-1-add-a-remote-http-server")],
        verifiedBy: "claude-code-2-1-348",
      },
      oauth: {
        status: "supported",
        note: "Sign in from /mcp or claude mcp login. Headless runs with claude -p can't complete the OAuth flow.",
        sources: [claudeCodeMcp("authenticate-with-remote-mcp-servers")],
      },
      headers: {
        status: "supported",
        note: "Static headers with --header or a headers field, and headersHelper for headers generated at connection time.",
        sources: [
          claudeCodeMcp("use-dynamic-headers-for-custom-authentication"),
        ],
      },
      resources: {
        status: "supported",
        note: "Mention resources with @server:protocol://path, and Claude can list and read them. With claude -p, a mention stays plain text.",
        sources: [claudeCodeMcp("use-mcp-resources")],
        verifiedBy: "claude-code-2-1-348",
      },
      prompts: {
        status: "supported",
        note: "Prompts become slash commands such as /mcp__server__prompt, with space-separated arguments.",
        sources: [claudeCodeMcp("use-mcp-prompts-as-commands")],
        verifiedBy: "claude-code-2-1-348",
      },
      elicitation: {
        status: "supported",
        note: "Form and URL modes in interactive sessions, from 2.1.76. Nobody can answer in claude -p.",
        sources: [
          {
            ...claudeCodeMcp(
              "respond-to-mcp-elicitation-requests",
              "Claude Code 2.1.76"
            ),
            published: "2026-03-14",
          },
        ],
      },
      mcpApps: {
        status: "unknown",
        note: "The docs say ui:// resources are hidden from resource lists, but not whether the terminal renders apps.",
      },
      protocolRevision: {
        status: "supported",
        value: "2026-07-28",
        note: "On the v2 client runtime, the default since 2.1.274. Servers on 2025-11-25 and older still connect through the older handshake.",
        sources: [
          {
            ...claudeCodeMcp("mcp-client-runtimes", "Claude Code 2.1.232"),
            published: "2026-08-13",
          },
        ],
        verifiedBy: "claude-code-2-1-348",
      },
    },
  },
];
