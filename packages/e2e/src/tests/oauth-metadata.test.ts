import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { extractWWWAuthenticateParams } from "@modelcontextprotocol/client";
import express from "express";
import { auth0Provider } from "../../../plugins/auth0/src/provider.js";
import { clerkProvider } from "../../../plugins/clerk/src/provider.js";
import { scalekitProvider } from "../../../plugins/scalekit/src/provider.js";
import { workosProvider } from "../../../plugins/workos/src/provider.js";

const providers = {
  auth0: (baseURL: string) =>
    auth0Provider({
      baseURL,
      audience: new URL(baseURL).origin,
      domain: "auth.example.test",
      clientId: "test-client",
      clientSecret: "test-secret",
    }),
  clerk: (baseURL: string) =>
    clerkProvider({
      baseURL,
      clerkDomain: "clerk.example.test",
      secretKey: "sk_test_example",
    }),
  scalekit: (baseURL: string) =>
    scalekitProvider({
      baseURL,
      environmentUrl: "https://scalekit.example.test",
      clientId: "test-client",
      clientSecret: "test-secret",
    }),
  workos: (baseURL: string) =>
    workosProvider({
      baseURL,
      authkitDomain: "authkit.example.test",
      apiKey: "sk_test_example",
      clientId: "test-client",
    }),
};

for (const [name, createProvider] of Object.entries(providers)) {
  for (const suffix of ["", "/"]) {
    const slash = suffix ? "with" : "without";
    test(`${name} advertises a reachable metadata URL ${slash} a trailing slash on baseURL`, async (t) => {
      const app = express();
      const server = app.listen(0, "127.0.0.1");
      t.after(() => server[Symbol.asyncDispose]());
      await once(server, "listening");
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const origin = `http://127.0.0.1:${address.port}`;
      const provider = createProvider(origin + suffix);
      assert.ok("router" in provider && "middleware" in provider);
      app.use(provider.router, provider.middleware);

      const response = await fetch(`${origin}/mcp`, { method: "POST" });
      assert.equal(response.status, 401);
      const { resourceMetadataUrl } = extractWWWAuthenticateParams(response);
      assert.ok(resourceMetadataUrl);
      assert.equal(
        resourceMetadataUrl.href,
        `${origin}/.well-known/oauth-protected-resource`
      );
      const metadata = await fetch(resourceMetadataUrl);
      assert.equal(metadata.status, 200);
      assert.equal((await metadata.json()).resource, origin);
    });
  }
}
