import { spread } from "./stats.mjs";

export function cellKey({ framework, transport, protocol, toolCount }) {
  return `${framework}|${transport}|${protocol}|${toolCount}`;
}

const phaseMetrics = {
  latencyP50Ms: (phase) => phase.measured.latencyMs.p50,
  latencyP99Ms: (phase) => phase.measured.latencyMs.p99,
  throughputRps: (phase) => phase.measured.throughputRps,
  peakRssKb: (phase) => phase.measured.peakRssKb,
  serverCpuMsPerRequest: (phase) => phase.measured.serverCpuMsPerRequest,
};

export const LOWER_IS_BETTER = {
  readyMs: true,
  idleRssKb: true,
  toolsListP50Ms: true,
  latencyP50Ms: true,
  latencyP99Ms: true,
  throughputRps: false,
  peakRssKb: true,
  serverCpuMsPerRequest: true,
};

export function summarize(result) {
  const groups = new Map();
  for (const run of result.runs) {
    const key = cellKey(run);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(run);
  }
  const cells = [];
  for (const runs of groups.values()) {
    const valid = runs.filter((run) => run.valid);
    const [first] = runs;
    const concurrency = [
      ...new Set(valid.flatMap((run) => run.phases.map((p) => p.concurrency))),
    ].sort((a, b) => a - b);
    cells.push({
      framework: first.framework,
      transport: first.transport,
      protocol: first.protocol,
      toolCount: first.toolCount,
      runs: runs.length,
      validRuns: valid.length,
      status:
        valid.length >= result.profile.minValidRuns ? "ok" : "insufficient",
      invalidReasons: [...new Set(runs.flatMap((run) => run.invalidReasons))],
      measuredRequestsPerRun: result.profile.measuredRequests,
      cold: {
        readyMs: spread(valid.map((run) => run.cold.readyMs)),
        idleRssKb: spread(valid.map((run) => run.cold.rssKb)),
      },
      toolsListP50Ms: spread(valid.map((run) => run.toolsList.latencyMs.p50)),
      warm: concurrency.map((level) => {
        const phases = valid.map((run) =>
          run.phases.find((phase) => phase.concurrency === level)
        );
        return {
          concurrency: level,
          ...Object.fromEntries(
            Object.entries(phaseMetrics).map(([name, read]) => [
              name,
              spread(phases.map(read)),
            ])
          ),
        };
      }),
    });
  }
  const order = (cell) => [
    result.profile.transports.indexOf(cell.transport),
    result.profile.protocols.indexOf(cell.protocol),
    cell.toolCount,
    result.profile.frameworks.indexOf(cell.framework),
  ];
  cells.sort((left, right) => {
    const a = order(left);
    const b = order(right);
    for (let index = 0; index < a.length; index++) {
      if (a[index] !== b[index]) return a[index] - b[index];
    }
    return 0;
  });
  return { cells, comparisons: compare(cells) };
}

function separated(left, right) {
  if (!left || !right) return false;
  return left.max < right.min || right.max < left.min;
}

function comparisonRow(context, metric, xmcp, sdk) {
  if (!xmcp || !sdk) return null;
  return {
    ...context,
    metric,
    xmcpMedian: xmcp.median,
    sdkMedian: sdk.median,
    ratio: sdk.median
      ? Math.round((xmcp.median / sdk.median) * 100) / 100
      : null,
    separated: separated(xmcp, sdk),
  };
}

function compare(cells) {
  const rows = [];
  for (const xmcp of cells.filter((cell) => cell.framework === "xmcp")) {
    const sdk = cells.find(
      (cell) =>
        cell.framework === "sdk" &&
        cell.transport === xmcp.transport &&
        cell.protocol === xmcp.protocol &&
        cell.toolCount === xmcp.toolCount
    );
    if (!sdk || xmcp.status !== "ok" || sdk.status !== "ok") continue;
    const context = {
      transport: xmcp.transport,
      protocol: xmcp.protocol,
      toolCount: xmcp.toolCount,
      concurrency: null,
    };
    rows.push(
      comparisonRow(context, "readyMs", xmcp.cold.readyMs, sdk.cold.readyMs)
    );
    rows.push(
      comparisonRow(
        context,
        "idleRssKb",
        xmcp.cold.idleRssKb,
        sdk.cold.idleRssKb
      )
    );
    rows.push(
      comparisonRow(
        context,
        "toolsListP50Ms",
        xmcp.toolsListP50Ms,
        sdk.toolsListP50Ms
      )
    );
    for (const phase of xmcp.warm) {
      const other = sdk.warm.find(
        (item) => item.concurrency === phase.concurrency
      );
      if (!other) continue;
      for (const metric of Object.keys(phaseMetrics)) {
        rows.push(
          comparisonRow(
            { ...context, concurrency: phase.concurrency },
            metric,
            phase[metric],
            other[metric]
          )
        );
      }
    }
  }
  return rows.filter(Boolean);
}
