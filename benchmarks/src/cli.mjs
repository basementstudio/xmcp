import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { describeEnvironment } from "./environment.mjs";
import { PROFILES, RUNTIME_LIMITS } from "./profiles.mjs";
import { createRandom, shuffle } from "./random.mjs";
import { renderReport } from "./report.mjs";
import { runCell } from "./run-cell.mjs";
import { summarize } from "./summarize.mjs";
import { prepareXmcpProject } from "./xmcp-project.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const resultsDir = join(root, "results");
const publishDir = join(
  root,
  "..",
  "apps",
  "website",
  "app",
  "benchmarks",
  "data"
);
const SCHEMA_VERSION = 1;
const DEFAULT_SEED = 20261217;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    profile: { type: "string", default: "full" },
    label: { type: "string" },
    seed: { type: "string" },
    "allow-node-mismatch": { type: "boolean", default: false },
  },
});

function sanitize(text) {
  return text.replaceAll(root, "<benchmarks>").replaceAll(homedir(), "~");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function buildCells(profile) {
  return profile.frameworks.flatMap((framework) =>
    profile.transports.flatMap((transport) =>
      profile.protocols.flatMap((protocol) =>
        profile.toolCounts.map((toolCount) => ({
          framework,
          transport,
          protocol,
          toolCount,
        }))
      )
    )
  );
}

async function run() {
  const profile = PROFILES[values.profile];
  if (!profile)
    fail(
      `Unknown profile "${values.profile}". Use: ${Object.keys(PROFILES).join(", ")}`
    );
  const environment = await describeEnvironment(root);
  if (!environment.runtime.nodeMatchesPin && !values["allow-node-mismatch"]) {
    fail(
      `Node ${environment.runtime.node} does not match the pinned ${environment.runtime.pinnedNode} in .nvmrc. Run "nvm use" or pass --allow-node-mismatch.`
    );
  }
  const seed = values.seed ? Number(values.seed) : DEFAULT_SEED;
  const label =
    values.label ??
    `${environment.machine.os}-${environment.machine.arch}${environment.machine.container ? "-container" : ""}`;
  const startedAt = new Date();

  const paths = {
    root,
    sdkServers: {
      stdio: join(root, "src", "servers", "sdk-stdio.mjs"),
      http: join(root, "src", "servers", "sdk-http.mjs"),
    },
    xmcpProjects: {},
  };
  if (profile.frameworks.includes("xmcp")) {
    for (const toolCount of profile.toolCounts) {
      console.error(`building xmcp project with ${toolCount} tools`);
      paths.xmcpProjects[toolCount] = await prepareXmcpProject({
        workDir: join(root, ".work"),
        toolCount,
        port: RUNTIME_LIMITS.httpPort,
        xmcpBin: join(root, "node_modules", "xmcp", "dist", "cli.js"),
      });
    }
  }

  const cells = buildCells(profile);
  const runs = [];
  for (let roundIndex = 0; roundIndex < profile.rounds; roundIndex++) {
    const random = createRandom(seed + roundIndex);
    const order = shuffle(cells, random);
    for (const [position, cell] of order.entries()) {
      const record = await runCell({
        cell,
        profile,
        limits: RUNTIME_LIMITS,
        paths,
        random,
        round: roundIndex + 1,
        position: position + 1,
      });
      runs.push(record);
      console.error(
        `round ${roundIndex + 1}/${profile.rounds} ${position + 1}/${order.length} ${cell.framework} ${cell.transport} ${cell.protocol} ${cell.toolCount} tools: ${record.valid ? "valid" : `rejected (${record.invalidReasons.join(", ")})`}`
      );
    }
  }

  const date = startedAt.toISOString().slice(0, 10);
  const result = {
    schemaVersion: SCHEMA_VERSION,
    id: `${date}-${label}-${values.profile}`,
    label,
    profileName: values.profile,
    command: `pnpm bench --profile ${values.profile}${values.seed ? ` --seed ${seed}` : ""}`,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    seed,
    profile,
    limits: RUNTIME_LIMITS,
    environment,
    runs,
  };
  result.summary = summarize(result);
  await mkdir(resultsDir, { recursive: true });
  const file = join(resultsDir, `${result.id}.json`);
  await writeFile(file, sanitize(`${JSON.stringify(result, null, 2)}\n`));
  console.log(renderReport(result));
  console.error(`\nwrote ${file}`);
}

async function latestResult() {
  const files = (await readdir(resultsDir))
    .filter((file) => file.endsWith(".json"))
    .sort();
  if (!files.length) fail("No results yet. Run pnpm bench first.");
  return join(resultsDir, files.at(-1));
}

async function loadResult(file) {
  const result = JSON.parse(
    await readFile(file ?? (await latestResult()), "utf8")
  );
  if (result.schemaVersion !== SCHEMA_VERSION)
    fail("Unsupported result schema version.");
  return result;
}

async function report() {
  console.log(renderReport(await loadResult(positionals[1])));
}

async function publish() {
  const result = await loadResult(positionals[1]);
  const problems = [];
  if (result.profileName !== "full")
    problems.push(`profile is "${result.profileName}", not "full"`);
  if (!result.environment.runtime.nodeMatchesPin)
    problems.push("Node version does not match .nvmrc");
  const current = await describeEnvironment(root);
  if (
    result.environment.inputs.harnessSha256 !== current.inputs.harnessSha256 ||
    result.environment.inputs.lockfileSha256 !== current.inputs.lockfileSha256
  )
    problems.push("the harness or lockfile changed since this run");
  const insufficient = result.summary.cells.filter(
    (cell) => cell.status !== "ok"
  );
  if (insufficient.length)
    problems.push(`${insufficient.length} cells have too few valid runs`);
  if (problems.length)
    fail(`Refusing to publish ${result.id}:\n- ${problems.join("\n- ")}`);
  await mkdir(publishDir, { recursive: true });
  const target = join(publishDir, `${result.id}.json`);
  await writeFile(target, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`published ${target}`);
}

const commands = { run, report, publish };
const command = commands[positionals[0]];
if (!command)
  fail(
    `Usage: node src/cli.mjs <${Object.keys(commands).join("|")}> [options]`
  );
await command();
