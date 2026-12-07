import { compilerContext } from "./compiler-context";

/**
 * Generate a valid identifier from a file path for use in variable names.
 * Converts paths like "src/tools/hello.ts" to "src_tools_hello_ts"
 */
function pathToIdentifier(path: string): string {
  return path.replace(/[^a-zA-Z0-9]/g, "_");
}

export function generateImportCode(): string {
  const { skills } = compilerContext.getContext();

  // Skill files are embedded as data on every target: there is no module to
  // import, and Cloudflare Workers has no filesystem to read them from later.
  return `${generateModuleImportCode()}
${generateEventImportCode()}
export const skills = ${JSON.stringify(skills ?? [])};
`;
}

function generateEventImportCode(): string {
  const { eventPaths, platforms } = compilerContext.getContext();
  const paths = Array.from(eventPaths).map((p) => p.replace(/\\/g, "/"));

  if (platforms?.cloudflare) {
    const imports = paths.map(
      (path) => `import * as ${pathToIdentifier(path)} from "../${path}";`
    );
    const entries = paths.map(
      (path) => `"${path}": () => Promise.resolve(${pathToIdentifier(path)}),`
    );
    return `${imports.join("\n")}
export const events = {
${entries.join("\n")}
};`;
  }

  const entries = paths.map((path) => `"${path}": () => import("../${path}"),`);
  return `export const events = {
${entries.join("\n")}
};`;
}

function generateModuleImportCode(): string {
  const {
    toolPaths,
    promptPaths,
    resourcePaths,
    hasMiddleware,
    clientBundles,
    platforms,
    xmcpConfig,
  } = compilerContext.getContext();

  const isCloudflare = platforms?.cloudflare;
  const inferSchemas = !!xmcpConfig?.experimental?.inferToolSchemas;

  // For Cloudflare, use static imports to avoid code splitting.
  // For Node.js, use dynamic imports for lazy loading.
  if (isCloudflare) {
    return generateStaticImportCode(
      toolPaths,
      promptPaths,
      resourcePaths,
      hasMiddleware,
      clientBundles,
      inferSchemas
    );
  }

  return generateDynamicImportCode(
    toolPaths,
    promptPaths,
    resourcePaths,
    hasMiddleware,
    clientBundles,
    inferSchemas
  );
}

/**
 * Generate static imports for Cloudflare Workers.
 * This ensures all code is bundled into a single file without code splitting.
 */
function generateStaticImportCode(
  toolPaths: Set<string>,
  promptPaths: Set<string>,
  resourcePaths: Set<string>,
  hasMiddleware: boolean,
  clientBundles?: Map<string, string>,
  inferSchemas = false
): string {
  // Generate static import statements at the top
  const staticImports: string[] = inferSchemas
    ? ['import { withInferredSchema } from "./inferred-tools.js";']
    : [];
  const toolsEntries: string[] = [];
  const promptsEntries: string[] = [];
  const resourcesEntries: string[] = [];

  Array.from(toolPaths).forEach((p) => {
    const path = p.replace(/\\/g, "/");
    const relativePath = `../${path}`;
    const identifier = pathToIdentifier(path);
    staticImports.push(`import * as ${identifier} from "${relativePath}";`);
    toolsEntries.push(
      `"${path}": () => Promise.resolve(${inferSchemas ? `withInferredSchema(${identifier}, ${JSON.stringify(path)})` : identifier}),`
    );
  });

  Array.from(promptPaths).forEach((p) => {
    const path = p.replace(/\\/g, "/");
    const relativePath = `../${path}`;
    const identifier = pathToIdentifier(path);
    staticImports.push(`import * as ${identifier} from "${relativePath}";`);
    promptsEntries.push(`"${path}": () => Promise.resolve(${identifier}),`);
  });

  Array.from(resourcePaths).forEach((p) => {
    const path = p.replace(/\\/g, "/");
    const relativePath = `../${path}`;
    const identifier = pathToIdentifier(path);
    staticImports.push(`import * as ${identifier} from "${relativePath}";`);
    resourcesEntries.push(`"${path}": () => Promise.resolve(${identifier}),`);
  });

  let middlewareCode = "";
  if (hasMiddleware) {
    staticImports.push(`import * as _middleware from "../src/middleware.ts";`);
    middlewareCode = `export const middleware = () => Promise.resolve(_middleware);`;
  }

  // Generate client bundles mapping (empty object if none)
  const clientBundlesEntries =
    clientBundles && clientBundles.size > 0
      ? Array.from(clientBundles)
          .map(([toolName, bundlePath]) => `  "${toolName}": "${bundlePath}",`)
          .join("\n")
      : "";

  return `${staticImports.join("\n")}

export const tools = {
${toolsEntries.join("\n")}
};

export const prompts = {
${promptsEntries.join("\n")}
};

export const resources = {
${resourcesEntries.join("\n")}
};

export const clientBundles = {
${clientBundlesEntries}
};

${middlewareCode}
`;
}

/**
 * Generate dynamic imports for Node.js environments.
 * Uses lazy loading for better startup performance.
 */
function generateDynamicImportCode(
  toolPaths: Set<string>,
  promptPaths: Set<string>,
  resourcePaths: Set<string>,
  hasMiddleware: boolean,
  clientBundles?: Map<string, string>,
  inferSchemas = false
): string {
  const importToolsCode = Array.from(toolPaths)
    .map((p) => {
      const path = p.replace(/\\/g, "/");
      const relativePath = `../${path}`;
      return `"${path}": () => import("${relativePath}")${inferSchemas ? `.then(tool => withInferredSchema(tool, ${JSON.stringify(path)}))` : ""},`;
    })
    .join("\n");

  const importPromptsCode = Array.from(promptPaths)
    .map((p) => {
      const path = p.replace(/\\/g, "/");
      const relativePath = `../${path}`;
      return `"${path}": () => import("${relativePath}"),`;
    })
    .join("\n");

  const importResourcesCode = Array.from(resourcePaths)
    .map((p) => {
      const path = p.replace(/\\/g, "/");
      const relativePath = `../${path}`;
      return `"${path}": () => import("${relativePath}"),`;
    })
    .join("\n");

  const importMiddlewareCode = hasMiddleware
    ? `export const middleware = () => import("../src/middleware.ts");`
    : "";

  // Generate client bundles mapping (empty object if none)
  const clientBundlesEntries =
    clientBundles && clientBundles.size > 0
      ? Array.from(clientBundles)
          .map(([toolName, bundlePath]) => `  "${toolName}": "${bundlePath}",`)
          .join("\n")
      : "";

  return `${inferSchemas ? 'import { withInferredSchema } from "./inferred-tools.js";' : ""}
export const tools = {
${importToolsCode}
};

export const prompts = {
${importPromptsCode}
};

export const resources = {
${importResourcesCode}
};

export const clientBundles = {
${clientBundlesEntries}
};

${importMiddlewareCode}
`;
}
