import type {
  IsoDate,
  Source,
  Support,
  SupportStatus,
  Surface,
  VerifiedRun,
} from "./types";

export const STATUS_LABEL: Record<SupportStatus, string> = {
  supported: "Supported",
  partial: "Partial",
  unsupported: "Not supported",
  unknown: "Unknown",
};

export const REVIEW_INTERVAL_DAYS = 90;

const DAY_MS = 86_400_000;

export function reviewDueOn(surface: Surface): IsoDate {
  const due = new Date(
    Date.parse(surface.reviewedOn) + REVIEW_INTERVAL_DAYS * DAY_MS
  );
  return due.toISOString().slice(0, 10) as IsoDate;
}

export function isReviewOverdue(surface: Surface, today = new Date()) {
  return Date.parse(reviewDueOn(surface)) < today.getTime();
}

export function latestReview(surfaces: readonly Surface[]): IsoDate {
  return surfaces
    .map((surface) => surface.reviewedOn)
    .sort()
    .at(-1) as IsoDate;
}

export function sourcesOf(support: Support): Source[] {
  return support.status === "unknown" ? [] : support.sources;
}

export function sourceMeta(source: Source) {
  return `(${source.published}, ${source.scope})`;
}

export function runMeta(run: VerifiedRun) {
  return `(${run.ranOn}, ${run.client})`;
}

export function statusText(support: Support) {
  const value = support.status !== "unknown" ? support.value : undefined;
  return value
    ? `${STATUS_LABEL[support.status]}: ${value}`
    : STATUS_LABEL[support.status];
}

export function isVerified(support: Support) {
  return support.status !== "unknown" && Boolean(support.verifiedBy);
}

export function surfaceAnchor(surface: Surface) {
  return `client-${surface.id}`;
}
