# JWT middleware

Build the workspace with `pnpm build` at the repository root. In this directory, copy `.env.example` to `.env` and set the secret, issuer and audience to match your token issuer. Use a dedicated, randomly generated secret with at least 32 bytes of entropy for HS256. Keep it out of source control.

Run `pnpm build` and `pnpm start`. Connect to `http://localhost:3001/mcp` with an MCP client that sends `Authorization: Bearer <token>` on each request. The example expects a signed HS256 token with matching `iss` and `aud` claims and an `iat` within the last hour. Have the issuer set an expiry (`exp`) as well. Missing or invalid credentials return HTTP 401.
