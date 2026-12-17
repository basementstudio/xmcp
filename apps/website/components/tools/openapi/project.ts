import type { OpenApiTool } from "../../../../../packages/cli/src/utils/openapi";
import { version as xmcpVersion } from "../../../../../packages/xmcp/package.json";
import { version as compilerVersion } from "../../../../../packages/compiler/package.json";
import tsconfig from "../../../../../examples/openapi-import/tsconfig.json";

const manifest = {
  name: "openapi-mcp",
  private: true,
  type: "module",
  scripts: { build: "xmcp build", start: "node dist/http.js" },
  dependencies: { xmcp: xmcpVersion, zod: "4.6.7" },
  devDependencies: {
    "@xmcp-dev/compiler": compilerVersion,
    "@types/node": "22.20.5",
    typescript: "5.9.3",
  },
};

const config = `import type { XmcpConfig } from "xmcp";

export default {
  http: true,
  paths: { prompts: false, resources: false },
} satisfies XmcpConfig;
`;

export function projectFiles(tools: OpenApiTool[]) {
  return [
    ...tools.map(({ name, content }) => ({
      path: `src/tools/${name}.ts`,
      content,
    })),
    { path: "package.json", content: JSON.stringify(manifest, null, 2) + "\n" },
    {
      path: "tsconfig.json",
      content: JSON.stringify(tsconfig, null, 2) + "\n",
    },
    { path: "xmcp.config.ts", content: config },
  ];
}

const encoder = new TextEncoder();
const blockSize = 512;

function tarEntry(path: string, content: string, type = "0") {
  const data = encoder.encode(content);
  const header = new Uint8Array(blockSize);
  const write = (offset: number, text: string) =>
    header.set(encoder.encode(text), offset);
  write(0, path);
  write(100, "0000644\0" + "0000000\0" + "0000000\0");
  write(124, data.length.toString(8).padStart(11, "0"));
  write(136, "00000000000");
  write(148, "        ");
  write(156, type);
  write(257, "ustar\0" + "00");
  const checksum = header.reduce((sum, byte) => sum + byte, 0);
  write(148, checksum.toString(8).padStart(6, "0") + "\0 ");
  return [
    header,
    data,
    new Uint8Array((blockSize - (data.length % blockSize)) % blockSize),
  ];
}

export function projectArchive(files: ReturnType<typeof projectFiles>) {
  const parts: BlobPart[] = [];
  for (const file of files) {
    const path = "openapi-mcp/" + file.path;
    if (path.length > 100) {
      const record = ` path=${path}\n`;
      parts.push(
        ...tarEntry("PaxHeader", `${record.length + 3}${record}`, "x")
      );
    }
    parts.push(...tarEntry(path.slice(0, 100), file.content));
  }
  return new Blob([...parts, new Uint8Array(blockSize * 2)], {
    type: "application/x-tar",
  });
}
