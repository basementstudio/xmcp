import { SITE_URL } from "@/lib/base-url";
import {
  FEATURES,
  INACCESSIBLE_CLIENTS,
  MAINTENANCE_STEPS,
  PAGE,
  RELATED_LINKS,
  STATUS_DEFINITIONS,
  SURFACES,
  VERIFIED_RUNS,
  verifiedRunOf,
} from "./data";
import {
  REVIEW_INTERVAL_DAYS,
  isReviewOverdue,
  isVerified,
  statusText,
  latestReview,
  reviewDueOn,
  runMeta,
  sourceMeta,
  surfaceAnchor,
  sourcesOf,
} from "./support";
import type { Surface } from "./types";

function cell(text: string) {
  return text.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function row(cells: string[]) {
  return `| ${cells.map(cell).join(" | ")} |`;
}

function table(head: string[], rows: string[][]) {
  return [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
}

function absolute(href: string) {
  return href.startsWith("/") ? `${SITE_URL}${href}` : href;
}

function surfaceName(id: Surface["id"]) {
  return SURFACES.find((surface) => surface.id === id)?.name ?? id;
}

function overview() {
  return table(
    ["Feature", ...SURFACES.map((surface) => surface.name)],
    FEATURES.map((feature) => [
      feature.label,
      ...SURFACES.map((surface) => {
        const support = surface.support[feature.id];
        return `${statusText(support)}${isVerified(support) ? " (verified)" : ""}`;
      }),
    ])
  );
}

function surfaceSection(surface: Surface) {
  const rows = FEATURES.map((feature) => {
    const support = surface.support[feature.id];
    const evidence = sourcesOf(support)
      .map((source) => `[${source.title}](${source.url}) ${sourceMeta(source)}`)
      .join("; ");
    const run = verifiedRunOf(support);
    const verified = run
      ? `${evidence ? "; " : ""}[Verified run](${SITE_URL}${PAGE.path}#verified-runs) ${runMeta(run)}`
      : "";
    return [
      feature.label,
      statusText(support),
      support.note,
      evidence || verified
        ? `${evidence}${verified}`
        : "No official source found",
    ];
  });
  return [
    `## ${surface.name}`,
    surface.summary,
    `Setup: [${surface.setup.title}](${surface.setup.url}). Scope: ${surface.scope}. Reviewed ${surface.reviewedOn}; review by ${reviewDueOn(surface)}${isReviewOverdue(surface) ? " (review overdue)" : ""}.`,
    table(["Feature", "Support", "Details", "Evidence"], rows),
  ].join("\n\n");
}

export function compatibilityMarkdown() {
  return [
    `# ${PAGE.heading}`,
    `> ${PAGE.description}`,
    `Last reviewed ${latestReview(SURFACES)}. Each client has its own review date and is due for review ${REVIEW_INTERVAL_DAYS} days after it.`,
    "## How to read this page",
    STATUS_DEFINITIONS.map(
      (definition) => `- **${definition.label}:** ${definition.text}`
    ).join("\n"),
    "## Features",
    FEATURES.map(
      (feature) => `- **${feature.label}:** ${feature.description}`
    ).join("\n"),
    "## Overview",
    overview(),
    "## Clients",
    SURFACES.map(
      (surface) =>
        `- [${surface.name}](${SITE_URL}${PAGE.path}#${surfaceAnchor(surface)})`
    ).join("\n"),
    ...SURFACES.map(surfaceSection),
    "## Verified runs",
    VERIFIED_RUNS.map((run) =>
      [
        `### ${run.client}`,
        `Ran on ${run.ranOn} against ${surfaceName(run.surface)}.`,
        run.checks.map((check) => `- ${check}`).join("\n"),
        run.observed,
      ].join("\n\n")
    ).join("\n\n"),
    "## Clients not run locally",
    INACCESSIBLE_CLIENTS.map(
      (client) => `- **${surfaceName(client.surface)}:** ${client.reason}`
    ).join("\n"),
    "## How this page is maintained",
    MAINTENANCE_STEPS.map((step, index) => `${index + 1}. ${step}`).join("\n"),
    "## Related",
    RELATED_LINKS.map(
      (link) => `- [${link.title}](${absolute(link.href)})`
    ).join("\n"),
  ].join("\n\n");
}
