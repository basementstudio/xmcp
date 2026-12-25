---
name: "StaticBox Hosted Browser"
description: "Read pages in a hosted Chrome browser and hand over to a person when a site needs a login."
category: "integration"
tags: ["staticbox", "browser", "automation", "http"]
sourceRepo: "basementstudio/xmcp"
path: "examples/staticbox-http"
deployment: "guides"
---

# StaticBox Hosted Browser

Read pages in a hosted Chrome browser and hand over to a person when a site needs a login.

## Included workflow

- Open a URL and return its title and visible text.
- Create a private live-browser link so a person can sign in themselves.
- Check when they have finished, then continue with the saved login.

Passwords are typed in the live browser and stay out of MCP results. StaticBox is a paid service with a free trial: see its [pricing](https://staticbox.co/pricing).

## Run locally

Use Node.js 26 and pnpm. This starter lives in the xmcp workspace; run these commands from the repository root:

```sh
git clone --depth 1 https://github.com/basementstudio/xmcp.git
cd xmcp
pnpm install
pnpm exec turbo run build --filter=xmcp --filter=@xmcp-dev/compiler
pnpm install --frozen-lockfile
cp examples/staticbox-http/.env.example examples/staticbox-http/.env
```

Create a StaticBox browser and key:

```sh
curl -sS -X POST 'https://staticbox.co/api/start?ref=xmcp'
```

Configure `examples/staticbox-http/.env` with the returned `api_key` as `STATICBOX_API_KEY`, and a separate `MCP_API_KEY`. Generate the client secret with `openssl rand -hex 32`. Keep `.env` private. Every client request must include `MCP_API_KEY` as `x-api-key`; all clients share one browser and its saved logins.

```sh
pnpm --filter staticbox-http build
pnpm --filter staticbox-http start
```

Use the endpoint printed by the server, normally `http://localhost:3001/mcp`. In another terminal, check discovery without invoking a provider tool:

```sh
export MCP_API_KEY='your-client-secret'
curl http://localhost:3001/mcp \
  -H "x-api-key: $MCP_API_KEY" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

When ready to use the provider, send this `tools/call` request through your MCP client:

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "read-page",
    "arguments": {
      "url": "https://example.com"
    }
  }
}
```

## Validate and customize

```sh
pnpm --filter staticbox-http typecheck
pnpm --filter staticbox-http test
pnpm --filter staticbox-http test:smoke
```

Tests mock provider calls; they do not use live credentials or perform real provider actions. Add or adapt tools in `examples/staticbox-http/src/tools/`.

The deployment menu links to setup guides because this workspace example is not a standalone clone-and-deploy project. Configure the provider variables and client authentication for your target host, and follow its transport setup.

- [Integration guide](/docs/integrations/staticbox)
- [Complete setup and tool reference](https://github.com/basementstudio/xmcp/tree/main/examples/staticbox-http#readme)
