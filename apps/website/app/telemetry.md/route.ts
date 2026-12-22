import { telemetryBody, telemetryIntro } from "@/content/telemetry";
import { markdownResponse } from "@/lib/markdown-response";

export const revalidate = false;

export function GET() {
  return markdownResponse(
    "/telemetry",
    ["# Telemetry", telemetryIntro, telemetryBody].join("\n\n")
  );
}
