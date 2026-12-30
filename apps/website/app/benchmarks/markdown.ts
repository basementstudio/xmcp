import { SITE_URL } from "@/lib/base-url";
import {
  type BenchmarkResult,
  comparedMetricCount,
  CONTAINER_COMMAND,
  DATA_SOURCE_URL,
  description,
  describeMachine,
  formatDate,
  formatSpread,
  frameworkName,
  getBenchmarkResults,
  getReproducedDifferences,
  heading,
  LIMITATIONS,
  loadLabel,
  methodology,
  METRIC_LABELS,
  RAW_DATA_PATH,
  RERUN_COMMAND,
  SOURCE_URL,
  transportName,
  validRunCount,
  warmRows,
} from "./results";

function table(headers: string[], rows: (string | number)[][]) {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

function environment(result: BenchmarkResult) {
  const withheld = (runs: { validRuns: number; runs: number }) =>
    `Withheld: ${runs.validRuns} of ${runs.runs} runs valid`;
  const cold = table(
    [
      "Transport",
      "Protocol",
      "Tools",
      "Framework",
      "Valid runs",
      METRIC_LABELS.readyMs,
      METRIC_LABELS.idleRssKb,
      METRIC_LABELS.toolsListP50Ms,
    ],
    result.summary.cells.map((cell) => [
      transportName(cell.transport),
      cell.protocol,
      cell.toolCount,
      frameworkName(result, cell.framework),
      `${cell.validRuns} of ${cell.runs}`,
      ...(cell.status === "ok"
        ? [
            formatSpread(cell.cold.readyMs, "ms"),
            formatSpread(cell.cold.idleRssKb, "kb"),
            formatSpread(cell.toolsListP50Ms, "ms"),
          ]
        : [withheld(cell), "", ""]),
    ])
  );
  const warm = result.profile.transports.map((transport) =>
    [
      `### Warm tool calls over ${transportName(transport)}`,
      table(
        [
          "Protocol",
          "Tools",
          "In-flight calls",
          "Framework",
          "Valid runs",
          METRIC_LABELS.latencyP50Ms,
          METRIC_LABELS.latencyP99Ms,
          METRIC_LABELS.throughputRps,
          METRIC_LABELS.peakRssKb,
          METRIC_LABELS.serverCpuMsPerRequest,
        ],
        warmRows(result, transport).map(({ cell, phase }) => [
          cell.protocol,
          cell.toolCount,
          phase.concurrency,
          frameworkName(result, cell.framework),
          `${cell.validRuns} of ${cell.runs}`,
          ...(cell.status === "ok"
            ? [
                formatSpread(phase.latencyP50Ms, "ms"),
                formatSpread(phase.latencyP99Ms, "ms"),
                formatSpread(phase.throughputRps, "rps"),
                formatSpread(phase.peakRssKb, "kb"),
                formatSpread(phase.serverCpuMsPerRequest, "ms"),
              ]
            : [withheld(cell), "", "", "", ""]),
        ])
      ),
    ].join("\n\n")
  );
  return [
    `## ${result.label} · ${formatDate(result.startedAt)}`,
    `${describeMachine(result)}. ${result.runs.length} runs over ${result.profile.rounds} rounds, ${validRunCount(result)} valid. Each warm row measured ${result.profile.measuredRequests} calls per run. Command: \`${result.command}\`. Raw data: [${result.id}.json](${DATA_SOURCE_URL}/${result.id}.json).`,
    "### Startup and tool registration",
    "Median across valid runs, with the minimum and maximum in parentheses.",
    cold,
    ...warm,
  ].join("\n\n");
}

function reproduction(results: BenchmarkResult[]) {
  if (results.length < 2) {
    return "## Reproduction\n\nOnly one environment has published results so far. Comparisons between frameworks are withheld until a second environment reproduces them.";
  }
  const differences = getReproducedDifferences(results);
  const intro = `## Reproduced differences\n\nOf ${comparedMetricCount(results)} compared measurements, ${differences.length} differ between the frameworks in every environment, in the same direction, with no overlap between the run ranges. A ratio below 1 means xmcp measured a lower value than the official SDK. Lower is better for every metric except throughput. All other measurements fall within run-to-run variation in at least one environment.`;
  if (!differences.length) return intro;
  return [
    intro,
    table(
      [
        "Measurement",
        "Transport",
        "Protocol",
        "Tools",
        "Load",
        ...results.map((result) => `xmcp ÷ SDK, ${result.label}`),
      ],
      differences.map((difference) => [
        METRIC_LABELS[difference.metric],
        transportName(difference.transport),
        difference.protocol,
        difference.toolCount,
        loadLabel(difference),
        ...difference.ratios.map((entry) => entry.ratio.toFixed(2)),
      ])
    ),
  ].join("\n\n");
}

export function benchmarksMarkdown() {
  const results = getBenchmarkResults();
  const [latest] = results;
  const intro = [
    `# ${heading}`,
    description,
    "## Run it yourself",
    `From a clone of the repository, with the Node.js version in \`.nvmrc\`:\n\n\`\`\`sh\n${RERUN_COMMAND}\n\`\`\``,
    `To repeat it in a Linux container with Docker, run \`${CONTAINER_COMMAND}\`. Source: [benchmarks/](${SOURCE_URL}). Data: [${RAW_DATA_PATH}](${SITE_URL}${RAW_DATA_PATH}).`,
  ];
  const body = latest
    ? [
        "## Inputs",
        Object.entries(latest.environment.packages)
          .map(([name, version]) => `- \`${name}@${version}\``)
          .join("\n"),
        `Last measured on ${formatDate(latest.startedAt)} in ${results.length} ${results.length === 1 ? "environment" : "environments"}.`,
        reproduction(results),
        ...results.map(environment),
        "## Methodology",
        methodology(latest)
          .map((item) => `- ${item}`)
          .join("\n"),
      ]
    : ["## Results", "No benchmark runs have been published yet."];
  return [
    ...intro,
    ...body,
    "## Tradeoffs and limitations",
    LIMITATIONS.map((item) => `- ${item}`).join("\n"),
  ].join("\n\n");
}
