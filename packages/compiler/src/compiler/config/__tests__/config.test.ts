import assert from "node:assert";
import { describe, it } from "node:test";

import {
  getResolvedCorsConfig,
  getResolvedExperimentalConfig,
  getResolvedHttpConfig,
  getResolvedPathsConfig,
  getResolvedStdioConfig,
  getResolvedTemplateConfig,
  getResolvedTypescriptConfig,
} from "@/runtime-config";
import { configSchema } from "@/runtime-config";

import {
  injectAdapterVariables,
  injectCacheHintsVariables,
  injectComponentsVariables,
  injectCorsVariables,
  injectHttpVariables,
  injectObservabilityVariables,
  injectPathsVariables,
  injectServerInfoVariables,
  injectStdioVariables,
  injectTemplateVariables,
  injectTypescriptVariables,
} from "../injection";

describe("Config System - Zod Defaults", () => {
  it("should apply defaults when parsing empty config", () => {
    const parsed = configSchema.parse({});

    // All fields should be optional, so empty object should be valid
    assert.equal(typeof parsed, "object");
    assert.equal(parsed !== null, true);
  });

  it("should apply HTTP transport defaults", () => {
    const parsed = configSchema.parse({ http: true });
    const resolved = getResolvedHttpConfig(parsed.http);

    assert.notEqual(resolved, null);
    if (resolved) {
      assert.equal(resolved.port, 3001);
      assert.equal(resolved.host, "127.0.0.1");
      assert.equal(resolved.endpoint, "/mcp");
      assert.equal(resolved.bodySizeLimit, 1024 * 1024 * 10);
      assert.equal(resolved.debug, false);
      assert.notEqual(resolved.cors, undefined);
    }
  });

  it("accepts nonnegative subscription limits and preserves the SDK default", () => {
    assert.equal(getResolvedHttpConfig(true)?.maxSubscriptions, undefined);
    for (const maxSubscriptions of [0, 1, 32]) {
      const parsed = configSchema.parse({ http: { maxSubscriptions } });
      assert.equal(
        getResolvedHttpConfig(parsed.http)?.maxSubscriptions,
        maxSubscriptions
      );
    }
    for (const maxSubscriptions of [-1, 0.5, NaN, Infinity, "0", null]) {
      assert.equal(
        configSchema.safeParse({ http: { maxSubscriptions } }).success,
        false
      );
    }
  });

  it("should apply template defaults", () => {
    const parsed = configSchema.parse({ template: {} });
    const resolved = getResolvedTemplateConfig(parsed);

    assert.equal(resolved.name, "xmcp server");
    assert.equal(
      resolved.description,
      "This MCP server was bootstrapped with xmcp."
    );
  });

  it("should apply TypeScript defaults", () => {
    const parsed = configSchema.parse({ typescript: {} });
    const resolved = getResolvedTypescriptConfig(parsed);

    assert.equal(resolved.skipTypeCheck, false);
  });

  it("should apply CORS defaults", () => {
    const httpConfig = getResolvedHttpConfig(true);
    assert.notEqual(httpConfig, null);

    if (httpConfig) {
      const corsConfig = getResolvedCorsConfig(httpConfig);
      assert.equal(corsConfig.origin, false);
      assert.deepEqual(corsConfig.methods, ["GET", "POST"]);
      assert.deepEqual(corsConfig.allowedHeaders, [
        "Content-Type",
        "Authorization",
        "mcp-session-id",
        "mcp-protocol-version",
        "mcp-method",
        "mcp-name",
        "x-mcp-client-name",
        "x-mcp-client-version",
        "x-mcp-client-title",
        "x-mcp-client-website-url",
        "x-mcp-client-description",
      ]);
      assert.equal(corsConfig.credentials, false);
      assert.equal(corsConfig.maxAge, 86400);
    }
  });

  it("should preserve client info headers when merging CORS allowedHeaders arrays", () => {
    const httpConfig = getResolvedHttpConfig({
      cors: {
        allowedHeaders: ["Content-Type", "Authorization"],
      },
    });
    assert.notEqual(httpConfig, null);

    if (httpConfig) {
      const corsConfig = getResolvedCorsConfig(httpConfig);
      assert.deepEqual(corsConfig.allowedHeaders, [
        "Content-Type",
        "Authorization",
        "mcp-session-id",
        "mcp-protocol-version",
        "mcp-method",
        "mcp-name",
        "x-mcp-client-name",
        "x-mcp-client-version",
        "x-mcp-client-title",
        "x-mcp-client-website-url",
        "x-mcp-client-description",
      ]);
    }
  });
});

describe("Config System - Boolean Transformations", () => {
  it("should transform http: true to object with defaults", () => {
    const resolved = getResolvedHttpConfig(true);

    assert.notEqual(resolved, null);
    if (resolved) {
      assert.equal(typeof resolved, "object");
      assert.equal(resolved.port, 3001);
      assert.notEqual(resolved.cors, undefined);
    }
  });

  it("should transform http: false to null", () => {
    const resolved = getResolvedHttpConfig(false);
    assert.equal(resolved, null);
  });

  it("should transform stdio: true to object with defaults", () => {
    const config = configSchema.parse({ stdio: true });
    const resolved = getResolvedStdioConfig(config);

    assert.notEqual(resolved, null);
    if (resolved) {
      assert.equal(typeof resolved, "object");
      assert.equal(resolved.debug, false);
    }
  });

  it("should transform stdio: false to null", () => {
    const config = configSchema.parse({ stdio: false });
    const resolved = getResolvedStdioConfig(config);

    assert.equal(resolved, null);
  });

  it("should transform paths boolean to string or null", () => {
    const config1 = configSchema.parse({ paths: { tools: true } });
    const resolved1 = getResolvedPathsConfig(config1);
    assert.equal(resolved1.tools, "src/tools");

    const config2 = configSchema.parse({ paths: { tools: false } });
    const resolved2 = getResolvedPathsConfig(config2);
    assert.equal(resolved2.tools, null);

    const config3 = configSchema.parse({ paths: { tools: "custom/path" } });
    const resolved3 = getResolvedPathsConfig(config3);
    assert.equal(resolved3.tools, "custom/path");
  });
});

describe("Config System - Resolution Functions", () => {
  it("should resolve HTTP config with custom values", () => {
    const resolved = getResolvedHttpConfig({
      port: 8080,
      host: "0.0.0.0",
    });

    assert.notEqual(resolved, null);
    if (resolved) {
      assert.equal(resolved.port, 8080);
      assert.equal(resolved.host, "0.0.0.0");
      // Defaults should still apply
      assert.equal(resolved.endpoint, "/mcp");
      assert.notEqual(resolved.cors, undefined);
    }
  });

  it("should resolve paths config with all fields", () => {
    const config = configSchema.parse({
      paths: {
        tools: "custom/tools",
        prompts: "custom/prompts",
        resources: "custom/resources",
      },
    });
    const resolved = getResolvedPathsConfig(config);

    assert.equal(resolved.tools, "custom/tools");
    assert.equal(resolved.prompts, "custom/prompts");
    assert.equal(resolved.resources, "custom/resources");
    assert.equal(resolved.skills, "src/skills");
  });

  it("should resolve the skills path like the other paths", () => {
    const resolve = (skills?: boolean | string) =>
      getResolvedPathsConfig(configSchema.parse({ paths: { skills } })).skills;

    assert.equal(
      getResolvedPathsConfig(configSchema.parse({})).skills,
      "src/skills"
    );
    assert.equal(resolve(), "src/skills");
    assert.equal(resolve(true), "src/skills");
    assert.equal(resolve("custom/skills"), "custom/skills");
    assert.equal(resolve(false), null);
  });

  it("should resolve experimental config and extract adapter", () => {
    const config = configSchema.parse({
      experimental: {
        adapter: "express",
      },
    });
    const resolved = getResolvedExperimentalConfig(config);

    assert.equal(resolved.adapter, "express");
  });

  it("should resolve fastify adapter", () => {
    const config = configSchema.parse({
      experimental: {
        adapter: "fastify",
      },
    });
    const resolved = getResolvedExperimentalConfig(config);

    assert.equal(resolved.adapter, "fastify");
  });

  it("should reject unknown adapter values", () => {
    assert.throws(() => {
      configSchema.parse({
        experimental: {
          adapter: "unknown-framework",
        },
      });
    });
  });
});

describe("Config System - Injection Functions", () => {
  it("should inject HTTP variables", () => {
    const variables = injectHttpVariables(true, "development");

    assert.notEqual(variables.HTTP_CONFIG, undefined);
    const config = JSON.parse(variables.HTTP_CONFIG!);
    assert.equal(config.port, 3001);
    assert.equal(config.debug, true); // mode === "development"
  });

  it("should omit maxSubscriptions from HTTP variables when it is unset", () => {
    const variables = injectHttpVariables(true, "development");
    const config = JSON.parse(variables.HTTP_CONFIG!);

    assert.equal("maxSubscriptions" in config, false);
  });

  it("should inject maxSubscriptions when set, including zero", () => {
    for (const maxSubscriptions of [0, 3]) {
      const variables = injectHttpVariables(
        { maxSubscriptions },
        "development"
      );
      assert.equal(
        JSON.parse(variables.HTTP_CONFIG!).maxSubscriptions,
        maxSubscriptions
      );
    }
  });

  it("should not inject HTTP variables when http is false", () => {
    const variables = injectHttpVariables(false, "development");
    assert.deepEqual(variables, {});
  });

  it("should inject CORS variables", () => {
    const httpConfig = getResolvedHttpConfig(true);
    assert.notEqual(httpConfig, null);

    if (httpConfig) {
      const variables = injectCorsVariables(httpConfig);
      assert.notEqual(variables.HTTP_CORS_CONFIG, undefined);
      const cors = JSON.parse(variables.HTTP_CORS_CONFIG);
      assert.equal(cors.origin, false);
    }
  });

  it("should inject all path variables when paths are configured", () => {
    const config = configSchema.parse({
      paths: {
        tools: "src/tools",
        prompts: "src/prompts",
        resources: "src/resources",
      },
    });
    const variables = injectPathsVariables(config);

    assert.notEqual(variables.TOOLS_PATH, undefined);
    assert.notEqual(variables.PROMPTS_PATH, undefined);
    assert.notEqual(variables.RESOURCES_PATH, undefined);
    assert.equal(JSON.parse(variables.TOOLS_PATH), "src/tools");
  });

  it("should only inject non-null path variables", () => {
    const config = configSchema.parse({
      paths: {
        tools: "src/tools",
        prompts: false,
        resources: false,
      },
    });
    const variables = injectPathsVariables(config);

    assert.notEqual(variables.TOOLS_PATH, undefined);
    assert.equal(variables.PROMPTS_PATH, undefined);
    assert.equal(variables.RESOURCES_PATH, undefined);
  });

  it("should inject template variables", () => {
    const config = configSchema.parse({ template: {} });
    const variables = injectTemplateVariables(config);

    assert.notEqual(variables.TEMPLATE_CONFIG, undefined);
    const template = JSON.parse(variables.TEMPLATE_CONFIG);
    assert.equal(template.name, "xmcp server");
  });

  it("should inject TypeScript variables", () => {
    const config = configSchema.parse({ typescript: {} });
    const variables = injectTypescriptVariables(config);

    assert.notEqual(variables.TYPESCRIPT_CONFIG, undefined);
    const ts = JSON.parse(variables.TYPESCRIPT_CONFIG);
    assert.equal(ts.skipTypeCheck, false);
  });

  it("should not inject adapter variables when adapter is undefined", () => {
    const config = configSchema.parse({});
    const variables = injectAdapterVariables(config);

    assert.deepEqual(variables, {});
  });

  it("should inject adapter variables when adapter is configured", () => {
    const config = configSchema.parse({
      experimental: {
        adapter: "nextjs",
      },
    });
    const variables = injectAdapterVariables(config);

    assert.notEqual(variables.ADAPTER_CONFIG, undefined);
    assert.equal(JSON.parse(variables.ADAPTER_CONFIG!), "nextjs");
  });

  it("should inject STDIO variables when stdio is configured", () => {
    const config = configSchema.parse({ stdio: { debug: true } });
    const variables = injectStdioVariables(config.stdio);

    assert.notEqual(variables.STDIO_CONFIG, undefined);
    const stdio = JSON.parse(variables.STDIO_CONFIG!);
    assert.equal(stdio.debug, true);
  });

  it("should not inject STDIO variables when stdio is undefined", () => {
    const variables = injectStdioVariables(undefined);
    assert.deepEqual(variables, {});
  });

  it("should inject server info with empty icons when icons not configured", () => {
    const config = configSchema.parse({ template: {} });
    const variables = injectServerInfoVariables(config);

    assert.notEqual(variables.SERVER_INFO, undefined);
    const serverInfo = JSON.parse(variables.SERVER_INFO);
    assert.equal(serverInfo.name, "xmcp server");
    assert.deepEqual(serverInfo.icons, []);
  });

  it("should inject server info with user-supplied icons", () => {
    const config = configSchema.parse({
      template: {
        name: "My Server",
        icons: [{ src: "https://example.com/icon.png", mimeType: "image/png" }],
      },
    });
    const variables = injectServerInfoVariables(config);

    const serverInfo = JSON.parse(variables.SERVER_INFO);
    assert.equal(serverInfo.name, "My Server");
    assert.deepEqual(serverInfo.icons, [
      { src: "https://example.com/icon.png", mimeType: "image/png" },
    ]);
  });

  it("should inject server info with version as a string", () => {
    const config = configSchema.parse({});
    const variables = injectServerInfoVariables(config);

    const serverInfo = JSON.parse(variables.SERVER_INFO);
    assert.equal(typeof serverInfo.version, "string");
    assert.notEqual(serverInfo.version, "");
  });
});

describe("Config System - Edge Cases", () => {
  it("should handle partial HTTP config", () => {
    const resolved = getResolvedHttpConfig({
      port: 8080,
      // Other fields should use defaults
    });

    assert.notEqual(resolved, null);
    if (resolved) {
      assert.equal(resolved.port, 8080);
      assert.equal(resolved.host, "127.0.0.1"); // default
      assert.equal(resolved.endpoint, "/mcp"); // default
    }
  });

  it("should handle undefined config gracefully", () => {
    const resolved = getResolvedHttpConfig(undefined);
    assert.equal(resolved, null);
  });

  it("should handle empty paths config", () => {
    const config = configSchema.parse({ paths: {} });
    const resolved = getResolvedPathsConfig(config);

    // Should use defaults (true -> default paths)
    assert.equal(resolved.tools, "src/tools");
    assert.equal(resolved.prompts, "src/prompts");
    assert.equal(resolved.resources, "src/resources");
  });

  it("should handle mixed boolean and string paths", () => {
    const config = configSchema.parse({
      paths: {
        tools: true,
        prompts: "custom/prompts",
        resources: false,
      },
    });
    const resolved = getResolvedPathsConfig(config);

    assert.equal(resolved.tools, "src/tools"); // true -> default
    assert.equal(resolved.prompts, "custom/prompts"); // string -> string
    assert.equal(resolved.resources, null); // false -> null
  });

  it("should ensure CORS is always present in resolved HTTP config", () => {
    const resolved = getResolvedHttpConfig({
      port: 3001,
      // cors not specified
    });

    assert.notEqual(resolved, null);
    if (resolved) {
      assert.notEqual(resolved.cors, undefined);
      assert.notEqual(resolved.cors, null);
      assert.equal(typeof resolved.cors, "object");
    }
  });
});

describe("Config System - Backward Compatibility", () => {
  it("should accept boolean http config (backward compatible)", () => {
    const resolved = getResolvedHttpConfig(true);
    assert.notEqual(resolved, null);

    const resolved2 = getResolvedHttpConfig(false);
    assert.equal(resolved2, null);
  });

  it("should accept boolean stdio config (backward compatible)", () => {
    const config = configSchema.parse({ stdio: true });
    const resolved = getResolvedStdioConfig(config);
    assert.notEqual(resolved, null);

    const config2 = configSchema.parse({ stdio: false });
    const resolved2 = getResolvedStdioConfig(config2);
    assert.equal(resolved2, null);
  });

  it("should accept boolean paths config (backward compatible)", () => {
    const config = configSchema.parse({ paths: { tools: true } });
    const resolved = getResolvedPathsConfig(config);
    assert.equal(resolved.tools, "src/tools");
  });
});

describe("Execution observability config", () => {
  it("is disabled unless explicitly enabled and reaches the runtime injection", () => {
    for (const input of [
      {},
      { observability: { enabled: false } },
      { observability: { enabled: true } },
    ]) {
      const config = configSchema.parse(input);
      assert.deepEqual(
        JSON.parse(injectObservabilityVariables(config).OBSERVABILITY_CONFIG),
        {
          enabled: input.observability?.enabled ?? false,
        }
      );
    }
  });

  it("rejects missing/non-boolean enabled values", () => {
    for (const observability of [
      true,
      {},
      { enabled: "true" },
      { enabled: 1 },
    ]) {
      assert.equal(configSchema.safeParse({ observability }).success, false);
    }
  });
});

describe("Component visibility config", () => {
  it("keeps rules optional and preserves explicit empty selectors", () => {
    assert.equal(configSchema.parse({}).components, undefined);
    for (const components of [
      {},
      { include: {} },
      { include: { names: [] } },
      { exclude: { tags: [] } },
    ]) {
      assert.deepEqual(
        configSchema.parse({ components }).components,
        components
      );
    }
    assert.deepEqual(
      JSON.parse(injectComponentsVariables({}).COMPONENTS_CONFIG),
      {}
    );
  });

  it("retains name/tag selectors through parsing and runtime injection", () => {
    const components = {
      include: { names: ["search"], tags: ["public"] },
      exclude: { names: ["internal"], tags: ["experimental"] },
    };
    const parsed = configSchema.parse({ components });
    assert.deepEqual(parsed.components, components);
    assert.deepEqual(
      JSON.parse(injectComponentsVariables(parsed).COMPONENTS_CONFIG),
      components
    );
  });

  it("rejects malformed rules and misspelled selectors instead of silently allowing components", () => {
    for (const components of [
      false,
      null,
      [],
      { include: ["search"] },
      { exclude: { names: "internal" } },
      { include: { tags: [1] } },
      { exclude: { tags: [""] } },
      { exclude: { tag: ["internal"] } },
      { includes: { names: ["search"] } },
    ]) {
      assert.equal(
        configSchema.safeParse({ components }).success,
        false,
        JSON.stringify(components)
      );
    }
  });
});

describe("experimental tool schema inference", () => {
  it("requires an explicit boolean opt-in", () => {
    assert.equal(
      configSchema.parse({}).experimental?.inferToolSchemas,
      undefined
    );
    for (const enabled of [true, false]) {
      assert.equal(
        configSchema.parse({ experimental: { inferToolSchemas: enabled } })
          .experimental?.inferToolSchemas,
        enabled
      );
    }
    assert.equal(
      configSchema.safeParse({ experimental: { inferToolSchemas: "true" } })
        .success,
      false
    );
  });
});

describe("Cache hints config", () => {
  it("is optional and reaches the runtime injection", () => {
    assert.equal(configSchema.parse({}).cacheHints, undefined);
    assert.deepEqual(
      JSON.parse(injectCacheHintsVariables({}).CACHE_HINTS_CONFIG),
      {}
    );

    const cacheHints = {
      "tools/list": { ttlMs: 60_000, cacheScope: "public" as const },
      "resources/read": { ttlMs: 0 },
      "server/discover": { cacheScope: "private" as const },
    };
    const parsed = configSchema.parse({ cacheHints });
    assert.deepEqual(parsed.cacheHints, cacheHints);
    assert.deepEqual(
      JSON.parse(injectCacheHintsVariables(parsed).CACHE_HINTS_CONFIG),
      cacheHints
    );
  });

  it("rejects invalid hints and unknown methods", () => {
    for (const cacheHints of [
      { "tools/list": { ttlMs: -1 } },
      { "tools/list": { ttlMs: 1.5 } },
      { "tools/list": { cacheScope: "shared" } },
      { "tools/list": { ttl: 1000 } },
      { "tools/call": { ttlMs: 1000 } },
    ]) {
      assert.equal(configSchema.safeParse({ cacheHints }).success, false);
    }
  });
});
