import type { Analysis } from "./analyze";
import { fixes } from "./fixes";
import { rules, severityLabel, sourceLabel, type Severity } from "./rules";

export const notChecked =
  "Reachability, TLS, authentication flows, tool execution, nested JSON Schema keywords and behavior of specific client apps.";

export function tally(analysis: Analysis) {
  const counts: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const { rule } of analysis.findings) counts[rules[rule].severity]++;
  return counts;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function headline(analysis: Analysis) {
  const { error, warning, info } = tally(analysis);
  if (!analysis.recognized) return "Could not read the input";
  if (error) return plural(error, "error") + " to fix";
  if (warning) return `No errors · ${plural(warning, "warning")}`;
  return info
    ? `No errors or warnings · ${plural(info, "note")}`
    : "No problems found in what was checked";
}

export function checkedSummary(analysis: Analysis) {
  return analysis.checked
    .map(([label, count]) => `${label} (${count})`)
    .join(", ");
}

export function shareableReport(analysis: Analysis, origin: string) {
  const { error, warning, info } = tally(analysis);
  const lines = [
    "MCP validator report from xmcp.dev/tools/mcp-validator",
    "Checked locally in the browser. Values from the pasted input are omitted.",
    `Checked: ${checkedSummary(analysis) || "nothing recognized"}`,
    `Not checked: ${notChecked}`,
    `Result: ${plural(error, "error")}, ${plural(warning, "warning")}, ${plural(info, "note")}`,
  ];
  analysis.findings.forEach(({ rule: id, where }, index) => {
    const rule = rules[id];
    lines.push(
      "",
      `${index + 1}. ${severityLabel[rule.severity]} · ${sourceLabel[rule.source]} · ${where}`,
      `   ${rule.title}`,
      `   ${rule.remedy}`
    );
    if ("fix" in rule)
      lines.push(`   ${new URL(fixes[rule.fix].href, origin).href}`);
  });
  return lines.join("\n");
}
