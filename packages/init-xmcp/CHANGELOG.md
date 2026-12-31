# init-xmcp

## 1.18.0

No changes in this release.

## 1.17.0

No changes in this release.

## 1.16.1

No changes in this release.

## 1.16.0

No changes in this release.

## 1.15.0

No changes in this release.

## 1.14.0

No changes in this release.

## 1.13.5

No changes in this release.

## 1.13.4

No changes in this release.

## 1.13.3

### Patch Changes

- 57c49ce: Print a relative `.xmcp/adapter/index.js` import in the Express and Fastify setup hints. The `@xmcp/adapter` alias is not rewritten by `tsc`, so a server compiled with `tsc` and started with Node could not find it.

## 1.13.2

No changes in this release.

## 1.13.1

No changes in this release.

## 1.13.0

No changes in this release.

## 1.12.1

No changes in this release.

## 1.12.0

### Minor Changes

- 6bbf233: Telemetry now sends one `dev:started` event per `xmcp dev` session, adds the command, package manager, deploy target, and a fixed list of enabled framework features to build and dev events, and reports config, compile, and client transpile failures in addition to bundler failures. `create-xmcp-app` and `init-xmcp` send one anonymous event when they finish and honour the same opt-out.

## 1.11.0

No changes in this release.

## 1.10.4

No changes in this release.

## 1.10.3

No changes in this release.

## 1.10.2

### Patch Changes

- 6e13b56: The compiler now runs on Rspack 2, which is ESM-only, so xmcp requires Node.js 22.12 or later. Configs passed to the `bundler` hook receive Rspack 2 options. The Better Auth plugin bundles its sign-in UI, so React and React Router are no longer installed as runtime dependencies.

## 1.10.1

### Patch Changes

- f48c55e: Update dependencies to their latest versions.

## 1.10.0

## 1.9.0

## 1.8.0

## 1.7.2

## 1.7.1

## 1.7.0

## 1.6.0

### Minor Changes

- 5948dda: Add Hono and SvelteKit adapters for Node.js and Cloudflare Workers, sharing the stateless Fetch runtime with TanStack Start. Add framework detection, route generation, build ordering, and Workers setup to init-xmcp while preserving host TypeScript configuration.
- 5948dda: Add Nuxt, React Router Framework Mode, and Astro adapters using the shared stateless Fetch runtime, with automatic route setup and Node.js/Cloudflare Workers support.

## 1.5.0

### Patch Changes

- 10b08e6: Use TanStack consistently in adapter help text and documentation.

## 1.4.1

## 1.4.0

## 1.3.0

### Minor Changes

- a1f4d67: Add a TanStack adapter for React applications on Node.js and Cloudflare Workers, with ESM output, stateless request handling, and automatic setup through init-xmcp.

## 1.2.0

## 1.1.3

## 1.1.2

## 1.1.1

## 1.1.0

### Minor Changes

- 86844f7: Require Node.js 22 or newer when creating or initializing xmcp projects, and generate projects with the same minimum Node.js version.

## 1.0.0

## 0.8.0

### Minor Changes

- b7a2b3c: Move the development compiler into `@xmcp-dev/compiler` so production `xmcp` installs contain only the self-contained runtime. Existing `xmcp dev`, `xmcp build`, and `xmcp create` commands remain available through a runtime-package shim, but projects must add `@xmcp-dev/compiler` as a development dependency.

## 0.7.1

## 0.7.0

### Minor Changes

- d5c0f46: Add a Fastify adapter, serve the MCP Server Card at
  `/.well-known/mcp/server-card.json`, fix stateless HTTP handling of repeated
  `clientInfo` headers, and update dependencies to resolve known security
  advisories.
