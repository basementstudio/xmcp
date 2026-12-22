import type { Metadata } from "next";
import Link from "next/link";
import { GeneratorPanel } from "@/components/tools/openapi/generator-panel";
import { SITE_URL } from "@/lib/base-url";

const title = "OpenAPI to MCP Generator for TypeScript | xmcp";
const description =
  "Generate TypeScript MCP tools from OpenAPI 3.0 or 3.1 JSON in your browser. Preview Zod schemas and download a runnable xmcp server.";
const canonical = `${SITE_URL}/tools/openapi-to-mcp`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical, type: "website" },
  twitter: { title, description, card: "summary_large_image" },
};

export default function OpenApiPage() {
  return (
    <main id="main-content" className="site-page-grid">
      <div className="site-listing">
        <div className="listing-intro">
          <p className="eyebrow">Developer tools / TypeScript</p>
          <h1 className="display">OpenAPI to MCP</h1>
          <p className="listing-description">
            Paste OpenAPI 3.0 or 3.1 JSON or open a local file up to 1 MiB. Each
            selected operation becomes an xmcp TypeScript tool. Your spec stays
            in browser memory. Only GET operations start selected.
          </p>
        </div>
        <GeneratorPanel />
        <section className="grid grid-cols-1 gap-3 border-t border-[var(--site-rule)] pt-5">
          <h2 className="heading-2">Run the downloaded server</h2>
          <p>
            Review the generated code and API hosts before running it. In the
            download directory, use Node.js 22.12+ and pnpm. For authenticated
            operations, set the named variable in your shell to the full
            Authorization header value before starting.
          </p>
          <pre className="overflow-auto rounded-lg bg-[var(--site-well)] p-4 text-xs leading-5">
            <code>{`tar -xf openapi-mcp.tar
cd openapi-mcp
pnpm install
pnpm build
pnpm start`}</code>
          </pre>
          <p>
            Connect your MCP client to <code>http://localhost:3001/mcp</code>.
            The upstream API runs separately. For the sample, run{" "}
            <code>node examples/openapi-import/api.mjs</code> from the xmcp
            repository in another terminal. For PUT, set the same{" "}
            <code>PET_API_AUTH</code> in both shells.
          </p>
        </section>
        <section className="grid grid-cols-1 gap-3">
          <h2 className="heading-2">Example output</h2>
          <p>
            The sample maps <code>GET /pets/{"{id}"}</code> to{" "}
            <code>src/tools/get-pet.ts</code>. The handler uses fetch and
            validates inputs with this Zod schema.
          </p>
          <pre className="overflow-auto rounded-lg bg-[var(--site-well)] p-4 text-xs leading-5">
            <code>{`export const schema = {
  "id": z.string().min(1),
  "verbose": z.boolean().optional(),
};`}</code>
          </pre>
          <h2 className="heading-2">Supported operations and limits</h2>
          <p>
            Use an absolute HTTP(S) server URL and up to 500 operations. GET and
            DELETE accept no body. POST, PUT and PATCH support JSON bodies. Use
            local #/ references for schemas and parameters. External references,
            path-item references, callbacks and YAML are unsupported.
          </p>
          <p>
            Authentication supports HTTP Basic, bearer and API keys in the
            Authorization header. See the{" "}
            <Link
              prefetch={false}
              className="underline"
              href="/docs/guides/import-openapi"
            >
              OpenAPI import guide
            </Link>{" "}
            for schema and parameter limits.
          </p>
        </section>
      </div>
    </main>
  );
}
