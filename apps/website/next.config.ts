import type { NextConfig } from "next";
import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX({
  // customise the config file path
  configPath: "source.config.ts",
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    /** Add glslify loader to webpack */
    config.module.rules.push({
      test: /\.(glsl|vs|fs|vert|frag)$/,
      use: ["raw-loader", "glslify-loader"],
    });

    return config;
  },
  turbopack: {
    rules: {
      "*.{glsl,vert,frag,vs,fs}": {
        loaders: ["raw-loader", "glslify-loader"],
        as: "*.js",
      },
    },
  },
  pageExtensions: ["js", "jsx", "md", "mdx", "ts", "tsx"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        hostname: "raw.githubusercontent.com",
      },
      {
        hostname: "avatars.githubusercontent.com",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/docs/configuration/webpack",
        destination: "/docs/configuration/bundler",
        permanent: true,
      },
      {
        source: "/examples",
        destination: "/templates",
        permanent: true,
      },
      {
        source: "/examples/:slug",
        destination: "/templates/:slug",
        permanent: true,
      },
      {
        source: "/docs/discoverability/smithery",
        destination: "/docs/discoverability/registries",
        permanent: true,
      },
      // ChatGPT widget pages were replaced by MCP Apps.
      {
        source: "/docs/integrations/:slug(openai|mcp-ui)",
        destination: "/docs/core-concepts/mcp-apps",
        permanent: true,
      },
      // The integrations hub moved out of the docs to a standalone page.
      {
        source: "/docs/integrations",
        destination: "/integrations",
        permanent: true,
      },
      {
        source: "/docs/integrations.:ext(md|mdx)",
        destination: "/integrations.md",
        permanent: true,
      },
      {
        source: "/blog/xmcp-vs-fastmcp-vs-mcp-sdk",
        destination: "/blog/best-mcp-server-frameworks",
        permanent: true,
      },
      {
        source: "/blog/xmcp-vs-rest-api",
        destination: "/blog/mcp-vs-rest-api",
        permanent: true,
      },
      {
        source: "/blog/fastmcp-alternatives",
        destination: "/blog/best-mcp-server-frameworks",
        permanent: true,
      },
      {
        source: "/blog/fastmcp-alternatives.:ext(md|mdx)",
        destination: "/blog/best-mcp-server-frameworks.md",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    // Content negotiation: agents sending `Accept: text/markdown` get the
    // markdown route; browsers (which never list text/markdown) fall through to
    // HTML. These must run in `beforeFiles` so `/` is intercepted before the
    // homepage page route resolves (`afterFiles` runs after page matching).
    const acceptsMarkdown = [
      { type: "header" as const, key: "accept", value: ".*text/markdown.*" },
    ];
    return {
      beforeFiles: [
        { source: "/", has: acceptsMarkdown, destination: "/index.md" },
        { source: "/blog", has: acceptsMarkdown, destination: "/blog.md" },
        { source: "/guides", has: acceptsMarkdown, destination: "/guides.md" },
        {
          source: "/compare",
          has: acceptsMarkdown,
          destination: "/compare.md",
        },
        {
          source: "/integrations",
          has: acceptsMarkdown,
          destination: "/integrations.md",
        },
        {
          source: "/changelog",
          has: acceptsMarkdown,
          destination: "/changelog.md",
        },
        {
          source: "/templates",
          has: acceptsMarkdown,
          destination: "/templates.md",
        },
        { source: "/faq", has: acceptsMarkdown, destination: "/faq.md" },
        {
          source: "/showcase",
          has: acceptsMarkdown,
          destination: "/showcase.md",
        },
        {
          source: "/telemetry",
          has: acceptsMarkdown,
          destination: "/telemetry.md",
        },
        {
          source: "/docs/:slug*",
          has: acceptsMarkdown,
          destination: "/llms.mdx/:slug*",
        },
        // `:slug+` (one or more segments) so the /blog index keeps its HTML.
        {
          source: "/blog/:slug+",
          has: acceptsMarkdown,
          destination: "/llms-blog.mdx/:slug+",
        },
        {
          source: "/templates/category/:slug([a-z0-9-]+)",
          has: acceptsMarkdown,
          destination: "/llms-templates.mdx/category/:slug",
        },
        {
          source: "/templates/:slug",
          has: acceptsMarkdown,
          destination: "/llms-templates.mdx/:slug",
        },
      ],
      afterFiles: [
        { source: "/docs/:slug*.md", destination: "/llms.mdx/:slug*" },
        { source: "/docs/:slug*.mdx", destination: "/llms.mdx/:slug*" },
        // The docs index page's own markdown — the site-wide index lives at
        // /llms.txt, and Accept-negotiation on /docs resolves here too.
        { source: "/docs.md", destination: "/llms.mdx" },
        { source: "/docs.mdx", destination: "/llms.mdx" },
        { source: "/blog/:slug*.md", destination: "/llms-blog.mdx/:slug*" },
        { source: "/blog/:slug*.mdx", destination: "/llms-blog.mdx/:slug*" },
        {
          source: "/templates/category/:slug.:ext(md|mdx)",
          destination: "/llms-templates.mdx/category/:slug",
        },
        {
          source: "/templates/:slug.md",
          destination: "/llms-templates.mdx/:slug",
        },
        {
          source: "/templates/:slug.mdx",
          destination: "/llms-templates.mdx/:slug",
        },
      ],
    };
  },
  async headers() {
    // RFC 8288 Link headers point agents at discoverable resources from the
    // homepage. Single comma-separated value because Next overrides duplicate
    // header keys (last wins).
    return [
      {
        source: "/",
        headers: [
          {
            key: "Link",
            value: [
              '</docs>; rel="service-doc"; type="text/html"',
              '</llms.txt>; rel="service-desc"; type="text/plain"',
              '</llms-full.txt>; rel="describedby"; type="text/plain"',
              '</index.md>; rel="alternate"; type="text/markdown"',
              '</.well-known/ai-catalog.json>; rel="ai-catalog"; type="application/ai-catalog+json"',
              '</.well-known/agent-skills/index.json>; rel="describedby"; type="application/json"',
            ].join(", "),
          },
        ],
      },
    ];
  },
};

export default withMDX(nextConfig);
