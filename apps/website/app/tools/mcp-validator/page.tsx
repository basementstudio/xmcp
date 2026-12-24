import type { Metadata } from "next";
import Link from "next/link";
import { ValidatorPanel } from "@/components/tools/validator/validator-panel";
import { SITE_URL } from "@/lib/base-url";

const title = "MCP Server Validator: Check Cards, Tools and Responses | xmcp";
const description =
  "Paste an MCP server card, tool list, CLI output or JSON-RPC response and get fixes for schema, protocol and transport problems. Runs in your browser.";
const canonical = `${SITE_URL}/tools/mcp-validator`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical, type: "website" },
  twitter: { title, description, card: "summary_large_image" },
};

const commands = `npx @xmcp-dev/cli inspect https://mcp.example.com/mcp --json
npx @xmcp-dev/cli list https://mcp.example.com/mcp --json
npx @xmcp-dev/cli list --json --stdio node ./dist/stdio.js
curl -s https://mcp.example.com/mcp/server-card`;

const curl = `curl -i https://mcp.example.com/mcp \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

export default function McpValidatorPage() {
  return (
    <main id="main-content" className="site-page-grid">
      <div className="site-listing">
        <div className="listing-intro">
          <p className="eyebrow">Developer tools / Diagnostics</p>
          <h1 className="display">MCP Server Validator</h1>
          <p className="listing-description">
            Paste what an MCP server returned: a server card, CLI output, a tool
            list, JSON-RPC messages or a curl -i response. Each finding points
            to the field that caused it and links a fix. Checks run in your
            browser and never contact your server.
          </p>
        </div>
        <ValidatorPanel />
        <section className="grid grid-cols-1 gap-3 border-t border-[var(--site-rule)] pt-5">
          <h2 className="heading-2">Get output to paste</h2>
          <p>
            Run the xmcp CLI from a machine that is allowed to reach the server.
            It negotiates the protocol, follows pagination and never calls
            tools. Only inspect servers you are authorized to use.
          </p>
          <pre className="overflow-auto rounded-lg bg-[var(--site-well)] p-4 text-xs leading-5">
            <code>{commands}</code>
          </pre>
          <p>
            For transport problems, paste the raw HTTP exchange. Add an{" "}
            <code>Authorization</code> header only in your terminal, never in
            the text you paste.
          </p>
          <pre className="overflow-auto rounded-lg bg-[var(--site-well)] p-4 text-xs leading-5">
            <code>{curl}</code>
          </pre>
          <p>
            See{" "}
            <Link
              prefetch={false}
              className="underline"
              href="/docs/core-concepts/external-clients#inspecting-servers-from-the-cli"
            >
              Inspecting servers from the CLI
            </Link>{" "}
            for named clients, headers and STDIO servers.
          </p>
        </section>
        <section className="grid grid-cols-1 gap-3">
          <h2 className="heading-2">What gets checked</h2>
          <ul className="grid list-disc gap-1 pl-5">
            <li>
              JSON syntax, truncated output and non-JSON lines that corrupt
              STDIO.
            </li>
            <li>
              JSON-RPC envelopes, ids, method names and request and response
              pairing.
            </li>
            <li>
              Initialize, inspect and server/discover results: protocol
              revisions 2024-11-05 through 2026-07-28, capabilities and
              serverInfo.
            </li>
            <li>
              Tool, prompt, resource and template lists: names, duplicates,
              top-level input and output schemas and annotations.
            </li>
            <li>
              Server card fields and remote URLs, and HTTP status codes and
              headers from curl -i.
            </li>
            <li>
              Rules that some clients enforce beyond the spec, labeled as client
              compatibility.
            </li>
          </ul>
          <p>
            The validator does not test reachability, TLS, OAuth flows or tool
            execution, and does not validate nested JSON Schema keywords. A
            clean result covers only the text you pasted.
          </p>
        </section>
        <section className="grid grid-cols-1 gap-3">
          <h2 className="heading-2">Privacy</h2>
          <p>
            Your input and results stay in this tab&apos;s memory and are
            cleared when you leave the page. Analytics record page views and
            whether a check completed or a report was copied, never the input,
            endpoint names or findings. The shareable report omits every value
            from your input and keeps only field positions, finding titles and
            fix links.
          </p>
        </section>
      </div>
    </main>
  );
}
