import type { Source, Surface } from "../types";

const cursorMcp = (anchor: string): Source => ({
  url: `https://docs.grok.com/build/agents-window/mcp#${anchor}`,
  title: "Grok Build: MCP",
  published: "2026-12-09",
  scope: "Cursor docs, now published as Grok Build",
});

const vscodeConfiguration = (anchor: string): Source => ({
  url: `https://code.visualstudio.com/docs/agents/reference/mcp-configuration#${anchor}`,
  title: "MCP configuration reference",
  published: "2026-12-15",
  scope: "VS Code 1.151 docs",
});

const vscodeExtensionGuide = (anchor: string): Source => ({
  url: `https://code.visualstudio.com/api/extension-guides/ai/mcp#${anchor}`,
  title: "MCP developer guide",
  published: "2026-12-15",
  scope: "VS Code 1.151 docs",
});

const vscodeCopilotSupport = vscodeExtensionGuide("mcp-support-in-copilot");

export const EDITOR_SURFACES: Surface[] = [
  {
    id: "cursor",
    name: "Cursor",
    summary:
      "Cursor's MCP docs now redirect to the Grok Build docs. Servers go in .cursor/mcp.json or ~/.cursor/mcp.json. The docs list features as supported without documenting limits, so treat these entries as claims to test.",
    setup: {
      url: "https://docs.grok.com/build/agents-window/mcp",
      title: "Grok Build: MCP",
    },
    scope: "Docs last modified 2026-12-09, changelog through 2026-12-07",
    reviewedOn: "2026-12-17",
    support: {
      stdio: {
        status: "supported",
        note: "Set command, args, env and envFile in mcp.json. envFile works only for STDIO servers.",
        sources: [cursorMcp("stdio-server-configuration")],
      },
      http: {
        status: "supported",
        note: "Use a url entry. Streamable HTTP and SSE are both listed.",
        sources: [cursorMcp("how-it-works")],
      },
      oauth: {
        status: "supported",
        note: "Authorization code flow with PKCE and dynamic client registration, or a static client ID and secret in an auth block.",
        sources: [cursorMcp("authentication")],
      },
      headers: {
        status: "supported",
        note: "A headers object with ${env:NAME} interpolation. envFile does not apply to remote servers.",
        sources: [cursorMcp("config-interpolation")],
      },
      resources: {
        status: "supported",
        note: "Listed as supported in the capability table.",
        sources: [cursorMcp("protocol-and-extension-support")],
      },
      prompts: {
        status: "supported",
        note: "Listed as supported. The docs do not describe how you run a prompt.",
        sources: [cursorMcp("protocol-and-extension-support")],
      },
      elicitation: {
        status: "supported",
        note: "Listed as supported. The docs do not say whether URL mode works.",
        sources: [cursorMcp("protocol-and-extension-support")],
      },
      mcpApps: {
        status: "supported",
        note: "Tools can return interactive UI. Display modes and sandbox limits are not documented, so keep a text result as a fallback.",
        sources: [cursorMcp("mcp-apps")],
      },
      protocolRevision: {
        status: "unknown",
        note: "No MCP revision is named in the docs or the changelog.",
      },
    },
  },
  {
    id: "vscode",
    name: "VS Code with GitHub Copilot",
    summary:
      "Copilot in VS Code runs on the Copilot harness by default since 1.143. The older local harness is deprecated and due to be removed in February 2027. Organization policies can block servers or turn MCP off.",
    setup: {
      url: "https://code.visualstudio.com/docs/agent-customization/mcp-servers",
      title: "Use MCP servers in VS Code",
    },
    scope:
      "Docs approved 2026-12-15 for VS Code 1.151, release notes 1.101 to 1.151",
    reviewedOn: "2026-12-17",
    support: {
      stdio: {
        status: "supported",
        note: "Configure servers in ~/.copilot/mcp-config.json or a workspace .mcp.json. .vscode/mcp.json uses the deprecated format.",
        sources: [vscodeConfiguration("_configuration-file")],
      },
      http: {
        status: "supported",
        note: "Use type http for Streamable HTTP. sse is still accepted for legacy servers.",
        sources: [vscodeConfiguration("_portable-configuration")],
      },
      oauth: {
        status: "supported",
        note: "The editor handles sign-in and stores credentials, with GitHub and Microsoft Entra built in, a configured client ID or client ID metadata documents.",
        sources: [vscodeExtensionGuide("authorization")],
      },
      headers: {
        status: "supported",
        note: "Header values accept ${NAME} environment references. ${input:...} prompts and envFile work only in the deprecated harness.",
        sources: [vscodeConfiguration("_environment-variable-references")],
      },
      resources: {
        status: "partial",
        note: "The Copilot harness reads resources only for MCP Apps. Browsing and attaching resources needs the deprecated harness.",
        sources: [vscodeCopilotSupport],
      },
      prompts: {
        status: "partial",
        note: "Prompts are not exposed in the Copilot harness. /mcp.<server>.<prompt> works only in the deprecated harness.",
        sources: [vscodeCopilotSupport],
      },
      elicitation: {
        status: "supported",
        note: "Form and URL modes during an active turn. Requests are canceled in Autopilot and declined when no turn is active.",
        sources: [vscodeExtensionGuide("elicitation")],
      },
      mcpApps: {
        status: "partial",
        note: "Experimental but on by default through chat.mcp.apps.enabled. Camera, microphone and geolocation are not supported. The 1.148 release notes add a fullscreen view.",
        sources: [
          vscodeExtensionGuide("mcp-apps"),
          {
            url: "https://code.visualstudio.com/updates/v1_148",
            title: "VS Code 1.148 release notes",
            published: "2026-11-25",
            scope: "VS Code 1.148",
          },
        ],
      },
      protocolRevision: {
        status: "supported",
        value: "2025-11-25",
        note: "Named for the editor's MCP client in 1.107. Current Copilot harness docs name no revision.",
        sources: [
          {
            url: "https://code.visualstudio.com/updates/v1_107#_support-for-the-latest-mcp-specification",
            title: "VS Code 1.107 release notes",
            published: "2025-12-10",
            scope: "VS Code 1.107",
          },
        ],
      },
    },
  },
];
