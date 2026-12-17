const formatters = {
  ms: (value) => `${value < 10 ? value.toFixed(2) : value.toFixed(1)} ms`,
  kb: (value) => `${Math.round(value / 1024)} MB`,
  rps: (value) => `${Math.round(value)} req/s`,
};

function cellText(stats, unit) {
  if (!stats) return "n/a";
  const format = formatters[unit];
  return `${format(stats.median)} (${format(stats.min)}–${format(stats.max)})`;
}

export function renderReport(result) {
  const lines = [
    `# ${result.id}`,
    "",
    `${result.environment.machine.os} ${result.environment.machine.arch}, ${result.environment.machine.cpuModel}, Node ${result.environment.runtime.node}, profile ${result.profileName}, ${result.runs.length} runs (${result.runs.filter((run) => run.valid).length} valid)`,
    "",
    "Median (min–max) across valid runs.",
    "",
    "| framework | transport | protocol | tools | valid | ready | idle RSS | tools/list p50 | c | p50 | p99 | throughput |",
    "| --- | --- | --- | --: | --: | --: | --: | --: | --: | --: | --: | --: |",
  ];
  for (const cell of result.summary.cells) {
    for (const phase of cell.warm.length ? cell.warm : [null]) {
      lines.push(
        [
          cell.framework,
          cell.transport,
          cell.protocol,
          cell.toolCount,
          `${cell.validRuns}/${cell.runs}`,
          cellText(cell.cold.readyMs, "ms"),
          cellText(cell.cold.idleRssKb, "kb"),
          cellText(cell.toolsListP50Ms, "ms"),
          phase?.concurrency ?? "n/a",
          cellText(phase?.latencyP50Ms, "ms"),
          cellText(phase?.latencyP99Ms, "ms"),
          cellText(phase?.throughputRps, "rps"),
        ]
          .join(" | ")
          .replace(/^/, "| ")
          .concat(" |")
      );
    }
  }
  const invalid = result.runs.filter((run) => !run.valid);
  if (invalid.length) {
    lines.push("", "## Rejected runs", "");
    for (const run of invalid) {
      lines.push(
        `- round ${run.round} ${run.framework}/${run.transport}/${run.protocol}/${run.toolCount}: ${run.invalidReasons.join(", ")}`
      );
    }
  }
  return lines.join("\n");
}
