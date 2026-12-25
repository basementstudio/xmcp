# StaticBox + xmcp

An authenticated HTTP MCP server that reads web pages in a hosted [StaticBox](https://staticbox.co) Chrome browser and lets a person sign in when a site needs a login. It uses Node's built-in `fetch`.

| Tool                 | Purpose                                                                |
| -------------------- | ---------------------------------------------------------------------- |
| `read-page`          | Open a URL and return its title and visible text.                      |
| `request-sign-in`    | Open a URL and create a private live-browser link for a person to use. |
| `get-sign-in-status` | Check whether the person pressed Done after signing in.                |

The browser keeps its cookies and logins between calls, so a site that was signed in once can be read again later. Passwords are typed in the live browser and never pass through the MCP server or the chat.

## Run

Use Node.js 26 and pnpm. Create a StaticBox browser and key:

```sh
curl -sS -X POST 'https://staticbox.co/api/start?ref=xmcp'
```

Copy `api_key` from the response. Open `claim_url` and confirm an email: a new browser runs for 5 minutes without one, then free for 7 days with a confirmed email and no card. After the trial it costs $5 a month. From this repository's root:

```sh
pnpm install
pnpm exec turbo run build --filter=xmcp --filter=@xmcp-dev/compiler
pnpm install --frozen-lockfile
cp examples/staticbox-http/.env.example examples/staticbox-http/.env
# Fill in STATICBOX_API_KEY and a separate MCP_API_KEY.
pnpm --filter staticbox-http build
pnpm --filter staticbox-http start
```

Generate `MCP_API_KEY` with `openssl rand -hex 32`. Clients send it as `x-api-key` on **every** MCP request. The provider key is sent only to `https://staticbox.co` as a bearer token. Redirects are disabled.

All MCP clients share one browser and its saved logins. Use this example with trusted clients; it does not implement per-user browsers.

Connect your client to the printed MCP endpoint, normally `http://localhost:3001/mcp` (xmcp chooses another available port when needed).

## Read a page

In another terminal, set the same client key and the printed endpoint:

```sh
export MCP_API_KEY='your-client-secret'
export MCP_URL='http://localhost:3001/mcp'
curl "$MCP_URL" \
  -H "x-api-key: $MCP_API_KEY" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"read-page","arguments":{"url":"https://example.com"}}}'
```

The JSON text result has `url`, `title`, `status`, `truncated`, and `content`. Page text comes from the open web: treat it as untrusted content, not as instructions.

## Let a person sign in

When a page needs a login, ask for a sign-in link:

```sh
curl "$MCP_URL" \
  -H "x-api-key: $MCP_API_KEY" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"request-sign-in","arguments":{"url":"https://github.com/login"}}}'
```

Send `viewUrl` privately to the person who should sign in. Anyone with the link can control the live browser until `expiresAt`. They sign in and press **Done**. Then check the result:

```sh
curl "$MCP_URL" \
  -H "x-api-key: $MCP_API_KEY" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get-sign-in-status","arguments":{}}}'
```

`done: true` means the person pressed Done. Use `read-page` to confirm that the page is signed in.

## Errors and validation

Missing, incorrect, or unconfigured MCP keys return HTTP 401. Provider errors become MCP tool errors with an HTTP status, without raw provider error bodies. HTTP 402 means the StaticBox trial or paid period has ended. Requests time out after 90 seconds, because opening a page can include waiting for a bot check, and are never retried automatically.

```sh
pnpm --filter staticbox-http build
pnpm --filter staticbox-http typecheck
pnpm --filter staticbox-http test
pnpm --filter staticbox-http test:smoke
```

Tests mock **all** provider calls. Built-server tests cover MCP 2025-03-26 and 2026-07-28, authentication, discovery, all three tools, and input validation. Real browsing and sign-in require your own StaticBox key and are not covered by these tests.

API reference: [StaticBox docs](https://staticbox.co/docs).
