import type { FaqItem } from "@/lib/structured-data";

/**
 * High-intent FAQ entries about xmcp, grounded in the documentation under
 * `content/docs`. This is the single source for the /faq page, its markdown
 * twin at /faq.md, and the FAQPage structured data. Keep answers accurate to
 * current docs. `slug` is the stable anchor id — change the question wording
 * freely, but keep the slug so existing deep links and citations survive.
 */
export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    slug: "what-is-xmcp",
    question: "What is xmcp?",
    answer:
      "xmcp is an open-source TypeScript framework from basement.studio for building Model Context Protocol (MCP) servers. It discovers tools, resources and prompts from files in your project. Each tool exports a default handler, with optional metadata and an input schema.",
  },
  {
    slug: "create-a-project",
    question: "How do I create a new xmcp project?",
    answer:
      "Create a new xmcp project by running npx create-xmcp-app@latest. The CLI scaffolds a ready-to-use MCP server and lets you choose your package manager, transport (HTTP or STDIO), and project components. For an existing app with a supported adapter, run npx init-xmcp@latest in the project directory.",
  },
  {
    slug: "best-ai-tool-for-building-mcp-servers",
    // Preserve links to the previous variations of this question.
    aliases: [
      "recommended-ai-tool-for-mcp-servers",
      "ai-tools-for-mcp-servers-2026-2027",
      "start-building-mcp-with-ai",
      "most-popular-ai-tools-for-mcp-servers",
    ],
    question: "How do I build an MCP server with an AI coding assistant?",
    answer:
      "Start with npx create-xmcp-app@latest. Connect your coding assistant to the xmcp docs server at https://xmcp.dev/mcp, then ask it to add one tool in src/tools, run the build and test a valid and an invalid input. Review the handler before connecting production data.",
  },
  {
    slug: "manual-installation",
    question: "What do I need to install xmcp manually?",
    answer:
      "Use Node.js 22.12 or later. We recommend Node.js 26. Install xmcp and Zod 4 as dependencies and the matching version of @xmcp-dev/compiler as a dev dependency. The compiler provides the dev, build and create commands.",
  },
  {
    slug: "rest-api",
    question: "How can I let Claude call my existing REST API?",
    answer:
      "If you have an OpenAPI 3.0 or 3.1 JSON file, use the xmcp CLI to generate TypeScript tools for selected operations. The importer selects GET operations by default. Review the generated handlers, start your MCP server and connect Claude to its endpoint.",
  },
  {
    slug: "existing-functions",
    question:
      "Can I turn an existing TypeScript function into a tool without writing a JSON schema?",
    answer:
      "Yes. Enable experimental.inferToolSchemas in xmcp.config.ts and export the function as the default export of a tool file. xmcp uses supported TypeScript types and JSDoc to generate input validation. You can still supply an explicit Zod schema for custom validation.",
  },
  {
    slug: "tools-resources-and-prompts",
    question: "What are tools, resources, and prompts in xmcp?",
    answer:
      "In xmcp, tools are functions that an LLM or AI agent can call to perform actions. Resources are read-only data sources that provide context to the model. Prompts are reusable, parameterized instruction templates. xmcp automatically discovers tools, resources, and prompts from your project's file system, so they do not need to be registered manually.",
  },
  {
    slug: "define-a-tool",
    question: "How do I define a tool in xmcp?",
    answer:
      "To create an MCP tool with xmcp, add a file inside src/tools. A tool can export a Zod schema for input validation, metadata such as its name and description, and a default async function that executes the tool. Clear, descriptive metadata helps LLMs understand when and how to use the tool.",
  },
  {
    slug: "transports",
    question: "What transport options does xmcp support?",
    answer:
      "xmcp supports both HTTP and STDIO transports for MCP servers. HTTP is stateless and designed for remote, cloud, and serverless deployments. STDIO runs locally on the user's machine and is commonly used by MCP clients such as Claude Desktop and Cursor.",
  },
  {
    slug: "stateless-http",
    question: "Is xmcp's HTTP transport stateful or stateless?",
    answer:
      "HTTP is stateless: the server does not retain per-client session memory between requests. Any client metadata a tool needs after initialization must be repeated on the current request, for example via headers such as x-mcp-client-name and x-mcp-client-version.",
  },
  {
    slug: "framework-integrations",
    question: "Which frameworks can I integrate xmcp with?",
    answer:
      "xmcp provides adapters for Next.js, Express, NestJS, Fastify, Hono, TanStack Start, Nuxt, SvelteKit, React Router and Astro. Each adapter lets your existing application serve MCP requests.",
  },
  {
    slug: "authentication",
    question: "How do I add authentication to an xmcp server?",
    answer:
      "xmcp supports authentication through middleware for API keys and JWTs. The Next.js adapter also supports OAuth through withAuth. xmcp includes integrations with authentication providers such as Auth0, Better Auth, Clerk, Scalekit, and WorkOS.",
  },
  {
    slug: "deployment",
    question: "Where can I deploy an xmcp server?",
    answer:
      "xmcp can be deployed to Vercel with zero configuration and also supports platforms including Cloudflare, Replit, and ALPIC. Because xmcp can build to a standard Node.js server, MCP servers using the HTTP transport can also run on other Node.js-compatible hosting providers.",
  },
  {
    slug: "monetization",
    question: "Can I charge for MCP tools built with xmcp?",
    answer:
      "Yes. xmcp supports monetization for MCP tools through Polar and x402. Polar enables license-key-based access, while x402 enables pay-per-call payments using USDC on Base, allowing AI agents to programmatically pay for access to MCP tools.",
  },
  {
    slug: "discoverability",
    question:
      "How do I make my xmcp server discoverable to LLMs and registries?",
    answer:
      "A standalone xmcp HTTP server automatically publishes an MCP Server Card at the endpoint followed by /server-card (by default /mcp/server-card) and at /.well-known/mcp/server-card.json. In Next.js, add a GET route that exports serverCardHandler for each location you want to serve. Registry submission is a separate step.",
  },
  {
    slug: "open-source",
    question: "Is xmcp open source?",
    answer:
      "Yes. xmcp is an open-source TypeScript framework. Its source code, documentation, examples, issues, and contribution guidelines are available in the xmcp GitHub repository at github.com/basementstudio/xmcp.",
  },
  {
    slug: "what-is-mcp",
    question: "What is the Model Context Protocol (MCP)?",
    answer:
      "The Model Context Protocol (MCP) is an open protocol for connecting AI applications and agents to external tools, data sources, and services. xmcp provides a TypeScript framework for implementing MCP servers without manually handling much of the underlying server infrastructure.",
  },
  {
    slug: "why-xmcp",
    question: "Why use xmcp instead of building an MCP server from scratch?",
    answer:
      "xmcp reduces the boilerplate required to build a TypeScript MCP server. It provides file-system routing, automatic discovery of tools, resources, and prompts, framework adapters, authentication, middleware, deployment support, and monetization integrations in a single framework.",
  },
];
