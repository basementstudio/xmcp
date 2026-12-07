import type { EventFile } from "./server";

const MISSING_HANDLER_MESSAGE =
  "File does not export a poll or stream function.";
const STREAM_ONLY_ON_CLOUDFLARE_MESSAGE =
  "Cloudflare Workers answer with JSON, so push delivery is unavailable. Export a poll function to serve this event.";

type EventLoadIssue = {
  path: string;
  message: string;
};

export function canStreamEvents(): boolean {
  return !IS_CLOUDFLARE;
}

function findEventLoadIssue(eventModule: unknown): string | undefined {
  if (typeof eventModule !== "object" || eventModule === null) {
    return MISSING_HANDLER_MESSAGE;
  }
  const { poll, stream } = eventModule as Partial<EventFile>;
  const servesPoll = typeof poll === "function";
  const servesStream = typeof stream === "function";
  if (!servesPoll && !servesStream) return MISSING_HANDLER_MESSAGE;
  if (!servesPoll && !canStreamEvents()) {
    return STREAM_ONLY_ON_CLOUDFLARE_MESSAGE;
  }
  return undefined;
}

export async function loadEventModules(
  loaders: Record<string, () => Promise<unknown>>
) {
  const loaded = await Promise.all(
    Object.entries(loaders).map(
      async ([path, loadEvent]) => [path, await loadEvent()] as const
    )
  );

  const eventModules = new Map<string, EventFile>();
  const skippedEvents: EventLoadIssue[] = [];
  for (const [path, eventModule] of loaded) {
    const message = findEventLoadIssue(eventModule);
    if (message) {
      skippedEvents.push({ path, message });
    } else {
      eventModules.set(path, eventModule as EventFile);
    }
  }

  return { eventModules, skippedEvents };
}

function createEventLoadIssueReporter(logger: Pick<Console, "warn"> = console) {
  let lastReportedSummaryKey = "";

  return (skippedEvents: EventLoadIssue[]) => {
    const summaryKey = skippedEvents
      .map(({ path, message }) => `${path}:${message}`)
      .sort()
      .join("|");
    if (summaryKey === lastReportedSummaryKey) return;
    lastReportedSummaryKey = summaryKey;

    skippedEvents.forEach(({ path, message }) => {
      logger.warn(
        `[xmcp] Failed to load event file: ${path}\n   -> ${message}`
      );
    });
  };
}

export const reportEventLoadIssues = createEventLoadIssueReporter();
