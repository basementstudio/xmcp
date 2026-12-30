const json = (value: unknown) => JSON.stringify(value, null, 2);

const searchBooks = {
  name: "search-books",
  title: "search-books",
  description: "Search the bookshop catalog by title or author",
  inputSchema: {
    type: "object",
    properties: {
      query: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "string",
        description: "Words from the title or author",
      },
    },
    required: ["query"],
  },
  annotations: { title: "search-books", readOnlyHint: true },
  _meta: {},
};

export const samples = [
  {
    id: "card",
    label: "Server card",
    source: json({
      $schema:
        "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
      name: "com.example.mcp/mcp",
      version: "1.0.0",
      description: "Search the bookshop catalog and check stock.",
      title: "Bookshop",
      remotes: [
        { type: "streamable-http", url: "https://mcp.example.com/mcp" },
      ],
    }),
  },
  {
    id: "inspect",
    label: "CLI inspect",
    source: json({
      serverInfo: {
        name: "Bookshop",
        version: "1.0.0",
        description: "Search the bookshop catalog and check stock.",
      },
      protocolVersion: "2026-07-28",
      capabilities: { tools: { listChanged: true } },
      instructions: null,
    }),
  },
  {
    id: "list",
    label: "CLI list",
    source: json({
      tools: [searchBooks],
      prompts: [],
      resources: [],
      resourceTemplates: [],
    }),
  },
  {
    id: "http",
    label: "curl -i",
    source: [
      "HTTP/1.1 200 OK",
      "cache-control: no-cache, no-transform",
      "content-type: text/event-stream",
      "",
      "event: message",
      `data: ${JSON.stringify({
        result: {
          protocolVersion: "2025-11-25",
          capabilities: { tools: { listChanged: true } },
          serverInfo: {
            name: "Bookshop",
            version: "1.0.0",
            description: "Search the bookshop catalog and check stock.",
          },
        },
        jsonrpc: "2.0",
        id: 1,
      })}`,
      "",
    ].join("\n"),
  },
  {
    id: "issues",
    label: "With problems",
    source: json([
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-11-25",
          capabilities: {},
          clientInfo: { name: "example-client", version: "1.0.0" },
        },
      },
      {
        jsonrpc: "2.0",
        id: 1,
        result: {
          protocolVersion: "2025-11-25",
          capabilities: { prompts: {} },
          serverInfo: { name: "Bookshop", version: "1.0.0" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      {
        jsonrpc: "2.0",
        id: 2,
        result: {
          tools: [
            {
              name: "search books",
              description: "Search the bookshop catalog",
              inputSchema: {
                type: "object",
                properties: { query: { type: "string" } },
                required: ["query", "limit"],
              },
            },
            {
              name: "bookshop.inventory.check_stock_for_a_single_title_by_isbn_or_title",
              inputSchema: {
                type: "object",
                anyOf: [{ required: ["isbn"] }, { required: ["title"] }],
                properties: {
                  isbn: { type: "string" },
                  title: { type: "string" },
                },
              },
            },
            {
              name: "reserve-book",
              description: "Hold a copy for pickup",
              inputSchema: { type: "string" },
            },
          ],
        },
      },
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools.call",
        params: { name: "reserve-book", arguments: {} },
      },
      {
        jsonrpc: "2.0",
        id: 3,
        error: { code: -32601, message: "Method not found" },
      },
    ]),
  },
] as const;
