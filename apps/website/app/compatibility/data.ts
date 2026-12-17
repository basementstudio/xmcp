import type {
  Feature,
  InaccessibleClient,
  Support,
  VerifiedRun,
} from "./types";
import { REVIEW_INTERVAL_DAYS } from "./support";
import { SURFACES } from "./surfaces";

export { SURFACES };

export const PAGE = {
  path: "/compatibility",
  heading: "MCP client compatibility",
  description:
    "Which MCP features Claude Desktop, Claude Code, ChatGPT, Codex, Cursor and VS Code support: STDIO, Streamable HTTP, OAuth, resources, prompts, elicitation, MCP Apps and protocol revisions, with a source for every claim.",
} as const;

export const FEATURES: readonly Feature[] = [
  {
    id: "stdio",
    label: "STDIO",
    description:
      "The client launches a local server process and talks to it over stdin and stdout.",
  },
  {
    id: "http",
    label: "Streamable HTTP",
    description:
      "The client connects to a server URL. Legacy SSE support is noted where documented.",
  },
  {
    id: "oauth",
    label: "OAuth",
    description:
      "The client runs the MCP authorization flow against a remote server.",
  },
  {
    id: "headers",
    label: "Static headers",
    description:
      "You can configure an API key, bearer token or other header for a remote server yourself.",
  },
  {
    id: "resources",
    label: "Resources",
    description: "The client can list and read MCP resources.",
  },
  {
    id: "prompts",
    label: "Prompts",
    description:
      "The client offers MCP prompts to the user, for example as slash commands.",
  },
  {
    id: "elicitation",
    label: "Elicitation",
    description: "A server can ask the user for input while a tool runs.",
  },
  {
    id: "mcpApps",
    label: "MCP Apps",
    description:
      "The client renders interactive UI from ui:// resources, the io.modelcontextprotocol/ui extension.",
  },
  {
    id: "protocolRevision",
    label: "Protocol revision",
    description:
      "The newest MCP specification revision the client documents or was seen using.",
  },
];

export const STATUS_DEFINITIONS = [
  {
    label: "Supported",
    text: "An official source from the client's vendor says the feature works on this surface.",
  },
  {
    label: "Partial",
    text: "Officially supported with a material limit, such as a plan, a preview flag, an admin setting or only part of the feature.",
  },
  {
    label: "Not supported",
    text: "An official source says the feature does not work on this surface.",
  },
  {
    label: "Unknown",
    text: "No official source was found. Unknown never means unsupported.",
  },
  {
    label: "Verified",
    text: "We also ran the client against a local xmcp example on the date shown. Everything else is documented behavior we did not run.",
  },
] as const;

export const VERIFIED_RUNS: readonly VerifiedRun[] = [
  {
    id: "claude-code-2-1-348",
    surface: "claude-code",
    client: "Claude Code 2.1.348",
    ranOn: "2026-12-17",
    checks: [
      "Connected to the xmcp http-transport example over Streamable HTTP and to the stdio-transport example over STDIO, both reported as connected.",
      "Called the greet tool on both servers and got the expected text back.",
      "Listed resources on both servers and read config://app over STDIO.",
      "Ran the team-greeting prompt as the /mcp__xmcp-stdio__team-greeting slash command with two arguments.",
    ],
    observed:
      "Over both Streamable HTTP and STDIO, Claude Code opened with server/discover at protocol revision 2026-07-28 and advertised elicitation in form and URL modes. Elicitation itself was not exercised, because the run was non-interactive.",
  },
  {
    id: "codex-cli-0-177-4",
    surface: "codex",
    client: "Codex CLI 0.177.4",
    ranOn: "2026-12-17",
    checks: [
      "Connected to the xmcp http-transport example over Streamable HTTP and to the stdio-transport example over STDIO with codex exec.",
      "Called the greet tool on both servers and got the expected text back.",
      "Listed resources and read config://app over STDIO.",
    ],
    observed:
      "Over STDIO, Codex opened with server/discover at protocol revision 2026-07-28. Over Streamable HTTP, it sent initialize with protocol revision 2025-06-18. Both advertised elicitation in form and URL modes. Elicitation itself was not exercised, because codex exec rejects interactive requests.",
  },
];

export function verifiedRunOf(support: Support) {
  return support.status === "unknown" || !support.verifiedBy
    ? undefined
    : VERIFIED_RUNS.find((run) => run.id === support.verifiedBy);
}

export const INACCESSIBLE_CLIENTS: readonly InaccessibleClient[] = [
  {
    surface: "claude-desktop-local",
    reason:
      "Installed, but driving its UI was out of scope for this review. Entries are documented behavior only.",
  },
  {
    surface: "claude-connectors",
    reason:
      "Remote connectors need a public HTTPS URL, and we did not deploy one for this review. Entries are documented behavior only.",
  },
  {
    surface: "chatgpt",
    reason:
      "Custom MCP servers need a public HTTPS URL and an eligible plan, and we did not deploy one for this review. Entries are documented behavior only.",
  },
  {
    surface: "cursor",
    reason:
      "Not installed on the review machine. Entries are documented behavior only.",
  },
  {
    surface: "vscode",
    reason:
      "Not installed on the review machine. Entries are documented behavior only.",
  },
];

export const MAINTENANCE_STEPS = [
  "The page and its Markdown version at /compatibility.md render from the same typed data in apps/website/app/compatibility. Edit that data, never the output.",
  "Cite the vendor's own documentation, help center, release notes or GitHub repository. A cell without an official source stays Unknown.",
  "Record the page title, its publication date or undated, and the client version or scope for every source.",
  "Mark a cell as verified only after running that client version against a local xmcp example, and add the run to Verified runs.",
  `When you review a client, update its reviewed date even if nothing changed. Reviews fall due ${REVIEW_INTERVAL_DAYS} days later and the page flags overdue clients.`,
  "Run the website lint and build, then compare /compatibility with /compatibility.md before merging.",
] as const;

export const RELATED_LINKS = [
  {
    href: "/docs/getting-started/connecting",
    title: "Connect a client to your xmcp server",
  },
  { href: "/blog/what-are-mcp-clients", title: "MCP clients explained" },
  { href: "/docs/configuration/transports", title: "Configure transports" },
  { href: "/docs/core-concepts/mcp-apps", title: "Build MCP Apps with xmcp" },
  { href: "/compare", title: "Compare MCP server frameworks" },
] as const;
