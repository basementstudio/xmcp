import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { toolDescription, toolName } from "./workload.mjs";

function toolSource(index) {
  return `import { z } from "zod";
import type { InferSchema, ToolMetadata } from "xmcp";

export const schema = {
  a: z.number().int(),
  b: z.number().int(),
};

export const metadata: ToolMetadata = {
  name: ${JSON.stringify(toolName(index))},
  description: ${JSON.stringify(toolDescription(index))},
  annotations: { readOnlyHint: true, idempotentHint: true },
};

export default async function handler({ a, b }: InferSchema<typeof schema>) {
  return { content: [{ type: "text" as const, text: String(a + b) }] };
}
`;
}

function configSource(port) {
  return `import type { XmcpConfig } from "xmcp";

const config: XmcpConfig = {
  http: { port: ${port}, host: "127.0.0.1", endpoint: "/mcp" },
  stdio: { silent: true },
  paths: { prompts: false, resources: false, skills: false, events: false },
  typescript: { skipTypeCheck: true },
};

export default config;
`;
}

const tsconfig = {
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "bundler",
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
  },
  include: ["src/**/*", "xmcp-env.d.ts"],
};

function runBuild(cwd, xmcpBin) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [xmcpBin, "build"], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, XMCP_TELEMETRY_DISABLED: "true" },
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`xmcp build failed in ${cwd}:\n${output}`))
    );
  });
}

export async function prepareXmcpProject({
  workDir,
  toolCount,
  port,
  xmcpBin,
}) {
  const projectDir = join(workDir, `xmcp-${toolCount}`);
  const sources = [
    configSource(port),
    ...Array.from({ length: toolCount }, (_, index) => toolSource(index)),
  ];
  const fingerprint = createHash("sha256")
    .update(sources.join("\n"))
    .update(await readFile(xmcpBin))
    .digest("hex");
  const stampPath = join(projectDir, ".bench-fingerprint");
  const isBuilt =
    existsSync(join(projectDir, "dist", "http.js")) &&
    existsSync(join(projectDir, "dist", "stdio.js")) &&
    existsSync(stampPath) &&
    (await readFile(stampPath, "utf8")) === fingerprint;
  if (isBuilt) return projectDir;

  await rm(projectDir, { recursive: true, force: true });
  await mkdir(join(projectDir, "src", "tools"), { recursive: true });
  await writeFile(
    join(projectDir, "package.json"),
    JSON.stringify(
      { name: `bench-xmcp-${toolCount}`, private: true, type: "module" },
      null,
      2
    )
  );
  await writeFile(
    join(projectDir, "tsconfig.json"),
    JSON.stringify(tsconfig, null, 2)
  );
  await writeFile(join(projectDir, "xmcp.config.ts"), sources[0]);
  await Promise.all(
    sources
      .slice(1)
      .map((source, index) =>
        writeFile(
          join(projectDir, "src", "tools", `${toolName(index)}.ts`),
          source
        )
      )
  );
  await runBuild(projectDir, xmcpBin);
  await writeFile(stampPath, fingerprint);
  return projectDir;
}
