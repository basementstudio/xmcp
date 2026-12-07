import { isFetchAdapter } from "./runtime-target";
import { rspack } from "@rspack/core";
import { getRspackConfig } from "./get-bundler-config";
import chalk from "chalk";
import { getConfig } from "./parse-xmcp-config";
import { generateImportCode } from "./generate-import-code";
import {
  generateToolsExportCode,
  generateToolsTypesCode,
} from "./generate-tools-code";
import fs from "fs";
import { rootFolder, runtimeFolderPath } from "@/utils/constants";
import { createFolder } from "@/utils/fs-utils";
import path from "path";
import { deleteSync } from "del";
import dotenv from "dotenv";
import { generateEnvCode } from "./generate-env-code";
import { Watcher } from "@/utils/file-watcher";
import { onFirstBuild } from "./on-first-build";
import { greenCheck, yellowArrow } from "@/utils/cli-icons";
import {
  telemetry,
  TelemetryEventName,
  TransportType,
  AdapterType,
  ErrorPhase,
} from "../telemetry";
import { isReactFile } from "@/utils/is-react-file";
import { compilerContext } from "./compiler-context";
import { startHttpServer } from "./start-http-server";
import {
  logBuildFailure,
  logBuildSuccess,
  logDevStarted,
  toBundlerErrorType,
  toErrorType,
  type CompilerCommand,
} from "./build-telemetry";
import {
  collectFeatures,
  detectPackageManager,
  getDeployTarget,
} from "./telemetry-traits";
import { isValidPath } from "@/utils/path-validation";
import {
  getResolvedPathsConfig,
  type XmcpConfigOutputSchema,
} from "@/runtime-config";
import { pathToToolName } from "./utils/path-utils";
import {
  ClientTranspileError,
  transpileClientComponent,
} from "./client/transpile";
import { buildCloudflareOutput } from "../platforms/build-cloudflare-output";
import { addWatchedPath, removeWatchedPath } from "./watcher-recovery";
import {
  compileSkills,
  SKILL_FILE_NAME,
  SkillValidationError,
} from "./skills/compile-skills";
const { version: COMPILER_VERSION } = require("../../package.json");
dotenv.config();

export type CompilerMode = "development" | "production";

export interface CompileOptions {
  onBuild?: () => void;
}

export async function compile({ onBuild }: CompileOptions = {}) {
  const {
    mode,
    toolPaths,
    promptPaths,
    resourcePaths,
    eventPaths,
    skillPaths,
    platforms,
  } = compilerContext.getContext();
  const startTime = Date.now();
  let compilerStarted = false;

  const command: CompilerCommand = mode === "development" ? "dev" : "build";
  const environmentTelemetry = {
    nodeVersion: process.version,
    xmcpVersion: COMPILER_VERSION as string,
    command,
    packageManager: detectPackageManager(),
    deployTarget: getDeployTarget(platforms),
  };

  const xmcpConfig = await getConfig().catch((error: unknown) => {
    if (mode === "production") {
      logBuildFailure({
        ...environmentTelemetry,
        duration: Date.now() - startTime,
        toolsCount: 0,
        reactToolsCount: 0,
        promptsCount: 0,
        resourcesCount: 0,
        errorPhase: ErrorPhase.CONFIG,
        errorType: toErrorType(
          error instanceof Error ? error.constructor.name : undefined
        ),
      });
    }
    throw error;
  });
  compilerContext.setContext({
    xmcpConfig: xmcpConfig,
  });
  const staleImportErrorSuppressions = new Map<string, number>();
  let bundlerConfig = getRspackConfig(xmcpConfig);
  let lastRestartedBuildHash: string | null = null;
  let restartInFlight: Promise<void> | null = null;

  const restartHttpServerSafely = async () => {
    if (restartInFlight) {
      return restartInFlight;
    }

    restartInFlight = (async () => {
      await startHttpServer();
    })();

    try {
      await restartInFlight;
    } finally {
      restartInFlight = null;
    }
  };

  if (xmcpConfig.bundler) {
    bundlerConfig = xmcpConfig.bundler(bundlerConfig);
  }

  const watcher = new Watcher({
    // keep the watcher running on dev mode after "onReady"
    persistent: mode === "development",
    ignored: /(^|[\/\\])\../,
    ignoreInitial: false,
  });

  // handle tools
  let toolsPath = isValidPath(
    getResolvedPathsConfig(xmcpConfig).tools,
    "tools"
  );

  // handle tools
  if (toolsPath) {
    watcher.watch(`${toolsPath}/**/*.{ts,tsx}`, {
      onAdd: async (filePath) => {
        addWatchedPath(toolPaths, filePath);
        if (compilerStarted) {
          await generateCode();
        }
      },
      onUnlink: async (filePath) => {
        removeWatchedPath(toolPaths, filePath);
        if (compilerStarted) {
          await generateCode();
        }
      },
      onChange: async () => {
        if (compilerStarted) {
          await generateCode();
        }
      },
    });
  }

  // handle prompts
  let promptsPath = isValidPath(
    getResolvedPathsConfig(xmcpConfig).prompts,
    "prompts"
  );

  // handle prompts
  if (promptsPath) {
    watcher.watch(`${promptsPath}/**/*.{ts,tsx}`, {
      onAdd: async (filePath) => {
        addWatchedPath(promptPaths, filePath);
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
      onChange: async () => {
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
      onUnlink: async (filePath) => {
        removeWatchedPath(promptPaths, filePath);
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
    });
  }

  // handle resources
  let resourcesPath = isValidPath(
    getResolvedPathsConfig(xmcpConfig).resources,
    "resources"
  );

  // handle resources
  if (resourcesPath) {
    watcher.watch(`${resourcesPath}/**/*.{ts,tsx}`, {
      onAdd: async (filePath) => {
        addWatchedPath(resourcePaths, filePath);
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
      onChange: async () => {
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
      onUnlink: async (filePath) => {
        removeWatchedPath(resourcePaths, filePath);
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
    });
  }

  const configuredEventsPath = getResolvedPathsConfig(xmcpConfig).events;
  const eventsPath =
    typeof xmcpConfig.paths?.events === "string"
      ? isValidPath(configuredEventsPath, "events")
      : (configuredEventsPath ?? undefined);

  if (eventsPath) {
    watcher.watch(`${eventsPath}/**/*.{ts,tsx}`, {
      onAdd: async (filePath) => {
        addWatchedPath(eventPaths, filePath);
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
      onChange: async () => {
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
      onUnlink: async (filePath) => {
        removeWatchedPath(eventPaths, filePath);
        if (compilerStarted) {
          await generateCode({ rebuildClientBundles: false });
        }
      },
    });
  }

  // handle skills
  // The default skills directory is optional, so projects without skills
  // build unchanged. Only an explicitly configured path has to exist.
  const configuredSkillsPath = getResolvedPathsConfig(xmcpConfig).skills;
  const skillsPath = hasExplicitSkillsPath(xmcpConfig)
    ? isValidPath(configuredSkillsPath, "skills")
    : (configuredSkillsPath ?? undefined);

  if (skillsPath) {
    compilerContext.setContext({ skillsPath });
    const regenerateSkills = async () => {
      if (compilerStarted) {
        await generateCode({
          rebuildClientBundles: false,
          rebuildSkills: true,
        });
      }
    };
    // Skills are plain files of any type, not modules.
    watcher.watch(`${skillsPath}/**/*`, {
      onAdd: async (filePath) => {
        addWatchedPath(skillPaths, filePath);
        await regenerateSkills();
      },
      onChange: regenerateSkills,
      onUnlink: async (filePath) => {
        removeWatchedPath(skillPaths, filePath);
        await regenerateSkills();
      },
    });
  }

  // Every transport loads the named MCP middleware export. Adapters continue
  // to leave the default HTTP middleware export to their host application.
  watcher.watch("./src/middleware.ts", {
    onAdd: async () => {
      compilerContext.setContext({
        hasMiddleware: true,
      });
      if (compilerStarted) {
        await generateCode();
      }
    },
    onUnlink: async () => {
      compilerContext.setContext({
        hasMiddleware: false,
      });
      if (compilerStarted) {
        await generateCode();
      }
    },
  });

  // start compiler
  watcher.onReady(async () => {
    let firstBuild = true;
    compilerStarted = true;

    // Host servers start alongside the watcher after an initial adapter build.
    // Keep that output importable until the first development compilation emits
    // its replacement; deleting it here races fast hosts such as Hono on Node.
    if (
      mode === "development" &&
      isFetchAdapter(xmcpConfig) &&
      fs.existsSync(runtimeFolderPath)
    ) {
      for (const entry of fs.readdirSync(runtimeFolderPath)) {
        if (entry !== "adapter")
          deleteSync(path.join(runtimeFolderPath, entry));
      }
    } else {
      deleteSync(runtimeFolderPath);
    }
    createFolder(runtimeFolderPath);

    const collectBaseTelemetryData = (duration: number) => {
      const reactToolsCount = Array.from(toolPaths).filter(isReactFile).length;

      return {
        ...environmentTelemetry,
        duration,
        toolsCount: toolPaths.size,
        reactToolsCount,
        promptsCount: promptPaths.size,
        resourcesCount: resourcePaths.size,
        transport: xmcpConfig.http ? TransportType.HTTP : TransportType.STDIO,
        adapter: xmcpConfig.experimental?.adapter
          ? (xmcpConfig.experimental.adapter as AdapterType)
          : AdapterType.NONE,
        features: collectFeatures(
          xmcpConfig,
          compilerContext.getContext().hasMiddleware
        ),
      };
    };

    // Generate all code (including client bundles) BEFORE bundler runs
    await generateCode().catch((error: unknown) => {
      if (mode === "production") {
        logBuildFailure({
          ...collectBaseTelemetryData(Date.now() - startTime),
          errorPhase:
            error instanceof ClientTranspileError
              ? ErrorPhase.TRANSPILE
              : ErrorPhase.COMPILE,
          errorType: toErrorType(
            error instanceof Error ? error.constructor.name : undefined
          ),
        });
      }
      throw error;
    });

    rspack(bundlerConfig, async (err, stats) => {
      // Track compilation time
      let compilationTime: number;
      if (stats?.endTime && stats?.startTime) {
        compilationTime = stats.endTime - stats.startTime;
      } else {
        compilationTime = Date.now() - startTime;
      }

      const getOutputSize = () => {
        let outputSize = 0;
        try {
          const distPath = path.join(process.cwd(), "dist");
          if (fs.existsSync(distPath)) {
            const files = fs.readdirSync(distPath);
            files.forEach((file) => {
              const filePath = path.join(distPath, file);
              const stat = fs.statSync(filePath);
              if (stat.isFile()) {
                outputSize += stat.size;
              }
            });
          }
        } catch (e) {
          // Ignore errors getting output size
        }
        return outputSize;
      };

      // Handle errors
      if (err || stats?.hasErrors()) {
        if (err) {
          console.error(err);
        }
        if (stats?.hasErrors()) {
          const statsJson = stats.toJson({
            all: false,
            errors: true,
            warnings: false,
          });
          const hasOnlyStaleImportMapError =
            mode === "development" &&
            !!statsJson.errors?.length &&
            statsJson.errors.every((error) => {
              const message =
                typeof error.message === "string" ? error.message : "";
              const moduleName =
                typeof error.moduleName === "string" ? error.moduleName : "";
              return (
                (message.includes("Module not found") ||
                  message.includes("Can't resolve")) &&
                (message.includes(".xmcp/import-map.js") ||
                  moduleName.includes(".xmcp/import-map.js"))
              );
            });

          if (hasOnlyStaleImportMapError) {
            const staleErrors = statsJson.errors ?? [];
            const staleSignature = staleErrors
              .map((error) =>
                typeof error.message === "string" ? error.message : "unknown"
              )
              .sort()
              .join("|");
            const staleCount =
              (staleImportErrorSuppressions.get(staleSignature) ?? 0) + 1;
            staleImportErrorSuppressions.set(staleSignature, staleCount);

            if (staleCount === 1) {
              return;
            }
          }

          console.error(
            stats.toString({
              colors: true,
              chunks: false,
            })
          );
        }

        // Track failed build (only in production)
        if (mode === "production") {
          process.exitCode = 1;
          const statsJson = stats?.toJson({
            all: false,
            errors: true,
            warnings: false,
          });
          logBuildFailure({
            ...collectBaseTelemetryData(compilationTime),
            errorPhase: ErrorPhase.WEBPACK,
            errorType: err
              ? toErrorType(err.constructor?.name)
              : toBundlerErrorType(statsJson?.errors?.[0]),
          });
        }

        return;
      }

      // Build succeeded
      staleImportErrorSuppressions.clear();
      if (firstBuild) {
        onFirstBuild(xmcpConfig);
      } else {
        // on dev mode, bundler will recompile the code, so we need to start the http server after the first one
        if (
          mode === "development" &&
          xmcpConfig["http"] &&
          !xmcpConfig.experimental?.adapter
        ) {
          const currentBuildHash =
            typeof stats?.hash === "string" ? stats.hash : null;
          const shouldRestart =
            currentBuildHash === null
              ? lastRestartedBuildHash === null
              : currentBuildHash !== lastRestartedBuildHash;

          if (shouldRestart) {
            lastRestartedBuildHash = currentBuildHash;
            await restartHttpServerSafely();
          }
        }
      }

      if (
        mode === "development" &&
        platforms.cloudflare &&
        !isFetchAdapter(xmcpConfig)
      ) {
        try {
          await buildCloudflareOutput({ log: firstBuild });
        } catch (error) {
          console.error(
            chalk.red("❌ Failed to sync Cloudflare Workers output:"),
            error
          );
        }
      }

      if (mode === "production") {
        logBuildSuccess({
          ...collectBaseTelemetryData(compilationTime),
          outputSize: getOutputSize(),
        });
      } else if (firstBuild) {
        logDevStarted(collectBaseTelemetryData(compilationTime));
      }

      // user defined callback should fire after every successful build
      onBuild?.();

      // Choose color based on compilation time
      let timeColor = (str: string) => str;
      if (mode === "development") {
        if (compilationTime > 1000) {
          timeColor = chalk.bold.red;
        } else if (compilationTime > 500) {
          timeColor = chalk.bold.yellow;
        }
      }

      console.log(
        `${greenCheck} Compiled in ${timeColor(`${compilationTime}ms`)}`
      );

      firstBuild = false;
      // Compiler callback ends
    });
  });
}

/**
 * Builds client bundles for all React tool components (.tsx files)
 * Returns a map of tool names to their bundle paths
 */
async function buildClientBundles(): Promise<Map<string, string> | undefined> {
  const { toolPaths } = compilerContext.getContext();
  const reactToolPaths = Array.from(toolPaths).filter((toolPath) =>
    toolPath.endsWith(".tsx")
  );

  if (reactToolPaths.length === 0) {
    return undefined;
  }

  const entries = new Map<string, string>();
  const clientBundles = new Map<string, string>();

  const outputDir = "dist/client";

  for (const reactToolPath of reactToolPaths) {
    const toolName = pathToToolName(reactToolPath);
    const bundlePath = `${outputDir}/${toolName}.bundle.js`;

    entries.set(toolName, reactToolPath);
    clientBundles.set(toolName, bundlePath);
  }

  await transpileClientComponent(entries, outputDir);

  return clientBundles;
}

/**
 * Generates all runtime code and builds client bundles if needed
 * This centralizes all code generation logic including client bundle building
 */
async function generateCode({
  rebuildClientBundles = true,
  rebuildSkills = false,
}: {
  rebuildClientBundles?: boolean;
  rebuildSkills?: boolean;
} = {}) {
  if (rebuildSkills || compilerContext.getContext().skills === undefined) {
    compilerContext.setContext({ skills: buildSkills() });
  }

  const { clientBundles: currentClientBundles } = compilerContext.getContext();
  const clientBundles =
    rebuildClientBundles || currentClientBundles === undefined
      ? await buildClientBundles()
      : currentClientBundles;

  // Store in context for import map generation
  compilerContext.setContext({ clientBundles });

  // Generate import map code (includes client bundles)
  const fileContent = generateImportCode();
  writeFileIfChanged(
    path.join(runtimeFolderPath, "import-map.js"),
    fileContent
  );

  // Generate runtime exports for global access
  const runtimeExportsCode = generateEnvCode();
  const envFilePath = path.join(rootFolder, "xmcp-env.d.ts");
  writeFileIfChanged(envFilePath, runtimeExportsCode);

  // only generating tools files for nextjs adapter mode
  const { xmcpConfig } = compilerContext.getContext();
  if (xmcpConfig?.experimental?.adapter === "nextjs") {
    const toolsCode = generateToolsExportCode();
    writeFileIfChanged(path.join(runtimeFolderPath, "tools.js"), toolsCode);
    const typesCode = generateToolsTypesCode();
    writeFileIfChanged(path.join(runtimeFolderPath, "tools.d.ts"), typesCode);
  }
}

/**
 * Compiles the skills directory. An invalid skill fails a production build;
 * in development the last valid skills keep being served until it is fixed.
 */
function buildSkills() {
  const { mode, skillsPath, skillPaths, skills, xmcpConfig } =
    compilerContext.getContext();
  if (!skillsPath) return [];

  const nonSkillEntries: string[] = [];
  try {
    const compiledSkills = compileSkills(
      skillsPath,
      skillPaths,
      process.cwd(),
      hasExplicitSkillsPath(xmcpConfig)
        ? undefined
        : (entry) => nonSkillEntries.push(entry)
    );
    warnAboutNonSkillEntries(skillsPath, nonSkillEntries);
    return compiledSkills;
  } catch (error) {
    if (mode === "production") {
      if (!(error instanceof SkillValidationError)) throw error;
      console.error(chalk.red.bold(error.message));
      process.exit(1);
    }
    // A file removed between its watcher event and this read is not an
    // error: its own unlink event compiles the skills again.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(
        chalk.red.bold(error instanceof Error ? error.message : String(error))
      );
    }
    return skills ?? [];
  }
}

function hasExplicitSkillsPath(xmcpConfig?: XmcpConfigOutputSchema) {
  return typeof xmcpConfig?.paths?.skills === "string";
}

function warnAboutNonSkillEntries(skillsPath: string, entries: string[]) {
  if (entries.length === 0) return;
  console.warn(
    `${yellowArrow} Skipped what is not a skill in ${skillsPath} (a skill is a directory with a ${SKILL_FILE_NAME}):
${entries.map((entry) => `  - ${entry}`).join("\n")}
  Move skills to ${skillsPath}/<skill-name>/${SKILL_FILE_NAME}, or set paths.skills to false in xmcp.config.ts if this directory is not for skills.`
  );
}

function writeFileIfChanged(filePath: string, content: string) {
  if (fs.existsSync(filePath)) {
    const currentContent = fs.readFileSync(filePath, "utf8");
    if (currentContent === content) {
      return;
    }
  }
  fs.writeFileSync(filePath, content);
}
