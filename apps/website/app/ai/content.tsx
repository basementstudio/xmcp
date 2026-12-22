import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import type { ReactNode } from "react";
import { OAUTH_PLUGINS, MONETIZATION_PLUGINS } from "@/lib/integration-links";
import { SITE_URL } from "@/lib/base-url";
import { machinePath } from "@/lib/machine-path";
import { CONNECTION_OPTIONS, type McpConnectProps } from "@/lib/mcp-clients";
import { readCode } from "@/lib/read-code";

export function ContentLink({
  href,
  children,
}: {
  href?: string;
  children?: ReactNode;
}) {
  if (!href) return <>{children}</>;
  // Keep fragments, downloads, and external links intact. Relative links are
  // already relative to the same document under /ai.
  if (
    href.startsWith("/") ||
    href === SITE_URL ||
    href.startsWith(SITE_URL + "/")
  ) {
    const url = new URL(href, SITE_URL);
    const path = url.origin === SITE_URL && machinePath(url.pathname);
    if (path)
      return (
        <Link href={path + url.search + url.hash} prefetch={false}>
          {children}
        </Link>
      );
  }
  return <a href={href}>{children}</a>;
}

function Connections({ serverName = "xmcp-docs", serverUrl }: McpConnectProps) {
  return CONNECTION_OPTIONS.map(({ label, getSnippet, getLink }) => (
    <div key={label}>
      {getSnippet ? (
        <>
          <strong>{label}</strong>
          <pre>{getSnippet(serverName, serverUrl)}</pre>
        </>
      ) : (
        <a href={getLink?.(serverName, serverUrl)}>{label}</a>
      )}
    </div>
  ));
}

// Render the compiled document on the server. Expose all tabs and connection
// snippets in the HTML, including the ones hidden behind controls on the site.
export const machineComponents: MDXComponents = {
  a: ContentLink,
  pre: ({ children, title }) => (
    <>
      {title && <div>{title}</div>}
      <pre>
        <code>{readCode(children).source}</code>
      </pre>
    </>
  ),
  img: ({ src, alt }) => (
    <a href={typeof src === "string" ? src : src?.src}>{alt || "Image"}</a>
  ),
  Video: ({ src }) => <a href={src}>Video</a>,
  Callout: ({ children, title }) => (
    <blockquote>
      {title && <strong>{title}</strong>}
      {children}
    </blockquote>
  ),
  TerminalPrompt: ({ children }) => <pre>{children}</pre>,
  TerminalTabs: ({ tabs }: { tabs: { label: string; content: string }[] }) =>
    tabs.map(({ label, content }) => (
      <div key={label}>
        <strong>{label}</strong>
        <pre>{content}</pre>
      </div>
    )),
  ConceptBoxes: ({ children }) => <ul>{children}</ul>,
  ConceptBox: ({ href, title, description }) => (
    <li>
      <ContentLink href={href}>{title}</ContentLink> — {description}
    </li>
  ),
  OAuthPlugins: () => (
    <ul>
      {OAUTH_PLUGINS.map(({ href, label }) => (
        <li key={href}>
          <ContentLink href={href}>{label}</ContentLink>
        </li>
      ))}
    </ul>
  ),
  MonetizationPlugins: () => (
    <ul>
      {MONETIZATION_PLUGINS.map(({ href, label, paymentModel }) => (
        <li key={href}>
          <ContentLink href={href}>{label}</ContentLink> — {paymentModel}
        </li>
      ))}
    </ul>
  ),
  McpConnect: Connections,
};
