import { Fragment } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { renderReleaseNotes } from "@/components/changelog/release-notes";
import { FAQ_ITEMS } from "@/content/faq";
import { TelemetryContent } from "@/content/telemetry";
import { getIntegrationPages, projectDescription, source } from "@/lib/source";
import { formatReleaseDate, getReleases, releaseAnchor } from "@/lib/releases";
import { getGuidePosts, getListedBlogPosts } from "@/utils/blog";
import { getShowcaseItems } from "@/utils/content";
import { getComparisons, heading } from "@/app/compare/guides";
import { getTemplates } from "@/app/templates/utils/content";
import { collectUniqueCategories } from "@/app/templates/utils/categories";
import { slugifyCategory } from "@/app/templates/utils/slug";
import { ContentLink } from "./content";
import styles from "./machine.module.css";

function ShellCommand({ command }: { command: string }) {
  return (
    <div className={styles.command}>
      <code>{command}</code>
      <CopyButton text={command} />
    </div>
  );
}

function Home() {
  return (
    <>
      <p>{projectDescription}</p>
      <h2>Quickstart</h2>
      <ShellCommand command="npx create-xmcp-app@latest" />
      <p>
        <ContentLink href="/docs/getting-started/installation">
          Install
        </ContentLink>
        {" · "}
        <ContentLink href="/docs/core-concepts/tools">Tools</ContentLink> ·{" "}
        <ContentLink href="/docs/core-concepts/resources">
          Resources
        </ContentLink>{" "}
        · <ContentLink href="/docs/core-concepts/prompts">Prompts</ContentLink>
      </p>
      <h2>Agent access</h2>
      <dl>
        <dt>MCP server</dt>
        <dd>
          <code>https://xmcp.dev/mcp</code>
          <ContentLink href="/docs/guides/xmcp-mcp-server">
            Client setup
          </ContentLink>
        </dd>
        <dt>Skills</dt>
        <dd>
          <a href="/.well-known/agent-skills/index.json">
            /.well-known/agent-skills/index.json
          </a>
        </dd>
        <dt>Index</dt>
        <dd>
          <a href="/llms.txt">/llms.txt</a>
        </dd>
        <dt>Full text</dt>
        <dd>
          <a href="/llms-full.txt">/llms-full.txt</a>
        </dd>
      </dl>
      <h2>Markdown</h2>
      <p>
        Append <code>.md</code> to any page in the sitemap, or use{" "}
        <a href="/index.md">/index.md</a> for the homepage. You can also request
        Markdown directly.
      </p>
      <ShellCommand command="curl -H 'Accept: text/markdown' https://xmcp.dev/docs" />
      <p>
        <a href="https://github.com/basementstudio/xmcp">GitHub</a>
        {" · "}
        <a href="https://www.npmjs.com/package/xmcp">npm</a>
      </p>
    </>
  );
}

export function DocsIndex() {
  return (
    <>
      <h2>Documentation index</h2>
      <ul>
        {source
          .getPages()
          .filter((page) => page.url !== "/docs")
          .sort((a, b) => a.url.localeCompare(b.url))
          .map((page) => (
            <li key={page.url}>
              <ContentLink href={page.url}>{page.data.title}</ContentLink>{" "}
              <small>{page.url.slice(5)}</small>
            </li>
          ))}
      </ul>
    </>
  );
}

function Posts({ posts }: { posts: ReturnType<typeof getGuidePosts> }) {
  return (
    <ul>
      {posts.map((post) => (
        <li key={post.slug}>
          <ContentLink href={`/blog/${post.slug}`}>{post.title}</ContentLink>
          <p>{post.description ?? post.summary}</p>
        </li>
      ))}
    </ul>
  );
}

export function Templates({ category }: { category?: string }) {
  const templates = getTemplates();
  return (
    <>
      {!category && (
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {collectUniqueCategories(templates).map((label) => (
            <ContentLink
              key={label}
              href={`/templates/category/${slugifyCategory(label)}`}
            >
              {label}
            </ContentLink>
          ))}
        </p>
      )}
      <ul>
        {templates
          .filter(
            (item) =>
              !category ||
              slugifyCategory(item.primaryFilterTag ?? item.category ?? "") ===
                slugifyCategory(category)
          )
          .map((item) => (
            <li key={item.slug}>
              <ContentLink href={`/templates/${item.slug}`}>
                {item.name}
              </ContentLink>
              <p>{item.description}</p>
            </li>
          ))}
      </ul>
    </>
  );
}

function Showcase() {
  return getShowcaseItems().map((item) => (
    <section key={item.slug}>
      <h2>{item.name}</h2>
      <p>{item.tagline}</p>
      <code>{item.connection}</code>
      {item.repositoryUrl && (
        <>
          {" "}
          · <a href={item.repositoryUrl}>Source</a>
        </>
      )}
    </section>
  ));
}

function Integrations() {
  return (
    <ul>
      {getIntegrationPages().map((page) => (
        <li key={page.url}>
          <ContentLink href={page.url}>{page.data.title}</ContentLink>
          <p>{page.data.description}</p>
        </li>
      ))}
    </ul>
  );
}

function FAQ() {
  return FAQ_ITEMS.map((item) => (
    <section key={item.slug}>
      <h2 id={item.slug}>
        {item.aliases?.map((id) => (
          <span key={id} id={id} />
        ))}
        <a href={`#${item.slug}`}>{item.question}</a>
      </h2>
      <p>{item.answer}</p>
    </section>
  ));
}

async function Changelog() {
  return Promise.all(
    getReleases().map(async (release) => (
      <Fragment key={release.version}>
        <h2 id={releaseAnchor(release.version)}>v{release.version}</h2>
        <p>
          {formatReleaseDate(release.publishedAt)} ·{" "}
          <a href={release.url}>GitHub</a>
        </p>
        {release.body.trim()
          ? await renderReleaseNotes(release.body, release.url, {})
          : "No release notes provided."}
      </Fragment>
    ))
  );
}

export const indexes = {
  home: { title: "xmcp", content: <Home /> },
  templates: { title: "Templates", content: <Templates /> },
  guides: { title: "MCP guides", content: <Posts posts={getGuidePosts()} /> },
  compare: { title: heading, content: <Posts posts={getComparisons()} /> },
  blog: { title: "Blog", content: <Posts posts={getListedBlogPosts()} /> },
  integrations: { title: "Integrations", content: <Integrations /> },
  faq: { title: "Frequently asked questions", content: <FAQ /> },
  showcase: { title: "Community MCP servers", content: <Showcase /> },
  changelog: { title: "Changelog", content: <Changelog /> },
  telemetry: { title: "Telemetry", content: <TelemetryContent /> },
};
