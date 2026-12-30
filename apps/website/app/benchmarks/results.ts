import fs from "node:fs";
import path from "node:path";

export const heading = "xmcp and official MCP SDK benchmarks";
export const description =
  "Reproducible startup, tool registration, latency, throughput and memory measurements for xmcp and the official MCP TypeScript SDK, with raw data and the command to rerun them.";
export const RERUN_COMMAND =
  "pnpm --dir benchmarks install --frozen-lockfile && pnpm --dir benchmarks bench";
export const CONTAINER_COMMAND = "pnpm --dir benchmarks bench:container";
export const SOURCE_URL =
  "https://github.com/basementstudio/xmcp/tree/main/benchmarks";
export const DATA_SOURCE_URL =
  "https://github.com/basementstudio/xmcp/tree/main/apps/website/app/benchmarks/data";
export const RAW_DATA_PATH = "/benchmarks/results.json";

export type Spread = {
  n: number;
  median: number;
  min: number;
  max: number;
  cvPercent: number | null;
};

type WarmSummary = {
  concurrency: number;
  latencyP50Ms: Spread | null;
  latencyP99Ms: Spread | null;
  throughputRps: Spread | null;
  peakRssKb: Spread | null;
  serverCpuMsPerRequest: Spread | null;
};

export type CellSummary = {
  framework: Framework;
  transport: "stdio" | "http";
  protocol: string;
  toolCount: number;
  runs: number;
  validRuns: number;
  status: "ok" | "insufficient";
  invalidReasons: string[];
  measuredRequestsPerRun: number;
  cold: { readyMs: Spread | null; idleRssKb: Spread | null };
  toolsListP50Ms: Spread | null;
  warm: WarmSummary[];
};

export type Comparison = {
  transport: string;
  protocol: string;
  toolCount: number;
  concurrency: number | null;
  metric: MetricKey;
  xmcpMedian: number;
  sdkMedian: number;
  ratio: number | null;
  separated: boolean;
};

export type BenchmarkResult = {
  schemaVersion: number;
  id: string;
  label: string;
  profileName: string;
  command: string;
  startedAt: string;
  finishedAt: string;
  seed: number;
  profile: {
    rounds: number;
    minValidRuns: number;
    frameworks: Framework[];
    transports: string[];
    protocols: string[];
    toolCounts: number[];
    concurrency: number[];
    warmupRequests: number;
    measuredRequests: number;
    listRequests: number;
  };
  limits: {
    readinessTimeoutMs: number;
    readinessPollIntervalMs: number;
    memorySampleIntervalMs: number;
  };
  environment: {
    machine: {
      os: string;
      osRelease: string;
      arch: string;
      cpuModel: string | null;
      logicalCpus: number;
      memoryGb: number;
      container: boolean;
    };
    runtime: { node: string };
    packages: Record<string, string>;
    inputs: {
      lockfileSha256: string;
      harnessSha256: string;
      git: { commit: string | null };
    };
  };
  runs: { valid: boolean }[];
  summary: { cells: CellSummary[]; comparisons: Comparison[] };
};

export type Framework = "xmcp" | "sdk";

export type MetricKey =
  | "readyMs"
  | "idleRssKb"
  | "toolsListP50Ms"
  | "latencyP50Ms"
  | "latencyP99Ms"
  | "throughputRps"
  | "peakRssKb"
  | "serverCpuMsPerRequest";

export const METRIC_LABELS: Record<MetricKey, string> = {
  readyMs: "Startup to first tools/list (ms)",
  idleRssKb: "Idle RSS (MB)",
  toolsListP50Ms: "Warm tools/list p50 (ms)",
  latencyP50Ms: "Call latency p50 (ms)",
  latencyP99Ms: "Call latency p99 (ms)",
  throughputRps: "Throughput (calls/s)",
  peakRssKb: "Peak RSS under load (MB)",
  serverCpuMsPerRequest: "Server CPU per call (ms)",
};

const dataDirectory = path.join(process.cwd(), "app", "benchmarks", "data");

export function getBenchmarkResults(): BenchmarkResult[] {
  if (!fs.existsSync(dataDirectory)) return [];
  return fs
    .readdirSync(dataDirectory)
    .filter((file) => file.endsWith(".json"))
    .map(
      (file) =>
        JSON.parse(
          fs.readFileSync(path.join(dataDirectory, file), "utf8")
        ) as BenchmarkResult
    )
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt));
}

export function frameworkName(result: BenchmarkResult, framework: Framework) {
  return framework === "xmcp"
    ? `xmcp ${result.environment.packages.xmcp}`
    : `Official SDK ${result.environment.packages["@modelcontextprotocol/server"]}`;
}

export function transportName(transport: string) {
  return transport === "stdio" ? "STDIO" : "Stateless HTTP";
}

function formatNumber(value: number, unit: "ms" | "kb" | "rps") {
  if (unit === "kb") return String(Math.round(value / 1024));
  if (unit === "rps") return Math.round(value).toLocaleString("en-US");
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

export function formatSpread(
  stats: Spread | null,
  unit: "ms" | "kb" | "rps"
): string {
  if (!stats) return "n/a";
  return `${formatNumber(stats.median, unit)} (${formatNumber(stats.min, unit)}–${formatNumber(stats.max, unit)})`;
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function describeMachine(result: BenchmarkResult) {
  const { machine, runtime } = result.environment;
  const system = machine.os === "darwin" ? "macOS" : machine.os;
  return `${system} ${machine.osRelease} ${machine.arch}${machine.container ? " (container)" : ""}, ${machine.cpuModel ?? "unknown CPU"}, ${machine.logicalCpus} logical CPUs, ${machine.memoryGb} GB RAM, Node.js ${runtime.node}`;
}

export function validRunCount(result: BenchmarkResult) {
  return result.runs.filter((run) => run.valid).length;
}

export function warmRows(result: BenchmarkResult, transport: string) {
  return result.summary.cells
    .filter((cell) => cell.transport === transport)
    .flatMap((cell) => cell.warm.map((phase) => ({ cell, phase })))
    .sort(
      (left, right) =>
        result.profile.protocols.indexOf(left.cell.protocol) -
          result.profile.protocols.indexOf(right.cell.protocol) ||
        left.cell.toolCount - right.cell.toolCount ||
        left.phase.concurrency - right.phase.concurrency ||
        result.profile.frameworks.indexOf(left.cell.framework) -
          result.profile.frameworks.indexOf(right.cell.framework)
    );
}

export type ReproducedDifference = {
  key: string;
  metric: MetricKey;
  transport: string;
  protocol: string;
  toolCount: number;
  concurrency: number | null;
  ratios: { id: string; ratio: number }[];
};

function comparisonKey(row: Comparison) {
  return [
    row.metric,
    row.transport,
    row.protocol,
    row.toolCount,
    row.concurrency ?? "cold",
  ].join("|");
}

export function getReproducedDifferences(
  results: BenchmarkResult[]
): ReproducedDifference[] {
  if (results.length < 2) return [];
  const [first, ...rest] = results;
  return first.summary.comparisons.flatMap((row) => {
    const key = comparisonKey(row);
    const matches = [
      row,
      ...rest.map((result) =>
        result.summary.comparisons.find((other) => comparisonKey(other) === key)
      ),
    ];
    const ratios = matches.map((match) => match?.ratio ?? null);
    const reproduced =
      matches.every((match) => match?.separated) &&
      (ratios.every((ratio) => ratio !== null && ratio < 1) ||
        ratios.every((ratio) => ratio !== null && ratio > 1));
    if (!reproduced) return [];
    return [
      {
        key,
        metric: row.metric,
        transport: row.transport,
        protocol: row.protocol,
        toolCount: row.toolCount,
        concurrency: row.concurrency,
        ratios: results.map((result, index) => ({
          id: result.id,
          ratio: ratios[index] as number,
        })),
      },
    ];
  });
}

export function loadLabel(difference: ReproducedDifference) {
  if (difference.concurrency !== null)
    return `${difference.concurrency} in flight`;
  return difference.metric === "toolsListP50Ms"
    ? "1 in flight, after startup"
    : "Cold start";
}

export function comparedMetricCount(results: BenchmarkResult[]) {
  return results[0]?.summary.comparisons.length ?? 0;
}

export function methodology(result: BenchmarkResult) {
  const { profile, limits } = result;
  return [
    `Each framework serves ${profile.toolCounts.join(", ")} equivalent tools. Every tool takes two integers, validates them with zod 4, and returns their sum as one text block. xmcp tools are generated as files and built with xmcp build; the SDK baseline registers the same tools with McpServer.registerTool.`,
    `Transports: STDIO through serveStdio, and stateless Streamable HTTP through createMcpHandler on 127.0.0.1. Both frameworks construct a fresh server instance per HTTP request, which is how stateless HTTP works in both.`,
    `Protocol revisions: ${profile.protocols.join(" and ")}. The client is the official @modelcontextprotocol/client ${result.environment.packages["@modelcontextprotocol/client"]}; a run is rejected if the negotiated revision differs from the requested one.`,
    `Cold start: the clock starts before the server process is spawned and stops when a fresh client receives a complete tools/list response with every expected tool. HTTP readiness is polled every ${limits.readinessPollIntervalMs} ms, which bounds its resolution.`,
    `Warm traffic: after startup, each concurrency level (${profile.concurrency.join(" and ")} in-flight calls) gets ${profile.warmupRequests} discarded warmup calls, then ${profile.measuredRequests} measured tools/call requests spread across every registered tool. Every response is checked against the expected sum.`,
    `Memory is resident set size of the server process: once after startup, and sampled every ${limits.memorySampleIntervalMs} ms during measured traffic for the peak. Server CPU per call is process CPU time divided by measured calls.`,
    `Each of ${profile.rounds} rounds starts a fresh process for every combination, in an order shuffled with seed ${result.seed}; the order of concurrency levels is shuffled too. Tables report the median across valid runs with the minimum and maximum in parentheses.`,
    `A run is rejected when the server fails to start within ${limits.readinessTimeoutMs / 1000} s, lists the wrong tools, negotiates a different revision, returns any error or wrong result, or exits early. A combination needs ${profile.minValidRuns} valid runs to be published.`,
  ];
}

export const LIMITATIONS = [
  "Client and server share one machine and loopback networking, so the load generator competes with the server for CPU. Absolute numbers describe this harness on this hardware, not a production deployment.",
  "The workload is one synthetic tool shape. Real tools spend most of their time in I/O and business logic, which these numbers leave out.",
  "xmcp HTTP runs its own Express stack with CORS, JSON parsing and request context; the SDK baseline uses node:http with the SDK's localhost host and origin checks. The comparison covers what each one ships by default, not identical middleware.",
  "Build time, bundle size, authentication, middleware and stateful sessions are not measured.",
  "On macOS, memory and CPU come from ps, so peak RSS can miss spikes shorter than the sampling interval. On Linux they come from /proc.",
  "A container on the same laptop shares hardware with the host, so it checks the result on a different OS and CPU budget but is not independent hardware.",
  "Ranges come from a small number of runs. Treat a difference as real only when the ranges do not overlap, and only after another environment shows it too.",
];
