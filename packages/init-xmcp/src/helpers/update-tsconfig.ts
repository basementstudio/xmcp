import path from "path";
import fs from "fs-extra";
import chalk from "chalk";
import ts from "typescript";
import { readTsConfigFile } from "../utils/read-config-file.js";

type TsConfig = {
  compilerOptions?: Record<string, any>;
  include?: string[] | string;
  [key: string]: any;
};

/**
 * spells out what TypeScript compiles while the config itself has no `include`
 */
function getDefaultInclude(tsconfig: TsConfig, tsconfigPath: string): string[] {
  const projectRoot = path.dirname(tsconfigPath);
  const { raw, fileNames } = ts.parseJsonConfigFileContent(
    tsconfig,
    ts.sys,
    projectRoot,
    undefined,
    tsconfigPath
  );

  // `raw` also has what the config inherits through `extends`
  if (raw.include) {
    return raw.include;
  }
  if (raw.files) {
    return [];
  }

  // Otherwise it compiles the whole project: one entry per file or folder in its root
  const entries = new Set(
    fileNames.map((file) => {
      const [name, ...rest] = path.relative(projectRoot, file).split(path.sep);
      return rest.length > 0 ? `${name}/**/*` : name;
    })
  );
  // Not the files of xmcp: with its config the output of src/ moves to dist/src/
  entries.delete("xmcp.config.ts");
  entries.delete("xmcp-env.d.ts");

  return entries.size > 0 ? [...entries] : ["src/**/*"];
}

/**
 * updates the tsconfig.json file to include the @xmcp/* alias for accessing the handler
 * @param projectRoot - The root directory of the project
 * @returns void
 */
export function updateTsConfig(projectRoot: string) {
  const tsconfigPath = path.join(projectRoot, "tsconfig.json");

  let tsconfig: TsConfig | undefined;
  try {
    tsconfig = readTsConfigFile(tsconfigPath);
  } catch (error) {
    console.log(
      chalk.yellow(
        `Failed to parse tsconfig.json: ${error instanceof Error ? error.message : "Unknown error"}`
      )
    );
    return;
  }

  if (!tsconfig) {
    console.log(
      chalk.yellow("No tsconfig.json file found - skipping alias configuration")
    );
    return;
  }

  const compilerOptions =
    tsconfig.compilerOptions && typeof tsconfig.compilerOptions === "object"
      ? tsconfig.compilerOptions
      : {};

  const paths =
    compilerOptions.paths && typeof compilerOptions.paths === "object"
      ? compilerOptions.paths
      : {};

  const updatedTsconfig: TsConfig = {
    ...tsconfig,
    compilerOptions: {
      ...compilerOptions,
      paths: {
        ...paths,
        "@xmcp/*": ["./.xmcp/*"],
      },
    },
  };

  // An `include` with only xmcp-env.d.ts would leave the project out of its own build
  const includeEntries = Array.isArray(tsconfig.include)
    ? tsconfig.include
    : tsconfig.include
      ? [tsconfig.include]
      : getDefaultInclude(tsconfig, tsconfigPath);

  if (!includeEntries.includes("xmcp-env.d.ts")) {
    updatedTsconfig.include = [...includeEntries, "xmcp-env.d.ts"];
  } else if (tsconfig.include) {
    updatedTsconfig.include = tsconfig.include;
  }

  fs.writeJsonSync(tsconfigPath, updatedTsconfig, { spaces: 2 });
}
